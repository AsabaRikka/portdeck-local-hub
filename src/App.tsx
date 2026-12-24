import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { AnimatePresence } from 'motion/react';
import { api } from './api';
import type { Project, ProjectCategory } from './types';
import { useToast } from './hooks/useToast';
import { useRemoteNodes } from './hooks/useRemoteNodes';
import { usePortdeckData } from './hooks/usePortdeckData';
import { useProjectActions } from './hooks/useProjectActions';
import { useSystemAutoStart } from './hooks/useSystemAutoStart';
import { Sidebar, type NavView } from './components/layout/Sidebar';
import { TopBar } from './components/layout/TopBar';
import { MachineSwitcherBar } from './components/layout/MachineSwitcherBar';
import { ToastStack } from './components/layout/Toast';
import { ProjectLaunchpadView } from './components/projects/ProjectLaunchpadView';
import { ProjectDrawer, type DrawerTab } from './components/projects/ProjectDrawer';
import { AddProjectModal } from './components/projects/AddProjectModal';
import { BrandingModal } from './components/projects/BrandingModal';
import { PreviewModal } from './components/projects/PreviewModal';
import { AddScanRootModal } from './components/scanner/AddScanRootModal';
import { AddRemoteNodeModal } from './components/remote/AddRemoteNodeModal';

const ScannerPanel = lazy(() =>
  import('./components/scanner/ScannerPanel').then((m) => ({ default: m.ScannerPanel }))
);
const TrashPanel = lazy(() =>
  import('./components/scanner/TrashPanel').then((m) => ({ default: m.TrashPanel }))
);
const PortManagerPanel = lazy(() =>
  import('./components/network/PortManagerPanel').then((m) => ({ default: m.PortManagerPanel }))
);
const LanSharePanel = lazy(() =>
  import('./components/network/LanSharePanel').then((m) => ({ default: m.LanSharePanel }))
);
const GitCenterPanel = lazy(() =>
  import('./components/git/GitCenterPanel').then((m) => ({ default: m.GitCenterPanel }))
);
const RemoteNodeWorkspace = lazy(() =>
  import('./components/remote/RemoteNodeWorkspace').then((m) => ({ default: m.RemoteNodeWorkspace }))
);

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
  const systemAutoStart = useSystemAutoStart(notify);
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
    systemAutoStart: systemAutoStart.state,
    onEnableSystemAutoStart: systemAutoStart.enableSystemAutoStart,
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
        systemAutoStart={systemAutoStart.state}
        onToggleSystemAutoStart={systemAutoStart.toggleSystemAutoStart}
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
            <Suspense
              fallback={
                <div className="bg-white rounded-2xl border border-[#E4E7EC] p-12 text-center text-[13px] text-[#64748B]">
                  正在加载工作台模块...
                </div>
              }
            >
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
            ) : (
              <ProjectLaunchpadView
                activeView={activeView}
                loading={data.loading}
                projects={data.projects}
                filteredProjects={filteredProjects}
                runningCount={data.runningProjects.length}
                backendCapableCount={backendCapableCount}
                portMatrix={data.portMatrix}
                lastScanAt={data.lastScanAt}
                refreshingLive={data.refreshingLive}
                scanRoots={data.scanRoots}
                unmatchedProcesses={data.unmatchedProcesses}
                gitSummaryById={data.gitSummaryById}
                conflictPorts={data.conflictPortsSet}
                busyTarget={actions.busyTarget}
                onRefreshLive={() => data.loadData(true)}
                onSelectView={setActiveView}
                onOpenScannerForRoot={(rootPath) => {
                  setScannerTargetRoot(rootPath);
                  setActiveView('scanner');
                }}
                onOpenAddModal={() => setShowAddModal(true)}
                onOpenInspector={(p, tab = 'overview') => setInspectorState({ projectId: p.id, tab })}
                onOpenBranding={setBrandingProject}
                onToggleLanShare={actions.handleToggleLanShare}
                onToggleAutoStart={actions.handleToggleAutoStart}
                onTogglePin={actions.handleTogglePin}
                onTrash={actions.handleTrashProject}
                onStart={actions.handleStart}
                onStop={actions.handleStop}
                onOpenPreview={(p, url) => setPreviewState({ project: p, url })}
                onOpenFolder={(p) => actions.handleOpenFolder(p.path)}
                onCopyText={handleCopyText}
                onNotify={notify}
              />
            )}
            </Suspense>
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
            onOpenBranding={setBrandingProject}
            systemAutoStart={systemAutoStart.state}
            onEnableSystemAutoStart={systemAutoStart.enableSystemAutoStart}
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
