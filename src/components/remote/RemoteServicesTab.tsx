import { ArrowSquareOut, Copy, Stop } from '@phosphor-icons/react';
import type { RemoteLiveService } from '../../types';

interface RemoteServicesTabProps {
  services: RemoteLiveService[];
  busyAction: string | null;
  onKillPid: (pid: number) => void;
  onCopyText: (text: string, label: string) => void;
}

export function RemoteServicesTab({
  services,
  busyAction,
  onKillPid,
  onCopyText,
}: RemoteServicesTabProps) {
  return (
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
                  <span className="font-semibold text-[13.5px] font-mono text-[#111318]">{svc.name}</span>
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
                  onClick={() => onKillPid(svc.pid)}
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
  );
}
