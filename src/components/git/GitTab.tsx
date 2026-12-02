import { useCallback, useEffect, useState } from 'react';
import {
  ArrowClockwise,
  ArrowCounterClockwise,
  ArrowDown,
  ArrowUp,
  Check,
  CheckCircle,
  CloudArrowDown,
  CloudArrowUp,
  Copy,
  GitBranch,
  GitCommit,
  GitDiff,
  LinkSimple,
  Minus,
  Plus,
  Sparkle,
  X,
} from '@phosphor-icons/react';
import { api } from '../../api';
import type { GitDetail, GitFileStatus, Project } from '../../types';

interface GitTabProps {
  project: Project;
  onProjectUpdated: (project: Project) => void;
  onGitChanged: () => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

const COMMIT_PREFIXES = ['feat:', 'fix:', 'ui:', 'refactor:', 'chore:'];

function suggestNextVersion(current: string): string {
  const parts = current.replace(/^v/i, '').split('.').map(Number);
  if (parts.length === 3 && parts.every((n) => !Number.isNaN(n))) {
    return `${parts[0]}.${parts[1]}.${parts[2] + 1}`;
  }
  return '1.0.1';
}

export function GitTab({ project, onProjectUpdated, onGitChanged, onNotify }: GitTabProps) {
  const [detail, setDetail] = useState<GitDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);

  // Init options
  const [createGitignore, setCreateGitignore] = useState(true);
  const [initialCommit, setInitialCommit] = useState(true);

  // Commit composer
  const [commitMsg, setCommitMsg] = useState('');
  const [stageAll, setStageAll] = useState(true);
  const [syncVersion, setSyncVersion] = useState(false);
  const [nextVer, setNextVer] = useState(() => suggestNextVersion(project.version));

  // Branch creator & Remote editor
  const [showNewBranch, setShowNewBranch] = useState(false);
  const [newBranchName, setNewBranchName] = useState('');
  const [editingRemote, setEditingRemote] = useState(false);
  const [remoteInput, setRemoteInput] = useState('');

  // Diff viewer
  const [diffTitle, setDiffTitle] = useState<string | null>(null);
  const [diffText, setDiffText] = useState<string>('');
  const [diffLoading, setDiffLoading] = useState(false);

  const loadGit = useCallback(async () => {
    setLoading(true);
    try {
      const d = await api.getProjectGit(project.id);
      setDetail(d);
      setRemoteInput(d.remoteUrl || '');
    } catch (err: any) {
      onNotify(err.message || '读取 Git 状态失败', 'error');
    } finally {
      setLoading(false);
    }
  }, [project.id, onNotify]);

  useEffect(() => {
    loadGit();
    setDiffTitle(null);
    setNextVer(suggestNextVersion(project.version));
  }, [loadGit, project.version]);

  async function runAction(key: string, fn: () => Promise<GitDetail>, successMsg?: string) {
    setBusy(key);
    try {
      const updated = await fn();
      setDetail(updated);
      setRemoteInput(updated.remoteUrl || '');
      onGitChanged();
      if (successMsg) onNotify(successMsg, 'success');
    } catch (err: any) {
      onNotify(err.message || 'Git 操作失败', 'error');
    } finally {
      setBusy(null);
    }
  }

  async function handleCommit(e: React.FormEvent) {
    e.preventDefault();
    if (!commitMsg.trim()) {
      onNotify('请输入提交说明', 'error');
      return;
    }
    setBusy('commit');
    try {
      const res = await api.commitGit(project.id, {
        message: commitMsg.trim(),
        stageAll,
        recordVersion: syncVersion,
        version: nextVer.trim(),
      });
      setDetail(res.detail);
      setCommitMsg('');
      if (res.project) onProjectUpdated(res.project);
      onGitChanged();
      onNotify(`已提交 [${res.commitHash}]${syncVersion ? ' 并同步写入版本记录' : ''}`, 'success');
    } catch (err: any) {
      onNotify(err.message || '提交失败', 'error');
    } finally {
      setBusy(null);
    }
  }

