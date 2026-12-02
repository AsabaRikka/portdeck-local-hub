import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '../api';
import type {
  GitOverview,
  LanShareStatus,
  LogEntry,
  PortMatrix,
  Project,
  ProjectLogs,
  ProjectRuntime,
  ScanRoot,
  UnmatchedProcess,
} from '../types';
import type { NavView } from '../components/layout/Sidebar';
import type { NotifyFn } from './useToast';

export function usePortdeckData({
  activeView,
  notify,
  onAfterLoad,
}: {
  activeView: NavView;
  notify: NotifyFn;
  onAfterLoad?: () => void;
}) {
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
  const [logsByProject, setLogsByProject] = useState<Record<string, ProjectLogs>>({});
  const [loading, setLoading] = useState(true);

  const loadPortMatrix = useCallback(async () => {
    setPortLoading(true);
    try {
      setPortMatrix(await api.getPortMatrix());
    } catch {
      // silent background probe failure
    } finally {
      setPortLoading(false);
    }
  }, []);

  const loadGitOverview = useCallback(async () => {
    setGitLoading(true);
    try {
      setGitOverview(await api.getGitOverview());
    } catch {
      // silent background failure
    } finally {
      setGitLoading(false);
    }
  }, []);

  const loadLanStatus = useCallback(async (force = false) => {
    setLanLoading(true);
    try {
      setLanStatus(await api.getLanStatus(force));
    } catch {
      // silent background failure
    } finally {
      setLanLoading(false);
    }
  }, []);

  const loadData = useCallback(
    async (forceRefresh = false) => {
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
        onAfterLoad?.();
      } catch (err: any) {
        notify(err.message || '加载项目列表失败', 'error');
      } finally {
        setLoading(false);
        setRefreshingLive(false);
      }
    },
    [notify, loadPortMatrix, loadGitOverview, loadLanStatus, onAfterLoad]
  );

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (activeView === 'ports') loadPortMatrix();
    else if (activeView === 'lan') loadLanStatus(true);
    else if (activeView === 'git') loadGitOverview();
    else if (activeView === 'running') loadData(true);
  }, [activeView, loadPortMatrix, loadLanStatus, loadGitOverview, loadData]);

  // Real-time SSE stream for process status, live logs, and background refresh
  useEffect(() => {
    const es = new EventSource('/api/events');

    es.addEventListener('status', (ev) => {
      try {
        const { projectId, runtime } = JSON.parse((ev as MessageEvent).data) as {
          projectId: string;
          runtime: ProjectRuntime;
        };
        setProjects((prev) => prev.map((p) => (p.id === projectId ? { ...p, runtime } : p)));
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
          loadLanStatus(false);
        })
        .catch(() => {});
    };

    es.addEventListener('live-refresh', syncLive);
    es.addEventListener('connected', syncLive);

    return () => {
      es.close();
    };
  }, [loadPortMatrix, loadGitOverview, loadLanStatus]);

  const gitSummaryById = useMemo(() => {
    const map = new Map<string, GitOverview['items'][number]>();
    for (const item of gitOverview?.items || []) {
      map.set(item.projectId, item);
    }
    return map;
  }, [gitOverview]);

  const conflictPortsSet = useMemo(() => new Set(portMatrix?.conflictPorts || []), [portMatrix]);

  const runningProjects = useMemo(() => projects.filter((p) => p.runtime.anyRunning), [projects]);

  return {
    projects,
    setProjects,
    trashedProjects,
    setTrashedProjects,
    unmatchedProcesses,
    setUnmatchedProcesses,
    refreshingLive,
    setRefreshingLive,
    scanRoots,
    setScanRoots,
    lastScanAt,
    setLastScanAt,
    portMatrix,
    portLoading,
    gitOverview,
    gitLoading,
    lanStatus,
    setLanStatus,
    lanLoading,
    logsByProject,
    setLogsByProject,
    loading,
    loadData,
    loadPortMatrix,
    loadGitOverview,
    loadLanStatus,
    gitSummaryById,
    conflictPortsSet,
    runningProjects,
  };
}
