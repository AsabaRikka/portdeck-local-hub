import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import {
  ROOT_DIR,
  normalizePath,
  readStore,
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
} from '../core/store.js';
import { broadcast } from '../core/eventBus.js';
import {
  PORT,
  setLastExternalMatches,
  resolveActiveLanIp,
  enrichProject,
} from '../core/runtimeContext.js';
import { reconcileStoreWithDisk, reconcileLivePortsToStore } from '../services/reconciler.js';
import { processManager } from '../services/processManager.js';
import { liveDetector } from '../services/liveDetector.js';

export function registerProjectsRoutes(app) {
  app.get('/api/projects', async (req, res) => {
    const force = req.query.refresh === '1';
    const syncReport = reconcileStoreWithDisk(ROOT_DIR, { force, hubPort: PORT });
    let store = readStore();
    let activeProjects = store.projects.filter((p) => !p.trashed);
    const { matchesByProject, unmatchedProcesses } = await liveDetector.detectForProjects(
      activeProjects,
      processManager.getManagedPids(),
      PORT,
      force,
      ROOT_DIR
    );
    const livePortSync = reconcileLivePortsToStore(matchesByProject, ROOT_DIR, PORT);
    if (livePortSync.changed) {
      store = readStore();
      activeProjects = store.projects.filter((p) => !p.trashed);
      syncReport.changed = true;
      syncReport.updated = [...(syncReport.updated || []), ...livePortSync.updated];
    }
    const trashedProjects = store.projects.filter((p) => Boolean(p.trashed));
    setLastExternalMatches(matchesByProject);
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

  app.post('/api/projects/sync', async (_req, res) => {
    try {
      const syncReport = reconcileStoreWithDisk(ROOT_DIR, { force: true, hubPort: PORT });
      let store = readStore();
      let activeProjects = store.projects.filter((p) => !p.trashed);
      const { matchesByProject, unmatchedProcesses } = await liveDetector.detectForProjects(
        activeProjects,
        processManager.getManagedPids(),
        PORT,
        true,
        ROOT_DIR
      );
      const livePortSync = reconcileLivePortsToStore(matchesByProject, ROOT_DIR, PORT);
      if (livePortSync.changed) {
        store = readStore();
        activeProjects = store.projects.filter((p) => !p.trashed);
        syncReport.changed = true;
        syncReport.updated = [...(syncReport.updated || []), ...livePortSync.updated];
      }
      const trashedProjects = store.projects.filter((p) => Boolean(p.trashed));
      setLastExternalMatches(matchesByProject);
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
        imported: result.imported.map((p) => enrichProject(p)),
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
}
