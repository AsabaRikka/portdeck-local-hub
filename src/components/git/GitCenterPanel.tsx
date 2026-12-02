import { useState } from 'react';
import {
  ArrowClockwise,
  ArrowDown,
  ArrowUp,
  Check,
  CheckCircle,
  CloudArrowDown,
  CloudArrowUp,
  FolderOpen,
  GitBranch,
  GitCommit,
  Sliders,
  Sparkle,
} from '@phosphor-icons/react';
import { api } from '../../api';
import type { GitOverview, GitOverviewItem, Project } from '../../types';

interface GitCenterPanelProps {
  overview: GitOverview | null;
  loading: boolean;
  projects: Project[];
  onRefresh: () => Promise<void>;
  onOpenGitDrawer: (project: Project) => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export function GitCenterPanel({
  overview,
  loading,
  projects,
  onRefresh,
  onOpenGitDrawer,
  onNotify,
}: GitCenterPanelProps) {
  const [filter, setFilter] = useState<'all' | 'dirty' | 'repo' | 'uninit'>('all');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [quickMsgs, setQuickMsgs] = useState<Record<string, string>>({});

  const projectMap = new Map(projects.map((p) => [p.id, p]));

  async function handleQuickInit(item: GitOverviewItem) {
    setBusyId(`${item.projectId}:init`);
    try {
      await api.initProjectGit(item.projectId, {
        createGitignore: true,
        initialCommit: true,
      });
      await onRefresh();
      onNotify(`已为「${item.name}」初始化 Git 仓库并生成初始快照`, 'success');
    } catch (err: any) {
      onNotify(err.message || '初始化失败', 'error');
    } finally {
      setBusyId(null);
    }
  }

  async function handleQuickCommit(item: GitOverviewItem) {
    const msg = (quickMsgs[item.projectId] || '').trim();
    if (!msg) {
      onNotify('请先输入简短的提交说明', 'error');
      return;
    }
    setBusyId(`${item.projectId}:commit`);
    try {
      const res = await api.commitGit(item.projectId, {
        message: msg,
        stageAll: true,
      });
      setQuickMsgs((prev) => ({ ...prev, [item.projectId]: '' }));
      await onRefresh();
      onNotify(`「${item.name}」已提交 [${res.commitHash}]`, 'success');
    } catch (err: any) {
      onNotify(err.message || '提交失败', 'error');
    } finally {
      setBusyId(null);
    }
  }

  async function handleQuickPush(item: GitOverviewItem) {
    setBusyId(`${item.projectId}:push`);
    try {
      await api.pushGit(item.projectId);
      await onRefresh();
      onNotify(`「${item.name}」已推送至远程`, 'success');
    } catch (err: any) {
      onNotify(err.message || 'Push 失败', 'error');
    } finally {
      setBusyId(null);
    }
  }

  async function handleQuickPull(item: GitOverviewItem) {
    setBusyId(`${item.projectId}:pull`);
    try {
      await api.pullGit(item.projectId);
      await onRefresh();
      onNotify(`「${item.name}」已拉取最新代码`, 'success');
    } catch (err: any) {
      onNotify(err.message || 'Pull 失败', 'error');
    } finally {
      setBusyId(null);
    }
  }

  if (!overview) {
    return (
      <div className="bg-white rounded-2xl border border-[#E4E7EC] p-12 text-center text-[#64748B]">
        正在扫描各项目的 Git 仓库状态...
      </div>
    );
  }

  const filteredItems = overview.items.filter((item) => {
    if (filter === 'dirty') return item.isRepo && item.dirtyCount > 0;
    if (filter === 'repo') return item.isRepo;
    if (filter === 'uninit') return !item.isRepo;
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-white rounded-2xl border border-[#E4E7EC] p-6 bg-arch-grid shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#EFF4FF] text-[#1D4ED8] text-[11.5px] font-medium mb-2">
              <GitBranch size={13} weight="fill" />
              多项目 Git 集中管理台
            </div>
            <h1 className="text-[22px] font-bold tracking-tight text-[#111318]">
              统一掌控所有项目的分支、改动、提交与远程同步
            </h1>
            <p className="text-[13.5px] text-[#525866] mt-1">
              一眼排查哪些 Agent 项目有未提交改动或尚未初始化 Git；支持行内快速提交、一键初始化（含通用 .gitignore）与 Diff 详情审查。
            </p>
          </div>

          <button
            onClick={onRefresh}
            disabled={loading}
            className="h-10 px-4 rounded-xl bg-white hover:bg-[#F9FAFB] border border-[#D8DCE3] text-[#111318] text-[13px] font-medium inline-flex items-center gap-1.5 shadow-2xs transition-all active:scale-[0.98] cursor-pointer whitespace-nowrap self-start lg:self-center"
          >
            <ArrowClockwise size={15} weight="bold" className={loading ? 'animate-spin' : ''} />
            刷新全部状态
          </button>
        </div>

        {/* Summary Metrics */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-5">
          <StatTile label="已建 Git 仓库" value={overview.summary.repoCount} unit="REPOS" />
          <StatTile
            label="待提交项目"
            value={overview.summary.dirtyRepos}
            unit="DIRTY"
            tone={overview.summary.dirtyRepos > 0 ? 'amber' : 'emerald'}
          />
          <StatTile
            label="待推送 (Ahead)"
            value={overview.summary.aheadRepos}
            unit="AHEAD"
            tone={overview.summary.aheadRepos > 0 ? 'cobalt' : 'neutral'}
          />
          <StatTile
            label="未初始化 Git"
            value={overview.summary.uninitializedCount}
            unit="UNTRACKED"
            tone="neutral"
          />
        </div>
      </div>

      {/* Repo List Table */}
      <div className="bg-white rounded-2xl border border-[#E4E7EC] overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <div className="px-5 py-3.5 border-b border-[#EEF0F4] bg-[#FAFBFD] flex flex-wrap items-center justify-between gap-3">
          <div className="text-[14px] font-bold text-[#111318]">
            项目仓库状态明细 ({filteredItems.length})
          </div>

          <div className="flex items-center bg-[#EEF0F4] p-0.5 rounded-lg">
            {[
              { id: 'all', label: `全部 (${overview.items.length})` },
              { id: 'dirty', label: `未提交 (${overview.summary.dirtyRepos})` },
              { id: 'repo', label: `已初始化 (${overview.summary.repoCount})` },
              { id: 'uninit', label: `未建 Git (${overview.summary.uninitializedCount})` },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setFilter(tab.id as any)}
                className={`px-2.5 py-1 rounded-md text-[12px] font-medium transition-all cursor-pointer ${
                  filter === tab.id
                    ? 'bg-white text-[#111318] shadow-xs'
                    : 'text-[#64748B] hover:text-[#111318]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="divide-y divide-[#EEF0F4]">
          {filteredItems.length === 0 ? (
            <div className="py-12 text-center text-[13px] text-[#868C98]">
              当前筛选条件下没有匹配的项目。
            </div>
          ) : (
            filteredItems.map((item) => {
              const proj = projectMap.get(item.projectId);
              const isRowBusy = Boolean(busyId && busyId.startsWith(item.projectId));

              return (
                <div
                  key={item.projectId}
                  className="px-5 py-3.5 hover:bg-[#FAFBFD] transition-colors grid grid-cols-1 lg:grid-cols-12 gap-4 items-center"
                >
                  {/* Column 1: Project Name & Path */}
                  <div className="lg:col-span-3 min-w-0">
                    <div className="flex items-center gap-2 mb-0.5">
                      <button
                        onClick={() => proj && onOpenGitDrawer(proj)}
                        className="font-semibold text-[14px] text-[#111318] hover:text-[#1D4ED8] truncate text-left cursor-pointer"
                      >
                        {item.name}
                      </button>
                    </div>
                    <div className="flex items-center gap-1.5 text-[11.5px] font-mono text-[#64748B]">
                      <FolderOpen size={12} className="shrink-0 text-[#94A3B8]" />
                      <span className="truncate" title={item.path}>
                        {item.folderName}
                      </span>
                    </div>
                  </div>

                  {/* Column 2: Branch & Working Tree Status */}
                  <div className="lg:col-span-3 flex flex-wrap items-center gap-1.5">
                    {!item.isRepo ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#F4F5F7] border border-dashed border-[#CBD5E1] text-[#64748B] text-[11.5px]">
                        未初始化 Git
                      </span>
                    ) : (
                      <>
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#EFF4FF] border border-[#BFDBFE] text-[#1D4ED8] text-[11.5px] font-mono font-medium">
                          <GitBranch size={12} weight="bold" />
                          {item.branch}
                        </span>
                        {item.dirtyCount > 0 ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[11.5px] font-medium">
                            {item.dirtyCount} 个改动
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11.5px] font-medium">
                            <CheckCircle size={12} weight="fill" />
                            干净
                          </span>
                        )}
                        {(item.ahead > 0 || item.behind > 0) && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-[#F4F5F7] text-[#334155] text-[11px] font-mono">
                            {item.ahead > 0 && (
                              <span className="inline-flex items-center">
                                <ArrowUp size={10} weight="bold" />
                                {item.ahead}
                              </span>
                            )}
                            {item.behind > 0 && (
                              <span className="inline-flex items-center">
                                <ArrowDown size={10} weight="bold" />
                                {item.behind}
                              </span>
                            )}
                          </span>
                        )}
                      </>
                    )}
                  </div>

                  {/* Column 3: Latest Commit OR Quick Commit Input */}
                  <div className="lg:col-span-4 min-w-0">
                    {!item.isRepo ? (
                      <span className="text-[12px] text-[#94A3B8]">
                        点击右侧一键初始化仓库，自动创建 .gitignore 与初始快照
                      </span>
                    ) : item.dirtyCount > 0 ? (
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={quickMsgs[item.projectId] || ''}
                          onChange={(e) =>
                            setQuickMsgs((prev) => ({ ...prev, [item.projectId]: e.target.value }))
                          }
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleQuickCommit(item);
                          }}
                          placeholder="输入提交信息，回车一键提交..."
                          className="flex-1 h-8 px-2.5 rounded-lg bg-white border border-[#D8DCE3] focus:border-[#1D4ED8] focus:outline-none text-[12px]"
                        />
                        <button
                          disabled={isRowBusy}
                          onClick={() => handleQuickCommit(item)}
                          className="h-8 px-2.5 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[12px] font-medium inline-flex items-center gap-1 shrink-0 cursor-pointer"
                        >
                          <Check size={12} weight="bold" />
                          提交
                        </button>
                      </div>
                    ) : item.lastCommit ? (
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-[12.5px] text-[#334155]">
                          <GitCommit size={13} className="text-[#94A3B8] shrink-0" />
                          <span className="truncate">{item.lastCommit.subject}</span>
                        </div>
                        <div className="text-[11px] font-mono text-[#94A3B8] pl-4.5">
                          {item.lastCommit.shortHash} · {item.lastCommit.relativeDate}
                        </div>
                      </div>
                    ) : (
                      <span className="text-[12px] text-[#94A3B8]">仓库已建，暂无提交记录</span>
                    )}
                  </div>

                  {/* Column 4: Actions */}
                  <div className="lg:col-span-2 flex items-center lg:justify-end gap-1.5">
                    {!item.isRepo ? (
                      <button
                        disabled={isRowBusy}
                        onClick={() => handleQuickInit(item)}
                        className="h-8 px-3 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[12px] font-medium inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                      >
                        <Sparkle size={13} weight="fill" />
                        {busyId === `${item.projectId}:init` ? '初始化中...' : '初始化 Git'}
                      </button>
                    ) : (
                      <>
                        {item.hasRemote && (
                          <>
                            <button
                              disabled={isRowBusy}
                              onClick={() => handleQuickPull(item)}
                              title="Pull 拉取"
                              className="h-8 w-8 rounded-xl bg-white hover:bg-[#F4F5F7] border border-[#D8DCE3] text-[#334155] flex items-center justify-center cursor-pointer"
                            >
                              <CloudArrowDown size={14} />
                            </button>
                            <button
                              disabled={isRowBusy}
                              onClick={() => handleQuickPush(item)}
                              title="Push 推送"
                              className="h-8 w-8 rounded-xl bg-[#111318] hover:bg-[#1F242D] text-white flex items-center justify-center cursor-pointer"
                            >
                              <CloudArrowUp size={14} />
                            </button>
                          </>
                        )}
                        <button
                          onClick={() => proj && onOpenGitDrawer(proj)}
                          className="h-8 px-2.5 rounded-xl bg-white hover:bg-[#EFF4FF] border border-[#D8DCE3] hover:border-[#1D4ED8]/40 text-[#334155] hover:text-[#1D4ED8] text-[12px] font-medium inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                        >
                          <Sliders size={13} />
                          管理
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

function StatTile({
  label,
  value,
  unit,
  tone = 'neutral',
}: {
  label: string;
  value: number;
  unit: string;
  tone?: 'neutral' | 'emerald' | 'amber' | 'cobalt';
}) {
  const color =
    tone === 'emerald'
      ? 'text-emerald-600'
      : tone === 'amber'
      ? 'text-amber-600'
      : tone === 'cobalt'
      ? 'text-[#1D4ED8]'
      : 'text-[#111318]';

  return (
    <div className="rounded-xl bg-white border border-[#E4E7EC] px-4 py-3">
      <div className="flex items-center justify-between text-[11px] text-[#868C98]">
        <span>{label}</span>
        <span className="font-mono text-[10px]">{unit}</span>
      </div>
      <div className={`text-[22px] font-bold font-mono leading-tight mt-1 ${color}`}>{value}</div>
    </div>
  );
}
