import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { ROOT_DIR, normalizePath, getProjects } from './store.js';

const IGNORE_DIRS = new Set([
  'node_modules',
  '.git',
  '.venv',
  'venv',
  '__pycache__',
  'dist',
  'build',
  '.next',
  '.nuxt',
  '.svelte-kit',
  '.cache',
  '.idea',
  '.vscode',
  '.claude',
  '.codex',
  '.agent',
  '.github',
  '.harness',
  '.hypit',
  'assets',
  'images',
  'temp_frames',
  'precise_frames',
  'orig_frames',
  'inspect_shots',
  'lancedb_storage',
  'playwright-profile',
  '.browser_profile',
  '.oceanengine_profile',
  'downloads',
  'output',
  'outputs',
  'archive',
  'cache',
  'scratch',
  'work',
]);

const FRONTEND_DEPS = [
  'vite',
  'react',
  'react-dom',
  'vue',
  'next',
  'nuxt',
  'svelte',
  'astro',
  'three',
  '@angular/core',
  'tailwindcss',
  'parcel',
  'webpack',
  'solid-js',
];

const BACKEND_NODE_DEPS = [
  'express',
  'fastify',
  'koa',
  'hono',
  '@nestjs/core',
  'socket.io',
  'ws',
];

function safeReadText(filePath, maxBytes = 64 * 1024) {
  try {
    const fd = fs.openSync(filePath, 'r');
    const buf = Buffer.alloc(maxBytes);
    const bytesRead = fs.readSync(fd, buf, 0, maxBytes, 0);
    fs.closeSync(fd);
    return buf.subarray(0, bytesRead).toString('utf8');
  } catch {
    return '';
  }
}

function safeReadJson(filePath) {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return null;
  }
}

function extractHtmlTitle(htmlPath) {
  const text = safeReadText(htmlPath, 16 * 1024);
  const match = text.match(/<title[^>]*>([^<]+)<\/title>/i);
  return match ? match[1].replace(/\s+/g, ' ').trim() : '';
}

