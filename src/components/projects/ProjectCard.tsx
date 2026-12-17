import {
  AppWindow,
  Archive,
  ArrowSquareOut,
  Broadcast,
  Browsers,
  ClockCounterClockwise,
  Copy,
  Cube,
  Eye,
  FolderOpen,
  GitBranch,
  HardDrives,
  PaintBrush,
  Play,
  Power,
  PushPin,
  Stack,
  Stop,
  Terminal,
  Warning,
} from '@phosphor-icons/react';
import { motion } from 'motion/react';
import type { GitSummary, Project, ProjectCategory } from '../../types';
import { normalizeLocalUrl, resolveFrontendUrl } from '../../api';

interface ProjectCardProps {
  project: Project;
  gitSummary?: GitSummary;
  conflictPorts: Set<number>;
  busyTarget: string | null;
  onOpenInspector: (project: Project, tab?: 'overview' | 'logs' | 'git' | 'versions' | 'config') => void;
  onOpenBranding: (project: Project) => void;
  onOpenPortManager: () => void;
  onToggleLanShare: (project: Project) => void;
  onToggleAutoStart: (project: Project) => void;
  onTogglePin: (project: Project) => void;
  onTrash: (project: Project) => void;
  onStart: (project: Project, target: 'frontend' | 'backend' | 'combined' | 'all') => void;
  onStop: (project: Project, target: 'frontend' | 'backend' | 'combined' | 'all') => void;
  onOpenPreview: (project: Project, url: string) => void;
  onOpenFolder: (project: Project) => void;
  onCopyText: (text: string, label: string) => void;
}

const CATEGORY_STYLE: Record<
  ProjectCategory,
  { label: string; strip: string; iconBg: string; iconText: string; icon: typeof Stack }
> = {
  fullstack: {
    label: '全栈应用',
    strip: 'from-[#EFF4FF] via-[#F5F8FF] to-white',
    iconBg: 'bg-[#1D4ED8]',
    iconText: 'text-white',
    icon: Stack,
  },
  integrated: {
    label: '前后端一体化',
    strip: 'from-[#EEF2FF] via-[#F5F7FF] to-white',
    iconBg: 'bg-[#3730A3]',
    iconText: 'text-white',
    icon: Cube,
  },
  frontend: {
    label: '前端工程',
    strip: 'from-[#F1F5F9] via-[#F8FAFC] to-white',
    iconBg: 'bg-[#111318]',
    iconText: 'text-white',
    icon: Browsers,
  },
  'python-web': {
    label: 'Python Web',
    strip: 'from-[#ECFDF5] via-[#F4FDF9] to-white',
    iconBg: 'bg-[#047857]',
    iconText: 'text-white',
    icon: HardDrives,
  },
  static: {
    label: '静态前端',
    strip: 'from-[#F8FAFC] via-[#FAFAFB] to-white',
    iconBg: 'bg-[#475569]',
    iconText: 'text-white',
    icon: AppWindow,
  },
  tool: {
    label: '本地工具',
    strip: 'from-[#F4F5F7] via-[#FAFAFB] to-white',
    iconBg: 'bg-[#334155]',
    iconText: 'text-white',
    icon: Terminal,
  },
};

