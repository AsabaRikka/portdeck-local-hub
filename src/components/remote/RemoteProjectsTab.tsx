import { ArrowSquareOut, Copy, FolderOpen, GitBranch, Play, Stop } from '@phosphor-icons/react';
import type { RemoteDiscoveredProject } from '../../types';

const CAT_LABEL: Record<string, string> = {
  fullstack: '全栈应用',
  integrated: '前后端一体化',
  frontend: '前端工程',
  'python-web': 'Python 服务',
  static: '静态页面',
};

interface RemoteProjectsTabProps {
  totalCount: number;
  projects: RemoteDiscoveredProject[];
  busyAction: string | null;
  onStartProject: (proj: RemoteDiscoveredProject) => void;
  onKillPid: (pid: number) => void;
  onCopyText: (text: string, label: string) => void;
}

export function RemoteProjectsTab({
  totalCount,
  projects,
  busyAction,
  onStartProject,
  onKillPid,
  onCopyText,
}: RemoteProjectsTabProps) {
  if (projects.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-[#E4E7EC] py-12 text-center text-[13px] text-[#64748B]">
        {totalCount === 0
          ? '未在自动探测目录中发现 Web 项目，可点击上方「扫描目录」手动指定对方项目文件夹。'
          : '没有匹配的远程项目'}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
      {projects.map((proj) => (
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
                <p className="text-[12px] text-[#64748B] line-clamp-2 mt-0.5">{proj.description}</p>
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
                onClick={() => onStartProject(proj)}
                className="h-8 px-3 rounded-xl bg-[#111318] hover:bg-[#1F2430] text-white text-[12px] font-medium inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
              >
                <Play size={12} weight="fill" />
                {busyAction === `start:${proj.path}` ? '启动中...' : '远程启动'}
              </button>
            )}

            {proj.running && proj.livePid && (
              <button
                disabled={busyAction === `kill:${proj.livePid}`}
                onClick={() => onKillPid(proj.livePid!)}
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
  );
}
