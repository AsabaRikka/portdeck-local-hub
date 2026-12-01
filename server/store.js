import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const ROOT_DIR = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT_DIR, 'data');
const DATA_FILE = path.join(DATA_DIR, 'projects.json');

export function normalizePath(p) {
  if (!p) return '';
  return path.resolve(p).replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
}

function getDefaultData() {
  const parentDir = path.resolve(ROOT_DIR, '..');
  return {
    version: 1,
    scanRoots: [
      {
        id: 'default-parent',
        label: path.basename(parentDir) || 'Agent Workspace',
        path: parentDir,
        addedAt: new Date().toISOString(),
      },
    ],
    projects: [],
    lastScanAt: null,
  };
}

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

export function readStore() {
  ensureDataDir();
  if (!fs.existsSync(DATA_FILE)) {
    const initial = getDefaultData();
    writeStore(initial);
    return initial;
  }
  try {
    const raw = fs.readFileSync(DATA_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return {
      version: 1,
      scanRoots: Array.isArray(parsed.scanRoots) ? parsed.scanRoots : getDefaultData().scanRoots,
      projects: Array.isArray(parsed.projects) ? parsed.projects : [],
      lastScanAt: parsed.lastScanAt || null,
      lanConfig: parsed.lanConfig && typeof parsed.lanConfig === 'object' ? parsed.lanConfig : undefined,
    };
  } catch {
    const fallback = getDefaultData();
    writeStore(fallback);
    return fallback;
  }
}

export function writeStore(data) {
  ensureDataDir();
  const tmpFile = `${DATA_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpFile, DATA_FILE);
}

export function generateId(prefix = 'prj') {
  return `${prefix}_${crypto.randomBytes(5).toString('hex')}`;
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

const PALETTES = ['cobalt', 'emerald', 'slate', 'amber', 'rose', 'teal'];

function pickColorSeed(name) {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  }
  return PALETTES[hash % PALETTES.length];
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
  const existingMap = new Map(
    store.projects.map((p) => [normalizePath(p.path), p])
  );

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

export function getScanRoots() {
  return readStore().scanRoots;
}

export function addScanRoot(rootPath, label) {
  const store = readStore();
  const resolved = path.resolve(rootPath);
  const norm = normalizePath(resolved);
  const exists = store.scanRoots.find((r) => normalizePath(r.path) === norm);
  if (exists) return exists;

  const entry = {
    id: generateId('root'),
    label: (label || path.basename(resolved) || resolved).trim(),
    path: resolved,
    addedAt: new Date().toISOString(),
  };
  store.scanRoots.push(entry);
  writeStore(store);
  return entry;
}

export function deleteScanRoot(id) {
  const store = readStore();
  store.scanRoots = store.scanRoots.filter((r) => r.id !== id);
  writeStore(store);
  return store.scanRoots;
}

export function updateScanRoot(id, patch) {
  const store = readStore();
  const root = store.scanRoots.find((r) => r.id === id);
  if (!root) return null;
  if (patch.label !== undefined) root.label = String(patch.label).trim() || root.label;
  if (patch.path !== undefined && patch.path.trim()) {
    root.path = path.resolve(patch.path.trim());
  }
  writeStore(store);
  return root;
}

export function touchLastScan() {
  const store = readStore();
  store.lastScanAt = new Date().toISOString();
  writeStore(store);
  return store.lastScanAt;
}

const DEFAULT_LAN_CONFIG = {
  preferredIp: '',
  shareHub: false,
  hubLanPort: 4161,
  projects: {},
};

export function getLanConfig() {
  const store = readStore();
  const raw = store.lanConfig && typeof store.lanConfig === 'object' ? store.lanConfig : {};
  return {
    preferredIp: typeof raw.preferredIp === 'string' ? raw.preferredIp : '',
    shareHub: Boolean(raw.shareHub),
    hubLanPort: Number(raw.hubLanPort) || 4161,
    projects: raw.projects && typeof raw.projects === 'object' ? { ...raw.projects } : {},
  };
}

export function updateLanConfig(patch) {
  const store = readStore();
  const cur = getLanConfig();
  const next = {
    ...cur,
    ...(patch.preferredIp !== undefined ? { preferredIp: String(patch.preferredIp || '').trim() } : {}),
    ...(patch.shareHub !== undefined ? { shareHub: Boolean(patch.shareHub) } : {}),
    ...(patch.hubLanPort !== undefined && Number(patch.hubLanPort) >= 1025
      ? { hubLanPort: Number(patch.hubLanPort) }
      : {}),
    projects: patch.projects ? { ...patch.projects } : { ...cur.projects },
  };
  store.lanConfig = next;
  writeStore(store);
  return next;
}

export function setProjectLanConfig(projectId, entry) {
  const cur = getLanConfig();
  const nextProjects = { ...cur.projects };
  if (!entry || !entry.enabled) {
    if (entry?.lanPort) {
      nextProjects[projectId] = { enabled: false, lanPort: Number(entry.lanPort) };
    } else {
      delete nextProjects[projectId];
    }
  } else {
    nextProjects[projectId] = {
      enabled: true,
      lanPort: entry.lanPort ? Number(entry.lanPort) : undefined,
    };
  }
  return updateLanConfig({ projects: nextProjects });
}
