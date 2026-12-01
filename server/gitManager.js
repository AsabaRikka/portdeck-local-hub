import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const DEFAULT_GITIGNORE = `# Dependencies
node_modules/
.venv/
venv/
__pycache__/
*.pyc

# Build & Cache
dist/
build/
.next/
.vite/
.cache/

# Env & Secrets
.env
.env.local
.env.*.local

# OS & Logs
.DS_Store
Thumbs.db
*.log

# Browser & Temp Artifacts
playwright-profile/
.browser_profile/
temp_frames/
`;

function runGit(cwd, args, timeout = 15000) {
  return new Promise((resolve, reject) => {
    execFile(
      'git',
      ['-c', 'core.quotepath=false', ...args],
      {
        cwd,
        windowsHide: true,
        timeout,
        maxBuffer: 10 * 1024 * 1024,
        env: {
          ...process.env,
          GIT_TERMINAL_PROMPT: '0',
        },
      },
      (err, stdout, stderr) => {
        if (err) {
          const msg = (stderr || stdout || err.message || 'Git 命令执行失败').trim();
          return reject(new Error(msg));
        }
        resolve({ stdout: stdout.toString(), stderr: stderr.toString() });
      }
    );
  });
}

export function hasLocalGitRepo(projectPath) {
  if (!projectPath || !fs.existsSync(projectPath)) return false;
  return fs.existsSync(path.join(projectPath, '.git'));
}

function parsePorcelainStatus(stdout) {
  const lines = stdout.split(/\r?\n/).filter((l) => l.length >= 3);
  const files = [];

  for (const line of lines) {
    const x = line[0];
    const y = line[1];
    let filePath = line.slice(3).trim();
    if (filePath.includes(' -> ')) {
      filePath = filePath.split(' -> ').pop().trim();
    }
    // Strip surrounding quotes if git quoted a path
    if (filePath.startsWith('"') && filePath.endsWith('"')) {
      filePath = filePath.slice(1, -1);
    }

    const isUntracked = x === '?' && y === '?';
    const staged = !isUntracked && x !== ' ';
    const unstaged = isUntracked || y !== ' ';

    let statusCode = 'M';
    let statusLabel = '已修改';
    if (isUntracked) {
      statusCode = '??';
      statusLabel = '未跟踪';
    } else if (x === 'A' || y === 'A') {
      statusCode = 'A';
      statusLabel = '新增';
    } else if (x === 'D' || y === 'D') {
      statusCode = 'D';
      statusLabel = '已删除';
    } else if (x === 'R' || y === 'R') {
      statusCode = 'R';
      statusLabel = '重命名';
    }

    files.push({
      path: filePath,
      indexStatus: x,
      workTreeStatus: y,
      staged,
      unstaged,
      untracked: isUntracked,
      statusCode,
      statusLabel,
    });
  }

  return files;
}

