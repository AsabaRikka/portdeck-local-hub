import { useEffect, useMemo, useState } from 'react';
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
import { AnimatePresence } from 'motion/react';
import { api, formatRelativeTime } from './api';
import type { Project, ProjectCategory } from './types';
import { useToast } from './hooks/useToast';
import { useRemoteNodes } from './hooks/useRemoteNodes';
import { usePortdeckData } from './hooks/usePortdeckData';
import { useProjectActions } from './hooks/useProjectActions';
import { Sidebar, type NavView } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { MachineSwitcherBar } from './components/MachineSwitcherBar';
import { AddRemoteNodeModal } from './components/AddRemoteNodeModal';
import { RemoteNodeWorkspace } from './components/RemoteNodeWorkspace';
import { ProjectCard } from './components/ProjectCard';
import { ScannerPanel } from './components/ScannerPanel';
import { PortManagerPanel } from './components/PortManagerPanel';
import { LanSharePanel } from './components/LanSharePanel';
import { GitCenterPanel } from './components/GitCenterPanel';
import { TrashPanel } from './components/TrashPanel';
import { ProjectDrawer, type DrawerTab } from './components/ProjectDrawer';
import { AddProjectModal } from './components/AddProjectModal';
import { AddScanRootModal } from './components/AddScanRootModal';
import { BrandingModal } from './components/BrandingModal';
import { PreviewModal } from './components/PreviewModal';
import { ToastStack } from './components/Toast';

