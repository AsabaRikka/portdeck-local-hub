import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowsClockwise,
  ChatCircleDots,
  HardDrives,
  Heartbeat,
  MagnifyingGlass,
  Sliders,
  Stack,
  Terminal,
  Trash,
  WarningCircle,
} from '@phosphor-icons/react';
import { api, formatRelativeTime } from '../../api';
import type { RemoteDiscoveredProject, RemoteNode } from '../../types';
import { RemoteProjectsTab } from './RemoteProjectsTab';
import { RemoteServicesTab } from './RemoteServicesTab';
import { RemoteSessionsTab } from './RemoteSessionsTab';
import { RemoteTerminalTab } from './RemoteTerminalTab';

interface RemoteNodeWorkspaceProps {
  node: RemoteNode;
  inspecting: boolean;
  onBackLocal: () => void;
  onInspect: () => void;
  onNodeUpdated: (next: RemoteNode) => void;
  onDeleteNode: (node: RemoteNode) => void;
  onCopyText: (text: string, label: string) => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export function RemoteNodeWorkspace({
  node,
  inspecting,
  onBackLocal,
  onInspect,
  onNodeUpdated,
  onDeleteNode,
  onCopyText,
  onNotify,
}: RemoteNodeWorkspaceProps) {
  const [tab, setTab] = useState<'projects' | 'services' | 'sessions' | 'terminal'>('projects');
  const [query, setQuery] = useState('');
  const [harnessFilter, setHarnessFilter] = useState<string>('all');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [editingRoots, setEditingRoots] = useState(false);
  const [rootsDraft, setRootsDraft] = useState((node.scanRoots || []).join('\n'));

  const snap = node.lastSnapshot;
  const projects = snap?.projects || [];
  const services = snap?.liveServices || [];
  const sessions = snap?.sessions || [];
  const sys = snap?.systemStats;

  const filteredProjects = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return projects;
    return projects.filter((p) =>
      [p.name, p.folderName, p.path, p.description, p.gitBranch, ...p.stack]
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }, [projects, query]);

