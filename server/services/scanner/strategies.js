import fs from 'node:fs';
import path from 'node:path';
import { IGNORE_DIRS, FRONTEND_DEPS, BACKEND_NODE_DEPS } from './constants.js';
import {
  safeReadText,
  safeReadJson,
  extractHtmlTitle,
  detectPkgManager,
  runScriptCmd,
} from './metadata.js';
import {
  detectPortFromCode,
  detectViteConfigPort,
  detectNodeStack,
  looksLikePythonWebFile,
  isPureNodeServerFile,
} from './detectors.js';

export function detectNodePackageProject(ctx) {
  const { resolved, dirs, files, folderName, relativeLabel, readme, git, batHint, mtime, hasIndexHtml, publicIndexHtml } = ctx;
  if (!files.includes('package.json')) return null;

  const pkg = safeReadJson(path.join(resolved, 'package.json'));
  if (!pkg) return null;

  const pm = detectPkgManager(resolved, pkg);
  const allDeps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };
  const scripts = pkg.scripts || {};
  const hasFrontendDep = FRONTEND_DEPS.some((d) => Boolean(allDeps[d]));
  const hasBackendDep = BACKEND_NODE_DEPS.some((d) => Boolean(allDeps[d]));
  const hasViteConfig = files.some((f) => /^vite\.config\./i.test(f));
  const hasNextConfig = files.some((f) => /^next\.config\./i.test(f));
  const hasServerDir = dirs.includes('server') || dirs.includes('backend') || dirs.includes('api');
  const hasWorkspacesWeb =
    Boolean(pkg.workspaces) &&
    Boolean(scripts['dev:web'] || scripts['dev:server'] || (scripts.dev && /web|server|frontend|client/i.test(scripts.dev)));
  const rootNodeServer = ['server.js', 'server.mjs', 'app.js'].find((f) => files.includes(f));
  const rootNodeServerInfo = rootNodeServer
    ? isPureNodeServerFile(path.join(resolved, rootNodeServer))
    : { isServer: false, port: null };
  const hasWebSignal =
    hasFrontendDep ||
    hasBackendDep ||
    hasViteConfig ||
    hasNextConfig ||
    hasIndexHtml ||
    hasWorkspacesWeb ||
    rootNodeServerInfo.isServer ||
    (Boolean(publicIndexHtml) && Boolean(scripts.start || scripts.dev));

  if (!(hasWebSignal && (scripts.dev || scripts.start || scripts.preview || hasIndexHtml || hasBackendDep || rootNodeServerInfo.isServer))) {
    return null;
  }

  const stack = detectNodeStack(pkg, pm);
  const viteInfo = detectViteConfigPort(resolved);
  const vitePort = typeof viteInfo === 'number' ? viteInfo : viteInfo?.vitePort || null;
  const proxyPort = typeof viteInfo === 'object' && viteInfo ? viteInfo.proxyTargetPort : null;

  let serverPort = proxyPort || rootNodeServerInfo.port || batHint?.port || null;
  for (const candidate of [
    'server/index.js',
    'server/index.mjs',
    'server/index.ts',
    'server/server.js',
    'server/server.mjs',
    'server/app.js',
    'server/app.mjs',
    'server.js',
    'server.mjs',
    'backend/index.js',
    'backend/index.mjs',
  ]) {
    const sp = path.join(resolved, candidate);
    if (fs.existsSync(sp)) {
      serverPort = detectPortFromCode(safeReadText(sp, 16384)) || serverPort;
      break;
    }
  }

  const hasSeparateServerScript = Boolean(
    scripts['dev:server'] ||
      scripts['dev:api'] ||
      scripts.server ||
      scripts['start:server'] ||
      scripts['start:api'] ||
      scripts.api ||
      scripts.backend
  );
  const devIsCombined =
    (typeof scripts.dev === 'string' && /concurrently|--filter.*--filter/i.test(scripts.dev)) || hasWorkspacesWeb;

  let category = 'frontend';
  let combinedCommand = '';
  const frontend = {
    type: 'dev-server',
    entryFile: hasIndexHtml ? 'index.html' : publicIndexHtml,
    command: scripts.dev
      ? runScriptCmd(pm, 'dev')
      : scripts.preview
      ? runScriptCmd(pm, 'preview')
      : scripts.start
      ? runScriptCmd(pm, 'start')
      : '',
    cwd: '',
    port: vitePort || (hasNextConfig ? 3000 : hasViteConfig || allDeps.vite ? 5173 : null),
    url: '',
  };
  const backend = {
    enabled: false,
    command: '',
    cwd: '',
    port: serverPort,
    healthUrl: '',
  };

  if (hasSeparateServerScript || hasBackendDep || hasServerDir || devIsCombined || rootNodeServerInfo.isServer) {
    category = 'fullstack';
    if (devIsCombined && scripts.dev) {
      combinedCommand = runScriptCmd(pm, 'dev');
    }
    const serverScriptName = scripts['dev:server']
      ? 'dev:server'
      : scripts['dev:api']
      ? 'dev:api'
      : scripts.server
      ? 'server'
      : scripts['start:server']
      ? 'start:server'
      : scripts['start:api']
      ? 'start:api'
      : scripts.api
      ? 'api'
      : scripts.backend
      ? 'backend'
      : scripts.start
      ? 'start'
      : '';
    const clientScriptName = scripts['dev:client']
      ? 'dev:client'
      : scripts.client
      ? 'client'
      : scripts['dev:web']
      ? 'dev:web'
      : scripts.frontend
      ? 'frontend'
      : !devIsCombined && !rootNodeServerInfo.isServer && scripts.dev
      ? 'dev'
      : '';

    backend.enabled = Boolean(serverScriptName || hasBackendDep || rootNodeServerInfo.isServer);
    backend.command = serverScriptName
      ? runScriptCmd(pm, serverScriptName)
      : rootNodeServer
      ? `node ${rootNodeServer}`
      : fs.existsSync(path.join(resolved, 'server/index.mjs'))
      ? 'node server/index.mjs'
      : fs.existsSync(path.join(resolved, 'server/index.js'))
      ? 'node server/index.js'
      : '';

    if (
      (!hasFrontendDep || (!scripts.dev && !clientScriptName)) &&
      !hasViteConfig &&
      !hasNextConfig &&
      !hasWorkspacesWeb &&
      (rootNodeServerInfo.isServer || hasBackendDep)
    ) {
      category = 'integrated';
      frontend.type = 'integrated';
      frontend.command = '';
      frontend.port = serverPort;
      frontend.url = serverPort ? `http://localhost:${serverPort}` : '';
    } else {
      frontend.command = clientScriptName ? runScriptCmd(pm, clientScriptName) : combinedCommand || frontend.command;
      if (hasWorkspacesWeb && !frontend.port) frontend.port = 5173;
    }
  }

  const entryForTitle = hasIndexHtml ? 'index.html' : publicIndexHtml;
  const htmlTitle = entryForTitle ? extractHtmlTitle(path.join(resolved, entryForTitle)) : '';
  const prettyPkgName = pkg.name && !/^project[-_\s]?\d+$/i.test(pkg.name) ? pkg.name : '';
  const displayName = htmlTitle || readme.title || prettyPkgName || folderName;

  return {
    name: displayName,
    folderName: relativeLabel || folderName,
    path: resolved,
    description: pkg.description || readme.desc || `${stack.join(' · ')} 本地 Web 项目`,
    category,
    stack,
    tags: [
      category === 'integrated' ? '前后端一体化' : category === 'fullstack' ? '全栈' : '前端',
      ...stack.slice(0, 2),
    ],
    version: pkg.version || '1.0.0',
    gitCommit: git?.gitCommit || '',
    frontend,
    backend,
    combinedCommand,
    detectedReason: `package.json (${stack.join(', ')})`,
    mtime,
  };
}

