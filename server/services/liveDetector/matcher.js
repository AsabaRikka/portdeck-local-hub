import { normalizePath } from '../../core/store.js';
import { normalizeCmd } from './osProbe.js';

export const SYSTEM_PROC_IGNORE =
  /ui_sidecar\.py|jianyinghubmcp|larkshell|antigravity|nvidia|vscode|cursor|clash|deskcraft-agent|remote-agent[/\\]/i;

const GENERIC_SCRIPTS = new Set([
  'index.js',
  'index.ts',
  'index.mjs',
  'server.js',
  'server.ts',
  'server.mjs',
  'server.py',
  'app.py',
  'app.js',
  'main.py',
  'server/index.js',
  'server/index.ts',
  'server/index.mjs',
  'server/server.js',
  'server/server.mjs',
  'server/app.js',
  'backend/app.py',
  'backend/main.py',
  'backend/server.py',
  'vite',
  'dev',
  'start',
]);

export function extractDistinctiveScriptTokens(project) {
  const cmds = [
    project.frontend?.command || '',
    project.backend?.command || '',
    project.combinedCommand || '',
  ]
    .join(' ')
    .trim();
  const tokens = new Set();
  const matches = cmds.match(/[\w./-]+\.(?:py|mjs|cjs|js|ts)\b/gi) || [];
  for (const m of matches) {
    const base = m.split('/').pop().toLowerCase();
    if (!GENERIC_SCRIPTS.has(base)) tokens.add(base);
    if (m.includes('/')) {
      const norm = m.replace(/\\/g, '/').toLowerCase();
      if (!GENERIC_SCRIPTS.has(norm)) tokens.add(norm);
    }
  }
  const pyMod = cmds.match(/-m\s+([\w.]+)/i);
  if (pyMod && pyMod[1] && pyMod[1].toLowerCase() !== 'http.server') {
    tokens.add(pyMod[1].toLowerCase());
  }
  return Array.from(tokens);
}

export function isExplicitFrontendDevServer(proc) {
  const cmd = normalizeCmd(proc.CommandLine);
  return /\b(vite|next|nuxt|webpack|parcel|astro|svelte-kit|react-scripts)\b/.test(cmd);
}

