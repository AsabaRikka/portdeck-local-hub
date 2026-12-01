import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile, spawn } from 'node:child_process';
import {
  ROOT_DIR,
  normalizePath,
  readStore,
  getProjects,
  getTrashedProjects,
  getProjectById,
  addProject,
  batchImportProjects,
  updateProject,
  deleteProject,
  trashProject,
  restoreProject,
  restoreAllTrashed,
  emptyTrashRecords,
  addProjectVersion,
  deleteProjectVersion,
  getScanRoots,
  addScanRoot,
  updateScanRoot,
  deleteScanRoot,
  touchLastScan,
  getLanConfig,
  updateLanConfig,
  setProjectLanConfig,
  getRemoteNodes,
  getRemoteNodeById,
  addRemoteNode,
  updateRemoteNode,
  deleteRemoteNode,
} from './store.js';
import { scanAgentDirectory, inspectProjectDirectory } from './scanner.js';
import { reconcileStoreWithDisk } from './reconciler.js';
import { processManager } from './processManager.js';
import { buildPortMatrix, findFreePort } from './portProbe.js';
import { liveDetector } from './liveDetector.js';
import { lanShareManager, getNetworkInterfaces } from './lanShareManager.js';
import {
  maskToken,
  discoverDeskcraftPeers,
  testRemoteNodeConnection,
  inspectRemoteNode,
  execRemotePowerShell,
  startRemoteProject,
  killRemotePid,
  browseRemoteDirectory,
} from './remoteNodeManager.js';
import {
  buildGitOverview,
  getGitDetail,
  initGitRepo,
  stageGitFiles,
  unstageGitFiles,
  discardGitFile,
  getGitDiff,
  getCommitDiff,
  commitGitChanges,
  checkoutGitBranch,
  setGitRemote,
  pushGitRepo,
  pullGitRepo,
  fetchGitRepo,
} from './gitManager.js';
import {
  inspectProjectBranding,
  applyProjectBranding,
} from './brandingManager.js';

const PORT = Number(process.env.PORT || 4160);
const app = express();
let lastExternalMatches = new Map();

app.use(cors());
app.use(express.json({ limit: '5mb' }));

function resolveActiveLanIp(lanCfg = getLanConfig()) {
  const ifaces = getNetworkInterfaces();
  const preferred = lanCfg.preferredIp;
  const physicalLan = ifaces.find((i) => i.kind === 'lan');
  const tailscaleIface = ifaces.find(
    (i) => /tailscale/i.test(i.name) || /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(i.address)
  );
  const preferredIsLan = preferred && ifaces.some((i) => i.address === preferred && i.kind === 'lan');
  const lanIp = preferredIsLan ? preferred : physicalLan?.address || null;
  const tailscaleIp = tailscaleIface?.address || null;
  const activeIp =
    preferred && ifaces.some((i) => i.address === preferred)
      ? preferred
      : lanIp || tailscaleIp || ifaces[0]?.address || '127.0.0.1';
  return { activeIp, lanIp: lanIp || activeIp, tailscaleIp, interfaces: ifaces };
}

function resolveLanTargetForProject(projectId) {
  const project = getProjectById(projectId);
  if (!project) return null;
  const isSelfHub = normalizePath(project.path) === normalizePath(ROOT_DIR);
  if (isSelfHub) {
    return { port: PORT, name: project.name, running: true };
  }
  if (project.frontend?.type === 'static-html') {
    const entry = (project.frontend.entryFile || 'index.html').replace(/^\/+/, '');
    const encoded = entry.split('/').map(encodeURIComponent).join('/');
    return {
      port: PORT,
      name: project.name,
      running: true,
      staticPreviewPrefix: `/preview/${encodeURIComponent(project.id)}`,
      staticEntryPath: `/preview/${encodeURIComponent(project.id)}/${encoded}`,
    };
  }
  const ext = lastExternalMatches.get(project.id) || null;
  const rt = processManager.getProjectRuntime(project.id, ext);
  const fePort =
    (rt.frontend.status === 'running' && rt.frontend.detectedPort) ||
    (rt.combined.status === 'running' && rt.combined.detectedPort) ||
    (project.frontend?.type === 'integrated' && rt.backend.status === 'running' && rt.backend.detectedPort) ||
    (rt.backend.status === 'running' && !project.frontend?.port && rt.backend.detectedPort) ||
    project.frontend?.port ||
    (project.frontend?.type === 'integrated' ? project.backend?.port : null) ||
    project.backend?.port ||
    null;
  const running = Boolean(
    rt.frontend.status === 'running' ||
      rt.combined.status === 'running' ||
      (project.frontend?.type === 'integrated' && rt.backend.status === 'running') ||
      (rt.backend.status === 'running' && !project.frontend?.command)
  );
  const feHost =
    (rt.frontend.status === 'running' && rt.frontend.detectedHost) ||
    (rt.combined.status === 'running' && rt.combined.detectedHost) ||
    (project.frontend?.type === 'integrated' && rt.backend.status === 'running' && rt.backend.detectedHost) ||
    (rt.backend.status === 'running' && !project.frontend?.port && rt.backend.detectedHost) ||
    '127.0.0.1';
  return {
    port: fePort ? Number(fePort) : null,
    host: feHost,
    name: project.name,
    running,
  };
}

function getProjectLanShareInfo(projectId, isSelfHub, netInfo) {
  const { lanIp, activeIp, tailscaleIp } = netInfo;
  const key = isSelfHub ? 'hub' : `prj:${projectId}`;
  const rec = lanShareManager.getActiveRecord(key);
  if (!rec) {
    const cfg = getLanConfig();
    const savedPort = isSelfHub ? cfg.hubLanPort : cfg.projects?.[projectId]?.lanPort || null;
    return {
      active: false,
      lanPort: savedPort,
      lanUrl: null,
      tailscaleUrl: null,
      requestCount: 0,
      lastAccessAt: null,
    };
  }
  const primaryLanIp = lanIp || activeIp;
  return {
    active: true,
    lanPort: rec.lanPort,
    lanUrl: `http://${primaryLanIp}:${rec.lanPort}`,
    tailscaleUrl: tailscaleIp ? `http://${tailscaleIp}:${rec.lanPort}` : null,
    requestCount: rec.requestCount,
    lastAccessAt: rec.lastAccessAt,
  };
}

