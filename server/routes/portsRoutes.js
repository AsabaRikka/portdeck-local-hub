import { ROOT_DIR, normalizePath, getProjects, getProjectById, updateProject } from '../core/store.js';
import { PORT, enrichProject } from '../core/runtimeContext.js';
import { reconcileStoreWithDisk } from '../services/reconciler.js';
import { processManager } from '../services/processManager.js';
import { liveDetector } from '../services/liveDetector.js';
import { buildPortMatrix, findFreePort, getListeningPortPids } from '../services/portProbe.js';

function buildPortUpdatePatch(project, role, newPort) {
  const nowIso = new Date().toISOString();
  const isIntegrated = project.frontend?.type === 'integrated' || role === 'fullstack-single';
  const nextFrontend = { ...(project.frontend || {}) };
  const nextBackend = { ...(project.backend || {}) };

  if (isIntegrated) {
    nextFrontend.port = newPort;
    nextFrontend.url = `http://localhost:${newPort}`;
    if (project.backend?.enabled) {
      nextBackend.port = newPort;
      nextBackend.healthUrl = `http://localhost:${newPort}`;
    }
    return {
      frontend: nextFrontend,
      backend: nextBackend,
      diskSyncedAt: nowIso,
    };
  }

  if (role === 'frontend') {
    nextFrontend.port = newPort;
    if (nextFrontend.url && /^https?:\/\/(?:localhost|127\.0\.0\.1):\d+/.test(nextFrontend.url)) {
      nextFrontend.url = nextFrontend.url.replace(/:\d+/, `:${newPort}`);
    } else if (!nextFrontend.url) {
      nextFrontend.url = `http://localhost:${newPort}`;
    }
    return { frontend: nextFrontend, diskSyncedAt: nowIso };
  }

  nextBackend.port = newPort;
  if (!nextBackend.healthUrl || /^https?:\/\/(?:localhost|127\.0\.0\.1):\d+/.test(nextBackend.healthUrl)) {
    nextBackend.healthUrl = `http://localhost:${newPort}`;
  }
  return { backend: nextBackend, diskSyncedAt: nowIso };
}

