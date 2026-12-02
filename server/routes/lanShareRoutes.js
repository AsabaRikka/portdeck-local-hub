import {
  ROOT_DIR,
  normalizePath,
  getProjectById,
  getLanConfig,
  updateLanConfig,
  setProjectLanConfig,
} from '../core/store.js';
import { broadcast } from '../core/eventBus.js';
import { PORT, resolveLanTargetForProject, buildLanStatus } from '../core/runtimeContext.js';
import { lanShareManager } from '../services/lanShareManager.js';

export function registerLanShareRoutes(app) {
  app.get('/api/lan/status', async (req, res) => {
    try {
      res.json(await buildLanStatus(req.query.refresh === '1'));
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/lan/config', async (req, res) => {
    try {
      const { preferredIp, shareHub, hubLanPort } = req.body || {};
      const patch = {};
      if (preferredIp !== undefined) patch.preferredIp = preferredIp;
      if (hubLanPort !== undefined && Number(hubLanPort) >= 1025 && Number(hubLanPort) <= 65000) {
        patch.hubLanPort = Number(hubLanPort);
      }
      if (shareHub !== undefined) patch.shareHub = Boolean(shareHub);

      const cfg = updateLanConfig(patch);

      if (shareHub === true || (shareHub === undefined && cfg.shareHub && hubLanPort !== undefined)) {
        const rec = await lanShareManager.startProxy({
          key: 'hub',
          isHub: true,
          preferredLanPort: cfg.hubLanPort || 4161,
          targetResolver: () => ({ port: PORT, name: 'Portdeck 控制台', running: true }),
        });
        if (rec.lanPort !== cfg.hubLanPort) {
          updateLanConfig({ hubLanPort: rec.lanPort });
        }
      } else if (shareHub === false) {
        await lanShareManager.stopProxy('hub');
      }

      const status = await buildLanStatus(false);
      broadcast('live-refresh', { ts: Date.now() });
      res.json(status);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/lan/projects/:id/toggle', async (req, res) => {
    try {
      const project = getProjectById(req.params.id);
      if (!project) return res.status(404).json({ error: '项目不存在' });

      const isSelfHub = normalizePath(project.path) === normalizePath(ROOT_DIR);
      const { enabled, lanPort } = req.body || {};

      if (isSelfHub) {
        const wantEnable = enabled !== undefined ? Boolean(enabled) : !lanShareManager.getActiveRecord('hub');
        const cfg = updateLanConfig({
          shareHub: wantEnable,
          ...(lanPort ? { hubLanPort: Number(lanPort) } : {}),
        });
        if (wantEnable) {
          const rec = await lanShareManager.startProxy({
            key: 'hub',
            isHub: true,
            preferredLanPort: cfg.hubLanPort || 4161,
            targetResolver: () => ({ port: PORT, name: 'Portdeck 控制台', running: true }),
          });
          updateLanConfig({ hubLanPort: rec.lanPort });
        } else {
          await lanShareManager.stopProxy('hub');
        }
        const status = await buildLanStatus(false);
        broadcast('live-refresh', { ts: Date.now() });
        return res.json(status);
      }

      const key = `prj:${project.id}`;
      const current = lanShareManager.getActiveRecord(key);
      const wantEnable = enabled !== undefined ? Boolean(enabled) : !current;
      const saved = getLanConfig().projects?.[project.id];

      if (wantEnable) {
        const rec = await lanShareManager.startProxy({
          key,
          projectId: project.id,
          preferredLanPort: lanPort ? Number(lanPort) : saved?.lanPort || null,
          targetResolver: () => resolveLanTargetForProject(project.id),
        });
        setProjectLanConfig(project.id, { enabled: true, lanPort: rec.lanPort });
      } else {
        await lanShareManager.stopProxy(key);
        setProjectLanConfig(project.id, { enabled: false, lanPort: current?.lanPort || saved?.lanPort });
      }

      const status = await buildLanStatus(false);
      broadcast('live-refresh', { ts: Date.now() });
      res.json(status);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/lan/share-all-running', async (_req, res) => {
    try {
      const statusBefore = await buildLanStatus(true);
      let startedCount = 0;
      for (const item of statusBefore.items) {
        if (!item.running || item.active) continue;
        const rec = await lanShareManager.startProxy({
          key: `prj:${item.projectId}`,
          projectId: item.projectId,
          preferredLanPort: item.lanPort || null,
          targetResolver: () => resolveLanTargetForProject(item.projectId),
        });
        setProjectLanConfig(item.projectId, { enabled: true, lanPort: rec.lanPort });
        startedCount++;
      }
      const status = await buildLanStatus(false);
      broadcast('live-refresh', { ts: Date.now() });
      res.json({ startedCount, ...status });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/lan/stop-all', async (_req, res) => {
    try {
      await lanShareManager.stopAll();
      const cfg = getLanConfig();
      const nextProjects = {};
      for (const [pid, entry] of Object.entries(cfg.projects || {})) {
        nextProjects[pid] = { ...entry, enabled: false };
      }
      updateLanConfig({ shareHub: false, projects: nextProjects });
      const status = await buildLanStatus(false);
      broadcast('live-refresh', { ts: Date.now() });
      res.json(status);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });
}
