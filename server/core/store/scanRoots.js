import path from 'node:path';
import { readStore, writeStore, generateId, normalizePath } from './base.js';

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