export async function getGitSummary(projectPath) {
  if (!hasLocalGitRepo(projectPath)) {
    return {
      isRepo: false,
      branch: null,
      dirtyCount: 0,
      stagedCount: 0,
      unstagedCount: 0,
      untrackedCount: 0,
      ahead: 0,
      behind: 0,
      hasRemote: false,
      remoteUrl: '',
      lastCommit: null,
    };
  }

  try {
    const [branchRes, statusRes, remoteRes, logRes, aheadRes] = await Promise.allSettled([
      runGit(projectPath, ['symbolic-ref', '--short', 'HEAD']),
      runGit(projectPath, ['status', '--porcelain']),
      runGit(projectPath, ['remote', 'get-url', 'origin']),
      runGit(projectPath, ['log', '-1', '--format=%H%x1f%h%x1f%s%x1f%an%x1f%cr%x1f%cI']),
      runGit(projectPath, ['rev-list', '--left-right', '--count', 'HEAD...@{upstream}']),
    ]);

    let branch = branchRes.status === 'fulfilled' ? branchRes.value.stdout.trim() : '';
    if (!branch) {
      try {
        const detached = await runGit(projectPath, ['rev-parse', '--short', 'HEAD']);
        branch = `detached@${detached.stdout.trim()}`;
      } catch {
        branch = 'main';
      }
    }

    const files =
      statusRes.status === 'fulfilled' ? parsePorcelainStatus(statusRes.value.stdout) : [];
    const stagedCount = files.filter((f) => f.staged).length;
    const untrackedCount = files.filter((f) => f.untracked).length;
    const unstagedCount = files.filter((f) => f.unstaged && !f.untracked).length;

    const remoteUrl = remoteRes.status === 'fulfilled' ? remoteRes.value.stdout.trim() : '';

    let lastCommit = null;
    if (logRes.status === 'fulfilled' && logRes.value.stdout.trim()) {
      const [hash, shortHash, subject, author, relativeDate, isoDate] =
        logRes.value.stdout.trim().split('\x1f');
      lastCommit = { hash, shortHash, subject, author, relativeDate, isoDate };
    }

    let ahead = 0;
    let behind = 0;
    if (aheadRes.status === 'fulfilled' && aheadRes.value.stdout.trim()) {
      const [a, b] = aheadRes.value.stdout.trim().split(/\s+/).map(Number);
      ahead = Number.isNaN(a) ? 0 : a;
      behind = Number.isNaN(b) ? 0 : b;
    }

    return {
      isRepo: true,
      branch,
      dirtyCount: files.length,
      stagedCount,
      unstagedCount,
      untrackedCount,
      ahead,
      behind,
      hasRemote: Boolean(remoteUrl),
      remoteUrl,
      lastCommit,
    };
  } catch (err) {
    return {
      isRepo: true,
      error: err.message,
      branch: 'unknown',
      dirtyCount: 0,
      stagedCount: 0,
      unstagedCount: 0,
      untrackedCount: 0,
      ahead: 0,
      behind: 0,
      hasRemote: false,
      remoteUrl: '',
      lastCommit: null,
    };
  }
}

export async function getGitDetail(projectPath) {
  const summary = await getGitSummary(projectPath);
  if (!summary.isRepo) {
    return {
      ...summary,
      files: [],
      branches: [],
      commits: [],
    };
  }

  const [statusRes, branchListRes, commitsRes] = await Promise.allSettled([
    runGit(projectPath, ['status', '--porcelain']),
    runGit(projectPath, ['branch', '--format=%(HEAD)%x1f%(refname:short)']),
    runGit(projectPath, ['log', '-25', '--format=%H%x1f%h%x1f%s%x1f%an%x1f%cr%x1f%D']),
  ]);

  const files =
    statusRes.status === 'fulfilled' ? parsePorcelainStatus(statusRes.value.stdout) : [];

  const branches =
    branchListRes.status === 'fulfilled'
      ? branchListRes.value.stdout
          .split(/\r?\n/)
          .filter(Boolean)
          .map((line) => {
            const [head, name] = line.split('\x1f');
            return { name: name?.trim() || '', current: head === '*' };
          })
          .filter((b) => b.name)
      : [];

  const commits =
    commitsRes.status === 'fulfilled'
      ? commitsRes.value.stdout
          .split(/\r?\n/)
          .filter(Boolean)
          .map((line) => {
            const [hash, shortHash, subject, author, relativeDate, refs] = line.split('\x1f');
            return {
              hash,
              shortHash,
              subject,
              author,
              relativeDate,
              refs: refs ? refs.split(',').map((r) => r.trim()).filter(Boolean) : [],
            };
          })
      : [];

  return {
    ...summary,
    files,
    branches,
    commits,
  };
}

