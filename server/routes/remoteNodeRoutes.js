import os from 'node:os';
import {
  getRemoteNodes,
  getRemoteNodeById,
  addRemoteNode,
  updateRemoteNode,
  deleteRemoteNode,
} from '../core/store.js';
import { resolveActiveLanIp } from '../core/runtimeContext.js';
import {
  maskToken,
  discoverDeskcraftPeers,
  testRemoteNodeConnection,
  inspectRemoteNode,
  execRemotePowerShell,
  startRemoteProject,
  killRemotePid,
  browseRemoteDirectory,
} from '../services/remote/index.js';

function sanitizeRemoteNode(node) {
  if (!node) return null;
  const { token, ...rest } = node;
  return {
    ...rest,
    tokenMasked: maskToken(token),
    hasToken: Boolean(token),
  };
}

export function registerRemoteNodeRoutes(app) {
  app.get('/api/remote-nodes', (_req, res) => {
    const netInfo = resolveActiveLanIp();
    res.json({
      localHost: {
        hostname: os.hostname(),
        lanIp: netInfo.lanIp,
        tailscaleIp: netInfo.tailscaleIp,
      },
      nodes: getRemoteNodes().map(sanitizeRemoteNode),
    });
  });

  app.get('/api/remote-nodes/discover', (_req, res) => {
    const existing = getRemoteNodes();
    const existingKeys = new Set(existing.map((n) => `${n.host.toLowerCase()}:${Number(n.port)}`));
    const peers = discoverDeskcraftPeers().map(({ token, ...p }) => ({
      ...p,
      alreadyAdded: existingKeys.has(`${p.host.toLowerCase()}:${Number(p.port)}`),
    }));
    res.json({ peers });
  });

  app.post('/api/remote-nodes/import-discovered', async (req, res) => {
    try {
      const targetHosts = Array.isArray(req.body?.hosts)
        ? req.body.hosts.map((h) => String(h).toLowerCase())
        : null;
      const discovered = discoverDeskcraftPeers();
      const toImport = targetHosts
        ? discovered.filter(
            (p) =>
              targetHosts.includes(`${p.host.toLowerCase()}:${p.port}`) ||
              targetHosts.includes(p.host.toLowerCase())
          )
        : discovered;

      const imported = [];
      for (const p of toImport) {
        const saved = addRemoteNode({
          name: p.name,
          host: p.host,
          port: p.port,
          token: p.token,
        });
        imported.push(sanitizeRemoteNode(saved));
      }
      res.status(201).json({
        imported,
        nodes: getRemoteNodes().map(sanitizeRemoteNode),
      });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  app.post('/api/remote-nodes/test', async (req, res) => {
    try {
      const { nodeId, host, port = 3848, token } = req.body || {};
      let target = { host, port, token };
      if (nodeId) {
        const saved = getRemoteNodeById(nodeId);
        if (!saved) return res.status(404).json({ error: '远程节点不存在' });
        target = { host: host || saved.host, port: port || saved.port, token: token || saved.token };
      }
      const info = await testRemoteNodeConnection(target);
      res.json({ ok: true, info });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  app.post('/api/remote-nodes', async (req, res) => {
    try {
      const saved = addRemoteNode(req.body || {});
      res.status(201).json(sanitizeRemoteNode(saved));
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  app.patch('/api/remote-nodes/:id', (req, res) => {
    const updated = updateRemoteNode(req.params.id, req.body || {});
    if (!updated) return res.status(404).json({ error: '远程节点不存在' });
    res.json(sanitizeRemoteNode(updated));
  });

  app.delete('/api/remote-nodes/:id', (req, res) => {
    deleteRemoteNode(req.params.id);
    res.json({ ok: true, nodes: getRemoteNodes().map(sanitizeRemoteNode) });
  });

  app.post('/api/remote-nodes/:id/inspect', async (req, res) => {
    const node = getRemoteNodeById(req.params.id);
    if (!node) return res.status(404).json({ error: '远程节点不存在' });
    const scanRoots = Array.isArray(req.body?.scanRoots) ? req.body.scanRoots : node.scanRoots || [];
    try {
      const snapshot = await inspectRemoteNode(node, scanRoots);
      const updated = updateRemoteNode(node.id, {
        online: true,
        lastSyncedAt: snapshot.inspectedAt,
        lastSnapshot: snapshot,
        lastError: '',
        ...(snapshot.scanRoots?.length && (!node.scanRoots || node.scanRoots.length === 0)
          ? { scanRoots: snapshot.scanRoots }
          : {}),
      });
      res.json({ ok: true, node: sanitizeRemoteNode(updated) });
    } catch (err) {
      const updated = updateRemoteNode(node.id, {
        online: false,
        lastError: err.message,
      });
      res.status(502).json({
        error: err.message,
        node: sanitizeRemoteNode(updated),
      });
    }
  });

  app.post('/api/remote-nodes/inspect-all', async (_req, res) => {
    const nodes = getRemoteNodes();
    const results = await Promise.all(
      nodes.map(async (node) => {
        try {
          const snapshot = await inspectRemoteNode(node, node.scanRoots || []);
          const updated = updateRemoteNode(node.id, {
            online: true,
            lastSyncedAt: snapshot.inspectedAt,
            lastSnapshot: snapshot,
            lastError: '',
          });
          return { id: node.id, ok: true, node: sanitizeRemoteNode(updated) };
        } catch (err) {
          const updated = updateRemoteNode(node.id, {
            online: false,
            lastError: err.message,
          });
          return { id: node.id, ok: false, error: err.message, node: sanitizeRemoteNode(updated) };
        }
      })
    );
    res.json({
      results,
      nodes: getRemoteNodes().map(sanitizeRemoteNode),
    });
  });

  app.post('/api/remote-nodes/:id/start-project', async (req, res) => {
    const node = getRemoteNodeById(req.params.id);
    if (!node) return res.status(404).json({ error: '远程节点不存在' });
    try {
      res.json(await startRemoteProject(node, req.body || {}));
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  app.post('/api/remote-nodes/:id/kill-pid', async (req, res) => {
    const node = getRemoteNodeById(req.params.id);
    if (!node) return res.status(404).json({ error: '远程节点不存在' });
    try {
      res.json(await killRemotePid(node, req.body?.pid));
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  app.post('/api/remote-nodes/:id/exec', async (req, res) => {
    const node = getRemoteNodeById(req.params.id);
    if (!node) return res.status(404).json({ error: '远程节点不存在' });
    const command = String(req.body?.command || '').trim();
    if (!command) return res.status(400).json({ error: '请输入要执行的命令' });
    try {
      const result = await execRemotePowerShell(node, command, {
        cwd: req.body?.cwd || '',
        sessionId: req.body?.sessionId || `portdeck-term-${node.id}`,
        timeoutMs: 25000,
      });
      res.json(result);
    } catch (err) {
      res.status(502).json({ error: err.message });
    }
  });

  app.post('/api/remote-nodes/:id/browse', async (req, res) => {
    const node = getRemoteNodeById(req.params.id);
    if (!node) return res.status(404).json({ error: '远程节点不存在' });
    try {
      res.json(await browseRemoteDirectory(node, req.body?.path || ''));
    } catch (err) {
      res.status(502).json({ error: err.message });
    }
  });
}