function enrichProject(project, externalMatch = null, netInfoOverride = null) {
  const isSelfHub = normalizePath(project.path) === normalizePath(ROOT_DIR);
  let runtime = processManager.getProjectRuntime(project.id, externalMatch);
  if (isSelfHub) {
    const selfInfo = {
      status: 'running',
      pid: process.pid,
      startedAt: null,
      detectedUrl: `http://localhost:${PORT}`,
      detectedPort: PORT,
      exitCode: null,
      external: false,
      isSelfHub: true,
      liveTitle: 'Portdeck · 本地 Web 项目控制台',
    };
    runtime = {
      frontend: selfInfo,
      backend: selfInfo,
      combined: selfInfo,
      anyRunning: true,
    };
  }
  const netInfo = netInfoOverride || resolveActiveLanIp();
  return {
    ...project,
    isSelfHub,
    runtime,
    lanShare: getProjectLanShareInfo(project.id, isSelfHub, netInfo),
  };
}

// Health check
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    port: PORT,
    hubDir: ROOT_DIR,
    parentDir: path.resolve(ROOT_DIR, '..'),
  });
});

// SSE real-time stream for process status & terminal logs
const sseClients = new Set();

app.get('/api/events', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();
  res.write(`event: connected\ndata: ${JSON.stringify({ ok: true })}\n\n`);

  sseClients.add(res);
  req.on('close', () => {
    sseClients.delete(res);
  });
});

function broadcast(event, payload) {
  const msg = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const client of sseClients) {
    try {
      client.write(msg);
    } catch {
      sseClients.delete(client);
    }
  }
}

processManager.on('status', (data) => broadcast('status', data));
processManager.on('log', (data) => broadcast('log', data));

// Projects CRUD
app.get('/api/projects', async (req, res) => {
  const force = req.query.refresh === '1';
  const syncReport = reconcileStoreWithDisk(ROOT_DIR, { force, hubPort: PORT });
  const store = readStore();
  const activeProjects = store.projects.filter((p) => !p.trashed);
  const trashedProjects = store.projects.filter((p) => Boolean(p.trashed));
  const { matchesByProject, unmatchedProcesses } = await liveDetector.detectForProjects(
    activeProjects,
    processManager.getManagedPids(),
    PORT,
    force,
    ROOT_DIR
  );
  lastExternalMatches = matchesByProject;
  const netInfo = resolveActiveLanIp();
  res.json({
    projects: activeProjects.map((p) => enrichProject(p, matchesByProject.get(p.id), netInfo)),
    trashedProjects: trashedProjects.map((p) => enrichProject(p, null, netInfo)),
    unmatchedProcesses,
    scanRoots: store.scanRoots,
    lastScanAt: store.lastScanAt,
    syncReport,
  });
});

