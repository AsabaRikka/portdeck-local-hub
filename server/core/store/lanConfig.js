import { readStore, writeStore } from './base.js';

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
