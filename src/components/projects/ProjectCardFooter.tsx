import {
  ArrowSquareOut,
  Broadcast,
  ClockCounterClockwise,
  Eye,
  FolderOpen,
  PaintBrush,
  Play,
  Power,
  Stop,
  Terminal,
} from '@phosphor-icons/react';
import type { Project } from '../../types';

interface ProjectCardFooterProps {
  project: Project;
  busyTarget: string | null;
  frontendUrl: string | null;
  canDirectOpenFrontend: boolean;
  canAutoStart: boolean;
  hasSeparateBackend: boolean;
  hasFrontendDevServer: boolean;
  isAnyRunning: boolean;
  isFrontendRunning: boolean;
  isBackendRunning: boolean;
  onPrimaryClick: (e: React.MouseEvent) => void;
  onSecondaryClick: (e: React.MouseEvent) => void;
  onToggleAutoStart: (project: Project) => void;
  onToggleLanShare: (project: Project) => void;
  onOpenBranding: (project: Project) => void;
  onOpenPreview: (project: Project, url: string) => void;
  onOpenInspector: (project: Project, tab?: 'overview' | 'logs' | 'git' | 'versions' | 'config') => void;
  onOpenFolder: (project: Project) => void;
}

export function ProjectCardFooter({
  project,
  busyTarget,
  frontendUrl,
  canDirectOpenFrontend,
  canAutoStart,
  hasSeparateBackend,
  hasFrontendDevServer,
  isAnyRunning,
  isFrontendRunning,
  isBackendRunning,
  onPrimaryClick,
  onSecondaryClick,
  onToggleAutoStart,
  onToggleLanShare,
  onOpenBranding,
  onOpenPreview,
  onOpenInspector,
  onOpenFolder,
}: ProjectCardFooterProps) {
  const showSecondary =
    !project.isSelfHub &&
    ((project.combinedCommand && isAnyRunning) ||
      (!project.combinedCommand &&
        hasSeparateBackend &&
        (project.frontend.type !== 'integrated' || isBackendRunning)) ||
      (!project.combinedCommand && !hasSeparateBackend && hasFrontendDevServer && isFrontendRunning));

  const secondaryIsStop = project.combinedCommand
    ? isAnyRunning
    : hasSeparateBackend
    ? isBackendRunning
    : isFrontendRunning;

  return (
    <div className="px-3.5 py-2.5 bg-[#FAFBFD] border-t border-[#EEF0F4] flex flex-wrap items-center justify-between gap-x-1.5 gap-y-2">
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          onClick={onPrimaryClick}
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

        {project.isSelfHub ? (
          <span className="h-8 px-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-medium inline-flex items-center whitespace-nowrap">
            当前控制台
          </span>
        ) : (
          showSecondary && (
            <button
              onClick={onSecondaryClick}
              disabled={Boolean(busyTarget && busyTarget.startsWith(project.id))}
              className={`h-8 px-2 rounded-xl text-[11.5px] font-medium inline-flex items-center justify-center gap-1 border transition-all active:scale-[0.98] cursor-pointer whitespace-nowrap ${
                secondaryIsStop
                  ? 'bg-rose-50 hover:bg-rose-100 border-rose-200 text-rose-700'
                  : 'bg-white hover:bg-[#F4F5F7] border-[#D8DCE3] text-[#111318]'
              }`}
            >
              {secondaryIsStop ? (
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
          )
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
  );
}
