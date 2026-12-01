import { useEffect, useRef, useState } from 'react';
import {
  Archive,
  ArrowClockwise,
  ArrowSquareOut,
  Browsers,
  ClockCounterClockwise,
  Code,
  Copy,
  Eye,
  FloppyDisk,
  FolderOpen,
  GitBranch,
  HardDrives,
  MagicWand,
  PaintBrush,
  Play,
  Plus,
  Sliders,
  Stop,
  Terminal,
  Trash,
  X,
} from '@phosphor-icons/react';
import { motion } from 'motion/react';
import { api, formatRelativeTime, resolveFrontendUrl } from '../api';
import type { Project, ProjectCategory, ProjectLogs, VersionLabel } from '../types';
import { GitTab } from './GitTab';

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
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

const VERSION_LABELS: { id: VersionLabel; label: string; style: string }[] = [
  { id: 'release', label: '正式版', style: 'bg-[#EFF4FF] text-[#1D4ED8] border-[#BFDBFE]' },
  { id: 'feat', label: '新功能', style: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  { id: 'ui', label: '界面优化', style: 'bg-amber-50 text-amber-700 border-amber-200' },
  { id: 'fix', label: '缺陷修复', style: 'bg-rose-50 text-rose-700 border-rose-200' },
  { id: 'snapshot', label: '快照归档', style: 'bg-[#F4F5F7] text-[#475569] border-[#E4E7EC]' },
];

function suggestNextVersion(current: string): string {
  const parts = current.replace(/^v/i, '').split('.').map((n) => Number(n));
  if (parts.length === 3 && parts.every((n) => !Number.isNaN(n))) {
    return `${parts[0]}.${parts[1]}.${parts[2] + 1}`;
  }
  return '1.0.1';
}

export function ProjectDrawer({
  project,
  initialTab,
  logs,
  busyTarget,
  onClose,
  onProjectUpdated,
  onProjectTrashed,
  onProjectDeleted,
  onGitChanged,
  onStart,
  onStop,
  onRestart,
  onClearLogs,
  onOpenPreview,
  onOpenBranding,
  onNotify,
}: ProjectDrawerProps) {
  const [tab, setTab] = useState<DrawerTab>(initialTab);
  const [logFilter, setLogFilter] = useState<'all' | 'frontend' | 'backend' | 'combined'>('all');
  const logEndRef = useRef<HTMLDivElement>(null);

  // Version Form State
  const [newVersion, setNewVersion] = useState(() => suggestNextVersion(project.version));
  const [newLabel, setNewLabel] = useState<VersionLabel>('feat');
  const [newNotes, setNewNotes] = useState('');
  const [savingVersion, setSavingVersion] = useState(false);

  // Config Editor State
  const [form, setForm] = useState(() => ({
    name: project.name,
    description: project.description,
    category: project.category as ProjectCategory,
    stackText: project.stack.join(', '),
    frontendType: project.frontend.type,
    frontendEntry: project.frontend.entryFile,
    frontendCommand: project.frontend.command,
    frontendPort: project.frontend.port ? String(project.frontend.port) : '',
    frontendUrl: project.frontend.url,
    backendEnabled: project.backend.enabled,
    backendCommand: project.backend.command,
    backendPort: project.backend.port ? String(project.backend.port) : '',
    combinedCommand: project.combinedCommand,
  }));
  const [savingConfig, setSavingConfig] = useState(false);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab, project.id]);

  useEffect(() => {
    setNewVersion(suggestNextVersion(project.version));
    setForm({
      name: project.name,
      description: project.description,
      category: project.category,
      stackText: project.stack.join(', '),
      frontendType: project.frontend.type,
      frontendEntry: project.frontend.entryFile,
      frontendCommand: project.frontend.command,
      frontendPort: project.frontend.port ? String(project.frontend.port) : '',
      frontendUrl: project.frontend.url,
      backendEnabled: project.backend.enabled,
      backendCommand: project.backend.command,
      backendPort: project.backend.port ? String(project.backend.port) : '',
      combinedCommand: project.combinedCommand,
    });
  }, [project]);

  const mergedLogs = [
    ...(logFilter === 'all' || logFilter === 'combined'
      ? logs.combined.map((l) => ({ ...l, source: 'ALL' }))
      : []),
    ...(logFilter === 'all' || logFilter === 'backend'
      ? logs.backend.map((l) => ({ ...l, source: 'API' }))
      : []),
    ...(logFilter === 'all' || logFilter === 'frontend'
      ? logs.frontend.map((l) => ({ ...l, source: 'WEB' }))
      : []),
  ];

  useEffect(() => {
    if (tab === 'logs') {
      logEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [tab, mergedLogs.length]);

  const frontendUrl = resolveFrontendUrl(project);
  const rt = project.runtime;

  async function handleAddVersion(e: React.FormEvent) {
    e.preventDefault();
    if (!newVersion.trim() || !newNotes.trim()) {
      onNotify('请填写版本号和变更说明', 'error');
      return;
    }
    setSavingVersion(true);
    try {
      const updated = await api.addVersion(project.id, {
        version: newVersion.trim().replace(/^v/i, ''),
        label: newLabel,
        notes: newNotes.trim(),
        setAsCurrent: true,
      });
      onProjectUpdated(updated);
      setNewNotes('');
      onNotify(`已记录版本 v${updated.version}`, 'success');
    } catch (err: any) {
      onNotify(err.message || '保存版本失败', 'error');
    } finally {
      setSavingVersion(false);
    }
  }

  async function handleDeleteVersion(versionId: string) {
    try {
      const updated = await api.deleteVersion(project.id, versionId);
      onProjectUpdated(updated);
      onNotify('已删除该条版本记录', 'info');
    } catch (err: any) {
      onNotify(err.message || '删除版本失败', 'error');
    }
  }

  async function handleSaveConfig(e: React.FormEvent) {
    e.preventDefault();
    setSavingConfig(true);
    try {
      const updated = await api.updateProject(project.id, {
        name: form.name.trim() || project.folderName,
        description: form.description.trim(),
        category: form.category,
        stack: form.stackText
          .split(/[,，]/)
          .map((s) => s.trim())
          .filter(Boolean),
        frontend: {
          type: form.frontendType,
          entryFile: form.frontendEntry.trim(),
          command: form.frontendCommand.trim(),
          port: form.frontendPort ? Number(form.frontendPort) : null,
          url: form.frontendUrl.trim(),
        },
        backend: {
          enabled: form.backendEnabled,
          command: form.backendCommand.trim(),
          port: form.backendPort ? Number(form.backendPort) : null,
        },
        combinedCommand: form.combinedCommand.trim(),
      });
      onProjectUpdated(updated);
      onNotify('项目配置已保存', 'success');
    } catch (err: any) {
      onNotify(err.message || '保存失败', 'error');
    } finally {
      setSavingConfig(false);
    }
  }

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
      {/* Backdrop */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="fixed inset-0 bg-[#111318]/25 backdrop-blur-[2px]"
      />

      {/* Drawer Panel */}
      <motion.aside
        initial={{ x: '100%' }}
        animate={{ x: 0 }}
        exit={{ x: '100%' }}
        transition={{ type: 'spring', stiffness: 320, damping: 32 }}
        className="relative z-10 w-full max-w-[600px] bg-white h-full shadow-2xl border-l border-[#E4E7EC] flex flex-col"
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#EEF0F4] flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 mb-1">
              <h2 className="text-[18px] font-bold text-[#111318] truncate">
                {project.name}
              </h2>
              <span className="px-2 py-0.5 rounded-full bg-[#EFF4FF] text-[#1D4ED8] text-[11.5px] font-mono font-semibold shrink-0">
                v{project.version}
              </span>
              {rt.anyRunning && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-medium shrink-0">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  运行中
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

        {/* Tab Bar */}
        <div className="px-6 pt-3 pb-0 border-b border-[#EEF0F4] flex items-center gap-1 bg-[#FAFBFD]">
          {[
            { id: 'overview', label: '概览控制', icon: Browsers },
            { id: 'logs', label: '实时日志', icon: Terminal, count: mergedLogs.length },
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

        {/* Drawer Body */}
        <div className="flex-1 overflow-y-auto p-6">
          {/* TAB 1: OVERVIEW */}
          {tab === 'overview' && (
            <div className="space-y-6">
              {/* Frontend Access Box */}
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

              {/* Services Control Matrix */}
              <section className="space-y-3">
                <div className="text-[13px] font-semibold text-[#111318]">
                  进程与后端服务控制
                </div>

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

              {/* Quick Local System Actions */}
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

          {/* TAB 2: LIVE LOGS */}
          {tab === 'logs' && (
            <div className="flex flex-col h-full min-h-[460px]">
              <div className="flex items-center justify-between gap-2 mb-3">
                <div className="flex items-center bg-[#F4F5F7] p-0.5 rounded-lg">
                  {[
                    { id: 'all', label: '全部' },
                    { id: 'backend', label: '后端' },
                    { id: 'frontend', label: '前端' },
                    { id: 'combined', label: '全栈' },
                  ].map((f) => (
                    <button
                      key={f.id}
                      onClick={() => setLogFilter(f.id as any)}
                      className={`px-2.5 py-1 rounded-md text-[12px] font-medium cursor-pointer ${
                        logFilter === f.id
                          ? 'bg-white text-[#111318] shadow-xs'
                          : 'text-[#64748B] hover:text-[#111318]'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
                <button
                  onClick={() => onClearLogs(project.id)}
                  className="px-2.5 py-1.5 rounded-lg text-[12px] text-[#64748B] hover:text-[#111318] hover:bg-[#F4F5F7] cursor-pointer"
                >
                  清空日志
                </button>
              </div>

              <div className="flex-1 bg-[#0F1117] text-[#E2E8F0] rounded-2xl p-4 font-mono text-[12px] leading-relaxed overflow-y-auto terminal-scroll border border-[#1E2430]">
                {mergedLogs.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-[#64748B] py-20 text-center">
                    <Terminal size={28} className="mb-2 opacity-60" />
                    <div>暂无运行日志</div>
                    <div className="text-[11px] mt-1">启动前端或后端服务后，实时输出会显示在这里</div>
                  </div>
                ) : (
                  <div className="space-y-1">
                    {mergedLogs.map((line, i) => (
                      <div key={i} className="flex gap-2 break-all">
                        <span className="text-[#475569] shrink-0 select-none">{line.ts}</span>
                        <span
                          className={`shrink-0 px-1 rounded text-[10px] h-fit mt-0.5 ${
                            line.source === 'API'
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : line.source === 'WEB'
                              ? 'bg-blue-500/20 text-blue-300'
                              : 'bg-slate-600/30 text-slate-300'
                          }`}
                        >
                          {line.source}
                        </span>
                        <span
                          className={
                            line.stream === 'stderr'
                              ? 'text-amber-300'
                              : line.stream === 'system'
                              ? 'text-sky-300 font-medium'
                              : 'text-[#E2E8F0]'
                          }
                        >
                          {line.text}
                        </span>
                      </div>
                    ))}
                    <div ref={logEndRef} />
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB: GIT MANAGEMENT */}
          {tab === 'git' && (
            <GitTab
              project={project}
              onProjectUpdated={onProjectUpdated}
              onGitChanged={onGitChanged}
              onNotify={onNotify}
            />
          )}

          {/* TAB 3: VERSIONS */}
          {tab === 'versions' && (
            <div className="space-y-6">
              {/* Record New Version Form */}
              <form
                onSubmit={handleAddVersion}
                className="rounded-2xl border border-[#E4E7EC] bg-[#FAFBFD] p-4 space-y-3"
              >
                <div className="text-[13.5px] font-semibold text-[#111318]">
                  记录新版本里程碑
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11.5px] font-medium text-[#525866] mb-1">
                      版本号
                    </label>
                    <input
                      type="text"
                      value={newVersion}
                      onChange={(e) => setNewVersion(e.target.value)}
                      placeholder="例如 1.1.0"
                      className="w-full h-9 px-3 rounded-xl bg-white border border-[#D8DCE3] focus:border-[#1D4ED8] focus:outline-none text-[13px] font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11.5px] font-medium text-[#525866] mb-1">
                      变更类型
                    </label>
                    <select
                      value={newLabel}
                      onChange={(e) => setNewLabel(e.target.value as VersionLabel)}
                      className="w-full h-9 px-3 rounded-xl bg-white border border-[#D8DCE3] focus:border-[#1D4ED8] focus:outline-none text-[13px]"
                    >
                      {VERSION_LABELS.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-[11.5px] font-medium text-[#525866] mb-1">
                    版本更新说明
                  </label>
                  <textarea
                    rows={2}
                    value={newNotes}
                    onChange={(e) => setNewNotes(e.target.value)}
                    placeholder="记录本次 Agent 迭代改了什么，例如：重构仪表盘布局、修复接口跨域..."
                    className="w-full px-3 py-2 rounded-xl bg-white border border-[#D8DCE3] focus:border-[#1D4ED8] focus:outline-none text-[13px] resize-none"
                  />
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={savingVersion}
                    className="h-9 px-4 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[13px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus size={14} weight="bold" />
                    {savingVersion ? '保存中...' : '记录版本'}
                  </button>
                </div>
              </form>

              {/* Version Timeline */}
              <div className="space-y-3">
                <div className="text-[13px] font-semibold text-[#111318]">
                  历史版本时间线 ({project.versions?.length || 0})
                </div>
                <div className="relative pl-5 space-y-4 before:absolute before:left-[7px] before:top-2 before:bottom-2 before:w-[2px] before:bg-[#E4E7EC]">
                  {(project.versions || []).map((v, idx) => {
                    const meta = VERSION_LABELS.find((l) => l.id === v.label) || VERSION_LABELS[0];
                    return (
                      <div key={v.id} className="relative">
                        <span
                          className={`absolute -left-5 top-1.5 w-3.5 h-3.5 rounded-full border-2 border-white ${
                            idx === 0 ? 'bg-[#1D4ED8] ring-4 ring-[#EFF4FF]' : 'bg-[#CBD5E1]'
                          }`}
                        />
                        <div className="rounded-xl border border-[#E4E7EC] bg-white p-3.5">
                          <div className="flex items-center justify-between gap-2 mb-1.5">
                            <div className="flex items-center gap-2">
                              <span className="font-mono font-semibold text-[13.5px] text-[#111318]">
                                v{v.version}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-full border text-[10.5px] font-medium ${meta.style}`}
                              >
                                {meta.label}
                              </span>
                              {v.gitCommit && (
                                <span className="font-mono text-[11px] text-[#868C98]">
                                  #{v.gitCommit}
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="text-[11px] text-[#868C98]">
                                {formatRelativeTime(v.createdAt)}
                              </span>
                              {(project.versions?.length || 0) > 1 && (
                                <button
                                  onClick={() => handleDeleteVersion(v.id)}
                                  className="text-[#94A3B8] hover:text-rose-600 cursor-pointer"
                                  title="删除记录"
                                >
                                  <Trash size={13} />
                                </button>
                              )}
                            </div>
                          </div>
                          <p className="text-[13px] text-[#4B5563] leading-relaxed whitespace-pre-wrap">
                            {v.notes}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: CONFIG EDITOR */}
          {tab === 'config' && (
            <form onSubmit={handleSaveConfig} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="col-span-2">
                  <label className="block text-[12px] font-medium text-[#525866] mb-1">
                    项目名称
                  </label>
                  <input
                    type="text"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="w-full h-9 px-3 rounded-xl border border-[#D8DCE3] focus:border-[#1D4ED8] focus:outline-none text-[13px]"
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-[#525866] mb-1">
                    项目分类
                  </label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value as ProjectCategory })}
                    className="w-full h-9 px-3 rounded-xl border border-[#D8DCE3] focus:border-[#1D4ED8] focus:outline-none text-[13px]"
                  >
                    <option value="fullstack">全栈应用（前后端分离）</option>
                    <option value="integrated">前后端一体化</option>
                    <option value="frontend">前端工程</option>
                    <option value="python-web">Python Web</option>
                    <option value="static">静态页面</option>
                    <option value="tool">本地工具</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-[#525866] mb-1">
                    技术栈标签 (逗号分隔)
                  </label>
                  <input
                    type="text"
                    value={form.stackText}
                    onChange={(e) => setForm({ ...form, stackText: e.target.value })}
                    className="w-full h-9 px-3 rounded-xl border border-[#D8DCE3] focus:border-[#1D4ED8] focus:outline-none text-[13px] font-mono"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block text-[12px] font-medium text-[#525866] mb-1">
                    项目简介
                  </label>
                  <textarea
                    rows={2}
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-[#D8DCE3] focus:border-[#1D4ED8] focus:outline-none text-[13px] resize-none"
                  />
                </div>
              </div>

              {/* Frontend Config */}
              <div className="rounded-2xl border border-[#E4E7EC] p-4 space-y-3 bg-[#FAFBFD]">
                <div className="text-[13px] font-semibold text-[#111318]">前端配置</div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11.5px] font-medium text-[#525866] mb-1">
                      前端类型
                    </label>
                    <select
                      value={form.frontendType}
                      onChange={(e) => setForm({ ...form, frontendType: e.target.value as any })}
                      className="w-full h-9 px-3 rounded-xl bg-white border border-[#D8DCE3] text-[12.5px]"
                    >
                      <option value="dev-server">开发服务器 (Vite / Next)</option>
                      <option value="static-html">静态 HTML 代理</option>
                      <option value="integrated">由后端托管页面</option>
                      <option value="external">自定义链接</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11.5px] font-medium text-[#525866] mb-1">
                      前端端口
                    </label>
                    <input
                      type="number"
                      value={form.frontendPort}
                      onChange={(e) => setForm({ ...form, frontendPort: e.target.value })}
                      placeholder="5173"
                      className="w-full h-9 px-3 rounded-xl bg-white border border-[#D8DCE3] text-[12.5px] font-mono"
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-[11.5px] font-medium text-[#525866] mb-1">
                      前端启动命令
                    </label>
                    <input
                      type="text"
                      value={form.frontendCommand}
                      onChange={(e) => setForm({ ...form, frontendCommand: e.target.value })}
                      placeholder="npm run dev"
                      className="w-full h-9 px-3 rounded-xl bg-white border border-[#D8DCE3] text-[12.5px] font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11.5px] font-medium text-[#525866] mb-1">
                      静态入口文件
                    </label>
                    <input
                      type="text"
                      value={form.frontendEntry}
                      onChange={(e) => setForm({ ...form, frontendEntry: e.target.value })}
                      placeholder="index.html"
                      className="w-full h-9 px-3 rounded-xl bg-white border border-[#D8DCE3] text-[12.5px] font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11.5px] font-medium text-[#525866] mb-1">
                      自定义访问 URL
                    </label>
                    <input
                      type="text"
                      value={form.frontendUrl}
                      onChange={(e) => setForm({ ...form, frontendUrl: e.target.value })}
                      placeholder="http://localhost:5173"
                      className="w-full h-9 px-3 rounded-xl bg-white border border-[#D8DCE3] text-[12.5px] font-mono"
                    />
                  </div>
                </div>
              </div>

              {/* Backend Config */}
              <div className="rounded-2xl border border-[#E4E7EC] p-4 space-y-3 bg-[#FAFBFD]">
                <div className="flex items-center justify-between">
                  <div className="text-[13px] font-semibold text-[#111318]">后端 / 服务启动配置</div>
                  <label className="inline-flex items-center gap-2 text-[12px] text-[#475569] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.backendEnabled}
                      onChange={(e) => setForm({ ...form, backendEnabled: e.target.checked })}
                      className="rounded accent-[#1D4ED8]"
                    />
                    启用后端控制
                  </label>
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <div className="col-span-2">
                    <label className="block text-[11.5px] font-medium text-[#525866] mb-1">
                      后端启动命令
                    </label>
                    <input
                      type="text"
                      value={form.backendCommand}
                      onChange={(e) => setForm({ ...form, backendCommand: e.target.value })}
                      placeholder="python server.py / npm run dev:server"
                      className="w-full h-9 px-3 rounded-xl bg-white border border-[#D8DCE3] text-[12.5px] font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11.5px] font-medium text-[#525866] mb-1">
                      后端端口
                    </label>
                    <input
                      type="number"
                      value={form.backendPort}
                      onChange={(e) => setForm({ ...form, backendPort: e.target.value })}
                      placeholder="3001"
                      className="w-full h-9 px-3 rounded-xl bg-white border border-[#D8DCE3] text-[12.5px] font-mono"
                    />
                  </div>
                  <div className="col-span-3">
                    <label className="block text-[11.5px] font-medium text-[#525866] mb-1">
                      一键全栈联合命令（可选，如 concurrently）
                    </label>
                    <input
                      type="text"
                      value={form.combinedCommand}
                      onChange={(e) => setForm({ ...form, combinedCommand: e.target.value })}
                      placeholder="npm run dev"
                      className="w-full h-9 px-3 rounded-xl bg-white border border-[#D8DCE3] text-[12.5px] font-mono"
                    />
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      const res = await api.inspectFolder(project.path);
                      if (res.detected && res.project) {
                        const d = res.project;
                        setForm((prev) => ({
                          ...prev,
                          category: d.category || prev.category,
                          stackText: (d.stack || []).join(', ') || prev.stackText,
                          frontendType: d.frontend?.type || prev.frontendType,
                          frontendEntry: d.frontend?.entryFile || '',
                          frontendCommand: d.frontend?.command || '',
                          frontendPort: d.frontend?.port ? String(d.frontend.port) : '',
                          frontendUrl: d.frontend?.url || '',
                          backendEnabled: Boolean(d.backend?.enabled),
                          backendCommand: d.backend?.command || '',
                          backendPort: d.backend?.port ? String(d.backend.port) : '',
                          combinedCommand: d.combinedCommand || '',
                        }));
                        onNotify(`已重新识别：${d.detectedReason}，点击右侧「保存配置」生效`, 'success');
                      } else {
                        onNotify('未检测到新的启动配置', 'info');
                      }
                    } catch (err: any) {
                      onNotify(err.message || '重新识别失败', 'error');
                    }
                  }}
                  className="h-10 px-4 rounded-xl bg-[#EFF4FF] hover:bg-[#DBEAFE] text-[#1D4ED8] text-[12.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <MagicWand size={15} weight="bold" />
                  重新自动识别命令
                </button>
                <button
                  type="submit"
                  disabled={savingConfig}
                  className="h-10 px-5 rounded-xl bg-[#111318] hover:bg-[#1F242D] text-white text-[13px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <FloppyDisk size={15} weight="bold" />
                  {savingConfig ? '保存中...' : '保存配置'}
                </button>
              </div>
            </form>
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
