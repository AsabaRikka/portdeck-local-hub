import fs from 'node:fs';
import path from 'node:path';
import { IGNORE_DIRS } from './constants.js';
import { safeReadText, extractHtmlTitle } from './metadata.js';
import { looksLikePythonWebFile } from './detectors.js';

export function detectPythonPackageWebApp(ctx) {
  const { resolved, dirs, files, relativeLabel, readme, git, batHint, mtime } = ctx;
  const webHtmlRel =
    ['web', 'static', 'frontend', 'templates']
      .filter((d) => dirs.includes(d) && fs.existsSync(path.join(resolved, d, 'index.html')))
      .map((d) => `${d}/index.html`)[0] ||
    (fs.existsSync(path.join(resolved, 'studio', 'dist', 'index.html')) ? 'studio/dist/index.html' : '') ||
    (fs.existsSync(path.join(resolved, 'studio', 'index.html')) ? 'studio/index.html' : '') ||
    (files.includes('index.html') ? 'index.html' : '');

  for (const d of dirs) {
    if (IGNORE_DIRS.has(d) || d.startsWith('.')) continue;
    const pkgDir = path.join(resolved, d);
    if (!fs.existsSync(path.join(pkgDir, '__init__.py'))) continue;

    for (const modName of ['web.py', 'server.py', 'app.py']) {
      const modPath = path.join(pkgDir, modName);
      if (!fs.existsSync(modPath)) continue;
      const info = looksLikePythonWebFile(modPath);
      if (info.isWeb) {
        const modBase = modName.replace(/\.py$/, '');
        const moduleCmd = `python -m ${d}.${modBase}`;
        const port = info.port || batHint?.port || null;
        const htmlTitle = webHtmlRel ? extractHtmlTitle(path.join(resolved, webHtmlRel)) : '';
        const folderName = path.basename(resolved);
        const hasFrontendUi = Boolean(webHtmlRel || dirs.includes('studio'));

        return {
          name: readme.title || htmlTitle || `${d} (${folderName})`,
          folderName: relativeLabel || folderName,
          path: resolved,
          description: readme.desc || `Python 模块化 Web 应用 (${d}.${modBase})`,
          category: hasFrontendUi ? 'integrated' : 'python-web',
          stack: [...info.stack, ...(hasFrontendUi ? ['HTML'] : [])],
          tags: hasFrontendUi ? ['前后端一体化', 'Python'] : ['Python', '后端服务'],
          version: '1.0.0',
          gitCommit: git?.gitCommit || '',
          frontend: {
            type: 'integrated',
            entryFile: webHtmlRel,
            command: '',
            cwd: '',
            port,
            url: port ? `http://localhost:${port}` : '',
          },
          backend: {
            enabled: true,
            command: batHint?.pyCmd || moduleCmd,
            cwd: '',
            port,
            healthUrl: port ? `http://localhost:${port}` : '',
          },
          combinedCommand: batHint?.fallbackCmd || '',
          detectedReason: `Python 包入口 ${d}.${modBase}`,
          mtime,
        };
      }
    }
  }
  return null;
}

export function detectPythonWebProject(ctx) {
  const { resolved, files, folderName, relativeLabel, readme, git, batHint, mtime, hasIndexHtml, publicIndexHtml, staticEntryHtml } = ctx;
  const pyPriority = [
    'launch_studio.py',
    'launch_dashboard.py',
    'start.py',
    'hub.py',
    'server.py',
    'app.py',
    'main.py',
    'web.py',
    'dashboard.py',
  ];
  const pyCandidates = [
    ...pyPriority.filter((f) => files.includes(f)),
    ...files.filter((f) => /\.py$/i.test(f) && /(server|web|dashboard|hub|app|ui)/i.test(f) && !pyPriority.includes(f)),
  ];

  const isInsidePyPackage = files.includes('__init__.py') && !files.includes('requirements.txt') && !batHint;
  if (isInsidePyPackage) return null;

  for (const pyFile of pyCandidates) {
    const info = looksLikePythonWebFile(path.join(resolved, pyFile));
    const hasWebSubdir = Boolean(publicIndexHtml || hasIndexHtml || fs.existsSync(path.join(resolved, 'templates', 'index.html')));
    const launchedByBat = Boolean(batHint?.pyCmd && batHint.pyCmd.includes(pyFile));
    if (info.isWeb || (hasWebSubdir && launchedByBat)) {
      const port = batHint?.port || info.port || null;
      const staticHtml =
        staticEntryHtml ||
        publicIndexHtml ||
        (fs.existsSync(path.join(resolved, 'templates', 'index.html')) ? 'templates/index.html' : '');
      const htmlTitle = staticHtml ? extractHtmlTitle(path.join(resolved, staticHtml)) : '';
      const versionFile = files.includes('version') ? safeReadText(path.join(resolved, 'version'), 64).trim() : '';

      const studioDistHtml = fs.existsSync(path.join(resolved, 'studio', 'dist', 'index.html'))
        ? 'studio/dist/index.html'
        : '';
      const studioTitle = studioDistHtml ? extractHtmlTitle(path.join(resolved, studioDistHtml)) : '';
      const hasFrontendUi = Boolean(staticHtml || studioDistHtml);

      return {
        name: studioTitle || htmlTitle || readme.title || folderName,
        folderName: relativeLabel || folderName,
        path: resolved,
        description: readme.desc || `Python Web 服务 (${pyFile})`,
        category: hasFrontendUi ? 'integrated' : 'python-web',
        stack: [...(info.stack.length ? info.stack : ['Python', 'Web Server']), ...(hasFrontendUi ? ['HTML'] : [])],
        tags: hasFrontendUi ? ['前后端一体化', 'Python'] : ['Python', '后端服务'],
        version: versionFile || '1.0.0',
        gitCommit: git?.gitCommit || '',
        frontend: {
          type: 'integrated',
          entryFile: studioDistHtml || staticHtml,
          command: '',
          cwd: '',
          port,
          url: port ? `http://localhost:${port}` : '',
        },
        backend: {
          enabled: true,
          command: batHint?.pyCmd || `python ${pyFile}`,
          cwd: '',
          port,
          healthUrl: port ? `http://localhost:${port}` : '',
        },
        combinedCommand: '',
        detectedReason: `Python Web 入口 ${batHint?.pyCmd || pyFile}`,
        mtime,
      };
    }
  }
  return null;
}
