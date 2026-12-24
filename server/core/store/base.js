import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const ROOT_DIR = path.resolve(__dirname, '..', '..', '..');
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
      remoteNodes: Array.isArray(parsed.remoteNodes) ? parsed.remoteNodes : [],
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