export function registerPortsRoutes(app) {
  app.get('/api/ports', async (_req, res) => {
    try {
      reconcileStoreWithDisk(ROOT_DIR, { force: false, hubPort: PORT });
      const projects = getProjects();
      const { matchesByProject } = await liveDetector.detectForProjects(
        projects,
        processManager.getManagedPids(),
        PORT,
        true,
        ROOT_DIR
      );
      const matrix = await buildPortMatrix(projects, processManager, PORT, matchesByProject, ROOT_DIR);
      res.json(matrix);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/ports/suggest', async (req, res) => {
    try {
      const role = req.body?.role === 'backend' ? 'backend' : 'frontend';
      const projects = getProjects();
      const osPortPids = await getListeningPortPids();
      const reserved = new Set([PORT, ...osPortPids.keys()]);
      for (const p of projects) {
        if (p.frontend?.port) reserved.add(Number(p.frontend.port));
        if (p.backend?.port) reserved.add(Number(p.backend.port));
      }
      const startPort = Number(req.body?.startPort) || (role === 'backend' ? 3001 : 5173);
      const port = await findFreePort(startPort, reserved);
      res.json({ port });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.patch('/api/projects/:id/ports', (req, res) => {
    const project = getProjectById(req.params.id);
    if (!project) return res.status(404).json({ error: '项目不存在' });

    const { frontendPort, frontendUrl, backendPort, backendHealthUrl } = req.body || {};
    const nextFrontend = { ...project.frontend };
    const nextBackend = { ...project.backend };

    if (frontendPort !== undefined) {
      const pNum = frontendPort ? Number(frontendPort) : null;
      nextFrontend.port = pNum;
      if (project.frontend?.type === 'integrated') {
        nextBackend.port = pNum;
        nextFrontend.url = pNum ? `http://localhost:${pNum}` : '';
        nextBackend.healthUrl = pNum ? `http://localhost:${pNum}` : '';
      } else if (
        frontendUrl === undefined &&
        nextFrontend.url &&
        /^https?:\/\/(?:localhost|127\.0\.0\.1):\d+/.test(nextFrontend.url) &&
        pNum
      ) {
        nextFrontend.url = nextFrontend.url.replace(/:\d+/, `:${pNum}`);
      }
    }
    if (frontendUrl !== undefined) {
      nextFrontend.url = String(frontendUrl).trim();
    }
    if (backendPort !== undefined) {
      const bNum = backendPort ? Number(backendPort) : null;
      nextBackend.port = bNum;
      if (project.frontend?.type === 'integrated') {
        nextFrontend.port = bNum;
        nextFrontend.url = bNum ? `http://localhost:${bNum}` : '';
      }
      if (backendHealthUrl === undefined && bNum) {
        nextBackend.healthUrl = `http://localhost:${bNum}`;
      }
    }
    if (backendHealthUrl !== undefined) {
      nextBackend.healthUrl = String(backendHealthUrl).trim();
    }

    const updated = updateProject(project.id, {
      frontend: nextFrontend,
      backend: nextBackend,
      diskSyncedAt: new Date().toISOString(),
    });
    res.json(enrichProject(updated));
  });

  app.post('/api/ports/resolve-conflicts', async (req, res) => {
    try {
      const targetPort = req.body?.port ? Number(req.body.port) : null;
      const autoRestartRunning = Boolean(req.body?.autoRestartRunning);

      const projects = getProjects();
      const normRoot = normalizePath(ROOT_DIR);

      // Keep Portdeck itself pinned to hubPort
      for (const p of projects) {
        if (normalizePath(p.path) === normRoot) {
          if (Number(p.frontend?.port) !== PORT || Number(p.backend?.port) !== PORT) {
            updateProject(p.id, {
              frontend: { ...p.frontend, type: 'integrated', port: PORT, url: `http://localhost:${PORT}` },
              backend: { ...p.backend, enabled: true, port: PORT, healthUrl: `http://localhost:${PORT}` },
              diskSyncedAt: new Date().toISOString(),
            });
          }
        }
      }

      const freshBefore = getProjects();
      const { matchesByProject: beforeMatches } = await liveDetector.detectForProjects(
        freshBefore,
        processManager.getManagedPids(),
        PORT,
        true,
        ROOT_DIR
      );
      const beforeMatrix = await buildPortMatrix(freshBefore, processManager, PORT, beforeMatches, ROOT_DIR);
      const osPortPids = await getListeningPortPids();

      // Reserve ALL currently claimed ports + OS listening ports + hubPort so newly picked ports NEVER collide
      const reserved = new Set([PORT, ...osPortPids.keys()]);
      for (const node of beforeMatrix.portNodes) {
        reserved.add(Number(node.port));
      }
      for (const p of freshBefore) {
        if (p.frontend?.port) reserved.add(Number(p.frontend.port));
        if (p.backend?.port) reserved.add(Number(p.backend.port));
      }

      const changes = [];
      const skippedLive = [];

      const targetConflicts = targetPort
        ? beforeMatrix.conflicts.filter((c) => Number(c.port) === targetPort)
        : beforeMatrix.conflicts;

      for (const cg of targetConflicts) {
        const conflictPort = Number(cg.port);
        // cg.bindings is already sorted by keeper priority: live running > pinned > list order
        const keeper = cg.bindings[0];
        if (keeper) {
          const keeperProj = getProjectById(keeper.projectId);
          // If the running keeper's saved configuredPort drifted from its real livePort, align it
          if (keeperProj && keeper.managedRunning && keeper.livePort === conflictPort && keeper.configuredPort !== conflictPort) {
            updateProject(keeperProj.id, buildPortUpdatePatch(keeperProj, keeper.role, conflictPort));
          }
        }

        for (const b of cg.bindings.slice(1)) {
          const proj = getProjectById(b.projectId);
          if (!proj) continue;

          const basePort =
            b.role === 'frontend'
              ? conflictPort >= 5000 && conflictPort < 6000
                ? 5173
                : Math.max(5173, conflictPort + 1)
              : conflictPort >= 8000
              ? 8000
              : 3001;

          if (b.managedRunning) {
            if (autoRestartRunning && !b.isExternalLive) {
              const free = await findFreePort(basePort, reserved);
              reserved.add(free);
              const updatedProj = updateProject(proj.id, buildPortUpdatePatch(proj, b.role, free));
              const stopTarget =
                processManager.getServiceStatus(proj.id, 'combined').status === 'running'
                  ? 'combined'
                  : b.role === 'frontend'
                  ? 'frontend'
                  : 'backend';
              await processManager.stopService(proj.id, stopTarget);
              processManager.startService(updatedProj, stopTarget);
              changes.push({
                projectId: proj.id,
                name: proj.name,
                role: b.role,
                oldPort: conflictPort,
                newPort: free,
                restarted: true,
              });
            } else {
              skippedLive.push({
                projectId: proj.id,
                name: proj.name,
                role: b.role,
                port: conflictPort,
                pid: b.managedPid,
                isExternalLive: Boolean(b.isExternalLive),
                reason: b.isExternalLive
                  ? '由外部终端运行中，需手动停止或关闭外部终端后切换到新端口'
                  : '服务正在运行中，需停止并重启以切换到新端口',
              });
            }
            continue;
          }

          // Idle conflicting project: reassign cleanly to a guaranteed-free port
          const free = await findFreePort(basePort, reserved);
          reserved.add(free);
          updateProject(proj.id, buildPortUpdatePatch(proj, b.role, free));
          changes.push({
            projectId: proj.id,
            name: proj.name,
            role: b.role,
            oldPort: conflictPort,
            newPort: free,
            restarted: false,
          });
        }
      }

      // Also resolve any idle project accidentally configured on Portdeck's own hubPort
      if (!targetPort) {
        for (const p of getProjects()) {
          if (normalizePath(p.path) === normRoot) continue;
          const feP = p.frontend?.type !== 'static-html' ? Number(p.frontend?.port || 0) : 0;
          if (feP === PORT) {
            const free = await findFreePort(5173, reserved);
            reserved.add(free);
            updateProject(p.id, buildPortUpdatePatch(p, 'frontend', free));
            changes.push({ projectId: p.id, name: p.name, role: 'frontend', oldPort: PORT, newPort: free, restarted: false });
          }
          const beP = p.backend?.enabled && p.frontend?.type !== 'integrated' ? Number(p.backend?.port || 0) : 0;
          if (beP === PORT) {
            const free = await findFreePort(3001, reserved);
            reserved.add(free);
            updateProject(p.id, buildPortUpdatePatch(p, 'backend', free));
            changes.push({ projectId: p.id, name: p.name, role: 'backend', oldPort: PORT, newPort: free, restarted: false });
          }
        }
      }

      const refreshedProjects = getProjects();
      const { matchesByProject: afterMatches } = await liveDetector.detectForProjects(
        refreshedProjects,
        processManager.getManagedPids(),
        PORT,
        true,
        ROOT_DIR
      );
      const updatedMatrix = await buildPortMatrix(refreshedProjects, processManager, PORT, afterMatches, ROOT_DIR);
      const liveConflicts = updatedMatrix.conflicts.map((c) => ({
        port: c.port,
        projects: c.bindings.map((b) => b.projectName),
        reasonLabel: c.reasonLabel,
      }));
      res.json({ changes, skippedLive, liveConflicts, matrix: updatedMatrix });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });
}
