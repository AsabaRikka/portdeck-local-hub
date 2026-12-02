import { useState } from 'react';
import { FolderOpen, FolderPlus, Plus, X } from '@phosphor-icons/react';
import { motion } from 'motion/react';
import { api } from '../../api';
import type { ScanRoot } from '../../types';

interface AddScanRootModalProps {
  onClose: () => void;
  onAdded: (root: ScanRoot, scanNow: boolean) => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

const AGENT_PRESETS = [
  'Cherry Studio',
  'Antigravity',
  'Codex',
  'Claude Code',
  'Cursor',
  'Trae / Windsurf',
  '个人 Web 项目',
];

export function AddScanRootModal({ onClose, onAdded, onNotify }: AddScanRootModalProps) {
  const [rootPath, setRootPath] = useState('');
  const [label, setLabel] = useState('');
  const [scanNow, setScanNow] = useState(true);
  const [picking, setPicking] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  async function handlePickFolder() {
    setPicking(true);
    try {
      const { path: picked } = await api.pickFolder();
      if (picked) {
        setRootPath(picked);
        if (!label.trim()) {
          const base = picked.replace(/[\\/]+$/, '').split(/[\\/]/).pop() || '';
          setLabel(base);
        }
      }
    } catch (err: any) {
      onNotify(err.message || '无法打开系统目录选择器，请直接粘贴路径', 'error');
    } finally {
      setPicking(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleanPath = rootPath.trim().replace(/^["']|["']$/g, '');
    if (!cleanPath) {
      onNotify('请输入或选择 Agent 项目根目录路径', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const added = await api.addScanRoot(cleanPath, label.trim() || undefined);
      onAdded(added, scanNow);
      onClose();
    } catch (err: any) {
      onNotify(err.message || '添加监听目录失败，请确认路径存在', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        onClick={onClose}
        className="fixed inset-0 bg-[#111318]/35 backdrop-blur-[2px]"
      />
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="relative z-10 w-full max-w-[520px] bg-white rounded-2xl border border-[#E4E7EC] shadow-2xl overflow-hidden"
      >
        <div className="px-6 py-4 border-b border-[#EEF0F4] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#EFF4FF] text-[#1D4ED8] flex items-center justify-center">
              <FolderPlus size={18} weight="duotone" />
            </div>
            <div>
              <h2 className="text-[15.5px] font-bold text-[#111318]">添加 Agent 监听目录</h2>
              <p className="text-[12px] text-[#64748B]">
                支持同时添加多个 Agent 工作区，一键联合扫描识别
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl text-[#64748B] hover:text-[#111318] hover:bg-[#F4F5F7] cursor-pointer"
          >
            <X size={17} weight="bold" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {/* Directory Path */}
          <div>
            <label className="block text-[12px] font-medium text-[#374151] mb-1.5">
              本地根目录路径 *
            </label>
            <div className="flex gap-2">
              <div className="flex-1 flex items-center px-3 h-10 rounded-xl border border-[#D8DCE3] focus-within:border-[#1D4ED8] focus-within:ring-2 focus-within:ring-[#1D4ED8]/15 bg-[#FAFBFD] focus-within:bg-white transition-all">
                <FolderOpen size={16} className="text-[#1D4ED8] mr-2 shrink-0" />
                <input
                  type="text"
                  autoFocus
                  required
                  value={rootPath}
                  onChange={(e) => setRootPath(e.target.value)}
                  placeholder="可直接粘贴路径，例如 D:\codex-projects"
                  className="flex-1 bg-transparent text-[13px] font-mono text-[#111318] focus:outline-none"
                />
              </div>
              <button
                type="button"
                disabled={picking}
                onClick={handlePickFolder}
                className="h-10 px-3.5 rounded-xl border border-[#D8DCE3] bg-white hover:bg-[#F4F5F7] text-[12.5px] font-medium text-[#111318] cursor-pointer whitespace-nowrap"
              >
                {picking ? '选择中...' : '浏览文件夹'}
              </button>
            </div>
            <p className="text-[11px] text-[#868C98] mt-1">
              提示：可以直接从 Windows 资源管理器地址栏复制路径粘贴到这里
            </p>
          </div>

          {/* Agent Label */}
          <div>
            <label className="block text-[12px] font-medium text-[#374151] mb-1.5">
              目录别名 / 所属 Agent
            </label>
            <input
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="例如：Codex 工作区、Antigravity 项目（留空默认取文件夹名）"
              className="w-full h-10 px-3 rounded-xl border border-[#D8DCE3] focus:border-[#1D4ED8] focus:outline-none text-[13px]"
            />
            <div className="flex flex-wrap gap-1.5 mt-2">
              {AGENT_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setLabel(preset)}
                  className={`px-2 py-0.5 rounded-full text-[11px] border transition-colors cursor-pointer ${
                    label === preset
                      ? 'bg-[#EFF4FF] border-[#1D4ED8]/40 text-[#1D4ED8] font-medium'
                      : 'bg-[#F8FAFC] border-[#E4E7EC] text-[#525866] hover:border-[#CBD5E1]'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          <label className="flex items-center gap-2 text-[12.5px] text-[#374151] cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={scanNow}
              onChange={(e) => setScanNow(e.target.checked)}
              className="accent-[#1D4ED8]"
            />
            保存后立即扫描该目录中的 Web 项目
          </label>

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[#EEF0F4]">
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-4 rounded-xl border border-[#D8DCE3] text-[13px] font-medium text-[#475569] hover:bg-[#F4F5F7] cursor-pointer"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="h-9 px-5 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[13px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus size={14} weight="bold" />
              {submitting ? '保存中...' : '添加此目录'}
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}