export function ProjectCard({
  project,
  gitSummary,
  conflictPorts,
  busyTarget,
  onOpenInspector,
  onOpenBranding,
  onOpenPortManager,
  onToggleLanShare,
  onToggleAutoStart,
  onTogglePin,
  onTrash,
  onStart,
  onStop,
  onOpenPreview,
  onOpenFolder,
  onCopyText,
}: ProjectCardProps) {
  const meta = CATEGORY_STYLE[project.category] || CATEGORY_STYLE.frontend;
  const CategoryIcon = meta.icon;

  const rt = project.runtime;
  const isFrontendRunning = rt.frontend.status === 'running' || rt.combined.status === 'running';
  const isBackendRunning = rt.backend.status === 'running' || rt.combined.status === 'running';
  const isAnyRunning = rt.anyRunning;

  const frontendUrl = resolveFrontendUrl(project);
  const fullFrontendUrl = frontendUrl
    ? frontendUrl.startsWith('/')
      ? normalizeLocalUrl(`${window.location.origin}${frontendUrl}`)
      : normalizeLocalUrl(frontendUrl)
    : null;

  const fePort = rt.frontend.detectedPort || rt.combined.detectedPort || project.frontend.port;
  const bePort = rt.backend.detectedPort || rt.combined.detectedPort || project.backend.port;
  const backendUrl = project.backend.enabled
    ? normalizeLocalUrl(rt.backend.detectedUrl || project.backend.healthUrl || (bePort ? `http://localhost:${bePort}` : null))
    : null;

  const feConflict = Boolean(
    fePort && project.frontend.type !== 'static-html' && conflictPorts.has(fePort)
  );
  const beConflict = Boolean(bePort && project.backend.enabled && conflictPorts.has(bePort));

  const canDirectOpenFrontend =
    project.frontend.type === 'static-html' ||
    project.frontend.type === 'external' ||
    isFrontendRunning ||
    (project.frontend.type === 'integrated' && isBackendRunning) ||
    (rt.backend.status === 'running' && Boolean(rt.backend.liveTitle));

  const hasSeparateBackend = project.backend.enabled && Boolean(project.backend.command);
  const hasFrontendDevServer =
    project.frontend.type === 'dev-server' && Boolean(project.frontend.command);
  const canAutoStart =
    !project.isSelfHub &&
    Boolean(
      project.combinedCommand?.trim() ||
        (project.backend.enabled && project.backend.command?.trim()) ||
        project.frontend.command?.trim()
    );

  const handlePrimaryFrontendClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (canDirectOpenFrontend && frontendUrl) {
      window.open(frontendUrl, '_blank', 'noopener,noreferrer');
      return;
    }
    if (project.combinedCommand) {
      onStart(project, 'combined');
    } else if (hasFrontendDevServer) {
      onStart(project, 'frontend');
    } else if (hasSeparateBackend) {
      onStart(project, 'backend');
    } else if (frontendUrl) {
      window.open(frontendUrl, '_blank', 'noopener,noreferrer');
    }
  };

  const handleBackendClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (project.combinedCommand) {
      if (isAnyRunning) onStop(project, 'all');
      else onStart(project, 'combined');
      return;
    }
    if (hasSeparateBackend) {
      if (isBackendRunning) onStop(project, 'backend');
      else onStart(project, 'backend');
    } else if (hasFrontendDevServer) {
      if (isFrontendRunning) onStop(project, 'frontend');
      else onStart(project, 'frontend');
    }
  };

  const livePort =
    rt.frontend.detectedPort ||
    rt.combined.detectedPort ||
    rt.backend.detectedPort ||
    null;
  const liveTitle =
    rt.frontend.liveTitle ||
    rt.combined.liveTitle ||
    rt.backend.liveTitle ||
    '';
  const showLiveTitle = Boolean(liveTitle && liveTitle.trim() !== project.name.trim());
  const isExternalRunning =
    Boolean(rt.frontend.external || rt.backend.external);
  const livePid = rt.frontend.pid || rt.combined.pid || rt.backend.pid;

  const baseOpenOrigin =
    frontendUrl && /^https?:\/\//i.test(frontendUrl)
      ? frontendUrl.replace(/\/+$/, '')
      : backendUrl && /^https?:\/\//i.test(backendUrl)
      ? backendUrl.replace(/\/+$/, '')
      : null;

  return (
    <motion.article
      layout
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
      onClick={() => onOpenInspector(project, 'overview')}
      className={`group relative bg-white rounded-2xl border transition-all duration-200 flex flex-col overflow-hidden cursor-pointer ${
        isAnyRunning
          ? 'border-emerald-300/80 shadow-[0_2px_10px_rgba(16,185,129,0.08),0_10px_28px_-14px_rgba(15,23,42,0.08)]'
          : 'border-[#E4E7EC] hover:border-[#1D4ED8]/35 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_8px_24px_-16px_rgba(15,23,42,0.08)] hover:shadow-[0_4px_16px_-4px_rgba(29,78,216,0.10)]'
      }`}
    >
      {/* Visual Architectural Header Strip */}
      <div
        className={`relative px-4 py-3 bg-gradient-to-r ${meta.strip} border-b border-[#EEF0F4] flex items-center justify-between gap-2`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenBranding(project);
            }}
            title="点击自定义该前端的网页图标与标题"
            className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 shadow-xs overflow-hidden transition-transform hover:scale-105 cursor-pointer ${
              project.branding?.iconDataUrl ? 'bg-white border border-[#E4E7EC]' : `${meta.iconBg} ${meta.iconText}`
            }`}
          >
            {project.branding?.iconDataUrl ? (
              <img
                src={project.branding.iconDataUrl}
                alt={project.name}
                className="w-full h-full object-cover"
              />
            ) : (
              <CategoryIcon size={16} weight="duotone" />
            )}
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="text-[11px] font-medium text-[#525866] whitespace-nowrap shrink-0">
                {meta.label}
              </span>
              <span className="text-[#CBD5E1] shrink-0">·</span>
              <span
                className="text-[11px] font-mono text-[#64748B] truncate"
                title={project.path}
              >
                {project.folderName}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {isAnyRunning && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                const openTarget = frontendUrl || backendUrl;
                if (openTarget) window.open(openTarget, '_blank', 'noopener,noreferrer');
              }}
              title={
                isExternalRunning
                  ? `外部进程运行中 (PID ${livePid || '-'}) · 点击访问`
                  : `Portdeck 托管运行中 (PID ${livePid || '-'}) · 点击访问`
              }
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10.5px] font-mono font-semibold hover:bg-emerald-100 transition-colors cursor-pointer whitespace-nowrap"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              {livePort ? `:${livePort}` : 'LIVE'}
            </button>
          )}

          {canAutoStart && project.autoStart && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                onToggleAutoStart(project);
              }}
              title="已开启开机自启（随 Portdeck 启动自动拉起服务），点击关闭"
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-700 text-[10.5px] font-medium hover:bg-indigo-100 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Power size={10.5} weight="bold" />
              自启
            </button>
          )}

          {(feConflict || beConflict) && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                onOpenPortManager();
              }}
              title="检测到端口冲突，点击进入端口可视化管理"
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-700 text-[10.5px] font-medium hover:bg-amber-100 transition-colors cursor-pointer"
            >
              <Warning size={11} weight="fill" />
              端口冲突
            </button>
          )}

          <button
            onClick={(e) => {
              e.stopPropagation();
              onTogglePin(project);
            }}
            title={project.pinned ? '取消置顶' : '置顶项目'}
            className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
              project.pinned
                ? 'text-[#1D4ED8] bg-[#EFF4FF]'
                : 'text-[#9CA3AF] opacity-60 group-hover:opacity-100 hover:text-[#111318] hover:bg-white'
            }`}
          >
            <PushPin size={14} weight={project.pinned ? 'fill' : 'regular'} />
          </button>

          {!project.isSelfHub && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                onTrash(project);
              }}
              title="放入回收站 / 隔离箱（不删除本地文件）"
              className="p-1.5 rounded-lg text-[#9CA3AF] opacity-0 group-hover:opacity-100 hover:text-rose-600 hover:bg-rose-50 transition-all cursor-pointer"
            >
              <Archive size={14} />
            </button>
          )}
        </div>
      </div>

      {/* Main Content */}
      <div className="p-4 flex-1 flex flex-col">
        <div className="flex items-start justify-between gap-2 mb-1">
          <h3 className="font-semibold text-[15px] text-[#111318] leading-snug line-clamp-1 group-hover:text-[#1D4ED8] transition-colors">
            {project.name}
          </h3>
          <button
            onClick={(e) => {
              e.stopPropagation();
              onOpenInspector(project, 'versions');
            }}
            title={`当前版本 v${project.version} · 点击管理版本记录`}
            className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#F4F5F7] hover:bg-[#EFF4FF] hover:text-[#1D4ED8] text-[#4B5563] text-[11px] font-mono font-medium transition-colors cursor-pointer"
          >
            v{project.version}
          </button>
        </div>

        <p className="text-[12.5px] text-[#64748B] leading-relaxed line-clamp-2 mb-3 min-h-[36px]">
          {project.description || '本地 Agent 构建的 Web 项目，点击卡片查看详情与运行配置。'}
        </p>

        {showLiveTitle && (
          <div
            className="mb-2.5 px-2.5 py-1 rounded-lg bg-emerald-50/75 border border-emerald-200/70 text-[11.5px] text-emerald-800 truncate"
            title={`当前运行页面标题：${liveTitle}`}
          >
            实时页：{liveTitle}
          </div>
        )}

        {/* Address & Dual-Port Telemetry Box */}
        <div
          onClick={(e) => e.stopPropagation()}
          className="rounded-xl bg-[#F8FAFC] border border-[#EAECF0] px-2.5 py-2 mb-3 space-y-1.5 text-[11.5px] font-mono"
        >
          {/* Single-port integrated service vs Dual-port frontend/backend */}
          {(() => {
            const sameUrl =
              project.backend.enabled &&
              fullFrontendUrl &&
              backendUrl &&
              fullFrontendUrl.replace(/^https?:\/\/(127\.0\.0\.1|localhost)/i, 'localhost').replace(/\/+$/, '') ===
                backendUrl.replace(/^https?:\/\/(127\.0\.0\.1|localhost)/i, 'localhost').replace(/\/+$/, '');

            if (sameUrl) {
              return (
                <div className="flex items-center justify-between gap-1.5 min-w-0">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                        isAnyRunning
                          ? 'bg-emerald-500 animate-pulse'
                          : feConflict || beConflict
                          ? 'bg-amber-500'
                          : 'bg-[#CBD5E1]'
                      }`}
                    />
                    <span className="text-[10px] font-sans font-semibold px-1.5 py-0.2 rounded bg-white border border-[#E4E7EC] text-[#1D4ED8] shrink-0">
                      前后端
                    </span>
                    <a
                      href={frontendUrl || backendUrl || '#'}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#334155] hover:text-[#1D4ED8] hover:underline truncate"
                      title={fullFrontendUrl || backendUrl || ''}
                    >
                      {(fullFrontendUrl || backendUrl || '').replace(/^https?:\/\//, '')}
                    </a>
                  </div>
                  <button
                    onClick={() => onCopyText(fullFrontendUrl || backendUrl || '', '访问地址')}
                    title="复制访问地址"
                    className="p-1 rounded text-[#94A3B8] hover:text-[#111318] hover:bg-white shrink-0 cursor-pointer"
                  >
                    <Copy size={12} />
                  </button>
                </div>
              );
            }

            return (
              <>
                {/* Frontend Address Row */}
                <div className="flex items-center justify-between gap-1.5 min-w-0">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                        isFrontendRunning || project.frontend.type === 'static-html'
                          ? 'bg-emerald-500'
                          : feConflict
                          ? 'bg-amber-500'
                          : 'bg-[#CBD5E1]'
                      }`}
                    />
                    <span className="text-[10px] font-sans font-semibold px-1.5 py-0.2 rounded bg-white border border-[#E4E7EC] text-[#1D4ED8] shrink-0">
                      前端
                    </span>
                    {fullFrontendUrl ? (
                      <a
                        href={frontendUrl || '#'}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[#334155] hover:text-[#1D4ED8] hover:underline truncate"
                        title={fullFrontendUrl}
                      >
                        {project.frontend.type === 'static-html'
                          ? `:4160/preview/${project.frontend.entryFile || 'index.html'}`
                          : fullFrontendUrl.replace(/^https?:\/\//, '')}
                      </a>
                    ) : (
                      <span className="text-[#94A3B8]">未配置地址</span>
                    )}
                  </div>
                  {fullFrontendUrl && (
                    <button
                      onClick={() => onCopyText(fullFrontendUrl, '前端地址')}
                      title="复制前端地址"
                      className="p-1 rounded text-[#94A3B8] hover:text-[#111318] hover:bg-white shrink-0 cursor-pointer"
                    >
                      <Copy size={12} />
                    </button>
                  )}
                </div>

                {/* Backend Address Row (only if backend enabled) */}
                {project.backend.enabled && (
                  <div className="flex items-center justify-between gap-1.5 min-w-0">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                          isBackendRunning
                            ? 'bg-emerald-500 animate-pulse'
                            : beConflict
                            ? 'bg-amber-500'
                            : 'bg-[#CBD5E1]'
                        }`}
                      />
                      <span className="text-[10px] font-sans font-semibold px-1.5 py-0.2 rounded bg-white border border-[#E4E7EC] text-emerald-700 shrink-0">
                        后端
                      </span>
                      {backendUrl ? (
                        <a
                          href={backendUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[#334155] hover:text-emerald-700 hover:underline truncate"
                          title={backendUrl}
                        >
                          {backendUrl.replace(/^https?:\/\//, '')}
                        </a>
                      ) : (
                        <span className="text-[#94A3B8]">动态端口</span>
                      )}
                    </div>
                    {backendUrl && (
                      <button
                        onClick={() => onCopyText(backendUrl, '后端地址')}
                        title="复制后端地址"
                        className="p-1 rounded text-[#94A3B8] hover:text-[#111318] hover:bg-white shrink-0 cursor-pointer"
                      >
                        <Copy size={12} />
                      </button>
                    )}
                  </div>
                )}
              </>
            );
          })()}

          {/* Quick Sub-App Links (e.g. ?app=workspace) */}
          {project.quickLinks && project.quickLinks.length > 0 && baseOpenOrigin && (
            <div className="flex flex-wrap items-center gap-1 pt-1 border-t border-[#EEF0F4]">
              {project.quickLinks.map((ql) => {
                const href = /^https?:\/\//i.test(ql.path)
                  ? ql.path
                  : `${baseOpenOrigin}${ql.path.startsWith('/') ? ql.path : `/${ql.path}`}`;
                return (
                  <a
                    key={ql.label}
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white hover:bg-[#EFF4FF] border border-[#E4E7EC] hover:border-[#1D4ED8]/40 text-[10.5px] font-sans font-medium text-[#334155] hover:text-[#1D4ED8] transition-colors"
                    title={href}
                  >
                    <ArrowSquareOut size={10} weight="bold" />
                    {ql.label}
                  </a>
                );
              })}
            </div>
          )}

          {/* Active LAN & Tailscale Share URL Rows */}
          {project.lanShare?.active && (project.lanShare.lanUrl || project.lanShare.tailscaleUrl) && (
            <div className="space-y-1.5 pt-1 border-t border-[#EEF0F4]">
              {project.lanShare.lanUrl && (
                <div className="flex items-center justify-between gap-1.5 min-w-0">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                    <span className="text-[10px] font-sans font-semibold px-1.5 py-0.2 rounded bg-emerald-50 border border-emerald-200 text-emerald-700 shrink-0">
                      局域网
                    </span>
                    <a
                      href={project.lanShare.lanUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-emerald-700 hover:text-emerald-900 hover:underline truncate"
                      title={`局域网地址：${project.lanShare.lanUrl}`}
                    >
                      {project.lanShare.lanUrl.replace(/^https?:\/\//, '')}
                    </a>
                  </div>
                  <button
                    onClick={() => onCopyText(project.lanShare!.lanUrl!, '局域网地址')}
                    title="复制局域网地址"
                    className="p-1 rounded text-[#94A3B8] hover:text-[#111318] hover:bg-white shrink-0 cursor-pointer"
                  >
                    <Copy size={12} />
                  </button>
                </div>
              )}
              {project.lanShare.tailscaleUrl &&
                project.lanShare.tailscaleUrl !== project.lanShare.lanUrl && (
                  <div className="flex items-center justify-between gap-1.5 min-w-0">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#1D4ED8] shrink-0" />
                      <span className="text-[10px] font-sans font-semibold px-1.5 py-0.2 rounded bg-[#EFF4FF] border border-[#1D4ED8]/25 text-[#1D4ED8] shrink-0">
                        Tailscale
                      </span>
                      <a
                        href={project.lanShare.tailscaleUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[#1D4ED8] hover:text-[#1E40AF] hover:underline truncate"
                        title={`Tailscale 地址：${project.lanShare.tailscaleUrl}`}
                      >
                        {project.lanShare.tailscaleUrl.replace(/^https?:\/\//, '')}
                      </a>
                    </div>
                    <button
                      onClick={() => onCopyText(project.lanShare!.tailscaleUrl!, 'Tailscale 地址')}
                      title="复制 Tailscale 地址"
                      className="p-1 rounded text-[#94A3B8] hover:text-[#111318] hover:bg-white shrink-0 cursor-pointer"
                    >
                      <Copy size={12} />
                    </button>
                  </div>
                )}
            </div>
          )}

          {/* Local Directory Path Row */}
          <div className="flex items-center justify-between gap-1.5 min-w-0 pt-1 border-t border-[#EEF0F4]">
            <div className="flex items-center gap-1.5 min-w-0 text-[#64748B]">
              <FolderOpen size={12} className="shrink-0 text-[#94A3B8]" />
              <span className="truncate text-[11px]" title={project.path}>
                {project.path}
              </span>
            </div>
            <button
              onClick={() => onCopyText(project.path, '本地路径')}
              title="复制项目本地路径"
              className="p-1 rounded text-[#94A3B8] hover:text-[#111318] hover:bg-white shrink-0 cursor-pointer"
            >
              <Copy size={12} />
            </button>
          </div>
        </div>

        {/* Tech Stack & Git Status Row */}
        <div className="flex flex-wrap items-center justify-between gap-1.5 mt-auto">
          <div className="flex flex-wrap items-center gap-1.5">
            {project.stack.slice(0, 3).map((tech) => (
              <span
                key={tech}
                className="px-2 py-0.5 rounded-md bg-[#F4F5F7] text-[#475569] text-[11px] font-mono"
              >
                {tech}
              </span>
            ))}
            {project.stack.length > 3 && (
              <span className="text-[11px] font-mono text-[#94A3B8]">
                +{project.stack.length - 3}
              </span>
            )}
          </div>

          {gitSummary && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                onOpenInspector(project, 'git');
              }}
              title={
                gitSummary.isRepo
                  ? `分支 ${gitSummary.branch} · ${gitSummary.dirtyCount} 个未提交改动`
                  : '点击一键初始化 Git 仓库'
              }
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-mono border transition-colors cursor-pointer ${
                !gitSummary.isRepo
                  ? 'bg-white border-dashed border-[#D8DCE3] text-[#868C98] hover:border-[#1D4ED8] hover:text-[#1D4ED8]'
                  : gitSummary.dirtyCount > 0
                  ? 'bg-amber-50 border-amber-200 text-amber-800 hover:bg-amber-100'
                  : 'bg-emerald-50/70 border-emerald-200/80 text-emerald-700 hover:bg-emerald-100/70'
              }`}
            >
              <GitBranch size={11} weight="bold" />
              {!gitSummary.isRepo
                ? '未建 Git'
                : gitSummary.dirtyCount > 0
                ? `${gitSummary.branch} · ${gitSummary.dirtyCount}改`
                : `${gitSummary.branch}`}
            </button>
          )}
        </div>
      </div>

      {/* Action Controls Footer */}
      <div className="px-3.5 py-2.5 bg-[#FAFBFD] border-t border-[#EEF0F4] flex flex-wrap items-center justify-between gap-x-1.5 gap-y-2">
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            onClick={handlePrimaryFrontendClick}
            disabled={busyTarget === `${project.id}:frontend` || busyTarget === `${project.id}:combined`}
            className={`h-8 px-2.5 rounded-xl text-[12px] font-medium inline-flex items-center justify-center gap-1 transition-all active:scale-[0.98] cursor-pointer whitespace-nowrap ${
              canDirectOpenFrontend
                ? 'bg-[#1D4ED8] hover:bg-[#1E40AF] text-white shadow-xs'
                : 'bg-[#111318] hover:bg-[#1F242D] text-white shadow-xs'
            }`}
          >
            {canDirectOpenFrontend ? (
              <>
                <ArrowSquareOut size={13} weight="bold" />
                打开前端
              </>
            ) : (
              <>
                <Play size={12} weight="fill" />
                {project.combinedCommand
                  ? '一键全启'
                  : hasFrontendDevServer
                  ? '启动前端'
                  : '启动服务'}
              </>
            )}
          </button>

          {/* Show secondary Backend / Stop button only when it provides a distinct action */}
          {project.isSelfHub ? (
            <span className="h-8 px-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-medium inline-flex items-center whitespace-nowrap">
              当前控制台
            </span>
          ) : ((project.combinedCommand && isAnyRunning) ||
            (!project.combinedCommand &&
              hasSeparateBackend &&
              (project.frontend.type !== 'integrated' || isBackendRunning)) ||
            (!project.combinedCommand && !hasSeparateBackend && hasFrontendDevServer && isFrontendRunning)) && (
            <button
              onClick={handleBackendClick}
              disabled={Boolean(busyTarget && busyTarget.startsWith(project.id))}
              className={`h-8 px-2 rounded-xl text-[11.5px] font-medium inline-flex items-center justify-center gap-1 border transition-all active:scale-[0.98] cursor-pointer whitespace-nowrap ${
                (project.combinedCommand ? isAnyRunning : hasSeparateBackend ? isBackendRunning : isFrontendRunning)
                  ? 'bg-rose-50 hover:bg-rose-100 border-rose-200 text-rose-700'
                  : 'bg-white hover:bg-[#F4F5F7] border-[#D8DCE3] text-[#111318]'
              }`}
            >
              {(project.combinedCommand ? isAnyRunning : hasSeparateBackend ? isBackendRunning : isFrontendRunning) ? (
                <>
                  <Stop size={11} weight="fill" />
                  停止
                </>
              ) : (
                <>
                  <Play size={11} weight="fill" />
                  启后端
                </>
              )}
            </button>
          )}
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          {canAutoStart && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                onToggleAutoStart(project);
              }}
              title={
                project.autoStart
                  ? '已开启开机自启（随 Portdeck 启动自动拉起），点击关闭'
                  : '开启开机自启（随 Portdeck 启动自动拉起服务）'
              }
              className={`w-6 h-6 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                project.autoStart
                  ? 'text-indigo-600 bg-indigo-50 hover:bg-indigo-100'
                  : 'text-[#64748B] hover:text-indigo-600 hover:bg-indigo-50'
              }`}
            >
              <Power size={14} weight={project.autoStart ? 'bold' : 'regular'} />
            </button>
          )}
          <button
            onClick={(e) => {
              e.stopPropagation();
              onToggleLanShare(project);
            }}
            title={
              project.lanShare?.active
                ? `局域网已共享 (${project.lanShare.lanUrl})，点击关闭`
                : '一键共享该项目前端到局域网'
            }
            className={`w-6 h-6 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
              project.lanShare?.active
                ? 'text-emerald-600 bg-emerald-50 hover:bg-emerald-100'
                : 'text-[#64748B] hover:text-[#1D4ED8] hover:bg-[#EFF4FF]'
            }`}
          >
            <Broadcast size={14} weight={project.lanShare?.active ? 'fill' : 'regular'} />
          </button>
          <button
            onClick={(e) => {
              e.stopPropagation();
              onOpenBranding(project);
            }}
            title="一键设置网页图标与标题"
            className="w-6 h-6 rounded-lg flex items-center justify-center text-[#64748B] hover:text-[#1D4ED8] hover:bg-[#EFF4FF] transition-colors cursor-pointer"
          >
            <PaintBrush size={14} />
          </button>
          {canDirectOpenFrontend && frontendUrl && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                onOpenPreview(project, frontendUrl);
              }}
              title="内嵌预览窗口"
              className="w-6 h-6 rounded-lg flex items-center justify-center text-[#64748B] hover:text-[#1D4ED8] hover:bg-[#EFF4FF] transition-colors cursor-pointer"
            >
              <Eye size={14} />
            </button>
          )}
          <button
            onClick={(e) => {
              e.stopPropagation();
              onOpenInspector(project, 'logs');
            }}
            title="实时终端日志"
            className={`w-6 h-6 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
              isAnyRunning
                ? 'text-emerald-600 hover:bg-emerald-50'
                : 'text-[#64748B] hover:text-[#111318] hover:bg-[#ECEEF2]'
            }`}
          >
            <Terminal size={14} />
          </button>
          <button
            onClick={(e) => {
              e.stopPropagation();
              onOpenInspector(project, 'versions');
            }}
            title={`版本记录 (${project.versions?.length || 1})`}
            className="w-6 h-6 rounded-lg flex items-center justify-center text-[#64748B] hover:text-[#111318] hover:bg-[#ECEEF2] transition-colors cursor-pointer"
          >
            <ClockCounterClockwise size={14} />
          </button>
          <button
            onClick={(e) => {
              e.stopPropagation();
              onOpenFolder(project);
            }}
            title="在资源管理器中打开目录"
            className="w-6 h-6 rounded-lg flex items-center justify-center text-[#64748B] hover:text-[#111318] hover:bg-[#ECEEF2] transition-colors cursor-pointer"
          >
            <FolderOpen size={14} />
          </button>
        </div>
      </div>
    </motion.article>
  );
}
