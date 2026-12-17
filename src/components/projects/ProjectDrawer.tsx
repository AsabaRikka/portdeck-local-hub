import { useEffect, useState } from 'react';
import {
  Archive,
  ArrowClockwise,
  ArrowSquareOut,
  Browsers,
  ClockCounterClockwise,
  Code,
  Copy,
  Eye,
  FolderOpen,
  GitBranch,
  HardDrives,
  PaintBrush,
  Play,
  Power,
  Sliders,
  Stop,
  Terminal,
  X,
} from '@phosphor-icons/react';
import { motion } from 'motion/react';
import { api, resolveFrontendUrl } from '../../api';
import type { Project, ProjectLogs } from '../../types';
import { GitTab } from '../git/GitTab';
import { ProjectLogsTab } from './ProjectLogsTab';
import { ProjectVersionsTab } from './ProjectVersionsTab';
import { ProjectConfigTab } from './ProjectConfigTab';

export type DrawerTab = 'overview' | 'logs' | 'git' | 'versions' | 'config';

interface ProjectDrawerProps {
  project: Project;
  initialTab: DrawerTab;
  logs: ProjectLogs;
  busyTarget: string | null;
  onClose: () => void;
  onProjectUpdated: (project: Project) => void;
  onProjectTrashed: (project: Project) => void;
  onProjectDeleted: (id: string) => void;
  onGitChanged: () => void;
  onStart: (project: Project, target: 'frontend' | 'backend' | 'combined' | 'all') => void;
  onStop: (project: Project, target: 'frontend' | 'backend' | 'combined' | 'all') => void;
  onRestart: (project: Project, target: 'frontend' | 'backend' | 'combined') => void;
  onClearLogs: (projectId: string) => void;
  onOpenPreview: (project: Project, url: string) => void;
  onOpenBranding: (project: Project) => void;
  systemAutoStart?: {
    supported: boolean;
    enabled: boolean;
    stalePath: boolean;
    busy: boolean;
  };
  onEnableSystemAutoStart?: () => Promise<void>;
  onNotify: (
    msg: string,
    type?: 'success' | 'error' | 'info',
    action?: { label: string; onClick: () => void }
  ) => void;
}

