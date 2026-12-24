import {
  AppWindow,
  Archive,
  Browsers,
  Cube,
  GitBranch,
  HardDrives,
  Power,
  PushPin,
  Stack,
  Terminal,
  Warning,
} from '@phosphor-icons/react';
import { motion } from 'motion/react';
import type { GitSummary, Project, ProjectCategory } from '../../types';
import { normalizeLocalUrl, resolveFrontendUrl } from '../../api';
import { ProjectCardEndpoints } from './ProjectCardEndpoints';
import { ProjectCardFooter } from './ProjectCardFooter';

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
    ? normalizeLocalUrl(
        rt.backend.detectedUrl || project.backend.healthUrl || (bePort ? `http://localhost:${bePort}` : null)
      )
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

  const livePort = rt.frontend.detectedPort || rt.combined.detectedPort || rt.backend.detectedPort || null;
  const liveTitle = rt.frontend.liveTitle || rt.combined.liveTitle || rt.backend.liveTitle || '';
  const showLiveTitle = Boolean(liveTitle && liveTitle.trim() !== project.name.trim());
  const isExternalRunning = Boolean(rt.frontend.external || rt.backend.external);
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
              <img src={project.branding.iconDataUrl} alt={project.name} className="w-full h-full object-cover" />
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
              <span className="text-[11px] font-mono text-[#64748B] truncate" title={project.path}>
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

        <ProjectCardEndpoints
          project={project}
          frontendUrl={frontendUrl}
          fullFrontendUrl={fullFrontendUrl}
          backendUrl={backendUrl}
          baseOpenOrigin={baseOpenOrigin}
          isAnyRunning={isAnyRunning}
          isFrontendRunning={isFrontendRunning}
          isBackendRunning={isBackendRunning}
          feConflict={feConflict}
          beConflict={beConflict}
          onCopyText={onCopyText}
        />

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

      <ProjectCardFooter
        project={project}
        busyTarget={busyTarget}
        frontendUrl={frontendUrl}
        canDirectOpenFrontend={canDirectOpenFrontend}
        canAutoStart={canAutoStart}
        hasSeparateBackend={hasSeparateBackend}
        hasFrontendDevServer={hasFrontendDevServer}
        isAnyRunning={isAnyRunning}
        isFrontendRunning={isFrontendRunning}
        isBackendRunning={isBackendRunning}
        onPrimaryClick={handlePrimaryFrontendClick}
        onSecondaryClick={handleBackendClick}
        onToggleAutoStart={onToggleAutoStart}
        onToggleLanShare={onToggleLanShare}
        onOpenBranding={onOpenBranding}
        onOpenPreview={onOpenPreview}
        onOpenInspector={onOpenInspector}
        onOpenFolder={onOpenFolder}
      />
    </motion.article>
  );
}
