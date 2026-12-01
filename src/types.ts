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

export interface ProjectLanShare {
  active: boolean;
  lanPort: number | null;
  lanUrl: string | null;
  tailscaleUrl?: string | null;
  requestCount: number;
  lastAccessAt: string | null;
}

export interface NetworkInterfaceInfo {
  name: string;
  address: string;
  netmask: string;
  kind: 'lan' | 'vpn' | 'virtual';
  label: string;
  recommended: boolean;
}

export interface LanShareItem {
  projectId: string;
  name: string;
  folderName: string;
  category: ProjectCategory;
  running: boolean;
  localPort: number | null;
  localUrl: string;
  enabled: boolean;
  active: boolean;
  lanPort: number | null;
  lanUrl: string | null;
  tailscaleUrl?: string | null;
  requestCount: number;
  lastAccessAt: string | null;
}

export interface LanShareStatus {
  interfaces: NetworkInterfaceInfo[];
  activeIp: string;
  lanIp?: string | null;
  tailscaleIp?: string | null;
  preferredIp: string;
  shareHub: boolean;
  hubLanPort: number;
  hubUrl: string | null;
  hubTailscaleUrl?: string | null;
  hubRequestCount: number;
  activeCount: number;
  activePorts: number[];
  items: LanShareItem[];
}

export interface LocalHostMeta {
  hostname: string;
  lanIp: string | null;
  tailscaleIp: string | null;
}

export interface RemoteDriveInfo {
  name: string;
  label: string;
  totalGB: number;
  freeGB: number;
}

export interface RemoteLiveService {
  pid: number;
  name: string;
  ports: number[];
  commandLine: string;
  url: string;
}

export interface RemoteDiscoveredProject {
  name: string;
  folderName: string;
  rootPath: string;
  path: string;
  description: string;
  category: string;
  stack: string[];
  command: string;
  port: number | null;
  livePort: number | null;
  livePid: number | null;
  running: boolean;
  openUrl: string;
  gitBranch: string;
  updatedAt: string;
}

export interface RemoteAgentSession {
  id: string;
  harness: string;
  title: string;
  cwd?: string;
  path: string;
  sizeKB?: number;
  updatedAt: string;
}

export interface RemoteNodeSnapshot {
  online: boolean;
  info?: {
    nodeName?: string;
    hostname?: string;
    platform?: string;
    allowTerminal?: boolean;
    allowWrite?: boolean;
    network?: {
      hostname?: string;
      tailscale?: { iface: string; ip: string }[];
      lan?: { iface: string; ip: string }[];
    };
  };
  systemStats?: {
    hostname: string;
    osCaption: string;
    memTotalGB: number;
    memFreeGB: number;
    drives: RemoteDriveInfo[];
  } | null;
  scanRoots: string[];
  liveServices: RemoteLiveService[];
  projects: RemoteDiscoveredProject[];
  sessions: RemoteAgentSession[];
  warning?: string;
  inspectedAt: string;
}

export interface RemoteNode {
  id: string;
  name: string;
  host: string;
  port: number;
  tokenMasked: string;
  hasToken: boolean;
  scanRoots: string[];
  online: boolean;
  lastSyncedAt: string | null;
  lastSnapshot: RemoteNodeSnapshot | null;
  lastError?: string;
  createdAt: string;
  updatedAt: string;
}

export interface DiscoveredDeskcraftPeer {
  name: string;
  host: string;
  port: number;
  tokenMasked: string;
  source: string;
  alreadyAdded: boolean;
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

export interface PortBinding {
  key: string;
  projectId: string;
  projectName: string;
  folderName: string;
  category: ProjectCategory;
  role: 'frontend' | 'backend' | 'fullstack-single' | 'system';
  port: number;
  managedRunning: boolean;
  managedPid: number | null;
  url: string;
}

export interface PortNode {
  port: number;
  status: 'managed-live' | 'external-occupied' | 'conflict' | 'idle' | 'system';
  hasConflict: boolean;
  isListening: boolean;
  isExternalOccupied: boolean;
  externalPid: number | null;
  roles: string[];
  bindings: PortBinding[];
}

export interface PortProjectRow {
  projectId: string;
  name: string;
  folderName: string;
  path: string;
  category: ProjectCategory;
  version: string;
  frontend: {
    type: FrontendConfig['type'];
    port: number | null;
    editablePort: boolean;
    url: string;
    listening: boolean;
    conflict: boolean;
    managedRunning: boolean;
  };
  backend: {
    enabled: boolean;
    port: number | null;
    url: string;
    listening: boolean;
    conflict: boolean;
    managedRunning: boolean;
  };
}

export interface PortMatrix {
  checkedAt: string;
  hubPort: number;
  summary: {
    totalPorts: number;
    activeListening: number;
    conflictPorts: number;
    externalOccupied: number;
  };
  portNodes: PortNode[];
  conflictPorts: number[];
  projectRows: PortProjectRow[];
}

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


