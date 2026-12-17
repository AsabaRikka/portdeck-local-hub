import {
  AppWindow,
  Archive,
  Broadcast,
  Browsers,
  Code,
  Cube,
  FolderOpen,
  GitBranch,
  HardDrives,
  Heartbeat,
  Stack,
  MagnifyingGlass,
  PlugsConnected,
  Plus,
  PushPin,
  Scan,
  TerminalWindow,
  Trash,
} from '@phosphor-icons/react';
import type { Project, ProjectCategory, ScanRoot } from '../../types';
import type { SystemAutoStartState } from '../../hooks/useSystemAutoStart';
import { AutoStartToggle } from './AutoStartToggle';

export type NavView = 'all' | 'running' | 'pinned' | 'ports' | 'lan' | 'git' | 'scanner' | 'trash';

interface SidebarProps {
  activeView: NavView;
  onSelectView: (view: NavView) => void;
  selectedCategory: ProjectCategory | 'all';
  onSelectCategory: (cat: ProjectCategory | 'all') => void;
  projects: Project[];
  trashedCount: number;
  conflictCount: number;
  lanShareCount: number;
  dirtyGitCount: number;
  scanRoots: ScanRoot[];
  onQuickScanRoot: (rootPath: string) => void;
  onQuickScanAll: () => void;
  onAddScanRoot: () => void;
  onDeleteScanRoot: (id: string) => void;
  systemAutoStart: SystemAutoStartState;
  onToggleSystemAutoStart: () => void;
}

const CATEGORY_META: { id: ProjectCategory; label: string; icon: typeof Stack }[] = [
  { id: 'fullstack', label: '全栈应用', icon: Stack },
  { id: 'integrated', label: '前后端一体化', icon: Cube },
  { id: 'frontend', label: '前端工程', icon: Browsers },
  { id: 'python-web', label: 'Python 服务', icon: HardDrives },
  { id: 'tool', label: '其他 / 工具服务', icon: TerminalWindow },
  { id: 'static', label: '静态页面', icon: AppWindow },
];