  async function handleOpenFileDiff(file: GitFileStatus) {
    setDiffTitle(`${file.path} (${file.statusLabel})`);
    setDiffLoading(true);
    try {
      const res = await api.getGitDiff(project.id, file.path, file.staged && !file.unstaged, file.untracked);
      setDiffText(res.diff);
    } catch (err: any) {
      setDiffText(`无法加载 Diff: ${err.message}`);
    } finally {
      setDiffLoading(false);
    }
  }

  async function handleOpenCommitDiff(hash: string, shortHash: string, subject: string) {
    setDiffTitle(`Commit ${shortHash} — ${subject}`);
    setDiffLoading(true);
    try {
      const res = await api.getCommitDiff(project.id, hash);
      setDiffText(res.diff);
    } catch (err: any) {
      setDiffText(`无法加载提交详情: ${err.message}`);
    } finally {
      setDiffLoading(false);
    }
  }

  if (loading && !detail) {
    return (
      <div className="py-12 text-center text-[13px] text-[#64748B]">
        正在检查本地 Git 仓库状态...
      </div>
    );
  }

  if (!detail?.isRepo) {
    return (
      <div className="rounded-2xl border border-[#E4E7EC] bg-[#FAFBFD] p-6 space-y-5">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#EFF4FF] text-[#1D4ED8] text-[11.5px] font-medium mb-2.5">
            <GitBranch size={13} weight="fill" />
            尚未初始化 Git 仓库
          </div>
          <h3 className="text-[16px] font-bold text-[#111318]">
            为「{project.name}」一键开启 Git 版本托管
          </h3>
          <p className="text-[13px] text-[#525866] mt-1 leading-relaxed">
            初始化后即可直接在 Portdeck 内查看代码改动 Diff、切换分支、一键提交并与远程仓库同步，再也不怕 Agent 改坏代码无法回滚。
          </p>
        </div>

        <div className="space-y-2.5 bg-white rounded-xl border border-[#E4E7EC] p-4">
          <label className="flex items-start gap-2.5 text-[13px] text-[#111318] cursor-pointer">
            <input
              type="checkbox"
              checked={createGitignore}
              onChange={(e) => setCreateGitignore(e.target.checked)}
              className="mt-0.5 accent-[#1D4ED8]"
            />
            <div>
              <div className="font-medium">自动生成通用 .gitignore</div>
              <div className="text-[11.5px] text-[#64748B]">
                自动忽略 node_modules、dist、.venv、__pycache__、.env 等大体积与敏感目录
              </div>
            </div>
          </label>

          <label className="flex items-start gap-2.5 text-[13px] text-[#111318] cursor-pointer">
            <input
              type="checkbox"
              checked={initialCommit}
              onChange={(e) => setInitialCommit(e.target.checked)}
              className="mt-0.5 accent-[#1D4ED8]"
            />
            <div>
              <div className="font-medium">立即创建初始提交 (chore: initial commit)</div>
              <div className="text-[11.5px] text-[#64748B]">
                把当前状态存为基准快照，方便之后随时对比改动
              </div>
            </div>
          </label>
        </div>

        <button
          disabled={busy === 'init'}
          onClick={() =>
            runAction(
              'init',
              () => api.initProjectGit(project.id, { createGitignore, initialCommit }),
              '已初始化 Git 仓库'
            )
          }
          className="h-10 px-5 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[13px] font-semibold inline-flex items-center gap-2 shadow-xs cursor-pointer"
        >
          <Sparkle size={15} weight="fill" />
          {busy === 'init' ? '初始化中...' : '一键初始化 Git 仓库'}
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Branch, Remote & Sync Bar */}
      <section className="rounded-2xl border border-[#E4E7EC] bg-[#FAFBFD] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 flex-wrap">
            <div className="inline-flex items-center gap-1.5 bg-white border border-[#D8DCE3] rounded-xl px-2.5 h-8">
              <GitBranch size={14} className="text-[#1D4ED8]" weight="bold" />
              <select
                value={detail.branch || ''}
                disabled={busy === 'branch'}
                onChange={(e) =>
                  runAction(
                    'branch',
                    () => api.checkoutGitBranch(project.id, e.target.value, false),
                    `已切换至分支 ${e.target.value}`
                  )
                }
                className="bg-transparent text-[12.5px] font-mono font-semibold text-[#111318] focus:outline-none cursor-pointer"
              >
                {detail.branches.length > 0 ? (
                  detail.branches.map((b) => (
                    <option key={b.name} value={b.name}>
                      {b.name}
                    </option>
                  ))
                ) : (
                  <option value={detail.branch || 'main'}>{detail.branch || 'main'}</option>
                )}
              </select>
            </div>

            <button
              onClick={() => setShowNewBranch((s) => !s)}
              className="h-8 px-2.5 rounded-xl bg-white hover:bg-[#EFF4FF] border border-[#D8DCE3] text-[#475569] hover:text-[#1D4ED8] text-[12px] font-medium inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus size={12} weight="bold" />
              新建分支
            </button>

            {(detail.ahead > 0 || detail.behind > 0) && (
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[#EFF4FF] text-[#1D4ED8] text-[11px] font-mono font-medium">
                {detail.ahead > 0 && (
                  <span className="inline-flex items-center">
                    <ArrowUp size={11} weight="bold" />
                    {detail.ahead}
                  </span>
                )}
                {detail.behind > 0 && (
                  <span className="inline-flex items-center">
                    <ArrowDown size={11} weight="bold" />
                    {detail.behind}
                  </span>
                )}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              disabled={Boolean(busy)}
              onClick={loadGit}
              title="刷新 Git 状态"
              className="h-8 w-8 rounded-xl bg-white hover:bg-[#F4F5F7] border border-[#D8DCE3] text-[#475569] flex items-center justify-center cursor-pointer"
            >
              <ArrowClockwise size={14} weight="bold" className={loading ? 'animate-spin' : ''} />
            </button>
            <button
              disabled={Boolean(busy) || !detail.hasRemote}
              onClick={() =>
                runAction('pull', () => api.pullGit(project.id), '已从远程拉取最新代码')
              }
              title={detail.hasRemote ? 'Pull 拉取远程更新' : '请先配置远程仓库'}
              className="h-8 px-2.5 rounded-xl bg-white hover:bg-[#F4F5F7] disabled:opacity-45 border border-[#D8DCE3] text-[#111318] text-[12px] font-medium inline-flex items-center gap-1 cursor-pointer"
            >
              <CloudArrowDown size={14} />
              Pull
            </button>
            <button
              disabled={Boolean(busy) || !detail.hasRemote}
              onClick={() =>
                runAction('push', () => api.pushGit(project.id), '已推送到远程仓库')
              }
              title={detail.hasRemote ? 'Push 推送本地提交' : '请先配置远程仓库'}
              className="h-8 px-3 rounded-xl bg-[#111318] hover:bg-[#1F242D] disabled:opacity-45 text-white text-[12px] font-medium inline-flex items-center gap-1 cursor-pointer"
            >
              <CloudArrowUp size={14} />
              Push
            </button>
          </div>
        </div>

        {/* Create Branch Inline Row */}
        {showNewBranch && (
          <div className="flex items-center gap-2 pt-1">
            <input
              type="text"
              value={newBranchName}
              onChange={(e) => setNewBranchName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && newBranchName.trim()) {
                  runAction(
                    'branch',
                    () => api.checkoutGitBranch(project.id, newBranchName.trim(), true),
                    `已创建并切换至分支 ${newBranchName.trim()}`
                  ).then(() => {
                    setNewBranchName('');
                    setShowNewBranch(false);
                  });
                }
              }}
              placeholder="输入新分支名，如 feat/v2-ui"
              className="flex-1 h-8 px-3 rounded-xl bg-white border border-[#1D4ED8] text-[12.5px] font-mono focus:outline-none"
            />
            <button
              onClick={() => {
                if (!newBranchName.trim()) return;
                runAction(
                  'branch',
                  () => api.checkoutGitBranch(project.id, newBranchName.trim(), true),
                  `已创建并切换至分支 ${newBranchName.trim()}`
                ).then(() => {
                  setNewBranchName('');
                  setShowNewBranch(false);
                });
              }}
              className="h-8 px-3 rounded-xl bg-[#1D4ED8] text-white text-[12px] font-medium cursor-pointer"
            >
              创建并切换
            </button>
          </div>
        )}

        {/* Remote Origin URL Row */}
        <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#EAECF0] text-[12px]">
          {editingRemote ? (
            <div className="flex-1 flex items-center gap-1.5">
              <input
                type="text"
                autoFocus
                value={remoteInput}
                onChange={(e) => setRemoteInput(e.target.value)}
                placeholder="https://github.com/user/repo.git"
                className="flex-1 h-8 px-2.5 rounded-lg bg-white border border-[#1D4ED8] font-mono text-[12px] focus:outline-none"
              />
              <button
                onClick={() =>
                  runAction(
                    'remote',
                    () => api.setGitRemote(project.id, remoteInput),
                    '远程仓库地址已更新'
                  ).then(() => setEditingRemote(false))
                }
                className="h-8 px-2.5 rounded-lg bg-[#1D4ED8] text-white text-[12px] cursor-pointer"
              >
                保存
              </button>
              <button
                onClick={() => setEditingRemote(false)}
                className="h-8 px-2 rounded-lg bg-[#EEF0F4] text-[#475569] text-[12px] cursor-pointer"
              >
                取消
              </button>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-1.5 min-w-0 text-[#525866] font-mono text-[11.5px]">
                <LinkSimple size={14} className="shrink-0 text-[#94A3B8]" />
                <span className="truncate" title={detail.remoteUrl || '未绑定远程仓库'}>
                  {detail.remoteUrl || '未绑定远程仓库 (origin)'}
                </span>
              </div>
              <button
                onClick={() => setEditingRemote(true)}
                className="text-[11.5px] font-medium text-[#1D4ED8] hover:underline shrink-0 cursor-pointer"
              >
                {detail.hasRemote ? '修改远程' : '绑定远程'}
              </button>
            </>
          )}
        </div>
      </section>

      {/* Quick Commit Composer */}
      <form
        onSubmit={handleCommit}
        className="rounded-2xl border border-[#E4E7EC] bg-white p-4 space-y-3"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-[13px] font-semibold text-[#111318]">
            快速提交改动 ({detail.files.length} 个变更文件)
          </span>
          <div className="flex items-center gap-1">
            {COMMIT_PREFIXES.map((pre) => (
              <button
                key={pre}
                type="button"
                onClick={() =>
                  setCommitMsg((prev) =>
                    prev.startsWith(pre) ? prev : `${pre} ${prev.replace(/^(feat|fix|ui|refactor|chore):\s*/i, '')}`
                  )
                }
                className="px-1.5 py-0.5 rounded bg-[#F4F5F7] hover:bg-[#EFF4FF] hover:text-[#1D4ED8] text-[#64748B] text-[10.5px] font-mono cursor-pointer"
              >
                {pre}
              </button>
            ))}
          </div>
        </div>

        <input
          type="text"
          value={commitMsg}
          onChange={(e) => setCommitMsg(e.target.value)}
          placeholder="输入提交说明，例如：feat: 优化首页布局与接口缓存"
          className="w-full h-9 px-3 rounded-xl bg-[#FAFBFD] border border-[#D8DCE3] focus:border-[#1D4ED8] focus:bg-white focus:outline-none text-[13px]"
        />

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-3 text-[12px] text-[#525866]">
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={stageAll}
                onChange={(e) => setStageAll(e.target.checked)}
                className="accent-[#1D4ED8]"
              />
              自动暂存全部改动
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={syncVersion}
                onChange={(e) => setSyncVersion(e.target.checked)}
                className="accent-[#1D4ED8]"
              />
              同步记为版本
              {syncVersion && (
                <input
                  type="text"
                  value={nextVer}
                  onChange={(e) => setNextVer(e.target.value)}
                  className="w-16 h-6 px-1.5 rounded border border-[#D8DCE3] font-mono text-[11.5px] text-[#111318]"
                />
              )}
            </label>
          </div>

          <button
            type="submit"
            disabled={busy === 'commit' || detail.files.length === 0}
            className="h-8 px-4 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-45 text-white text-[12.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Check size={14} weight="bold" />
            {busy === 'commit' ? '提交中...' : '一键提交'}
          </button>
        </div>
      </form>

      {/* Working Tree Files */}
      <section className="rounded-2xl border border-[#E4E7EC] bg-white overflow-hidden">
        <div className="px-4 py-2.5 bg-[#FAFBFD] border-b border-[#EEF0F4] flex items-center justify-between">
          <span className="text-[12.5px] font-semibold text-[#111318]">
            工作区文件变更 ({detail.files.length})
          </span>
          {detail.files.length > 0 && (
            <div className="flex items-center gap-2 text-[11.5px]">
              <button
                onClick={() => runAction('stage', () => api.stageGitFiles(project.id))}
                className="text-[#1D4ED8] hover:underline font-medium cursor-pointer"
              >
                全部暂存
              </button>
              {detail.stagedCount > 0 && (
                <button
                  onClick={() => runAction('unstage', () => api.unstageGitFiles(project.id))}
                  className="text-[#64748B] hover:text-[#111318] hover:underline cursor-pointer"
                >
                  取消暂存
                </button>
              )}
            </div>
          )}
        </div>

        {detail.files.length === 0 ? (
          <div className="py-6 px-4 text-center text-[12.5px] text-emerald-700 flex items-center justify-center gap-1.5">
            <CheckCircle size={16} weight="fill" />
            工作区干净，没有未提交的修改
          </div>
        ) : (
          <div className="divide-y divide-[#EEF0F4] max-h-[220px] overflow-y-auto">
            {detail.files.map((f) => (
              <div
                key={f.path}
                className="px-4 py-2 flex items-center justify-between gap-2 hover:bg-[#FAFBFD] text-[12px]"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`w-6 text-center py-0.5 rounded font-mono text-[10.5px] font-bold shrink-0 ${
                      f.untracked
                        ? 'bg-emerald-50 text-emerald-700'
                        : f.statusCode === 'D'
                        ? 'bg-rose-50 text-rose-700'
                        : 'bg-amber-50 text-amber-700'
                    }`}
                  >
                    {f.statusCode}
                  </span>
                  <button
                    onClick={() => handleOpenFileDiff(f)}
                    className="font-mono text-[#111318] hover:text-[#1D4ED8] truncate text-left cursor-pointer"
                    title={`点击查看 Diff: ${f.path}`}
                  >
                    {f.path}
                  </button>
                  {f.staged && (
                    <span className="px-1.5 py-0.2 rounded bg-[#EFF4FF] text-[#1D4ED8] text-[10px] shrink-0">
                      已暂存
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    onClick={() => handleOpenFileDiff(f)}
                    title="查看 Diff"
                    className="p-1 rounded text-[#64748B] hover:text-[#1D4ED8] hover:bg-[#EFF4FF] cursor-pointer"
                  >
                    <GitDiff size={13} />
                  </button>
                  {f.staged ? (
                    <button
                      onClick={() =>
                        runAction('unstage', () => api.unstageGitFiles(project.id, [f.path]))
                      }
                      title="移出暂存区"
                      className="p-1 rounded text-[#64748B] hover:text-[#111318] hover:bg-[#EEF0F4] cursor-pointer"
                    >
                      <Minus size={13} weight="bold" />
                    </button>
                  ) : (
                    <button
                      onClick={() =>
                        runAction('stage', () => api.stageGitFiles(project.id, [f.path]))
                      }
                      title="暂存此文件"
                      className="p-1 rounded text-[#64748B] hover:text-[#1D4ED8] hover:bg-[#EFF4FF] cursor-pointer"
                    >
                      <Plus size={13} weight="bold" />
                    </button>
                  )}
                  <button
                    onClick={() => {
                      if (!window.confirm(`确认丢弃「${f.path}」的本地修改吗？此操作不可撤销。`)) return;
                      runAction(
                        'discard',
                        () => api.discardGitFile(project.id, f.path, f.untracked),
                        `已还原 ${f.path}`
                      );
                    }}
                    title="丢弃修改"
                    className="p-1 rounded text-[#94A3B8] hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                  >
                    <ArrowCounterClockwise size={13} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Expandable Diff Viewer */}
      {diffTitle && (
        <section className="rounded-2xl border border-[#1E2430] bg-[#0F1117] text-[#E2E8F0] overflow-hidden">
          <div className="px-4 py-2 bg-[#161A23] border-b border-white/10 flex items-center justify-between gap-2">
            <span className="font-mono text-[11.5px] text-sky-300 truncate">{diffTitle}</span>
            <button
              onClick={() => setDiffTitle(null)}
              className="p-1 rounded text-white/60 hover:text-white cursor-pointer"
            >
              <X size={14} weight="bold" />
            </button>
          </div>
          <div className="p-3 font-mono text-[11.5px] leading-relaxed max-h-[260px] overflow-auto terminal-scroll">
            {diffLoading ? (
              <div className="text-slate-400">正在加载差异内容...</div>
            ) : (
              diffText.split('\n').map((line, i) => (
                <div
                  key={i}
                  className={
                    line.startsWith('+') && !line.startsWith('+++')
                      ? 'text-emerald-300 bg-emerald-500/10 px-1'
                      : line.startsWith('-') && !line.startsWith('---')
                      ? 'text-rose-300 bg-rose-500/10 px-1'
                      : line.startsWith('@@')
                      ? 'text-sky-300 px-1'
                      : 'text-slate-300 px-1'
                  }
                >
                  {line || ' '}
                </div>
              ))
            )}
          </div>
        </section>
      )}

      {/* Recent Commits Timeline */}
      <section className="space-y-2.5">
        <div className="text-[13px] font-semibold text-[#111318]">
          最近提交记录 ({detail.commits.length})
        </div>
        {detail.commits.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#D8DCE3] p-4 text-[12.5px] text-[#868C98] text-center">
            暂无提交记录
          </div>
        ) : (
          <div className="rounded-2xl border border-[#E4E7EC] bg-white divide-y divide-[#EEF0F4] overflow-hidden">
            {detail.commits.map((c) => (
              <div
                key={c.hash}
                className="px-4 py-2.5 hover:bg-[#FAFBFD] flex items-start justify-between gap-3"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 mb-0.5 flex-wrap">
                    <GitCommit size={14} className="text-[#1D4ED8] shrink-0" />
                    <button
                      onClick={() => handleOpenCommitDiff(c.hash, c.shortHash, c.subject)}
                      className="text-[13px] font-medium text-[#111318] hover:text-[#1D4ED8] text-left truncate cursor-pointer"
                    >
                      {c.subject}
                    </button>
                  </div>
                  <div className="flex items-center gap-2 text-[11px] text-[#868C98] pl-5">
                    <span className="font-mono text-[#475569]">{c.shortHash}</span>
                    <span>·</span>
                    <span>{c.author}</span>
                    <span>·</span>
                    <span>{c.relativeDate}</span>
                  </div>
                </div>
                <button
                  onClick={() => {
                    navigator.clipboard.writeText(c.hash);
                    onNotify(`已复制提交 Hash ${c.shortHash}`, 'success');
                  }}
                  title="复制完整 Hash"
                  className="p-1.5 rounded-lg text-[#94A3B8] hover:text-[#111318] hover:bg-[#EEF0F4] shrink-0 cursor-pointer"
                >
                  <Copy size={13} />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
