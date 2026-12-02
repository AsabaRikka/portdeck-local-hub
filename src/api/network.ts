import type {
  DiscoveredDeskcraftPeer,
  LanShareStatus,
  LocalHostMeta,
  PortMatrix,
  Project,
  RemoteNode,
} from '../types';
import { request } from './client';

export const networkApi = {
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

  resolvePortConflicts: (options?: { port?: number; autoRestartRunning?: boolean }) =>
    request<{
      changes: {
        projectId: string;
        name: string;
        role: string;
        oldPort: number;
        newPort: number;
        restarted?: boolean;
      }[];
      skippedLive?: {
        projectId: string;
        name: string;
        role: string;
        port: number;
        pid: number | null;
        isExternalLive: boolean;
        reason: string;
      }[];
      liveConflicts?: { port: number; projects: string[]; reasonLabel?: string }[];
      matrix: PortMatrix;
    }>('/api/ports/resolve-conflicts', {
      method: 'POST',
      body: JSON.stringify(options || {}),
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
