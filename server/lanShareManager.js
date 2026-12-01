import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import { EventEmitter } from 'node:events';

const VIRTUAL_NAME_RE = /(vmware|vmnet|vethernet|wsl|hyper-v|virtualbox|vbox|docker|loopback|teredo|isatap|clash|sing-box|mihomo|wintun|utun|meta)/i;
const VPN_NAME_RE = /(tailscale|zerotier|wireguard|openvpn|oray|easytier|nebula|vpn)/i;
const PHYSICAL_NAME_RE = /(wi-fi|wifi|wlan|ethernet|以太网|无线|本地连接|en0|eth0)/i;

/**
 * Discover non-internal IPv4 network interfaces, ranked so real physical LAN IP comes first,
 * followed by VPN/mesh (e.g. Tailscale), followed by virtual adapters (VMware/WSL).
 */
export function getNetworkInterfaces() {
  const raw = os.networkInterfaces();
  const list = [];

  for (const [name, addrs] of Object.entries(raw)) {
    for (const info of addrs || []) {
      if (info.family !== 'IPv4' || info.internal) continue;
      const addr = info.address;
      if (!addr || addr.startsWith('127.')) continue;

      let kind = 'lan';
      let label = '局域网';
      let score = 50;

      if (addr.startsWith('169.254.') || addr.startsWith('198.18.')) {
        kind = 'virtual';
        label = '虚拟/代理网卡';
        score = 5;
      } else if (VIRTUAL_NAME_RE.test(name)) {
        kind = 'virtual';
        label = '虚拟网卡';
        score = 10;
      } else if (VPN_NAME_RE.test(name) || /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(addr)) {
        kind = 'vpn';
        label = 'VPN 组网';
        score = 60;
      } else {
        kind = 'lan';
        label = '局域网';
        score = PHYSICAL_NAME_RE.test(name) ? 100 : 85;
        if (addr.startsWith('192.168.')) score += 5;
        if (info.mac && info.mac !== '00:00:00:00:00:00') score += 3;
      }

      list.push({
        name,
        address: addr,
        netmask: info.netmask || '',
        kind,
        label,
        score,
      });
    }
  }

  list.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
  return list.map((item, idx) => ({
    name: item.name,
    address: item.address,
    netmask: item.netmask,
    kind: item.kind,
    label: item.label,
    recommended: idx === 0 && item.kind !== 'virtual',
  }));
}

function isBindableOnAllInterfaces(port) {
  return new Promise((resolve) => {
    const tester = net.createServer();
    tester.once('error', () => resolve(false));
    tester.once('listening', () => {
      tester.close(() => resolve(true));
    });
    tester.listen(port, '0.0.0.0');
  });
}

async function findFreeLanPort(startPort = 19001, reserved = new Set(), maxAttempts = 150) {
  let candidate = Math.max(1025, Number(startPort) || 19001);
  for (let i = 0; i < maxAttempts && candidate < 65000; i++, candidate++) {
    if (reserved.has(candidate)) continue;
    if (await isBindableOnAllInterfaces(candidate)) return candidate;
  }
  throw new Error('未找到可用的局域网共享端口');
}