export async function initGitRepo(projectPath, { createGitignore = true, initialCommit = false } = {}) {
  if (!projectPath || !fs.existsSync(projectPath)) {
    throw new Error('项目目录不存在');
  }
  if (!hasLocalGitRepo(projectPath)) {
    try {
      await runGit(projectPath, ['init', '-b', 'main']);
    } catch {
      await runGit(projectPath, ['init']);
    }
  }

  const giPath = path.join(projectPath, '.gitignore');
  if (createGitignore && !fs.existsSync(giPath)) {
    fs.writeFileSync(giPath, DEFAULT_GITIGNORE, 'utf8');
  }

  if (initialCommit) {
    await runGit(projectPath, ['add', '-A']);
    const status = await runGit(projectPath, ['status', '--porcelain']);
    if (status.stdout.trim()) {
      await runGit(projectPath, ['commit', '-m', 'chore: initial commit']);
    }
  }

  return getGitDetail(projectPath);
}

export async function stageGitFiles(projectPath, files) {
  if (!files || files.length === 0) {
    await runGit(projectPath, ['add', '-A']);
  } else {
    await runGit(projectPath, ['add', '--', ...files]);
  }
  return getGitDetail(projectPath);
}

export async function unstageGitFiles(projectPath, files) {
  const hasHead = await runGit(projectPath, ['rev-parse', '--verify', 'HEAD'])
    .then(() => true)
    .catch(() => false);

  if (!hasHead) {
    if (!files || files.length === 0) {
      await runGit(projectPath, ['rm', '--cached', '-r', '.']);
    } else {
      await runGit(projectPath, ['rm', '--cached', '--', ...files]);
    }
  } else if (!files || files.length === 0) {
    await runGit(projectPath, ['reset', 'HEAD']);
  } else {
    await runGit(projectPath, ['reset', 'HEAD', '--', ...files]);
  }
  return getGitDetail(projectPath);
}

export async function discardGitFile(projectPath, filePath, isUntracked) {
  if (!filePath) throw new Error('请指定文件路径');
  const resolvedRoot = path.resolve(projectPath);
  const resolvedTarget = path.resolve(projectPath, filePath);
  if (!resolvedTarget.startsWith(resolvedRoot)) {
    throw new Error('非法文件路径');
  }

  if (isUntracked) {
    fs.rmSync(resolvedTarget, { recursive: true, force: true });
  } else {
    await runGit(projectPath, ['checkout', '--', filePath]);
  }
  return getGitDetail(projectPath);
}

export async function getGitDiff(projectPath, filePath, staged = false, untracked = false) {
  if (untracked) {
    const target = path.resolve(projectPath, filePath);
    if (!target.startsWith(path.resolve(projectPath)) || !fs.existsSync(target)) {
      return { diff: '(文件不存在)' };
    }
    const stat = fs.statSync(target);
    if (stat.isDirectory()) return { diff: '(未跟踪目录)' };
    if (stat.size > 256 * 1024) return { diff: `(文件较大: ${(stat.size / 1024).toFixed(1)} KB，已跳过预览)` };
    const text = fs.readFileSync(target, 'utf8');
    const lines = text.split(/\r?\n/).slice(0, 200);
    return {
      diff: lines.map((l) => `+ ${l}`).join('\n') + (lines.length >= 200 ? '\n... (已截断)' : ''),
    };
  }

  const args = staged ? ['diff', '--cached', '--', filePath] : ['diff', '--', filePath];
  const res = await runGit(projectPath, args);
  const diff = res.stdout.length > 40000 ? `${res.stdout.slice(0, 40000)}\n... (Diff 过长已截断)` : res.stdout;
  return { diff: diff || '(无文本差异或为二进制文件)' };
}

export async function getCommitDiff(projectPath, hash) {
  if (!hash || !/^[a-f0-9]{4,40}$/i.test(hash)) {
    throw new Error('无效的 Commit Hash');
  }
  const res = await runGit(projectPath, ['show', '--stat', '--patch', hash]);
  const diff = res.stdout.length > 45000 ? `${res.stdout.slice(0, 45000)}\n... (输出已截断)` : res.stdout;
  return { diff };
}

