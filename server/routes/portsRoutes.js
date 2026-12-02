import { ROOT_DIR, normalizePath, getProjects, getProjectById, updateProject } from '../core/store.js';
import { PORT, enrichProject } from '../core/runtimeContext.js';
import { reconcileStoreWithDisk } from '../services/reconciler.js';
import { processManager } from '../services/processManager.js';
import { liveDetector } from '../services/liveDetector.js';
import { buildPortMatrix, findFreePort } from '../services/portProbe.js';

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
      const reserved = new Set([PORT]);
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
    });
    res.json(enrichProject(updated));
  });

  app.post('/api/ports/resolve-conflicts', async (_req, res) => {
    try {
      const projects = getProjects();
      const usedPorts = new Set([PORT]);
      const changes = [];
      const normRoot = normalizePath(ROOT_DIR);

      const { matchesByProject: beforeMatches } = await liveDetector.detectForProjects(
        projects,
        processManager.getManagedPids(),
        PORT,
        true,
        ROOT_DIR
      );
      for (const ext of beforeMatches.values()) {
        if (ext?.frontend?.detectedPort) usedPorts.add(Number(ext.frontend.detectedPort));
        if (ext?.backend?.detectedPort) usedPorts.add(Number(ext.backend.detectedPort));
      }

      const seen = new Set([PORT]);
      for (const p of projects) {
        if (normalizePath(p.path) === normRoot) {
          if (p.frontend?.port !== PORT || p.backend?.port !== PORT) {
            updateProject(p.id, {
              frontend: { ...p.frontend, type: 'integrated', port: PORT, url: `http://localhost:${PORT}` },
              backend: { ...p.backend, enabled: true, port: PORT, healthUrl: `http://localhost:${PORT}` },
            });
          }
          continue;
        }

        const fePort = p.frontend?.type !== 'static-html' ? p.frontend?.port : null;
        if (fePort) {
          if (seen.has(fePort)) {
            const base = fePort >= 5000 ? 5173 : fePort >= 8000 ? 8000 : 3001;
            const free = await findFreePort(base, new Set([...seen, ...usedPorts]));
            seen.add(free);
            usedPorts.add(free);
            const patch = {
              frontend: {
                ...p.frontend,
                port: free,
                url:
                  p.frontend.url && /:\d+/.test(p.frontend.url)
                    ? p.frontend.url.replace(/:\d+/, `:${free}`)
                    : p.frontend.type === 'integrated'
                    ? `http://localhost:${free}`
                    : p.frontend.url,
              },
            };
            if (p.frontend.type === 'integrated') {
              patch.backend = { ...p.backend, port: free, healthUrl: `http://localhost:${free}` };
            }
            updateProject(p.id, patch);
            changes.push({ projectId: p.id, name: p.name, role: 'frontend', oldPort: fePort, newPort: free });
          } else {
            seen.add(fePort);
            usedPorts.add(fePort);
          }
        }

        const bePort = p.backend?.enabled && p.frontend?.type !== 'integrated' ? p.backend?.port : null;
        if (bePort) {
          if (seen.has(bePort)) {
            const base = bePort >= 8000 ? 8000 : 3001;
            const free = await findFreePort(base, new Set([...seen, ...usedPorts]));
            seen.add(free);
            usedPorts.add(free);
            updateProject(p.id, {
              backend: {
                ...p.backend,
                port: free,
                healthUrl: `http://localhost:${free}`,
              },
            });
            changes.push({ projectId: p.id, name: p.name, role: 'backend', oldPort: bePort, newPort: free });
          } else {
            seen.add(bePort);
            usedPorts.add(bePort);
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
      const liveConflicts = updatedMatrix.portNodes
        .filter((n) => n.hasConflict)
        .map((n) => ({
          port: n.port,
          projects: n.bindings.map((b) => b.projectName),
        }));
      res.json({ changes, liveConflicts, matrix: updatedMatrix });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });
}
