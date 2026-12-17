import type { ProjectLanShare } from './network';

export type ProjectCategory = 'fullstack' | 'integrated' | 'frontend' | 'python-web' | 'static' | 'tool';

export type VersionLabel = 'release' | 'feat' | 'fix' | 'ui' | 'snapshot';

export interface VersionEntry {
  id: string;
  version: string;
  label: VersionLabel;
  notes: string;
  createdAt: string;
  gitCommit?: string;
}

export interface FrontendConfig {
  type: 'dev-server' | 'static-html' | 'external' | 'integrated';
  entryFile: string;
  command: string;
  cwd: string;
  port: number | null;
  url: string;
}

export interface BackendConfig {
  enabled: boolean;
  command: string;
  cwd: string;
  port: number | null;
  healthUrl: string;
}

export interface ServiceStatus {
  status: 'stopped' | 'running' | 'stopping' | 'error';
  pid: number | null;
  startedAt: string | null;
  detectedUrl: string | null;
  detectedPort: number | null;
  exitCode: number | null;
  external?: boolean;
  isSelfHub?: boolean;
  liveTitle?: string;
  processName?: string;
  commandLine?: string;
}

export interface QuickLink {
  label: string;
  path: string;
}

export interface UnmatchedProcess {
  pid: number;
  name: string;
  ports: number[];
  url: string;
  commandLine: string;
}

export interface ProjectRuntime {
  frontend: ServiceStatus;
  backend: ServiceStatus;
  combined: ServiceStatus;
  anyRunning: boolean;
}

export interface Project {
  id: string;
  name: string;
  folderName: string;
  path: string;
  description: string;
  category: ProjectCategory;
  tags: string[];
  stack: string[];
  pinned: boolean;
  autoStart?: boolean;
  colorSeed: string;
  version: string;
  versions: VersionEntry[];
  frontend: FrontendConfig;
  backend: BackendConfig;
  combinedCommand: string;
  lanShare?: ProjectLanShare;
  quickLinks?: QuickLink[];
  isSelfHub?: boolean;
  trashed?: boolean;
  trashedAt?: string | null;
  trashReason?: string;
  createdAt: string;
  updatedAt: string;
  lastOpenedAt: string | null;
  branding?: {
    pageTitle: string;
    iconDataUrl: string | null;
    htmlFile: string;
    updatedAt: string;
  };
  runtime: ProjectRuntime;
}

export interface ProjectBrandingInfo {
  supported: boolean;
  reason?: string;
  htmlFile: string;
  htmlFiles?: string[];
  title: string;
  faviconHref: string;
  faviconDataUrl: string | null;
  isViteLike: boolean;
  hasDist?: boolean;
  recommendedEmbed?: 'file' | 'inline';
}

export interface ScanRoot {
  id: string;
  label: string;
  path: string;
  addedAt: string;
}

export interface ScannedProject {
  name: string;
  folderName: string;
  path: string;
  description: string;
  category: ProjectCategory;
  stack: string[];
  tags: string[];
  version: string;
  gitCommit: string;
  frontend: FrontendConfig;
  backend: BackendConfig;
  combinedCommand: string;
  detectedReason: string;
  mtime: string;
  alreadyImported: boolean;
  isTrashed?: boolean;
  existingId: string | null;
  sourceRootLabel?: string;
  sourceRootPath?: string;
}

export interface ScanRootSummary {
  id: string;
  label: string;
  path: string;
  found: number;
  ok: boolean;
  error?: string;
}

export interface ScanResult {
  rootPath: string;
  scannedAt: string;
  totalFound: number;
  newFound: number;
  rootSummaries?: ScanRootSummary[];
  projects: ScannedProject[];
}

export interface LogEntry {
  ts: string;
  stream: 'stdout' | 'stderr' | 'system';
  text: string;
}

export interface ProjectLogs {
  frontend: LogEntry[];
  backend: LogEntry[];
  combined: LogEntry[];
}
