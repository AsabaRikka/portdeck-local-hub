import { Copy, X } from '@phosphor-icons/react';

interface LanQrModalProps {
  title: string;
  url: string;
  dataUrl: string;
  onClose: () => void;
  onCopyText: (text: string, label: string) => void;
}

export function LanQrModal({ title, url, dataUrl, onClose, onCopyText }: LanQrModalProps) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div onClick={onClose} className="fixed inset-0 bg-[#111318]/40 backdrop-blur-[2px]" />
      <div className="relative z-10 w-full max-w-[340px] bg-white rounded-2xl border border-[#E4E7EC] shadow-2xl p-6 text-center space-y-4">
        <div className="flex items-center justify-between">
          <div className="text-[14.5px] font-bold text-[#111318] truncate pr-2">{title}</div>
          <button
            onClick={onClose}
            className="w-7 h-7 rounded-lg hover:bg-[#F4F5F7] text-[#64748B] flex items-center justify-center cursor-pointer"
          >
            <X size={15} />
          </button>
        </div>
        <div className="bg-[#FAFBFD] border border-[#EAECF0] rounded-2xl p-4 inline-flex items-center justify-center mx-auto">
          <img src={dataUrl} alt={url} className="w-[216px] h-[216px]" />
        </div>
        <div className="text-[12px] text-[#525866]">
          确保手机与本机连接在同一个 Wi-Fi / 局域网下，直接微信或系统相机扫码访问
        </div>
        <div className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#F4F5F7] font-mono text-[12px] text-[#111318]">
          <span className="truncate flex-1 text-left">{url}</span>
          <button
            onClick={() => onCopyText(url, '局域网地址')}
            className="p-1 rounded hover:bg-white text-[#1D4ED8] cursor-pointer shrink-0"
            title="复制地址"
          >
            <Copy size={14} />
          </button>
        </div>
      </div>
    </div>
  );
}
