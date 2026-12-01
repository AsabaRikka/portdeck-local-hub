import fs from 'node:fs';
import path from 'node:path';

export const ICON_SYMBOLS = {
  terminal: '<path d="M18 22l10 10-10 10M32 42h14" fill="none" stroke="currentColor" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>',
  code: '<path d="M24 22l-10 10 10 10M40 22l10 10-10 10M35 18l-6 28" fill="none" stroke="currentColor" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round"/>',
  layers: '<path d="M32 16l18 9-18 9-18-9 18-9zm-18 17l18 9 18-9m-36 8l18 9 18-9" fill="none" stroke="currentColor" stroke-width="3.8" stroke-linecap="round" stroke-linejoin="round"/>',
  spark: '<path d="M32 13l4.6 13.4L50 31l-13.4 4.6L32 49l-4.6-13.4L14 31l13.4-4.6L32 13z" fill="currentColor"/>',
  globe: '<circle cx="32" cy="32" r="17" fill="none" stroke="currentColor" stroke-width="3.8"/><ellipse cx="32" cy="32" rx="8" ry="17" fill="none" stroke="currentColor" stroke-width="3.5"/><path d="M15 32h34" stroke="currentColor" stroke-width="3.5"/>',
  bolt: '<path d="M35 13L18 35h13l-2 16 17-22H33l2-16z" fill="currentColor"/>',
  bookmark: '<path d="M21 16h22a2 2 0 0 1 2 2v30l-13-8-13 8V18a2 2 0 0 1 2-2z" fill="currentColor"/>',
  chart: '<path d="M18 46V32M28 46V22M38 46V28M48 46V18" stroke="currentColor" stroke-width="5" stroke-linecap="round"/>',
  play: '<path d="M24 18l24 14-24 14V18z" fill="currentColor"/>',
  cube: '<path d="M32 14l16 9v18l-16 9-16-9V23l16-9zm0 18l16-9M32 32v18M32 32L16 23" fill="none" stroke="currentColor" stroke-width="3.8" stroke-linecap="round" stroke-linejoin="round"/>',
  compass: '<circle cx="32" cy="32" r="17" fill="none" stroke="currentColor" stroke-width="3.8"/><polygon points="27,27 42,22 37,37 22,42" fill="currentColor"/>',
  grid: '<rect x="16" y="16" width="13" height="13" rx="3" fill="currentColor"/><rect x="35" y="16" width="13" height="13" rx="3" fill="currentColor"/><rect x="16" y="35" width="13" height="13" rx="3" fill="currentColor"/><rect x="35" y="35" width="13" height="13" rx="3" fill="currentColor"/>',
  shield: '<path d="M32 14l15 6v12c0 9.5-6.4 16.2-15 19-8.6-2.8-15-9.5-15-19V20l15-6z" fill="none" stroke="currentColor" stroke-width="4" stroke-linejoin="round"/>',
  flame: '<path d="M34 14c2 7-4 10-4 15 0 3 2 5 4.5 5 3 0 5.5-2.6 5.5-6.5 4 3.5 6 8 6 12.5 0 7.5-6 13-14 13s-14-5.5-14-13c0-8 5.5-15.5 16-26z" fill="currentColor"/>',
  doc: '<path d="M21 15h15l9 9v25a2 2 0 0 1-2 2H21a2 2 0 0 1-2-2V17a2 2 0 0 1 2-2z" fill="none" stroke="currentColor" stroke-width="3.8" stroke-linejoin="round"/><path d="M25 32h14M25 40h10" stroke="currentColor" stroke-width="3.8" stroke-linecap="round"/>',
  signal: '<circle cx="32" cy="36" r="4" fill="currentColor"/><path d="M23 28a13 13 0 0 1 18 0M17 22a21 21 0 0 1 30 0" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>',
};

const HTML_SEARCH_DIRS = [
  'studio/dist',
  'studio',
  '',
  'dist',
  'build',
  'web',
  'web/dist',
  'static',
  'public',
  'client',
  'client/dist',
  'frontend',
  'frontend/dist',
  'templates',
];

