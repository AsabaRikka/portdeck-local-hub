import { useState } from 'react';
import { ArrowClockwise, MagicWand, PlugsConnected, X } from '@phosphor-icons/react';
import { api } from '../../api';
import type {
  PortMatrix,
  PortResolveChange,
  PortResolveSkippedLive,
  Project,
} from '../../types';
import { PortConflictPanel } from './PortConflictPanel';
import { MetricTile, PortTopologyMap } from './PortTopologyMap';
import { PortProjectRow } from './PortProjectRow';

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
    if (selectedPort !== null && row.frontend.port !== selectedPort && row.backend.port !== selectedPort) {
      return false;
    }
    if (rowFilter === 'conflict') return row.frontend.conflict || row.backend.conflict;
    if (rowFilter === 'listening') return row.frontend.listening || row.backend.listening;
    if (rowFilter === 'backend') return row.backend.enabled;
    return true;
  });

  return (
    <div className="space-y-6">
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
                {resolving ? '分配中...' : `一键解决 ${matrix.summary.conflictPorts} 处冲突`}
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

      <PortTopologyMap
        feNodes={feNodes}
        beNodes={beNodes}
        hubNode={hubNode}
        selectedPort={selectedPort}
        onSelectPort={setSelectedPort}
      />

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
            filteredRows.map((row) => (
              <PortProjectRow
                key={row.projectId}
                row={row}
                project={projectMap.get(row.projectId)}
                busyTarget={busyTarget}
                editingKey={editingKey}
                editingVal={editingVal}
                savingPort={savingPort}
                onStartEdit={(key, initialVal) => {
                  setEditingKey(key);
                  setEditingVal(initialVal);
                }}
                onChangeEditVal={setEditingVal}
                onCancelEdit={() => setEditingKey(null)}
                onSaveInlinePort={handleSaveInlinePort}
                onSuggestAndApply={handleSuggestAndApply}
                onOpenInspector={onOpenInspector}
                onStart={onStart}
                onStop={onStop}
                onCopyText={onCopyText}
              />
            ))
          )}
        </div>
      </div>
    </div>
  );
}
