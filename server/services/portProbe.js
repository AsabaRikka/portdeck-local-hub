import net from 'node:net';
import { execFile } from 'node:child_process';
import { normalizePath } from '../core/store.js';

/**
 * Probe whether a local TCP port is actively listening on 127.0.0.1 or ::1.
 */
export function isPortOpen(port, timeoutMs = 250) {
  return new Promise((resolve) => {
    if (!port || port < 1 || port > 65535) return resolve(false);
    let settled = false;
    const done = (val) => {
      if (!settled) {
        settled = true;
        resolve(val);
      }
    };

    const tryHost = (host, onFail) => {
      const socket = new net.Socket();
      socket.setTimeout(timeoutMs);
      socket.once('connect', () => {
        socket.destroy();
        done(true);
      });
      socket.once('timeout', () => {
        socket.destroy();
        onFail();
      });
      socket.once('error', () => {
        socket.destroy();
        onFail();
      });
      socket.connect(port, host);
    };

    tryHost('127.0.0.1', () => {
      tryHost('::1', () => done(false));
    });
  });
}

/**
 * Get a map of listening TCP ports -> PID on Windows using netstat -ano -p tcp.
 */
export function getListeningPortPids() {
  return new Promise((resolve) => {
    const map = new Map();
    if (process.platform !== 'win32') return resolve(map);

    execFile('netstat', ['-ano'], { windowsHide: true, timeout: 3000 }, (err, stdout) => {
      if (err || !stdout) return resolve(map);
      const lines = stdout.split(/\r?\n/);
      for (const line of lines) {
        if (!line.includes('LISTENING')) continue;
        const parts = line.trim().split(/\s+/);
        // Format: TCP 127.0.0.1:4160 0.0.0.0:0 LISTENING 12345  OR  TCP [::1]:5175 [::]:0 LISTENING 32496
        if (parts.length >= 5 && parts[0].toUpperCase() === 'TCP') {
          const localAddr = parts[1];
          const pid = Number(parts[4]);
          const portMatch = localAddr.match(/:(\d+)$/);
          if (portMatch) {
            const port = Number(portMatch[1]);
            if (!map.has(port)) map.set(port, pid);
          }
        }
      }
      resolve(map);
    });
  });
}

/**
 * Find the next port starting at `startPort` that is neither in `reservedPorts`
 * nor currently listening on the OS.
 */
export async function findFreePort(startPort, reservedPorts = new Set(), maxAttempts = 200) {
  let candidate = startPort;
  for (let i = 0; i < maxAttempts; i++, candidate++) {
    if (candidate > 65000) break;
    if (reservedPorts.has(candidate)) continue;
    const open = await isPortOpen(candidate, 180);
    if (!open) return candidate;
  }
  return startPort + 100;
}

/**
 * Build a complete port & address visualization snapshot for all projects.
 */
