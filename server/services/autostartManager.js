import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { ROOT_DIR } from '../core/store.js';

const STARTUP_SHORTCUT_NAME = 'Portdeck Local Hub.lnk';

function getStartupPaths() {
  const appData = process.env.APPDATA || '';
  const startupDir = appData
    ? path.join(appData, 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Startup')
    : '';
  const shortcutPath = startupDir ? path.join(startupDir, STARTUP_SHORTCUT_NAME) : '';
  const vbsPath = path.join(ROOT_DIR, 'scripts', 'start_portdeck_silent.vbs');
  const icoPath = path.join(ROOT_DIR, 'public', 'portdeck.ico');
  return { startupDir, shortcutPath, vbsPath, icoPath };
}

function runPowerShell(script, extraEnv = {}) {
  return new Promise((resolve, reject) => {
    execFile(
      'powershell',
      ['-NoProfile', '-NonInteractive', '-Command', script],
      {
        windowsHide: true,
        timeout: 12000,
        env: { ...process.env, ...extraEnv },
      },
      (err, stdout, stderr) => {
        if (err) {
          return reject(new Error((stderr || err.message || 'PowerShell 执行失败').trim()));
        }
        resolve((stdout || '').trim());
      }
    );
  });
}

export async function getAutoStartStatus() {
  if (process.platform !== 'win32') {
    return {
      supported: false,
      enabled: false,
      silent: true,
      shortcutPath: '',
      stalePath: false,
    };
  }

  const { shortcutPath, vbsPath } = getStartupPaths();
  if (!shortcutPath || !fs.existsSync(shortcutPath)) {
    return {
      supported: true,
      enabled: false,
      silent: true,
      shortcutPath,
      stalePath: false,
    };
  }

  // Verify whether the shortcut points to the current project directory
  let stalePath = false;
  try {
    const out = await runPowerShell(
      `$w = New-Object -ComObject WScript.Shell; $s = $w.CreateShortcut($env:PORTDECK_LNK_PATH); [Console]::OutputEncoding = [System.Text.Encoding]::UTF8; Write-Output $s.WorkingDirectory`,
      { PORTDECK_LNK_PATH: shortcutPath }
    );
    if (out && path.resolve(out).toLowerCase() !== path.resolve(ROOT_DIR).toLowerCase()) {
      stalePath = true;
    }
  } catch {}

  return {
    supported: true,
    enabled: true,
    silent: true,
    shortcutPath,
    vbsExists: fs.existsSync(vbsPath),
    stalePath,
  };
}

export async function setAutoStartEnabled(enabled) {
  if (process.platform !== 'win32') {
    throw new Error('当前仅支持在 Windows 上配置开机静默自启动');
  }

  const { startupDir, shortcutPath, vbsPath, icoPath } = getStartupPaths();
  if (!startupDir || !fs.existsSync(startupDir)) {
    throw new Error('未找到 Windows 启动文件夹 (Startup)');
  }

  if (!enabled) {
    if (fs.existsSync(shortcutPath)) {
      fs.unlinkSync(shortcutPath);
    }
    return getAutoStartStatus();
  }

  if (!fs.existsSync(vbsPath)) {
    throw new Error(`缺少静默启动脚本: ${vbsPath}`);
  }

  const ps = `
$w = New-Object -ComObject WScript.Shell
$s = $w.CreateShortcut($env:PORTDECK_LNK_PATH)
$s.TargetPath = (Join-Path $env:SystemRoot 'System32\\wscript.exe')
$s.Arguments = '//nologo "' + $env:PORTDECK_VBS_PATH + '"'
$s.WorkingDirectory = $env:PORTDECK_ROOT_DIR
if (Test-Path -LiteralPath $env:PORTDECK_ICO_PATH) {
  $s.IconLocation = $env:PORTDECK_ICO_PATH + ',0'
}
$s.WindowStyle = 7
$s.Description = 'Portdeck Local Hub (Silent Auto-Start)'
$s.Save()
`;

  await runPowerShell(ps, {
    PORTDECK_LNK_PATH: shortcutPath,
    PORTDECK_VBS_PATH: vbsPath,
    PORTDECK_ROOT_DIR: ROOT_DIR,
    PORTDECK_ICO_PATH: icoPath,
  });

  return getAutoStartStatus();
}
