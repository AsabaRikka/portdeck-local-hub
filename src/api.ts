import type {
  DiscoveredDeskcraftPeer,
  GitDetail,
  GitOverview,
  LanShareStatus,
  LocalHostMeta,
  PortMatrix,
  Project,
  ProjectBrandingInfo,
  ProjectLogs,
  ProjectRuntime,
  RemoteNode,
  ScanResult,
  ScanRoot,
  UnmatchedProcess,
  VersionLabel,
} from './types';

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(options?.headers || {}) },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `请求失败 (${res.status})`);
  }
  return data as T;
}

export const api = {
  getProjects: (refresh = false) =>
    request<{
      projects: Project[];
      trashedProjects?: Project[];
      unmatchedProcesses?: UnmatchedProcess[];
      scanRoots: ScanRoot[];
      lastScanAt: string | null;
    }>(`/api/projects${refresh ? '?refresh=1' : ''}`),

  syncWithDisk: () =>
    request<{
      syncReport: {
        changed: boolean;
        removed: { id: string; name: string; folderName: string; reason: string }[];
        restored: { id: string; name: string; folderName: string }[];
        updated: { id: string; name: string; folderName: string; fields: string[] }[];
      };
      projects: Project[];
      trashedProjects: Project[];
      unmatchedProcesses: UnmatchedProcess[];
      scanRoots: ScanRoot[];
      lastScanAt: string | null;
    }>('/api/projects/sync', { method: 'POST' }),

  killExternalPid: (pid: number) =>
    request<{ ok: boolean }>('/api/system/kill-pid', {
      method: 'POST',
      body: JSON.stringify({ pid }),
    }),

  createProject: (payload: Record<string, unknown>) =>
    request<Project>('/api/projects', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  batchImport: (projects: unknown[]) =>
    request<{ imported: Project[]; skippedCount: number }>('/api/projects/batch', {
      method: 'POST',
      body: JSON.stringify({ projects }),
    }),

  updateProject: (id: string, patch: Record<string, unknown>) =>
    request<Project>(`/api/projects/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  deleteProject: (id: string) =>
    request<{ ok: boolean }>(`/api/projects/${id}`, {
      method: 'DELETE',
    }),

  trashProject: (id: string, reason = '') =>
    request<Project>(`/api/projects/${id}/trash`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),

  restoreProject: (id: string) =>
    request<Project>(`/api/projects/${id}/restore`, {
      method: 'POST',
    }),

  restoreAllTrashed: () =>
    request<{ ok: boolean; count: number }>('/api/trash/restore-all', {
      method: 'POST',
    }),

  emptyTrashRecords: () =>
    request<{ ok: boolean; count: number }>('/api/trash/empty', {
      method: 'POST',
    }),

  recycleProjectDisk: (id: string) =>
    request<{ ok: boolean }>(`/api/projects/${id}/recycle-disk`, {
      method: 'POST',
    }),

  addVersion: (
    projectId: string,
    payload: { version: string; label: VersionLabel; notes: string; setAsCurrent?: boolean }
  ) =>
    request<Project>(`/api/projects/${projectId}/versions`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  deleteVersion: (projectId: string, versionId: string) =>
    request<Project>(`/api/projects/${projectId}/versions/${versionId}`, {
      method: 'DELETE',
    }),

  startService: (projectId: string, target: 'frontend' | 'backend' | 'combined' | 'all') =>
    request<{ runtime: ProjectRuntime }>(`/api/projects/${projectId}/start`, {
      method: 'POST',
      body: JSON.stringify({ target }),
    }),

  stopService: (projectId: string, target: 'frontend' | 'backend' | 'combined' | 'all') =>
    request<{ runtime: ProjectRuntime }>(`/api/projects/${projectId}/stop`, {
      method: 'POST',
      body: JSON.stringify({ target }),
    }),

  restartService: (projectId: string, target: 'frontend' | 'backend' | 'combined') =>
    request<{ runtime: ProjectRuntime }>(`/api/projects/${projectId}/restart`, {
      method: 'POST',
      body: JSON.stringify({ target }),
    }),

  getLogs: (projectId: string) => request<ProjectLogs>(`/api/projects/${projectId}/logs`),

  clearLogs: (projectId: string, target = 'all') =>
    request<{ ok: boolean }>(`/api/projects/${projectId}/logs?target=${target}`, {
      method: 'DELETE',
    }),

  scanDirectory: (rootPath: string, maxDepth = 2) =>
    request<ScanResult>('/api/scan', {
      method: 'POST',
      body: JSON.stringify({ rootPath, maxDepth }),
    }),

  scanAllDirectories: (maxDepth = 2, rootIds?: string[]) =>
    request<ScanResult>('/api/scan-all', {
      method: 'POST',
      body: JSON.stringify({ maxDepth, rootIds }),
    }),

  inspectFolder: (folderPath: string) =>
    request<{ detected: boolean; project?: any; fallback?: any }>('/api/inspect-folder', {
      method: 'POST',
      body: JSON.stringify({ folderPath }),
    }),

  addScanRoot: (rootPath: string, label?: string) =>
    request<ScanRoot>('/api/scan-roots', {
      method: 'POST',
      body: JSON.stringify({ path: rootPath, label }),
    }),

  updateScanRoot: (id: string, payload: { label?: string; path?: string }) =>
    request<ScanRoot>(`/api/scan-roots/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  deleteScanRoot: (id: string) =>
    request<{ scanRoots: ScanRoot[] }>(`/api/scan-roots/${id}`, {
      method: 'DELETE',
    }),

  pickFolder: () =>
    request<{ path: string | null }>('/api/system/pick-folder', {
      method: 'POST',
    }),

  openFolder: (targetPath: string) =>
    request<{ ok: boolean }>('/api/system/open-folder', {
      method: 'POST',
      body: JSON.stringify({ path: targetPath }),
    }),

  openEditor: (targetPath: string) =>
    request<{ ok: boolean }>('/api/system/open-editor', {
      method: 'POST',
      body: JSON.stringify({ path: targetPath }),
    }),

  getPortMatrix: () => request<PortMatrix>('/api/ports'),

  suggestFreePort: (role: 'frontend' | 'backend', startPort?: number) =>
    request<{ port: number }>('/api/ports/suggest', {
      method: 'POST',
      body: JSON.stringify({ role, startPort }),
    }),

  updateProjectPorts: (
    projectId: string,
    payload: {
      frontendPort?: number | null;
      frontendUrl?: string;
      backendPort?: number | null;
      backendHealthUrl?: string;
    }
  ) =>
    request<Project>(`/api/projects/${projectId}/ports`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  resolvePortConflicts: () =>
    request<{
      changes: { projectId: string; name: string; role: string; oldPort: number; newPort: number }[];
      liveConflicts?: { port: number; projects: string[] }[];
      matrix: PortMatrix;
    }>('/api/ports/resolve-conflicts', {
      method: 'POST',
    }),

  getGitOverview: () => request<GitOverview>('/api/git/overview'),

  getProjectGit: (projectId: string) => request<GitDetail>(`/api/projects/${projectId}/git`),

  initProjectGit: (
    projectId: string,
    payload: { createGitignore?: boolean; initialCommit?: boolean } = {}
  ) =>
    request<GitDetail>(`/api/projects/${projectId}/git/init`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  stageGitFiles: (projectId: string, files?: string[]) =>
    request<GitDetail>(`/api/projects/${projectId}/git/stage`, {
      method: 'POST',
      body: JSON.stringify({ files }),
    }),

  unstageGitFiles: (projectId: string, files?: string[]) =>
    request<GitDetail>(`/api/projects/${projectId}/git/unstage`, {
      method: 'POST',
      body: JSON.stringify({ files }),
    }),

  discardGitFile: (projectId: string, filePath: string, untracked: boolean) =>
    request<GitDetail>(`/api/projects/${projectId}/git/discard`, {
      method: 'POST',
      body: JSON.stringify({ filePath, untracked }),
    }),

  getGitDiff: (projectId: string, filePath: string, staged: boolean, untracked: boolean) =>
    request<{ diff: string }>(`/api/projects/${projectId}/git/diff`, {
      method: 'POST',
      body: JSON.stringify({ filePath, staged, untracked }),
    }),

  getCommitDiff: (projectId: string, hash: string) =>
    request<{ diff: string }>(`/api/projects/${projectId}/git/commit/${hash}`),

  commitGit: (
    projectId: string,
    payload: {
      message: string;
      stageAll?: boolean;
      recordVersion?: boolean;
      version?: string;
      versionLabel?: VersionLabel;
    }
  ) =>
    request<{ commitHash: string; detail: GitDetail; project: Project | null }>(
      `/api/projects/${projectId}/git/commit`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  checkoutGitBranch: (projectId: string, branch: string, create = false) =>
    request<GitDetail>(`/api/projects/${projectId}/git/checkout`, {
      method: 'POST',
      body: JSON.stringify({ branch, create }),
    }),

  setGitRemote: (projectId: string, url: string) =>
    request<GitDetail>(`/api/projects/${projectId}/git/remote`, {
      method: 'POST',
      body: JSON.stringify({ url }),
    }),

  pushGit: (projectId: string) =>
    request<GitDetail>(`/api/projects/${projectId}/git/push`, { method: 'POST' }),

  pullGit: (projectId: string) =>
    request<GitDetail>(`/api/projects/${projectId}/git/pull`, { method: 'POST' }),

  fetchGit: (projectId: string) =>
    request<GitDetail>(`/api/projects/${projectId}/git/fetch`, { method: 'POST' }),

  getProjectBranding: (projectId: string) =>
    request<ProjectBrandingInfo>(`/api/projects/${projectId}/branding`),

  applyProjectBranding: (
    projectId: string,
    payload: {
      title: string;
      syncProjectName?: boolean;
      iconMode: 'svg-badge' | 'upload' | 'keep';
      badgeConfig?: {
        mode: 'letter' | 'symbol';
        text: string;
        symbol: string;
        bg: string;
        bg2?: string;
        fg: string;
        shape: 'squircle' | 'circle' | 'sharp';
      };
      uploadedDataUrl?: string;
      embedMode: 'file' | 'inline';
    }
  ) =>
    request<{
      result: {
        htmlFile: string;
        patchedHtmlFiles?: string[];
        writtenIconFile: string;
        writtenIconFiles?: string[];
        pageTitle: string;
        iconDataUrl: string | null;
      };
      project: Project;
    }>(`/api/projects/${projectId}/branding`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getLanStatus: (refresh = false) =>
    request<LanShareStatus>(`/api/lan/status${refresh ? '?refresh=1' : ''}`),

  updateLanConfig: (payload: {
    preferredIp?: string;
    shareHub?: boolean;
    hubLanPort?: number;
  }) =>
    request<LanShareStatus>('/api/lan/config', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  toggleProjectLanShare: (
    projectId: string,
    payload: { enabled?: boolean; lanPort?: number } = {}
  ) =>
    request<LanShareStatus>(`/api/lan/projects/${projectId}/toggle`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  shareAllRunningLan: () =>
    request<LanShareStatus & { startedCount: number }>('/api/lan/share-all-running', {
      method: 'POST',
    }),

  stopAllLanShares: () =>
    request<LanShareStatus>('/api/lan/stop-all', {
      method: 'POST',
    }),

  getRemoteNodes: () =>
    request<{ localHost: LocalHostMeta; nodes: RemoteNode[] }>('/api/remote-nodes'),

  discoverDeskcraftPeers: () =>
    request<{ peers: DiscoveredDeskcraftPeer[] }>('/api/remote-nodes/discover'),

  importDiscoveredPeers: (hosts?: string[]) =>
    request<{ imported: RemoteNode[]; nodes: RemoteNode[] }>('/api/remote-nodes/import-discovered', {
      method: 'POST',
      body: JSON.stringify(hosts ? { hosts } : {}),
    }),

  testRemoteNode: (payload: { nodeId?: string; host?: string; port?: number; token?: string }) =>
    request<{ ok: boolean; info: any }>('/api/remote-nodes/test', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  addRemoteNode: (payload: {
    name?: string;
    host: string;
    port?: number;
    token: string;
    scanRoots?: string[];
  }) =>
    request<RemoteNode>('/api/remote-nodes', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateRemoteNode: (
    id: string,
    payload: { name?: string; host?: string; port?: number; token?: string; scanRoots?: string[] }
  ) =>
    request<RemoteNode>(`/api/remote-nodes/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  deleteRemoteNode: (id: string) =>
    request<{ ok: boolean; nodes: RemoteNode[] }>(`/api/remote-nodes/${id}`, {
      method: 'DELETE',
    }),

  inspectRemoteNode: (id: string, scanRoots?: string[]) =>
    request<{ ok: boolean; node: RemoteNode }>(`/api/remote-nodes/${id}/inspect`, {
      method: 'POST',
      body: JSON.stringify(scanRoots ? { scanRoots } : {}),
    }),

  inspectAllRemoteNodes: () =>
    request<{ results: { id: string; ok: boolean; error?: string; node: RemoteNode }[]; nodes: RemoteNode[] }>(
      '/api/remote-nodes/inspect-all',
      { method: 'POST' }
    ),

  startRemoteProject: (
    id: string,
    payload: { projectPath: string; command: string; port?: number | null }
  ) =>
    request<{ ok: boolean; pid: number | null; command: string }>(
      `/api/remote-nodes/${id}/start-project`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  killRemotePid: (id: string, pid: number) =>
    request<{ ok: boolean }>(`/api/remote-nodes/${id}/kill-pid`, {
      method: 'POST',
      body: JSON.stringify({ pid }),
    }),

  execRemoteCommand: (id: string, payload: { command: string; cwd?: string; sessionId?: string }) =>
    request<{ stdout: string; stderr: string; exitCode: number; cwd: string }>(
      `/api/remote-nodes/${id}/exec`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),
};

export function normalizeLocalUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  return url.replace(/^(https?:\/\/)(?:127\.0\.0\.1|0\.0\.0\.0)(?::|\/|$)/i, (m, proto) =>
    m.replace(proto, proto).replace(/127\.0\.0\.1|0\.0\.0\.0/i, 'localhost')
  );
}

export function resolveFrontendUrl(project: Project): string | null {
  const { frontend, backend, runtime } = project;

  // Prefer live detected URL from running frontend/combined server
  if (runtime.frontend.status === 'running' && runtime.frontend.detectedUrl) {
    return normalizeLocalUrl(runtime.frontend.detectedUrl);
  }
  if (runtime.combined.status === 'running' && runtime.combined.detectedUrl) {
    return normalizeLocalUrl(runtime.combined.detectedUrl);
  }

  // Integrated backend serving frontend
  if (frontend.type === 'integrated') {
    if (runtime.backend.status === 'running' && runtime.backend.detectedUrl) {
      return normalizeLocalUrl(runtime.backend.detectedUrl);
    }
    if (frontend.url) return normalizeLocalUrl(frontend.url);
    if (backend.port) return `http://localhost:${backend.port}`;
    if (frontend.port) return `http://localhost:${frontend.port}`;
    return null;
  }

  // Static HTML served by Portdeck's built-in preview route
  if (frontend.type === 'static-html') {
    const entry = (frontend.entryFile || 'index.html').replace(/^\/+/, '');
    const encodedPath = entry
      .split('/')
      .map((seg) => encodeURIComponent(seg))
      .join('/');
    return `/preview/${encodeURIComponent(project.id)}/${encodedPath}`;
  }

  if (frontend.url) return normalizeLocalUrl(frontend.url);
  if (frontend.port) return `http://localhost:${frontend.port}`;
  return null;
}

export function formatRelativeTime(iso: string | null): string {
  if (!iso) return '从未';
  const diff = Date.now() - new Date(iso).getTime();
  const min = Math.floor(diff / 60000);
  if (min < 1) return '刚刚';
  if (min < 60) return `${min} 分钟前`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr} 小时前`;
  const days = Math.floor(hr / 24);
  if (days < 30) return `${days} 天前`;
  return new Date(iso).toLocaleDateString('zh-CN');
}