export async function buildPortMatrix(projects, processManager, hubPort = 4160, externalMatches = new Map(), hubRootDir = '') {
  const osPortPids = await getListeningPortPids();
  const normHubRoot = hubRootDir ? normalizePath(hubRootDir) : '';

  // Gather all ports referenced across projects
  const uniquePorts = new Set([hubPort]);
  const bindings = [];

  for (const p of projects) {
    // Portdeck itself is rendered as the dedicated system node on hubPort; never bind it to user pools
    if (normHubRoot && normalizePath(p.path) === normHubRoot) continue;
    const extMatch = externalMatches.get(p.id) || null;
    const rt = processManager.getProjectRuntime(p.id, extMatch);

    // Frontend port binding (skip for single-port integrated projects where backend owns the same port)
    const feLivePort = Number(rt.frontend.detectedPort || rt.combined.detectedPort || 0) || null;
    const beCandidatePort = Number(rt.backend.detectedPort || rt.combined.detectedPort || p.backend?.port || 0) || null;
    const isSinglePortIntegrated =
      p.frontend?.type === 'integrated' &&
      p.backend?.enabled &&
      Boolean(beCandidatePort) &&
      (!feLivePort || feLivePort === beCandidatePort);
    const feConfigPort = Number(p.frontend?.port || 0) || null;
    const fePort = feLivePort || feConfigPort || (p.frontend?.type === 'static-html' ? hubPort : null);
    const feRunning =
      rt.frontend.status === 'running' ||
      rt.combined.status === 'running' ||
      (p.frontend?.type === 'integrated' && rt.backend.status === 'running') ||
      p.frontend?.type === 'static-html';
    const feExternalLive = Boolean(
      extMatch?.frontend &&
      processManager.getServiceStatus(p.id, 'frontend').status !== 'running' &&
      processManager.getServiceStatus(p.id, 'combined').status !== 'running'
    );

    if (fePort && p.frontend?.type !== 'static-html' && !isSinglePortIntegrated) {
      uniquePorts.add(fePort);
      bindings.push({
        key: `${p.id}:frontend`,
        projectId: p.id,
        projectName: p.name,
        folderName: p.folderName,
        category: p.category,
        role: 'frontend',
        port: fePort,
        configuredPort: feConfigPort,
        livePort: feLivePort,
        pinned: Boolean(p.pinned),
        managedRunning: feRunning,
        isExternalLive: feExternalLive,
        managedPid: rt.frontend.pid || rt.combined.pid || (p.frontend?.type === 'integrated' ? rt.backend.pid : null),
        url:
          rt.frontend.detectedUrl ||
          rt.combined.detectedUrl ||
          p.frontend?.url ||
          `http://localhost:${fePort}`,
      });
    }

    // Backend port binding (avoid duplicate binding on same port for integrated python/node servers)
    if (p.backend?.enabled) {
      const beLivePort = Number(rt.backend.detectedPort || rt.combined.detectedPort || 0) || null;
      const beConfigPort = Number(p.backend?.port || 0) || null;
      const bePort = beLivePort || beConfigPort || null;
      const beExternalLive = Boolean(
        extMatch?.backend &&
        processManager.getServiceStatus(p.id, 'backend').status !== 'running' &&
        processManager.getServiceStatus(p.id, 'combined').status !== 'running'
      );
      if (bePort) {
        uniquePorts.add(bePort);
        const sameAsFrontend = fePort === bePort && p.frontend?.type === 'integrated';
        bindings.push({
          key: `${p.id}:backend`,
          projectId: p.id,
          projectName: p.name,
          folderName: p.folderName,
          category: p.category,
          role: sameAsFrontend ? 'fullstack-single' : 'backend',
          port: bePort,
          configuredPort: beConfigPort,
          livePort: beLivePort,
          pinned: Boolean(p.pinned),
          managedRunning: rt.backend.status === 'running' || rt.combined.status === 'running',
          isExternalLive: beExternalLive,
          managedPid: rt.backend.pid || rt.combined.pid || null,
          url: rt.backend.detectedUrl || p.backend?.healthUrl || `http://localhost:${bePort}`,
        });
      }
    }
  }

  // Probe all unique ports in parallel
  const listeningMap = new Map();
  await Promise.all(
    Array.from(uniquePorts).map(async (port) => {
      const open = osPortPids.has(port) || (await isPortOpen(port, 200));
      listeningMap.set(port, open);
    })
  );

  // Deduplicate bindings where a single integrated server serves both FE & BE on the same port
  const dedupedBindings = [];
  const seenProjectPort = new Set();
  for (const b of bindings) {
    const ppKey = `${b.projectId}:${b.port}`;
    if (seenProjectPort.has(ppKey)) {
      // Upgrade existing entry to fullstack-single
      const prev = dedupedBindings.find((x) => x.projectId === b.projectId && x.port === b.port);
      if (prev) prev.role = 'fullstack-single';
      continue;
    }
    seenProjectPort.add(ppKey);
    dedupedBindings.push(b);
  }

  // Group by port to detect conflicts (multiple distinct projects sharing one port)
  const portGroupsMap = new Map();
  for (const b of dedupedBindings) {
    if (!portGroupsMap.has(b.port)) {
      portGroupsMap.set(b.port, []);
    }
    portGroupsMap.get(b.port).push(b);
  }

  const portNodes = [];
  const conflictPorts = new Set();
  const conflicts = [];

  for (const [port, list] of portGroupsMap.entries()) {
    const distinctProjects = new Set(list.map((x) => x.projectId));
    const hasConflict = distinctProjects.size > 1;
    if (hasConflict) conflictPorts.add(port);

    const anyManagedRunning = list.some((x) => x.managedRunning);
    const isListening = Boolean(listeningMap.get(port));
    const externalPid = osPortPids.get(port) || null;
    const isExternalOccupied = isListening && !anyManagedRunning && port !== hubPort;

    let status = 'idle';
    if (hasConflict) status = 'conflict';
    else if (anyManagedRunning) status = 'managed-live';
    else if (isExternalOccupied) status = 'external-occupied';

    portNodes.push({
      port,
      status,
      hasConflict,
      isListening,
      isExternalOccupied,
      externalPid,
      roles: Array.from(new Set(list.map((x) => x.role))),
      bindings: list,
    });

    if (hasConflict) {
      // Sort bindings by keeper priority: live running > pinned > order
      const sorted = [...list].sort((a, b) => {
        if (Boolean(a.managedRunning) !== Boolean(b.managedRunning)) return a.managedRunning ? -1 : 1;
        if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
        return 0;
      });
      const runningCount = sorted.filter((b) => b.managedRunning).length;
      const idleCount = sorted.length - runningCount;

      let reason = 'idle-vs-idle';
      let reasonLabel = `${sorted.length} 个待机项目配置了相同端口 :${port}`;
      if (runningCount >= 2) {
        reason = 'live-vs-live';
        reasonLabel = `${runningCount} 个正在运行的服务同时关联到 :${port}，需改配并重启其中一个`;
      } else if (runningCount === 1 && idleCount >= 1) {
        reason = 'live-vs-idle';
        reasonLabel = `「${sorted[0].projectName}」正在运行占用 :${port}，另有 ${idleCount} 个待机项目也配置了此端口`;
      }

      const plannedBindings = sorted.map((b, idx) => {
        let plannedAction = 'reassign';
        if (idx === 0) {
          plannedAction = 'keep';
        } else if (b.managedRunning) {
          plannedAction = 'restart-needed';
        }
        return { ...b, plannedAction };
      });

      const keeper = plannedBindings[0];
      const movers = plannedBindings.filter((b) => b.plannedAction === 'reassign');
      const restarters = plannedBindings.filter((b) => b.plannedAction === 'restart-needed');

      const planParts = [];
      if (keeper) {
        planParts.push(`保留「${keeper.projectName}」在 :${port}`);
      }
      if (movers.length > 0) {
        planParts.push(`自动将 ${movers.map((m) => `「${m.projectName}」`).join('、')} 改配到空闲端口`);
      }
      if (restarters.length > 0) {
        planParts.push(`${restarters.map((r) => `「${r.projectName}」`).join('、')} 当前正在运行，需停止并重启切换到新端口`);
      }

      conflicts.push({
        port,
        isListening,
        externalPid,
        reason,
        reasonLabel,
        autoResolvable: movers.length > 0,
        recommendedPlan: planParts.join('；'),
        bindings: plannedBindings,
      });
    }
  }

  conflicts.sort((a, b) => a.port - b.port);

  // Add Portdeck hub itself as a system node
  portNodes.push({
    port: hubPort,
    status: 'system',
    hasConflict: false,
    isListening: true,
    isExternalOccupied: false,
    externalPid: process.pid,
    roles: ['system'],
    bindings: [
      {
        key: 'portdeck:hub',
        projectId: 'portdeck-hub',
        projectName: 'Portdeck 控制台 & 静态预览代理',
        folderName: 'project 60',
        category: 'fullstack',
        role: 'system',
        port: hubPort,
        managedRunning: true,
        managedPid: process.pid,
        url: `http://localhost:${hubPort}`,
      },
    ],
  });

  portNodes.sort((a, b) => a.port - b.port);

  // Per-project enriched address & port rows
  const projectRows = projects.map((p) => {
    const rt = processManager.getProjectRuntime(p.id, externalMatches.get(p.id));
    const fePort = rt.frontend.detectedPort || rt.combined.detectedPort || p.frontend?.port || null;
    const bePort = rt.backend.detectedPort || rt.combined.detectedPort || p.backend?.port || null;

    let frontendUrl = '';
    if (p.frontend?.type === 'static-html') {
      const entry = (p.frontend.entryFile || 'index.html').replace(/^\/+/, '');
      const encoded = entry.split('/').map(encodeURIComponent).join('/');
      frontendUrl = `http://localhost:${hubPort}/preview/${encodeURIComponent(p.id)}/${encoded}`;
    } else if (rt.frontend.status === 'running' && rt.frontend.detectedUrl) {
      frontendUrl = rt.frontend.detectedUrl;
    } else if (rt.combined.status === 'running' && rt.combined.detectedUrl) {
      frontendUrl = rt.combined.detectedUrl;
    } else if (p.frontend?.type === 'integrated') {
      frontendUrl =
        (rt.backend.status === 'running' && rt.backend.detectedUrl) ||
        p.frontend.url ||
        (bePort ? `http://localhost:${bePort}` : '');
    } else {
      frontendUrl = p.frontend?.url || (fePort ? `http://localhost:${fePort}` : '');
    }

    const backendUrl = p.backend?.enabled
      ? (rt.backend.status === 'running' && rt.backend.detectedUrl) ||
        p.backend.healthUrl ||
        (bePort ? `http://localhost:${bePort}` : '')
      : '';

    const feLive =
      p.frontend?.type === 'static-html'
        ? true
        : rt.frontend.status === 'running' ||
          rt.combined.status === 'running' ||
          (p.frontend?.type === 'integrated' && rt.backend.status === 'running') ||
          Boolean(fePort && listeningMap.get(fePort));

    const beLive = p.backend?.enabled
      ? rt.backend.status === 'running' ||
        rt.combined.status === 'running' ||
        Boolean(bePort && listeningMap.get(bePort))
      : false;

    const feConflict = Boolean(fePort && p.frontend?.type !== 'static-html' && conflictPorts.has(fePort));
    const beConflict = Boolean(bePort && p.backend?.enabled && conflictPorts.has(bePort));

    return {
      projectId: p.id,
      name: p.name,
      folderName: p.folderName,
      path: p.path,
      category: p.category,
      version: p.version,
      frontend: {
        type: p.frontend?.type || 'dev-server',
        port: p.frontend?.type === 'static-html' ? hubPort : fePort,
        editablePort: p.frontend?.type !== 'static-html',
        url: frontendUrl,
        listening: feLive,
        conflict: feConflict,
        managedRunning: rt.frontend.status === 'running' || rt.combined.status === 'running',
      },
      backend: {
        enabled: Boolean(p.backend?.enabled),
        port: bePort,
        url: backendUrl,
        listening: beLive,
        conflict: beConflict,
        managedRunning: rt.backend.status === 'running' || rt.combined.status === 'running',
      },
    };
  });

  return {
    checkedAt: new Date().toISOString(),
    hubPort,
    summary: {
      totalPorts: portNodes.filter((n) => n.status !== 'system').length,
      activeListening: portNodes.filter((n) => n.isListening && n.status !== 'system').length,
      conflictPorts: conflictPorts.size,
      externalOccupied: portNodes.filter((n) => n.isExternalOccupied).length,
    },
    portNodes,
    conflictPorts: Array.from(conflictPorts),
    conflicts,
    projectRows,
  };
}
