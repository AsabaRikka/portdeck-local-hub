import fs from 'node:fs';
import path from 'node:path';
import { normalizePath, getProjects } from '../../core/store.js';
import { IGNORE_DIRS } from './constants.js';
import { extractReadmeInfo, detectGitInfo } from './metadata.js';
import { findBatHints } from './detectors.js';
import {
  detectNodePackageProject,
  detectSplitFolderFullstack,
  detectPythonPackageWebApp,
  detectStandaloneNodeServer,
  detectPythonWebProject,
  detectNonPythonOrBatProject,
  detectStaticHtmlProject,
} from './strategies.js';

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

  const ctx = {
    resolved,
    dirs,
    files,
    folderName,
    relativeLabel,
    readme,
    git,
    batHint,
    mtime,
    hasIndexHtml,
    publicIndexHtml,
    staticEntryHtml,
    isInternalSubcheck,
  };

  return (
    detectNodePackageProject(ctx) ||
    (!isInternalSubcheck && detectSplitFolderFullstack(ctx, inspectProjectDirectory)) ||
    (!isInternalSubcheck && detectPythonPackageWebApp(ctx)) ||
    detectStandaloneNodeServer(ctx) ||
    detectPythonWebProject(ctx) ||
    detectNonPythonOrBatProject(ctx) ||
    detectStaticHtmlProject(ctx) ||
    null
  );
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
