import { useCallback, useState, type Dispatch, type SetStateAction } from 'react';
import { api } from '../api';
import type { LanShareStatus, Project, ScanRoot, UnmatchedProcess } from '../types';
import type { NotifyFn } from './useToast';
import type { SystemAutoStartState } from './useSystemAutoStart';

export function useProjectActions({
  runningProjects,
  setProjects,
  setTrashedProjects,
  setUnmatchedProcesses,
  setScanRoots,
  setLastScanAt,
  setRefreshingLive,
  setLanStatus,
  loadData,
  loadPortMatrix,
  loadGitOverview,
  systemAutoStart,
  onEnableSystemAutoStart,
  notify,
}: {
  runningProjects: Project[];
  setProjects: Dispatch<SetStateAction<Project[]>>;
  setTrashedProjects: Dispatch<SetStateAction<Project[]>>;
  setUnmatchedProcesses: Dispatch<SetStateAction<UnmatchedProcess[]>>;
  setScanRoots: Dispatch<SetStateAction<ScanRoot[]>>;
  setLastScanAt: Dispatch<SetStateAction<string | null>>;
  setRefreshingLive: Dispatch<SetStateAction<boolean>>;
  setLanStatus: Dispatch<SetStateAction<LanShareStatus | null>>;
  loadData: (forceRefresh?: boolean) => Promise<void>;
  loadPortMatrix: () => Promise<void>;
  loadGitOverview: () => Promise<void>;
  systemAutoStart: SystemAutoStartState;
  onEnableSystemAutoStart: () => Promise<void>;
  notify: NotifyFn;
}) {
  const [busyTarget, setBusyTarget] = useState<string | null>(null);

  const handleStart = useCallback(
    async (project: Project, target: 'frontend' | 'backend' | 'combined' | 'all') => {
      const key = `${project.id}:${target}`;
      setBusyTarget(key);
      try {
        const { runtime } = await api.startService(project.id, target);
        setProjects((prev) => prev.map((p) => (p.id === project.id ? { ...p, runtime } : p)));
        notify(`已启动「${project.name}」服务`, 'success');
      } catch (err: any) {
        notify(err.message || '启动服务失败', 'error');
      } finally {
        setBusyTarget(null);
      }
    },
    [notify, setProjects]
  );

  const handleStop = useCallback(
    async (project: Project, target: 'frontend' | 'backend' | 'combined' | 'all') => {
      const key = `${project.id}:${target}`;
      setBusyTarget(key);
      try {
        const { runtime } = await api.stopService(project.id, target);
        setProjects((prev) => prev.map((p) => (p.id === project.id ? { ...p, runtime } : p)));
        notify(`已停止「${project.name}」服务`, 'info');
      } catch (err: any) {
        notify(err.message || '停止服务失败', 'error');
      } finally {
        setBusyTarget(null);
      }
    },
    [notify, setProjects]
  );

  const handleRestart = useCallback(
    async (project: Project, target: 'frontend' | 'backend' | 'combined') => {
      const key = `${project.id}:${target}`;
      setBusyTarget(key);
      try {
        const { runtime } = await api.restartService(project.id, target);
        setProjects((prev) => prev.map((p) => (p.id === project.id ? { ...p, runtime } : p)));
        notify(`已重启「${project.name}」`, 'success');
      } catch (err: any) {
        notify(err.message || '重启失败', 'error');
      } finally {
        setBusyTarget(null);
      }
    },
    [notify, setProjects]
  );

  const handleSyncDisk = useCallback(async () => {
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
      notify(parts.length > 0 ? `磁盘同步完成：${parts.join('，')}` : '磁盘与运行状态已是最新', parts.length > 0 ? 'success' : 'info');
    } catch (err: any) {
      notify(err.message || '同步状态失败', 'error');
    } finally {
      setRefreshingLive(false);
    }
  }, [setRefreshingLive, setProjects, setTrashedProjects, setUnmatchedProcesses, setScanRoots, setLastScanAt, loadPortMatrix, loadGitOverview, notify]);

  const handleStopAllRunning = useCallback(async () => {
    const stoppable = runningProjects.filter((p) => !p.isSelfHub);
    await Promise.all(stoppable.map((p) => api.stopService(p.id, 'all').catch(() => {})));
    await loadData(true);
    notify(`已停止 ${stoppable.length} 个运行中的本地服务`, 'info');
  }, [runningProjects, loadData, notify]);

  const handleOpenFolder = useCallback(
    async (targetPath: string) => {
      try {
        await api.openFolder(targetPath);
        notify('已在资源管理器中打开本地文件夹', 'info');
      } catch (err: any) {
        notify(err.message || '打开本地文件夹失败', 'error');
      }
    },
    [notify]
  );

  const handleToggleLanShare = useCallback(
    async (project: Project) => {
      try {
        const wantEnable = !project.lanShare?.active;
        const nextStatus = await api.toggleProjectLanShare(project.id, { enabled: wantEnable });
        setLanStatus(nextStatus);
        await loadData(false);
        if (wantEnable) {
          const url = project.isSelfHub
            ? nextStatus.hubUrl
            : nextStatus.items.find((i) => i.projectId === project.id)?.lanUrl;
          notify(url ? `已开启「${project.name}」局域网共享：${url}` : `已开启「${project.name}」局域网共享`, 'success');
        } else {
          notify(`已关闭「${project.name}」局域网共享`, 'info');
        }
      } catch (err: any) {
        notify(err.message || '切换局域网共享失败', 'error');
      }
    },
    [setLanStatus, loadData, notify]
  );

  const handleTogglePin = useCallback(
    async (project: Project) => {
      try {
        const updated = await api.updateProject(project.id, { pinned: !project.pinned });
        setProjects((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      } catch (err: any) {
        notify(err.message || '更新置顶状态失败', 'error');
      }
    },
    [setProjects, notify]
  );

  const handleToggleAutoStart = useCallback(
    async (project: Project) => {
      try {
        const next = !project.autoStart;
        const updated = await api.updateProject(project.id, { autoStart: next });
        setProjects((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
        if (next) {
          if (systemAutoStart.supported && (!systemAutoStart.enabled || systemAutoStart.stalePath)) {
            notify(
              `已为「${project.name}」开启开机自启；Portdeck 自身尚未开启开机静默自启`,
              'info',
              {
                label: systemAutoStart.stalePath ? '修复自启' : '一键开启',
                onClick: () => {
                  void onEnableSystemAutoStart();
                },
              }
            );
          } else {
            notify(`已为「${project.name}」开启开机自启（随 Portdeck 启动自动拉起）`, 'success');
          }
        } else {
          notify(`已关闭「${project.name}」开机自启`, 'info');
        }
      } catch (err: any) {
        notify(err.message || '更新项目开机自启状态失败', 'error');
      }
    },
    [setProjects, notify, systemAutoStart.supported, systemAutoStart.enabled, systemAutoStart.stalePath, onEnableSystemAutoStart]
  );

  const handleTrashProject = useCallback(
    async (project: Project) => {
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
    },
    [setProjects, setTrashedProjects, loadPortMatrix, loadGitOverview, notify]
  );

  const handleRestoreProject = useCallback(
    async (project: Project) => {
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
    },
    [setTrashedProjects, setProjects, loadPortMatrix, loadGitOverview, notify]
  );

  const handleRestoreAllTrashed = useCallback(async () => {
    try {
      const res = await api.restoreAllTrashed();
      await loadData(true);
      notify(`已恢复 ${res.count} 个隔离项目`, 'success');
    } catch (err: any) {
      notify(err.message || '全部恢复失败', 'error');
    }
  }, [loadData, notify]);

  const handleDeleteTrashedRecord = useCallback(
    async (project: Project) => {
      try {
        await api.deleteProject(project.id);
        setTrashedProjects((prev) => prev.filter((p) => p.id !== project.id));
        notify(`已移出「${project.name}」的记录（本地文件夹保留）`, 'info');
      } catch (err: any) {
        notify(err.message || '移出记录失败', 'error');
      }
    },
    [setTrashedProjects, notify]
  );

  const handleEmptyTrashRecords = useCallback(async () => {
    try {
      const res = await api.emptyTrashRecords();
      setTrashedProjects([]);
      notify(`已清空 ${res.count} 条隔离记录（本地文件夹保留）`, 'info');
    } catch (err: any) {
      notify(err.message || '清空失败', 'error');
    }
  }, [setTrashedProjects, notify]);

  const handleRecycleDisk = useCallback(
    async (project: Project) => {
      try {
        await api.recycleProjectDisk(project.id);
        setTrashedProjects((prev) => prev.filter((p) => p.id !== project.id));
        notify(`已将「${project.name}」的本地目录移入 Windows 系统回收站`, 'success');
      } catch (err: any) {
        notify(err.message || '移入系统回收站失败', 'error');
      }
    },
    [setTrashedProjects, notify]
  );

  const handleDeleteScanRoot = useCallback(
    async (id: string) => {
      try {
        const res = await api.deleteScanRoot(id);
        setScanRoots(res.scanRoots);
        notify('已移除该监听目录', 'info');
      } catch (err: any) {
        notify(err.message || '移除目录失败', 'error');
      }
    },
    [setScanRoots, notify]
  );

  return {
    busyTarget,
    handleStart,
    handleStop,
    handleRestart,
    handleSyncDisk,
    handleStopAllRunning,
    handleOpenFolder,
    handleToggleLanShare,
    handleToggleAutoStart,
    handleTogglePin,
    handleTrashProject,
    handleRestoreProject,
    handleRestoreAllTrashed,
    handleDeleteTrashedRecord,
    handleEmptyTrashRecords,
    handleRecycleDisk,
    handleDeleteScanRoot,
  };
}
