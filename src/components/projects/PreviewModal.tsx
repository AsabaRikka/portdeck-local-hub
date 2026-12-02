import { useState } from 'react';
import {
  ArrowClockwise,
  ArrowSquareOut,
  Desktop,
  DeviceMobile,
  DeviceTablet,
  X,
} from '@phosphor-icons/react';
import { motion } from 'motion/react';
import type { Project } from '../../types';

interface PreviewModalProps {
  project: Project;
  url: string;
  onClose: () => void;
}

export function PreviewModal({ project, url, onClose }: PreviewModalProps) {
  const [viewport, setViewport] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');
  const [reloadKey, setReloadKey] = useState(0);

  const widthClass =
    viewport === 'desktop'
      ? 'w-full'
      : viewport === 'tablet'
      ? 'w-[768px]'
      : 'w-[390px]';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 md:p-6">
      <div
        onClick={onClose}
        className="fixed inset-0 bg-[#111318]/45 backdrop-blur-xs"
      />
      <motion.div
        initial={{ opacity: 0, scale: 0.97 }}
        animate={{ opacity: 1, scale: 1 }}
        className="relative z-10 w-full h-full max-w-[1440px] max-h-[90vh] bg-white rounded-2xl border border-[#E4E7EC] shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Browser Chrome Header */}
        <div className="h-13 px-4 border-b border-[#E4E7EC] bg-[#FAFBFD] flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <span className="font-semibold text-[13.5px] text-[#111318] truncate">
              {project.name}
            </span>
            <span className="px-2 py-0.5 rounded-full bg-[#EFF4FF] text-[#1D4ED8] text-[11px] font-mono">
              v{project.version}
            </span>
          </div>

          <div className="hidden md:flex items-center gap-2 px-3 py-1 rounded-lg bg-white border border-[#E4E7EC] text-[12px] font-mono text-[#64748B] max-w-md truncate">
            {url}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <div className="hidden sm:flex items-center bg-[#EEF0F4] p-0.5 rounded-lg mr-1">
              {[
                { id: 'desktop', icon: Desktop, title: '桌面端' },
                { id: 'tablet', icon: DeviceTablet, title: '平板' },
                { id: 'mobile', icon: DeviceMobile, title: '手机端' },
              ].map((v) => {
                const Icon = v.icon;
                return (
                  <button
                    key={v.id}
                    onClick={() => setViewport(v.id as any)}
                    title={v.title}
                    className={`p-1.5 rounded-md cursor-pointer ${
                      viewport === v.id
                        ? 'bg-white text-[#1D4ED8] shadow-xs'
                        : 'text-[#64748B] hover:text-[#111318]'
                    }`}
                  >
                    <Icon size={15} />
                  </button>
                );
              })}
            </div>

            <button
              onClick={() => setReloadKey((k) => k + 1)}
              title="刷新预览"
              className="p-2 rounded-lg text-[#64748B] hover:text-[#111318] hover:bg-[#EEF0F4] cursor-pointer"
            >
              <ArrowClockwise size={15} weight="bold" />
            </button>
            <button
              onClick={() => window.open(url, '_blank', 'noopener,noreferrer')}
              className="h-8 px-3 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[12px] font-medium inline-flex items-center gap-1 cursor-pointer"
            >
              <ArrowSquareOut size={13} weight="bold" />
              新窗口打开
            </button>
            <button
              onClick={onClose}
              className="p-2 rounded-lg text-[#64748B] hover:text-[#111318] hover:bg-[#EEF0F4] cursor-pointer"
            >
              <X size={16} weight="bold" />
            </button>
          </div>
        </div>

        {/* Iframe Stage */}
        <div className="flex-1 bg-[#EAECEF] flex justify-center overflow-auto p-3">
          <iframe
            key={reloadKey}
            src={url}
            title={project.name}
            className={`${widthClass} h-full bg-white rounded-xl border border-[#D8DCE3] shadow-sm transition-all duration-200`}
          />
        </div>
      </motion.div>
    </div>
  );
}
