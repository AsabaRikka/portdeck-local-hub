import { execFile } from 'node:child_process';
import http from 'node:http';
import { normalizePath } from '../core/store.js';

const CACHE_TTL_MS = 3000;
const TITLE_CACHE_TTL_MS = 15000;
const titleCache = new Map(); // `${host}:${port}` -> { ts, title }

function probeHttpTitle(port, preferredHost = '127.0.0.1', timeoutMs = 450) {
  const firstHost = preferredHost === '::1' ? '::1' : '127.0.0.1';
  const secondHost = firstHost === '::1' ? '127.0.0.1' : '::1';
  const cacheKey = `${firstHost}:${port}`;
  const cached = titleCache.get(cacheKey);
  if (cached && Date.now() - cached.ts < TITLE_CACHE_TTL_MS) {
    return Promise.resolve(cached.title);
  }

  return new Promise((resolve) => {
    let settled = false;
    const hardTimer = setTimeout(() => finish(''), timeoutMs * 2 + 300);
    const finish = (title) => {
      if (settled) return;
      settled = true;
      clearTimeout(hardTimer);
      titleCache.set(cacheKey, { ts: Date.now(), title });
      resolve(title);
    };

    const parseTitleFromChunks = (chunks) => {
      const body = Buffer.concat(chunks).toString('utf8');
      const m = body.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
      return m ? m[1].replace(/\s+/g, ' ').trim() : '';
    };

    const tryHost = (host, onFail) => {
      const req = http.get(
        {
          host,
          port,
          path: '/',
          timeout: timeoutMs,
          headers: { Accept: 'text/html' },
        },
        (res) => {
          const ct = String(res.headers['content-type'] || '');
          if (res.statusCode && res.statusCode >= 400) {
            res.resume();
            return finish('');
          }
          if (ct && (!/html|text/i.test(ct) || /event-stream/i.test(ct))) {
            res.resume();
            return finish('');
          }
          const chunks = [];
          let total = 0;
          res.on('data', (chunk) => {
            total += chunk.length;
            if (total <= 32768) {
              chunks.push(chunk);
            } else {
              const found = parseTitleFromChunks(chunks);
              res.destroy();
              finish(found);
            }
          });
          res.on('end', () => {
            finish(parseTitleFromChunks(chunks));
          });
          res.on('close', () => {
            finish(parseTitleFromChunks(chunks));
          });
          res.on('error', () => finish(''));
        }
      );
      req.on('timeout', () => {
        req.destroy();
        onFail();
      });
      req.on('error', () => {
        onFail();
      });
    };

    tryHost(firstHost, () => {
      tryHost(secondHost, () => finish(''));
    });
  });
}

function runNetstatListening(excludePort) {
  return new Promise((resolve) => {
    const pidToPorts = new Map(); // pid -> Map<port, '127.0.0.1' | '::1'>
    if (process.platform !== 'win32') return resolve(pidToPorts);

    execFile('netstat', ['-ano'], { windowsHide: true, timeout: 4000 }, (err, stdout) => {
      if (err || !stdout) return resolve(pidToPorts);
      const lines = stdout.split(/\r?\n/);
      for (const line of lines) {
        if (!line.includes('LISTENING')) continue;
        const parts = line.trim().split(/\s+/);
        if (parts.length < 5 || parts[0].toUpperCase() !== 'TCP') continue;
        const localAddr = parts[1];
        const pid = Number(parts[4]);
        if (!pid || pid === process.pid) continue;
        const m = localAddr.match(/:(\d+)$/);
        if (!m) continue;
        const port = Number(m[1]);
        if (port < 1024 || port > 65535 || port === excludePort) continue;

        const hostFamily = localAddr.startsWith('[') ? '::1' : '127.0.0.1';
        if (!pidToPorts.has(pid)) pidToPorts.set(pid, new Map());
        const portMap = pidToPorts.get(pid);
        // Prefer keeping exact IPv6 binding if IPv4 wasn't explicitly bound for this PID
        if (!portMap.has(port) || hostFamily === '127.0.0.1') {
          portMap.set(port, hostFamily);
        }
      }
      resolve(pidToPorts);
    });
  });
}

function queryWindowsProcesses(pids) {
  return new Promise((resolve) => {
    if (process.platform !== 'win32' || pids.length === 0) return resolve([]);

    const filterClause = pids.map((id) => `ProcessId=${id}`).join(' OR ');
    const ps = `
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$procs = Get-CimInstance Win32_Process -Filter "${filterClause}" | Select-Object ProcessId, ParentProcessId, Name, CommandLine
if ($null -eq $procs) { Write-Output "[]" } else { @($procs) | ConvertTo-Json -Compress }
`;
    execFile(
      'powershell',
      ['-NoProfile', '-Command', ps],
      { windowsHide: true, timeout: 6000, maxBuffer: 5 * 1024 * 1024 },
      (err, stdout) => {
        if (err || !stdout) return resolve([]);
        try {
          const trimmed = stdout.trim();
          if (!trimmed) return resolve([]);
          const parsed = JSON.parse(trimmed);
          resolve(Array.isArray(parsed) ? parsed : [parsed]);
        } catch {
          resolve([]);
        }
      }
    );
  });
}

