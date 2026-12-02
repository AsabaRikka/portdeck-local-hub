import fs from 'node:fs';
import path from 'node:path';
import { readStore, writeStore, normalizePath } from '../core/store.js';
import { inspectProjectDirectory } from './scanner/index.js';
import { detectViteConfigPort } from './scanner/detectors.js';

let lastAutoReconcileAt = 0;
const AUTO_RECONCILE_TTL_MS = 5000;

const WATCHED_CONFIG_FILES = [
  'package.json',
  'vite.config.ts',
  'vite.config.js',
  'vite.config.mjs',
  'next.config.mjs',
  'next.config.js',
  'next.config.ts',
  'server/index.js',
  'server/index.mjs',
  'server/index.ts',
  'server/server.js',
  'server/server.mjs',
  'server.js',
  'server.mjs',
  'backend/index.js',
  'backend/index.mjs',
  'hub.py',
  'server.py',
  'app.py',
  'main.py',
  'web.py',
  'launch_studio.py',
  'launch_dashboard.py',
  'start.py',
];

function isDirectoryEmptyOrMissing(dirPath) {
  if (!dirPath) return { gone: true, reason: 'missing-path' };
  try {
    if (!fs.existsSync(dirPath)) return { gone: true, reason: 'deleted' };
    const stat = fs.statSync(dirPath);
    if (!stat.isDirectory()) return { gone: true, reason: 'not-directory' };
    const entries = fs.readdirSync(dirPath);
    const meaningful = entries.filter((name) => !name.startsWith('.'));
    if (meaningful.length === 0) return { gone: true, reason: 'emptied' };

    // On Windows, editing a file inside a folder does NOT update the folder's mtime.
    // Check key config/entry files so port/script edits trigger automatic sync.
    let maxMtimeMs = stat.mtimeMs;
    for (const rel of WATCHED_CONFIG_FILES) {
      try {
        const fp = path.join(dirPath, rel);
        if (fs.existsSync(fp)) {
          const fst = fs.statSync(fp);
          if (fst.mtimeMs > maxMtimeMs) maxMtimeMs = fst.mtimeMs;
        }
      } catch {}
    }
    for (const name of meaningful) {
      if (/\.(?:bat|cmd)$/i.test(name)) {
        try {
          const fst = fs.statSync(path.join(dirPath, name));
          if (fst.mtimeMs > maxMtimeMs) maxMtimeMs = fst.mtimeMs;
        } catch {}
      }
    }

    return { gone: false, mtimeMs: maxMtimeMs, rootMtimeMs: stat.mtimeMs };
  } catch {
    return { gone: true, reason: 'inaccessible' };
  }
}

/**
 * Reconcile projects.json with the real filesystem state:
 * 1. Remove projects whose directory was deleted or completely emptied (e.g. merged away).
 * 2. Refresh metadata / ports / commands when a project's config or entry files were modified on disk.
 * 3. Auto-restore previously trashed projects if their folder was actively rebuilt/merged AFTER trashedAt.
 */
