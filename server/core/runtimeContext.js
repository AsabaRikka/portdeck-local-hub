import {
  ROOT_DIR,
  normalizePath,
  getProjects,
  getProjectById,
  getLanConfig,
} from './store.js';
import { processManager } from '../services/processManager.js';
import { liveDetector } from '../services/liveDetector.js';
import { lanShareManager, getNetworkInterfaces } from '../services/lanShareManager.js';

export const PORT = Number(process.env.PORT || 4160);

let lastExternalMatches = new Map();

export function getLastExternalMatches() {
  return lastExternalMatches;
}

export function setLastExternalMatches(matches) {
  lastExternalMatches = matches || new Map();
}

export function resolveActiveLanIp(lanCfg = getLanConfig()) {
  const ifaces = getNetworkInterfaces();
  const preferred = lanCfg.preferredIp;
  const physicalLan = ifaces.find((i) => i.kind === 'lan');
  const tailscaleIface = ifaces.find(
    (i) => /tailscale/i.test(i.name) || /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(i.address)
  );
  const preferredIsLan = preferred && ifaces.some((i) => i.address === preferred && i.kind === 'lan');
  const lanIp = preferredIsLan ? preferred : physicalLan?.address || null;
  const tailscaleIp = tailscaleIface?.address || null;
  const activeIp =
    preferred && ifaces.some((i) => i.address === preferred)
      ? preferred
      : lanIp || tailscaleIp || ifaces[0]?.address || '127.0.0.1';
  return { activeIp, lanIp: lanIp || activeIp, tailscaleIp, interfaces: ifaces };
}

export function resolveLanTargetForProject(projectId) {
  const project = getProjectById(projectId);
  if (!project) return null;
  const isSelfHub = normalizePath(project.path) === normalizePath(ROOT_DIR);
  if (isSelfHub) {
    return { port: PORT, name: project.name, running: true };
  }
  if (project.frontend?.type === 'static-html') {
    const entry = (project.frontend.entryFile || 'index.html').replace(/^\/+/, '');
    const encoded = entry.split('/').map(encodeURIComponent).join('/');
    return {
      port: PORT,
      name: project.name,
      running: true,
      staticPreviewPrefix: `/preview/${encodeURIComponent(project.id)}`,
      staticEntryPath: `/preview/${encodeURIComponent(project.id)}/${encoded}`,
    };
  }
  const ext = lastExternalMatches.get(project.id) || null;
  const rt = processManager.getProjectRuntime(project.id, ext);
  const fePort =
    (rt.frontend.status === 'running' && rt.frontend.detectedPort) ||
    (rt.combined.status === 'running' && rt.combined.detectedPort) ||
    (project.frontend?.type === 'integrated' && rt.backend.status === 'running' && rt.backend.detectedPort) ||
    (rt.backend.status === 'running' && !project.frontend?.port && rt.backend.detectedPort) ||
    project.frontend?.port ||
    (project.frontend?.type === 'integrated' ? project.backend?.port : null) ||
    project.backend?.port ||
    null;
  const running = Boolean(
    rt.frontend.status === 'running' ||
      rt.combined.status === 'running' ||
      (project.frontend?.type === 'integrated' && rt.backend.status === 'running') ||
      (rt.backend.status === 'running' && !project.frontend?.command)
  );
  const feHost =
    (rt.frontend.status === 'running' && rt.frontend.detectedHost) ||
    (rt.combined.status === 'running' && rt.combined.detectedHost) ||
    (project.frontend?.type === 'integrated' && rt.backend.status === 'running' && rt.backend.detectedHost) ||
    (rt.backend.status === 'running' && !project.frontend?.port && rt.backend.detectedHost) ||
    '127.0.0.1';
  return {
    port: fePort ? Number(fePort) : null,
    host: feHost,
    name: project.name,
    running,
  };
}

export function getProjectLanShareInfo(projectId, isSelfHub, netInfo) {
  const { lanIp, activeIp, tailscaleIp } = netInfo;
  const key = isSelfHub ? 'hub' : `prj:${projectId}`;
  const rec = lanShareManager.getActiveRecord(key);
  if (!rec) {
    const cfg = getLanConfig();
    const savedPort = isSelfHub ? cfg.hubLanPort : cfg.projects?.[projectId]?.lanPort || null;
    return {
      active: false,
      lanPort: savedPort,
      lanUrl: null,
      tailscaleUrl: null,
      requestCount: 0,
      lastAccessAt: null,
    };
  }
  const primaryLanIp = lanIp || activeIp;
  return {
    active: true,
    lanPort: rec.lanPort,
    lanUrl: `http://${primaryLanIp}:${rec.lanPort}`,
    tailscaleUrl: tailscaleIp ? `http://${tailscaleIp}:${rec.lanPort}` : null,
    requestCount: rec.requestCount,
    lastAccessAt: rec.lastAccessAt,
  };
}