function escapeXml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function generateBadgeSvg({
  mode = 'letter',
  text = 'P',
  symbol = 'spark',
  bg = '#1D4ED8',
  bg2 = '',
  fg = '#FFFFFF',
  shape = 'squircle',
}) {
  const rx = shape === 'circle' ? 32 : shape === 'sharp' ? 6 : 16;
  const cleanBg = /^#[0-9a-fA-F]{3,8}$/.test(bg) ? bg : '#1D4ED8';
  const cleanBg2 = bg2 && /^#[0-9a-fA-F]{3,8}$/.test(bg2) ? bg2 : '';
  const cleanFg = /^#[0-9a-fA-F]{3,8}$/.test(fg) ? fg : '#FFFFFF';

  const defs = cleanBg2
    ? `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${cleanBg}"/><stop offset="100%" stop-color="${cleanBg2}"/></linearGradient></defs>`
    : '';
  const fill = cleanBg2 ? 'url(#g)' : cleanBg;

  let inner = '';
  if (mode === 'symbol' && ICON_SYMBOLS[symbol]) {
    inner = `<g color="${cleanFg}">${ICON_SYMBOLS[symbol]}</g>`;
  } else {
    const label = Array.from((text || 'W').trim()).slice(0, 2).join('') || 'W';
    const fontSize = label.length > 1 ? 26 : 34;
    inner = `<text x="32" y="33" text-anchor="middle" dominant-baseline="central" fill="${cleanFg}" font-family="Plus Jakarta Sans, PingFang SC, Microsoft YaHei, system-ui, sans-serif" font-weight="700" font-size="${fontSize}">${escapeXml(label)}</text>`;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${defs}<rect width="64" height="64" rx="${rx}" fill="${fill}"/>${inner}</svg>`;
}

/**
 * Discover ALL HTML entry files inside a project — including source HTMLs,
 * multi-page HTMLs (e.g. index.html / deskcraft.html / curio.html),
 * pre-built dist/ HTMLs, and aggregated sub-frontends (e.g. studio/dist/index.html).
 */
export function findAllHtmlEntries(project) {
  if (!project?.path || !fs.existsSync(project.path)) return [];
  const rootAbs = path.resolve(project.path);
  const found = [];
  const seen = new Set();

  const addEntry = (absPath, isDist = false) => {
    const norm = absPath.replace(/\\/g, '/').toLowerCase();
    if (seen.has(norm)) return;
    if (!absPath.startsWith(rootAbs) || !fs.existsSync(absPath)) return;
    try {
      if (!fs.statSync(absPath).isFile()) return;
    } catch {
      return;
    }
    seen.add(norm);
    const relPath = path.relative(rootAbs, absPath).replace(/\\/g, '/');
    found.push({
      relPath,
      absPath,
      isDist: isDist || /(^|\/)(dist|build)\//i.test(relPath),
    });
  };

  // 1. Scan aggregated studio/ frontends first if present, then explicit entryFile, then standard dirs
  for (const prioritySub of ['studio/dist', 'studio']) {
    const pIdx = path.join(rootAbs, prioritySub, 'index.html');
    if (fs.existsSync(pIdx)) addEntry(pIdx, prioritySub.endsWith('dist'));
  }

  if (project.frontend?.entryFile) {
    addEntry(path.resolve(rootAbs, project.frontend.entryFile));
  }

  // 2. Scan standard directories for .html files
  for (const sub of HTML_SEARCH_DIRS) {
    const dirAbs = sub ? path.join(rootAbs, sub) : rootAbs;
    if (!fs.existsSync(dirAbs)) continue;
    let items;
    try {
      items = fs.readdirSync(dirAbs, { withFileTypes: true });
    } catch {
      continue;
    }
    // Prioritize index.html first inside each dir
    const htmlNames = items
      .filter((it) => it.isFile() && /\.html?$/i.test(it.name))
      .map((it) => it.name)
      .sort((a, b) => {
        if (a.toLowerCase() === 'index.html') return -1;
        if (b.toLowerCase() === 'index.html') return 1;
        return a.localeCompare(b);
      });

    for (const name of htmlNames) {
      addEntry(path.join(dirAbs, name), /(^|\/)(dist|build)$/i.test(sub));
    }
  }

  return found;
}

export function findHtmlEntry(project) {
  const all = findAllHtmlEntries(project);
  return all[0] || null;
}

function fileToDataUrl(absPath) {
  try {
    if (!fs.existsSync(absPath)) return null;
    const ext = path.extname(absPath).toLowerCase();
    const mimeMap = {
      '.svg': 'image/svg+xml',
      '.png': 'image/png',
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.webp': 'image/webp',
      '.ico': 'image/x-icon',
    };
    const mime = mimeMap[ext] || 'image/png';
    const buf = fs.readFileSync(absPath);
    if (buf.length > 512 * 1024) return null;
    return `data:${mime};base64,${buf.toString('base64')}`;
  } catch {
    return null;
  }
}

export function inspectProjectBranding(project) {
  const entries = findAllHtmlEntries(project);
  const entry = entries[0] || null;
  if (!entry) {
    return {
      supported: false,
      reason: '未在项目目录中找到可编辑的 HTML 入口文件',
      htmlFile: '',
      htmlFiles: [],
      title: project.name,
      faviconHref: '',
      faviconDataUrl: project.branding?.iconDataUrl || null,
      isViteLike: false,
      hasDist: false,
      recommendedEmbed: 'inline',
    };
  }

  const html = fs.readFileSync(entry.absPath, 'utf8');
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? titleMatch[1].replace(/\s+/g, ' ').trim() : '';

  const iconMatch = html.match(/<link\b[^>]*rel=["'](?:shortcut\s+)?icon["'][^>]*>/i);
  let faviconHref = '';
  if (iconMatch) {
    const hrefMatch = iconMatch[0].match(/href=["']([^"']+)["']/i);
    faviconHref = hrefMatch ? hrefMatch[1].trim() : '';
  }

  let faviconDataUrl = project.branding?.iconDataUrl || null;
  if (faviconHref.startsWith('data:')) {
    faviconDataUrl = faviconHref;
  } else if (faviconHref && !/^https?:\/\//i.test(faviconHref)) {
    const cleanHref = faviconHref.replace(/^\.?\//, '').split('?')[0];
    const tryPaths = [
      path.resolve(path.dirname(entry.absPath), cleanHref),
      path.resolve(project.path, 'public', cleanHref),
      path.resolve(project.path, 'dist', cleanHref),
      path.resolve(project.path, cleanHref),
    ];
    for (const tp of tryPaths) {
      const dataUrl = fileToDataUrl(tp);
      if (dataUrl) {
        faviconDataUrl = dataUrl;
        break;
      }
    }
  }

  const isViteLike =
    fs.existsSync(path.join(project.path, 'package.json')) &&
    (fs.existsSync(path.join(project.path, 'public')) ||
      fs.existsSync(path.join(project.path, 'vite.config.ts')) ||
      fs.existsSync(path.join(project.path, 'vite.config.js')));

  const hasDist = entries.some((e) => e.isDist);

  return {
    supported: true,
    htmlFile: entry.relPath,
    htmlFiles: entries.map((e) => e.relPath),
    title,
    faviconHref,
    faviconDataUrl,
    isViteLike,
    hasDist,
    // Inline SVG data URI works across ALL dev, dist, aggregated, and reverse-proxy servers with zero cache/404 issues
    recommendedEmbed: 'inline',
  };
}

function patchSingleHtml(absPath, { title, newFaviconTag, updateTitle }) {
  let html = fs.readFileSync(absPath, 'utf8');

  if (updateTitle && typeof title === 'string' && title.trim()) {
    const safeTitle = escapeXml(title.trim());
    if (/<title[^>]*>[\s\S]*?<\/title>/i.test(html)) {
      html = html.replace(/<title[^>]*>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`);
    } else if (/<\/head>/i.test(html)) {
      html = html.replace(/<\/head>/i, `    <title>${safeTitle}</title>\n  </head>`);
    } else {
      html = `<title>${safeTitle}</title>\n${html}`;
    }
  }

  if (newFaviconTag) {
    const existingIconRegex = /<link\b[^>]*rel=["'](?:shortcut\s+)?icon["'][^>]*>/gi;
    if (existingIconRegex.test(html)) {
      let replaced = false;
      html = html.replace(existingIconRegex, () => {
        if (!replaced) {
          replaced = true;
          return newFaviconTag;
        }
        return '';
      });
    } else if (/<\/title>/i.test(html)) {
      html = html.replace(/<\/title>/i, `</title>\n    ${newFaviconTag}`);
    } else if (/<\/head>/i.test(html)) {
      html = html.replace(/<\/head>/i, `    ${newFaviconTag}\n  </head>`);
    } else {
      html = `${newFaviconTag}\n${html}`;
    }
  }

  fs.writeFileSync(absPath, html, 'utf8');
}

