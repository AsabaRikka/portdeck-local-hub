import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import type {
  GitOverview,
  LanShareStatus,
  LocalHostMeta,
  LogEntry,
  PortMatrix,
  Project,
  ProjectCategory,
  ProjectLogs,
  ProjectRuntime,
  RemoteNode,
  ScanRoot,
  UnmatchedProcess,
} from './types';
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
import { ToastStack, type ToastMessage } from './components/Toast';

export default function App() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [trashedProjects, setTrashedProjects] = useState<Project[]>([]);
  const [unmatchedProcesses, setUnmatchedProcesses] = useState<UnmatchedProcess[]>([]);
  const [refreshingLive, setRefreshingLive] = useState(false);
  const [scanRoots, setScanRoots] = useState<ScanRoot[]>([]);
  const [lastScanAt, setLastScanAt] = useState<string | null>(null);
  const [portMatrix, setPortMatrix] = useState<PortMatrix | null>(null);
  const [portLoading, setPortLoading] = useState(false);
  const [gitOverview, setGitOverview] = useState<GitOverview | null>(null);
  const [gitLoading, setGitLoading] = useState(false);
  const [lanStatus, setLanStatus] = useState<LanShareStatus | null>(null);
  const [lanLoading, setLanLoading] = useState(false);
  const [localHostMeta, setLocalHostMeta] = useState<LocalHostMeta | null>(null);
  const [remoteNodes, setRemoteNodes] = useState<RemoteNode[]>([]);
  const [selectedMachineId, setSelectedMachineId] = useState<'local' | string>('local');
  const [inspectingNodeId, setInspectingNodeId] = useState<string | null>(null);
  const [showAddRemoteModal, setShowAddRemoteModal] = useState(false);
  const [loading, setLoading] = useState(true);

  const [activeView, setActiveView] = useState<NavView>('all');
  const [selectedCategory, setSelectedCategory] = useState<ProjectCategory | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'updated' | 'name' | 'running'>('updated');

  const [scannerTargetRoot, setScannerTargetRoot] = useState<string | undefined>(undefined);
  const [scanAllTrigger, setScanAllTrigger] = useState(0);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showAddRootModal, setShowAddRootModal] = useState(false);
  const [brandingProject, setBrandingProject] = useState<Project | null>(null);

  const [inspectorState, setInspectorState] = useState<{
    projectId: string;
    tab: DrawerTab;
  } | null>(null);
  const [logsByProject, setLogsByProject] = useState<Record<string, ProjectLogs>>({});
  const [busyTarget, setBusyTarget] = useState<string | null>(null);

  const [previewState, setPreviewState] = useState<{ project: Project; url: string } | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const toastIdRef = useRef(1);

  const notify = useCallback((text: string, type: 'success' | 'error' | 'info' = 'info') => {
    const id = toastIdRef.current++;
    setToasts((prev) => [...prev, { id, text, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  const loadPortMatrix = useCallback(async () => {
    setPortLoading(true);
    try {
      const m = await api.getPortMatrix();
      setPortMatrix(m);
    } catch {
      // silent background probe failure
    } finally {
      setPortLoading(false);
    }
  }, []);

  const loadGitOverview = useCallback(async () => {
    setGitLoading(true);
    try {
      const ov = await api.getGitOverview();
      setGitOverview(ov);
    } catch {
      // silent background failure
    } finally {
      setGitLoading(false);
    }
  }, []);

  const loadLanStatus = useCallback(async (force = false) => {
    setLanLoading(true);
    try {
      const st = await api.getLanStatus(force);
      setLanStatus(st);
    } catch {
      // silent background failure
    } finally {
      setLanLoading(false);
    }
  }, []);

  const loadRemoteNodes = useCallback(async () => {
    try {
      const res = await api.getRemoteNodes();
      setLocalHostMeta(res.localHost);
      setRemoteNodes(res.nodes || []);
    } catch {
      // silent background failure
    }
  }, []);

  const loadData = useCallback(async (forceRefresh = false) => {
    if (forceRefresh) setRefreshingLive(true);
    try {
      const data = await api.getProjects(forceRefresh);
      setProjects(data.projects);
      setTrashedProjects(data.trashedProjects || []);
      setUnmatchedProcesses(data.unmatchedProcesses || []);
      setScanRoots(data.scanRoots);
      setLastScanAt(data.lastScanAt);
      loadPortMatrix();
      loadGitOverview();
      loadLanStatus(false);
      loadRemoteNodes();
    } catch (err: any) {
      notify(err.message || '加载项目列表失败', 'error');
    } finally {
      setLoading(false);
      setRefreshingLive(false);
    }
  }, [notify, loadPortMatrix, loadGitOverview, loadLanStatus, loadRemoteNodes]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (activeView === 'ports') {
      loadPortMatrix();
    } else if (activeView === 'lan') {
      loadLanStatus(true);
    } else if (activeView === 'git') {
      loadGitOverview();
    } else if (activeView === 'running') {
      loadData(true);
    }
  }, [activeView, loadPortMatrix, loadLanStatus, loadGitOverview, loadData]);

  const gitSummaryById = useMemo(() => {
    const map = new Map<string, GitOverview['items'][number]>();
    for (const item of gitOverview?.items || []) {
      map.set(item.projectId, item);
    }
    return map;
  }, [gitOverview]);

  const handleCopyText = useCallback(
    (text: string, label: string) => {
      navigator.clipboard.writeText(text).then(
        () => notify(`已复制${label}`, 'success'),
        () => notify(`复制${label}失败`, 'error')
      );
    },
    [notify]
  );

  const conflictPortsSet = useMemo(
    () => new Set(portMatrix?.conflictPorts || []),
    [portMatrix]
  );

  // Real-time SSE connection for process status & live logs
  useEffect(() => {
    const es = new EventSource('/api/events');

    es.addEventListener('status', (ev) => {
      try {
        const { projectId, runtime } = JSON.parse((ev as MessageEvent).data) as {
          projectId: string;
          runtime: ProjectRuntime;
        };
        setProjects((prev) =>
          prev.map((p) => (p.id === projectId ? { ...p, runtime } : p))
        );
        loadPortMatrix();
      } catch {}
    });

    es.addEventListener('log', (ev) => {
      try {
        const { projectId, target, entry } = JSON.parse((ev as MessageEvent).data) as {
          projectId: string;
          target: 'frontend' | 'backend' | 'combined';
          entry: LogEntry;
        };
        setLogsByProject((prev) => {
          const cur = prev[projectId] || { frontend: [], backend: [], combined: [] };
          const nextArr = [...cur[target], entry].slice(-400);
          return {
            ...prev,
            [projectId]: { ...cur, [target]: nextArr },
          };
        });
      } catch {}
    });

    const syncLive = () => {
      api
        .getProjects(false)
        .then((data) => {
          setProjects(data.projects);
          setTrashedProjects(data.trashedProjects || []);
          setUnmatchedProcesses(data.unmatchedProcesses || []);
          loadPortMatrix();
          loadGitOverview();
        })
        .catch(() => {});
    };

    es.addEventListener('live-refresh', syncLive);
    es.addEventListener('connected', syncLive);

    return () => {
      es.close();
    };
  }, [loadPortMatrix]);

  // Load initial logs when opening inspector drawer
  useEffect(() => {
    if (!inspectorState) return;
    const pid = inspectorState.projectId;
    api
      .getLogs(pid)
      .then((logs) => {
        setLogsByProject((prev) => ({ ...prev, [pid]: logs }));
      })
      .catch(() => {});
  }, [inspectorState]);

  const activeInspectorProject = useMemo(
    () => (inspectorState ? projects.find((p) => p.id === inspectorState.projectId) || null : null),
    [inspectorState, projects]
  );

  const runningProjects = useMemo(
    () => projects.filter((p) => p.runtime.anyRunning),
    [projects]
  );

  const filteredProjects = useMemo(() => {
    let list = [...projects];

    if (activeView === 'running') {
      list = list.filter((p) => p.runtime.anyRunning);
    } else if (activeView === 'pinned') {
      list = list.filter((p) => p.pinned);
    }

    if (selectedCategory !== 'all') {
      list = list.filter((p) => p.category === selectedCategory);
    }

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
          ...(p.quickLinks || []).map((q) => `${q.label} ${q.path}`),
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
      if (sortBy === 'name') {
        return a.name.localeCompare(b.name, 'zh-CN');
      }
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    });

    return list;
  }, [projects, activeView, selectedCategory, searchQuery, sortBy]);

  async function handleStart(
    project: Project,
    target: 'frontend' | 'backend' | 'combined' | 'all'
  ) {
    const key = `${project.id}:${target}`;
    setBusyTarget(key);
    try {
      const { runtime } = await api.startService(project.id, target);
      setProjects((prev) =>
        prev.map((p) => (p.id === project.id ? { ...p, runtime } : p))
      );
      notify(`已启动「${project.name}」服务`, 'success');
    } catch (err: any) {
      notify(err.message || '启动服务失败', 'error');
    } finally {
      setBusyTarget(null);
    }
  }

  async function handleStop(
    project: Project,
    target: 'frontend' | 'backend' | 'combined' | 'all'
  ) {
    const key = `${project.id}:${target}`;
    setBusyTarget(key);
    try {
      const { runtime } = await api.stopService(project.id, target);
      setProjects((prev) =>
        prev.map((p) => (p.id === project.id ? { ...p, runtime } : p))
      );
      notify(`已停止「${project.name}」服务`, 'info');
    } catch (err: any) {
      notify(err.message || '停止服务失败', 'error');
    } finally {
      setBusyTarget(null);
    }
  }

  async function handleRestart(
    project: Project,
    target: 'frontend' | 'backend' | 'combined'
  ) {
    const key = `${project.id}:${target}`;
    setBusyTarget(key);
    try {
      const { runtime } = await api.restartService(project.id, target);
      setProjects((prev) =>
        prev.map((p) => (p.id === project.id ? { ...p, runtime } : p))
      );
      notify(`已重启「${project.name}」`, 'success');
    } catch (err: any) {
      notify(err.message || '重启失败', 'error');
    } finally {
      setBusyTarget(null);
    }
  }

  async function handleSyncDisk() {
    setRefreshingLive(true);
    try {
      const data = await api.syncWithDisk();
      setProjects(data.projects);
      setTrashedProjects(data.trashedProjects || []);
      setUnmatchedProcesses(data.unmatchedProcesses || []);
      setScanRoots(data.scanRoots || []);
      setLastScanAt(data.lastScanAt || null);
      loadPortMatrix();
      loadGitOverview();
      const { removed, restored, updated } = data.syncReport;
      const parts: string[] = [];
      if (removed.length > 0) parts.push(`清理 ${removed.length} 个已删除/已合并失效项`);
      if (restored.length > 0) parts.push(`恢复 ${restored.length} 个重构/合并项目`);
      if (updated.length > 0) parts.push(`更新 ${updated.length} 个项目配置`);
      if (parts.length > 0) {
        notify(`磁盘同步完成：${parts.join('，')}`, 'success');
      } else {
        notify('磁盘与运行状态已是最新', 'info');
      }
    } catch (err: any) {
      notify(err.message || '同步状态失败', 'error');
    } finally {
      setRefreshingLive(false);
    }
  }

  async function handleStopAllRunning() {
    const stoppable = runningProjects.filter((p) => !p.isSelfHub);
    await Promise.all(
      stoppable.map((p) => api.stopService(p.id, 'all').catch(() => {}))
    );
    await loadData(true);
    notify(`已停止 ${stoppable.length} 个运行中的本地服务`, 'info');
  }

  async function handleOpenFolder(targetPath: string) {
    try {
      await api.openFolder(targetPath);
      notify('已在资源管理器中打开本地文件夹', 'info');
    } catch (err: any) {
      notify(err.message || '打开本地文件夹失败', 'error');
    }
  }

  async function handleToggleLanShare(project: Project) {
    try {
      const wantEnable = !project.lanShare?.active;
      const nextStatus = await api.toggleProjectLanShare(project.id, { enabled: wantEnable });
      setLanStatus(nextStatus);
      await loadData(false);
      if (wantEnable) {
        const url = project.isSelfHub
          ? nextStatus.hubUrl
          : nextStatus.items.find((i) => i.projectId === project.id)?.lanUrl;
        notify(
          url
            ? `已开启「${project.name}」局域网共享：${url}`
            : `已开启「${project.name}」局域网共享`,
          'success'
        );
      } else {
        notify(`已关闭「${project.name}」局域网共享`, 'info');
      }
    } catch (err: any) {
      notify(err.message || '切换局域网共享失败', 'error');
    }
  }

  async function handleTogglePin(project: Project) {
    try {
      const updated = await api.updateProject(project.id, { pinned: !project.pinned });
      setProjects((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    } catch (err: any) {
      notify(err.message || '更新置顶状态失败', 'error');
    }
  }

  async function handleTrashProject(project: Project) {
    try {
      const trashed = await api.trashProject(project.id);
      setProjects((prev) => prev.filter((p) => p.id !== project.id));
      setTrashedProjects((prev) => [trashed, ...prev.filter((p) => p.id !== project.id)]);
      loadPortMatrix();
      loadGitOverview();
      notify(`已将「${project.name}」放入回收站 / 隔离箱`, 'info');
    } catch (err: any) {
      notify(err.message || '放入回收站失败', 'error');
    }
  }

  async function handleRestoreProject(project: Project) {
    try {
      const restored = await api.restoreProject(project.id);
      setTrashedProjects((prev) => prev.filter((p) => p.id !== project.id));
      setProjects((prev) => [restored, ...prev.filter((p) => p.id !== project.id)]);
      loadPortMatrix();
      loadGitOverview();
      notify(`已恢复「${project.name}」至主面板`, 'success');
    } catch (err: any) {
      notify(err.message || '恢复项目失败', 'error');
    }
  }

  async function handleRestoreAllTrashed() {
    try {
      const res = await api.restoreAllTrashed();
      await loadData(true);
      notify(`已恢复 ${res.count} 个隔离项目`, 'success');
    } catch (err: any) {
      notify(err.message || '全部恢复失败', 'error');
    }
  }

  async function handleDeleteTrashedRecord(project: Project) {
    try {
      await api.deleteProject(project.id);
      setTrashedProjects((prev) => prev.filter((p) => p.id !== project.id));
      notify(`已移出「${project.name}」的记录（本地文件夹保留）`, 'info');
    } catch (err: any) {
      notify(err.message || '移出记录失败', 'error');
    }
  }

  async function handleEmptyTrashRecords() {
    try {
      const res = await api.emptyTrashRecords();
      setTrashedProjects([]);
      notify(`已清空 ${res.count} 条隔离记录（本地文件夹保留）`, 'info');
    } catch (err: any) {
      notify(err.message || '清空失败', 'error');
    }
  }

  async function handleRecycleDisk(project: Project) {
    try {
      await api.recycleProjectDisk(project.id);
      setTrashedProjects((prev) => prev.filter((p) => p.id !== project.id));
      notify(`已将「${project.name}」的本地目录移入 Windows 系统回收站`, 'success');
    } catch (err: any) {
      notify(err.message || '移入系统回收站失败', 'error');
    }
  }

  function handleOpenAddScanRoot() {
    setShowAddRootModal(true);
  }

  async function handleDeleteScanRoot(id: string) {
    try {
      const res = await api.deleteScanRoot(id);
      setScanRoots(res.scanRoots);
      notify('已移除该监听目录', 'info');
    } catch (err: any) {
      notify(err.message || '移除目录失败', 'error');
    }
  }

  async function handleInspectRemoteNode(node: RemoteNode) {
    setInspectingNodeId(node.id);
    try {
      const res = await api.inspectRemoteNode(node.id);
      setRemoteNodes((prev) => prev.map((n) => (n.id === res.node.id ? res.node : n)));
      const snap = res.node.lastSnapshot;
      notify(
        `已完成「${res.node.name}」一键检索：${snap?.projects?.length || 0} 个项目 · ${snap?.liveServices?.length || 0} 个运行中服务 · ${snap?.sessions?.length || 0} 条 AI 会话`,
        'success'
      );
    } catch (err: any) {
      await loadRemoteNodes();
      notify(err.message || `检索「${node.name}」失败`, 'error');
    } finally {
      setInspectingNodeId(null);
    }
  }

  async function handleInspectAllRemoteNodes() {
    if (remoteNodes.length === 0) return;
    setInspectingNodeId('all');
    try {
      const res = await api.inspectAllRemoteNodes();
      setRemoteNodes(res.nodes || []);
      const okCount = (res.results || []).filter((r) => r.ok).length;
      const failCount = (res.results || []).length - okCount;
      notify(
        failCount > 0
          ? `远程检索完成：${okCount} 台成功，${failCount} 台暂不可达`
          : `已一键检索全部 ${okCount} 台组网电脑`,
        okCount > 0 ? 'success' : 'error'
      );
    } catch (err: any) {
      notify(err.message || '批量检索远程节点失败', 'error');
    } finally {
      setInspectingNodeId(null);
    }
  }

  async function handleDeleteRemoteNode(node: RemoteNode) {
    try {
      const res = await api.deleteRemoteNode(node.id);
      setRemoteNodes(res.nodes || []);
      if (selectedMachineId === node.id) setSelectedMachineId('local');
      notify(`已移除远程电脑「${node.name}」`, 'info');
    } catch (err: any) {
      notify(err.message || '移除远程电脑失败', 'error');
    }
  }

  const activeRemoteNode = useMemo(
    () =>
      selectedMachineId !== 'local'
        ? remoteNodes.find((n) => n.id === selectedMachineId) || null
        : null,
    [selectedMachineId, remoteNodes]
  );

  const backendCapableCount = projects.filter(
    (p) => p.backend.enabled || Boolean(p.combinedCommand)
  ).length;

  return (
    <div className="h-screen w-screen overflow-hidden flex bg-[#F4F5F7] text-[#111318]">
      {/* Left Rail */}
      <Sidebar
        activeView={activeView}
        onSelectView={(v) => {
          setSelectedMachineId('local');
          setActiveView(v);
        }}
        selectedCategory={selectedCategory}
        onSelectCategory={(cat) => {
          setSelectedMachineId('local');
          setSelectedCategory(cat);
        }}
        projects={projects}
        trashedCount={trashedProjects.length}
        conflictCount={portMatrix?.summary.conflictPorts || 0}
        lanShareCount={lanStatus?.activeCount || projects.filter((p) => p.lanShare?.active).length}
        dirtyGitCount={gitOverview?.summary.dirtyRepos || 0}
        scanRoots={scanRoots}
        onQuickScanRoot={(p) => {
          setSelectedMachineId('local');
          setScannerTargetRoot(p);
          setActiveView('scanner');
        }}
        onQuickScanAll={() => {
          setSelectedMachineId('local');
          setScanAllTrigger((n) => n + 1);
          setActiveView('scanner');
        }}
        onAddScanRoot={handleOpenAddScanRoot}
        onDeleteScanRoot={handleDeleteScanRoot}
      />

      {/* Right Main Workspace */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        <TopBar
          searchQuery={searchQuery}
          onSearchChange={(q) => {
            setSearchQuery(q);
            if (selectedMachineId !== 'local' && q.trim()) {
              setSelectedMachineId('local');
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
          onSyncDisk={handleSyncDisk}
          syncingDisk={refreshingLive}
          onOpenScanner={() => {
            setSelectedMachineId('local');
            setActiveView('scanner');
          }}
          onOpenAddModal={() => setShowAddModal(true)}
          runningCount={runningProjects.length}
          onStopAll={handleStopAllRunning}
          sortBy={sortBy}
          onSortChange={setSortBy}
        />

        {/* Top Multi-Machine Networked Cluster Switcher Section */}
        <MachineSwitcherBar
          localHost={localHostMeta}
          localProjectCount={projects.length}
          localRunningCount={runningProjects.length}
          remoteNodes={remoteNodes}
          selectedMachineId={selectedMachineId}
          inspectingNodeId={inspectingNodeId}
          onSelectMachine={(id) => setSelectedMachineId(id)}
          onInspectNode={handleInspectRemoteNode}
          onInspectAll={handleInspectAllRemoteNodes}
          onOpenAddNode={() => setShowAddRemoteModal(true)}
        />

        <main className="flex-1 overflow-y-auto px-6 py-6">
          <div className="max-w-[1440px] mx-auto">
            {activeRemoteNode ? (
              <RemoteNodeWorkspace
                node={activeRemoteNode}
                inspecting={
                  inspectingNodeId === activeRemoteNode.id || inspectingNodeId === 'all'
                }
                onBackLocal={() => setSelectedMachineId('local')}
                onInspect={() => handleInspectRemoteNode(activeRemoteNode)}
                onNodeUpdated={(updated) =>
                  setRemoteNodes((prev) =>
                    prev.map((n) => (n.id === updated.id ? updated : n))
                  )
                }
                onDeleteNode={handleDeleteRemoteNode}
                onCopyText={handleCopyText}
                onNotify={notify}
              />
            ) : activeView === 'scanner' ? (
              <ScannerPanel
                scanRoots={scanRoots}
                initialRootPath={scannerTargetRoot}
                scanAllTrigger={scanAllTrigger}
                onOpenAddRoot={handleOpenAddScanRoot}
                onDeleteRoot={handleDeleteScanRoot}
                onImported={async () => {
                  await loadData();
                }}
                onNotify={notify}
                onRootAdded={loadData}
              />
            ) : activeView === 'ports' ? (
              <PortManagerPanel
                matrix={portMatrix}
                loading={portLoading}
                projects={projects}
                busyTarget={busyTarget}
                onRefresh={loadPortMatrix}
                onProjectsChanged={loadData}
                onStart={handleStart}
                onStop={handleStop}
                onOpenInspector={(p, tab = 'overview') =>
                  setInspectorState({ projectId: p.id, tab })
                }
                onCopyText={handleCopyText}
                onNotify={notify}
              />
            ) : activeView === 'lan' ? (
              <LanSharePanel
                status={lanStatus}
                loading={lanLoading}
                projects={projects}
                onRefresh={() => loadLanStatus(true)}
                onStatusChanged={(next) => {
                  setLanStatus(next);
                  loadData(false);
                }}
                onStartProject={(p) => {
                  if (p.combinedCommand) handleStart(p, 'combined');
                  else if (p.frontend.type === 'dev-server' && p.frontend.command) handleStart(p, 'frontend');
                  else if (p.backend.enabled && p.backend.command) handleStart(p, 'backend');
                }}
                onCopyText={handleCopyText}
                onNotify={notify}
              />
            ) : activeView === 'git' ? (
              <GitCenterPanel
                overview={gitOverview}
                loading={gitLoading}
                projects={projects}
                onRefresh={loadGitOverview}
                onOpenGitDrawer={(p) =>
                  setInspectorState({ projectId: p.id, tab: 'git' })
                }
                onNotify={notify}
              />
            ) : activeView === 'trash' ? (
              <TrashPanel
                trashedProjects={trashedProjects}
                onRestore={handleRestoreProject}
                onRestoreAll={handleRestoreAllTrashed}
                onDeleteRecord={handleDeleteTrashedRecord}
                onEmptyRecords={handleEmptyTrashRecords}
                onRecycleDisk={handleRecycleDisk}
              />
            ) : loading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                {[1, 2, 3, 4, 5, 6].map((i) => (
                  <div
                    key={i}
                    className="h-[220px] rounded-2xl bg-white border border-[#E4E7EC] animate-pulse"
                  />
                ))}
              </div>
            ) : projects.length === 0 ? (
              /* Architectural Onboarding Empty State */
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
                      setScannerTargetRoot(scanRoots[0]?.path);
                      setActiveView('scanner');
                    }}
                    className="h-11 px-6 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[14px] font-semibold inline-flex items-center gap-2 shadow-sm transition-all active:scale-[0.98] cursor-pointer"
                  >
                    <Scan size={18} weight="bold" />
                    一键扫描 {scanRoots[0]?.label || 'Agent 目录'}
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

                {scanRoots[0]?.path && (
                  <div className="mt-8 pt-6 border-t border-[#EEF0F4] flex items-center gap-2 text-[12px] font-mono text-[#64748B]">
                    <FolderOpen size={15} className="text-[#1D4ED8]" />
                    <span>已自动定位默认工作区：</span>
                    <span className="text-[#111318] font-medium">{scanRoots[0].path}</span>
                  </div>
                )}
              </div>
            ) : (
              /* Main Project Launchpad Grid */
              <div className="space-y-6">
                {/* Minimalist Telemetry Strip */}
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
                          onClick={() => loadData(true)}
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
                      value={String(runningProjects.length)}
                      accent={runningProjects.length > 0 ? 'emerald' : undefined}
                      onClick={() => setActiveView(activeView === 'running' ? 'all' : 'running')}
                    />
                    <TelemetryItem label="含后端" value={String(backendCapableCount)} />
                    <TelemetryItem
                      label="端口冲突"
                      value={String(portMatrix?.summary.conflictPorts || 0)}
                      accent={
                        (portMatrix?.summary.conflictPorts || 0) > 0 ? 'amber' : undefined
                      }
                      onClick={() => setActiveView('ports')}
                    />
                    <TelemetryItem
                      label="上次扫描"
                      value={formatRelativeTime(lastScanAt)}
                      mono={false}
                    />
                  </div>
                </div>

                {/* Project Cards Grid */}
                {filteredProjects.length === 0 ? (
                  <div className="bg-white rounded-2xl border border-[#E4E7EC] py-16 text-center">
                    <Heartbeat size={28} className="mx-auto text-[#94A3B8] mb-2" />
                    <div className="text-[14.5px] font-medium text-[#111318]">
                      当前视图下没有匹配的项目
                    </div>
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
                        conflictPorts={conflictPortsSet}
                        busyTarget={busyTarget}
                        onOpenInspector={(p, tab = 'overview') =>
                          setInspectorState({ projectId: p.id, tab })
                        }
                        onOpenBranding={(p) => setBrandingProject(p)}
                        onOpenPortManager={() => setActiveView('ports')}
                        onToggleLanShare={handleToggleLanShare}
                        onTogglePin={handleTogglePin}
                        onTrash={handleTrashProject}
                        onStart={handleStart}
                        onStop={handleStop}
                        onOpenPreview={(p, url) => setPreviewState({ project: p, url })}
                        onOpenFolder={(p) => handleOpenFolder(p.path)}
                        onCopyText={handleCopyText}
                      />
                    ))}
                  </div>
                )}
                {/* Unmatched live OS dev/web processes in Running view */}
                {activeView === 'running' && unmatchedProcesses.length > 0 && (
                  <section className="bg-white rounded-2xl border border-[#E4E7EC] overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.04)] mt-6">
                    <div className="px-5 py-3.5 bg-[#FAFBFD] border-b border-[#EEF0F4] flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Terminal size={16} className="text-[#475569]" />
                        <span className="text-[13.5px] font-bold text-[#111318]">
                          本机其他运行中的 Web / 开发进程 ({unmatchedProcesses.length})
                        </span>
                      </div>
                      <span className="text-[11.5px] text-[#868C98]">
                        未匹配到已收录项目的本机监听进程
                      </span>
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
                              <span className="text-[11px] font-mono text-[#868C98]">
                                PID {proc.pid}
                              </span>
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
                                  notify(`已结束进程 PID ${proc.pid}`, 'info');
                                  await loadData(true);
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

      {/* Inspector Slide-Over Drawer */}
      <AnimatePresence>
        {activeInspectorProject && inspectorState && (
          <ProjectDrawer
            project={activeInspectorProject}
            initialTab={inspectorState.tab}
            logs={
              logsByProject[activeInspectorProject.id] || {
                frontend: [],
                backend: [],
                combined: [],
              }
            }
            busyTarget={busyTarget}
            onClose={() => setInspectorState(null)}
            onProjectUpdated={(updated) => {
              setProjects((prev) =>
                prev.map((p) => (p.id === updated.id ? updated : p))
              );
              loadPortMatrix();
            }}
            onProjectTrashed={(trashed) => {
              setProjects((prev) => prev.filter((p) => p.id !== trashed.id));
              setTrashedProjects((prev) => [trashed, ...prev.filter((p) => p.id !== trashed.id)]);
              loadPortMatrix();
              loadGitOverview();
            }}
            onProjectDeleted={(id) => {
              setProjects((prev) => prev.filter((p) => p.id !== id));
              loadPortMatrix();
              loadGitOverview();
            }}
            onGitChanged={loadGitOverview}
            onStart={handleStart}
            onStop={handleStop}
            onRestart={handleRestart}
            onClearLogs={async (pid) => {
              await api.clearLogs(pid);
              setLogsByProject((prev) => ({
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

      {/* Manual Add Project Modal */}
      {showAddModal && (
        <AddProjectModal
          onClose={() => setShowAddModal(false)}
          onCreated={(created) => {
            setProjects((prev) => [created, ...prev]);
            setActiveView('all');
          }}
          onNotify={notify}
        />
      )}

      {/* Add Agent Scan Root Modal */}
      {showAddRootModal && (
        <AddScanRootModal
          onClose={() => setShowAddRootModal(false)}
          onAdded={async (root, scanNow) => {
            await loadData();
            notify(`已添加监听目录「${root.label}」`, 'success');
            if (scanNow) {
              setScannerTargetRoot(root.path);
              setActiveView('scanner');
            }
          }}
          onNotify={notify}
        />
      )}

      {/* Frontend Branding (Favicon & Webpage Title) Modal */}
      {brandingProject && (
        <BrandingModal
          project={brandingProject}
          onClose={() => setBrandingProject(null)}
          onUpdated={(updated) => {
            setProjects((prev) =>
              prev.map((p) => (p.id === updated.id ? updated : p))
            );
            loadGitOverview();
            loadPortMatrix();
          }}
          onNotify={notify}
        />
      )}

      {/* Add Remote Networked Computer Modal */}
      {showAddRemoteModal && (
        <AddRemoteNodeModal
          onClose={() => setShowAddRemoteModal(false)}
          onAdded={(added, autoInspect) => {
            setRemoteNodes((prev) => {
              const exists = prev.some((n) => n.id === added.id);
              return exists ? prev.map((n) => (n.id === added.id ? added : n)) : [...prev, added];
            });
            setSelectedMachineId(added.id);
            if (autoInspect) {
              handleInspectRemoteNode(added);
            }
          }}
          onNotify={notify}
        />
      )}

      {/* Embedded Live Preview Modal */}
      {previewState && (
        <PreviewModal
          project={previewState.project}
          url={previewState.url}
          onClose={() => setPreviewState(null)}
        />
      )}

      {/* Toast Stack */}
      <ToastStack
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />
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
    <div
      onClick={onClick}
      className={`px-4 py-0.5 ${onClick ? 'cursor-pointer hover:opacity-80' : ''}`}
    >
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
