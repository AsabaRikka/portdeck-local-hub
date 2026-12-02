import fs from 'node:fs';
import { readStore, writeStore, normalizePath } from '../core/store.js';
import { inspectProjectDirectory } from './scanner/index.js';

let lastAutoReconcileAt = 0;
const AUTO_RECONCILE_TTL_MS = 5000;

function isDirectoryEmptyOrMissing(dirPath) {
  if (!dirPath) return { gone: true, reason: 'missing-path' };
  try {
    if (!fs.existsSync(dirPath)) return { gone: true, reason: 'deleted' };
    const stat = fs.statSync(dirPath);
    if (!stat.isDirectory()) return { gone: true, reason: 'not-directory' };
    const entries = fs.readdirSync(dirPath);
    const meaningful = entries.filter((name) => !name.startsWith('.'));
    if (meaningful.length === 0) return { gone: true, reason: 'emptied' };
    return { gone: false, mtimeMs: stat.mtimeMs };
  } catch {
    return { gone: true, reason: 'inaccessible' };
  }
}

/**
 * Reconcile projects.json with the real filesystem state:
 * 1. Remove projects whose directory was deleted or completely emptied (e.g. merged away).
 * 2. Refresh metadata / ports / commands when a project's directory was modified/merged on disk.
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

    // Check if directory was updated since last sync or since trashedAt
    const trashedMs = p.trashedAt ? Date.parse(p.trashedAt) || 0 : 0;
    const syncedMs = p.diskSyncedAt ? Date.parse(p.diskSyncedAt) || 0 : Date.parse(p.updatedAt || '') || 0;
    const modifiedAfterTrash = Boolean(p.trashed && trashedMs > 0 && check.mtimeMs > trashedMs + 5000);
    const modifiedSinceSync = check.mtimeMs > syncedMs + 2000;

    let current = p;

    // Inspect when active & (forced or modified on disk), OR when trashed & modified after trash
    const shouldInspect = (!p.trashed && (force || modifiedSinceSync)) || modifiedAfterTrash;
    if (shouldInspect) {
      const det = inspectProjectDirectory(p.path, p.folderName);

      // If an active project was stripped of all web entry files (not even static HTML or server script),
      // treat it as removed only if it has no remaining runnable files at all.
      if (det) {
        const changes = [];
        const patch = {};

        // Auto-restore a previously trashed project if its directory was genuinely rebuilt/merged after trashing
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

        // Only sync metadata for active projects (or projects being restored right now)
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

          // Sync backend port & command when disk config changed (e.g. project 63 merged Curio -> :3001, project 58 -> :8788)
          const nextBackend = { ...(p.backend || {}) };
          let backendChanged = false;
          if (det.backend?.enabled && det.backend.command && det.backend.command !== p.backend?.command && (modifiedSinceSync || modifiedAfterTrash)) {
            nextBackend.enabled = true;
            nextBackend.command = det.backend.command;
            backendChanged = true;
          }
          if (det.backend?.enabled && det.backend.port && det.backend.port !== p.backend?.port && (modifiedSinceSync || modifiedAfterTrash)) {
            // Avoid accidentally moving a project onto Portdeck's own port
            if (det.backend.port !== hubPort) {
              nextBackend.port = det.backend.port;
              if (det.backend.healthUrl) nextBackend.healthUrl = det.backend.healthUrl;
              backendChanged = true;
            }
          }
          if (backendChanged) {
            patch.backend = nextBackend;
            changes.push('backend');
          }

          // Sync integrated single-port frontend with backend port & entryFile
          const nextFrontend = { ...(p.frontend || {}) };
          let frontendChanged = false;
          if (det.frontend?.type === 'integrated' && det.frontend.port && det.frontend.port !== p.frontend?.port && allowTechSync) {
            if (det.frontend.port !== hubPort) {
              nextFrontend.type = 'integrated';
              nextFrontend.port = det.frontend.port;
              nextFrontend.url = det.frontend.url || `http://localhost:${det.frontend.port}`;
              frontendChanged = true;
            }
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
          // Stamp diskSyncedAt so we don't re-inspect unchanged dirs every 5s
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
    changed: removed.length > 0 || restored.length > 0 || updated.length > 0,
    removed,
    restored,
    updated,
  };
}