function extractReadmeInfo(dirPath) {
  const candidates = ['README.md', 'README.zh.md', 'README.zh-CN.md', 'readme.md'];
  for (const name of candidates) {
    const full = path.join(dirPath, name);
    if (!fs.existsSync(full)) continue;
    const text = safeReadText(full, 8192);
    const lines = text.split(/\r?\n/).map((l) => l.trim());
    let title = '';
    let desc = '';
    for (const line of lines) {
      if (!line || line.startsWith('![') || line.startsWith('[![') || line.startsWith('<')) continue;
      if (!title && line.startsWith('#')) {
        title = line.replace(/^#+\s*/, '').replace(/[`*_]/g, '').trim();
        continue;
      }
      if (title && !desc && !line.startsWith('#') && !line.startsWith('```') && !line.startsWith('---')) {
        desc = line
          .replace(/^[>\-*•]+\s*/g, '')
          .replace(/[`*_[\]]/g, '')
          .trim();
        if (desc.length > 140) desc = `${desc.slice(0, 137)}...`;
        break;
      }
    }
    if (title || desc) return { title, desc };
  }
  return { title: '', desc: '' };
}

function detectPortFromCode(text) {
  if (!text) return null;
  const patterns = [
    /port\s*[:=]\s*(?:Number\()?(?:(?:process\.env\.[A-Z0-9_]+\s*(?:\|\||\?\?)\s*)+)?['"]?(\d{4,5})['"]?/i,
    /\.listen\(\s*(\d{4,5})/i,
    /localhost:(\d{4,5})/i,
    /127\.0\.0\.1:(\d{4,5})/i,
    /--port[=\s]+(\d{4,5})/i,
    /port\s*=\s*['"]?(\d{4,5})['"]?/i,
  ];
  for (const re of patterns) {
    const m = text.match(re);
    if (m) {
      const n = Number(m[1]);
      if (n >= 1024 && n <= 65535) return n;
    }
  }
  return null;
}

function detectViteConfigPort(dirPath) {
  for (const f of ['vite.config.ts', 'vite.config.js', 'vite.config.mjs']) {
    const p = path.join(dirPath, f);
    if (fs.existsSync(p)) {
      const content = safeReadText(p, 16384);
      let vitePort = null;
      const serverBlock = content.match(/server\s*:\s*\{[\s\S]{0,600}\}/);
      if (serverBlock) {
        const portMatch = serverBlock[0].match(/port\s*:\s*(\d{4,5})/);
        if (portMatch) vitePort = Number(portMatch[1]);
      }
      const proxyPortMatch = content.match(/target\s*:\s*['"`]https?:\/\/(?:localhost|127\.0\.0\.1):(\d{4,5})/);
      const apiConstMatch = content.match(/API_PORT\s*=\s*[^\r\n;]*?['"]?(\d{4,5})['"]?/);
      const proxyTargetPort = proxyPortMatch
        ? Number(proxyPortMatch[1])
        : apiConstMatch
        ? Number(apiConstMatch[1])
        : null;
      return { vitePort, proxyTargetPort };
    }
  }
  return null;
}

function detectGitInfo(dirPath) {
  if (!fs.existsSync(path.join(dirPath, '.git'))) return null;
  try {
    const commit = execFileSync('git', ['rev-parse', '--short', 'HEAD'], {
      cwd: dirPath,
      timeout: 1500,
      stdio: ['ignore', 'pipe', 'ignore'],
    })
      .toString('utf8')
      .trim();
    return { gitCommit: commit };
  } catch {
    return null;
  }
}

function detectNodeStack(pkg) {
  const allDeps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };
  const stack = [];
  const check = (dep, label) => {
    if (allDeps[dep] && !stack.includes(label)) stack.push(label);
  };
  check('vite', 'Vite');
  check('next', 'Next.js');
  check('nuxt', 'Nuxt');
  check('react', 'React');
  check('vue', 'Vue');
  check('svelte', 'Svelte');
  check('astro', 'Astro');
  check('three', 'Three.js');
  check('tailwindcss', 'Tailwind');
  check('typescript', 'TypeScript');
  check('express', 'Express');
  check('fastify', 'Fastify');
  check('hono', 'Hono');
  check('socket.io', 'Socket.IO');
  check('motion', 'Motion');
  if (stack.length === 0) stack.push('Node.js');
  return stack;
}

function looksLikePythonWebFile(filePath) {
  const text = safeReadText(filePath, 24 * 1024);
  if (!text) return { isWeb: false, stack: [], port: null };
  const stack = ['Python'];
  let isWeb = false;
  if (/fastapi/i.test(text)) {
    isWeb = true;
    stack.push('FastAPI');
  }
  if (/flask/i.test(text)) {
    isWeb = true;
    stack.push('Flask');
  }
  if (/uvicorn/i.test(text)) {
    isWeb = true;
    if (!stack.includes('FastAPI')) stack.push('Uvicorn');
  }
  if (/http\.server|SimpleHTTPRequestHandler|ThreadingHTTPServer|BaseHTTPRequestHandler|HTTPServer/.test(text)) {
    isWeb = true;
    stack.push('HTTP Server');
  }
  if (/aiohttp|tornado|starlette|gradio|streamlit|bottle/i.test(text)) {
    isWeb = true;
    const m = text.match(/(aiohttp|tornado|starlette|gradio|streamlit|bottle)/i);
    if (m) stack.push(m[1]);
  }
  const port = detectPortFromCode(text);
  return { isWeb, stack, port };
}

function findBatHints(dirPath, files) {
  const batFiles = files.filter((f) => /\.bat$/i.test(f) && /(start|run|launch|dev|http|hub|web)/i.test(f));
  for (const bat of batFiles) {
    const content = safeReadText(path.join(dirPath, bat), 4096);
    const port = detectPortFromCode(content);
    const pyMatch = content.match(/python[3]?[ \t]+((?:-m[ \t]+)?[\w./-]+(?:\.py)?(?:[ \t]+[^\r\n&|]+)?)/i);
    const uvMatch = content.match(/uv[ \t]+run[ \t]+([^\r\n&|]+)/i);
    const nodeMatch = content.match(/node[ \t]+([\w./-]+\.(?:js|mjs))/i);
    const npmMatch = content.match(/npm[ \t]+run[ \t]+([\w:-]+)/i);
    return {
      batFile: bat,
      port,
      pyCmd: pyMatch ? `python ${pyMatch[1].trim()}` : uvMatch ? `uv run ${uvMatch[1].trim()}` : '',
      nodeCmd: nodeMatch ? `node ${nodeMatch[1].trim()}` : '',
      npmCmd: npmMatch ? `npm run ${npmMatch[1].trim()}` : '',
    };
  }
  return null;
}

export function inspectProjectDirectory(dirPath, relativeLabel = '') {
  const resolved = path.resolve(dirPath);

  let entries;
  try {
    entries = fs.readdirSync(resolved, { withFileTypes: true });
  } catch {
    return null;
  }

  const files = entries.filter((e) => e.isFile()).map((e) => e.name);
  const dirs = entries.filter((e) => e.isDirectory()).map((e) => e.name);
  if (files.length === 0 && dirs.length === 0) return null;

  const folderName = path.basename(resolved);
  const stat = fs.statSync(resolved);
  const readme = extractReadmeInfo(resolved);
  const git = detectGitInfo(resolved);
  const batHint = findBatHints(resolved, files);

  const htmlFiles = files.filter((f) => /\.html?$/i.test(f));
  const hasIndexHtml = files.includes('index.html');
  const staticEntryHtml = hasIndexHtml
    ? 'index.html'
    : htmlFiles.find((f) => /(dashboard|app|main|viewer|preview)/i.test(f)) || htmlFiles[0] || '';

  // 1. Check package.json (Node / Vite / React / Next / Express Full-Stack)
  if (files.includes('package.json')) {
    const pkg = safeReadJson(path.join(resolved, 'package.json'));
    if (pkg) {
      const allDeps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };
      const scripts = pkg.scripts || {};
      const hasFrontendDep = FRONTEND_DEPS.some((d) => Boolean(allDeps[d]));
      const hasBackendDep = BACKEND_NODE_DEPS.some((d) => Boolean(allDeps[d]));
      const hasViteConfig = files.some((f) => /^vite\.config\./i.test(f));
      const hasNextConfig = files.some((f) => /^next\.config\./i.test(f));
      const hasServerDir = dirs.includes('server') || dirs.includes('backend') || dirs.includes('api');
      const hasWebSignal = hasFrontendDep || hasBackendDep || hasViteConfig || hasNextConfig || hasIndexHtml;

      // Skip non-web packages (e.g. pure CLI repos without frontend/backend web signals)
      if (hasWebSignal && (scripts.dev || scripts.start || scripts.preview || hasIndexHtml || hasBackendDep)) {
        const stack = detectNodeStack(pkg);
        const viteInfo = detectViteConfigPort(resolved);
        const vitePort = typeof viteInfo === 'number' ? viteInfo : viteInfo?.vitePort || null;
        const proxyPort = typeof viteInfo === 'object' && viteInfo ? viteInfo.proxyTargetPort : null;

        let serverPort = proxyPort || null;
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
        const hasSeparateClientScript = Boolean(
          scripts['dev:client'] || scripts.client || scripts['dev:web'] || scripts.frontend
        );
        const devIsConcurrently = typeof scripts.dev === 'string' && /concurrently/i.test(scripts.dev);

        let category = 'frontend';
        let combinedCommand = '';
        let frontend = {
          type: 'dev-server',
          entryFile: hasIndexHtml ? 'index.html' : '',
          command: scripts.dev ? 'npm run dev' : scripts.preview ? 'npm run preview' : scripts.start ? 'npm start' : '',
          cwd: '',
          port: vitePort || (hasNextConfig ? 3000 : hasViteConfig || allDeps.vite ? 5173 : null),
          url: '',
        };
        let backend = {
          enabled: false,
          command: '',
          cwd: '',
          port: serverPort,
          healthUrl: '',
        };

        if (hasSeparateServerScript || hasBackendDep || hasServerDir || devIsConcurrently) {
          category = 'fullstack';
          if (devIsConcurrently) {
            combinedCommand = 'npm run dev';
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
            : !devIsConcurrently && scripts.dev
            ? 'dev'
            : '';

          backend.enabled = Boolean(serverScriptName || hasBackendDep);
          backend.command = serverScriptName
            ? `npm run ${serverScriptName}`
            : fs.existsSync(path.join(resolved, 'server/index.mjs'))
            ? 'node server/index.mjs'
            : fs.existsSync(path.join(resolved, 'server/index.js'))
            ? 'node server/index.js'
            : fs.existsSync(path.join(resolved, 'server.js'))
            ? 'node server.js'
            : '';
          frontend.command = clientScriptName ? `npm run ${clientScriptName}` : combinedCommand || frontend.command;
          if (!hasFrontendDep && !hasIndexHtml && hasBackendDep) {
            frontend.type = 'integrated';
            frontend.command = '';
          }
        }

        const htmlTitle = hasIndexHtml ? extractHtmlTitle(path.join(resolved, 'index.html')) : '';
        const prettyPkgName = pkg.name && !/^project[-_\s]?\d+$/i.test(pkg.name) ? pkg.name : '';
        const displayName = htmlTitle || readme.title || prettyPkgName || folderName;

        return {
          name: displayName,
          folderName: relativeLabel || folderName,
          path: resolved,
          description: pkg.description || readme.desc || `${stack.join(' · ')} 本地 Web 项目`,
          category,
          stack,
          tags: [category === 'fullstack' ? '全栈' : '前端', ...stack.slice(0, 2)],
          version: pkg.version || '1.0.0',
          gitCommit: git?.gitCommit || '',
          frontend,
          backend,
          combinedCommand,
          detectedReason: `package.json (${stack.join(', ')})`,
          mtime: stat.mtime.toISOString(),
        };
      }
    }
  }

  // 2. Check standalone Node HTTP server without package.json (e.g., server.js + public/)
  const nodeServerFile = ['server.js', 'server.mjs', 'app.js'].find((f) => files.includes(f));
  if (nodeServerFile) {
    const code = safeReadText(path.join(resolved, nodeServerFile), 64 * 1024);
    const isBrowserScript = /document\.(getElementById|querySelector|createElement)|window\.addEventListener/.test(code) && !/require\(|createServer|express\(|from\s+['"]node:/.test(code);
    const isNodeServer = !isBrowserScript && /(createServer|express\(|fastify\(|require\(['"](?:node:)?http['"]|from\s+['"]node:(?:http|https|fs|path|crypto)['"]|\.(?:listen)\(\s*(?:\d|port|PORT))/.test(code);
    if (isNodeServer) {
      const port = detectPortFromCode(code) || batHint?.port || 3000;
      const webHtml =
        hasIndexHtml
          ? 'index.html'
          : fs.existsSync(path.join(resolved, 'public', 'index.html'))
          ? 'public/index.html'
          : fs.existsSync(path.join(resolved, 'web', 'index.html'))
          ? 'web/index.html'
          : '';
      const htmlTitle = webHtml ? extractHtmlTitle(path.join(resolved, webHtml)) : '';
      return {
        name: htmlTitle || readme.title || folderName,
        folderName: relativeLabel || folderName,
        path: resolved,
        description: readme.desc || `Node.js 本地服务 (${nodeServerFile})`,
        category: 'fullstack',
        stack: ['Node.js', 'HTTP Server', ...(webHtml ? ['Web UI'] : [])],
        tags: ['全栈', 'Node.js'],
        version: '1.0.0',
        gitCommit: git?.gitCommit || '',
        frontend: {
          type: 'integrated',
          entryFile: webHtml,
          command: '',
          cwd: '',
          port,
          url: port ? `http://127.0.0.1:${port}` : '',
        },
        backend: {
          enabled: true,
          command: `node ${nodeServerFile}`,
          cwd: '',
          port,
          healthUrl: port ? `http://127.0.0.1:${port}` : '',
        },
        combinedCommand: '',
        detectedReason: `Node 服务入口 ${nodeServerFile}`,
        mtime: stat.mtime.toISOString(),
      };
    }
  }

  // 3. Check Python Web Server / Dashboard (server.py, hub.py, app.py, launch_dashboard.py)
  const pyPriority = ['server.py', 'hub.py', 'app.py', 'main.py', 'web.py', 'launch_dashboard.py', 'dashboard.py'];
  const pyCandidates = [
    ...pyPriority.filter((f) => files.includes(f)),
    ...files.filter((f) => /\.py$/i.test(f) && /(server|web|dashboard|hub|app|ui)/i.test(f) && !pyPriority.includes(f)),
  ];

  for (const pyFile of pyCandidates) {
    const info = looksLikePythonWebFile(path.join(resolved, pyFile));
    const hasWebSubdir =
      fs.existsSync(path.join(resolved, 'web', 'index.html')) ||
      fs.existsSync(path.join(resolved, 'static', 'index.html')) ||
      fs.existsSync(path.join(resolved, 'templates', 'index.html'));
    const launchedByBat = Boolean(batHint?.pyCmd && batHint.pyCmd.includes(pyFile));
    if (info.isWeb || (hasWebSubdir && launchedByBat)) {
      const port = info.port || batHint?.port || null;
      const staticHtml =
        staticEntryHtml ||
        (fs.existsSync(path.join(resolved, 'web', 'index.html')) ? 'web/index.html' : '') ||
        (fs.existsSync(path.join(resolved, 'static', 'index.html')) ? 'static/index.html' : '') ||
        (fs.existsSync(path.join(resolved, 'templates', 'index.html')) ? 'templates/index.html' : '');
      const htmlTitle = staticHtml ? extractHtmlTitle(path.join(resolved, staticHtml)) : '';
      const versionFile = files.includes('version') ? safeReadText(path.join(resolved, 'version'), 64).trim() : '';

      return {
        name: htmlTitle || readme.title || folderName,
        folderName: relativeLabel || folderName,
        path: resolved,
        description: readme.desc || `Python Web 服务 (${pyFile})`,
        category: 'python-web',
        stack: [...(info.stack.length ? info.stack : ['Python', 'Web Server']), ...(staticHtml ? ['HTML'] : [])],
        tags: ['Python', '后端服务'],
        version: versionFile || '1.0.0',
        gitCommit: git?.gitCommit || '',
        frontend: {
          type: staticHtml && !port ? 'static-html' : 'integrated',
          entryFile: staticHtml,
          command: '',
          cwd: '',
          port,
          url: port ? `http://127.0.0.1:${port}` : '',
        },
        backend: {
          enabled: true,
          command: batHint?.pyCmd || `python ${pyFile}`,
          cwd: '',
          port,
          healthUrl: port ? `http://127.0.0.1:${port}` : '',
        },
        combinedCommand: '',
        detectedReason: `Python Web 入口 ${pyFile}`,
        mtime: stat.mtime.toISOString(),
      };
    }
  }

  // 4. Check Standalone HTML Web Page / Interactive Report / Dashboard
  if (staticEntryHtml) {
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
      mtime: stat.mtime.toISOString(),
    };
  }

  return null;
}

export function scanAgentDirectory(rootPath, maxDepth = 2) {
  const resolvedRoot = path.resolve(rootPath);
  if (!fs.existsSync(resolvedRoot) || !fs.statSync(resolvedRoot).isDirectory()) {
    throw new Error(`目录不存在或无法访问: ${resolvedRoot}`);
  }

  const existingProjects = getProjects({ includeTrashed: true });
  const existingByPath = new Map(existingProjects.map((p) => [normalizePath(p.path), p]));
  const discovered = [];
  const seenPaths = new Set();

  function walk(currentDir, depth) {
    if (depth > maxDepth) return;
    let children;
    try {
      children = fs.readdirSync(currentDir, { withFileTypes: true });
    } catch {
      return;
    }

    for (const child of children) {
      if (!child.isDirectory()) continue;
      if (IGNORE_DIRS.has(child.name) || child.name.startsWith('.')) continue;

      const full = path.join(currentDir, child.name);
      const norm = normalizePath(full);
      if (seenPaths.has(norm)) continue;

      const rel = path.relative(resolvedRoot, full).replace(/\\/g, '/');
      const detected = inspectProjectDirectory(full, rel);

      if (detected) {
        seenPaths.add(norm);
        const existing = existingByPath.get(norm);
        discovered.push({
          ...detected,
          alreadyImported: Boolean(existing),
          isTrashed: Boolean(existing?.trashed),
          existingId: existing?.id || null,
        });
        // Do not descend into sub-folders of an already matched project unless it's a pure static file container
        if (detected.category !== 'static') {
          continue;
        }
      }

      if (depth < maxDepth) {
        walk(full, depth + 1);
      }
    }
  }

  walk(resolvedRoot, 1);

  // Sort: new discoveries first, then by recent modification time
  discovered.sort((a, b) => {
    if (a.alreadyImported !== b.alreadyImported) return a.alreadyImported ? 1 : -1;
    return new Date(b.mtime).getTime() - new Date(a.mtime).getTime();
  });

  return {
    rootPath: resolvedRoot,
    scannedAt: new Date().toISOString(),
    totalFound: discovered.length,
    newFound: discovered.filter((d) => !d.alreadyImported).length,
    projects: discovered,
  };
}
