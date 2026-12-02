import type { ProjectCategory } from './project';

export interface GitCommitSummary {
  hash: string;
  shortHash: string;
  subject: string;
  author: string;
  relativeDate: string;
  isoDate?: string;
  refs?: string[];
}

export interface GitFileStatus {
  path: string;
  indexStatus: string;
  workTreeStatus: string;
  staged: boolean;
  unstaged: boolean;
  untracked: boolean;
  statusCode: string;
  statusLabel: string;
}

export interface GitBranchInfo {
  name: string;
  current: boolean;
}

export interface GitSummary {
  isRepo: boolean;
  error?: string;
  branch: string | null;
  dirtyCount: number;
  stagedCount: number;
  unstagedCount: number;
  untrackedCount: number;
  ahead: number;
  behind: number;
  hasRemote: boolean;
  remoteUrl: string;
  lastCommit: GitCommitSummary | null;
}

export interface GitDetail extends GitSummary {
  files: GitFileStatus[];
  branches: GitBranchInfo[];
  commits: GitCommitSummary[];
}

export interface GitOverviewItem extends GitSummary {
  projectId: string;
  name: string;
  folderName: string;
  path: string;
  category: ProjectCategory;
  version: string;
}

export interface GitOverview {
  checkedAt: string;
  summary: {
    totalProjects: number;
    repoCount: number;
    uninitializedCount: number;
    dirtyRepos: number;
    aheadRepos: number;
  };
  items: GitOverviewItem[];
}
