import { useState } from 'react';
import {
  ArrowClockwise,
  ArrowSquareOut,
  Browsers,
  Check,
  Copy,
  FolderOpen,
  HardDrives,
  MagicWand,
  PencilSimple,
  Play,
  PlugsConnected,
  Stop,
  Warning,
  X,
} from '@phosphor-icons/react';
import { api } from '../../api';
import type {
  PortMatrix,
  PortNode,
  PortResolveChange,
  PortResolveSkippedLive,
  Project,
} from '../../types';
import { PortConflictPanel } from './PortConflictPanel';

interface PortManagerPanelProps {
  matrix: PortMatrix | null;
  loading: boolean;
  projects: Project[];
  busyTarget: string | null;
  onRefresh: () => void;
  onProjectsChanged: () => Promise<void>;
  onStart: (project: Project, target: 'frontend' | 'backend' | 'combined' | 'all') => void;
  onStop: (project: Project, target: 'frontend' | 'backend' | 'combined' | 'all') => void;
  onOpenInspector: (project: Project, tab?: 'overview' | 'logs' | 'versions' | 'config') => void;
  onCopyText: (text: string, label: string) => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export function PortManagerPanel({
  matrix,
  loading,
  projects,
  busyTarget,
  onRefresh,
  onProjectsChanged,
  onStart,
  onStop,
  onOpenInspector,
  onCopyText,
  onNotify,
}: PortManagerPanelProps) {
  const [selectedPort, setSelectedPort] = useState<number | null>(null);
  const [rowFilter, setRowFilter] = useState<'all' | 'conflict' | 'listening' | 'backend'>('all');
  const [resolving, setResolving] = useState(false);
  const [resolvingPort, setResolvingPort] = useState<number | null>(null);
  const [lastResolveResult, setLastResolveResult] = useState<{
    changes: PortResolveChange[];
    skippedLive: PortResolveSkippedLive[];
  } | null>(null);

  // Inline port editor state: key = `${projectId}:${role}`
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [editingVal, setEditingVal] = useState('');
  const [savingPort, setSavingPort] = useState(false);

  const projectMap = new Map(projects.map((p) => [p.id, p]));

  async function handleResolveConflicts(options?: { port?: number; autoRestartRunning?: boolean }) {
    setResolving(true);
    setResolvingPort(options?.port ?? null);
    try {
      const res = await api.resolvePortConflicts(options);
      await onProjectsChanged();
      const changes = res.changes || [];
      const skippedLive = res.skippedLive || [];
      const liveList = res.liveConflicts || [];
      setLastResolveResult({ changes, skippedLive });

      if (changes.length === 0 && skippedLive.length === 0 && liveList.length === 0) {
        onNotify('当前没有需要解决的端口冲突', 'info');
      } else if (changes.length > 0 && liveList.length === 0) {
        const detail = changes.map((c) => `${c.name} :${c.oldPort}→:${c.newPort}`).join('、');
        onNotify(`已解决 ${changes.length} 处端口冲突（${detail}）`, 'success');
      } else if (changes.length > 0 && liveList.length > 0) {
        onNotify(`已重分配 ${changes.length} 个端口；另有 ${liveList.length} 处正在运行中的冲突需重启切换`, 'success');
      } else {
        const desc = liveList.map((c) => `:${c.port}（${c.projects.join(' / ')}）`).join('、');
        onNotify(`仍有 ${liveList.length} 处运行中进程共用 ${desc}，请点击「改配并重启」或停止其中一个`, 'info');
      }
      setSelectedPort(null);
    } catch (err: any) {
      onNotify(err.message || '自动解决冲突失败', 'error');
    } finally {
      setResolving(false);
      setResolvingPort(null);
    }
  }

  async function handleSuggestAndApply(projectId: string, role: 'frontend' | 'backend') {
    setSavingPort(true);
    try {
      const { port } = await api.suggestFreePort(role);
      await api.updateProjectPorts(
        projectId,
        role === 'frontend' ? { frontendPort: port } : { backendPort: port }
      );
      await onProjectsChanged();
      onNotify(`已分配空闲${role === 'frontend' ? '前端' : '后端'}端口 :${port}`, 'success');
    } catch (err: any) {
      onNotify(err.message || '分配空闲端口失败', 'error');
    } finally {
      setSavingPort(false);
    }
  }

  async function handleSaveInlinePort(projectId: string, role: 'frontend' | 'backend') {
    const trimmed = editingVal.trim();
    const num = trimmed ? Number(trimmed) : null;
    if (trimmed && (Number.isNaN(num) || !num || num < 1024 || num > 65535)) {
      onNotify('请输入 1024 - 65535 之间的合法端口号', 'error');
      return;
    }
    setSavingPort(true);
    try {
      await api.updateProjectPorts(
        projectId,
        role === 'frontend' ? { frontendPort: num } : { backendPort: num }
      );
      await onProjectsChanged();
      setEditingKey(null);
      onNotify(`已更新${role === 'frontend' ? '前端' : '后端'}端口${num ? `为 :${num}` : ''}`, 'success');
    } catch (err: any) {
      onNotify(err.message || '更新端口失败', 'error');
    } finally {
      setSavingPort(false);
    }
  }

  if (!matrix) {
    return (
      <div className="bg-white rounded-2xl border border-[#E4E7EC] p-12 text-center text-[#64748B]">
        正在探测本地端口占用与地址映射...
      </div>
    );
  }

  const feNodes = matrix.portNodes.filter(
    (n) => n.status !== 'system' && n.roles.includes('frontend') && !n.roles.includes('backend')
  );
  const beNodes = matrix.portNodes.filter(
    (n) =>
      n.status !== 'system' &&
      (n.roles.includes('backend') || n.roles.includes('fullstack-single'))
  );
  const hubNode = matrix.portNodes.find((n) => n.status === 'system');

  const filteredRows = matrix.projectRows.filter((row) => {
    if (selectedPort !== null) {
      const matchesPort =
        row.frontend.port === selectedPort ||
        row.backend.port === selectedPort;
      if (!matchesPort) return false;
    }
    if (rowFilter === 'conflict') return row.frontend.conflict || row.backend.conflict;
    if (rowFilter === 'listening') return row.frontend.listening || row.backend.listening;
    if (rowFilter === 'backend') return row.backend.enabled;
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Top Header & Summary Strip */}
      <div className="bg-white rounded-2xl border border-[#E4E7EC] p-6 bg-arch-grid shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#EFF4FF] text-[#1D4ED8] text-[11.5px] font-medium mb-2">
              <PlugsConnected size={13} weight="fill" />
              实时 TCP 端口探测 & 地址映射台
            </div>
            <h1 className="text-[22px] font-bold tracking-tight text-[#111318]">
              前后端端口与项目地址可视化管理
            </h1>
            <p className="text-[13.5px] text-[#525866] mt-1">
              一眼看清所有项目的前端访问 URL、后端 API 地址与本地路径；实时检测端口冲突与系统占用，支持在线改端口并自动注入启动参数。
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {matrix.summary.conflictPorts > 0 && (
              <button
                onClick={() => handleResolveConflicts()}
                disabled={resolving}
                className="h-10 px-4 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-[13px] font-semibold inline-flex items-center gap-1.5 shadow-xs transition-all active:scale-[0.98] cursor-pointer whitespace-nowrap disabled:opacity-60"
              >
                <MagicWand size={16} weight="bold" />
                {resolving
                  ? '分配中...'
                  : `一键解决 ${matrix.summary.conflictPorts} 处冲突`}
              </button>
            )}
            <button
              onClick={onRefresh}
              disabled={loading}
              className="h-10 px-4 rounded-xl bg-white hover:bg-[#F9FAFB] border border-[#D8DCE3] text-[#111318] text-[13px] font-medium inline-flex items-center gap-1.5 transition-all active:scale-[0.98] cursor-pointer whitespace-nowrap"
            >
              <ArrowClockwise size={15} weight="bold" className={loading ? 'animate-spin' : ''} />
              刷新探测
            </button>
          </div>
        </div>

        {/* Metrics Bar */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-5">
          <MetricTile label="已登记端口" value={matrix.summary.totalPorts} unit="PORTS" />
          <MetricTile
            label="活跃监听中"
            value={matrix.summary.activeListening}
            unit="LIVE"
            tone={matrix.summary.activeListening > 0 ? 'emerald' : 'neutral'}
          />
          <MetricTile
            label="端口冲突组"
            value={matrix.summary.conflictPorts}
            unit="CONFLICT"
            tone={matrix.summary.conflictPorts > 0 ? 'amber' : 'neutral'}
            onClick={
              matrix.summary.conflictPorts > 0
                ? () => {
                    setSelectedPort(null);
                    setRowFilter('conflict');
                  }
                : undefined
            }
          />
          <MetricTile
            label="外部进程占用"
            value={matrix.summary.externalOccupied}
            unit="EXTERNAL"
            tone={matrix.summary.externalOccupied > 0 ? 'rose' : 'neutral'}
          />
        </div>
      </div>

      {/* Dedicated Conflict Diagnosis & One-Click Resolution Center */}
      <PortConflictPanel
        conflicts={matrix.conflicts || []}
        resolving={resolving}
        resolvingPort={resolvingPort}
        lastResult={lastResolveResult}
        projectMap={projectMap}
        busyTarget={busyTarget}
        onDismissResult={() => setLastResolveResult(null)}
        onResolveAll={(autoRestartRunning) => handleResolveConflicts({ autoRestartRunning })}
        onResolvePort={(port, autoRestartRunning) =>
          handleResolveConflicts({ port, autoRestartRunning })
        }
        onReassignSingle={(projectId, role) => handleSuggestAndApply(projectId, role)}
        onStopProject={(proj) => onStop(proj, 'all')}
        onFocusPort={(port) => {
          setSelectedPort(port);
          setRowFilter('all');
        }}
      />

      {/* Visual Port Topology Map */}
      <div className="bg-white rounded-2xl border border-[#E4E7EC] p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-[15px] font-bold text-[#111318]">端口占用可视化拓扑</h2>
            <p className="text-[12px] text-[#64748B]">
              点击任意端口节点可筛选下方对应项目，快速排查重口与占用情况
            </p>
          </div>
          {/* Legend */}
          <div className="flex flex-wrap items-center gap-3.5 text-[11.5px] text-[#525866]">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              运行监听中
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-amber-500" />
              多项目冲突
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-rose-500" />
              外部进程占用
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#CBD5E1]" />
              已分配待机
            </span>
          </div>
        </div>

        {/* Lanes Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Frontend Port Pool */}
          <div className="rounded-2xl border border-[#EAECF0] bg-[#FAFBFD] p-4">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Browsers size={16} className="text-[#1D4ED8]" weight="duotone" />
                <span className="text-[13px] font-semibold text-[#111318]">前端开发端口池</span>
              </div>
              <span className="text-[11px] font-mono text-[#868C98]">
                {feNodes.length} 个端口
              </span>
            </div>
            {feNodes.length === 0 ? (
              <div className="text-[12px] text-[#94A3B8] py-4 text-center">暂无独立前端端口</div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {feNodes.map((node) => (
                  <PortNodeCard
                    key={node.port}
                    node={node}
                    selected={selectedPort === node.port}
                    onClick={() =>
                      setSelectedPort(selectedPort === node.port ? null : node.port)
                    }
                  />
                ))}
              </div>
            )}
          </div>

          {/* Backend / Fullstack Port Pool */}
          <div className="rounded-2xl border border-[#EAECF0] bg-[#FAFBFD] p-4">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <HardDrives size={16} className="text-emerald-700" weight="duotone" />
                <span className="text-[13px] font-semibold text-[#111318]">
                  后端 / 服务端口池
                </span>
              </div>
              <span className="text-[11px] font-mono text-[#868C98]">
                {beNodes.length} 个端口
              </span>
            </div>
            {beNodes.length === 0 ? (
              <div className="text-[12px] text-[#94A3B8] py-4 text-center">暂无后端服务端口</div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {beNodes.map((node) => (
                  <PortNodeCard
                    key={node.port}
                    node={node}
                    selected={selectedPort === node.port}
                    onClick={() =>
                      setSelectedPort(selectedPort === node.port ? null : node.port)
                    }
                  />
                ))}
              </div>
            )}
          </div>
        </div>

        {/* System Hub Node */}
        {hubNode && (
          <div className="rounded-xl border border-[#E4E7EC] bg-[#F8FAFC] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[12px]">
            <div className="flex items-center gap-2.5">
              <span className="w-2 h-2 rounded-full bg-[#1D4ED8]" />
              <span className="font-mono font-semibold text-[#111318]">:{hubNode.port}</span>
              <span className="text-[#475569]">
                Portdeck 控制台与静态前端内置代理（托管所有静态 HTML 项目{' '}
                <code className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-white border border-[#E4E7EC] text-[#1D4ED8]">
                  /preview/:id/*
                </code>
                ）
              </span>
            </div>
            <span className="font-mono text-[11px] text-[#64748B]">
              http://localhost:{hubNode.port}
            </span>
          </div>
        )}
      </div>

      {/* Project Address & Port Detail Matrix */}
      <div className="bg-white rounded-2xl border border-[#E4E7EC] overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <div className="px-5 py-3.5 border-b border-[#EEF0F4] bg-[#FAFBFD] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <h2 className="text-[14px] font-bold text-[#111318]">
              项目地址与端口分配明细 ({filteredRows.length})
            </h2>
            {selectedPort !== null && (
              <button
                onClick={() => setSelectedPort(null)}
                className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#EFF4FF] text-[#1D4ED8] text-[12px] font-mono font-medium cursor-pointer"
              >
                端口 :{selectedPort}
                <X size={12} weight="bold" />
              </button>
            )}
          </div>

          <div className="flex items-center bg-[#EEF0F4] p-0.5 rounded-lg">
            {[
              { id: 'all', label: '全部项目' },
              { id: 'conflict', label: '仅看冲突' },
              { id: 'backend', label: '含后端服务' },
              { id: 'listening', label: '活跃可访问' },
            ].map((f) => (
              <button
                key={f.id}
                onClick={() => setRowFilter(f.id as any)}
                className={`px-2.5 py-1 rounded-md text-[12px] font-medium transition-all cursor-pointer ${
                  rowFilter === f.id
                    ? 'bg-white text-[#111318] shadow-xs'
                    : 'text-[#64748B] hover:text-[#111318]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        <div className="divide-y divide-[#EEF0F4]">
          {filteredRows.length === 0 ? (
            <div className="py-12 text-center text-[13px] text-[#868C98]">
              当前筛选条件下没有匹配的项目。
            </div>
          ) : (
            filteredRows.map((row) => {
              const proj = projectMap.get(row.projectId);
              const feKey = `${row.projectId}:frontend`;
              const beKey = `${row.projectId}:backend`;
              const isAnyRunning = proj?.runtime.anyRunning || false;

              return (
                <div
                  key={row.projectId}
                  className="px-5 py-3.5 hover:bg-[#FAFBFD] transition-colors grid grid-cols-1 lg:grid-cols-12 gap-4 items-center"
                >
                  {/* Column 1: Project Name & Local Path */}
                  <div className="lg:col-span-4 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <button
                        onClick={() => proj && onOpenInspector(proj, 'overview')}
                        className="font-semibold text-[14px] text-[#111318] hover:text-[#1D4ED8] truncate text-left cursor-pointer"
                      >
                        {row.name}
                      </button>
                      <span className="px-1.5 py-0.5 rounded bg-[#F4F5F7] text-[#64748B] text-[10.5px] font-mono shrink-0">
                        v{row.version}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 text-[11.5px] font-mono text-[#64748B]">
                      <FolderOpen size={13} className="shrink-0 text-[#94A3B8]" />
                      <span className="truncate" title={row.path}>
                        {row.path}
                      </span>
                      <button
                        onClick={() => onCopyText(row.path, '本地路径')}
                        title="复制本地路径"
                        className="p-1 rounded hover:bg-[#EEF0F4] text-[#94A3B8] hover:text-[#111318] shrink-0 cursor-pointer"
                      >
                        <Copy size={12} />
                      </button>
                      <button
                        onClick={() => api.openFolder(row.path)}
                        title="在资源管理器中打开"
                        className="p-1 rounded hover:bg-[#EEF0F4] text-[#94A3B8] hover:text-[#1D4ED8] shrink-0 cursor-pointer"
                      >
                        <ArrowSquareOut size={12} />
                      </button>
                    </div>
                  </div>

                  {/* Column 2: Frontend Address & Port */}
                  <div className="lg:col-span-3 min-w-0">
                    <div className="text-[10.5px] font-medium text-[#868C98] mb-1">
                      前端地址与端口
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {/* Port Pill / Inline Editor */}
                      {editingKey === feKey ? (
                        <div className="inline-flex items-center gap-1">
                          <input
                            type="number"
                            autoFocus
                            value={editingVal}
                            onChange={(e) => setEditingVal(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') handleSaveInlinePort(row.projectId, 'frontend');
                              if (e.key === 'Escape') setEditingKey(null);
                            }}
                            className="w-20 h-7 px-2 rounded-lg border border-[#1D4ED8] text-[12px] font-mono focus:outline-none"
                          />
                          <button
                            disabled={savingPort}
                            onClick={() => handleSaveInlinePort(row.projectId, 'frontend')}
                            className="p-1 rounded-md bg-[#1D4ED8] text-white cursor-pointer"
                          >
                            <Check size={12} weight="bold" />
                          </button>
                          <button
                            onClick={() => setEditingKey(null)}
                            className="p-1 rounded-md bg-[#EEF0F4] text-[#475569] cursor-pointer"
                          >
                            <X size={12} weight="bold" />
                          </button>
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-1">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11.5px] font-mono font-medium border ${
                              row.frontend.conflict
                                ? 'bg-amber-50 border-amber-300 text-amber-800'
                                : row.frontend.listening
                                ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                                : 'bg-[#F4F5F7] border-[#E4E7EC] text-[#475569]'
                            }`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                row.frontend.conflict
                                  ? 'bg-amber-500'
                                  : row.frontend.listening
                                  ? 'bg-emerald-500'
                                  : 'bg-[#94A3B8]'
                              }`}
                            />
                            {row.frontend.port ? `:${row.frontend.port}` : '无端口'}
                          </span>
                          {row.frontend.editablePort && (
                            <>
                              <button
                                onClick={() => {
                                  setEditingKey(feKey);
                                  setEditingVal(row.frontend.port ? String(row.frontend.port) : '');
                                }}
                                title="修改前端端口"
                                className="p-1 rounded-md text-[#94A3B8] hover:text-[#1D4ED8] hover:bg-[#EFF4FF] cursor-pointer"
                              >
                                <PencilSimple size={12} />
                              </button>
                              <button
                                onClick={() => handleSuggestAndApply(row.projectId, 'frontend')}
                                title="自动分配空闲前端端口"
                                className="p-1 rounded-md text-[#94A3B8] hover:text-[#1D4ED8] hover:bg-[#EFF4FF] cursor-pointer"
                              >
                                <MagicWand size={12} />
                              </button>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                    {row.frontend.url && (
                      <div className="flex items-center gap-1 mt-1 text-[11.5px] font-mono text-[#475569]">
                        <a
                          href={row.frontend.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="truncate hover:text-[#1D4ED8] hover:underline"
                          title={row.frontend.url}
                        >
                          {row.frontend.url.replace(/^https?:\/\//, '')}
                        </a>
                        <button
                          onClick={() => onCopyText(row.frontend.url, '前端地址')}
                          className="p-0.5 text-[#94A3B8] hover:text-[#111318] shrink-0 cursor-pointer"
                          title="复制前端地址"
                        >
                          <Copy size={11} />
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Column 3: Backend Address & Port */}
                  <div className="lg:col-span-3 min-w-0">
                    <div className="text-[10.5px] font-medium text-[#868C98] mb-1">
                      后端接口与端口
                    </div>
                    {row.backend.enabled ? (
                      <>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {editingKey === beKey ? (
                            <div className="inline-flex items-center gap-1">
                              <input
                                type="number"
                                autoFocus
                                value={editingVal}
                                onChange={(e) => setEditingVal(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') handleSaveInlinePort(row.projectId, 'backend');
                                  if (e.key === 'Escape') setEditingKey(null);
                                }}
                                className="w-20 h-7 px-2 rounded-lg border border-emerald-600 text-[12px] font-mono focus:outline-none"
                              />
                              <button
                                disabled={savingPort}
                                onClick={() => handleSaveInlinePort(row.projectId, 'backend')}
                                className="p-1 rounded-md bg-emerald-600 text-white cursor-pointer"
                              >
                                <Check size={12} weight="bold" />
                              </button>
                              <button
                                onClick={() => setEditingKey(null)}
                                className="p-1 rounded-md bg-[#EEF0F4] text-[#475569] cursor-pointer"
                              >
                                <X size={12} weight="bold" />
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1">
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11.5px] font-mono font-medium border ${
                                  row.backend.conflict
                                    ? 'bg-amber-50 border-amber-300 text-amber-800'
                                    : row.backend.listening
                                    ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                                    : 'bg-[#F4F5F7] border-[#E4E7EC] text-[#475569]'
                                }`}
                              >
                                <span
                                  className={`w-1.5 h-1.5 rounded-full ${
                                    row.backend.conflict
                                      ? 'bg-amber-500'
                                      : row.backend.listening
                                      ? 'bg-emerald-500 animate-pulse'
                                      : 'bg-[#94A3B8]'
                                  }`}
                                />
                                {row.backend.port ? `:${row.backend.port}` : '动态'}
                              </span>
                              <button
                                onClick={() => {
                                  setEditingKey(beKey);
                                  setEditingVal(row.backend.port ? String(row.backend.port) : '');
                                }}
                                title="修改后端端口"
                                className="p-1 rounded-md text-[#94A3B8] hover:text-emerald-700 hover:bg-emerald-50 cursor-pointer"
                              >
                                <PencilSimple size={12} />
                              </button>
                              <button
                                onClick={() => handleSuggestAndApply(row.projectId, 'backend')}
                                title="自动分配空闲后端端口"
                                className="p-1 rounded-md text-[#94A3B8] hover:text-emerald-700 hover:bg-emerald-50 cursor-pointer"
                              >
                                <MagicWand size={12} />
                              </button>
                            </div>
                          )}
                        </div>
                        {row.backend.url && (
                          <div className="flex items-center gap-1 mt-1 text-[11.5px] font-mono text-[#475569]">
                            <a
                              href={row.backend.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="truncate hover:text-emerald-700 hover:underline"
                              title={row.backend.url}
                            >
                              {row.backend.url.replace(/^https?:\/\//, '')}
                            </a>
                            <button
                              onClick={() => onCopyText(row.backend.url, '后端地址')}
                              className="p-0.5 text-[#94A3B8] hover:text-[#111318] shrink-0 cursor-pointer"
                              title="复制后端地址"
                            >
                              <Copy size={11} />
                            </button>
                          </div>
                        )}
                      </>
                    ) : (
                      <span className="text-[12px] text-[#94A3B8]">纯前端 / 无独立后端</span>
                    )}
                  </div>

                  {/* Column 4: Quick Start / Stop Controls */}
                  <div className="lg:col-span-2 flex items-center lg:justify-end gap-1.5">
                    {proj && (proj.combinedCommand || proj.backend.command || proj.frontend.command) ? (
                      isAnyRunning ? (
                        <button
                          onClick={() => onStop(proj, 'all')}
                          disabled={Boolean(busyTarget && busyTarget.startsWith(proj.id))}
                          className="h-8 px-3 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-[12px] font-medium inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                        >
                          <Stop size={12} weight="fill" />
                          停止
                        </button>
                      ) : (
                        <button
                          onClick={() =>
                            onStart(
                              proj,
                              proj.combinedCommand
                                ? 'combined'
                                : proj.backend.enabled && proj.backend.command
                                ? 'backend'
                                : 'frontend'
                            )
                          }
                          disabled={Boolean(busyTarget && busyTarget.startsWith(proj.id))}
                          className="h-8 px-3 rounded-xl bg-[#111318] hover:bg-[#1F242D] text-white text-[12px] font-medium inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                        >
                          <Play size={12} weight="fill" />
                          启动
                        </button>
                      )
                    ) : null}

                    {row.frontend.url && (
                      <button
                        onClick={() =>
                          window.open(row.frontend.url, '_blank', 'noopener,noreferrer')
                        }
                        title="新标签访问前端地址"
                        className="h-8 px-2.5 rounded-xl bg-white hover:bg-[#EFF4FF] border border-[#D8DCE3] hover:border-[#1D4ED8]/40 text-[#334155] hover:text-[#1D4ED8] text-[12px] font-medium inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                      >
                        <ArrowSquareOut size={13} weight="bold" />
                        访问
                      </button>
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

function MetricTile({
  label,
  value,
  unit,
  tone = 'neutral',
  onClick,
}: {
  label: string;
  value: number;
  unit: string;
  tone?: 'neutral' | 'emerald' | 'amber' | 'rose';
  onClick?: () => void;
}) {
  const valueColor =
    tone === 'emerald'
      ? 'text-emerald-600'
      : tone === 'amber'
      ? 'text-amber-600'
      : tone === 'rose'
      ? 'text-rose-600'
      : 'text-[#111318]';

  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      onClick={onClick}
      className={`text-left rounded-xl bg-white border px-4 py-3 transition ${
        onClick
          ? 'border-amber-300 bg-amber-50/35 hover:bg-amber-50/70 cursor-pointer'
          : 'border-[#E4E7EC]'
      }`}
    >
      <div className="flex items-center justify-between text-[11px] text-[#868C98]">
        <span>{label}</span>
        <span className="font-mono text-[10px]">{unit}</span>
      </div>
      <div className={`text-[22px] font-bold font-mono leading-tight mt-1 ${valueColor}`}>
        {value}
      </div>
    </Tag>
  );
}

function PortNodeCard({
  node,
  selected,
  onClick,
}: {
  node: PortNode;
  selected: boolean;
  onClick: () => void;
}) {
  const anyRunning = node.bindings.some((b) => b.managedRunning);
  // Conflict MUST always take visual precedence so conflicted ports are never hidden behind green!
  const statusStyles = node.hasConflict
    ? 'border-amber-400 bg-amber-50/70 shadow-[0_1px_4px_rgba(217,119,6,0.12)]'
    : node.status === 'managed-live' || anyRunning
    ? 'border-emerald-300 bg-emerald-50/40'
    : node.isExternalOccupied
    ? 'border-rose-300 bg-rose-50/40'
    : 'border-[#E4E7EC] bg-white hover:border-[#CBD5E1]';

  return (
    <button
      onClick={onClick}
      className={`text-left rounded-xl border p-3 transition-all cursor-pointer ${statusStyles} ${
        selected ? 'ring-2 ring-[#1D4ED8] border-[#1D4ED8]' : ''
      }`}
    >
      <div className="flex items-center justify-between gap-1.5 mb-1.5">
        <span className="font-mono font-bold text-[15px] text-[#111318]">:{node.port}</span>
        <div className="flex items-center gap-1 shrink-0">
          {node.hasConflict && (
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-amber-200/80 text-amber-950 text-[10px] font-semibold">
              <Warning size={10} weight="fill" />
              冲突 ×{node.bindings.length}
            </span>
          )}
          {anyRunning ? (
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-medium">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              运行中
            </span>
          ) : !node.hasConflict && node.isExternalOccupied ? (
            <span className="px-1.5 py-0.5 rounded-full bg-rose-100 text-rose-700 text-[10px] font-mono">
              外部占用{node.externalPid ? ` PID ${node.externalPid}` : ''}
            </span>
          ) : !node.hasConflict ? (
            <span className="px-1.5 py-0.5 rounded-full bg-[#F1F5F9] text-[#64748B] text-[10px]">
              待机
            </span>
          ) : null}
        </div>
      </div>

      <div className="space-y-0.5">
        {node.bindings.slice(0, 3).map((b) => (
          <div key={b.key} className="flex items-center gap-1.5 text-[11.5px] text-[#475569] min-w-0">
            <span
              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                b.managedRunning ? 'bg-emerald-500' : 'bg-[#CBD5E1]'
              }`}
              title={b.managedRunning ? '运行中' : '待机'}
            />
            <span className="truncate">{b.projectName}</span>
          </div>
        ))}
        {node.bindings.length > 3 && (
          <div className="text-[10.5px] text-[#94A3B8]">
            等 {node.bindings.length} 个项目...
          </div>
        )}
      </div>
    </button>
  );
}
