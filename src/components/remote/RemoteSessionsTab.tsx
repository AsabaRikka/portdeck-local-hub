import { Copy, FolderOpen } from '@phosphor-icons/react';
import { formatRelativeTime } from '../../api';
import type { RemoteAgentSession } from '../../types';

const HARNESS_BADGE: Record<string, string> = {
  Antigravity: 'bg-[#EFF4FF] text-[#1D4ED8] border-[#1D4ED8]/25',
  Codex: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  'Claude Code': 'bg-amber-50 text-amber-800 border-amber-200',
};

interface RemoteSessionsTabProps {
  totalCount: number;
  sessions: RemoteAgentSession[];
  harnessOptions: [string, number][];
  harnessFilter: string;
  onChangeHarness: (h: string) => void;
  onCopyText: (text: string, label: string) => void;
}

export function RemoteSessionsTab({
  totalCount,
  sessions,
  harnessOptions,
  harnessFilter,
  onChangeHarness,
  onCopyText,
}: RemoteSessionsTabProps) {
  return (
    <div className="bg-white rounded-2xl border border-[#E4E7EC] overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
      {harnessOptions.length > 0 && (
        <div className="px-5 py-3 bg-[#FAFBFD] border-b border-[#EEF0F4] flex flex-wrap items-center gap-1.5">
          <button
            onClick={() => onChangeHarness('all')}
            className={`h-7 px-2.5 rounded-lg text-[12px] font-medium cursor-pointer ${
              harnessFilter === 'all'
                ? 'bg-[#1D4ED8] text-white'
                : 'bg-white border border-[#E4E7EC] text-[#525866]'
            }`}
          >
            全部 Harness ({totalCount})
          </button>
          {harnessOptions.map(([hName, cnt]) => (
            <button
              key={hName}
              onClick={() => onChangeHarness(hName)}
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

      {sessions.length === 0 ? (
        <div className="py-12 text-center text-[13px] text-[#64748B]">暂未检索到 AI 会话记录</div>
      ) : (
        <div className="divide-y divide-[#EEF0F4]">
          {sessions.map((s) => (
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
  );
}
