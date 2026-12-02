import fs from 'node:fs';
import path from 'node:path';
import { safeReadText } from './metadata.js';

export function detectPortFromCode(text) {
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

export function detectViteConfigPort(dirPath) {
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

export function detectNodeStack(pkg, pm = 'npm') {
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

export function looksLikePythonWebFile(filePath) {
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
export function findBatHints(dirPath, files) {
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

    const lines = content.split(/\r?\n/).map((l) => l.trim());
    let pyCmd = '';
    let nodeCmd = '';
    let npmCmd = '';
    let delegatesToScript = false;

    for (const line of lines) {
      if (!line || /^(@?echo|rem|::|title|chcp|set|cd|if|goto|:|pause|exit|where)/i.test(line)) continue;
      if (/^python[3]?[ \t]+(-c|--version|-V)\b/i.test(line)) continue;

      if (!pyCmd) {
        const pyMatch = line.match(
          /^(?:py[ \t]+-3|python[3]?)[ \t]+((?:-u[ \t]+|-X[ \t]+utf8[ \t]+)?(?:-m[ \t]+)?[\w./-]+\.py(?:[ \t]+[^&|>]+)?|(?:-u[ \t]+|-X[ \t]+utf8[ \t]+)?-m[ \t]+[\w.]+(?:[ \t]+[^&|>]+)?)/i
        );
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

    const isDesktopGui =
      /(?:^|[_-])gui\.py\b/i.test(pyCmd) || /tkinter|pyqt|pyside|桌面图形界面|图形界面启动器/i.test(content);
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

export function isPureNodeServerFile(filePath) {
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
