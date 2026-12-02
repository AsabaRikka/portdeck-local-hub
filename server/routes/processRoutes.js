import { ROOT_DIR, normalizePath, getProjectById, updateProject } from '../core/store.js';
import { PORT } from '../core/runtimeContext.js';
import { processManager } from '../services/processManager.js';
import { liveDetector } from '../services/liveDetector.js';

export function registerProcessRoutes(app) {
  app.post('/api/projects/:id/start', (req, res) => {
    const project = getProjectById(req.params.id);
    if (!project) return res.status(404).json({ error: '项目不存在' });
    const target = req.body?.target || 'backend';
    try {
      if (target === 'all') {
        if (project.combinedCommand) {
          processManager.startService(project, 'combined');
        } else {
          if (project.backend?.enabled && project.backend?.command) {
            processManager.startService(project, 'backend');
          }
          if (project.frontend?.command) {
            processManager.startService(project, 'frontend');
          }
        }
      } else {
        processManager.startService(project, target);
      }
      updateProject(project.id, { lastOpenedAt: new Date().toISOString() });
      res.json({ runtime: processManager.getProjectRuntime(project.id) });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  app.post('/api/projects/:id/stop', async (req, res) => {
    const project = getProjectById(req.params.id);
    if (!project) return res.status(404).json({ error: '项目不存在' });
    if (normalizePath(project.path) === normalizePath(ROOT_DIR)) {
      return res.status(400).json({ error: 'Portdeck 是当前正在运行的控制台本身，不能从内部停止' });
    }
    const target = req.body?.target || 'all';
    await processManager.stopService(project.id, target);

    try {
      const { matchesByProject } = await liveDetector.detectForProjects(
        [project],
        processManager.getManagedPids(),
        PORT,
        true
      );
      const ext = matchesByProject.get(project.id);
      if (ext) {
        const pidsToKill = new Set();
        if ((target === 'all' || target === 'frontend' || target === 'combined') && ext.frontend?.pid) {
          pidsToKill.add(ext.frontend.pid);
        }
        if ((target === 'all' || target === 'backend' || target === 'combined') && ext.backend?.pid) {
          pidsToKill.add(ext.backend.pid);
        }
        await Promise.all(
          Array.from(pidsToKill).map((pid) => liveDetector.killExternalPid(pid).catch(() => {}))
        );
      }
    } catch {}

    const { matchesByProject: afterMatches } = await liveDetector.detectForProjects(
      [project],
      processManager.getManagedPids(),
      PORT,
      true
    );
    res.json({ runtime: processManager.getProjectRuntime(project.id, afterMatches.get(project.id)) });
  });

  app.post('/api/system/kill-pid', async (req, res) => {
    const pid = Number(req.body?.pid);
    if (!pid) return res.status(400).json({ error: '缺少有效的 PID' });
    try {
      await liveDetector.killExternalPid(pid);
      res.json({ ok: true });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  app.post('/api/projects/:id/restart', async (req, res) => {
    const project = getProjectById(req.params.id);
    if (!project) return res.status(404).json({ error: '项目不存在' });
    const target = req.body?.target || 'backend';
    try {
      await processManager.stopService(project.id, target);
      processManager.startService(project, target);
      res.json({ runtime: processManager.getProjectRuntime(project.id) });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  app.get('/api/projects/:id/logs', (req, res) => {
    res.json(processManager.getLogs(req.params.id));
  });

  app.delete('/api/projects/:id/logs', (req, res) => {
    processManager.clearLogs(req.params.id, req.query.target);
    res.json({ ok: true });
  });
}