export async function commitGitChanges(projectPath, { message, stageAll = true }) {
  const msg = (message || '').trim();
  if (!msg) throw new Error('请输入提交说明 (Commit Message)');

  if (stageAll) {
    await runGit(projectPath, ['add', '-A']);
  }

  const status = await runGit(projectPath, ['status', '--porcelain']);
  if (!status.stdout.trim()) {
    throw new Error('当前工作区没有需要提交的改动');
  }

  // If user didn't stageAll and nothing is staged, give a clear error
  if (!stageAll) {
    const stagedCheck = await runGit(projectPath, ['diff', '--cached', '--name-only']);
    if (!stagedCheck.stdout.trim()) {
      throw new Error('暂存区为空，请先暂存文件或勾选「自动暂存全部改动」');
    }
  }

  await runGit(projectPath, ['commit', '-m', msg]);
  const detail = await getGitDetail(projectPath);
  return {
    commitHash: detail.lastCommit?.shortHash || '',
    detail,
  };
}

export async function checkoutGitBranch(projectPath, { branch, create = false }) {
  const clean = (branch || '').trim();
  if (!clean) throw new Error('请输入分支名称');
  if (create) {
    await runGit(projectPath, ['checkout', '-b', clean]);
  } else {
    await runGit(projectPath, ['checkout', clean]);
  }
  return getGitDetail(projectPath);
}

export async function setGitRemote(projectPath, url) {
  const cleanUrl = (url || '').trim();
  if (!cleanUrl) {
    try {
      await runGit(projectPath, ['remote', 'remove', 'origin']);
    } catch {}
    return getGitDetail(projectPath);
  }
  try {
    await runGit(projectPath, ['remote', 'get-url', 'origin']);
    await runGit(projectPath, ['remote', 'set-url', 'origin', cleanUrl]);
  } catch {
    await runGit(projectPath, ['remote', 'add', 'origin', cleanUrl]);
  }
  return getGitDetail(projectPath);
}

export async function pushGitRepo(projectPath) {
  const summary = await getGitSummary(projectPath);
  if (!summary.hasRemote) throw new Error('尚未配置远程仓库 (origin)，请先添加 Remote URL');
  try {
    await runGit(projectPath, ['push'], 45000);
  } catch (err) {
    if (/has no upstream branch|set-upstream/i.test(err.message)) {
      await runGit(projectPath, ['push', '-u', 'origin', summary.branch || 'main'], 45000);
    } else {
      throw err;
    }
  }
  return getGitDetail(projectPath);
}

export async function pullGitRepo(projectPath) {
  const summary = await getGitSummary(projectPath);
  if (!summary.hasRemote) throw new Error('尚未配置远程仓库 (origin)');
  await runGit(projectPath, ['pull', '--rebase'], 45000).catch(async () => {
    await runGit(projectPath, ['pull'], 45000);
  });
  return getGitDetail(projectPath);
}

export async function fetchGitRepo(projectPath) {
  const summary = await getGitSummary(projectPath);
  if (!summary.hasRemote) throw new Error('尚未配置远程仓库 (origin)');
  await runGit(projectPath, ['fetch', '--all', '--prune'], 30000);
  return getGitDetail(projectPath);
}

export async function buildGitOverview(projects) {
  const items = await Promise.all(
    projects.map(async (p) => {
      const summary = await getGitSummary(p.path);
      return {
        projectId: p.id,
        name: p.name,
        folderName: p.folderName,
        path: p.path,
        category: p.category,
        version: p.version,
        ...summary,
      };
    })
  );

  return {
    checkedAt: new Date().toISOString(),
    summary: {
      totalProjects: items.length,
      repoCount: items.filter((i) => i.isRepo).length,
      uninitializedCount: items.filter((i) => !i.isRepo).length,
      dirtyRepos: items.filter((i) => i.isRepo && i.dirtyCount > 0).length,
      aheadRepos: items.filter((i) => i.isRepo && i.ahead > 0).length,
    },
    items,
  };
}