export function ProjectDrawer({
  project,
  initialTab,
  logs,
  busyTarget,
  onClose,
  onProjectUpdated,
  onProjectTrashed,
  onGitChanged,
  onStart,
  onStop,
  onRestart,
  onClearLogs,
  onOpenPreview,
  onOpenBranding,
  systemAutoStart,
  onEnableSystemAutoStart,
  onNotify,
}: ProjectDrawerProps) {
  const [tab, setTab] = useState<DrawerTab>(initialTab);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab, project.id]);

  const totalLogCount = logs.combined.length + logs.backend.length + logs.frontend.length;
  const frontendUrl = resolveFrontendUrl(project);
  const rt = project.runtime;

  async function handleTrashProject() {
    try {
      const trashed = await api.trashProject(project.id);
      onProjectTrashed(trashed);
      onClose();
      onNotify(`已将「${project.name}」放入回收站 / 隔离箱`, 'info');
    } catch (err: any) {
      onNotify(err.message || '放入回收站失败', 'error');
    }
  }

  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="fixed inset-0 bg-[#111318]/25 backdrop-blur-[2px]"
      />

      <motion.aside
        initial={{ x: '100%' }}
        animate={{ x: 0 }}
        exit={{ x: '100%' }}
        transition={{ type: 'spring', stiffness: 320, damping: 32 }}
        className="relative z-10 w-full max-w-[600px] bg-white h-full shadow-2xl border-l border-[#E4E7EC] flex flex-col"
      >
        <div className="px-6 py-4 border-b border-[#EEF0F4] flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 mb-1">
              <h2 className="text-[18px] font-bold text-[#111318] truncate">{project.name}</h2>
              <span className="px-2 py-0.5 rounded-full bg-[#EFF4FF] text-[#1D4ED8] text-[11.5px] font-mono font-semibold shrink-0">
                v{project.version}
              </span>
              {rt.anyRunning && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-medium shrink-0">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  运行中
                </span>
              )}
              {!project.isSelfHub && project.autoStart && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-[11px] font-medium shrink-0">
                  <Power size={11} weight="bold" />
                  开机自启
                </span>
              )}
            </div>
            <div className="text-[12px] font-mono text-[#64748B] truncate" title={project.path}>
              {project.path}
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl text-[#64748B] hover:text-[#111318] hover:bg-[#F4F5F7] transition-colors cursor-pointer"
          >
            <X size={18} weight="bold" />
          </button>
        </div>

        <div className="px-6 pt-3 pb-0 border-b border-[#EEF0F4] flex items-center gap-1 bg-[#FAFBFD]">
          {[
            { id: 'overview', label: '概览控制', icon: Browsers },
            { id: 'logs', label: '实时日志', icon: Terminal, count: totalLogCount },
            { id: 'git', label: 'Git 管理', icon: GitBranch },
            { id: 'versions', label: '版本记录', icon: ClockCounterClockwise, count: project.versions?.length || 0 },
            { id: 'config', label: '运行配置', icon: Sliders },
          ].map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id as DrawerTab)}
                className={`relative px-3.5 py-2.5 text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  active ? 'text-[#1D4ED8]' : 'text-[#64748B] hover:text-[#111318]'
                }`}
              >
                <Icon size={15} weight={active ? 'fill' : 'regular'} />
                {t.label}
                {typeof t.count === 'number' && t.count > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full bg-[#EEF0F4] text-[#475569] text-[10.5px] font-mono">
                    {t.count}
                  </span>
                )}
                {active && (
                  <span className="absolute bottom-0 left-2 right-2 h-[2px] bg-[#1D4ED8] rounded-full" />
                )}
              </button>
            );
          })}
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          {tab === 'overview' && (
            <div className="space-y-6">
              <section className="rounded-2xl border border-[#E4E7EC] p-4 bg-[#FAFBFD]">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <Browsers size={17} className="text-[#1D4ED8]" weight="duotone" />
                    <span className="font-semibold text-[14px] text-[#111318]">前端访问入口</span>
                  </div>
                  <span className="text-[11px] font-mono text-[#64748B] px-2 py-0.5 rounded-md bg-white border border-[#E4E7EC]">
                    {project.frontend.type}
                  </span>
                </div>

                {frontendUrl ? (
                  <div className="flex items-center gap-2 bg-white border border-[#E4E7EC] rounded-xl px-3 py-2 mb-3">
                    <span className="flex-1 text-[12.5px] font-mono text-[#111318] truncate">
                      {frontendUrl}
                    </span>
                    <button
                      onClick={() => {
                        navigator.clipboard.writeText(
                          frontendUrl.startsWith('/') ? `${window.location.origin}${frontendUrl}` : frontendUrl
                        );
                        onNotify('访问链接已复制', 'success');
                      }}
                      className="p-1.5 rounded-lg text-[#64748B] hover:text-[#111318] hover:bg-[#F4F5F7] cursor-pointer"
                      title="复制链接"
                    >
                      <Copy size={14} />
                    </button>
                  </div>
                ) : (
                  <div className="text-[12.5px] text-[#868C98] mb-3">
                    尚未配置访问地址，可在「运行配置」中补充或先启动服务自动探测端口。
                  </div>
                )}

                <div className="flex flex-wrap gap-2">
                  {frontendUrl && (
                    <>
                      <button
                        onClick={() => window.open(frontendUrl, '_blank', 'noopener,noreferrer')}
                        className="h-9 px-4 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[13px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <ArrowSquareOut size={15} weight="bold" />
                        新标签打开前端
                      </button>
                      <button
                        onClick={() => onOpenPreview(project, frontendUrl)}
                        className="h-9 px-3.5 rounded-xl bg-white hover:bg-[#F4F5F7] border border-[#D8DCE3] text-[#111318] text-[13px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Eye size={15} />
                        内嵌快速预览
                      </button>
                    </>
                  )}
                  <button
                    onClick={() => onOpenBranding(project)}
                    className="h-9 px-3.5 rounded-xl bg-white hover:bg-[#EFF4FF] border border-[#D8DCE3] hover:border-[#1D4ED8]/40 text-[#111318] hover:text-[#1D4ED8] text-[13px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <PaintBrush size={15} />
                    图标与网页标题
                  </button>
                </div>
              </section>

              <section className="space-y-3">
                <div className="text-[13px] font-semibold text-[#111318]">进程与后端服务控制</div>

                {project.combinedCommand && (
                  <ServiceRow
                    title="一键全栈服务 (Combined)"
                    command={project.combinedCommand}
                    status={rt.combined}
                    busy={busyTarget === `${project.id}:combined`}
                    onStart={() => onStart(project, 'combined')}
                    onStop={() => onStop(project, 'combined')}
                    onRestart={() => onRestart(project, 'combined')}
                  />
                )}

                {project.backend.enabled && project.backend.command && (
                  <ServiceRow
                    title="后端服务 (Backend)"
                    command={project.backend.command}
                    status={rt.backend}
                    busy={busyTarget === `${project.id}:backend`}
                    onStart={() => onStart(project, 'backend')}
                    onStop={() => onStop(project, 'backend')}
                    onRestart={() => onRestart(project, 'backend')}
                  />
                )}

                {project.frontend.command && (
                  <ServiceRow
                    title="前端开发服务 (Frontend Dev)"
                    command={project.frontend.command}
                    status={rt.frontend}
                    busy={busyTarget === `${project.id}:frontend`}
                    onStart={() => onStart(project, 'frontend')}
                    onStop={() => onStop(project, 'frontend')}
                    onRestart={() => onRestart(project, 'frontend')}
                  />
                )}

                {!project.combinedCommand && !project.backend.command && !project.frontend.command && (
                  <div className="rounded-xl border border-dashed border-[#D8DCE3] p-4 text-[12.5px] text-[#64748B]">
                    该项目为纯静态前端，由 Portdeck 内置 HTTP 代理直接提供预览，无需单独启动进程。
                  </div>
                )}
              </section>

              <section className="pt-4 border-t border-[#EEF0F4] flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    onClick={() =>
                      api
                        .openFolder(project.path)
                        .then(() => onNotify('已在资源管理器中打开本地文件夹', 'info'))
                        .catch((err) => onNotify(err.message || '打开目录失败', 'error'))
                    }
                    className="h-9 px-3 rounded-xl bg-white hover:bg-[#F4F5F7] border border-[#D8DCE3] text-[#111318] text-[12.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <FolderOpen size={15} />
                    打开文件夹
                  </button>
                  <button
                    onClick={() => api.openEditor(project.path)}
                    className="h-9 px-3 rounded-xl bg-white hover:bg-[#F4F5F7] border border-[#D8DCE3] text-[#111318] text-[12.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Code size={15} />
                    用 VS Code 打开
                  </button>
                </div>

                {!project.isSelfHub && (
                  <button
                    onClick={handleTrashProject}
                    className="h-9 px-3 rounded-xl text-rose-600 hover:bg-rose-50 text-[12.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Archive size={15} />
                    放入回收站 / 隔离箱
                  </button>
                )}
              </section>
            </div>
          )}

          {tab === 'logs' && (
            <ProjectLogsTab projectId={project.id} logs={logs} onClearLogs={onClearLogs} />
          )}

          {tab === 'git' && (
            <GitTab
              project={project}
              onProjectUpdated={onProjectUpdated}
              onGitChanged={onGitChanged}
              onNotify={onNotify}
            />
          )}

          {tab === 'versions' && (
            <ProjectVersionsTab
              project={project}
              onProjectUpdated={onProjectUpdated}
              onNotify={onNotify}
            />
          )}

          {tab === 'config' && (
            <ProjectConfigTab
              project={project}
              systemAutoStart={systemAutoStart}
              onEnableSystemAutoStart={onEnableSystemAutoStart}
              onProjectUpdated={onProjectUpdated}
              onNotify={onNotify}
            />
          )}
        </div>
      </motion.aside>
    </div>
  );
}

