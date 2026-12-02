import type { GitDetail, GitOverview, Project, VersionLabel } from '../types';
import { request } from './client';

export const gitApi = {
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
};
