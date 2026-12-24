import fs from 'node:fs';
import path from 'node:path';
import { safeReadText, extractHtmlTitle } from './metadata.js';
import { detectPortFromCode } from './detectors.js';

export function detectNonPythonOrBatProject(ctx) {
  const { resolved, dirs, files, folderName, relativeLabel, readme, git, batHint, mtime, staticEntryHtml, publicIndexHtml, isInternalSubcheck } = ctx;

  if (files.includes('go.mod') && files.includes('main.go')) {
    const goCode = safeReadText(path.join(resolved, 'main.go'), 16384);
    if (/ListenAndServe|gin\.|fiber\.|echo\.|http\.Handle/i.test(goCode)) {
      const port = detectPortFromCode(goCode) || 8080;
      return {
        name: readme.title || folderName,
        folderName: relativeLabel || folderName,
        path: resolved,
        description: readme.desc || 'Go Web 本地服务',
        category: 'tool',
        stack: ['Go', 'HTTP Server'],
        tags: ['Go', '后端服务'],
        version: '1.0.0',
        gitCommit: git?.gitCommit || '',
        frontend: { type: 'integrated', entryFile: '', command: '', cwd: '', port, url: `http://localhost:${port}` },
        backend: { enabled: true, command: 'go run .', cwd: '', port, healthUrl: `http://localhost:${port}` },
        combinedCommand: '',
        detectedReason: 'Go Web 服务 (main.go)',
        mtime,
      };
    }
  }

  const composeFile = ['docker-compose.yml', 'docker-compose.yaml', 'compose.yaml', 'compose.yml'].find((f) => files.includes(f));
  if (composeFile) {
    const yml = safeReadText(path.join(resolved, composeFile), 16384);
    const portMatch = yml.match(/['"]?(?:127\.0\.0\.1:)?(\d{4,5}):\d{2,5}['"]?/);
    if (portMatch) {
      const port = Number(portMatch[1]);
      return {
        name: readme.title || folderName,
        folderName: relativeLabel || folderName,
        path: resolved,
        description: readme.desc || `Docker Compose 本地 Web 服务 (${composeFile})`,
        category: 'tool',
        stack: ['Docker', 'Compose'],
        tags: ['Docker', '本地服务'],
        version: '1.0.0',
        gitCommit: git?.gitCommit || '',
        frontend: { type: 'integrated', entryFile: '', command: '', cwd: '', port, url: `http://localhost:${port}` },
        backend: { enabled: true, command: `docker compose up`, cwd: '', port, healthUrl: `http://localhost:${port}` },
        combinedCommand: '',
        detectedReason: `Docker Compose (${composeFile})`,
        mtime,
      };
    }
  }

  if (!isInternalSubcheck && batHint && batHint.isWebLauncher && (batHint.fallbackCmd || batHint.pyCmd || batHint.nodeCmd || batHint.npmCmd)) {
    const cmd = batHint.pyCmd || batHint.nodeCmd || batHint.npmCmd || batHint.fallbackCmd;
    const port = batHint.port || null;
    const hasFeSubdir = dirs.includes('frontend') || dirs.includes('web');
    const feTitle =
      hasFeSubdir && fs.existsSync(path.join(resolved, 'frontend', 'index.html'))
        ? extractHtmlTitle(path.join(resolved, 'frontend', 'index.html'))
        : '';
    return {
      name: feTitle || readme.title || folderName,
      folderName: relativeLabel || folderName,
      path: resolved,
      description: readme.desc || `本地 Web 启动器 (${batHint.batFile})`,
      category: hasFeSubdir ? 'integrated' : 'tool',
      stack: [batHint.batFile.endsWith('.cmd') ? 'CMD' : 'BAT', ...(hasFeSubdir ? ['Web UI'] : ['Local Service'])],
      tags: ['本地服务', '一键启动'],
      version: '1.0.0',
      gitCommit: git?.gitCommit || '',
      frontend: {
        type: 'integrated',
        entryFile:
          hasFeSubdir && fs.existsSync(path.join(resolved, 'frontend', 'index.html'))
            ? 'frontend/index.html'
            : staticEntryHtml || publicIndexHtml,
        command: '',
        cwd: '',
        port,
        url: port ? `http://localhost:${port}` : '',
      },
      backend: {
        enabled: true,
        command: cmd,
        cwd: '',
        port,
        healthUrl: port ? `http://localhost:${port}` : '',
      },
      combinedCommand: '',
      detectedReason: `启动脚本 ${batHint.batFile}`,
      mtime,
    };
  }

  return null;
}

export function detectStaticHtmlProject(ctx) {
  const { resolved, files, folderName, relativeLabel, readme, git, batHint, mtime, staticEntryHtml } = ctx;
  if (!staticEntryHtml) return null;

  const htmlFull = path.join(resolved, staticEntryHtml);
  const htmlTitle = extractHtmlTitle(htmlFull);
  const versionFile = files.includes('version') ? safeReadText(path.join(resolved, 'version'), 64).trim() : '';
  const hasHttpBat = Boolean(batHint && (batHint.pyCmd || batHint.nodeCmd || batHint.npmCmd));

  return {
    name: htmlTitle || readme.title || folderName,
    folderName: relativeLabel || folderName,
    path: resolved,
    description: readme.desc || `静态 Web 页面 (${staticEntryHtml})`,
    category: hasHttpBat ? 'python-web' : 'static',
    stack: hasHttpBat ? ['HTML', 'Local Server'] : ['HTML', 'Static Web'],
    tags: hasHttpBat ? ['本地服务', '静态页'] : ['静态前端'],
    version: versionFile || '1.0.0',
    gitCommit: git?.gitCommit || '',
    frontend: {
      type: 'static-html',
      entryFile: staticEntryHtml,
      command: '',
      cwd: '',
      port: batHint?.port || null,
      url: '',
    },
    backend: {
      enabled: hasHttpBat,
      command: batHint?.pyCmd || batHint?.nodeCmd || batHint?.npmCmd || '',
      cwd: '',
      port: batHint?.port || null,
      healthUrl: '',
    },
    combinedCommand: '',
    detectedReason: `静态入口 ${staticEntryHtml}`,
    mtime,
  };
}
