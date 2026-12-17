import {
  ArrowClockwise,
  ArrowRight,
  ArrowSquareOut,
  FolderOpen,
  Heartbeat,
  Plus,
  Scan,
  Sparkle,
  Stop,
  Terminal,
} from '@phosphor-icons/react';
import { api, formatRelativeTime } from '../../api';
import type { GitOverviewItem, PortMatrix, Project, ScanRoot, UnmatchedProcess } from '../../types';
import type { NavView } from '../layout/Sidebar';
import type { DrawerTab } from './ProjectDrawer';
import { ProjectCard } from './ProjectCard';

interface ProjectLaunchpadViewProps {
  activeView: NavView;
  loading: boolean;
  projects: Project[];
  filteredProjects: Project[];
  runningCount: number;
  backendCapableCount: number;
  portMatrix: PortMatrix | null;
  lastScanAt: string | null;
  refreshingLive: boolean;
  scanRoots: ScanRoot[];
  unmatchedProcesses: UnmatchedProcess[];
  gitSummaryById: Map<string, GitOverviewItem>;
  conflictPorts: Set<number>;
  busyTarget: string | null;
  onRefreshLive: () => Promise<void>;
  onSelectView: (view: NavView) => void;
  onOpenScannerForRoot: (rootPath?: string) => void;
  onOpenAddModal: () => void;
  onOpenInspector: (project: Project, tab?: DrawerTab) => void;
  onOpenBranding: (project: Project) => void;
  onToggleLanShare: (project: Project) => void;
  onToggleAutoStart: (project: Project) => void;
  onTogglePin: (project: Project) => void;
  onTrash: (project: Project) => void;
  onStart: (project: Project, target: 'frontend' | 'backend' | 'combined' | 'all') => void;
  onStop: (project: Project, target: 'frontend' | 'backend' | 'combined' | 'all') => void;
  onOpenPreview: (project: Project, url: string) => void;
  onOpenFolder: (project: Project) => void;
  onCopyText: (text: string, label: string) => void;
  onNotify: (text: string, type?: 'success' | 'error' | 'info') => void;
}

