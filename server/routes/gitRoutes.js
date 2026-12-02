import { getProjects, getProjectById, addProjectVersion } from '../core/store.js';
import { enrichProject } from '../core/runtimeContext.js';
import {
  buildGitOverview,
  getGitDetail,
  initGitRepo,
  stageGitFiles,
  unstageGitFiles,
  discardGitFile,
  getGitDiff,
  getCommitDiff,
  commitGitChanges,
  checkoutGitBranch,
  setGitRemote,
  pushGitRepo,
  pullGitRepo,
  fetchGitRepo,
} from '../services/gitManager.js';

export function registerGitRoutes(app) {
  app.get('/api/git/overview', async (_req, res) => {
    try {
      const overview = await buildGitOverview(getProjects());
      res.json(overview);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.get('/api/projects/:id/git', async (req, res) => {
    const project = getProjectById(req.params.id);
    if (!project) return res.status(404).json({ error: '项目不存在' });
    try {
      res.json(await getGitDetail(project.path));
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/projects/:id/git/init', async (req, res) => {
    const project = getProjectById(req.params.id);
    if (!project) return res.status(404).json({ error: '项目不存在' });
    try {
      const detail = await initGitRepo(project.path, {
        createGitignore: req.body?.createGitignore !== false,
        initialCommit: Boolean(req.body?.initialCommit),
      });
      res.json(detail);
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  app.post('/api/projects/:id/git/stage', async (req, res) => {
    const project = getProjectById(req.params.id);
    if (!project) return res.status(404).json({ error: '项目不存在' });
    try {
      res.json(await stageGitFiles(project.path, req.body?.files));
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  app.post('/api/projects/:id/git/unstage', async (req, res) => {
    const project = getProjectById(req.params.id);
    if (!project) return res.status(404).json({ error: '项目不存在' });
    try {
      res.json(await unstageGitFiles(project.path, req.body?.files));
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  app.post('/api/projects/:id/git/discard', async (req, res) => {
    const project = getProjectById(req.params.id);
    if (!project) return res.status(404).json({ error: '项目不存在' });
    try {
      res.json(await discardGitFile(project.path, req.body?.filePath, Boolean(req.body?.untracked)));
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  app.post('/api/projects/:id/git/diff', async (req, res) => {
    const project = getProjectById(req.params.id);
    if (!project) return res.status(404).json({ error: '项目不存在' });
    try {
      res.json(
        await getGitDiff(
          project.path,
          req.body?.filePath,
          Boolean(req.body?.staged),
          Boolean(req.body?.untracked)
        )
      );
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  app.get('/api/projects/:id/git/commit/:hash', async (req, res) => {
    const project = getProjectById(req.params.id);
    if (!project) return res.status(404).json({ error: '项目不存在' });
    try {
      res.json(await getCommitDiff(project.path, req.params.hash));
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  app.post('/api/projects/:id/git/commit', async (req, res) => {
    const project = getProjectById(req.params.id);
    if (!project) return res.status(404).json({ error: '项目不存在' });
    try {
      const { message, stageAll = true, recordVersion = false, version, versionLabel } = req.body || {};
      const result = await commitGitChanges(project.path, { message, stageAll });
      let updatedProject = null;
      if (recordVersion) {
        updatedProject = addProjectVersion(project.id, {
          version: version || project.version,
          label: versionLabel || 'feat',
          notes: message,
          gitCommit: result.commitHash,
          setAsCurrent: true,
        });
      }
      res.json({
        ...result,
        project: updatedProject ? enrichProject(updatedProject) : null,
      });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  app.post('/api/projects/:id/git/checkout', async (req, res) => {
    const project = getProjectById(req.params.id);
    if (!project) return res.status(404).json({ error: '项目不存在' });
    try {
      res.json(
        await checkoutGitBranch(project.path, {
          branch: req.body?.branch,
          create: Boolean(req.body?.create),
        })
      );
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  app.post('/api/projects/:id/git/remote', async (req, res) => {
    const project = getProjectById(req.params.id);
    if (!project) return res.status(404).json({ error: '项目不存在' });
    try {
      res.json(await setGitRemote(project.path, req.body?.url || ''));
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  app.post('/api/projects/:id/git/push', async (req, res) => {
    const project = getProjectById(req.params.id);
    if (!project) return res.status(404).json({ error: '项目不存在' });
    try {
      res.json(await pushGitRepo(project.path));
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  app.post('/api/projects/:id/git/pull', async (req, res) => {
    const project = getProjectById(req.params.id);
    if (!project) return res.status(404).json({ error: '项目不存在' });
    try {
      res.json(await pullGitRepo(project.path));
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  app.post('/api/projects/:id/git/fetch', async (req, res) => {
    const project = getProjectById(req.params.id);
    if (!project) return res.status(404).json({ error: '项目不存在' });
    try {
      res.json(await fetchGitRepo(project.path));
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });
}