// Explicit disk reconciliation & live state sync
app.post('/api/projects/sync', async (_req, res) => {
  try {
    const syncReport = reconcileStoreWithDisk(ROOT_DIR, { force: true, hubPort: PORT });
    const store = readStore();
    const activeProjects = store.projects.filter((p) => !p.trashed);
    const trashedProjects = store.projects.filter((p) => Boolean(p.trashed));
    const { matchesByProject, unmatchedProcesses } = await liveDetector.detectForProjects(
      activeProjects,
      processManager.getManagedPids(),
      PORT,
      true,
      ROOT_DIR
    );
    lastExternalMatches = matchesByProject;
    const netInfo = resolveActiveLanIp();
    if (syncReport.changed) {
      broadcast('live-refresh', { ts: Date.now(), syncReport });
    }
    res.json({
      syncReport,
      projects: activeProjects.map((p) => enrichProject(p, matchesByProject.get(p.id), netInfo)),
      trashedProjects: trashedProjects.map((p) => enrichProject(p, null, netInfo)),
      unmatchedProcesses,
      scanRoots: store.scanRoots,
      lastScanAt: store.lastScanAt,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/projects', (req, res) => {
  try {
    const project = addProject(req.body || {});
    res.status(201).json(enrichProject(project));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/projects/batch', (req, res) => {
  try {
    const items = Array.isArray(req.body?.projects) ? req.body.projects : [];
    const result = batchImportProjects(items);
    res.status(201).json({
      imported: result.imported.map(enrichProject),
      skippedCount: result.skipped.length,
    });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.patch('/api/projects/:id', (req, res) => {
  const updated = updateProject(req.params.id, req.body || {});
  if (!updated) return res.status(404).json({ error: '项目不存在' });
  res.json(enrichProject(updated));
});

app.delete('/api/projects/:id', async (req, res) => {
  const project = getProjectById(req.params.id);
  if (!project) return res.status(404).json({ error: '项目不存在' });
  if (normalizePath(project.path) === normalizePath(ROOT_DIR)) {
    return res.status(400).json({ error: '不能删除 Portdeck 控制台本身' });
  }
  await processManager.stopService(req.params.id, 'all');
  const ok = deleteProject(req.params.id);
  if (!ok) return res.status(404).json({ error: '项目不存在' });
  res.json({ ok: true });
});

// Quarantine / Trash Bin Endpoints
app.post('/api/projects/:id/trash', async (req, res) => {
  const project = getProjectById(req.params.id);
  if (!project) return res.status(404).json({ error: '项目不存在' });
  if (normalizePath(project.path) === normalizePath(ROOT_DIR)) {
    return res.status(400).json({ error: 'Portdeck 控制台本身不能放入回收站' });
  }
  // Stop any Portdeck-managed services for this project cleanly
  await processManager.stopService(project.id, 'all');
  const updated = trashProject(project.id, req.body?.reason || '');
  res.json(enrichProject(updated));
});

app.post('/api/projects/:id/restore', (req, res) => {
  const updated = restoreProject(req.params.id);
  if (!updated) return res.status(404).json({ error: '项目不存在' });
  res.json(enrichProject(updated));
});

app.post('/api/trash/restore-all', (_req, res) => {
  const count = restoreAllTrashed();
  res.json({ ok: true, count });
});

app.post('/api/trash/empty', (_req, res) => {
  const count = emptyTrashRecords();
  res.json({ ok: true, count });
});

// Safely move a trashed project's disk folder to Windows Recycle Bin (recoverable, never rm -rf)
app.post('/api/projects/:id/recycle-disk', async (req, res) => {
  const project = getProjectById(req.params.id);
  if (!project) return res.status(404).json({ error: '项目不存在' });
  if (!project.trashed) {
    return res.status(400).json({ error: '请先将项目放入回收站 / 隔离箱后再执行磁盘清理' });
  }
  if (normalizePath(project.path) === normalizePath(ROOT_DIR)) {
    return res.status(400).json({ error: '禁止清理控制台自身目录' });
  }

  await processManager.stopService(project.id, 'all');

  if (project.path && fs.existsSync(project.path)) {
    if (process.platform !== 'win32') {
      return res.status(400).json({ error: '仅支持在 Windows 上移入系统回收站' });
    }
    const targetPath = path.resolve(project.path).replace(/'/g, "''");
    const ps = `
Add-Type -AssemblyName Microsoft.VisualBasic
[Microsoft.VisualBasic.FileIO.FileSystem]::DeleteDirectory(
  '${targetPath}',
  [Microsoft.VisualBasic.FileIO.UIOption]::OnlyErrorDialogs,
  [Microsoft.VisualBasic.FileIO.RecycleOption]::SendToRecycleBin
)
`;
    try {
      await new Promise((resolve, reject) => {
        execFile('powershell', ['-NoProfile', '-Command', ps], { windowsHide: true, timeout: 30000 }, (err, _out, stderr) => {
          if (err) return reject(new Error((stderr || err.message || '移入系统回收站失败').trim()));
          resolve(true);
        });
      });
    } catch (err) {
      return res.status(500).json({ error: `移入系统回收站失败（可能有文件被占用）：${err.message}` });
    }
  }

  deleteProject(project.id);
  res.json({ ok: true });
});

// Version history endpoints
app.post('/api/projects/:id/versions', (req, res) => {
  const updated = addProjectVersion(req.params.id, req.body || {});
  if (!updated) return res.status(404).json({ error: '项目不存在' });
  res.status(201).json(enrichProject(updated));
});

app.delete('/api/projects/:id/versions/:versionId', (req, res) => {
  const updated = deleteProjectVersion(req.params.id, req.params.versionId);
  if (!updated) return res.status(404).json({ error: '项目不存在' });
  res.json(enrichProject(updated));
});

// Process Control endpoints
app.post('/api/projects/:id/start', (req, res) => {
  const project = getProjectById(req.params.id);
  if (!project) return res.status(404).json({ error: '项目不存在' });
  const target = req.body?.target || 'backend';
  try {
    if (target === 'all') {
      if (project.combinedCommand) {
        processManager.startService(project, 'combined');
      } else {
        if (project.backend?.enabled && project.backend?.command) {
          processManager.startService(project, 'backend');
        }
        if (project.frontend?.command) {
          processManager.startService(project, 'frontend');
        }
      }
    } else {
      processManager.startService(project, target);
    }
    updateProject(project.id, { lastOpenedAt: new Date().toISOString() });
    res.json({ runtime: processManager.getProjectRuntime(project.id) });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/projects/:id/stop', async (req, res) => {
  const project = getProjectById(req.params.id);
  if (!project) return res.status(404).json({ error: '项目不存在' });
  if (normalizePath(project.path) === normalizePath(ROOT_DIR)) {
    return res.status(400).json({ error: 'Portdeck 是当前正在运行的控制台本身，不能从内部停止' });
  }
  const target = req.body?.target || 'all';
  await processManager.stopService(project.id, target);

  // Also stop matching externally-detected process(es) if requested
  try {
    const { matchesByProject } = await liveDetector.detectForProjects(
      [project],
      processManager.getManagedPids(),
      PORT,
      true
    );
    const ext = matchesByProject.get(project.id);
    if (ext) {
      const pidsToKill = new Set();
      if ((target === 'all' || target === 'frontend' || target === 'combined') && ext.frontend?.pid) {
        pidsToKill.add(ext.frontend.pid);
      }
      if ((target === 'all' || target === 'backend' || target === 'combined') && ext.backend?.pid) {
        pidsToKill.add(ext.backend.pid);
      }
      await Promise.all(
        Array.from(pidsToKill).map((pid) => liveDetector.killExternalPid(pid).catch(() => {}))
      );
    }
  } catch {}

  const { matchesByProject: afterMatches } = await liveDetector.detectForProjects(
    [project],
    processManager.getManagedPids(),
    PORT,
    true
  );
  res.json({ runtime: processManager.getProjectRuntime(project.id, afterMatches.get(project.id)) });
});

app.post('/api/system/kill-pid', async (req, res) => {
  const pid = Number(req.body?.pid);
  if (!pid) return res.status(400).json({ error: '缺少有效的 PID' });
  try {
    await liveDetector.killExternalPid(pid);
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/projects/:id/restart', async (req, res) => {
  const project = getProjectById(req.params.id);
  if (!project) return res.status(404).json({ error: '项目不存在' });
  const target = req.body?.target || 'backend';
  try {
    await processManager.stopService(project.id, target);
    processManager.startService(project, target);
    res.json({ runtime: processManager.getProjectRuntime(project.id) });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/projects/:id/logs', (req, res) => {
  res.json(processManager.getLogs(req.params.id));
});

app.delete('/api/projects/:id/logs', (req, res) => {
  processManager.clearLogs(req.params.id, req.query.target);
  res.json({ ok: true });
});

// Port & Address Visualization Management API
app.get('/api/ports', async (_req, res) => {
  try {
    reconcileStoreWithDisk(ROOT_DIR, { force: false, hubPort: PORT });
    const projects = getProjects();
    const { matchesByProject } = await liveDetector.detectForProjects(
      projects,
      processManager.getManagedPids(),
      PORT,
      true,
      ROOT_DIR
    );
    const matrix = await buildPortMatrix(projects, processManager, PORT, matchesByProject, ROOT_DIR);
    res.json(matrix);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/ports/suggest', async (req, res) => {
  try {
    const role = req.body?.role === 'backend' ? 'backend' : 'frontend';
    const projects = getProjects();
    const reserved = new Set([PORT]);
    for (const p of projects) {
      if (p.frontend?.port) reserved.add(Number(p.frontend.port));
      if (p.backend?.port) reserved.add(Number(p.backend.port));
    }
    const startPort = Number(req.body?.startPort) || (role === 'backend' ? 3001 : 5173);
    const port = await findFreePort(startPort, reserved);
    res.json({ port });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.patch('/api/projects/:id/ports', (req, res) => {
  const project = getProjectById(req.params.id);
  if (!project) return res.status(404).json({ error: '项目不存在' });

  const { frontendPort, frontendUrl, backendPort, backendHealthUrl } = req.body || {};
  const nextFrontend = { ...project.frontend };
  const nextBackend = { ...project.backend };

  if (frontendPort !== undefined) {
    const pNum = frontendPort ? Number(frontendPort) : null;
    nextFrontend.port = pNum;
    if (project.frontend?.type === 'integrated') {
      nextBackend.port = pNum;
      nextFrontend.url = pNum ? `http://localhost:${pNum}` : '';
      nextBackend.healthUrl = pNum ? `http://localhost:${pNum}` : '';
    } else if (frontendUrl === undefined && nextFrontend.url && /^https?:\/\/(?:localhost|127\.0\.0\.1):\d+/.test(nextFrontend.url) && pNum) {
      nextFrontend.url = nextFrontend.url.replace(/:\d+/, `:${pNum}`);
    }
  }
  if (frontendUrl !== undefined) {
    nextFrontend.url = String(frontendUrl).trim();
  }
  if (backendPort !== undefined) {
    const bNum = backendPort ? Number(backendPort) : null;
    nextBackend.port = bNum;
    if (project.frontend?.type === 'integrated') {
      nextFrontend.port = bNum;
      nextFrontend.url = bNum ? `http://localhost:${bNum}` : '';
    }
    if (backendHealthUrl === undefined && bNum) {
      nextBackend.healthUrl = `http://localhost:${bNum}`;
    }
  }
  if (backendHealthUrl !== undefined) {
    nextBackend.healthUrl = String(backendHealthUrl).trim();
  }

  const updated = updateProject(project.id, {
    frontend: nextFrontend,
    backend: nextBackend,
  });
  res.json(enrichProject(updated));
});

app.post('/api/ports/resolve-conflicts', async (_req, res) => {
  try {
    const projects = getProjects();
    const usedPorts = new Set([PORT]);
    const changes = [];
    const normRoot = normalizePath(ROOT_DIR);

    // Reserve all currently-live OS listening ports so newly assigned ports never collide with running services
    const { matchesByProject: beforeMatches } = await liveDetector.detectForProjects(
      projects,
      processManager.getManagedPids(),
      PORT,
      true,
      ROOT_DIR
    );
    for (const ext of beforeMatches.values()) {
      if (ext?.frontend?.detectedPort) usedPorts.add(Number(ext.frontend.detectedPort));
      if (ext?.backend?.detectedPort) usedPorts.add(Number(ext.backend.detectedPort));
    }

    // First pass: collect unique config ports and reassign duplicates (skipping Portdeck itself)
    const seen = new Set([PORT]);
    for (const p of projects) {
      if (normalizePath(p.path) === normRoot) {
        // Keep Portdeck itself pinned to its own hub port
        if (p.frontend?.port !== PORT || p.backend?.port !== PORT) {
          updateProject(p.id, {
            frontend: { ...p.frontend, type: 'integrated', port: PORT, url: `http://localhost:${PORT}` },
            backend: { ...p.backend, enabled: true, port: PORT, healthUrl: `http://localhost:${PORT}` },
          });
        }
        continue;
      }

      // Handle frontend port
      const fePort = p.frontend?.type !== 'static-html' ? p.frontend?.port : null;
      if (fePort) {
        if (seen.has(fePort)) {
          const base = fePort >= 5000 ? 5173 : fePort >= 8000 ? 8000 : 3001;
          const free = await findFreePort(base, new Set([...seen, ...usedPorts]));
          seen.add(free);
          usedPorts.add(free);
          const patch = {
            frontend: {
              ...p.frontend,
              port: free,
              url: p.frontend.url && /:\d+/.test(p.frontend.url) ? p.frontend.url.replace(/:\d+/, `:${free}`) : p.frontend.type === 'integrated' ? `http://localhost:${free}` : p.frontend.url,
            },
          };
          if (p.frontend.type === 'integrated') {
            patch.backend = { ...p.backend, port: free, healthUrl: `http://localhost:${free}` };
          }
          updateProject(p.id, patch);
          changes.push({ projectId: p.id, name: p.name, role: 'frontend', oldPort: fePort, newPort: free });
        } else {
          seen.add(fePort);
          usedPorts.add(fePort);
        }
      }

      // Handle separate backend port
      const bePort = p.backend?.enabled && p.frontend?.type !== 'integrated' ? p.backend?.port : null;
      if (bePort) {
        if (seen.has(bePort)) {
          const base = bePort >= 8000 ? 8000 : 3001;
          const free = await findFreePort(base, new Set([...seen, ...usedPorts]));
          seen.add(free);
          usedPorts.add(free);
          updateProject(p.id, {
            backend: {
              ...p.backend,
              port: free,
              healthUrl: `http://localhost:${free}`,
            },
          });
          changes.push({ projectId: p.id, name: p.name, role: 'backend', oldPort: bePort, newPort: free });
        } else {
          seen.add(bePort);
          usedPorts.add(bePort);
        }
      }
    }

    const refreshedProjects = getProjects();
    const { matchesByProject: afterMatches } = await liveDetector.detectForProjects(
      refreshedProjects,
      processManager.getManagedPids(),
      PORT,
      true,
      ROOT_DIR
    );
    const updatedMatrix = await buildPortMatrix(refreshedProjects, processManager, PORT, afterMatches, ROOT_DIR);
    const liveConflicts = updatedMatrix.portNodes
      .filter((n) => n.hasConflict)
      .map((n) => ({
        port: n.port,
        projects: n.bindings.map((b) => b.projectName),
      }));
    res.json({ changes, liveConflicts, matrix: updatedMatrix });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Git Management API
app.get('/api/git/overview', async (_req, res) => {
  try {
    const overview = await buildGitOverview(getProjects());
    res.json(overview);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/projects/:id/git', async (req, res) => {
  const project = getProjectById(req.params.id);
  if (!project) return res.status(404).json({ error: '项目不存在' });
  try {
    const detail = await getGitDetail(project.path);
    res.json(detail);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/projects/:id/git/init', async (req, res) => {
  const project = getProjectById(req.params.id);
  if (!project) return res.status(404).json({ error: '项目不存在' });
  try {
    const detail = await initGitRepo(project.path, {
      createGitignore: req.body?.createGitignore !== false,
      initialCommit: Boolean(req.body?.initialCommit),
    });
    res.json(detail);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/projects/:id/git/stage', async (req, res) => {
  const project = getProjectById(req.params.id);
  if (!project) return res.status(404).json({ error: '项目不存在' });
  try {
    const detail = await stageGitFiles(project.path, req.body?.files);
    res.json(detail);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/projects/:id/git/unstage', async (req, res) => {
  const project = getProjectById(req.params.id);
  if (!project) return res.status(404).json({ error: '项目不存在' });
  try {
    const detail = await unstageGitFiles(project.path, req.body?.files);
    res.json(detail);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/projects/:id/git/discard', async (req, res) => {
  const project = getProjectById(req.params.id);
  if (!project) return res.status(404).json({ error: '项目不存在' });
  try {
    const detail = await discardGitFile(
      project.path,
      req.body?.filePath,
      Boolean(req.body?.untracked)
    );
    res.json(detail);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/projects/:id/git/diff', async (req, res) => {
  const project = getProjectById(req.params.id);
  if (!project) return res.status(404).json({ error: '项目不存在' });
  try {
    const data = await getGitDiff(
      project.path,
      req.body?.filePath,
      Boolean(req.body?.staged),
      Boolean(req.body?.untracked)
    );
    res.json(data);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/projects/:id/git/commit/:hash', async (req, res) => {
  const project = getProjectById(req.params.id);
  if (!project) return res.status(404).json({ error: '项目不存在' });
  try {
    const data = await getCommitDiff(project.path, req.params.hash);
    res.json(data);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/projects/:id/git/commit', async (req, res) => {
  const project = getProjectById(req.params.id);
  if (!project) return res.status(404).json({ error: '项目不存在' });
  try {
    const { message, stageAll = true, recordVersion = false, version, versionLabel } = req.body || {};
    const result = await commitGitChanges(project.path, { message, stageAll });
    let updatedProject = null;
    if (recordVersion) {
      updatedProject = addProjectVersion(project.id, {
        version: version || project.version,
        label: versionLabel || 'feat',
        notes: message,
        gitCommit: result.commitHash,
        setAsCurrent: true,
      });
    }
    res.json({
      ...result,
      project: updatedProject ? enrichProject(updatedProject) : null,
    });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/projects/:id/git/checkout', async (req, res) => {
  const project = getProjectById(req.params.id);
  if (!project) return res.status(404).json({ error: '项目不存在' });
  try {
    const detail = await checkoutGitBranch(project.path, {
      branch: req.body?.branch,
      create: Boolean(req.body?.create),
    });
    res.json(detail);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/projects/:id/git/remote', async (req, res) => {
  const project = getProjectById(req.params.id);
  if (!project) return res.status(404).json({ error: '项目不存在' });
  try {
    const detail = await setGitRemote(project.path, req.body?.url || '');
    res.json(detail);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/projects/:id/git/push', async (req, res) => {
  const project = getProjectById(req.params.id);
  if (!project) return res.status(404).json({ error: '项目不存在' });
  try {
    const detail = await pushGitRepo(project.path);
    res.json(detail);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/projects/:id/git/pull', async (req, res) => {
  const project = getProjectById(req.params.id);
  if (!project) return res.status(404).json({ error: '项目不存在' });
  try {
    const detail = await pullGitRepo(project.path);
    res.json(detail);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/projects/:id/git/fetch', async (req, res) => {
  const project = getProjectById(req.params.id);
  if (!project) return res.status(404).json({ error: '项目不存在' });
  try {
    const detail = await fetchGitRepo(project.path);
    res.json(detail);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Frontend Branding (Favicon & Webpage Title) API
app.get('/api/projects/:id/branding', (req, res) => {
  const project = getProjectById(req.params.id);
  if (!project) return res.status(404).json({ error: '项目不存在' });
  try {
    const info = inspectProjectBranding(project);
    res.json(info);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/projects/:id/branding', (req, res) => {
  const project = getProjectById(req.params.id);
  if (!project) return res.status(404).json({ error: '项目不存在' });
  try {
    const result = applyProjectBranding(project, req.body || {});
    const patch = {
      branding: {
        pageTitle: result.pageTitle,
        iconDataUrl: result.iconDataUrl,
        htmlFile: result.htmlFile,
        updatedAt: result.updatedAt,
      },
    };
    if (req.body?.syncProjectName !== false && result.pageTitle) {
      patch.name = result.pageTitle;
    }
    const updated = updateProject(project.id, patch);
    res.json({
      result,
      project: enrichProject(updated),
    });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Agent Folder Scanner & Roots
app.get('/api/scan-roots', (_req, res) => {
  res.json({ scanRoots: getScanRoots() });
});

app.post('/api/scan-roots', (req, res) => {
  const { path: rootPath, label } = req.body || {};
  if (!rootPath) return res.status(400).json({ error: '请提供目录路径' });
  if (!fs.existsSync(rootPath)) return res.status(400).json({ error: '目录不存在' });
  const entry = addScanRoot(rootPath, label);
  res.status(201).json(entry);
});

app.delete('/api/scan-roots/:id', (req, res) => {
  const roots = deleteScanRoot(req.params.id);
  res.json({ scanRoots: roots });
});

app.patch('/api/scan-roots/:id', (req, res) => {
  const { label, path: rootPath } = req.body || {};
  if (rootPath && !fs.existsSync(rootPath)) {
    return res.status(400).json({ error: '目录不存在' });
  }
  const updated = updateScanRoot(req.params.id, { label, path: rootPath });
  if (!updated) return res.status(404).json({ error: '监听目录不存在' });
  res.json(updated);
});

app.post('/api/scan', (req, res) => {
  const { rootPath, maxDepth = 2 } = req.body || {};
  if (!rootPath) return res.status(400).json({ error: '请提供要扫描的根目录' });
  try {
    reconcileStoreWithDisk(ROOT_DIR, { force: true, hubPort: PORT });
    const result = scanAgentDirectory(rootPath, Math.min(Math.max(Number(maxDepth) || 2, 1), 3));
    touchLastScan();
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/scan-all', (req, res) => {
  reconcileStoreWithDisk(ROOT_DIR, { force: true, hubPort: PORT });
  const { maxDepth = 2, rootIds } = req.body || {};
  const depth = Math.min(Math.max(Number(maxDepth) || 2, 1), 3);
  const allRoots = getScanRoots();
  const targets =
    Array.isArray(rootIds) && rootIds.length > 0
      ? allRoots.filter((r) => rootIds.includes(r.id))
      : allRoots;

  if (targets.length === 0) {
    return res.status(400).json({ error: '尚未配置任何 Agent 监听目录' });
  }

  const seenPaths = new Set();
  const merged = [];
  const rootSummaries = [];

  for (const root of targets) {
    try {
      const r = scanAgentDirectory(root.path, depth);
      let added = 0;
      for (const proj of r.projects) {
        const key = proj.path.toLowerCase();
        if (seenPaths.has(key)) continue;
        seenPaths.add(key);
        added++;
        merged.push({
          ...proj,
          sourceRootLabel: root.label,
          sourceRootPath: root.path,
        });
      }
      rootSummaries.push({
        id: root.id,
        label: root.label,
        path: root.path,
        found: added,
        ok: true,
      });
    } catch (err) {
      rootSummaries.push({
        id: root.id,
        label: root.label,
        path: root.path,
        found: 0,
        ok: false,
        error: err.message,
      });
    }
  }

  merged.sort((a, b) => {
    if (a.alreadyImported !== b.alreadyImported) return a.alreadyImported ? 1 : -1;
    return new Date(b.mtime).getTime() - new Date(a.mtime).getTime();
  });

  touchLastScan();
  res.json({
    rootPath: `全部目录 (${targets.length} 个)`,
    scannedAt: new Date().toISOString(),
    totalFound: merged.length,
    newFound: merged.filter((p) => !p.alreadyImported).length,
    rootSummaries,
    projects: merged,
  });
});

app.post('/api/inspect-folder', (req, res) => {
  const { folderPath } = req.body || {};
  if (!folderPath) return res.status(400).json({ error: '请提供项目目录' });
  if (!fs.existsSync(folderPath)) return res.status(400).json({ error: '目录不存在' });
  const detected = inspectProjectDirectory(folderPath);
  if (!detected) {
    return res.json({
      detected: false,
      fallback: {
        name: path.basename(path.resolve(folderPath)),
        folderName: path.basename(path.resolve(folderPath)),
        path: path.resolve(folderPath),
        category: 'frontend',
        stack: [],
        version: '1.0.0',
      },
    });
  }
  res.json({ detected: true, project: detected });
});

// Native Windows helpers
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
    // Use PowerShell Invoke-Item -LiteralPath via env var (zero quoting issues for spaces/dots/Chinese)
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

// LAN Share Gateway API
async function buildLanStatus(forceLive = false) {
  const projects = getProjects();
  const { matchesByProject } = await liveDetector.detectForProjects(
    projects,
    processManager.getManagedPids(),
    PORT,
    forceLive,
    ROOT_DIR
  );
  lastExternalMatches = matchesByProject;

  const cfg = getLanConfig();
  const { activeIp, lanIp, tailscaleIp, interfaces } = resolveActiveLanIp(cfg);
  const hubRec = lanShareManager.getActiveRecord('hub');

  const items = projects
    .filter((p) => normalizePath(p.path) !== normalizePath(ROOT_DIR))
    .map((p) => {
      const target = resolveLanTargetForProject(p.id);
      const rec = lanShareManager.getActiveRecord(`prj:${p.id}`);
      const saved = cfg.projects?.[p.id];
      return {
        projectId: p.id,
        name: p.name,
        folderName: p.folderName,
        category: p.category,
        running: Boolean(target?.running),
        localPort: target?.port || null,
        localUrl: target?.port ? `http://localhost:${target.port}` : '',
        enabled: Boolean(rec),
        active: Boolean(rec),
        lanPort: rec?.lanPort || saved?.lanPort || null,
        lanUrl: rec ? `http://${lanIp || activeIp}:${rec.lanPort}` : null,
        tailscaleUrl: rec && tailscaleIp ? `http://${tailscaleIp}:${rec.lanPort}` : null,
        requestCount: rec?.requestCount || 0,
        lastAccessAt: rec?.lastAccessAt || null,
      };
    });

  const activePorts = [];
  if (hubRec) activePorts.push(hubRec.lanPort);
  for (const it of items) {
    if (it.active && it.lanPort) activePorts.push(it.lanPort);
  }

  return {
    interfaces,
    activeIp,
    lanIp,
    tailscaleIp,
    preferredIp: cfg.preferredIp,
    shareHub: Boolean(hubRec),
    hubLanPort: hubRec?.lanPort || cfg.hubLanPort || 4161,
    hubUrl: hubRec ? `http://${lanIp || activeIp}:${hubRec.lanPort}` : null,
    hubTailscaleUrl: hubRec && tailscaleIp ? `http://${tailscaleIp}:${hubRec.lanPort}` : null,
    hubRequestCount: hubRec?.requestCount || 0,
    activeCount: items.filter((i) => i.active).length + (hubRec ? 1 : 0),
    activePorts,
    items,
  };
}

app.get('/api/lan/status', async (req, res) => {
  try {
    const status = await buildLanStatus(req.query.refresh === '1');
    res.json(status);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/lan/config', async (req, res) => {
  try {
    const { preferredIp, shareHub, hubLanPort } = req.body || {};
    const patch = {};
    if (preferredIp !== undefined) patch.preferredIp = preferredIp;
    if (hubLanPort !== undefined && Number(hubLanPort) >= 1025 && Number(hubLanPort) <= 65000) {
      patch.hubLanPort = Number(hubLanPort);
    }
    if (shareHub !== undefined) patch.shareHub = Boolean(shareHub);

    const cfg = updateLanConfig(patch);

    if (shareHub === true || (shareHub === undefined && cfg.shareHub && hubLanPort !== undefined)) {
      const rec = await lanShareManager.startProxy({
        key: 'hub',
        isHub: true,
        preferredLanPort: cfg.hubLanPort || 4161,
        targetResolver: () => ({ port: PORT, name: 'Portdeck 控制台', running: true }),
      });
      if (rec.lanPort !== cfg.hubLanPort) {
        updateLanConfig({ hubLanPort: rec.lanPort });
      }
    } else if (shareHub === false) {
      await lanShareManager.stopProxy('hub');
    }

    const status = await buildLanStatus(false);
    broadcast('live-refresh', { ts: Date.now() });
    res.json(status);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/lan/projects/:id/toggle', async (req, res) => {
  try {
    const project = getProjectById(req.params.id);
    if (!project) return res.status(404).json({ error: '项目不存在' });

    const isSelfHub = normalizePath(project.path) === normalizePath(ROOT_DIR);
    const { enabled, lanPort } = req.body || {};

    if (isSelfHub) {
      const wantEnable = enabled !== undefined ? Boolean(enabled) : !lanShareManager.getActiveRecord('hub');
      const cfg = updateLanConfig({
        shareHub: wantEnable,
        ...(lanPort ? { hubLanPort: Number(lanPort) } : {}),
      });
      if (wantEnable) {
        const rec = await lanShareManager.startProxy({
          key: 'hub',
          isHub: true,
          preferredLanPort: cfg.hubLanPort || 4161,
          targetResolver: () => ({ port: PORT, name: 'Portdeck 控制台', running: true }),
        });
        updateLanConfig({ hubLanPort: rec.lanPort });
      } else {
        await lanShareManager.stopProxy('hub');
      }
      const status = await buildLanStatus(false);
      broadcast('live-refresh', { ts: Date.now() });
      return res.json(status);
    }

    const key = `prj:${project.id}`;
    const current = lanShareManager.getActiveRecord(key);
    const wantEnable = enabled !== undefined ? Boolean(enabled) : !current;
    const saved = getLanConfig().projects?.[project.id];

    if (wantEnable) {
      const rec = await lanShareManager.startProxy({
        key,
        projectId: project.id,
        preferredLanPort: lanPort ? Number(lanPort) : saved?.lanPort || null,
        targetResolver: () => resolveLanTargetForProject(project.id),
      });
      setProjectLanConfig(project.id, { enabled: true, lanPort: rec.lanPort });
    } else {
      await lanShareManager.stopProxy(key);
      setProjectLanConfig(project.id, { enabled: false, lanPort: current?.lanPort || saved?.lanPort });
    }

    const status = await buildLanStatus(false);
    broadcast('live-refresh', { ts: Date.now() });
    res.json(status);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/lan/share-all-running', async (_req, res) => {
  try {
    const statusBefore = await buildLanStatus(true);
    let startedCount = 0;
    for (const item of statusBefore.items) {
      if (!item.running || item.active) continue;
      const rec = await lanShareManager.startProxy({
        key: `prj:${item.projectId}`,
        projectId: item.projectId,
        preferredLanPort: item.lanPort || null,
        targetResolver: () => resolveLanTargetForProject(item.projectId),
      });
      setProjectLanConfig(item.projectId, { enabled: true, lanPort: rec.lanPort });
      startedCount++;
    }
    const status = await buildLanStatus(false);
    broadcast('live-refresh', { ts: Date.now() });
    res.json({ startedCount, ...status });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/lan/stop-all', async (_req, res) => {
  try {
    await lanShareManager.stopAll();
    const cfg = getLanConfig();
    const nextProjects = {};
    for (const [pid, entry] of Object.entries(cfg.projects || {})) {
      nextProjects[pid] = { ...entry, enabled: false };
    }
    updateLanConfig({ shareHub: false, projects: nextProjects });
    const status = await buildLanStatus(false);
    broadcast('live-refresh', { ts: Date.now() });
    res.json(status);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

async function restoreSavedLanShares() {
  try {
    const cfg = getLanConfig();
    if (cfg.shareHub) {
      await lanShareManager.startProxy({
        key: 'hub',
        isHub: true,
        preferredLanPort: cfg.hubLanPort || 4161,
        targetResolver: () => ({ port: PORT, name: 'Portdeck 控制台', running: true }),
      });
    }
    for (const [pid, entry] of Object.entries(cfg.projects || {})) {
      if (!entry?.enabled) continue;
      const proj = getProjectById(pid);
      if (!proj || proj.trashed) continue;
      await lanShareManager.startProxy({
        key: `prj:${pid}`,
        projectId: pid,
        preferredLanPort: entry.lanPort || null,
        targetResolver: () => resolveLanTargetForProject(pid),
      });
    }
  } catch (err) {
    console.error('[Portdeck] Failed to restore LAN shares:', err?.message || err);
  }
}

// Remote Networked Computers (DeskCraft Remote Agent Integration) API
function sanitizeRemoteNode(node) {
  if (!node) return null;
  const { token, ...rest } = node;
  return {
    ...rest,
    tokenMasked: maskToken(token),
    hasToken: Boolean(token),
  };
}

app.get('/api/remote-nodes', (_req, res) => {
  const netInfo = resolveActiveLanIp();
  const nodes = getRemoteNodes().map(sanitizeRemoteNode);
  res.json({
    localHost: {
      hostname: os.hostname(),
      lanIp: netInfo.lanIp,
      tailscaleIp: netInfo.tailscaleIp,
    },
    nodes,
  });
});

app.get('/api/remote-nodes/discover', (_req, res) => {
  const existing = getRemoteNodes();
  const existingKeys = new Set(existing.map((n) => `${n.host.toLowerCase()}:${Number(n.port)}`));
  const peers = discoverDeskcraftPeers().map(({ token, ...p }) => ({
    ...p,
    alreadyAdded: existingKeys.has(`${p.host.toLowerCase()}:${Number(p.port)}`),
  }));
  res.json({ peers });
});

app.post('/api/remote-nodes/import-discovered', async (req, res) => {
  try {
    const targetHosts = Array.isArray(req.body?.hosts) ? req.body.hosts.map((h) => String(h).toLowerCase()) : null;
    const discovered = discoverDeskcraftPeers();
    const toImport = targetHosts
      ? discovered.filter((p) => targetHosts.includes(`${p.host.toLowerCase()}:${p.port}`) || targetHosts.includes(p.host.toLowerCase()))
      : discovered;

    const imported = [];
    for (const p of toImport) {
      const saved = addRemoteNode({
        name: p.name,
        host: p.host,
        port: p.port,
        token: p.token,
      });
      imported.push(sanitizeRemoteNode(saved));
    }
    res.status(201).json({
      imported,
      nodes: getRemoteNodes().map(sanitizeRemoteNode),
    });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/remote-nodes/test', async (req, res) => {
  try {
    const { nodeId, host, port = 3848, token } = req.body || {};
    let target = { host, port, token };
    if (nodeId) {
      const saved = getRemoteNodeById(nodeId);
      if (!saved) return res.status(404).json({ error: '远程节点不存在' });
      target = { host: host || saved.host, port: port || saved.port, token: token || saved.token };
    }
    const info = await testRemoteNodeConnection(target);
    res.json({ ok: true, info });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/remote-nodes', async (req, res) => {
  try {
    const saved = addRemoteNode(req.body || {});
    res.status(201).json(sanitizeRemoteNode(saved));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.patch('/api/remote-nodes/:id', (req, res) => {
  const updated = updateRemoteNode(req.params.id, req.body || {});
  if (!updated) return res.status(404).json({ error: '远程节点不存在' });
  res.json(sanitizeRemoteNode(updated));
});

app.delete('/api/remote-nodes/:id', (req, res) => {
  deleteRemoteNode(req.params.id);
  res.json({ ok: true, nodes: getRemoteNodes().map(sanitizeRemoteNode) });
});

app.post('/api/remote-nodes/:id/inspect', async (req, res) => {
  const node = getRemoteNodeById(req.params.id);
  if (!node) return res.status(404).json({ error: '远程节点不存在' });
  const scanRoots = Array.isArray(req.body?.scanRoots) ? req.body.scanRoots : node.scanRoots || [];
  try {
    const snapshot = await inspectRemoteNode(node, scanRoots);
    const updated = updateRemoteNode(node.id, {
      online: true,
      lastSyncedAt: snapshot.inspectedAt,
      lastSnapshot: snapshot,
      lastError: '',
      ...(snapshot.scanRoots?.length && (!node.scanRoots || node.scanRoots.length === 0)
        ? { scanRoots: snapshot.scanRoots }
        : {}),
    });
    res.json({ ok: true, node: sanitizeRemoteNode(updated) });
  } catch (err) {
    const updated = updateRemoteNode(node.id, {
      online: false,
      lastError: err.message,
    });
    res.status(502).json({
      error: err.message,
      node: sanitizeRemoteNode(updated),
    });
  }
});

app.post('/api/remote-nodes/inspect-all', async (_req, res) => {
  const nodes = getRemoteNodes();
  const results = await Promise.all(
    nodes.map(async (node) => {
      try {
        const snapshot = await inspectRemoteNode(node, node.scanRoots || []);
        const updated = updateRemoteNode(node.id, {
          online: true,
          lastSyncedAt: snapshot.inspectedAt,
          lastSnapshot: snapshot,
          lastError: '',
        });
        return { id: node.id, ok: true, node: sanitizeRemoteNode(updated) };
      } catch (err) {
        const updated = updateRemoteNode(node.id, {
          online: false,
          lastError: err.message,
        });
        return { id: node.id, ok: false, error: err.message, node: sanitizeRemoteNode(updated) };
      }
    })
  );
  res.json({
    results,
    nodes: getRemoteNodes().map(sanitizeRemoteNode),
  });
});

app.post('/api/remote-nodes/:id/start-project', async (req, res) => {
  const node = getRemoteNodeById(req.params.id);
  if (!node) return res.status(404).json({ error: '远程节点不存在' });
  try {
    const result = await startRemoteProject(node, req.body || {});
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/remote-nodes/:id/kill-pid', async (req, res) => {
  const node = getRemoteNodeById(req.params.id);
  if (!node) return res.status(404).json({ error: '远程节点不存在' });
  try {
    const result = await killRemotePid(node, req.body?.pid);
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/remote-nodes/:id/exec', async (req, res) => {
  const node = getRemoteNodeById(req.params.id);
  if (!node) return res.status(404).json({ error: '远程节点不存在' });
  const command = String(req.body?.command || '').trim();
  if (!command) return res.status(400).json({ error: '请输入要执行的命令' });
  try {
    const result = await execRemotePowerShell(node, command, {
      cwd: req.body?.cwd || '',
      sessionId: req.body?.sessionId || `portdeck-term-${node.id}`,
      timeoutMs: 25000,
    });
    res.json(result);
  } catch (err) {
    res.status(502).json({ error: err.message });
  }
});

app.post('/api/remote-nodes/:id/browse', async (req, res) => {
  const node = getRemoteNodeById(req.params.id);
  if (!node) return res.status(404).json({ error: '远程节点不存在' });
  try {
    const data = await browseRemoteDirectory(node, req.body?.path || '');
    res.json(data);
  } catch (err) {
    res.status(502).json({ error: err.message });
  }
});

// Built-in Static Preview Proxy: /preview/:id/*
// Lets any static HTML project (index.html, web_dashboard.html, etc.) open cleanly over HTTP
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

// Serve built frontend in production
const DIST_DIR = path.join(ROOT_DIR, 'dist');
if (fs.existsSync(path.join(DIST_DIR, 'index.html'))) {
  app.use(express.static(DIST_DIR));
  app.get('/{*splat}', (req, res, next) => {
    if (req.path.startsWith('/api/') || req.path.startsWith('/preview/')) return next();
    res.sendFile(path.join(DIST_DIR, 'index.html'));
  });
}

const server = app.listen(PORT, '127.0.0.1', () => {
  console.log(`Portdeck API & Preview server running at http://localhost:${PORT}`);
  restoreSavedLanShares();
});

// Background watcher: reconcile disk changes + detect externally started/stopped services every 6s when UI is connected
let lastLiveSignature = '';
const liveWatchTimer = setInterval(async () => {
  if (sseClients.size === 0) return;
  try {
    const syncReport = reconcileStoreWithDisk(ROOT_DIR, { force: false, hubPort: PORT });
    const projects = getProjects();
    const { matchesByProject, unmatchedProcesses } = await liveDetector.detectForProjects(
      projects,
      processManager.getManagedPids(),
      PORT,
      true,
      ROOT_DIR
    );
    lastExternalMatches = matchesByProject;
    const sigParts = [];
    for (const [pid, m] of matchesByProject.entries()) {
      sigParts.push(`${pid}:${m.frontend?.pid || ''}:${m.frontend?.detectedPort || ''}:${m.backend?.pid || ''}:${m.backend?.detectedPort || ''}`);
    }
    sigParts.sort();
    sigParts.push(`c:${projects.length}`);
    sigParts.push(`u:${unmatchedProcesses.map((u) => `${u.pid}:${u.ports.join(',')}`).sort().join('|')}`);
    const sig = sigParts.join(';');
    if (syncReport.changed || sig !== lastLiveSignature) {
      lastLiveSignature = sig;
      broadcast('live-refresh', { ts: Date.now(), syncReport });
    }
  } catch {}
}, 6000);

async function shutdown() {
  clearInterval(liveWatchTimer);
  console.log('\nShutting down Portdeck and child services...');
  await lanShareManager.stopAll();
  await processManager.stopAll();
  server.close(() => process.exit(0));
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
process.on('uncaughtException', (err) => {
  console.error('[Portdeck] Uncaught exception:', err?.stack || err);
});
process.on('unhandledRejection', (reason) => {
  console.error('[Portdeck] Unhandled rejection:', reason);
});
