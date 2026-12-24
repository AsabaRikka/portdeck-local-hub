import { Check, Copy, DeviceMobile, PencilSimple, QrCode, X } from '@phosphor-icons/react';
import type { LanShareStatus } from '../../types';

interface LanHubShareCardProps {
  status: LanShareStatus;
  busy: boolean;
  editing: boolean;
  editingPortVal: string;
  onStartEdit: () => void;
  onChangeEditVal: (val: string) => void;
  onCancelEdit: () => void;
  onSavePort: () => void;
  onToggleHub: (enable: boolean) => void;
  onCopyText: (text: string, label: string) => void;
  onOpenQr: (title: string, url: string) => void;
}

export function LanHubShareCard({
  status,
  busy,
  editing,
  editingPortVal,
  onStartEdit,
  onChangeEditVal,
  onCancelEdit,
  onSavePort,
  onToggleHub,
  onCopyText,
  onOpenQr,
}: LanHubShareCardProps) {
  return (
    <div className="bg-white rounded-2xl border border-[#E4E7EC] p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
      <div className="flex items-start gap-3.5 min-w-0">
        <div
          className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
            status.shareHub ? 'bg-emerald-600 text-white' : 'bg-[#111318] text-white'
          }`}
        >
          <DeviceMobile size={20} weight="fill" />
        </div>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-[15px] text-[#111318]">
              共享 Portdeck 控制台本身到局域网
            </span>
            {status.shareHub ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-medium">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                局域网在线
              </span>
            ) : (
              <span className="px-2 py-0.5 rounded-full bg-[#F4F5F7] text-[#64748B] text-[11px]">
                仅本机访问
              </span>
            )}
            {status.shareHub && status.hubRequestCount > 0 && (
              <span className="text-[11px] font-mono text-[#64748B]">
                {status.hubRequestCount} 次请求
              </span>
            )}
          </div>
          <p className="text-[12.5px] text-[#525866] mt-0.5">
            开启后，局域网设备也可以直接打开 Portdeck 面板浏览和启停项目（主控制台 localhost:4160 不受影响）。
          </p>

          {status.shareHub && (status.hubUrl || status.hubTailscaleUrl) && (
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {status.hubUrl && (
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-[12px] font-mono text-emerald-800">
                  <span className="font-sans text-[10.5px] font-semibold text-emerald-700">局域网</span>
                  <a href={status.hubUrl} target="_blank" rel="noopener noreferrer" className="hover:underline">
                    {status.hubUrl}
                  </a>
                  <button
                    onClick={() => onCopyText(status.hubUrl!, '控制台局域网地址')}
                    className="p-0.5 rounded hover:bg-white/70 cursor-pointer"
                    title="复制局域网地址"
                  >
                    <Copy size={12} />
                  </button>
                  <button
                    onClick={() => onOpenQr('Portdeck 控制台 (局域网)', status.hubUrl!)}
                    className="p-0.5 rounded hover:bg-white/70 cursor-pointer"
                    title="局域网扫码"
                  >
                    <QrCode size={13} />
                  </button>
                </div>
              )}
              {status.hubTailscaleUrl && status.hubTailscaleUrl !== status.hubUrl && (
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#EFF4FF] border border-[#1D4ED8]/25 text-[12px] font-mono text-[#1D4ED8]">
                  <span className="font-sans text-[10.5px] font-semibold">Tailscale</span>
                  <a href={status.hubTailscaleUrl} target="_blank" rel="noopener noreferrer" className="hover:underline">
                    {status.hubTailscaleUrl}
                  </a>
                  <button
                    onClick={() => onCopyText(status.hubTailscaleUrl!, '控制台 Tailscale 地址')}
                    className="p-0.5 rounded hover:bg-white/70 cursor-pointer"
                    title="复制 Tailscale 地址"
                  >
                    <Copy size={12} />
                  </button>
                  <button
                    onClick={() => onOpenQr('Portdeck 控制台 (Tailscale)', status.hubTailscaleUrl!)}
                    className="p-0.5 rounded hover:bg-white/70 cursor-pointer"
                    title="Tailscale 扫码"
                  >
                    <QrCode size={13} />
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2.5 shrink-0">
        {editing ? (
          <div className="flex items-center gap-1">
            <input
              type="number"
              value={editingPortVal}
              onChange={(e) => onChangeEditVal(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && onSavePort()}
              className="w-20 h-8 px-2 rounded-lg border border-[#1D4ED8] text-[12.5px] font-mono focus:outline-none"
              autoFocus
            />
            <button
              onClick={onSavePort}
              className="w-8 h-8 rounded-lg bg-[#1D4ED8] text-white flex items-center justify-center cursor-pointer"
            >
              <Check size={14} weight="bold" />
            </button>
            <button
              onClick={onCancelEdit}
              className="w-8 h-8 rounded-lg border border-[#E4E7EC] text-[#64748B] flex items-center justify-center cursor-pointer"
            >
              <X size={13} />
            </button>
          </div>
        ) : (
          <button
            onClick={onStartEdit}
            className="h-8 px-2.5 rounded-lg bg-[#F8FAFC] hover:bg-[#F1F5F9] border border-[#E4E7EC] text-[12px] font-mono text-[#475569] inline-flex items-center gap-1 cursor-pointer"
            title="自定义共享端口"
          >
            :{status.hubLanPort}
            <PencilSimple size={12} />
          </button>
        )}

        <button
          disabled={busy}
          onClick={() => onToggleHub(!status.shareHub)}
          className={`h-9 px-4 rounded-xl text-[13px] font-medium transition-all cursor-pointer whitespace-nowrap ${
            status.shareHub
              ? 'bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700'
              : 'bg-[#111318] hover:bg-[#1F2430] text-white'
          }`}
        >
          {status.shareHub ? '关闭共享' : '开启共享'}
        </button>
      </div>
    </div>
  );
}
