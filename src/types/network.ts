import type { FrontendConfig, ProjectCategory } from './project';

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

export interface PortBinding {
  key: string;
  projectId: string;
  projectName: string;
  folderName: string;
  category: ProjectCategory;
  role: 'frontend' | 'backend' | 'fullstack-single' | 'system';
  port: number;
  configuredPort?: number | null;
  livePort?: number | null;
  pinned?: boolean;
  managedRunning: boolean;
  isExternalLive?: boolean;
  managedPid: number | null;
  url: string;
  plannedAction?: 'keep' | 'reassign' | 'restart-needed';
}

export interface PortConflictGroup {
  port: number;
  isListening: boolean;
  externalPid: number | null;
  reason: 'live-vs-idle' | 'idle-vs-idle' | 'live-vs-live';
  reasonLabel: string;
  autoResolvable: boolean;
  recommendedPlan: string;
  bindings: PortBinding[];
}

export interface PortResolveChange {
  projectId: string;
  name: string;
  role: string;
  oldPort: number;
  newPort: number;
  restarted?: boolean;
}

export interface PortResolveSkippedLive {
  projectId: string;
  name: string;
  role: string;
  port: number;
  pid: number | null;
  isExternalLive: boolean;
  reason: string;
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
  conflicts?: PortConflictGroup[];
  projectRows: PortProjectRow[];
}
