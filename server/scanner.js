import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { normalizePath, getProjects } from './store.js';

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
  '.agents',
  '.github',
  '.harness',
  '.hypit',
  '.playwright-cli',
  '.pytest_cache',
  '.runtime',
  '.tmp',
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
  'tests',
  'test',
  'test_results',
  'test-results',
  'docs',
  'release',
  'releases',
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
    const stat = fs.statSync(filePath);
    const fd = fs.openSync(filePath, 'r');
    if (stat.size <= maxBytes) {
      const buf = Buffer.alloc(stat.size);
      const bytesRead = fs.readSync(fd, buf, 0, stat.size, 0);
      fs.closeSync(fd);
      return buf.subarray(0, bytesRead).toString('utf8');
    }
    // Read head + tail so bottom `if __name__ == '__main__'` / port defaults are always captured
    const headSize = Math.floor(maxBytes * 0.65);
    const tailSize = maxBytes - headSize;
    const headBuf = Buffer.alloc(headSize);
    const tailBuf = Buffer.alloc(tailSize);
    const hRead = fs.readSync(fd, headBuf, 0, headSize, 0);
    const tRead = fs.readSync(fd, tailBuf, 0, tailSize, Math.max(0, stat.size - tailSize));
    fs.closeSync(fd);
    return `${headBuf.subarray(0, hRead).toString('utf8')}\n${tailBuf.subarray(0, tRead).toString('utf8')}`;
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
      if (!line || line.startsWith('![') || line.startsWith('[![')) continue;
      if (!title && /^<h1[^>]*>([^<]+)<\/h1>/i.test(line)) {
        title = line.replace(/<[^>]+>/g, '').trim();
        continue;
      }
      if (line.startsWith('<')) continue;
      if (!title && /^#\s+/.test(line)) {
        const candidate = line.replace(/^#\s+/, '').replace(/[`*_]/g, '').trim();
        if (candidate && !/^(?:\d+\.|📑|快速导航|目录|table of contents)/i.test(candidate)) {
          title = candidate;
        }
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
    /--port['"][^)\r\n]{0,80}default\s*=\s*(\d{4,5})/i,
    /port\s*[:=]\s*(?:Number\()?(?:(?:process\.env\.[A-Z0-9_]+\s*(?:\|\||\?\?)\s*)+)?['"]?(\d{4,5})['"]?/i,
    /\.listen\(\s*(\d{4,5})/i,
    /localhost:(\d{4,5})/i,
    /127\.0\.0\.1:(\d{4,5})/i,
    /--port[=\s]+(\d{4,5})/i,
    /PORT=(\d{4,5})/i,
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

function detectPkgManager(dirPath, pkg) {
  if (fs.existsSync(path.join(dirPath, 'bun.lock')) || fs.existsSync(path.join(dirPath, 'bun.lockb')) || /^bun@/i.test(pkg?.packageManager || '')) {
    return 'bun';
  }
  if (fs.existsSync(path.join(dirPath, 'pnpm-lock.yaml')) || /^pnpm@/i.test(pkg?.packageManager || '')) {
    return 'pnpm';
  }
  if (fs.existsSync(path.join(dirPath, 'yarn.lock'))) {
    return 'yarn';
  }
  return 'npm';
}

function runScriptCmd(pm, scriptName) {
  if (pm === 'bun') return `bun run ${scriptName}`;
  if (pm === 'pnpm') return `pnpm run ${scriptName}`;
  if (pm === 'yarn') return `yarn ${scriptName}`;
  return scriptName === 'start' ? 'npm start' : `npm run ${scriptName}`;
}

function detectNodeStack(pkg, pm = 'npm') {
  const allDeps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };
  const stack = [];
  if (pm === 'bun') stack.push('Bun');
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
  const text = safeReadText(filePath, 32 * 1024);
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

/**
 * Inspect .bat / .cmd launcher scripts in a directory, strictly prioritizing real
 * start/run scripts and ignoring reload/restart/stop/build/setup utilities and `python -c`.
 */
function findBatHints(dirPath, files) {
  const EXCLUDE_RE = /(reload|restart|stop|status|setup|build|install|clean|test|check|login|重启|停止|检查|打开Blender|打开团结|打开动画|打开场景)/i;
  const INCLUDE_RE = /(start|run|launch|dev|http|hub|web|启动)/i;

  const candidates = files
    .filter((f) => /\.(?:bat|cmd)$/i.test(f) && INCLUDE_RE.test(f) && !EXCLUDE_RE.test(f))
    .sort((a, b) => {
      const score = (name) => {
        const l = name.toLowerCase();
        if (/^(start|run)\.(bat|cmd)$/.test(l)) return 0;
        if (/^(start|run|launch)[_-]/.test(l)) return 1;
        if (/web/.test(l)) return 2;
        return 3;
      };
      return score(a) - score(b);
    });

  for (const bat of candidates) {
    const content = safeReadText(path.join(dirPath, bat), 4096);
    const port = detectPortFromCode(content);

    // Parse lines ignoring `python -c ...` inline helper prints
    const lines = content.split(/\r?\n/).map((l) => l.trim());
    let pyCmd = '';
    let nodeCmd = '';
    let npmCmd = '';
    let delegatesToScript = false;

    for (const line of lines) {
      if (!line || /^(@?echo|rem|::|title|chcp|set|cd|if|goto|:|pause|exit|where)/i.test(line)) continue;
      if (/^python[3]?[ \t]+(-c|--version|-V)\b/i.test(line)) continue;

      if (!pyCmd) {
        const pyMatch = line.match(/^(?:py[ \t]+-3|python[3]?)[ \t]+((?:-u[ \t]+|-X[ \t]+utf8[ \t]+)?(?:-m[ \t]+)?[\w./-]+\.py(?:[ \t]+[^&|>]+)?|(?:-u[ \t]+|-X[ \t]+utf8[ \t]+)?-m[ \t]+[\w.]+(?:[ \t]+[^&|>]+)?)/i);
        if (pyMatch) {
          pyCmd = `python ${pyMatch[1].trim()}`;
          continue;
        }
        const uvMatch = line.match(/^uv[ \t]+run[ \t]+([^&|>]+)/i);
        if (uvMatch) {
          pyCmd = `uv run ${uvMatch[1].trim()}`;
          continue;
        }
      }
      if (!nodeCmd) {
        const nodeMatch = line.match(/^node[ \t]+([\w./-]+\.(?:js|mjs|cjs))/i);
        if (nodeMatch) {
          nodeCmd = `node ${nodeMatch[1].trim()}`;
          continue;
        }
      }
      if (!npmCmd) {
        const npmMatch = line.match(/^(npm|pnpm|bun)[ \t]+run[ \t]+([\w:-]+)/i);
        if (npmMatch) {
          npmCmd = `${npmMatch[1]} run ${npmMatch[2]}`;
          continue;
        }
      }
      if (/(powershell|call[ \t]+|%\w+%.*web|\.ps1|\.cmd|\.bat)/i.test(line)) {
        delegatesToScript = true;
      }
    }

    const isDesktopGui = /(?:^|[_-])gui\.py\b/i.test(pyCmd) || /tkinter|pyqt|pyside|桌面图形界面|图形界面启动器/i.test(content);
    const hasWebIndicator =
      !isDesktopGui &&
      Boolean(
        port ||
          /(?:localhost|127\.0\.0\.1|http\.server|uvicorn|fastapi|flask|gradio|streamlit|canvas|workbench|工作台|\bhub\b|studio|\bweb\b)/i.test(
            `${bat} ${content}`
          )
      );

    return {
      batFile: bat,
      port,
      pyCmd,
      nodeCmd,
      npmCmd,
      fallbackCmd: delegatesToScript ? `cmd /c "${bat}"` : '',
      isWebLauncher: hasWebIndicator,
    };
  }
  return null;
}

function isPureNodeServerFile(filePath) {
  const code = safeReadText(filePath, 64 * 1024);
  if (!code) return { isServer: false, port: null };
  const isBrowserScript =
    /document\.(getElementById|querySelector|createElement)|window\.addEventListener/.test(code) &&
    !/require\(|createServer|express\(|from\s+['"]node:/.test(code);
  const isServer =
    !isBrowserScript &&
    /(createServer|express\(|fastify\(|require\(['"](?:node:)?http['"]|from\s+['"]node:(?:http|https)['"]|\.(?:listen)\(\s*(?:\d|port|PORT))/.test(
      code
    );
  return { isServer, port: isServer ? detectPortFromCode(code) : null };
}

/**
 * Pattern 0A: Split-folder Fullstack project (e.g. `frontend/` + `backend/`, or `client/` + `server/`)
 * Merged into ONE unified `fullstack` project instead of creating duplicate FE/BE cards.
 */
function detectSplitFolderFullstack(resolved, dirs, files, relativeLabel, readme, git, batHint, mtime) {
  const feDirName = ['frontend', 'client', 'web', 'ui'].find((d) => dirs.includes(d));
  const beDirName = ['backend', 'server', 'api'].find((d) => dirs.includes(d));
  if (!feDirName || !beDirName) return null;

  const feAbs = path.join(resolved, feDirName);
  const beAbs = path.join(resolved, beDirName);

  const feInfo = inspectProjectDirectory(feAbs, `${relativeLabel}/${feDirName}`, true);
  const beInfo = inspectProjectDirectory(beAbs, `${relativeLabel}/${beDirName}`, true);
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

/**
 * Pattern 0B: Python Package Web App (e.g. `project 31`: `montage/__init__.py` + `montage/web.py` + `web/index.html`)
 * Must be launched from root via `python -m montage.web`, NOT `python web.py` inside `montage/`.
 */
function detectPythonPackageWebApp(resolved, dirs, files, relativeLabel, readme, git, batHint, mtime) {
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
        const htmlRel = webHtmlRel;
        const htmlTitle = htmlRel ? extractHtmlTitle(path.join(resolved, htmlRel)) : '';
        const folderName = path.basename(resolved);
        const hasFrontendUi = Boolean(htmlRel || dirs.includes('studio'));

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
            entryFile: htmlRel,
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

export function inspectProjectDirectory(dirPath, relativeLabel = '', isInternalSubcheck = false) {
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
  const mtime = stat.mtime.toISOString();
  const readme = extractReadmeInfo(resolved);
  const git = detectGitInfo(resolved);
  const batHint = findBatHints(resolved, files);

  const htmlFiles = files.filter((f) => /\.html?$/i.test(f));
  const hasIndexHtml = files.includes('index.html');
  const publicIndexHtml = fs.existsSync(path.join(resolved, 'public', 'index.html'))
    ? 'public/index.html'
    : fs.existsSync(path.join(resolved, 'web', 'index.html'))
    ? 'web/index.html'
    : fs.existsSync(path.join(resolved, 'static', 'index.html'))
    ? 'static/index.html'
    : '';
  const staticEntryHtml = hasIndexHtml
    ? 'index.html'
    : htmlFiles.find((f) => /(dashboard|app|main|viewer|preview)/i.test(f)) || htmlFiles[0] || '';

  // 1. Check package.json (Node / Bun / Vite / React / Next / Express / Monorepo Full-Stack / Pure Node Server)
  if (files.includes('package.json')) {
    const pkg = safeReadJson(path.join(resolved, 'package.json'));
    if (pkg) {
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
      const rootNodeServerInfo = rootNodeServer ? isPureNodeServerFile(path.join(resolved, rootNodeServer)) : { isServer: false, port: null };
      const hasWebSignal =
        hasFrontendDep ||
        hasBackendDep ||
        hasViteConfig ||
        hasNextConfig ||
        hasIndexHtml ||
        hasWorkspacesWeb ||
        rootNodeServerInfo.isServer ||
        (Boolean(publicIndexHtml) && Boolean(scripts.start || scripts.dev));

      if (hasWebSignal && (scripts.dev || scripts.start || scripts.preview || hasIndexHtml || hasBackendDep || rootNodeServerInfo.isServer)) {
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
          (typeof scripts.dev === 'string' && /concurrently|--filter.*--filter/i.test(scripts.dev)) ||
          hasWorkspacesWeb;

        let category = 'frontend';
        let combinedCommand = '';
        let frontend = {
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
        let backend = {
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
            // Single-port Node HTTP server serving static/public/index.html (e.g. webtor-lite, project 52, blender2)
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
    }
  }

  // 2. Check Split-Folder Fullstack & Python Package Web App at parent root (avoids creating duplicate FE + BE cards!)
  if (!isInternalSubcheck) {
    const splitFullstack = detectSplitFolderFullstack(resolved, dirs, files, relativeLabel, readme, git, batHint, mtime);
    if (splitFullstack) return splitFullstack;

    const pyPkgWeb = detectPythonPackageWebApp(resolved, dirs, files, relativeLabel, readme, git, batHint, mtime);
    if (pyPkgWeb) return pyPkgWeb;
  }

  // 3. Check standalone Node HTTP server without package.json (e.g., server.js + public/)
  const nodeServerFile = ['server.js', 'server.mjs', 'app.js'].find((f) => files.includes(f));
  if (nodeServerFile) {
    const { isServer, port: codePort } = isPureNodeServerFile(path.join(resolved, nodeServerFile));
    if (isServer) {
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
  }

  // 4. Check Python Web Server / Dashboard (prioritize launch_studio.py / start.py / hub.py / server.py)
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

  // Skip standalone `web.py` inside a Python package folder (handled by parent `python -m <pkg>.web`)
  const isInsidePyPackage = files.includes('__init__.py') && !files.includes('requirements.txt') && !batHint;

  if (!isInsidePyPackage) {
    for (const pyFile of pyCandidates) {
      const info = looksLikePythonWebFile(path.join(resolved, pyFile));
      const hasWebSubdir = Boolean(publicIndexHtml || hasIndexHtml || fs.existsSync(path.join(resolved, 'templates', 'index.html')));
      const launchedByBat = Boolean(batHint?.pyCmd && batHint.pyCmd.includes(pyFile));
      if (info.isWeb || (hasWebSubdir && launchedByBat)) {
        // Prefer port from bat launcher (e.g. run.bat 8501) over fallback server.py port
        const port = batHint?.port || info.port || null;
        const staticHtml =
          staticEntryHtml ||
          publicIndexHtml ||
          (fs.existsSync(path.join(resolved, 'templates', 'index.html')) ? 'templates/index.html' : '');
        const htmlTitle = staticHtml ? extractHtmlTitle(path.join(resolved, staticHtml)) : '';
        const versionFile = files.includes('version') ? safeReadText(path.join(resolved, 'version'), 64).trim() : '';

        // Check if studio/dist/index.html exists (aggregated studio like project 58)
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
  }

  // 5. Check Non-Python Web Services: Go, Docker Compose Web, or Dedicated .cmd/.bat Web Launchers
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

  // Dedicated .cmd / .bat web launcher (e.g. project 51 start.cmd, project 37 Start-InfiniteCanvas.cmd, claude/project 11 dsh-web.cmd)
  if (!isInternalSubcheck && batHint && batHint.isWebLauncher && (batHint.fallbackCmd || batHint.pyCmd || batHint.nodeCmd || batHint.npmCmd)) {
    const cmd = batHint.pyCmd || batHint.nodeCmd || batHint.npmCmd || batHint.fallbackCmd;
    const port = batHint.port || null;
    const hasFeSubdir = dirs.includes('frontend') || dirs.includes('web');
    const feTitle = hasFeSubdir && fs.existsSync(path.join(resolved, 'frontend', 'index.html'))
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
        entryFile: hasFeSubdir && fs.existsSync(path.join(resolved, 'frontend', 'index.html')) ? 'frontend/index.html' : staticEntryHtml || publicIndexHtml,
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

  // 6. Check Standalone HTML Web Page / Interactive Report / Dashboard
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
      mtime,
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
        // Do NOT descend into sub-folders of an already matched fullstack/app project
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
