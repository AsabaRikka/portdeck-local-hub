import path from 'node:path';
import { readStore, writeStore, generateId, normalizePath } from './base.js';

const PALETTES = ['cobalt', 'emerald', 'slate', 'amber', 'rose', 'teal'];

function pickColorSeed(name) {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  }
  return PALETTES[hash % PALETTES.length];
}

export function getProjects({ includeTrashed = false } = {}) {
  const all = readStore().projects;
  return includeTrashed ? all : all.filter((p) => !p.trashed);
}

export function getTrashedProjects() {
  return readStore().projects.filter((p) => Boolean(p.trashed));
}

export function trashProject(id, reason = '') {
  const store = readStore();
  const project = store.projects.find((p) => p.id === id);
  if (!project) return null;
  project.trashed = true;
  project.pinned = false;
  project.autoStart = false;
  project.trashedAt = new Date().toISOString();
  project.trashReason = String(reason || '').trim();
  project.updatedAt = new Date().toISOString();
  writeStore(store);
  return project;
}

export function restoreProject(id) {
  const store = readStore();
  const project = store.projects.find((p) => p.id === id);
  if (!project) return null;
  project.trashed = false;
  project.trashedAt = null;
  project.trashReason = '';
  project.updatedAt = new Date().toISOString();
  writeStore(store);
  return project;
}

export function restoreAllTrashed() {
  const store = readStore();
  let count = 0;
  const now = new Date().toISOString();
  for (const p of store.projects) {
    if (p.trashed) {
      p.trashed = false;
      p.trashedAt = null;
      p.trashReason = '';
      p.updatedAt = now;
      count++;
    }
  }
  writeStore(store);
  return count;
}

export function emptyTrashRecords() {
  const store = readStore();
  const before = store.projects.length;
  store.projects = store.projects.filter((p) => !p.trashed);
  writeStore(store);
  return before - store.projects.length;
}

export function getProjectById(id) {
  return readStore().projects.find((p) => p.id === id) || null;
}

export function normalizeProjectInput(input) {
  const now = new Date().toISOString();
  const absPath = input.path ? path.resolve(input.path) : '';
  const folderName = input.folderName || (absPath ? path.basename(absPath) : 'custom-project');
  const name = (input.name || folderName).trim();
  const version = (input.version || '1.0.0').trim();

  const initialVersions =
    Array.isArray(input.versions) && input.versions.length > 0
      ? input.versions
      : [
          {
            id: generateId('ver'),
            version,
            label: 'release',
            notes: input.initialNote || '首次导入至 Portdeck 项目控制台',
            createdAt: now,
            gitCommit: input.gitCommit || undefined,
          },
        ];

  return {
    id: input.id || generateId('prj'),
    name,
    folderName,
    path: absPath,
    description: (input.description || '').trim(),
    category: input.category || 'frontend',
    tags: Array.isArray(input.tags) ? input.tags.filter(Boolean) : [],
    stack: Array.isArray(input.stack) ? input.stack.filter(Boolean) : [],
    pinned: Boolean(input.pinned),
    autoStart: Boolean(input.autoStart),
    colorSeed: input.colorSeed || pickColorSeed(name),
    version,
    versions: initialVersions,
    frontend: {
      type: input.frontend?.type || 'dev-server',
      entryFile: input.frontend?.entryFile || '',
      command: input.frontend?.command || '',
      cwd: input.frontend?.cwd || '',
      port: input.frontend?.port ? Number(input.frontend.port) : null,
      url: input.frontend?.url || '',
    },
    backend: {
      enabled: Boolean(input.backend?.enabled),
      command: input.backend?.command || '',
      cwd: input.backend?.cwd || '',
      port: input.backend?.port ? Number(input.backend.port) : null,
      healthUrl: input.backend?.healthUrl || '',
    },
    combinedCommand: input.combinedCommand || '',
    quickLinks: Array.isArray(input.quickLinks) ? input.quickLinks : [],
    trashed: Boolean(input.trashed),
    trashedAt: input.trashedAt || null,
    trashReason: input.trashReason || '',
    createdAt: input.createdAt || now,
    updatedAt: now,
    lastOpenedAt: input.lastOpenedAt || null,
  };
}

export function addProject(input) {
  const store = readStore();
  const project = normalizeProjectInput(input);
  store.projects.unshift(project);
  writeStore(store);
  return project;
}

export function batchImportProjects(items) {
  const store = readStore();
  const existingMap = new Map(store.projects.map((p) => [normalizePath(p.path), p]));

  const imported = [];
  const skipped = [];

  for (const item of items) {
    const key = normalizePath(item.path);
    if (key && existingMap.has(key)) {
      skipped.push(existingMap.get(key));
      continue;
    }
    const project = normalizeProjectInput(item);
    store.projects.unshift(project);
    if (key) existingMap.set(key, project);
    imported.push(project);
  }

  store.lastScanAt = new Date().toISOString();
  writeStore(store);
  return { imported, skipped };
}

export function updateProject(id, patch) {
  const store = readStore();
  const idx = store.projects.findIndex((p) => p.id === id);
  if (idx === -1) return null;

  const existing = store.projects[idx];
  const updated = {
    ...existing,
    ...patch,
    ...(patch.autoStart !== undefined ? { autoStart: Boolean(patch.autoStart) } : {}),
    id: existing.id,
    frontend: patch.frontend ? { ...existing.frontend, ...patch.frontend } : existing.frontend,
    backend: patch.backend ? { ...existing.backend, ...patch.backend } : existing.backend,
    updatedAt: new Date().toISOString(),
  };

  store.projects[idx] = updated;
  writeStore(store);
  return updated;
}

export function deleteProject(id) {
  const store = readStore();
  const idx = store.projects.findIndex((p) => p.id === id);
  if (idx === -1) return false;
  store.projects.splice(idx, 1);
  writeStore(store);
  return true;
}

export function addProjectVersion(projectId, entry) {
  const store = readStore();
  const project = store.projects.find((p) => p.id === projectId);
  if (!project) return null;

  const newVersion = {
    id: generateId('ver'),
    version: (entry.version || project.version || '1.0.0').trim(),
    label: entry.label || 'release',
    notes: (entry.notes || '').trim(),
    createdAt: new Date().toISOString(),
    gitCommit: entry.gitCommit || undefined,
  };

  project.versions = [newVersion, ...(project.versions || [])];
  if (entry.setAsCurrent !== false) {
    project.version = newVersion.version;
  }
  project.updatedAt = new Date().toISOString();
  writeStore(store);
  return project;
}

export function deleteProjectVersion(projectId, versionId) {
  const store = readStore();
  const project = store.projects.find((p) => p.id === projectId);
  if (!project) return null;
  project.versions = (project.versions || []).filter((v) => v.id !== versionId);
  if (project.versions.length > 0) {
    project.version = project.versions[0].version;
  }
  project.updatedAt = new Date().toISOString();
  writeStore(store);
  return project;
}