function normalizeCmd(cmd) {
  if (!cmd) return '';
  let decoded = cmd;
  try {
    decoded = decodeURIComponent(cmd);
  } catch {}
  return decoded.replace(/\\/g, '/').toLowerCase();
}

function extractDistinctiveScriptTokens(project) {
  const cmds = [
    project.frontend?.command || '',
    project.backend?.command || '',
    project.combinedCommand || '',
  ]
    .join(' ')
    .trim();
  const tokens = new Set();
  // Capture distinctive script filenames like hub.py, launch_dashboard.py, server.mjs, etc.
  // Exclude overly generic names like index.js, server.js, server.py, app.py, main.py
  const GENERIC = new Set([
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
  const matches = cmds.match(/[\w./-]+\.(?:py|mjs|cjs|js|ts)\b/gi) || [];
  for (const m of matches) {
    const base = m.split('/').pop().toLowerCase();
    if (!GENERIC.has(base)) tokens.add(base);
    if (m.includes('/')) {
      const norm = m.replace(/\\/g, '/').toLowerCase();
      if (!GENERIC.has(norm)) tokens.add(norm);
    }
  }
  const pyMod = cmds.match(/-m\s+([\w.]+)/i);
  if (pyMod && pyMod[1] && pyMod[1].toLowerCase() !== 'http.server') {
    tokens.add(pyMod[1].toLowerCase());
  }
  return Array.from(tokens);
}

function isExplicitFrontendDevServer(proc) {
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
  if (isExplicitFrontendDevServer(proc)) {
    return true;
  }
  if (project.frontend?.type === 'integrated') {
    return false;
  }
  if (isLikelyBackendScript(proc) && project.backend?.enabled) {
    return false;
  }
  if (project.frontend?.type === 'dev-server' && !project.backend?.enabled) {
    return true;
  }
  if (
    project.frontend?.port &&
    proc.ports.includes(Number(project.frontend.port)) &&
    Number(project.frontend.port) !== Number(project.backend?.port)
  ) {
    return true;
  }
  return false;
}

const SYSTEM_PROC_IGNORE = /ui_sidecar\.py|jianyinghubmcp|larkshell|antigravity|nvidia|vscode|cursor|clash|deskcraft-agent|remote-agent[/\\]/i;

class LiveProcessDetector {
  constructor() {
    this.cacheAt = 0;
    this.cachedOsProcs = [];
    this.inFlight = null;
  }

  async getListeningProcesses(hubPort = 4160, force = false) {
    const now = Date.now();
    if (!force && now - this.cacheAt < CACHE_TTL_MS) {
      return this.cachedOsProcs;
    }
    if (this.inFlight) return this.inFlight;

    this.inFlight = (async () => {
      try {
        const pidToPorts = await runNetstatListening(hubPort);
        const pids = Array.from(pidToPorts.keys());
        const procs = await queryWindowsProcesses(pids);
        const relevant = procs
          .filter((p) => {
            const name = (p.Name || '').toLowerCase();
            // Focus on web/dev runtime processes
            return (
              name.includes('node') ||
              name.includes('python') ||
              name.includes('uvicorn') ||
              name.includes('deno') ||
              name.includes('bun') ||
              name.includes('ruby') ||
              name.includes('go') ||
              name.includes('java') ||
              name.includes('caddy') ||
              name.includes('nginx')
            );
          })
          .map((p) => {
            const portHostMap = pidToPorts.get(Number(p.ProcessId)) || new Map();
            return {
              pid: Number(p.ProcessId),
              ppid: Number(p.ParentProcessId || 0),
              name: p.Name || '',
              CommandLine: p.CommandLine || '',
              normCmd: normalizeCmd(p.CommandLine || ''),
              portHosts: portHostMap,
              ports: Array.from(portHostMap.keys()).sort((a, b) => a - b),
            };
          })
          .filter((p) => p.ports.length > 0);

        this.cachedOsProcs = relevant;
        this.cacheAt = Date.now();
        return relevant;
      } finally {
        this.inFlight = null;
      }
    })();

    return this.inFlight;
  }

  /**
   * Match live OS listening processes to registered projects without duplicating
   * PIDs already managed by processManager.
   * Returns Map<projectId, { frontend?: ..., backend?: ... }>
   */
  async detectForProjects(projects, managedPids = new Set(), hubPort = 4160, force = false, hubRootDir = '') {
    const osProcs = await this.getListeningProcesses(hubPort, force);
    const matchesByProject = new Map();
    const normHubRoot = hubRootDir ? normalizePath(hubRootDir) : '';

    // Prepare normalized project metadata (longest path first to avoid prefix collision)
    // Exclude Portdeck itself because it is the current Node process (`process.pid`), never an external OS process.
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

    // Precompute token uniqueness & port uniqueness across all projects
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

    // Pass 1: Exact project path present in CommandLine (100% accurate even on shared ports like :5173)
    for (const proc of osProcs) {
      if (managedPids.has(proc.pid)) continue;
      if (!proc.normCmd) continue;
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

    // Sibling match: if an unmatched process shares the same parent PID as a Pass-1 matched process
    const ppidToOwner = new Map();
    for (const proc of osProcs) {
      const assigned = assignedProcs.get(proc.pid);
      if (assigned && proc.ppid) {
        if (!ppidToOwner.has(proc.ppid)) ppidToOwner.set(proc.ppid, assigned.pm);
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

    // Pass 2: Distinctive script/module token (e.g. hub.py, launch_dashboard.py, montage.web)
    for (const proc of osProcs) {
      if (managedPids.has(proc.pid) || assignedProcs.has(proc.pid)) continue;
      if (!proc.normCmd) continue;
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

    // Pass 3: Unique port ownership (for relative commands like `node server/index.js` on :3001)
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
          const expectsNode = allCmds.includes('npm') || allCmds.includes('node') || allCmds.includes('vite') || owner.project.category === 'frontend' || owner.project.category === 'fullstack';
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

      const isIntegratedSinglePort = pm.project.frontend?.type === 'integrated';
      if (isIntegratedSinglePort) {
        const matchesMainPort = Boolean(pm.bePort && proc.ports.includes(pm.bePort));
        if (!entry.backend || matchesMainPort) {
          entry.backend = info;
        }
      } else {
        const isFe = isFrontendProcess(proc, pm.project);
        const isDevServerFullstack =
          pm.project.frontend?.type === 'dev-server' && Boolean(pm.project.backend?.enabled);
        if (explicitFe) {
          // Real Vite/Next/Webpack frontend server always takes priority for `frontend`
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

    // Probe live HTTP <title> for matched running (host, port) pairs in parallel (fast 450ms timeout, cached)
    const hostPortsToProbe = new Map(); // `${host}:${port}` -> { host, port }
    for (const entry of matchesByProject.values()) {
      if (entry.frontend?.detectedPort) {
        const h = entry.frontend.detectedHost || '127.0.0.1';
        hostPortsToProbe.set(`${h}:${entry.frontend.detectedPort}`, { host: h, port: entry.frontend.detectedPort });
      }
      if (entry.backend?.detectedPort) {
        const h = entry.backend.detectedHost || '127.0.0.1';
        hostPortsToProbe.set(`${h}:${entry.backend.detectedPort}`, { host: h, port: entry.backend.detectedPort });
      }
    }
    const probedTitles = new Map();
    await Promise.all(
      Array.from(hostPortsToProbe.entries()).map(async ([k, { host, port }]) => {
        const title = await probeHttpTitle(port, host);
        if (title) probedTitles.set(k, title);
      })
    );
    for (const entry of matchesByProject.values()) {
      if (entry.frontend?.detectedPort) {
        const k = `${entry.frontend.detectedHost || '127.0.0.1'}:${entry.frontend.detectedPort}`;
        if (probedTitles.has(k)) entry.frontend.liveTitle = probedTitles.get(k);
      }
      if (entry.backend?.detectedPort) {
        const k = `${entry.backend.detectedHost || '127.0.0.1'}:${entry.backend.detectedPort}`;
        if (probedTitles.has(k)) entry.backend.liveTitle = probedTitles.get(k);
      }
    }

    return { matchesByProject, unmatchedProcesses };
  }

  killExternalPid(pid) {
    return new Promise((resolve, reject) => {
      const num = Number(pid);
      if (!num || num === process.pid) return reject(new Error('无效的 PID'));
      if (process.platform === 'win32') {
        execFile('taskkill', ['/PID', String(num), '/T', '/F'], { windowsHide: true }, (err) => {
          this.cacheAt = 0;
          if (err) return reject(new Error(`无法终止进程 PID ${num}`));
          resolve(true);
        });
      } else {
        try {
          process.kill(num, 'SIGTERM');
          this.cacheAt = 0;
          resolve(true);
        } catch {
          reject(new Error(`无法终止进程 PID ${num}`));
        }
      }
    });
  }
}

export const liveDetector = new LiveProcessDetector();