export function detectSplitFolderFullstack(ctx, inspectDir) {
  const { resolved, dirs, relativeLabel, readme, git, batHint, mtime } = ctx;
  const feDirName = ['frontend', 'client', 'web', 'ui'].find((d) => dirs.includes(d));
  const beDirName = ['backend', 'server', 'api'].find((d) => dirs.includes(d));
  if (!feDirName || !beDirName) return null;

  const feInfo = inspectDir(path.join(resolved, feDirName), `${relativeLabel}/${feDirName}`, true);
  const beInfo = inspectDir(path.join(resolved, beDirName), `${relativeLabel}/${beDirName}`, true);
  if (!feInfo && !beInfo) return null;

  const folderName = path.basename(resolved);
  const stack = Array.from(new Set([...(feInfo?.stack || []), ...(beInfo?.stack || [])]));
  const feHtmlTitle = feInfo?.name && feInfo.name !== feDirName ? feInfo.name : '';
  const displayName = readme.title || feHtmlTitle || folderName;

  const fePort = feInfo?.frontend?.port || batHint?.port || null;
  const bePort = beInfo?.backend?.port || batHint?.port || null;

  return {
    name: displayName,
    folderName: relativeLabel || folderName,
    path: resolved,
    description: readme.desc || feInfo?.description || beInfo?.description || `前后端分离全栈项目 (${feDirName} + ${beDirName})`,
    category: 'fullstack',
    stack: stack.length ? stack : ['Full-Stack'],
    tags: ['全栈', ...stack.slice(0, 2)],
    version: feInfo?.version || beInfo?.version || '1.0.0',
    gitCommit: git?.gitCommit || '',
    frontend: {
      type: feInfo?.frontend?.command ? 'dev-server' : bePort ? 'integrated' : feInfo?.frontend?.type || 'dev-server',
      entryFile: feInfo?.frontend?.entryFile ? `${feDirName}/${feInfo.frontend.entryFile}` : '',
      command: feInfo?.frontend?.command || '',
      cwd: feInfo?.frontend?.command ? feDirName : '',
      port: fePort || bePort,
      url: bePort && !feInfo?.frontend?.command ? `http://localhost:${bePort}` : '',
    },
    backend: {
      enabled: true,
      command: beInfo?.backend?.command || batHint?.pyCmd || batHint?.nodeCmd || batHint?.fallbackCmd || '',
      cwd: beInfo?.backend?.command ? beDirName : '',
      port: bePort,
      healthUrl: bePort ? `http://localhost:${bePort}` : '',
    },
    combinedCommand: batHint?.fallbackCmd || batHint?.npmCmd || '',
    detectedReason: `全栈目录 (${feDirName}/ + ${beDirName}/)`,
    mtime,
  };
}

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