function buildOfflineHtml(projectName, targetPort) {
  const safeName = String(projectName || '目标项目')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  const portTip = targetPort ? `本地目标端口 <code>:${targetPort}</code> 尚未启动监听。` : '尚未检测到本地运行端口。';
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${safeName} · 等待启动</title>
<style>
  body { margin: 0; font-family: system-ui, -apple-system, "Segoe UI", sans-serif; background: #F4F5F7; color: #111318; display: grid; place-items: center; min-height: 100vh; padding: 24px; box-sizing: border-box; }
  .card { max-width: 460px; width: 100%; background: #fff; border: 1px solid #E4E7EC; border-radius: 20px; padding: 28px; box-shadow: 0 8px 30px rgba(15,23,42,.06); }
  .badge { display: inline-block; font-size: 12px; font-weight: 600; color: #1D4ED8; background: #EFF4FF; padding: 4px 10px; border-radius: 999px; margin-bottom: 12px; }
  h1 { margin: 0 0 8px; font-size: 19px; }
  p { margin: 0 0 18px; color: #525866; font-size: 14px; line-height: 1.6; }
  code { font-family: ui-monospace, Consolas, monospace; background: #F4F5F7; padding: 2px 6px; border-radius: 6px; color: #111318; }
  button { border: 0; background: #1D4ED8; color: #fff; font-weight: 600; padding: 10px 18px; border-radius: 12px; cursor: pointer; font-size: 13.5px; }
  button:hover { background: #1E40AF; }
</style>
</head>
<body>
  <div class="card">
    <div class="badge">Portdeck 局域网共享代理</div>
    <h1>${safeName} 当前未运行</h1>
    <p>${portTip} 请在宿主机 Portdeck 控制台启动该项目服务后点击刷新。</p>
    <button onclick="location.reload()">重新连接</button>
  </div>
</body>
</html>`;
}

function connectDualStack(port, preferredHost, onConnect, onFail) {
  const firstHost = preferredHost === '::1' ? '::1' : '127.0.0.1';
  const secondHost = firstHost === '::1' ? '127.0.0.1' : '::1';
  const tryConnect = (host, fallback) => {
    const sock = net.connect({ host, port });
    let settled = false;
    sock.setTimeout(3500);
    sock.once('connect', () => {
      settled = true;
      sock.setTimeout(0);
      onConnect(sock);
    });
    sock.once('timeout', () => {
      if (!settled) {
        settled = true;
        sock.destroy();
        fallback();
      }
    });
    sock.once('error', () => {
      if (!settled) {
        settled = true;
        sock.destroy();
        fallback();
      }
    });
  };
  tryConnect(firstHost, () => {
    tryConnect(secondHost, onFail);
  });
}

class LanShareManager extends EventEmitter {
  constructor() {
    super();
    /** @type {Map<string, any>} key -> { key, lanPort, server, sockets, startedAt, requestCount, lastAccessAt, projectId, isHub, targetResolver } */
    this.proxies = new Map();
  }

  getUsedLanPorts(excludeKey = null) {
    const set = new Set();
    for (const [k, rec] of this.proxies.entries()) {
      if (k !== excludeKey && rec.lanPort) set.add(rec.lanPort);
    }
    return set;
  }

  /**
   * Start a dedicated LAN reverse proxy on 0.0.0.0:<lanPort> forwarding HTTP + WebSocket
   * to a dynamically resolved local upstream target (127.0.0.1 / ::1).
   */
  async startProxy({ key, projectId = null, isHub = false, preferredLanPort = null, targetResolver }) {
    const existing = this.proxies.get(key);
    if (existing) {
      if (!preferredLanPort || Number(preferredLanPort) === existing.lanPort) {
        existing.targetResolver = targetResolver;
        return this.serializeRecord(existing);
      }
      await this.stopProxy(key);
    }

    const reserved = this.getUsedLanPorts(key);
    let lanPort;
    if (preferredLanPort && Number(preferredLanPort) >= 1025 && Number(preferredLanPort) <= 65000) {
      const requested = Number(preferredLanPort);
      if (reserved.has(requested) || !(await isBindableOnAllInterfaces(requested))) {
        lanPort = await findFreeLanPort(isHub ? 4161 : 19001, reserved);
      } else {
        lanPort = requested;
      }
    } else {
      lanPort = await findFreeLanPort(isHub ? 4161 : 19001, reserved);
    }

    const sockets = new Set();
    const record = {
      key,
      projectId,
      isHub,
      lanPort,
      server: null,
      sockets,
      startedAt: new Date().toISOString(),
      requestCount: 0,
      lastAccessAt: null,
      targetResolver,
    };

    const server = http.createServer((clientReq, clientRes) => {
      record.requestCount++;
      record.lastAccessAt = new Date().toISOString();

      const target = record.targetResolver();
      if (!target || !target.port) {
        clientRes.writeHead(503, { 'Content-Type': 'text/html; charset=utf-8' });
        clientRes.end(buildOfflineHtml(target?.name, null));
        return;
      }

      const reqPath = (() => {
        const rawUrl = clientReq.url || '/';
        if (target.staticPreviewPrefix) {
          if (rawUrl === '/' || rawUrl === '') {
            return target.staticEntryPath || target.staticPreviewPrefix;
          }
          if (!rawUrl.startsWith('/preview/')) {
            return `${target.staticPreviewPrefix.replace(/\/+$/, '')}${rawUrl.startsWith('/') ? rawUrl : `/${rawUrl}`}`;
          }
        }
        return rawUrl;
      })();

      const clientHostHeader = clientReq.headers.host || '';
      const upstreamHeaders = { ...clientReq.headers };
      // Rewrite Host/Origin/Referer to localhost so Vite allowedHosts / CSRF checks never block LAN IPs
      upstreamHeaders.host = `localhost:${target.port}`;
      if (upstreamHeaders.origin && clientHostHeader) {
        upstreamHeaders.origin = upstreamHeaders.origin.replace(clientHostHeader, `localhost:${target.port}`);
      }
      if (upstreamHeaders.referer && clientHostHeader) {
        upstreamHeaders.referer = upstreamHeaders.referer.replace(clientHostHeader, `localhost:${target.port}`);
      }
      upstreamHeaders['x-forwarded-for'] = clientReq.socket.remoteAddress || '';
      upstreamHeaders['x-forwarded-host'] = clientHostHeader;
      upstreamHeaders['x-forwarded-proto'] = 'http';

      const forwardToHost = (upstreamHost, onConnRefused) => {
        const proxyReq = http.request(
          {
            hostname: upstreamHost,
            port: target.port,
            path: reqPath,
            method: clientReq.method,
            headers: upstreamHeaders,
          },
          (proxyRes) => {
            const resHeaders = { ...proxyRes.headers };
            // Rewrite redirect Location headers back to the client's LAN host:port
            if (resHeaders.location && clientHostHeader) {
              resHeaders.location = String(resHeaders.location).replace(
                new RegExp(`^https?://(?:localhost|127\\.0\\.0\\.1):${target.port}(?=/|$)`, 'i'),
                `http://${clientHostHeader}`
              );
            }
            if (!clientRes.headersSent) {
              clientRes.writeHead(proxyRes.statusCode || 200, resHeaders);
            }
            proxyRes.pipe(clientRes);
          }
        );

        proxyReq.on('error', (err) => {
          if (
            onConnRefused &&
            !clientRes.headersSent &&
            (err.code === 'ECONNREFUSED' || err.code === 'EHOSTUNREACH')
          ) {
            onConnRefused();
            return;
          }
          if (!clientRes.headersSent) {
            clientRes.writeHead(503, { 'Content-Type': 'text/html; charset=utf-8' });
            clientRes.end(buildOfflineHtml(target.name, target.port));
          } else {
            clientRes.end();
          }
        });

        clientReq.pipe(proxyReq);
      };

      // Buffer request body for safe IPv4 <-> IPv6 fallback on small/no-body GET/HEAD requests,
      // prioritizing the exact detected loopback family (`target.host`: '::1' vs '127.0.0.1').
      const firstHost = target.host === '::1' ? '::1' : '127.0.0.1';
      const secondHost = firstHost === '::1' ? '127.0.0.1' : '::1';
      if (clientReq.method === 'GET' || clientReq.method === 'HEAD') {
        forwardToHost(firstHost, () => {
          forwardToHost(secondHost, null);
        });
      } else {
        // For POST/PUT/PATCH with streaming bodies, detect reachable loopback stack first
        connectDualStack(
          target.port,
          firstHost,
          (probeSock) => {
            const remoteFamily = probeSock.remoteFamily;
            probeSock.destroy();
            const host = remoteFamily === 'IPv6' ? '::1' : '127.0.0.1';
            forwardToHost(host, null);
          },
          () => {
            if (!clientRes.headersSent) {
              clientRes.writeHead(503, { 'Content-Type': 'application/json; charset=utf-8' });
              clientRes.end(JSON.stringify({ error: `目标服务 :${target.port} 当前未运行` }));
            }
          }
        );
      }
    });

    // Full WebSocket / HMR upgrade tunneling with host-aware dual-stack fallback
    server.on('upgrade', (req, clientSocket, head) => {
      const target = record.targetResolver();
      if (!target || !target.port) {
        clientSocket.destroy();
        return;
      }

      connectDualStack(
        target.port,
        target.host,
        (upstreamSocket) => {
          const lines = [`${req.method} ${req.url} HTTP/${req.httpVersion}`];
          for (let i = 0; i < req.rawHeaders.length; i += 2) {
            const hKey = req.rawHeaders[i];
            let hVal = req.rawHeaders[i + 1];
            if (/^host$/i.test(hKey)) hVal = `localhost:${target.port}`;
            if (/^origin$/i.test(hKey) && req.headers.host) {
              hVal = hVal.replace(req.headers.host, `localhost:${target.port}`);
            }
            lines.push(`${hKey}: ${hVal}`);
          }
          lines.push('', '');
          upstreamSocket.write(lines.join('\r\n'));
          if (head && head.length) upstreamSocket.write(head);

          upstreamSocket.pipe(clientSocket);
          clientSocket.pipe(upstreamSocket);

          upstreamSocket.on('error', () => clientSocket.destroy());
          clientSocket.on('error', () => upstreamSocket.destroy());
        },
        () => {
          clientSocket.destroy();
        }
      );
    });

    server.on('connection', (sock) => {
      sockets.add(sock);
      sock.on('close', () => sockets.delete(sock));
    });

    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(lanPort, '0.0.0.0', () => resolve(true));
    });

    record.server = server;
    this.proxies.set(key, record);
    this.emit('changed', { key, active: true, lanPort });
    return this.serializeRecord(record);
  }

  async stopProxy(key) {
    const rec = this.proxies.get(key);
    if (!rec) return false;
    this.proxies.delete(key);

    for (const sock of rec.sockets) {
      try {
        sock.destroy();
      } catch {}
    }
    rec.sockets.clear();

    await new Promise((resolve) => {
      try {
        rec.server.close(() => resolve(true));
      } catch {
        resolve(true);
      }
    });
    this.emit('changed', { key, active: false, lanPort: rec.lanPort });
    return true;
  }

  async stopAll() {
    const keys = Array.from(this.proxies.keys());
    await Promise.all(keys.map((k) => this.stopProxy(k)));
  }

  getActiveRecord(key) {
    const rec = this.proxies.get(key);
    return rec ? this.serializeRecord(rec) : null;
  }

  getAllActive() {
    return Array.from(this.proxies.values()).map((r) => this.serializeRecord(r));
  }

  serializeRecord(rec) {
    const target = rec.targetResolver ? rec.targetResolver() : null;
    return {
      key: rec.key,
      projectId: rec.projectId,
      isHub: rec.isHub,
      lanPort: rec.lanPort,
      startedAt: rec.startedAt,
      requestCount: rec.requestCount,
      lastAccessAt: rec.lastAccessAt,
      targetPort: target?.port || null,
      targetRunning: Boolean(target?.running),
    };
  }
}

export const lanShareManager = new LanShareManager();
