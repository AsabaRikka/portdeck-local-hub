import { useState } from 'react';
import { FolderOpen, MagicWand, Plus, X } from '@phosphor-icons/react';
import { motion } from 'motion/react';
import { api } from '../../api';
import type { Project, ProjectCategory } from '../../types';

interface AddProjectModalProps {
  onClose: () => void;
  onCreated: (project: Project) => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export function AddProjectModal({ onClose, onCreated, onNotify }: AddProjectModalProps) {
  const [folderPath, setFolderPath] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<ProjectCategory>('frontend');
  const [version, setVersion] = useState('1.0.0');
  const [stackText, setStackText] = useState('');
  const [frontendType, setFrontendType] = useState<'dev-server' | 'static-html' | 'integrated' | 'external'>('dev-server');
  const [frontendEntry, setFrontendEntry] = useState('index.html');
  const [frontendCommand, setFrontendCommand] = useState('');
  const [frontendPort, setFrontendPort] = useState('');
  const [frontendUrl, setFrontendUrl] = useState('');
  const [backendEnabled, setBackendEnabled] = useState(false);
  const [backendCommand, setBackendCommand] = useState('');
  const [backendPort, setBackendPort] = useState('');
  const [combinedCommand, setCombinedCommand] = useState('');
  const [detecting, setDetecting] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  async function handlePickFolder() {
    try {
      const { path: picked } = await api.pickFolder();
      if (picked) {
        setFolderPath(picked);
        await runInspect(picked);
      }
    } catch (err: any) {
      onNotify(err.message || '打开目录选择器失败', 'error');
    }
  }

  async function runInspect(targetPath = folderPath) {
    if (!targetPath.trim()) return;
    setDetecting(true);
    try {
      const res = await api.inspectFolder(targetPath.trim());
      if (res.detected && res.project) {
        const p = res.project;
        setName(p.name || '');
        setDescription(p.description || '');
        setCategory(p.category || 'frontend');
        setVersion(p.version || '1.0.0');
        setStackText((p.stack || []).join(', '));
        setFrontendType(p.frontend?.type || 'dev-server');
        setFrontendEntry(p.frontend?.entryFile || '');
        setFrontendCommand(p.frontend?.command || '');
        setFrontendPort(p.frontend?.port ? String(p.frontend.port) : '');
        setFrontendUrl(p.frontend?.url || '');
        setBackendEnabled(Boolean(p.backend?.enabled));
        setBackendCommand(p.backend?.command || '');
        setBackendPort(p.backend?.port ? String(p.backend.port) : '');
        setCombinedCommand(p.combinedCommand || '');
        onNotify(`已自动识别：${p.detectedReason}`, 'success');
      } else if (res.fallback) {
        setName(res.fallback.name || '');
        onNotify('未检测到常见 Web 入口，已填入目录名，可手动补充命令', 'info');
      }
    } catch (err: any) {
      onNotify(err.message || '识别失败', 'error');
    } finally {
      setDetecting(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      onNotify('请填写项目名称', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const created = await api.createProject({
        name: name.trim(),
        path: folderPath.trim(),
        description: description.trim(),
        category,
        version: version.trim() || '1.0.0',
        stack: stackText
          .split(/[,，]/)
          .map((s) => s.trim())
          .filter(Boolean),
        frontend: {
          type: frontendType,
          entryFile: frontendEntry.trim(),
          command: frontendCommand.trim(),
          port: frontendPort ? Number(frontendPort) : null,
          url: frontendUrl.trim(),
        },
        backend: {
          enabled: backendEnabled,
          command: backendCommand.trim(),
          port: backendPort ? Number(backendPort) : null,
        },
        combinedCommand: combinedCommand.trim(),
      });
      onCreated(created);
      onNotify(`已添加项目「${created.name}」`, 'success');
      onClose();
    } catch (err: any) {
      onNotify(err.message || '创建项目失败', 'error');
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
        className="relative z-10 w-full max-w-[600px] bg-white rounded-2xl border border-[#E4E7EC] shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
      >
        <div className="px-6 py-4 border-b border-[#EEF0F4] flex items-center justify-between">
          <div>
            <h2 className="text-[16px] font-bold text-[#111318]">快速接入本地 Web 项目</h2>
            <p className="text-[12px] text-[#64748B]">选择目录后可一键自动识别前端与后端配置</p>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl text-[#64748B] hover:text-[#111318] hover:bg-[#F4F5F7] cursor-pointer"
          >
            <X size={18} weight="bold" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-4">
          {/* Folder Path + Auto Detect */}
          <div>
            <label className="block text-[12px] font-medium text-[#374151] mb-1.5">
              本地项目目录
            </label>
            <div className="flex gap-2">
              <div className="flex-1 flex items-center px-3 h-10 rounded-xl border border-[#D8DCE3] focus-within:border-[#1D4ED8] bg-[#FAFBFD]">
                <FolderOpen size={16} className="text-[#1D4ED8] mr-2 shrink-0" />
                <input
                  type="text"
                  value={folderPath}
                  onChange={(e) => setFolderPath(e.target.value)}
                  placeholder="e:\cherry project\project 59"
                  className="flex-1 bg-transparent text-[13px] font-mono focus:outline-none"
                />
              </div>
              <button
                type="button"
                onClick={handlePickFolder}
                className="h-10 px-3 rounded-xl border border-[#D8DCE3] bg-white hover:bg-[#F4F5F7] text-[12.5px] font-medium text-[#111318] cursor-pointer whitespace-nowrap"
              >
                浏览
              </button>
              <button
                type="button"
                onClick={() => runInspect()}
                disabled={!folderPath.trim() || detecting}
                className="h-10 px-3.5 rounded-xl bg-[#EFF4FF] hover:bg-[#DBEAFE] text-[#1D4ED8] text-[12.5px] font-medium inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                <MagicWand size={15} weight="bold" />
                {detecting ? '识别中...' : '自动识别'}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2">
              <label className="block text-[12px] font-medium text-[#374151] mb-1">
                项目名称 *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="例如：智能书签画廊"
                className="w-full h-9 px-3 rounded-xl border border-[#D8DCE3] focus:border-[#1D4ED8] focus:outline-none text-[13px]"
              />
            </div>
            <div>
              <label className="block text-[12px] font-medium text-[#374151] mb-1">
                初始版本
              </label>
              <input
                type="text"
                value={version}
                onChange={(e) => setVersion(e.target.value)}
                placeholder="1.0.0"
                className="w-full h-9 px-3 rounded-xl border border-[#D8DCE3] focus:border-[#1D4ED8] focus:outline-none text-[13px] font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[12px] font-medium text-[#374151] mb-1">
                项目类型
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ProjectCategory)}
                className="w-full h-9 px-3 rounded-xl border border-[#D8DCE3] text-[13px]"
              >
                <option value="fullstack">全栈应用（前后端分离）</option>
                <option value="integrated">前后端一体化</option>
                <option value="frontend">前端工程</option>
                <option value="python-web">Python Web</option>
                <option value="static">静态页面</option>
                <option value="tool">本地工具</option>
              </select>
            </div>
            <div>
              <label className="block text-[12px] font-medium text-[#374151] mb-1">
                技术栈 (逗号分隔)
              </label>
              <input
                type="text"
                value={stackText}
                onChange={(e) => setStackText(e.target.value)}
                placeholder="Vite, React, Express"
                className="w-full h-9 px-3 rounded-xl border border-[#D8DCE3] text-[13px] font-mono"
              />
            </div>
          </div>

          <div>
            <label className="block text-[12px] font-medium text-[#374151] mb-1">
              简介描述
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="一句话说明这个 Web 项目的用途"
              className="w-full h-9 px-3 rounded-xl border border-[#D8DCE3] text-[13px]"
            />
          </div>

          <div className="rounded-xl border border-[#E4E7EC] bg-[#FAFBFD] p-3.5 space-y-3">
            <div className="text-[12.5px] font-semibold text-[#111318]">前端访问与启动</div>
            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="block text-[11px] text-[#64748B] mb-1">方式</label>
                <select
                  value={frontendType}
                  onChange={(e) => setFrontendType(e.target.value as any)}
                  className="w-full h-9 px-2.5 rounded-lg bg-white border border-[#D8DCE3] text-[12px]"
                >
                  <option value="dev-server">Dev Server</option>
                  <option value="static-html">静态 HTML</option>
                  <option value="integrated">后端托管</option>
                  <option value="external">自定义链接</option>
                </select>
              </div>
              <div className="col-span-2">
                <label className="block text-[11px] text-[#64748B] mb-1">
                  {frontendType === 'static-html' ? '入口 HTML 文件' : '启动命令 / 访问 URL'}
                </label>
                {frontendType === 'static-html' ? (
                  <input
                    type="text"
                    value={frontendEntry}
                    onChange={(e) => setFrontendEntry(e.target.value)}
                    placeholder="index.html"
                    className="w-full h-9 px-2.5 rounded-lg bg-white border border-[#D8DCE3] text-[12.5px] font-mono"
                  />
                ) : frontendType === 'external' ? (
                  <input
                    type="text"
                    value={frontendUrl}
                    onChange={(e) => setFrontendUrl(e.target.value)}
                    placeholder="http://localhost:3000"
                    className="w-full h-9 px-2.5 rounded-lg bg-white border border-[#D8DCE3] text-[12.5px] font-mono"
                  />
                ) : (
                  <input
                    type="text"
                    value={frontendCommand}
                    onChange={(e) => setFrontendCommand(e.target.value)}
                    placeholder="npm run dev"
                    className="w-full h-9 px-2.5 rounded-lg bg-white border border-[#D8DCE3] text-[12.5px] font-mono"
                  />
                )}
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-[#E4E7EC] bg-[#FAFBFD] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[12.5px] font-semibold text-[#111318]">一键后端服务</span>
              <label className="inline-flex items-center gap-1.5 text-[12px] text-[#475569] cursor-pointer">
                <input
                  type="checkbox"
                  checked={backendEnabled}
                  onChange={(e) => setBackendEnabled(e.target.checked)}
                  className="accent-[#1D4ED8]"
                />
                包含后端进程
              </label>
            </div>
            {backendEnabled && (
              <div className="grid grid-cols-3 gap-2.5">
                <div className="col-span-2">
                  <input
                    type="text"
                    value={backendCommand}
                    onChange={(e) => setBackendCommand(e.target.value)}
                    placeholder="例如: python server.py 或 npm run dev:server"
                    className="w-full h-9 px-2.5 rounded-lg bg-white border border-[#D8DCE3] text-[12.5px] font-mono"
                  />
                </div>
                <div>
                  <input
                    type="number"
                    value={backendPort}
                    onChange={(e) => setBackendPort(e.target.value)}
                    placeholder="端口 3001"
                    className="w-full h-9 px-2.5 rounded-lg bg-white border border-[#D8DCE3] text-[12.5px] font-mono"
                  />
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2">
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
              <Plus size={15} weight="bold" />
              {submitting ? '添加中...' : '加入控制台'}
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}
