import { readStore, writeStore, generateId } from './base.js';

export function getRemoteNodes() {
  const store = readStore();
  return Array.isArray(store.remoteNodes) ? store.remoteNodes : [];
}

export function getRemoteNodeById(id) {
  return getRemoteNodes().find((n) => n.id === id) || null;
}

export function addRemoteNode(input) {
  const store = readStore();
  const list = Array.isArray(store.remoteNodes) ? store.remoteNodes : [];
  const host = String(input.host || '').trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '');
  const port = Number(input.port || 3848);
  const token = String(input.token || '').trim();
  if (!host || !token) throw new Error('请填写远程主机地址和访问密钥 Token');

  const existing = list.find(
    (n) => n.host.toLowerCase() === host.toLowerCase() && Number(n.port) === port
  );
  if (existing) {
    existing.name = String(input.name || existing.name || host).trim();
    existing.token = token;
    if (Array.isArray(input.scanRoots)) existing.scanRoots = input.scanRoots.filter(Boolean);
    existing.updatedAt = new Date().toISOString();
    store.remoteNodes = list;
    writeStore(store);
    return existing;
  }

  const now = new Date().toISOString();
  const node = {
    id: generateId('node'),
    name: String(input.name || host).trim(),
    host,
    port,
    token,
    scanRoots: Array.isArray(input.scanRoots) ? input.scanRoots.filter(Boolean) : [],
    online: false,
    lastSyncedAt: null,
    lastSnapshot: null,
    createdAt: now,
    updatedAt: now,
  };
  list.push(node);
  store.remoteNodes = list;
  writeStore(store);
  return node;
}

export function updateRemoteNode(id, patch) {
  const store = readStore();
  const list = Array.isArray(store.remoteNodes) ? store.remoteNodes : [];
  const node = list.find((n) => n.id === id);
  if (!node) return null;
  if (patch.name !== undefined) node.name = String(patch.name).trim() || node.name;
  if (patch.host !== undefined) {
    node.host = String(patch.host).trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '') || node.host;
  }
  if (patch.port !== undefined && Number(patch.port) > 0) node.port = Number(patch.port);
  if (patch.token !== undefined && String(patch.token).trim()) node.token = String(patch.token).trim();
  if (patch.scanRoots !== undefined && Array.isArray(patch.scanRoots)) {
    node.scanRoots = patch.scanRoots.filter(Boolean);
  }
  if (patch.online !== undefined) node.online = Boolean(patch.online);
  if (patch.lastSyncedAt !== undefined) node.lastSyncedAt = patch.lastSyncedAt;
  if (patch.lastSnapshot !== undefined) node.lastSnapshot = patch.lastSnapshot;
  if (patch.lastError !== undefined) node.lastError = patch.lastError;
  node.updatedAt = new Date().toISOString();
  store.remoteNodes = list;
  writeStore(store);
  return node;
}

export function deleteRemoteNode(id) {
  const store = readStore();
  store.remoteNodes = (store.remoteNodes || []).filter((n) => n.id !== id);
  writeStore(store);
  return true;
}
