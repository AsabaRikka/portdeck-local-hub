import {
  normalizeCmd,
  probeHttpTitle,
  runNetstatListening,
  queryWindowsProcesses,
  killOsPid,
} from './liveDetector/osProbe.js';
import { matchProcessesToProjects } from './liveDetector/matcher.js';

const CACHE_TTL_MS = 3000;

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

  async detectForProjects(projects, managedPids = new Set(), hubPort = 4160, force = false, hubRootDir = '') {
    const osProcs = await this.getListeningProcesses(hubPort, force);
    const { matchesByProject, unmatchedProcesses } = matchProcessesToProjects(
      osProcs,
      projects,
      managedPids,
      hubRootDir
    );

    const hostPortsToProbe = new Map();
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

  async killExternalPid(pid) {
    try {
      return await killOsPid(pid);
    } finally {
      this.cacheAt = 0;
    }
  }
}

export const liveDetector = new LiveProcessDetector();