export function ProjectLaunchpadView({
  activeView,
  loading,
  projects,
  filteredProjects,
  runningCount,
  backendCapableCount,
  portMatrix,
  lastScanAt,
  refreshingLive,
  scanRoots,
  unmatchedProcesses,
  gitSummaryById,
  conflictPorts,
  busyTarget,
  onRefreshLive,
  onSelectView,
  onOpenScannerForRoot,
  onOpenAddModal,
  onOpenInspector,
  onOpenBranding,
  onToggleLanShare,
  onToggleAutoStart,
  onTogglePin,
  onTrash,
  onStart,
  onStop,
  onOpenPreview,
  onOpenFolder,
  onCopyText,
  onNotify,
}: ProjectLaunchpadViewProps) {
  if (loading) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        {[1, 2, 3, 4, 5, 6].map((i) => (
          <div
            key={i}
            className="h-[220px] rounded-2xl bg-white border border-[#E4E7EC] animate-pulse"
          />
        ))}
      </div>
    );
  }

  if (projects.length === 0) {
    return (
      <div className="bg-white rounded-3xl border border-[#E4E7EC] p-8 md:p-12 bg-arch-grid shadow-[0_2px_12px_rgba(15,23,42,0.04)] max-w-4xl mx-auto mt-6">
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EFF4FF] text-[#1D4ED8] text-[12px] font-medium mb-4">
          <Sparkle size={14} weight="fill" />
          本地 Web 项目中枢已就绪
        </div>
        <h1 className="text-3xl md:text-4xl font-bold tracking-tight text-[#111318] leading-tight mb-3">
          把你的所有 Agent Web 项目，
          <br />
          收进一座秩序井然的控制台
        </h1>
        <p className="text-[15px] text-[#525866] leading-relaxed max-w-xl mb-8">
          自动扫描本地 Agent 工程目录，一键识别前端页面、Vite/React 工程与 Python/Node 后端服务；支持一键启停、实时终端日志、内嵌预览和版本迭代记录。
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={() => onOpenScannerForRoot(scanRoots[0]?.path)}
            className="h-11 px-6 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[14px] font-semibold inline-flex items-center gap-2 shadow-sm transition-all active:scale-[0.98] cursor-pointer"
          >
            <Scan size={18} weight="bold" />
            一键扫描 {scanRoots[0]?.label || 'Agent 目录'}
            <ArrowRight size={16} weight="bold" />
          </button>
          <button
            onClick={onOpenAddModal}
            className="h-11 px-5 rounded-xl bg-white hover:bg-[#F9FAFB] border border-[#D8DCE3] text-[#111318] text-[14px] font-medium inline-flex items-center gap-2 transition-all active:scale-[0.98] cursor-pointer"
          >
            <Plus size={16} weight="bold" />
            手动添加单个项目
          </button>
        </div>
        {scanRoots[0]?.path && (
          <div className="mt-8 pt-6 border-t border-[#EEF0F4] flex items-center gap-2 text-[12px] font-mono text-[#64748B]">
            <FolderOpen size={15} className="text-[#1D4ED8]" />
            <span>已自动定位默认工作区：</span>
            <span className="text-[#111318] font-medium">{scanRoots[0].path}</span>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-[#E4E7EC]">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-[22px] font-bold tracking-tight text-[#111318]">
              {activeView === 'running'
                ? '运行中服务'
                : activeView === 'pinned'
                ? '置顶收藏项目'
                : '项目控制台'}
            </h1>
            {activeView === 'running' && (
              <button
                onClick={onRefreshLive}
                disabled={refreshingLive}
                className="h-8 px-3 rounded-xl bg-white hover:bg-[#F9FAFB] border border-[#D8DCE3] text-[#111318] text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowClockwise
                  size={13}
                  weight="bold"
                  className={refreshingLive ? 'animate-spin' : ''}
                />
                刷新探测
              </button>
            )}
          </div>
          <p className="text-[13px] text-[#64748B] mt-0.5">
            {activeView === 'running'
              ? '自动识别 Portdeck 启动与外部终端/Agent 启动的实时监听服务，每 6 秒自动同步'
              : '统一预览前端界面、一键拉起本地后端进程、追踪每个项目的版本演进'}
          </p>
        </div>

        <div className="flex items-center divide-x divide-[#E4E7EC] bg-white rounded-2xl border border-[#E4E7EC] px-2 py-2 shadow-2xs">
          <TelemetryItem label="已收录" value={String(projects.length)} />
          <TelemetryItem
            label="运行中"
            value={String(runningCount)}
            accent={runningCount > 0 ? 'emerald' : undefined}
            onClick={() => onSelectView(activeView === 'running' ? 'all' : 'running')}
          />
          <TelemetryItem label="含后端" value={String(backendCapableCount)} />
          <TelemetryItem
            label="端口冲突"
            value={String(portMatrix?.summary.conflictPorts || 0)}
            accent={(portMatrix?.summary.conflictPorts || 0) > 0 ? 'amber' : undefined}
            onClick={() => onSelectView('ports')}
          />
          <TelemetryItem label="上次扫描" value={formatRelativeTime(lastScanAt)} mono={false} />
        </div>
      </div>

      {filteredProjects.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#E4E7EC] py-16 text-center">
          <Heartbeat size={28} className="mx-auto text-[#94A3B8] mb-2" />
          <div className="text-[14.5px] font-medium text-[#111318]">当前视图下没有匹配的项目</div>
          <p className="text-[13px] text-[#64748B] mt-1">
            可以切换筛选条件，或者点击右上角「扫描目录」发现更多 Agent 项目。
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filteredProjects.map((project) => (
            <ProjectCard
              key={project.id}
              project={project}
              gitSummary={gitSummaryById.get(project.id)}
              conflictPorts={conflictPorts}
              busyTarget={busyTarget}
              onOpenInspector={onOpenInspector}
              onOpenBranding={onOpenBranding}
              onOpenPortManager={() => onSelectView('ports')}
              onToggleLanShare={onToggleLanShare}
              onToggleAutoStart={onToggleAutoStart}
              onTogglePin={onTogglePin}
              onTrash={onTrash}
              onStart={onStart}
              onStop={onStop}
              onOpenPreview={onOpenPreview}
              onOpenFolder={onOpenFolder}
              onCopyText={onCopyText}
            />
          ))}
        </div>
      )}

      {activeView === 'running' && unmatchedProcesses.length > 0 && (
        <section className="bg-white rounded-2xl border border-[#E4E7EC] overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.04)] mt-6">
          <div className="px-5 py-3.5 bg-[#FAFBFD] border-b border-[#EEF0F4] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Terminal size={16} className="text-[#475569]" />
              <span className="text-[13.5px] font-bold text-[#111318]">
                本机其他运行中的 Web / 开发进程 ({unmatchedProcesses.length})
              </span>
            </div>
            <span className="text-[11.5px] text-[#868C98]">未匹配到已收录项目的本机监听进程</span>
          </div>
          <div className="divide-y divide-[#EEF0F4]">
            {unmatchedProcesses.map((proc) => (
              <div
                key={proc.pid}
                className="px-5 py-3 flex flex-wrap items-center justify-between gap-3 hover:bg-[#FAFBFD]"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 mb-0.5">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-mono font-semibold">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                      {proc.ports.map((p) => `:${p}`).join(', ')}
                    </span>
                    <span className="text-[12.5px] font-semibold text-[#111318] font-mono">
                      {proc.name}
                    </span>
                    <span className="text-[11px] font-mono text-[#868C98]">PID {proc.pid}</span>
                  </div>
                  <div
                    className="text-[11.5px] font-mono text-[#64748B] truncate"
                    title={proc.commandLine}
                  >
                    {proc.commandLine || '(无命令行参数)'}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    onClick={() => window.open(proc.url, '_blank', 'noopener,noreferrer')}
                    className="h-8 px-3 rounded-xl bg-white hover:bg-[#EFF4FF] border border-[#D8DCE3] text-[#334155] hover:text-[#1D4ED8] text-[12px] font-medium inline-flex items-center gap-1 cursor-pointer"
                  >
                    <ArrowSquareOut size={13} weight="bold" />
                    打开
                  </button>
                  <button
                    onClick={async () => {
                      if (!window.confirm(`确认结束外部进程 ${proc.name} (PID ${proc.pid}) 吗？`)) return;
                      try {
                        await api.killExternalPid(proc.pid);
                        onNotify(`已结束进程 PID ${proc.pid}`, 'info');
                        await onRefreshLive();
                      } catch (err: any) {
                        onNotify(err.message || '结束进程失败', 'error');
                      }
                    }}
                    className="h-8 px-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-[12px] font-medium inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Stop size={12} weight="fill" />
                    停止
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function TelemetryItem({
  label,
  value,
  accent,
  mono = true,
  onClick,
}: {
  label: string;
  value: string;
  accent?: 'emerald' | 'amber';
  mono?: boolean;
  onClick?: () => void;
}) {
  return (
    <div onClick={onClick} className={`px-4 py-0.5 ${onClick ? 'cursor-pointer hover:opacity-80' : ''}`}>
      <div className="text-[11px] text-[#868C98] leading-tight">{label}</div>
      <div
        className={`text-[15px] font-bold leading-tight mt-0.5 ${mono ? 'font-mono' : ''} ${
          accent === 'emerald'
            ? 'text-emerald-600'
            : accent === 'amber'
            ? 'text-amber-600'
            : 'text-[#111318]'
        }`}
      >
        {value}
      </div>
    </div>
  );
}