export function enrichProject(project, externalMatch = null, netInfoOverride = null) {
  const isSelfHub = normalizePath(project.path) === normalizePath(ROOT_DIR);
  let runtime = processManager.getProjectRuntime(project.id, externalMatch);
  if (isSelfHub) {
    const selfInfo = {
      status: 'running',
      pid: process.pid,
      startedAt: null,
      detectedUrl: `http://localhost:${PORT}`,
      detectedPort: PORT,
      exitCode: null,
      external: false,
      isSelfHub: true,
      liveTitle: 'Portdeck · 本地 Web 项目控制台',
    };
    runtime = {
      frontend: selfInfo,
      backend: selfInfo,
      combined: selfInfo,
      anyRunning: true,
    };
  }
  const netInfo = netInfoOverride || resolveActiveLanIp();
  return {
    ...project,
    isSelfHub,
    runtime,
    lanShare: getProjectLanShareInfo(project.id, isSelfHub, netInfo),
  };
}

export async function buildLanStatus(forceLive = false) {
  const projects = getProjects();
  const { matchesByProject } = await liveDetector.detectForProjects(
    projects,
    processManager.getManagedPids(),
    PORT,
    forceLive,
    ROOT_DIR
  );
  setLastExternalMatches(matchesByProject);

  const cfg = getLanConfig();
  const { activeIp, lanIp, tailscaleIp, interfaces } = resolveActiveLanIp(cfg);
  const hubRec = lanShareManager.getActiveRecord('hub');

  const items = projects
    .filter((p) => normalizePath(p.path) !== normalizePath(ROOT_DIR))
    .map((p) => {
      const target = resolveLanTargetForProject(p.id);
      const rec = lanShareManager.getActiveRecord(`prj:${p.id}`);
      const saved = cfg.projects?.[p.id];
      return {
        projectId: p.id,
        name: p.name,
        folderName: p.folderName,
        category: p.category,
        running: Boolean(target?.running),
        localPort: target?.port || null,
        localUrl: target?.port ? `http://localhost:${target.port}` : '',
        enabled: Boolean(rec),
        active: Boolean(rec),
        lanPort: rec?.lanPort || saved?.lanPort || null,
        lanUrl: rec ? `http://${lanIp || activeIp}:${rec.lanPort}` : null,
        tailscaleUrl: rec && tailscaleIp ? `http://${tailscaleIp}:${rec.lanPort}` : null,
        requestCount: rec?.requestCount || 0,
        lastAccessAt: rec?.lastAccessAt || null,
      };
    });

  const activePorts = [];
  if (hubRec) activePorts.push(hubRec.lanPort);
  for (const it of items) {
    if (it.active && it.lanPort) activePorts.push(it.lanPort);
  }

  return {
    interfaces,
    activeIp,
    lanIp,
    tailscaleIp,
    preferredIp: cfg.preferredIp,
    shareHub: Boolean(hubRec),
    hubLanPort: hubRec?.lanPort || cfg.hubLanPort || 4161,
    hubUrl: hubRec ? `http://${lanIp || activeIp}:${hubRec.lanPort}` : null,
    hubTailscaleUrl: hubRec && tailscaleIp ? `http://${tailscaleIp}:${hubRec.lanPort}` : null,
    hubRequestCount: hubRec?.requestCount || 0,
    activeCount: items.filter((i) => i.active).length + (hubRec ? 1 : 0),
    activePorts,
    items,
  };
}

export async function restoreSavedLanShares() {
  try {
    const cfg = getLanConfig();
    if (cfg.shareHub) {
      await lanShareManager.startProxy({
        key: 'hub',
        isHub: true,
        preferredLanPort: cfg.hubLanPort || 4161,
        targetResolver: () => ({ port: PORT, name: 'Portdeck 控制台', running: true }),
      });
    }
    for (const [pid, entry] of Object.entries(cfg.projects || {})) {
      if (!entry?.enabled) continue;
      const proj = getProjectById(pid);
      if (!proj || proj.trashed) continue;
      await lanShareManager.startProxy({
        key: `prj:${pid}`,
        projectId: pid,
        preferredLanPort: entry.lanPort || null,
        targetResolver: () => resolveLanTargetForProject(pid),
      });
    }
  } catch (err) {
    console.error('[Portdeck] Failed to restore LAN shares:', err?.message || err);
  }
}