export function reconcileStoreWithDisk(hubRootDir = '', options = {}) {
  const { force = false, hubPort = 4160 } = options;
  const now = Date.now();
  if (!force && now - lastAutoReconcileAt < AUTO_RECONCILE_TTL_MS) {
    return { changed: false, removed: [], restored: [], updated: [] };
  }
  lastAutoReconcileAt = now;

  const store = readStore();
  const normHub = hubRootDir ? normalizePath(hubRootDir) : '';
  const removed = [];
  const restored = [];
  const updated = [];
  let dirty = false;

  const nextProjects = [];

  for (const p of store.projects) {
    const isSelf = Boolean(normHub && normalizePath(p.path) === normHub);
    if (isSelf) {
      nextProjects.push(p);
      continue;
    }

    const check = isDirectoryEmptyOrMissing(p.path);
    if (check.gone) {
      removed.push({
        id: p.id,
        name: p.name,
        folderName: p.folderName,
        path: p.path,
        wasTrashed: Boolean(p.trashed),
        reason: check.reason,
      });
      dirty = true;
      continue;
    }

    const trashedMs = p.trashedAt ? Date.parse(p.trashedAt) || 0 : 0;
    const syncedMs = p.diskSyncedAt ? Date.parse(p.diskSyncedAt) || 0 : Date.parse(p.updatedAt || '') || 0;
    const modifiedAfterTrash = Boolean(p.trashed && trashedMs > 0 && check.mtimeMs > trashedMs + 5000);
    const modifiedSinceSync = check.mtimeMs > syncedMs + 2000;

    let current = p;

    const shouldInspect = (!p.trashed && (force || modifiedSinceSync)) || modifiedAfterTrash;
    if (shouldInspect) {
      const det = inspectProjectDirectory(p.path, p.folderName);

      if (det) {
        const changes = [];
        const patch = {};

        if (modifiedAfterTrash) {
          const meaningfulChange =
            det.name !== p.name ||
            det.description !== p.description ||
            det.backend?.command !== p.backend?.command ||
            det.category !== p.category;
          if (meaningfulChange) {
            patch.trashed = false;
            patch.trashedAt = null;
            restored.push({ id: p.id, name: det.name || p.name, folderName: p.folderName });
          }
        }

        const willBeActive = patch.trashed === false || !p.trashed;
        const allowTechSync = force || modifiedSinceSync || modifiedAfterTrash;
        if (willBeActive) {
          if (det.name && det.name !== p.name && (modifiedSinceSync || modifiedAfterTrash)) {
            patch.name = det.name;
            changes.push('name');
          }
          if (det.description && det.description !== p.description && allowTechSync) {
            patch.description = det.description;
            changes.push('description');
          }
          if (det.category && det.category !== p.category && allowTechSync) {
            patch.category = det.category;
            changes.push('category');
          }
          if (det.stack?.length && JSON.stringify(det.stack) !== JSON.stringify(p.stack || []) && allowTechSync) {
            patch.stack = det.stack;
            changes.push('stack');
          }

          // Sync backend port & command when disk config changed
          const nextBackend = { ...(p.backend || {}) };
          let backendChanged = false;
          if (det.backend?.enabled && det.backend.command && det.backend.command !== p.backend?.command && allowTechSync) {
            nextBackend.enabled = true;
            nextBackend.command = det.backend.command;
            backendChanged = true;
          }
          if (det.backend?.enabled && det.backend.port && det.backend.port !== p.backend?.port && allowTechSync) {
            if (det.backend.port !== hubPort) {
              nextBackend.port = det.backend.port;
              if (det.backend.healthUrl || !nextBackend.healthUrl || /^https?:\/\/(?:localhost|127\.0\.0\.1):\d+/.test(nextBackend.healthUrl)) {
                nextBackend.healthUrl = det.backend.healthUrl || `http://localhost:${det.backend.port}`;
              }
              backendChanged = true;
            }
          }
          if (backendChanged) {
            patch.backend = nextBackend;
            changes.push('backend');
          }

          // Sync frontend port & entryFile:
          // - Always sync `integrated` single-port apps when disk port changes
          // - For `dev-server` apps, only sync when the config file was actually modified on disk
          //   AND explicitly declares a port (so conflict-resolved ports like 5176/5177 aren't clobbered by default 5173)
          const nextFrontend = { ...(p.frontend || {}) };
          let frontendChanged = false;
          const explicitDevPort =
            det.frontend?.type === 'dev-server' ? detectViteConfigPort(p.path)?.vitePort || null : null;
          const shouldSyncFrontendPort =
            det.frontend?.type === 'integrated'
              ? Boolean(det.frontend.port && allowTechSync)
              : Boolean(explicitDevPort && (modifiedSinceSync || modifiedAfterTrash));
          const targetFrontendPort =
            det.frontend?.type === 'integrated' ? det.frontend.port : explicitDevPort;

          if (
            shouldSyncFrontendPort &&
            targetFrontendPort &&
            targetFrontendPort !== p.frontend?.port &&
            targetFrontendPort !== hubPort
          ) {
            if (det.frontend.type === 'integrated') {
              nextFrontend.type = 'integrated';
            }
            nextFrontend.port = targetFrontendPort;
            if (
              det.frontend.type === 'integrated' ||
              (nextFrontend.url && /^https?:\/\/(?:localhost|127\.0\.0\.1):\d+/.test(nextFrontend.url))
            ) {
              nextFrontend.url = det.frontend.url || `http://localhost:${targetFrontendPort}`;
            }
            frontendChanged = true;
          }
          if (det.frontend?.entryFile && det.frontend.entryFile !== p.frontend?.entryFile && allowTechSync) {
            nextFrontend.entryFile = det.frontend.entryFile;
            frontendChanged = true;
          }
          if (frontendChanged) {
            patch.frontend = nextFrontend;
            changes.push('frontend');
          }

          if (det.combinedCommand !== undefined && det.combinedCommand !== (p.combinedCommand || '') && allowTechSync) {
            patch.combinedCommand = det.combinedCommand;
            changes.push('combinedCommand');
          }
        }

        if (Object.keys(patch).length > 0) {
          const iso = new Date().toISOString();
          current = {
            ...p,
            ...patch,
            diskSyncedAt: iso,
            updatedAt: iso,
          };
          dirty = true;
          if (changes.length > 0 && patch.trashed !== false) {
            updated.push({ id: p.id, name: current.name, folderName: p.folderName, fields: changes });
          }
        } else if (!p.trashed && modifiedSinceSync) {
          current = { ...p, diskSyncedAt: new Date().toISOString() };
          dirty = true;
        }
      }
    }

    nextProjects.push(current);
  }

  if (dirty) {
    store.projects = nextProjects;
    writeStore(store);
  }

  return {
    changed: dirty,
    removed,
    restored,
    updated,
  };
}

