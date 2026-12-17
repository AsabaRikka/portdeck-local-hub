import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT_DIR, getProjects } from './core/store.js';
import { broadcast, getSseClientCount } from './core/eventBus.js';
import {
  PORT,
  setLastExternalMatches,
  restoreSavedLanShares,
  restoreAutoStartProjects,
} from './core/runtimeContext.js';
import { reconcileStoreWithDisk, reconcileLivePortsToStore } from './services/reconciler.js';
import { processManager } from './services/processManager.js';
import { liveDetector } from './services/liveDetector.js';
import { lanShareManager } from './services/lanShareManager.js';

import { registerSystemRoutes } from './routes/systemRoutes.js';
import { registerProjectsRoutes } from './routes/projectsRoutes.js';
import { registerProcessRoutes } from './routes/processRoutes.js';
import { registerPortsRoutes } from './routes/portsRoutes.js';
import { registerGitRoutes } from './routes/gitRoutes.js';
import { registerBrandingRoutes } from './routes/brandingRoutes.js';
import { registerScanRoutes } from './routes/scanRoutes.js';
import { registerLanShareRoutes } from './routes/lanShareRoutes.js';
import { registerRemoteNodeRoutes } from './routes/remoteNodeRoutes.js';

const app = express();
app.use(cors());
app.use(express.json({ limit: '5mb' }));

// Pipe process manager events to connected SSE clients
processManager.on('status', (data) => broadcast('status', data));
processManager.on('log', (data) => broadcast('log', data));

// Mount modular domain routes
registerSystemRoutes(app);
registerProjectsRoutes(app);
registerProcessRoutes(app);
registerPortsRoutes(app);
registerGitRoutes(app);
registerBrandingRoutes(app);
registerScanRoutes(app);
registerLanShareRoutes(app);
registerRemoteNodeRoutes(app);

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
  restoreAutoStartProjects();
});

server.on('error', (err) => {
  if (err && err.code === 'EADDRINUSE') {
    console.log(`[Portdeck] Port ${PORT} is already in use; exiting duplicate instance cleanly.`);
    process.exit(0);
  }
  console.error('[Portdeck] Server error:', err?.stack || err);
  process.exit(1);
});

// Background watcher: reconcile disk changes + detect externally started/stopped services every 6s when UI is connected
let lastLiveSignature = '';
const liveWatchTimer = setInterval(async () => {
  if (getSseClientCount() === 0) return;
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
    const livePortSync = reconcileLivePortsToStore(matchesByProject, ROOT_DIR, PORT);
    if (livePortSync.changed) {
      syncReport.changed = true;
      syncReport.updated = [...(syncReport.updated || []), ...livePortSync.updated];
    }
    setLastExternalMatches(matchesByProject);
    const sigParts = [];
    for (const [pid, m] of matchesByProject.entries()) {
      sigParts.push(
        `${pid}:${m.frontend?.pid || ''}:${m.frontend?.detectedPort || ''}:${m.backend?.pid || ''}:${m.backend?.detectedPort || ''}`
      );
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
