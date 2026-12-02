import { getProjectById, updateProject } from '../core/store.js';
import { enrichProject } from '../core/runtimeContext.js';
import { inspectProjectBranding, applyProjectBranding } from '../services/brandingManager.js';

export function registerBrandingRoutes(app) {
  app.get('/api/projects/:id/branding', (req, res) => {
    const project = getProjectById(req.params.id);
    if (!project) return res.status(404).json({ error: '项目不存在' });
    try {
      res.json(inspectProjectBranding(project));
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  app.post('/api/projects/:id/branding', (req, res) => {
    const project = getProjectById(req.params.id);
    if (!project) return res.status(404).json({ error: '项目不存在' });
    try {
      const result = applyProjectBranding(project, req.body || {});
      const patch = {
        branding: {
          pageTitle: result.pageTitle,
          iconDataUrl: result.iconDataUrl,
          htmlFile: result.htmlFile,
          updatedAt: result.updatedAt,
        },
      };
      if (req.body?.syncProjectName !== false && result.pageTitle) {
        patch.name = result.pageTitle;
      }
      const updated = updateProject(project.id, patch);
      res.json({
        result,
        project: enrichProject(updated),
      });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });
}
