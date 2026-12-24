import {
  ArrowSquareOut,
  Broadcast,
  Check,
  Copy,
  PencilSimple,
  Play,
  QrCode,
  X,
} from '@phosphor-icons/react';
import type { LanShareStatus, Project } from '../../types';

type LanShareItem = LanShareStatus['items'][number];

const CAT_LABEL: Record<string, string> = {
  fullstack: '全栈应用',
  integrated: '前后端一体化',
  frontend: '前端工程',
  'python-web': 'Python 服务',
  tool: '本地工具',
  static: '静态页面',
};

interface LanProjectRowProps {
  item: LanShareItem;
  fullProject?: Project;
  rowBusy: boolean;
  editing: boolean;
  editingPortVal: string;
  onStartEdit: () => void;
  onChangeEditVal: (val: string) => void;
  onCancelEdit: () => void;
  onSavePort: () => void;
  onToggleProject: (enable: boolean) => void;
  onStartProject: (project: Project) => void;
  onCopyText: (text: string, label: string) => void;
  onOpenQr: (title: string, url: string) => void;
}

export function LanProjectRow({
  item,
  fullProject,
  rowBusy,
  editing,
  editingPortVal,
  onStartEdit,
  onChangeEditVal,
  onCancelEdit,
  onSavePort,
  onToggleProject,
  onStartProject,
  onCopyText,
  onOpenQr,
}: LanProjectRowProps) {
  return (
    <div className="px-5 py-4 hover:bg-[#FAFBFD] transition-colors flex flex-col lg:flex-row lg:items-center justify-between gap-4">
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className={`w-2 h-2 rounded-full shrink-0 ${item.running ? 'bg-emerald-500' : 'bg-[#CBD5E1]'}`} />
          <span className="font-semibold text-[14.5px] text-[#111318] truncate">{item.name}</span>
          <span className="px-2 py-0.5 rounded-full bg-[#F4F5F7] text-[#525866] text-[11px]">
            {CAT_LABEL[item.category] || item.category}
          </span>
          <span className="text-[11.5px] font-mono text-[#868C98]">
            {item.localPort ? `本地 :${item.localPort}` : '动态端口'}
          </span>
          {!item.running && (
            <span className="text-[11px] px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200/70">
              服务未启动
            </span>
          )}
        </div>

        {item.active && (item.lanUrl || item.tailscaleUrl) ? (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            {item.lanUrl && (
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-[12px] font-mono font-medium">
                <span className="font-sans text-[10.5px] font-semibold text-emerald-700">局域网</span>
                <a
                  href={item.lanUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-emerald-950 hover:underline inline-flex items-center gap-1"
                >
                  {item.lanUrl}
                  <ArrowSquareOut size={11} />
                </a>
                <button
                  onClick={() => onCopyText(item.lanUrl!, `${item.name} 局域网地址`)}
                  className="p-0.5 rounded hover:bg-white/70 cursor-pointer"
                  title="复制局域网地址"
                >
                  <Copy size={12} />
                </button>
                <button
                  onClick={() => onOpenQr(`${item.name} (局域网)`, item.lanUrl!)}
                  className="p-0.5 rounded hover:bg-white/70 cursor-pointer"
                  title="局域网扫码"
                >
                  <QrCode size={13} />
                </button>
              </div>
            )}
            {item.tailscaleUrl && item.tailscaleUrl !== item.lanUrl && (
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#EFF4FF] border border-[#1D4ED8]/25 text-[#1D4ED8] text-[12px] font-mono font-medium">
                <span className="font-sans text-[10.5px] font-semibold">Tailscale</span>
                <a
                  href={item.tailscaleUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-[#1E40AF] hover:underline inline-flex items-center gap-1"
                >
                  {item.tailscaleUrl}
                  <ArrowSquareOut size={11} />
                </a>
                <button
                  onClick={() => onCopyText(item.tailscaleUrl!, `${item.name} Tailscale 地址`)}
                  className="p-0.5 rounded hover:bg-white/70 cursor-pointer"
                  title="复制 Tailscale 地址"
                >
                  <Copy size={12} />
                </button>
                <button
                  onClick={() => onOpenQr(`${item.name} (Tailscale)`, item.tailscaleUrl!)}
                  className="p-0.5 rounded hover:bg-white/70 cursor-pointer"
                  title="Tailscale 扫码"
                >
                  <QrCode size={13} />
                </button>
              </div>
            )}
            {item.requestCount > 0 && (
              <span className="text-[11px] font-mono text-[#868C98]">
                已转发 {item.requestCount} 次请求
              </span>
            )}
          </div>
        ) : (
          <div className="text-[12px] text-[#868C98]">
            未开启局域网共享 · 开启后将自动分配独立局域网端口并转发到本机前端
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2 shrink-0">
        {!item.running && fullProject && (
          <button
            onClick={() => onStartProject(fullProject)}
            className="h-8 px-3 rounded-xl bg-white hover:bg-[#EFF4FF] border border-[#D8DCE3] text-[#111318] hover:text-[#1D4ED8] text-[12px] font-medium inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <Play size={12} weight="fill" />
            先启动服务
          </button>
        )}

        {editing ? (
          <div className="flex items-center gap-1">
            <input
              type="number"
              value={editingPortVal}
              onChange={(e) => onChangeEditVal(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && onSavePort()}
              placeholder="19001"
              className="w-20 h-8 px-2 rounded-lg border border-[#1D4ED8] text-[12px] font-mono focus:outline-none"
              autoFocus
            />
            <button
              onClick={onSavePort}
              className="w-8 h-8 rounded-lg bg-[#1D4ED8] text-white flex items-center justify-center cursor-pointer"
            >
              <Check size={13} weight="bold" />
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
            title="自定义该项目的局域网共享端口"
          >
            {item.lanPort ? `:${item.lanPort}` : '自动端口'}
            <PencilSimple size={11} />
          </button>
        )}

        <button
          disabled={rowBusy}
          onClick={() => onToggleProject(!item.active)}
          className={`h-8 px-3.5 rounded-xl text-[12.5px] font-medium inline-flex items-center gap-1.5 transition-all disabled:opacity-50 cursor-pointer whitespace-nowrap ${
            item.active
              ? 'bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700'
              : 'bg-[#1D4ED8] hover:bg-[#1E40AF] text-white shadow-2xs'
          }`}
        >
          <Broadcast size={14} weight={item.active ? 'fill' : 'bold'} />
          {item.active ? '停止共享' : '共享到局域网'}
        </button>
      </div>
    </div>
  );
}