export default function App() {
  const [activeView, setActiveView] = useState<NavView>('all');
  const [selectedCategory, setSelectedCategory] = useState<ProjectCategory | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'updated' | 'name' | 'running'>('updated');

  const [scannerTargetRoot, setScannerTargetRoot] = useState<string | undefined>(undefined);
  const [scanAllTrigger, setScanAllTrigger] = useState(0);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showAddRootModal, setShowAddRootModal] = useState(false);
  const [showAddRemoteModal, setShowAddRemoteModal] = useState(false);
  const [brandingProject, setBrandingProject] = useState<Project | null>(null);
  const [inspectorState, setInspectorState] = useState<{ projectId: string; tab: DrawerTab } | null>(null);
  const [previewState, setPreviewState] = useState<{ project: Project; url: string } | null>(null);

  const { toasts, notify, dismissToast, handleCopyText } = useToast();
  const remote = useRemoteNodes(notify);
  const data = usePortdeckData({
    activeView,
    notify,
    onAfterLoad: remote.loadRemoteNodes,
  });
  const actions = useProjectActions({
    runningProjects: data.runningProjects,
    setProjects: data.setProjects,
    setTrashedProjects: data.setTrashedProjects,
    setUnmatchedProcesses: data.setUnmatchedProcesses,
    setScanRoots: data.setScanRoots,
    setLastScanAt: data.setLastScanAt,
    setRefreshingLive: data.setRefreshingLive,
    setLanStatus: data.setLanStatus,
    loadData: data.loadData,
    loadPortMatrix: data.loadPortMatrix,
    loadGitOverview: data.loadGitOverview,
    notify,
  });

  useEffect(() => {
    if (!inspectorState) return;
    const pid = inspectorState.projectId;
    api
      .getLogs(pid)
      .then((logs) => {
        data.setLogsByProject((prev) => ({ ...prev, [pid]: logs }));
      })
      .catch(() => {});
  }, [inspectorState, data.setLogsByProject]);

  const activeInspectorProject = useMemo(
    () => (inspectorState ? data.projects.find((p) => p.id === inspectorState.projectId) || null : null),
    [inspectorState, data.projects]
  );

  const filteredProjects = useMemo(() => {
    let list = [...data.projects];
    if (activeView === 'running') list = list.filter((p) => p.runtime.anyRunning);
    else if (activeView === 'pinned') list = list.filter((p) => p.pinned);

    if (selectedCategory !== 'all') list = list.filter((p) => p.category === selectedCategory);

    const q = searchQuery.trim().toLowerCase();
    if (q) {
      list = list.filter((p) => {
        const hay = [
          p.name,
          p.folderName,
          p.description,
          p.path,
          p.version,
          p.runtime.frontend.liveTitle || '',
          p.runtime.backend.liveTitle || '',
          ...(p.quickLinks || []).map((ql) => `${ql.label} ${ql.path}`),
          ...p.stack,
          ...p.tags,
          String(p.frontend.port || ''),
          String(p.backend.port || ''),
          String(p.runtime.frontend.detectedPort || ''),
          String(p.runtime.backend.detectedPort || ''),
        ]
          .join(' ')
          .toLowerCase();
        return hay.includes(q);
      });
    }

    list.sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      if (sortBy === 'running' && a.runtime.anyRunning !== b.runtime.anyRunning) {
        return a.runtime.anyRunning ? -1 : 1;
      }
      if (sortBy === 'name') return a.name.localeCompare(b.name, 'zh-CN');
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    });

    return list;
  }, [data.projects, activeView, selectedCategory, searchQuery, sortBy]);

  const backendCapableCount = data.projects.filter(
    (p) => p.backend.enabled || Boolean(p.combinedCommand)
  ).length;

  return (
    <div className="h-screen w-screen overflow-hidden flex bg-[#F4F5F7] text-[#111318]">
      <Sidebar
        activeView={activeView}
        onSelectView={(v) => {
          remote.setSelectedMachineId('local');
          setActiveView(v);
        }}
        selectedCategory={selectedCategory}
        onSelectCategory={(cat) => {
          remote.setSelectedMachineId('local');
          setSelectedCategory(cat);
        }}
        projects={data.projects}
        trashedCount={data.trashedProjects.length}
        conflictCount={data.portMatrix?.summary.conflictPorts || 0}
        lanShareCount={data.lanStatus?.activeCount || data.projects.filter((p) => p.lanShare?.active).length}
        dirtyGitCount={data.gitOverview?.summary.dirtyRepos || 0}
        scanRoots={data.scanRoots}
        onQuickScanRoot={(p) => {
          remote.setSelectedMachineId('local');
          setScannerTargetRoot(p);
          setActiveView('scanner');
        }}
        onQuickScanAll={() => {
          remote.setSelectedMachineId('local');
          setScanAllTrigger((n) => n + 1);
          setActiveView('scanner');
        }}
        onAddScanRoot={() => setShowAddRootModal(true)}
        onDeleteScanRoot={actions.handleDeleteScanRoot}
      />

      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        <TopBar
          searchQuery={searchQuery}
          onSearchChange={(q) => {
            setSearchQuery(q);
            if (remote.selectedMachineId !== 'local' && q.trim()) {
              remote.setSelectedMachineId('local');
            }
            if (
              (activeView === 'scanner' ||
                activeView === 'ports' ||
                activeView === 'lan' ||
                activeView === 'git' ||
                activeView === 'trash') &&
              q.trim()
            ) {
              setActiveView('all');
            }
          }}
          onSyncDisk={actions.handleSyncDisk}
          syncingDisk={data.refreshingLive}
          onOpenScanner={() => {
            remote.setSelectedMachineId('local');
            setActiveView('scanner');
          }}
          onOpenAddModal={() => setShowAddModal(true)}
          runningCount={data.runningProjects.length}
          onStopAll={actions.handleStopAllRunning}
          sortBy={sortBy}
          onSortChange={setSortBy}
        />

        <MachineSwitcherBar
          localHost={remote.localHostMeta}
          localProjectCount={data.projects.length}
          localRunningCount={data.runningProjects.length}
          remoteNodes={remote.remoteNodes}
          selectedMachineId={remote.selectedMachineId}
          inspectingNodeId={remote.inspectingNodeId}
          onSelectMachine={remote.setSelectedMachineId}
          onInspectNode={remote.handleInspectRemoteNode}
          onInspectAll={remote.handleInspectAllRemoteNodes}
          onOpenAddNode={() => setShowAddRemoteModal(true)}
        />

        <main className="flex-1 overflow-y-auto px-6 py-6">
          <div className="max-w-[1440px] mx-auto">
            {remote.activeRemoteNode ? (
              <RemoteNodeWorkspace
                node={remote.activeRemoteNode}
                inspecting={
                  remote.inspectingNodeId === remote.activeRemoteNode.id ||
                  remote.inspectingNodeId === 'all'
                }
                onBackLocal={() => remote.setSelectedMachineId('local')}
                onInspect={() => remote.handleInspectRemoteNode(remote.activeRemoteNode!)}
                onNodeUpdated={remote.handleRemoteNodeUpdated}
                onDeleteNode={remote.handleDeleteRemoteNode}
                onCopyText={handleCopyText}
                onNotify={notify}
              />
            ) : activeView === 'scanner' ? (
              <ScannerPanel
                scanRoots={data.scanRoots}
                initialRootPath={scannerTargetRoot}
                scanAllTrigger={scanAllTrigger}
                onOpenAddRoot={() => setShowAddRootModal(true)}
                onDeleteRoot={actions.handleDeleteScanRoot}
                onImported={async () => {
                  await data.loadData();
                }}
                onNotify={notify}
                onRootAdded={data.loadData}
              />
            ) : activeView === 'ports' ? (
              <PortManagerPanel
                matrix={data.portMatrix}
                loading={data.portLoading}
                projects={data.projects}
                busyTarget={actions.busyTarget}
                onRefresh={data.loadPortMatrix}
                onProjectsChanged={data.loadData}
                onStart={actions.handleStart}
                onStop={actions.handleStop}
                onOpenInspector={(p, tab = 'overview') => setInspectorState({ projectId: p.id, tab })}
                onCopyText={handleCopyText}
                onNotify={notify}
              />
            ) : activeView === 'lan' ? (
              <LanSharePanel
                status={data.lanStatus}
                loading={data.lanLoading}
                projects={data.projects}
                onRefresh={() => data.loadLanStatus(true)}
                onStatusChanged={(next) => {
                  data.setLanStatus(next);
                  data.loadData(false);
                }}
                onStartProject={(p) => {
                  if (p.combinedCommand) actions.handleStart(p, 'combined');
                  else if (p.frontend.type === 'dev-server' && p.frontend.command) actions.handleStart(p, 'frontend');
                  else if (p.backend.enabled && p.backend.command) actions.handleStart(p, 'backend');
                }}
                onCopyText={handleCopyText}
                onNotify={notify}
              />
            ) : activeView === 'git' ? (
              <GitCenterPanel
                overview={data.gitOverview}
                loading={data.gitLoading}
                projects={data.projects}
                onRefresh={data.loadGitOverview}
                onOpenGitDrawer={(p) => setInspectorState({ projectId: p.id, tab: 'git' })}
                onNotify={notify}
              />
            ) : activeView === 'trash' ? (
              <TrashPanel
                trashedProjects={data.trashedProjects}
                onRestore={actions.handleRestoreProject}
                onRestoreAll={actions.handleRestoreAllTrashed}
                onDeleteRecord={actions.handleDeleteTrashedRecord}
                onEmptyRecords={actions.handleEmptyTrashRecords}
                onRecycleDisk={actions.handleRecycleDisk}
              />
            ) : data.loading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                {[1, 2, 3, 4, 5, 6].map((i) => (
                  <div
                    key={i}
                    className="h-[220px] rounded-2xl bg-white border border-[#E4E7EC] animate-pulse"
                  />
                ))}
              </div>
            ) : data.projects.length === 0 ? (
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
                    onClick={() => {
                      setScannerTargetRoot(data.scanRoots[0]?.path);
                      setActiveView('scanner');
                    }}
                    className="h-11 px-6 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[14px] font-semibold inline-flex items-center gap-2 shadow-sm transition-all active:scale-[0.98] cursor-pointer"
                  >
                    <Scan size={18} weight="bold" />
                    一键扫描 {data.scanRoots[0]?.label || 'Agent 目录'}
                    <ArrowRight size={16} weight="bold" />
                  </button>
                  <button
                    onClick={() => setShowAddModal(true)}
                    className="h-11 px-5 rounded-xl bg-white hover:bg-[#F9FAFB] border border-[#D8DCE3] text-[#111318] text-[14px] font-medium inline-flex items-center gap-2 transition-all active:scale-[0.98] cursor-pointer"
                  >
                    <Plus size={16} weight="bold" />
                    手动添加单个项目
                  </button>
                </div>
                {data.scanRoots[0]?.path && (
                  <div className="mt-8 pt-6 border-t border-[#EEF0F4] flex items-center gap-2 text-[12px] font-mono text-[#64748B]">
                    <FolderOpen size={15} className="text-[#1D4ED8]" />
                    <span>已自动定位默认工作区：</span>
                    <span className="text-[#111318] font-medium">{data.scanRoots[0].path}</span>
                  </div>
                )}
              </div>
            ) : (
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
                          onClick={() => data.loadData(true)}
                          disabled={data.refreshingLive}
                          className="h-8 px-3 rounded-xl bg-white hover:bg-[#F9FAFB] border border-[#D8DCE3] text-[#111318] text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <ArrowClockwise
                            size={13}
                            weight="bold"
                            className={data.refreshingLive ? 'animate-spin' : ''}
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
                    <TelemetryItem label="已收录" value={String(data.projects.length)} />
                    <TelemetryItem
                      label="运行中"
                      value={String(data.runningProjects.length)}
                      accent={data.runningProjects.length > 0 ? 'emerald' : undefined}
                      onClick={() => setActiveView(activeView === 'running' ? 'all' : 'running')}
                    />
                    <TelemetryItem label="含后端" value={String(backendCapableCount)} />
                    <TelemetryItem
                      label="端口冲突"
                      value={String(data.portMatrix?.summary.conflictPorts || 0)}
                      accent={(data.portMatrix?.summary.conflictPorts || 0) > 0 ? 'amber' : undefined}
                      onClick={() => setActiveView('ports')}
                    />
                    <TelemetryItem label="上次扫描" value={formatRelativeTime(data.lastScanAt)} mono={false} />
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
                        gitSummary={data.gitSummaryById.get(project.id)}
                        conflictPorts={data.conflictPortsSet}
                        busyTarget={actions.busyTarget}
                        onOpenInspector={(p, tab = 'overview') => setInspectorState({ projectId: p.id, tab })}
                        onOpenBranding={(p) => setBrandingProject(p)}
                        onOpenPortManager={() => setActiveView('ports')}
                        onToggleLanShare={actions.handleToggleLanShare}
                        onTogglePin={actions.handleTogglePin}
                        onTrash={actions.handleTrashProject}
                        onStart={actions.handleStart}
                        onStop={actions.handleStop}
                        onOpenPreview={(p, url) => setPreviewState({ project: p, url })}
                        onOpenFolder={(p) => actions.handleOpenFolder(p.path)}
                        onCopyText={handleCopyText}
                      />
                    ))}
                  </div>
                )}

                {activeView === 'running' && data.unmatchedProcesses.length > 0 && (
                  <section className="bg-white rounded-2xl border border-[#E4E7EC] overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.04)] mt-6">
                    <div className="px-5 py-3.5 bg-[#FAFBFD] border-b border-[#EEF0F4] flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Terminal size={16} className="text-[#475569]" />
                        <span className="text-[13.5px] font-bold text-[#111318]">
                          本机其他运行中的 Web / 开发进程 ({data.unmatchedProcesses.length})
                        </span>
                      </div>
                      <span className="text-[11.5px] text-[#868C98]">未匹配到已收录项目的本机监听进程</span>
                    </div>
                    <div className="divide-y divide-[#EEF0F4]">
                      {data.unmatchedProcesses.map((proc) => (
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
                              <span className="text-[12.5px] font-semibold text-[#111318] font-mono">{proc.name}</span>
                              <span className="text-[11px] font-mono text-[#868C98]">PID {proc.pid}</span>
                            </div>
                            <div className="text-[11.5px] font-mono text-[#64748B] truncate" title={proc.commandLine}>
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
                                  notify(`已结束进程 PID ${proc.pid}`, 'info');
                                  await data.loadData(true);
                                } catch (err: any) {
                                  notify(err.message || '结束进程失败', 'error');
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
            )}
          </div>
        </main>
      </div>

      <AnimatePresence>
        {activeInspectorProject && inspectorState && (
          <ProjectDrawer
            project={activeInspectorProject}
            initialTab={inspectorState.tab}
            logs={
              data.logsByProject[activeInspectorProject.id] || {
                frontend: [],
                backend: [],
                combined: [],
              }
            }
            busyTarget={actions.busyTarget}
            onClose={() => setInspectorState(null)}
            onProjectUpdated={(updated) => {
              data.setProjects((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
              data.loadPortMatrix();
            }}
            onProjectTrashed={(trashed) => {
              data.setProjects((prev) => prev.filter((p) => p.id !== trashed.id));
              data.setTrashedProjects((prev) => [trashed, ...prev.filter((p) => p.id !== trashed.id)]);
              data.loadPortMatrix();
              data.loadGitOverview();
            }}
            onProjectDeleted={(id) => {
              data.setProjects((prev) => prev.filter((p) => p.id !== id));
              data.loadPortMatrix();
              data.loadGitOverview();
            }}
            onGitChanged={data.loadGitOverview}
            onStart={actions.handleStart}
            onStop={actions.handleStop}
            onRestart={actions.handleRestart}
            onClearLogs={async (pid) => {
              await api.clearLogs(pid);
              data.setLogsByProject((prev) => ({
                ...prev,
                [pid]: { frontend: [], backend: [], combined: [] },
              }));
            }}
            onOpenPreview={(p, url) => setPreviewState({ project: p, url })}
            onOpenBranding={(p) => setBrandingProject(p)}
            onNotify={notify}
          />
        )}
      </AnimatePresence>

      {showAddModal && (
        <AddProjectModal
          onClose={() => setShowAddModal(false)}
          onCreated={(created) => {
            data.setProjects((prev) => [created, ...prev]);
            setActiveView('all');
          }}
          onNotify={notify}
        />
      )}

      {showAddRootModal && (
        <AddScanRootModal
          onClose={() => setShowAddRootModal(false)}
          onAdded={async (root, scanNow) => {
            await data.loadData();
            notify(`已添加监听目录「${root.label}」`, 'success');
            if (scanNow) {
              setScannerTargetRoot(root.path);
              setActiveView('scanner');
            }
          }}
          onNotify={notify}
        />
      )}

      {brandingProject && (
        <BrandingModal
          project={brandingProject}
          onClose={() => setBrandingProject(null)}
          onUpdated={(updated) => {
            data.setProjects((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
            data.loadGitOverview();
            data.loadPortMatrix();
          }}
          onNotify={notify}
        />
      )}

      {showAddRemoteModal && (
        <AddRemoteNodeModal
          onClose={() => setShowAddRemoteModal(false)}
          onAdded={remote.handleRemoteNodeAdded}
          onNotify={notify}
        />
      )}

      {previewState && (
        <PreviewModal
          project={previewState.project}
          url={previewState.url}
          onClose={() => setPreviewState(null)}
        />
      )}

      <ToastStack toasts={toasts} onDismiss={dismissToast} />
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
