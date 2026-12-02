import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

export function safeReadText(filePath, maxBytes = 64 * 1024) {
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

export function safeReadJson(filePath) {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return null;
  }
}

export function extractHtmlTitle(htmlPath) {
  const text = safeReadText(htmlPath, 16 * 1024);
  const match = text.match(/<title[^>]*>([^<]+)<\/title>/i);
  return match ? match[1].replace(/\s+/g, ' ').trim() : '';
}

export function extractReadmeInfo(dirPath) {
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

export function detectGitInfo(dirPath) {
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

export function detectPkgManager(dirPath, pkg) {
  if (
    fs.existsSync(path.join(dirPath, 'bun.lock')) ||
    fs.existsSync(path.join(dirPath, 'bun.lockb')) ||
    /^bun@/i.test(pkg?.packageManager || '')
  ) {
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

export function runScriptCmd(pm, scriptName) {
  if (pm === 'bun') return `bun run ${scriptName}`;
  if (pm === 'pnpm') return `pnpm run ${scriptName}`;
  if (pm === 'yarn') return `yarn ${scriptName}`;
  return scriptName === 'start' ? 'npm start' : `npm run ${scriptName}`;
}