export function applyProjectBranding(project, payload) {
  const entries = findAllHtmlEntries(project);
  if (entries.length === 0) {
    throw new Error('未找到可编辑的 HTML 入口文件');
  }

  const {
    title,
    iconMode = 'keep', // 'svg-badge' | 'upload' | 'keep'
    badgeConfig,
    uploadedDataUrl,
    embedMode = 'inline', // 'inline' | 'file'
    patchAllEntries = true,
  } = payload || {};

  const targetEntries = patchAllEntries ? entries : [entries[0]];
  const cacheBust = Date.now().toString(36);

  let iconDataUrl = project.branding?.iconDataUrl || null;
  let iconBuffer = null;
  let iconFileName = 'favicon.svg';
  let iconMime = 'image/svg+xml';
  let inlineFaviconTag = '';

  if (iconMode === 'svg-badge') {
    const svg = generateBadgeSvg(badgeConfig || {});
    iconBuffer = Buffer.from(svg, 'utf8');
    iconFileName = 'favicon.svg';
    iconMime = 'image/svg+xml';
    iconDataUrl = `data:image/svg+xml;base64,${iconBuffer.toString('base64')}`;
    inlineFaviconTag = `<link rel="icon" type="image/svg+xml" href="${iconDataUrl}" />`;
  } else if (
    iconMode === 'upload' &&
    typeof uploadedDataUrl === 'string' &&
    uploadedDataUrl.startsWith('data:image/')
  ) {
    const m = uploadedDataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
    if (!m) throw new Error('上传的图片格式不受支持');
    iconMime = m[1];
    iconBuffer = Buffer.from(m[2], 'base64');
    if (iconBuffer.length > 1024 * 1024) {
      throw new Error('图标文件请控制在 1MB 以内');
    }
    const extMap = {
      'image/svg+xml': '.svg',
      'image/png': '.png',
      'image/jpeg': '.jpg',
      'image/webp': '.webp',
      'image/x-icon': '.ico',
      'image/vnd.microsoft.icon': '.ico',
    };
    iconFileName = `favicon${extMap[iconMime] || '.png'}`;
    iconDataUrl = uploadedDataUrl;
    inlineFaviconTag = `<link rel="icon" type="${iconMime}" href="${uploadedDataUrl}" />`;
  }

  // Write physical icon file to all relevant static roots (public/, dist/, studio/dist/, web/, etc.)
  const writtenIconFiles = [];
  if (iconBuffer) {
    const rootAbs = path.resolve(project.path);
    const iconDirs = new Set();

    const isViteRoot =
      fs.existsSync(path.join(rootAbs, 'package.json')) &&
      (fs.existsSync(path.join(rootAbs, 'public')) ||
        fs.existsSync(path.join(rootAbs, 'vite.config.ts')) ||
        fs.existsSync(path.join(rootAbs, 'vite.config.js')));
    if (isViteRoot) iconDirs.add(path.join(rootAbs, 'public'));

    for (const ent of targetEntries) {
      const entDir = path.dirname(ent.absPath);
      if (entDir === rootAbs && isViteRoot) {
        iconDirs.add(path.join(rootAbs, 'public'));
      } else {
        iconDirs.add(entDir);
        // If this is studio/index.html (Vite sub-project), also write studio/public/
        if (
          !ent.isDist &&
          (fs.existsSync(path.join(entDir, 'vite.config.ts')) ||
            fs.existsSync(path.join(entDir, 'vite.config.js')))
        ) {
          iconDirs.add(path.join(entDir, 'public'));
        }
      }
    }

    for (const dir of iconDirs) {
      try {
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
        const targetFile = path.join(dir, iconFileName);
        fs.writeFileSync(targetFile, iconBuffer);
        writtenIconFiles.push(path.relative(rootAbs, targetFile).replace(/\\/g, '/'));
      } catch {}
    }
  }

  // Patch each target HTML file
  const patchedHtmlFiles = [];
  for (const ent of targetEntries) {
    let tagForThisHtml = '';
    if (iconBuffer) {
      if (embedMode === 'inline') {
        tagForThisHtml = inlineFaviconTag;
      } else {
        const href = `./${iconFileName}?v=${cacheBust}`;
        tagForThisHtml = `<link rel="icon" type="${iconMime}" href="${href}" />`;
      }
    }

    patchSingleHtml(ent.absPath, {
      title,
      newFaviconTag: tagForThisHtml,
      updateTitle: true,
    });
    patchedHtmlFiles.push(ent.relPath);
  }

  return {
    htmlFile: entries[0].relPath,
    patchedHtmlFiles,
    writtenIconFile: writtenIconFiles[0] || '',
    writtenIconFiles,
    pageTitle: typeof title === 'string' && title.trim() ? title.trim() : project.name,
    iconDataUrl,
    updatedAt: new Date().toISOString(),
  };
}