  const harnessOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const s of sessions) {
      counts.set(s.harness, (counts.get(s.harness) || 0) + 1);
    }
    return Array.from(counts.entries());
  }, [sessions]);

  const filteredSessions = useMemo(() => {
    const q = query.trim().toLowerCase();
    return sessions.filter((s) => {
      if (harnessFilter !== 'all' && s.harness !== harnessFilter) return false;
      if (!q) return true;
      return [s.title, s.id, s.harness, s.cwd || '', s.path].join(' ').toLowerCase().includes(q);
    });
  }, [sessions, harnessFilter, query]);

  async function handleSaveRoots() {
    const nextRoots = rootsDraft
      .split(/[\r\n,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    try {
      const updated = await api.updateRemoteNode(node.id, { scanRoots: nextRoots });
      onNodeUpdated(updated);
      setEditingRoots(false);
      onNotify('已保存远程扫描目录，正在重新检索...', 'info');
      onInspect();
    } catch (err: any) {
      onNotify(err.message || '保存扫描目录失败', 'error');
    }
  }

  async function handleStartRemoteProject(proj: RemoteDiscoveredProject) {
    if (!proj.command) {
      onNotify('该项目未检测到可执行的启动命令', 'error');
      return;
    }
    setBusyAction(`start:${proj.path}`);
    try {
      await api.startRemoteProject(node.id, {
        projectPath: proj.path,
        command: proj.command,
        port: proj.port,
      });
      onNotify(`已在「${node.name}」后台启动「${proj.name}」，3 秒后自动刷新状态`, 'success');
      setTimeout(() => onInspect(), 3000);
    } catch (err: any) {
      onNotify(err.message || '远程启动失败', 'error');
    } finally {
      setBusyAction(null);
    }
  }

  async function handleKillRemotePid(pid: number) {
    if (!window.confirm(`确认在远程电脑「${node.name}」上终止进程 PID ${pid} 吗？`)) return;
    setBusyAction(`kill:${pid}`);
    try {
      await api.killRemotePid(node.id, pid);
      onNotify(`已终止远程进程 PID ${pid}`, 'info');
      setTimeout(() => onInspect(), 1000);
    } catch (err: any) {
      onNotify(err.message || '终止远程进程失败', 'error');
    } finally {
      setBusyAction(null);
    }
  }

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-2xl border border-[#E4E7EC] p-6 bg-arch-grid shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={onBackLocal}
                className="h-7 px-2.5 rounded-lg bg-[#F4F5F7] hover:bg-[#E8EAEE] text-[#475569] text-[12px] font-medium inline-flex items-center gap-1 cursor-pointer"
              >
                <ArrowLeft size={12} weight="bold" />
                返回本机
              </button>
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11.5px] font-medium border ${
                  node.online
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                    : 'bg-[#F4F5F7] border-[#E4E7EC] text-[#64748B]'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    node.online ? 'bg-emerald-500 animate-pulse' : 'bg-[#94A3B8]'
                  }`}
                />
                {node.online ? '远程节点在线' : snap ? '离线（显示上次检索缓存）' : '尚未检索'}
              </span>
              <span className="text-[12px] font-mono text-[#1D4ED8] bg-[#EFF4FF] px-2 py-0.5 rounded-md">
                {node.host}:{node.port}
              </span>
              {node.lastSyncedAt && (
                <span className="text-[11.5px] text-[#868C98]">
                  上次检索：{formatRelativeTime(node.lastSyncedAt)}
                </span>
              )}
            </div>

            <h1 className="text-[22px] font-bold tracking-tight text-[#111318] flex items-center gap-2">
              <HardDrives size={22} weight="duotone" className="text-[#1D4ED8]" />
              {node.name}
              {sys?.hostname && sys.hostname.toLowerCase() !== node.name.toLowerCase() && (
                <span className="text-[13px] font-mono font-normal text-[#868C98]">({sys.hostname})</span>
              )}
            </h1>

            {sys && (
              <div className="flex flex-wrap items-center gap-2 text-[12px] text-[#525866]">
                {sys.osCaption && <span>{sys.osCaption}</span>}
                {sys.memTotalGB > 0 && (
                  <span className="font-mono px-2 py-0.5 rounded bg-[#F8FAFC] border border-[#EAECF0]">
                    内存可用 {sys.memFreeGB} / {sys.memTotalGB} GB
                  </span>
                )}
                {(sys.drives || []).map((d) => (
                  <span key={d.name} className="font-mono px-2 py-0.5 rounded bg-[#F8FAFC] border border-[#EAECF0]">
                    {d.name} 余 {d.freeGB}G / {d.totalGB}G
                  </span>
                ))}
              </div>
            )}

            {node.lastError && !node.online && (
              <div className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-[12px]">
                <WarningCircle size={14} weight="fill" className="shrink-0" />
                {node.lastError}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              onClick={onInspect}
              disabled={inspecting}
              className="h-9 px-4 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[13px] font-semibold inline-flex items-center gap-1.5 shadow-xs disabled:opacity-60 cursor-pointer whitespace-nowrap"
            >
              <ArrowsClockwise size={15} className={inspecting ? 'animate-spin' : ''} />
              {inspecting ? '正在一键检索...' : '一键全面检索'}
            </button>
            <button
              onClick={() => {
                setRootsDraft((node.scanRoots || snap?.scanRoots || []).join('\n'));
                setEditingRoots((v) => !v);
              }}
              className="h-9 px-3 rounded-xl bg-white hover:bg-[#F4F5F7] border border-[#D8DCE3] text-[#111318] text-[12.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Sliders size={14} />
              扫描目录
            </button>
            <button
              onClick={() => {
                if (window.confirm(`确认从 Portdeck 移除远程电脑「${node.name}」吗？（不会影响对方电脑文件）`)) {
                  onDeleteNode(node);
                }
              }}
              className="h-9 px-3 rounded-xl bg-white hover:bg-rose-50 border border-[#D8DCE3] hover:border-rose-200 text-[#64748B] hover:text-rose-700 text-[12.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Trash size={14} />
              移除
            </button>
          </div>
        </div>

        {editingRoots && (
          <div className="mt-4 pt-4 border-t border-[#EEF0F4] space-y-2.5">
            <div className="text-[12.5px] font-semibold text-[#111318]">
              配置「{node.name}」上的项目扫描目录（每行一个路径，留空自动探测盘符常见目录）
            </div>
            <textarea
              rows={3}
              value={rootsDraft}
              onChange={(e) => setRootsDraft(e.target.value)}
              placeholder={'E:\\cherry project\nD:\\projects'}
              className="w-full px-3 py-2 rounded-xl bg-white border border-[#D8DCE3] focus:border-[#1D4ED8] focus:outline-none text-[12.5px] font-mono"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                onClick={() => setEditingRoots(false)}
                className="h-8 px-3 rounded-lg border border-[#D8DCE3] text-[12px] text-[#525866] cursor-pointer"
              >
                取消
              </button>
              <button
                onClick={handleSaveRoots}
                className="h-8 px-3.5 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[12px] font-medium cursor-pointer"
              >
                保存并重新检索
              </button>
            </div>
          </div>
        )}

        <div className="mt-5 pt-4 border-t border-[#EEF0F4] flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: 'projects', label: '远程项目', count: projects.length, icon: Stack },
              { id: 'services', label: '运行中服务', count: services.length, icon: Heartbeat },
              { id: 'sessions', label: 'AI 会话记录', count: sessions.length, icon: ChatCircleDots },
              { id: 'terminal', label: '远程终端', count: null, icon: Terminal },
            ].map((t) => {
              const Icon = t.icon;
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  onClick={() => setTab(t.id as typeof tab)}
                  className={`h-8.5 px-3 rounded-xl text-[12.5px] font-medium inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                    active ? 'bg-[#111318] text-white shadow-2xs' : 'bg-[#F4F5F7] hover:bg-[#EAECEF] text-[#475569]'
                  }`}
                >
                  <Icon size={14} weight={active ? 'fill' : 'regular'} />
                  {t.label}
                  {t.count !== null && (
                    <span
                      className={`px-1.5 py-0.2 rounded-full text-[11px] font-mono ${
                        active ? 'bg-white/20 text-white' : 'bg-white text-[#64748B]'
                      }`}
                    >
                      {t.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {(tab === 'projects' || tab === 'sessions') && (
            <div className="relative w-64">
              <MagnifyingGlass size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#868C98]" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={tab === 'projects' ? '筛选远程项目...' : '搜索远程 AI 会话...'}
                className="w-full h-8.5 pl-8 pr-3 rounded-xl bg-[#F4F5F7] border border-transparent focus:border-[#1D4ED8] focus:bg-white focus:outline-none text-[12.5px]"
              />
            </div>
          )}
        </div>
      </div>

      {!snap && tab !== 'terminal' && (
        <div className="bg-white rounded-2xl border border-[#E4E7EC] py-14 px-6 text-center space-y-3">
          <HardDrives size={32} className="mx-auto text-[#94A3B8]" weight="duotone" />
          <div className="text-[15px] font-semibold text-[#111318]">
            尚未对「{node.name}」执行过信息检索
          </div>
          <p className="text-[13px] text-[#64748B] max-w-md mx-auto">
            确认对方已启动 DeskCraft 远程托盘节点后，点击下方按钮即可一键拉取该电脑的 Web 项目、实时监听端口与 Antigravity / Codex / Claude 会话记录。
          </p>
          <button
            onClick={onInspect}
            disabled={inspecting}
            className="h-9 px-5 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowsClockwise size={15} className={inspecting ? 'animate-spin' : ''} />
            立即一键检索
          </button>
        </div>
      )}

      {snap && tab === 'projects' && (
        <RemoteProjectsTab
          totalCount={projects.length}
          projects={filteredProjects}
          busyAction={busyAction}
          onStartProject={handleStartRemoteProject}
          onKillPid={handleKillRemotePid}
          onCopyText={onCopyText}
        />
      )}

      {snap && tab === 'services' && (
        <RemoteServicesTab
          services={services}
          busyAction={busyAction}
          onKillPid={handleKillRemotePid}
          onCopyText={onCopyText}
        />
      )}

      {snap && tab === 'sessions' && (
        <RemoteSessionsTab
          totalCount={sessions.length}
          sessions={filteredSessions}
          harnessOptions={harnessOptions}
          harnessFilter={harnessFilter}
          onChangeHarness={setHarnessFilter}
          onCopyText={onCopyText}
        />
      )}

      {tab === 'terminal' && <RemoteTerminalTab node={node} onNotify={onNotify} />}
    </div>
  );
}