/**
 * Auto-sync live OS-detected ports back into projects.json when a strong-matched process
 * (exact path or distinctive script match) is actively listening on a different port than configured.
 */
export function reconcileLivePortsToStore(matchesByProject, hubRootDir = '', hubPort = 4160) {
  if (!matchesByProject || matchesByProject.size === 0) {
    return { changed: false, updated: [] };
  }

  const store = readStore();
  const normHub = hubRootDir ? normalizePath(hubRootDir) : '';
  const updated = [];
  let dirty = false;

  const nextProjects = store.projects.map((p) => {
    if (p.trashed) return p;
    if (normHub && normalizePath(p.path) === normHub) return p;

    const match = matchesByProject.get(p.id);
    if (!match) return p;

    const nextFrontend = { ...(p.frontend || {}) };
    const nextBackend = { ...(p.backend || {}) };
    const fields = [];

    // Sync frontend port when a strong-matched frontend dev server is listening on a new port
    const liveFe = match.frontend;
    if (
      liveFe &&
      liveFe.matchStrength === 'strong' &&
      liveFe.detectedPort &&
      liveFe.detectedPort !== hubPort &&
      p.frontend?.type !== 'static-html' &&
      Number(p.frontend?.port) !== Number(liveFe.detectedPort)
    ) {
      nextFrontend.port = Number(liveFe.detectedPort);
      if (nextFrontend.url && /^https?:\/\/(?:localhost|127\.0\.0\.1):\d+/.test(nextFrontend.url)) {
        nextFrontend.url = nextFrontend.url.replace(/:\d+/, `:${liveFe.detectedPort}`);
      } else if (p.frontend?.type === 'integrated') {
        nextFrontend.url = `http://localhost:${liveFe.detectedPort}`;
      }
      fields.push('frontendPort');
    }

    // Sync backend port (and integrated frontend port) when a strong-matched backend process is on a new port
    const liveBe = match.backend;
    if (
      liveBe &&
      liveBe.matchStrength === 'strong' &&
      liveBe.detectedPort &&
      liveBe.detectedPort !== hubPort &&
      p.backend?.enabled &&
      Number(p.backend?.port) !== Number(liveBe.detectedPort)
    ) {
      nextBackend.port = Number(liveBe.detectedPort);
      if (!nextBackend.healthUrl || /^https?:\/\/(?:localhost|127\.0\.0\.1):\d+/.test(nextBackend.healthUrl)) {
        nextBackend.healthUrl = `http://localhost:${liveBe.detectedPort}`;
      }
      if (p.frontend?.type === 'integrated') {
        nextFrontend.port = Number(liveBe.detectedPort);
        nextFrontend.url = `http://localhost:${liveBe.detectedPort}`;
      }
      fields.push('backendPort');
    }

    if (fields.length === 0) return p;

    dirty = true;
    updated.push({ id: p.id, name: p.name, folderName: p.folderName, fields });
    return {
      ...p,
      frontend: nextFrontend,
      backend: nextBackend,
      updatedAt: new Date().toISOString(),
    };
  });

  if (dirty) {
    store.projects = nextProjects;
    writeStore(store);
  }

  return { changed: dirty, updated };
}
