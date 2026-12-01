import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowsClockwise,
  ArrowSquareOut,
  ChatCircleDots,
  Copy,
  FolderOpen,
  GitBranch,
  HardDrives,
  Heartbeat,
  MagnifyingGlass,
  PaperPlaneRight,
  Play,
  Sliders,
  Stack,
  Stop,
  Terminal,
  Trash,
  WarningCircle,
} from '@phosphor-icons/react';
import { api, formatRelativeTime } from '../api';
import type { RemoteDiscoveredProject, RemoteNode } from '../types';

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

const CAT_LABEL: Record<string, string> = {
  fullstack: '全栈应用',
  integrated: '前后端一体化',
  frontend: '前端工程',
  'python-web': 'Python 服务',
  static: '静态页面',
};

const HARNESS_BADGE: Record<string, string> = {
  Antigravity: 'bg-[#EFF4FF] text-[#1D4ED8] border-[#1D4ED8]/25',
  Codex: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  'Claude Code': 'bg-amber-50 text-amber-800 border-amber-200',
};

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

  // Remote scan roots inline editor
  const [editingRoots, setEditingRoots] = useState(false);
  const [rootsDraft, setRootsDraft] = useState((node.scanRoots || []).join('\n'));

  // Remote terminal state
  const [termCmd, setTermCmd] = useState('');
  const [termCwd, setTermCwd] = useState('');
  const [termHistory, setTermHistory] = useState<
    { id: number; command: string; cwd: string; stdout: string; stderr: string; exitCode: number }[]
  >([]);
  const [termRunning, setTermRunning] = useState(false);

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

  async function handleRunTerminal(cmdOverride?: string) {
    const cmd = (cmdOverride ?? termCmd).trim();
    if (!cmd) return;
    setTermRunning(true);
    try {
      const res = await api.execRemoteCommand(node.id, { command: cmd, cwd: termCwd });
      if (res.cwd) setTermCwd(res.cwd);
      setTermHistory((prev) => [
        {
          id: Date.now(),
          command: cmd,
          cwd: res.cwd || termCwd || '~',
          stdout: res.stdout,
          stderr: res.stderr,
          exitCode: res.exitCode,
        },
        ...prev.slice(0, 19),
      ]);
      if (!cmdOverride) setTermCmd('');
    } catch (err: any) {
      onNotify(err.message || '远程命令执行失败', 'error');
    } finally {
      setTermRunning(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Node Command Header */}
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
                <span className="text-[13px] font-mono font-normal text-[#868C98]">
                  ({sys.hostname})
                </span>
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
                  <span
                    key={d.name}
                    className="font-mono px-2 py-0.5 rounded bg-[#F8FAFC] border border-[#EAECF0]"
                  >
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

        {/* Inline Remote Scan Roots Editor */}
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

        {/* Sub-Tabs & Search */}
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
                    active
                      ? 'bg-[#111318] text-white shadow-2xs'
                      : 'bg-[#F4F5F7] hover:bg-[#EAECEF] text-[#475569]'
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
              <MagnifyingGlass
                size={14}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-[#868C98]"
              />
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

      {/* Empty Initial State if never inspected */}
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

      {/* TAB 1: Remote Projects */}
      {snap && tab === 'projects' && (
        filteredProjects.length === 0 ? (
          <div className="bg-white rounded-2xl border border-[#E4E7EC] py-12 text-center text-[13px] text-[#64748B]">
            {projects.length === 0
              ? '未在自动探测目录中发现 Web 项目，可点击上方「扫描目录」手动指定对方项目文件夹。'
              : '没有匹配的远程项目'}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filteredProjects.map((proj) => (
              <div
                key={proj.path}
                className={`bg-white rounded-2xl border overflow-hidden flex flex-col justify-between shadow-[0_1px_2px_rgba(15,23,42,0.04)] ${
                  proj.running ? 'border-emerald-300/80' : 'border-[#E4E7EC]'
                }`}
              >
                <div className="p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2 py-0.5 rounded-full bg-[#F4F5F7] text-[#475569] text-[11px] font-medium">
                      {CAT_LABEL[proj.category] || proj.category}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {proj.gitBranch && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200/70 text-emerald-700 text-[10.5px] font-mono">
                          <GitBranch size={10} weight="bold" />
                          {proj.gitBranch}
                        </span>
                      )}
                      {proj.running && proj.livePort && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-mono font-semibold">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                          :{proj.livePort}
                        </span>
                      )}
                    </div>
                  </div>

                  <div>
                    <div className="font-bold text-[15px] text-[#111318] truncate" title={proj.name}>
                      {proj.name}
                    </div>
                    {proj.description && (
                      <p className="text-[12px] text-[#64748B] line-clamp-2 mt-0.5">
                        {proj.description}
                      </p>
                    )}
                  </div>

                  <div className="rounded-xl bg-[#F8FAFC] border border-[#EAECF0] px-2.5 py-2 space-y-1 text-[11.5px] font-mono">
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="text-[#525866] truncate">
                        {proj.openUrl ? proj.openUrl.replace(/^https?:\/\//, '') : '未配置端口'}
                      </span>
                      {proj.openUrl && (
                        <button
                          onClick={() => onCopyText(proj.openUrl, '远程访问地址')}
                          className="p-0.5 rounded text-[#94A3B8] hover:text-[#111318] cursor-pointer"
                        >
                          <Copy size={12} />
                        </button>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-1.5 pt-1 border-t border-[#EEF0F4] text-[#64748B]">
                      <span className="truncate flex items-center gap-1 text-[11px]" title={proj.path}>
                        <FolderOpen size={11} className="shrink-0 text-[#94A3B8]" />
                        {proj.path}
                      </span>
                      <button
                        onClick={() => onCopyText(proj.path, '远程目录路径')}
                        className="p-0.5 rounded text-[#94A3B8] hover:text-[#111318] cursor-pointer"
                      >
                        <Copy size={12} />
                      </button>
                    </div>
                  </div>

                  {proj.stack.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {proj.stack.slice(0, 4).map((st) => (
                        <span
                          key={st}
                          className="px-2 py-0.5 rounded-md bg-[#F4F5F7] text-[#525866] text-[10.5px] font-mono"
                        >
                          {st}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="px-4 py-2.5 bg-[#FAFBFD] border-t border-[#EEF0F4] flex items-center justify-between gap-2">
                  {proj.running && proj.openUrl ? (
                    <a
                      href={proj.openUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="h-8 px-3 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[12px] font-medium inline-flex items-center gap-1"
                    >
                      <ArrowSquareOut size={13} weight="bold" />
                      打开远程前端
                    </a>
                  ) : (
                    <button
                      disabled={!proj.command || busyAction === `start:${proj.path}`}
                      onClick={() => handleStartRemoteProject(proj)}
                      className="h-8 px-3 rounded-xl bg-[#111318] hover:bg-[#1F2430] text-white text-[12px] font-medium inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                    >
                      <Play size={12} weight="fill" />
                      {busyAction === `start:${proj.path}` ? '启动中...' : '远程启动'}
                    </button>
                  )}

                  {proj.running && proj.livePid && (
                    <button
                      disabled={busyAction === `kill:${proj.livePid}`}
                      onClick={() => handleKillRemotePid(proj.livePid!)}
                      className="h-8 px-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-[12px] font-medium inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Stop size={12} weight="fill" />
                      停止
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )
      )}

      {/* TAB 2: Remote Live Services */}
      {snap && tab === 'services' && (
        <div className="bg-white rounded-2xl border border-[#E4E7EC] overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          {services.length === 0 ? (
            <div className="py-12 text-center text-[13px] text-[#64748B]">
              该远程电脑当前未检测到监听中的 Web / Dev 进程
            </div>
          ) : (
            <div className="divide-y divide-[#EEF0F4]">
              {services.map((svc) => (
                <div
                  key={svc.pid}
                  className="px-5 py-3.5 hover:bg-[#FAFBFD] flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-mono font-semibold">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                        {svc.ports.map((p) => `:${p}`).join(', ')}
                      </span>
                      <span className="font-semibold text-[13.5px] font-mono text-[#111318]">
                        {svc.name}
                      </span>
                      <span className="text-[11px] font-mono text-[#868C98]">PID {svc.pid}</span>
                    </div>
                    <div className="text-[11.5px] font-mono text-[#64748B] truncate" title={svc.commandLine}>
                      {svc.commandLine || '(无命令行参数)'}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {svc.url && (
                      <>
                        <a
                          href={svc.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="h-8 px-3 rounded-xl bg-white hover:bg-[#EFF4FF] border border-[#D8DCE3] text-[#334155] hover:text-[#1D4ED8] text-[12px] font-medium inline-flex items-center gap-1"
                        >
                          <ArrowSquareOut size={13} weight="bold" />
                          打开
                        </a>
                        <button
                          onClick={() => onCopyText(svc.url, '远程服务地址')}
                          className="h-8 px-2.5 rounded-xl bg-white hover:bg-[#F4F5F7] border border-[#E4E7EC] text-[#525866] text-[12px] cursor-pointer"
                        >
                          <Copy size={13} />
                        </button>
                      </>
                    )}
                    <button
                      disabled={busyAction === `kill:${svc.pid}`}
                      onClick={() => handleKillRemotePid(svc.pid)}
                      className="h-8 px-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-[12px] font-medium inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Stop size={12} weight="fill" />
                      停止
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: Remote AI Agent Sessions */}
      {snap && tab === 'sessions' && (
        <div className="bg-white rounded-2xl border border-[#E4E7EC] overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          {harnessOptions.length > 0 && (
            <div className="px-5 py-3 bg-[#FAFBFD] border-b border-[#EEF0F4] flex flex-wrap items-center gap-1.5">
              <button
                onClick={() => setHarnessFilter('all')}
                className={`h-7 px-2.5 rounded-lg text-[12px] font-medium cursor-pointer ${
                  harnessFilter === 'all'
                    ? 'bg-[#1D4ED8] text-white'
                    : 'bg-white border border-[#E4E7EC] text-[#525866]'
                }`}
              >
                全部 Harness ({sessions.length})
              </button>
              {harnessOptions.map(([hName, cnt]) => (
                <button
                  key={hName}
                  onClick={() => setHarnessFilter(hName)}
                  className={`h-7 px-2.5 rounded-lg text-[12px] font-medium cursor-pointer ${
                    harnessFilter === hName
                      ? 'bg-[#1D4ED8] text-white'
                      : 'bg-white border border-[#E4E7EC] text-[#525866]'
                  }`}
                >
                  {hName} ({cnt})
                </button>
              ))}
            </div>
          )}

          {filteredSessions.length === 0 ? (
            <div className="py-12 text-center text-[13px] text-[#64748B]">
              暂未检索到 AI 会话记录
            </div>
          ) : (
            <div className="divide-y divide-[#EEF0F4]">
              {filteredSessions.map((s) => (
                <div
                  key={`${s.harness}:${s.id}`}
                  className="px-5 py-3.5 hover:bg-[#FAFBFD] flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10.5px] font-semibold border ${
                          HARNESS_BADGE[s.harness] || 'bg-[#F4F5F7] text-[#475569] border-[#E4E7EC]'
                        }`}
                      >
                        {s.harness}
                      </span>
                      <span className="font-semibold text-[13.5px] text-[#111318] truncate max-w-[540px]">
                        {s.title}
                      </span>
                      <span className="text-[11px] font-mono text-[#868C98]">
                        {formatRelativeTime(s.updatedAt)}
                      </span>
                      {s.sizeKB !== undefined && (
                        <span className="text-[11px] font-mono text-[#94A3B8]">{s.sizeKB} KB</span>
                      )}
                    </div>
                    <div className="text-[11.5px] font-mono text-[#64748B] truncate" title={s.path}>
                      {s.cwd ? `目录: ${s.cwd} · ` : ''}
                      {s.path}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      onClick={() => onCopyText(s.id, '会话 ID')}
                      className="h-7.5 px-2.5 rounded-lg bg-white hover:bg-[#F4F5F7] border border-[#E4E7EC] text-[#475569] text-[11.5px] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Copy size={12} />
                      复制 ID
                    </button>
                    <button
                      onClick={() => onCopyText(s.path, '会话路径')}
                      className="h-7.5 px-2.5 rounded-lg bg-white hover:bg-[#F4F5F7] border border-[#E4E7EC] text-[#475569] text-[11.5px] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <FolderOpen size={12} />
                      复制路径
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: Remote PowerShell Terminal */}
      {tab === 'terminal' && (
        <div className="bg-white rounded-2xl border border-[#E4E7EC] p-5 space-y-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-[13.5px] font-semibold text-[#111318] flex items-center gap-2">
              <Terminal size={16} className="text-[#1D4ED8]" />
              远程 PowerShell 终端（{node.name} · {termCwd || '默认目录'}）
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { label: 'Tailscale 状态', cmd: 'tailscale status' },
                { label: '监听端口', cmd: 'netstat -ano | Select-String LISTENING | Select-Object -First 25' },
                { label: 'Node/Python 进程', cmd: 'Get-Process node,python -ErrorAction SilentlyContinue | Select-Object Id,ProcessName,CPU,WorkingSet64 | Format-Table -AutoSize' },
                { label: '磁盘空间', cmd: 'Get-PSDrive -PSProvider FileSystem | Format-Table -AutoSize' },
              ].map((q) => (
                <button
                  key={q.label}
                  disabled={termRunning}
                  onClick={() => handleRunTerminal(q.cmd)}
                  className="h-7 px-2.5 rounded-lg bg-[#F4F5F7] hover:bg-[#EFF4FF] text-[#475569] hover:text-[#1D4ED8] text-[11.5px] font-medium cursor-pointer"
                >
                  {q.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="text"
              value={termCmd}
              onChange={(e) => setTermCmd(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleRunTerminal()}
              placeholder={`在 ${node.name} 上执行 PowerShell 命令，例如：cd E:\\projects; ls`}
              className="flex-1 h-10 px-3.5 rounded-xl bg-[#F8FAFC] border border-[#D8DCE3] focus:border-[#1D4ED8] focus:bg-white focus:outline-none text-[13px] font-mono"
            />
            <button
              disabled={termRunning || !termCmd.trim()}
              onClick={() => handleRunTerminal()}
              className="h-10 px-4 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[13px] font-medium inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer shrink-0"
            >
              <PaperPlaneRight size={14} weight="fill" />
              {termRunning ? '执行中...' : '执行'}
            </button>
          </div>

          <div className="space-y-3 max-h-[420px] overflow-y-auto">
            {termHistory.length === 0 ? (
              <div className="rounded-xl bg-[#111318] text-slate-400 p-4 font-mono text-[12px]">
                输入命令或点击上方快捷命令，通过 DeskCraft Remote Agent 直接在 {node.name} 上执行。
              </div>
            ) : (
              termHistory.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl bg-[#111318] text-slate-100 p-3.5 font-mono text-[12px] space-y-2"
                >
                  <div className="flex items-center justify-between text-[11px] text-slate-400 border-b border-slate-800 pb-1.5">
                    <span className="text-sky-400">$ {item.command}</span>
                    <span>
                      {item.cwd} · exit {item.exitCode}
                    </span>
                  </div>
                  {item.stdout && (
                    <pre className="whitespace-pre-wrap break-all text-slate-100 leading-relaxed">
                      {item.stdout}
                    </pre>
                  )}
                  {item.stderr && (
                    <pre className="whitespace-pre-wrap break-all text-rose-400 leading-relaxed">
                      {item.stderr}
                    </pre>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
