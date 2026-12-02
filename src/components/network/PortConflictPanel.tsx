import {
  ArrowRight,
  ArrowsClockwise,
  CheckCircle,
  MagicWand,
  Stop,
  Warning,
  X,
} from '@phosphor-icons/react';
import type {
  PortConflictGroup,
  PortResolveChange,
  PortResolveSkippedLive,
  Project,
} from '../../types';

interface PortConflictPanelProps {
  conflicts: PortConflictGroup[];
  resolving: boolean;
  resolvingPort: number | null;
  lastResult: {
    changes: PortResolveChange[];
    skippedLive: PortResolveSkippedLive[];
  } | null;
  projectMap: Map<string, Project>;
  busyTarget: string | null;
  onDismissResult: () => void;
  onResolveAll: (autoRestartRunning?: boolean) => void;
  onResolvePort: (port: number, autoRestartRunning?: boolean) => void;
  onReassignSingle: (projectId: string, role: 'frontend' | 'backend') => void;
  onStopProject: (project: Project) => void;
  onFocusPort: (port: number) => void;
}

function roleLabel(role: string) {
  if (role === 'frontend') return '前端';
  if (role === 'backend') return '后端';
  if (role === 'fullstack-single') return '前后端一体';
  return role;
}

export function PortConflictPanel({
  conflicts,
  resolving,
  resolvingPort,
  lastResult,
  projectMap,
  busyTarget,
  onDismissResult,
  onResolveAll,
  onResolvePort,
  onReassignSingle,
  onStopProject,
  onFocusPort,
}: PortConflictPanelProps) {
  const hasConflicts = conflicts.length > 0;
  const hasReceipt =
    lastResult && (lastResult.changes.length > 0 || lastResult.skippedLive.length > 0);

  if (!hasConflicts && !hasReceipt) return null;

  const hasManagedLiveConflict = conflicts.some((c) =>
    c.bindings.some((b) => b.plannedAction === 'restart-needed' && !b.isExternalLive)
  );

  return (
    <div className="space-y-3">
      {/* Persistent Resolution Receipt after clicking One-Click Resolve */}
      {hasReceipt && lastResult && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0 flex-1">
              <CheckCircle size={18} weight="fill" className="text-emerald-600 shrink-0 mt-0.5" />
              <div className="min-w-0 flex-1 space-y-2">
                <div className="text-[13.5px] font-semibold text-emerald-950">
                  {lastResult.changes.length > 0
                    ? `已完成 ${lastResult.changes.length} 项端口重分配`
                    : '冲突检查完成'}
                  {lastResult.skippedLive.length > 0
                    ? ` · 仍有 ${lastResult.skippedLive.length} 个运行中进程需手动或重启切换`
                    : ' · 所有冲突已清除'}
                </div>

                {lastResult.changes.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {lastResult.changes.map((c, idx) => (
                      <div
                        key={`${c.projectId}-${c.role}-${idx}`}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-emerald-200/90 text-[12px] text-[#111318]"
                      >
                        <span className="font-medium truncate max-w-[180px]">{c.name}</span>
                        <span className="text-[10.5px] px-1.5 py-0.2 rounded bg-[#F1F5F9] text-[#475569]">
                          {roleLabel(c.role)}
                        </span>
                        <span className="font-mono text-amber-700 line-through">:{c.oldPort}</span>
                        <ArrowRight size={11} className="text-[#94A3B8]" />
                        <span className="font-mono font-bold text-emerald-700">:{c.newPort}</span>
                        {c.restarted && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 font-medium">
                            已重启生效
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {lastResult.skippedLive.length > 0 && (
                  <div className="space-y-1 pt-1">
                    {lastResult.skippedLive.map((s, idx) => (
                      <div
                        key={`${s.projectId}-${idx}`}
                        className="text-[12px] text-amber-900 bg-amber-100/70 border border-amber-200 rounded-lg px-2.5 py-1.5"
                      >
                        <strong>{s.name}</strong>（{roleLabel(s.role)} :{s.port}
                        {s.pid ? ` · PID ${s.pid}` : ''}）：{s.reason}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
            <button
              onClick={onDismissResult}
              title="关闭提示"
              className="p-1 rounded-lg text-emerald-700/70 hover:text-emerald-950 hover:bg-emerald-100 cursor-pointer shrink-0"
            >
              <X size={14} weight="bold" />
            </button>
          </div>
        </div>
      )}

      {/* Active Conflict Diagnosis & Action Center */}
      {hasConflicts && (
        <div className="rounded-2xl border-2 border-amber-300/90 bg-gradient-to-b from-amber-50/85 to-white p-5 shadow-[0_2px_8px_rgba(217,119,6,0.08)] space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-700 flex items-center justify-center shrink-0 mt-0.5">
                <Warning size={20} weight="fill" />
              </div>
              <div>
                <h2 className="text-[15px] font-bold text-[#111318]">
                  冲突诊断中心 · 发现 {conflicts.length} 处端口冲突
                </h2>
                <p className="text-[12.5px] text-[#525866] mt-0.5">
                  系统优先保留<strong>运行中 / 置顶</strong>项目占用的端口，自动将其余待机冲突项目改配到空闲端口（不会覆盖正在监听的服务）。
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                onClick={() => onResolveAll(false)}
                disabled={resolving}
                className="h-9 px-4 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-[12.5px] font-semibold inline-flex items-center gap-1.5 shadow-xs transition-all cursor-pointer disabled:opacity-60 whitespace-nowrap"
              >
                <MagicWand size={15} weight="bold" />
                {resolving && resolvingPort === null
                  ? '正在分配空闲端口...'
                  : `一键解决全部 ${conflicts.length} 处冲突`}
              </button>
              {hasManagedLiveConflict && (
                <button
                  onClick={() => onResolveAll(true)}
                  disabled={resolving}
                  className="h-9 px-3.5 rounded-xl bg-[#111318] hover:bg-[#1F242D] text-white text-[12.5px] font-medium inline-flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-60 whitespace-nowrap"
                  title="若两个托管服务同时运行在同一端口，将自动改配其中一个并重启切换"
                >
                  <ArrowsClockwise size={14} weight="bold" />
                  改端口并自动重启冲突服务
                </button>
              )}
            </div>
          </div>

          <div className="space-y-3">
            {conflicts.map((cg) => {
              const isThisPortBusy = resolving && (resolvingPort === cg.port || resolvingPort === null);
              const reasonBadge =
                cg.reason === 'live-vs-idle'
                  ? { text: '运行中 vs 待机配置', cls: 'bg-amber-100 text-amber-900 border-amber-300' }
                  : cg.reason === 'live-vs-live'
                  ? { text: '多服务同时运行（需重启）', cls: 'bg-rose-100 text-rose-800 border-rose-300' }
                  : { text: '多项目配置重口', cls: 'bg-amber-100 text-amber-800 border-amber-200' };

              return (
                <div
                  key={cg.port}
                  className="rounded-xl border border-amber-200/90 bg-white overflow-hidden"
                >
                  {/* Conflict Port Header */}
                  <div className="px-4 py-2.5 bg-amber-50/70 border-b border-amber-100 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      <button
                        onClick={() => onFocusPort(cg.port)}
                        className="font-mono font-bold text-[15px] text-amber-900 hover:underline cursor-pointer"
                        title="筛选查看该端口下的所有项目"
                      >
                        :{cg.port}
                      </button>
                      <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${reasonBadge.cls}`}>
                        {reasonBadge.text}
                      </span>
                      <span className="text-[12px] text-[#475569]">{cg.reasonLabel}</span>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {cg.autoResolvable && (
                        <button
                          onClick={() => onResolvePort(cg.port, false)}
                          disabled={resolving}
                          className="h-7 px-3 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-[11.5px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
                        >
                          <MagicWand size={12} weight="bold" />
                          {isThisPortBusy ? '处理中...' : `一键解决 :${cg.port}`}
                        </button>
                      )}
                      {cg.reason === 'live-vs-live' &&
                        cg.bindings.some((b) => b.plannedAction === 'restart-needed' && !b.isExternalLive) && (
                          <button
                            onClick={() => onResolvePort(cg.port, true)}
                            disabled={resolving}
                            className="h-7 px-3 rounded-lg bg-[#111318] hover:bg-[#1F242D] text-white text-[11.5px] font-medium inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
                          >
                            <ArrowsClockwise size={12} weight="bold" />
                            改配并重启
                          </button>
                        )}
                    </div>
                  </div>

                  {/* Conflicting Projects Breakdown */}
                  <div className="divide-y divide-[#F1F5F9]">
                    {cg.bindings.map((b) => {
                      const proj = projectMap.get(b.projectId);
                      const isKeeper = b.plannedAction === 'keep';
                      const isNeedsRestart = b.plannedAction === 'restart-needed';
                      const targetRole: 'frontend' | 'backend' =
                        b.role === 'backend' ? 'backend' : 'frontend';

                      return (
                        <div
                          key={b.key}
                          className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-[12.5px]"
                        >
                          <div className="flex items-center gap-2.5 min-w-0 flex-1">
                            <span
                              className={`w-2 h-2 rounded-full shrink-0 ${
                                b.managedRunning ? 'bg-emerald-500 animate-pulse' : 'bg-[#CBD5E1]'
                              }`}
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-semibold text-[#111318] truncate">
                                  {b.projectName}
                                </span>
                                <span className="text-[10.5px] font-mono px-1.5 py-0.5 rounded bg-[#F1F5F9] text-[#475569]">
                                  {roleLabel(b.role)}
                                </span>
                                {b.managedRunning ? (
                                  <span className="text-[10.5px] px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-medium">
                                    {b.isExternalLive ? '外部运行中' : '运行中'}
                                    {b.managedPid ? ` · PID ${b.managedPid}` : ''}
                                  </span>
                                ) : (
                                  <span className="text-[10.5px] px-1.5 py-0.5 rounded-full bg-[#F1F5F9] text-[#64748B]">
                                    待机配置 :{b.configuredPort ?? b.port}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            {isKeeper ? (
                              <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-700">
                                建议保留 :{cg.port}
                              </span>
                            ) : isNeedsRestart ? (
                              <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-rose-50 border border-rose-200 text-rose-700">
                                运行中冲突 · 需停止或重启换口
                              </span>
                            ) : (
                              <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-800">
                                将自动改配空闲端口
                              </span>
                            )}

                            {!b.managedRunning ? (
                              <button
                                onClick={() => onReassignSingle(b.projectId, targetRole)}
                                disabled={resolving}
                                className="h-7 px-2.5 rounded-lg border border-[#D8DCE3] bg-white hover:bg-[#EFF4FF] hover:border-[#1D4ED8]/40 text-[#334155] hover:text-[#1D4ED8] text-[11.5px] font-medium inline-flex items-center gap-1 cursor-pointer"
                                title="立即为该项目分配一个空闲端口"
                              >
                                <MagicWand size={11} />
                                单独换空闲口
                              </button>
                            ) : proj && !b.isExternalLive ? (
                              <button
                                onClick={() => onStopProject(proj)}
                                disabled={Boolean(busyTarget && busyTarget.startsWith(proj.id))}
                                className="h-7 px-2.5 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-[11.5px] font-medium inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Stop size={11} weight="fill" />
                                停止
                              </button>
                            ) : null}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Recommended Plan Footer */}
                  <div className="px-4 py-2 bg-[#FAFBFD] border-t border-[#F1F5F9] text-[11.5px] text-[#525866]">
                    <span className="font-semibold text-[#111318]">拟执行方案：</span>
                    {cg.recommendedPlan}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
