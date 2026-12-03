import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { execFile, spawn } from 'node:child_process';
import { ROOT_DIR, getProjectById } from '../core/store.js';
import { registerSseClient } from '../core/eventBus.js';
import { PORT } from '../core/runtimeContext.js';
import { getAutoStartStatus, setAutoStartEnabled } from '../services/autostartManager.js';

export function registerSystemRoutes(app) {
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      port: PORT,
      hubDir: ROOT_DIR,
      parentDir: path.resolve(ROOT_DIR, '..'),
    });
  });

  app.get('/api/events', (req, res) => {
    registerSseClient(req, res);
  });

  app.get('/api/system/autostart', async (_req, res) => {
    try {
      res.json(await getAutoStartStatus());
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/system/autostart', async (req, res) => {
    try {
      const enabled = Boolean(req.body?.enabled);
      res.json(await setAutoStartEnabled(enabled));
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  app.post('/api/system/pick-folder', (_req, res) => {
    if (process.platform !== 'win32') {
      return res.status(400).json({ error: '仅支持 Windows 原生目录选择器' });
    }
    const psScript = `
Add-Type -AssemblyName System.Windows.Forms
$dialog = New-Object System.Windows.Forms.FolderBrowserDialog
$dialog.Description = "选择 Agent 项目目录"
$dialog.UseDescriptionForTitle = $true
$top = New-Object System.Windows.Forms.Form
$top.TopMost = $true
$result = $dialog.ShowDialog($top)
if ($result -eq [System.Windows.Forms.DialogResult]::OK) {
  [Console]::OutputEncoding = [System.Text.Encoding]::UTF8
  Write-Output $dialog.SelectedPath
}
`;
    execFile(
      'powershell',
      ['-NoProfile', '-STA', '-Command', psScript],
      { timeout: 120000, windowsHide: true },
      (err, stdout) => {
        if (err) return res.status(500).json({ error: '打开目录选择器失败' });
        const selected = stdout.trim();
        res.json({ path: selected || null });
      }
    );
  });

  app.post('/api/system/open-folder', (req, res) => {
    const targetPath = req.body?.path;
    if (!targetPath || !fs.existsSync(targetPath)) {
      return res.status(400).json({ error: `路径不存在: ${targetPath || '(空)'}` });
    }
    const resolved = path.resolve(targetPath);
    if (process.platform === 'win32') {
      execFile(
        'powershell',
        ['-NoProfile', '-NonInteractive', '-Command', 'Invoke-Item -LiteralPath $env:PORTDECK_OPEN_PATH'],
        {
          windowsHide: true,
          timeout: 8000,
          env: { ...process.env, PORTDECK_OPEN_PATH: resolved },
        },
        (err) => {
          if (err) {
            spawn('explorer.exe', [resolved], {
              detached: true,
              stdio: 'ignore',
              windowsHide: false,
            }).unref();
          }
          res.json({ ok: true, path: resolved });
        }
      );
      return;
    }
    res.json({ ok: true, path: resolved });
  });

  app.post('/api/system/open-editor', (req, res) => {
    const targetPath = req.body?.path;
    if (!targetPath || !fs.existsSync(targetPath)) {
      return res.status(400).json({ error: '路径不存在' });
    }
    const child = spawn('code', [path.resolve(targetPath)], {
      shell: true,
      detached: true,
      stdio: 'ignore',
      windowsHide: true,
    });
    child.unref();
    res.json({ ok: true });
  });

  // Built-in Static Preview Proxy: /preview/:id/*
  app.get('/preview/:id', (req, res) => {
    const project = getProjectById(req.params.id);
    if (!project) return res.status(404).send('Project not found');
    const entry = project.frontend?.entryFile || 'index.html';
    res.redirect(`/preview/${encodeURIComponent(project.id)}/${entry.replace(/^\/+/, '')}`);
  });

  app.use('/preview/:id', (req, res, next) => {
    const project = getProjectById(req.params.id);
    if (!project || !project.path || !fs.existsSync(project.path)) {
      return res.status(404).send('Project folder not found');
    }
    return express.static(project.path, {
      index: ['index.html'],
      dotfiles: 'ignore',
    })(req, res, next);
  });
}