function ServiceRow({
  title,
  command,
  status,
  busy,
  onStart,
  onStop,
  onRestart,
}: {
  title: string;
  command: string;
  status: Project['runtime']['backend'];
  busy: boolean;
  onStart: () => void;
  onStop: () => void;
  onRestart: () => void;
}) {
  const running = status.status === 'running';
  return (
    <div className="rounded-2xl border border-[#E4E7EC] bg-white p-4 flex items-center justify-between gap-3">
      <div className="min-w-0">
        <div className="flex items-center gap-2 mb-1">
          <HardDrives size={15} className={running ? 'text-emerald-600' : 'text-[#64748B]'} />
          <span className="text-[13.5px] font-semibold text-[#111318]">{title}</span>
          {running && (
            <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10.5px] font-mono">
              {status.external ? '外部运行 · ' : ''}PID {status.pid}
              {status.detectedPort ? ` · :${status.detectedPort}` : ''}
            </span>
          )}
          {status.status === 'error' && (
            <span className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 text-[10.5px] font-mono">
              EXIT {status.exitCode}
            </span>
          )}
        </div>
        <div className="text-[12px] font-mono text-[#64748B] truncate">{command}</div>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        {running ? (
          <>
            <button
              onClick={onRestart}
              disabled={busy}
              title="重启服务"
              className="h-8 w-8 rounded-xl border border-[#D8DCE3] bg-white hover:bg-[#F4F5F7] text-[#374151] flex items-center justify-center cursor-pointer"
            >
              <ArrowClockwise size={14} weight="bold" />
            </button>
            <button
              onClick={onStop}
              disabled={busy}
              className="h-8 px-3 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-[12.5px] font-medium inline-flex items-center gap-1 cursor-pointer"
            >
              <Stop size={12} weight="fill" />
              停止
            </button>
          </>
        ) : (
          <button
            onClick={onStart}
            disabled={busy}
            className="h-8 px-3.5 rounded-xl bg-[#111318] hover:bg-[#1F242D] text-white text-[12.5px] font-medium inline-flex items-center gap-1 cursor-pointer"
          >
            <Play size={12} weight="fill" />
            启动
          </button>
        )}
      </div>
    </div>
  );
}
