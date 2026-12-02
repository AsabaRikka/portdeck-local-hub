import fs from 'node:fs';
import path from 'node:path';
import {
  ROOT_DIR,
  getScanRoots,
  addScanRoot,
  updateScanRoot,
  deleteScanRoot,
  touchLastScan,
} from '../core/store.js';
import { PORT } from '../core/runtimeContext.js';
import { reconcileStoreWithDisk } from '../services/reconciler.js';
import { scanAgentDirectory, inspectProjectDirectory } from '../services/scanner/index.js';

export function registerScanRoutes(app) {
  app.get('/api/scan-roots', (_req, res) => {
    res.json({ scanRoots: getScanRoots() });
  });

  app.post('/api/scan-roots', (req, res) => {
    const { path: rootPath, label } = req.body || {};
    if (!rootPath) return res.status(400).json({ error: '请提供目录路径' });
    if (!fs.existsSync(rootPath)) return res.status(400).json({ error: '目录不存在' });
    res.status(201).json(addScanRoot(rootPath, label));
  });

  app.delete('/api/scan-roots/:id', (req, res) => {
    res.json({ scanRoots: deleteScanRoot(req.params.id) });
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
}
