import fs from 'node:fs';
import path from 'node:path';
import { FRONTEND_DEPS, BACKEND_NODE_DEPS } from './constants.js';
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