function isLikelyBackendScript(proc) {
  const cmd = normalizeCmd(proc.CommandLine);
  return /(?:^|[\s"'/])(?:server\/index|server\/server|server\/app|backend\/|api\/|hub\.py|server\.py|app\.py|main\.py|uvicorn)/i.test(
    cmd
  );
}

function isFrontendProcess(proc, project) {
  if (isExplicitFrontendDevServer(proc)) return true;
  if (project.frontend?.type === 'integrated') return false;
  if (isLikelyBackendScript(proc) && project.backend?.enabled) return false;
  if (project.frontend?.type === 'dev-server' && !project.backend?.enabled) return true;
  if (
    project.frontend?.port &&
    proc.ports.includes(Number(project.frontend.port)) &&
    Number(project.frontend.port) !== Number(project.backend?.port)
  ) {
    return true;
  }
  return false;
}

export function matchProcessesToProjects(osProcs, projects, managedPids = new Set(), hubRootDir = '') {
  const matchesByProject = new Map();
  const normHubRoot = hubRootDir ? normalizePath(hubRootDir) : '';

  const projMeta = projects
    .filter((p) => !normHubRoot || normalizePath(p.path) !== normHubRoot)
    .map((p) => ({
      project: p,
      normPath: normalizePath(p.path),
      tokens: extractDistinctiveScriptTokens(p),
      fePort: p.frontend?.type !== 'static-html' && p.frontend?.port ? Number(p.frontend.port) : null,
      bePort: p.backend?.enabled && p.backend?.port ? Number(p.backend.port) : null,
    }))
    .sort((a, b) => b.normPath.length - a.normPath.length);

  const tokenOwners = new Map();
  const portOwners = new Map();
  for (const pm of projMeta) {
    for (const tok of pm.tokens) {
      if (!tokenOwners.has(tok)) tokenOwners.set(tok, []);
      tokenOwners.get(tok).push(pm);
    }
    const pSet = new Set([pm.fePort, pm.bePort].filter(Boolean));
    for (const port of pSet) {
      if (!portOwners.has(port)) portOwners.set(port, []);
      portOwners.get(port).push(pm);
    }
  }

  const claimedPorts = new Set();
  const assignedProcs = new Map(); // pid -> { pm, strength: 'strong' | 'port' }
  const strongMatchedProjectIds = new Set();

  // Pass 1: Exact project path present in CommandLine
  for (const proc of osProcs) {
    if (managedPids.has(proc.pid) || !proc.normCmd) continue;
    if (SYSTEM_PROC_IGNORE.test(proc.CommandLine)) continue;
    for (const pm of projMeta) {
      if (!pm.normPath) continue;
      if (
        proc.normCmd.includes(`${pm.normPath}/`) ||
        proc.normCmd.includes(`${pm.normPath}"`) ||
        proc.normCmd.endsWith(pm.normPath)
      ) {
        assignedProcs.set(proc.pid, { pm, strength: 'strong' });
        strongMatchedProjectIds.add(pm.project.id);
        proc.ports.forEach((pt) => claimedPorts.add(pt));
        break;
      }
    }
  }

  // Sibling match via shared parent PID
  const ppidToOwner = new Map();
  for (const proc of osProcs) {
    const assigned = assignedProcs.get(proc.pid);
    if (assigned && proc.ppid && !ppidToOwner.has(proc.ppid)) {
      ppidToOwner.set(proc.ppid, assigned.pm);
    }
  }
  for (const proc of osProcs) {
    if (managedPids.has(proc.pid) || assignedProcs.has(proc.pid)) continue;
    if (proc.ppid && ppidToOwner.has(proc.ppid)) {
      const owner = ppidToOwner.get(proc.ppid);
      assignedProcs.set(proc.pid, { pm: owner, strength: 'strong' });
      strongMatchedProjectIds.add(owner.project.id);
      proc.ports.forEach((pt) => claimedPorts.add(pt));
    }
  }

  // Pass 2: Distinctive script/module token
  for (const proc of osProcs) {
    if (managedPids.has(proc.pid) || assignedProcs.has(proc.pid) || !proc.normCmd) continue;
    if (SYSTEM_PROC_IGNORE.test(proc.CommandLine)) continue;
    for (const [tok, owners] of tokenOwners.entries()) {
      if (owners.length === 1 && proc.normCmd.includes(tok)) {
        assignedProcs.set(proc.pid, { pm: owners[0], strength: 'strong' });
        strongMatchedProjectIds.add(owners[0].project.id);
        proc.ports.forEach((pt) => claimedPorts.add(pt));
        break;
      }
    }
  }

  // Pass 3: Unique port ownership
  for (const proc of osProcs) {
    if (managedPids.has(proc.pid) || assignedProcs.has(proc.pid)) continue;
    if (SYSTEM_PROC_IGNORE.test(proc.CommandLine)) continue;
    for (const port of proc.ports) {
      if (claimedPorts.has(port)) continue;
      const owners = portOwners.get(port) || [];
      if (owners.length === 1) {
        const owner = owners[0];
        if (strongMatchedProjectIds.has(owner.project.id) && owner.project.frontend?.type === 'integrated') {
          continue;
        }
        const pName = proc.name.toLowerCase();
        const allCmds = `${owner.project.frontend?.command || ''} ${owner.project.backend?.command || ''} ${owner.project.combinedCommand || ''}`.toLowerCase();
        const expectsPython = owner.project.category === 'python-web' || allCmds.includes('python') || allCmds.includes('uv ');
        const expectsNode =
          allCmds.includes('npm') ||
          allCmds.includes('node') ||
          allCmds.includes('vite') ||
          owner.project.category === 'frontend' ||
          owner.project.category === 'fullstack';
        const runtimeCompatible =
          (pName.includes('python') && expectsPython) ||
          (pName.includes('node') && expectsNode) ||
          (!pName.includes('python') && !pName.includes('node'));

        if (runtimeCompatible) {
          assignedProcs.set(proc.pid, { pm: owner, strength: 'port' });
          claimedPorts.add(port);
          break;
        }
      }
    }
  }

  // Build matched runtime map + collect unmatched dev/web processes
  const unmatchedProcesses = [];
  for (const proc of osProcs) {
    if (managedPids.has(proc.pid)) continue;
    const assigned = assignedProcs.get(proc.pid);
    if (!assigned) {
      if (!SYSTEM_PROC_IGNORE.test(proc.CommandLine)) {
        unmatchedProcesses.push({
          pid: proc.pid,
          name: proc.name,
          ports: proc.ports,
          url: `http://localhost:${proc.ports[0]}`,
          commandLine: proc.CommandLine,
        });
      }
      continue;
    }
    const { pm, strength } = assigned;
    const pid = pm.project.id;
    if (!matchesByProject.has(pid)) matchesByProject.set(pid, {});
    const entry = matchesByProject.get(pid);

    const primaryPort = proc.ports[0];
    const primaryHost = proc.portHosts?.get(primaryPort) || '127.0.0.1';
    const explicitFe = isExplicitFrontendDevServer(proc);
    const info = {
      status: 'running',
      pid: proc.pid,
      startedAt: null,
      detectedUrl: `http://localhost:${primaryPort}`,
      detectedPort: primaryPort,
      detectedHost: primaryHost,
      exitCode: null,
      external: true,
      matchStrength: strength,
      isExplicitFrontend: explicitFe,
      processName: proc.name,
      commandLine: proc.CommandLine,
    };

    if (pm.project.frontend?.type === 'integrated') {
      const matchesMainPort = Boolean(pm.bePort && proc.ports.includes(pm.bePort));
      if (!entry.backend || matchesMainPort) entry.backend = info;
    } else {
      const isFe = isFrontendProcess(proc, pm.project);
      const isDevServerFullstack =
        pm.project.frontend?.type === 'dev-server' && Boolean(pm.project.backend?.enabled);
      if (explicitFe) {
        if (!entry.frontend || !entry.frontend.isExplicitFrontend || strength === 'strong') {
          entry.frontend = info;
        }
      } else if (isFe && !entry.frontend) {
        entry.frontend = info;
      } else if (
        !entry.backend ||
        (pm.bePort && proc.ports.includes(pm.bePort) && entry.backend.detectedPort !== pm.bePort)
      ) {
        entry.backend = info;
      } else if (!entry.frontend && !isDevServerFullstack) {
        entry.frontend = info;
      }
    }
  }

  return { matchesByProject, unmatchedProcesses };
}
