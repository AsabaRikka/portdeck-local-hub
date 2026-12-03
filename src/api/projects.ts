import type {
  Project,
  ProjectBrandingInfo,
  ProjectLogs,
  ProjectRuntime,
  ScanResult,
  ScanRoot,
  UnmatchedProcess,
  VersionLabel,
} from '../types';
import { request } from './client';

export const projectsApi = {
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

  getAutoStart: () =>
    request<{
      supported: boolean;
      enabled: boolean;
      silent: boolean;
      shortcutPath: string;
      stalePath?: boolean;
    }>('/api/system/autostart'),

  setAutoStart: (enabled: boolean) =>
    request<{
      supported: boolean;
      enabled: boolean;
      silent: boolean;
      shortcutPath: string;
      stalePath?: boolean;
    }>('/api/system/autostart', {
      method: 'POST',
      body: JSON.stringify({ enabled }),
    }),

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
};