export function Sidebar({
  activeView,
  onSelectView,
  selectedCategory,
  onSelectCategory,
  projects,
  trashedCount,
  conflictCount,
  lanShareCount,
  dirtyGitCount,
  scanRoots,
  onQuickScanRoot,
  onQuickScanAll,
  onAddScanRoot,
  onDeleteScanRoot,
  systemAutoStart,
  onToggleSystemAutoStart,
}: SidebarProps) {
  const runningCount = projects.filter((p) => p.runtime.anyRunning).length;
  const pinnedCount = projects.filter((p) => p.pinned).length;
  const autoStartProjectCount = projects.filter((p) => !p.isSelfHub && Boolean(p.autoStart)).length;

  const countByCategory = (cat: ProjectCategory) =>
    projects.filter((p) => p.category === cat).length;

  return (
    <aside className="w-[248px] shrink-0 bg-white border-r border-[#E4E7EC] flex flex-col h-full select-none">
      {/* Brand Header */}
      <div className="h-16 px-5 flex items-center justify-between border-b border-[#EEF0F4]">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-[#111318] text-white flex items-center justify-center shadow-sm">
            <TerminalWindow size={18} weight="bold" />
          </div>
          <div>
            <div className="font-bold text-[15px] tracking-tight text-[#111318] leading-tight">
              Portdeck
            </div>
            <div className="text-[11px] font-mono text-[#868C98] leading-tight">
              LOCAL HUB
            </div>
          </div>
        </div>
        {runningCount > 0 && (
          <span
            title={`${runningCount} 个服务运行中`}
            className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200/70 text-[11px] font-mono font-medium text-emerald-700"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            {runningCount}
          </span>
        )}
      </div>

      {/* Navigation Body */}
      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
        {/* Primary Views */}
        <div>
          <div className="px-2.5 mb-2 text-[11px] font-medium text-[#868C98]">
            工作台
          </div>
          <nav className="space-y-0.5">
            <NavItem
              active={activeView === 'all' && selectedCategory === 'all'}
              onClick={() => {
                onSelectView('all');
                onSelectCategory('all');
              }}
              icon={<Code size={17} weight={activeView === 'all' ? 'fill' : 'regular'} />}
              label="全部项目"
              badge={projects.length}
            />
            <NavItem
              active={activeView === 'running'}
              onClick={() => {
                onSelectView('running');
                onSelectCategory('all');
              }}
              icon={<Heartbeat size={17} weight={activeView === 'running' ? 'fill' : 'regular'} />}
              label="运行中服务"
              badge={runningCount}
              highlightBadge={runningCount > 0}
            />
            <NavItem
              active={activeView === 'pinned'}
              onClick={() => {
                onSelectView('pinned');
                onSelectCategory('all');
              }}
              icon={<PushPin size={17} weight={activeView === 'pinned' ? 'fill' : 'regular'} />}
              label="置顶收藏"
              badge={pinnedCount}
            />
            <NavItem
              active={activeView === 'ports'}
              onClick={() => onSelectView('ports')}
              icon={<PlugsConnected size={17} weight={activeView === 'ports' ? 'fill' : 'regular'} />}
              label="端口与地址"
              warningPill={conflictCount > 0 ? `${conflictCount} 冲突` : undefined}
            />
            <NavItem
              active={activeView === 'lan'}
              onClick={() => onSelectView('lan')}
              icon={<Broadcast size={17} weight={activeView === 'lan' ? 'fill' : 'regular'} />}
              label="局域网共享"
              badge={lanShareCount > 0 ? lanShareCount : undefined}
              highlightBadge={lanShareCount > 0}
            />
            <NavItem
              active={activeView === 'git'}
              onClick={() => onSelectView('git')}
              icon={<GitBranch size={17} weight={activeView === 'git' ? 'fill' : 'regular'} />}
              label="Git 管理"
              warningPill={dirtyGitCount > 0 ? `${dirtyGitCount} 待提交` : undefined}
            />
            <NavItem
              active={activeView === 'scanner'}
              onClick={() => onSelectView('scanner')}
              icon={<Scan size={17} weight={activeView === 'scanner' ? 'fill' : 'regular'} />}
              label="Agent 目录扫描"
              accentPill="智能识别"
            />
            <NavItem
              active={activeView === 'trash'}
              onClick={() => onSelectView('trash')}
              icon={<Archive size={17} weight={activeView === 'trash' ? 'fill' : 'regular'} />}
              label="回收站 / 隔离箱"
              badge={trashedCount}
            />
          </nav>
        </div>

        {/* Category Filters */}
        <div>
          <div className="px-2.5 mb-2 text-[11px] font-medium text-[#868C98]">
            项目类型
          </div>
          <div className="space-y-0.5">
            {CATEGORY_META.map((cat) => {
              const Icon = cat.icon;
              const isSelected =
                activeView !== 'scanner' &&
                activeView !== 'ports' &&
                activeView !== 'git' &&
                activeView !== 'trash' &&
                selectedCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  onClick={() => {
                    if (
                      activeView === 'scanner' ||
                      activeView === 'ports' ||
                      activeView === 'git' ||
                      activeView === 'trash'
                    ) {
                      onSelectView('all');
                    }
                    onSelectCategory(isSelected ? 'all' : cat.id);
                  }}
                  className={`w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-[13px] font-medium transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#EFF4FF] text-[#1D4ED8]'
                      : 'text-[#4B5563] hover:bg-[#F4F5F7] hover:text-[#111318]'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon size={16} weight={isSelected ? 'fill' : 'regular'} />
                    {cat.label}
                  </span>
                  <span className="font-mono text-[11px] text-[#868C98]">
                    {countByCategory(cat.id)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Agent Scan Roots */}
        <div>
          <div className="px-2.5 mb-2 flex items-center justify-between">
            <span className="text-[11px] font-medium text-[#868C98]">
              监听 Agent 目录 ({scanRoots.length})
            </span>
            <div className="flex items-center gap-1">
              {scanRoots.length > 1 && (
                <button
                  onClick={onQuickScanAll}
                  title="一键扫描全部已配置目录"
                  className="px-1.5 py-0.5 rounded-md text-[10.5px] font-medium text-[#1D4ED8] bg-[#EFF4FF] hover:bg-[#DBEAFE] transition-colors cursor-pointer"
                >
                  扫全部
                </button>
              )}
              <button
                onClick={onAddScanRoot}
                title="添加新的 Agent 项目目录"
                className="p-1 rounded-lg text-[#6B7280] hover:text-[#1D4ED8] hover:bg-[#EFF4FF] transition-colors cursor-pointer"
              >
                <Plus size={13} weight="bold" />
              </button>
            </div>
          </div>
          <div className="space-y-1">
            {scanRoots.map((root) => (
              <div
                key={root.id}
                className="group flex items-center gap-1.5 px-2.5 py-2 rounded-xl hover:bg-[#F4F5F7] transition-colors"
              >
                <button
                  onClick={() => onQuickScanRoot(root.path)}
                  className="flex-1 min-w-0 flex items-center gap-2 text-left cursor-pointer"
                  title={`点击扫描: ${root.path}`}
                >
                  <FolderOpen size={15} className="text-[#1D4ED8] shrink-0" weight="duotone" />
                  <div className="min-w-0">
                    <div className="text-[12.5px] font-medium text-[#111318] truncate">
                      {root.label}
                    </div>
                    <div className="text-[10.5px] font-mono text-[#868C98] truncate">
                      {root.path}
                    </div>
                  </div>
                </button>
                <button
                  onClick={() => onQuickScanRoot(root.path)}
                  title="扫描此目录"
                  className="opacity-0 group-hover:opacity-100 p-1 rounded-lg text-[#1D4ED8] hover:bg-white transition-all cursor-pointer"
                >
                  <MagnifyingGlass size={13} weight="bold" />
                </button>
                {scanRoots.length > 1 && (
                  <button
                    onClick={() => onDeleteScanRoot(root.id)}
                    title="移除目录"
                    className="opacity-0 group-hover:opacity-100 p-1 rounded-lg text-[#9CA3AF] hover:text-rose-600 hover:bg-white transition-all cursor-pointer"
                  >
                    <Trash size={13} />
                  </button>
                )}
              </div>
            ))}

            <button
              onClick={onAddScanRoot}
              className="w-full mt-1.5 px-2.5 py-2 rounded-xl border border-dashed border-[#D8DCE3] hover:border-[#1D4ED8] hover:bg-[#EFF4FF]/50 text-[#64748B] hover:text-[#1D4ED8] text-[12px] font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <Plus size={13} weight="bold" />
              添加更多 Agent 目录
            </button>
          </div>
        </div>
      </div>

      {/* Footer status */}
      <div className="px-4 py-3 border-t border-[#EEF0F4] bg-[#FAFBFD]">
        <AutoStartToggle
          state={systemAutoStart}
          autoStartProjectCount={autoStartProjectCount}
          onToggle={onToggleSystemAutoStart}
        />
        <div className="flex items-center justify-between text-[11px] font-mono text-[#6B7280]">
          <span>API :4160</span>
          <span className="inline-flex items-center gap-1.5 text-emerald-700">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
            ONLINE
          </span>
        </div>
      </div>
    </aside>
  );
}

function NavItem({
  active,
  onClick,
  icon,
  label,
  badge,
  highlightBadge,
  accentPill,
  warningPill,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
  badge?: number;
  highlightBadge?: boolean;
  accentPill?: string;
  warningPill?: string;
}) {
  return (
    <button
      onClick={onClick}
      className={`w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-[13px] font-medium transition-all cursor-pointer ${
        active
          ? 'bg-[#111318] text-white shadow-xs'
          : 'text-[#4B5563] hover:bg-[#F4F5F7] hover:text-[#111318]'
      }`}
    >
      <span className="flex items-center gap-2.5">
        {icon}
        {label}
      </span>
      {warningPill ? (
        <span
          className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${
            active ? 'bg-amber-400/25 text-amber-200' : 'bg-amber-50 border border-amber-200 text-amber-700'
          }`}
        >
          {warningPill}
        </span>
      ) : accentPill ? (
        <span
          className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${
            active ? 'bg-white/15 text-white' : 'bg-[#EFF4FF] text-[#1D4ED8]'
          }`}
        >
          {accentPill}
        </span>
      ) : typeof badge === 'number' ? (
        <span
          className={`font-mono text-[11px] px-1.5 py-0.5 rounded-full ${
            highlightBadge && !active
              ? 'bg-emerald-50 text-emerald-700 font-semibold'
              : active
              ? 'bg-white/15 text-white'
              : 'text-[#868C98]'
          }`}
        >
          {badge}
        </span>
      ) : null}
    </button>
  );
}
