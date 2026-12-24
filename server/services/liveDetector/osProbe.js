import { execFile } from 'node:child_process';
import http from 'node:http';

const TITLE_CACHE_TTL_MS = 15000;
const titleCache = new Map(); // `${host}:${port}` -> { ts, title }

export function normalizeCmd(cmd) {
  if (!cmd) return '';
  let decoded = cmd;
  try {
    decoded = decodeURIComponent(cmd);
  } catch {}
  return decoded.replace(/\\/g, '/').toLowerCase();
}

export function probeHttpTitle(port, preferredHost = '127.0.0.1', timeoutMs = 450) {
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
          res.on('end', () => finish(parseTitleFromChunks(chunks)));
          res.on('close', () => finish(parseTitleFromChunks(chunks)));
          res.on('error', () => finish(''));
        }
      );
      req.on('timeout', () => {
        req.destroy();
        onFail();
      });
      req.on('error', () => onFail());
    };

    tryHost(firstHost, () => {
      tryHost(secondHost, () => finish(''));
    });
  });
}

export function runNetstatListening(excludePort) {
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
        if (!portMap.has(port) || hostFamily === '127.0.0.1') {
          portMap.set(port, hostFamily);
        }
      }
      resolve(pidToPorts);
    });
  });
}

export function queryWindowsProcesses(pids) {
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

export function killOsPid(pid) {
  return new Promise((resolve, reject) => {
    const num = Number(pid);
    if (!num || num === process.pid) return reject(new Error('无效的 PID'));
    if (process.platform === 'win32') {
      execFile('taskkill', ['/PID', String(num), '/T', '/F'], { windowsHide: true }, (err) => {
        if (err) return reject(new Error(`无法终止进程 PID ${num}`));
        resolve(true);
      });
    } else {
      try {
        process.kill(num, 'SIGTERM');
        resolve(true);
      } catch {
        reject(new Error(`无法终止进程 PID ${num}`));
      }
    }
  });
}
