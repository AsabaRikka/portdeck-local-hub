import http from 'node:http';
import fs from 'node:fs';

const DEFAULT_DESKCRAFT_AGENT_CONFIG = 'E:\\cherry project\\project 63\\remote-agent\\agent-config.json';
const DEFAULT_DESKCRAFT_STATE_FILE = 'E:\\cherry project\\project 63\\.deskcraft-data\\state.json';

export function maskToken(token) {
  const s = String(token || '').trim();
  if (!s) return '';
  if (s.length <= 8) return '••••';
  return `${s.slice(0, 4)}••••${s.slice(-4)}`;
}

/**
 * Discover already-paired peer computers from local DeskCraft Remote Agent configs
 * (project 63/remote-agent/agent-config.json & .deskcraft-data/state.json).
 */
export function discoverDeskcraftPeers() {
  const found = [];
  const seen = new Set();

  const tryAdd = (item, source) => {
    const host = String(item?.host || '').trim();
    const token = String(item?.token || '').trim();
    if (!host || !token) return;
    const port = Number(item?.port || 3848);
    const key = `${host.toLowerCase()}:${port}`;
    if (seen.has(key)) return;
    seen.add(key);
    found.push({
      name: String(item?.name || item?.nodeName || host).trim(),
      host,
      port,
      token,
      tokenMasked: maskToken(token),
      source,
    });
  };

  try {
    if (fs.existsSync(DEFAULT_DESKCRAFT_AGENT_CONFIG)) {
      const cfg = JSON.parse(fs.readFileSync(DEFAULT_DESKCRAFT_AGENT_CONFIG, 'utf8'));
      for (const peer of cfg.peers || []) {
        tryAdd(peer, 'DeskCraft Remote Agent (已配对节点)');
      }
    }
  } catch {}

  try {
    if (fs.existsSync(DEFAULT_DESKCRAFT_STATE_FILE)) {
      const st = JSON.parse(fs.readFileSync(DEFAULT_DESKCRAFT_STATE_FILE, 'utf8'));
      for (const rh of st.remoteHosts || []) {
        tryAdd(rh, '拾境 DeskCraft (远程主机列表)');
      }
    }
  } catch {}

  return found;
}

/**
 * Direct HTTP JSON request to a DeskCraft Remote Agent using node:http
 * (100% immune to system HTTP_PROXY / Clash env vars).
 */
export function remoteAgentRequest(node, apiPath, options = {}) {
  return new Promise((resolve, reject) => {
    const host = String(node.host || '').trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '');
    const port = Number(node.port || 3848);
    const token = String(node.token || '').trim();
    if (!host || !token) return reject(new Error('缺少远程主机地址或访问密钥 Token'));

    const method = options.method || 'GET';
    const payload = options.body ? Buffer.from(JSON.stringify(options.body), 'utf8') : null;
    const timeoutMs = options.timeoutMs || 15000;

    const req = http.request(
      {
        hostname: host,
        port,
        path: apiPath,
        method,
        timeout: timeoutMs,
        headers: {
          'X-Agent-Token': token,
          Accept: 'application/json, application/x-ndjson, text/plain',
          ...(payload
            ? {
                'Content-Type': 'application/json; charset=utf-8',
                'Content-Length': payload.length,
              }
            : {}),
          ...(options.headers || {}),
        },
      },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const raw = Buffer.concat(chunks).toString('utf8');
          if (res.statusCode && res.statusCode >= 400) {
            let errMsg = `远程节点响应错误 (${res.statusCode})`;
            try {
              const parsed = JSON.parse(raw);
              if (parsed.error) errMsg = parsed.error;
            } catch {}
            return reject(new Error(errMsg));
          }
          if (options.rawText) return resolve(raw);
          try {
            resolve(JSON.parse(raw));
          } catch {
            resolve({ raw });
          }
        });
      }
    );

    req.on('timeout', () => {
      req.destroy();
      reject(new Error(`连接远程电脑 ${host}:${port} 超时，请确认对方已开机、Tailscale 在线且已启动远程节点托盘`));
    });
    req.on('error', (err) => {
      reject(new Error(`无法连接 ${host}:${port}：${err.message}`));
    });

    if (payload) req.write(payload);
    req.end();
  });
}

/**
 * Execute a PowerShell command on the remote DeskCraft Agent via POST /agent/terminal/exec
 * and collect all NDJSON stdout/stderr lines cleanly.
 */
export async function execRemotePowerShell(
  node,
  command,
  { cwd = '', sessionId = 'portdeck-inspect', timeoutMs = 25000 } = {}
) {
  const raw = await remoteAgentRequest(node, '/agent/terminal/exec', {
    method: 'POST',
    body: { sessionId, command, cwd },
    rawText: true,
    timeoutMs,
  });

  const stdoutLines = [];
  const stderrLines = [];
  let exitCode = 0;
  let finalCwd = cwd;

  for (const line of String(raw || '').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      const evt = JSON.parse(trimmed);
      if (evt.type === 'stdout' && evt.text !== undefined) stdoutLines.push(evt.text);
      else if (evt.type === 'stderr' && evt.text !== undefined) stderrLines.push(evt.text);
      else if (evt.type === 'cwd' && evt.cwd) finalCwd = evt.cwd;
      else if (evt.type === 'exit' && typeof evt.code === 'number') exitCode = evt.code;
    } catch {
      stdoutLines.push(trimmed);
    }
  }

  return {
    stdout: stdoutLines.join('\n'),
    stderr: stderrLines.join('\n'),
    exitCode,
    cwd: finalCwd,
  };
}

export async function testRemoteNodeConnection(node) {
  return remoteAgentRequest(node, '/agent/info', { timeoutMs: 6000 });
}

export async function browseRemoteDirectory(node, targetPath = '') {
  const qs = targetPath ? `?path=${encodeURIComponent(targetPath)}` : '';
  return remoteAgentRequest(node, `/agent/browse${qs}`, { timeoutMs: 10000 });
}