export function detectStandaloneNodeServer(ctx) {
  const { resolved, files, folderName, relativeLabel, readme, git, batHint, mtime, hasIndexHtml, publicIndexHtml } = ctx;
  const nodeServerFile = ['server.js', 'server.mjs', 'app.js'].find((f) => files.includes(f));
  if (!nodeServerFile) return null;

  const { isServer, port: codePort } = isPureNodeServerFile(path.join(resolved, nodeServerFile));
  if (!isServer) return null;

  const port = codePort || batHint?.port || 3000;
  const webHtml = hasIndexHtml ? 'index.html' : publicIndexHtml;
  const htmlTitle = webHtml ? extractHtmlTitle(path.join(resolved, webHtml)) : '';
  return {
    name: htmlTitle || readme.title || folderName,
    folderName: relativeLabel || folderName,
    path: resolved,
    description: readme.desc || `Node.js 本地服务 (${nodeServerFile})`,
    category: webHtml ? 'integrated' : 'tool',
    stack: ['Node.js', 'HTTP Server', ...(webHtml ? ['Web UI'] : [])],
    tags: webHtml ? ['前后端一体化', 'Node.js'] : ['Node.js', '本地服务'],
    version: '1.0.0',
    gitCommit: git?.gitCommit || '',
    frontend: {
      type: 'integrated',
      entryFile: webHtml,
      command: '',
      cwd: '',
      port,
      url: port ? `http://localhost:${port}` : '',
    },
    backend: {
      enabled: true,
      command: `node ${nodeServerFile}`,
      cwd: '',
      port,
      healthUrl: port ? `http://localhost:${port}` : '',
    },
    combinedCommand: batHint?.fallbackCmd || '',
    detectedReason: `Node 服务入口 ${nodeServerFile}`,
    mtime,
  };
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

export function detectNonPythonOrBatProject(ctx) {
  const { resolved, dirs, files, folderName, relativeLabel, readme, git, batHint, mtime, staticEntryHtml, publicIndexHtml, isInternalSubcheck } = ctx;

  if (files.includes('go.mod') && files.includes('main.go')) {
    const goCode = safeReadText(path.join(resolved, 'main.go'), 16384);
    if (/ListenAndServe|gin\.|fiber\.|echo\.|http\.Handle/i.test(goCode)) {
      const port = detectPortFromCode(goCode) || 8080;
      return {
        name: readme.title || folderName,
        folderName: relativeLabel || folderName,
        path: resolved,
        description: readme.desc || 'Go Web 本地服务',
        category: 'tool',
        stack: ['Go', 'HTTP Server'],
        tags: ['Go', '后端服务'],
        version: '1.0.0',
        gitCommit: git?.gitCommit || '',
        frontend: { type: 'integrated', entryFile: '', command: '', cwd: '', port, url: `http://localhost:${port}` },
        backend: { enabled: true, command: 'go run .', cwd: '', port, healthUrl: `http://localhost:${port}` },
        combinedCommand: '',
        detectedReason: 'Go Web 服务 (main.go)',
        mtime,
      };
    }
  }

  const composeFile = ['docker-compose.yml', 'docker-compose.yaml', 'compose.yaml', 'compose.yml'].find((f) => files.includes(f));
  if (composeFile) {
    const yml = safeReadText(path.join(resolved, composeFile), 16384);
    const portMatch = yml.match(/['"]?(?:127\.0\.0\.1:)?(\d{4,5}):\d{2,5}['"]?/);
    if (portMatch) {
      const port = Number(portMatch[1]);
      return {
        name: readme.title || folderName,
        folderName: relativeLabel || folderName,
        path: resolved,
        description: readme.desc || `Docker Compose 本地 Web 服务 (${composeFile})`,
        category: 'tool',
        stack: ['Docker', 'Compose'],
        tags: ['Docker', '本地服务'],
        version: '1.0.0',
        gitCommit: git?.gitCommit || '',
        frontend: { type: 'integrated', entryFile: '', command: '', cwd: '', port, url: `http://localhost:${port}` },
        backend: { enabled: true, command: `docker compose up`, cwd: '', port, healthUrl: `http://localhost:${port}` },
        combinedCommand: '',
        detectedReason: `Docker Compose (${composeFile})`,
        mtime,
      };
    }
  }

  if (!isInternalSubcheck && batHint && batHint.isWebLauncher && (batHint.fallbackCmd || batHint.pyCmd || batHint.nodeCmd || batHint.npmCmd)) {
    const cmd = batHint.pyCmd || batHint.nodeCmd || batHint.npmCmd || batHint.fallbackCmd;
    const port = batHint.port || null;
    const hasFeSubdir = dirs.includes('frontend') || dirs.includes('web');
    const feTitle =
      hasFeSubdir && fs.existsSync(path.join(resolved, 'frontend', 'index.html'))
        ? extractHtmlTitle(path.join(resolved, 'frontend', 'index.html'))
        : '';
    return {
      name: feTitle || readme.title || folderName,
      folderName: relativeLabel || folderName,
      path: resolved,
      description: readme.desc || `本地 Web 启动器 (${batHint.batFile})`,
      category: hasFeSubdir ? 'integrated' : 'tool',
      stack: [batHint.batFile.endsWith('.cmd') ? 'CMD' : 'BAT', ...(hasFeSubdir ? ['Web UI'] : ['Local Service'])],
      tags: ['本地服务', '一键启动'],
      version: '1.0.0',
      gitCommit: git?.gitCommit || '',
      frontend: {
        type: 'integrated',
        entryFile:
          hasFeSubdir && fs.existsSync(path.join(resolved, 'frontend', 'index.html'))
            ? 'frontend/index.html'
            : staticEntryHtml || publicIndexHtml,
        command: '',
        cwd: '',
        port,
        url: port ? `http://localhost:${port}` : '',
      },
      backend: {
        enabled: true,
        command: cmd,
        cwd: '',
        port,
        healthUrl: port ? `http://localhost:${port}` : '',
      },
      combinedCommand: '',
      detectedReason: `启动脚本 ${batHint.batFile}`,
      mtime,
    };
  }

  return null;
}

export function detectStaticHtmlProject(ctx) {
  const { resolved, files, folderName, relativeLabel, readme, git, batHint, mtime, staticEntryHtml } = ctx;
  if (!staticEntryHtml) return null;

  const htmlFull = path.join(resolved, staticEntryHtml);
  const htmlTitle = extractHtmlTitle(htmlFull);
  const versionFile = files.includes('version') ? safeReadText(path.join(resolved, 'version'), 64).trim() : '';
  const hasHttpBat = Boolean(batHint && (batHint.pyCmd || batHint.nodeCmd || batHint.npmCmd));

  return {
    name: htmlTitle || readme.title || folderName,
    folderName: relativeLabel || folderName,
    path: resolved,
    description: readme.desc || `静态 Web 页面 (${staticEntryHtml})`,
    category: hasHttpBat ? 'python-web' : 'static',
    stack: hasHttpBat ? ['HTML', 'Local Server'] : ['HTML', 'Static Web'],
    tags: hasHttpBat ? ['本地服务', '静态页'] : ['静态前端'],
    version: versionFile || '1.0.0',
    gitCommit: git?.gitCommit || '',
    frontend: {
      type: 'static-html',
      entryFile: staticEntryHtml,
      command: '',
      cwd: '',
      port: batHint?.port || null,
      url: '',
    },
    backend: {
      enabled: hasHttpBat,
      command: batHint?.pyCmd || batHint?.nodeCmd || batHint?.npmCmd || '',
      cwd: '',
      port: batHint?.port || null,
      healthUrl: '',
    },
    combinedCommand: '',
    detectedReason: `静态入口 ${staticEntryHtml}`,
    mtime,
  };
}
