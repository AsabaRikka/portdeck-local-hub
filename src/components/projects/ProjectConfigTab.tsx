import { useEffect, useState } from 'react';
import { FloppyDisk, MagicWand, Power } from '@phosphor-icons/react';
import { api } from '../../api';
import type { Project, ProjectCategory } from '../../types';

interface ProjectConfigTabProps {
  project: Project;
  systemAutoStart?: {
    supported: boolean;
    enabled: boolean;
    stalePath: boolean;
    busy: boolean;
  };
  onEnableSystemAutoStart?: () => Promise<void>;
  onProjectUpdated: (project: Project) => void;
  onNotify: (
    msg: string,
    type?: 'success' | 'error' | 'info',
    action?: { label: string; onClick: () => void }
  ) => void;
}

export function ProjectConfigTab({
  project,
  systemAutoStart,
  onEnableSystemAutoStart,
  onProjectUpdated,
  onNotify,
}: ProjectConfigTabProps) {
  const [form, setForm] = useState(() => ({
    name: project.name,
    description: project.description,
    category: project.category as ProjectCategory,
    stackText: project.stack.join(', '),
    frontendType: project.frontend.type,
    frontendEntry: project.frontend.entryFile,
    frontendCommand: project.frontend.command,
    frontendPort: project.frontend.port ? String(project.frontend.port) : '',
    frontendUrl: project.frontend.url,
    backendEnabled: project.backend.enabled,
    backendCommand: project.backend.command,
    backendPort: project.backend.port ? String(project.backend.port) : '',
    combinedCommand: project.combinedCommand,
    autoStart: Boolean(project.autoStart),
  }));
  const [savingConfig, setSavingConfig] = useState(false);

  useEffect(() => {
    setForm({
      name: project.name,
      description: project.description,
      category: project.category,
      stackText: project.stack.join(', '),
      frontendType: project.frontend.type,
      frontendEntry: project.frontend.entryFile,
      frontendCommand: project.frontend.command,
      frontendPort: project.frontend.port ? String(project.frontend.port) : '',
      frontendUrl: project.frontend.url,
      backendEnabled: project.backend.enabled,
      backendCommand: project.backend.command,
      backendPort: project.backend.port ? String(project.backend.port) : '',
      combinedCommand: project.combinedCommand,
      autoStart: Boolean(project.autoStart),
    });
  }, [project]);

  const hasStartableCommand = Boolean(
    form.combinedCommand.trim() ||
      (form.backendEnabled && form.backendCommand.trim()) ||
      form.frontendCommand.trim()
  );
  const needsSystemAutoStart = Boolean(
    systemAutoStart?.supported && (!systemAutoStart.enabled || systemAutoStart.stalePath)
  );

  async function handleSaveConfig(e: React.FormEvent) {
    e.preventDefault();
    setSavingConfig(true);
    try {
      const updated = await api.updateProject(project.id, {
        name: form.name.trim() || project.folderName,
        description: form.description.trim(),
        category: form.category,
        stack: form.stackText
          .split(/[,，]/)
          .map((s) => s.trim())
          .filter(Boolean),
        frontend: {
          type: form.frontendType,
          entryFile: form.frontendEntry.trim(),
          command: form.frontendCommand.trim(),
          port: form.frontendPort ? Number(form.frontendPort) : null,
          url: form.frontendUrl.trim(),
        },
        backend: {
          enabled: form.backendEnabled,
          command: form.backendCommand.trim(),
          port: form.backendPort ? Number(form.backendPort) : null,
        },
        combinedCommand: form.combinedCommand.trim(),
        autoStart: !project.isSelfHub && hasStartableCommand ? form.autoStart : false,
      });
      onProjectUpdated(updated);
      if (updated.autoStart && !project.autoStart && needsSystemAutoStart && onEnableSystemAutoStart) {
        onNotify(
          '配置已保存。当前 Portdeck 自身尚未开启开机静默自启，需开启后才能在开机时自动拉起该项目',
          'info',
          {
            label: '一键开启',
            onClick: () => {
              void onEnableSystemAutoStart();
            },
          }
        );
      } else {
        onNotify('项目配置已保存', 'success');
      }
    } catch (err: any) {
      onNotify(err.message || '保存失败', 'error');
    } finally {
      setSavingConfig(false);
    }
  }

  return (
    <form onSubmit={handleSaveConfig} className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <div className="col-span-2">
          <label className="block text-[12px] font-medium text-[#525866] mb-1">项目名称</label>
          <input
            type="text"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            className="w-full h-9 px-3 rounded-xl border border-[#D8DCE3] focus:border-[#1D4ED8] focus:outline-none text-[13px]"
          />
        </div>
        <div>
          <label className="block text-[12px] font-medium text-[#525866] mb-1">项目分类</label>
          <select
            value={form.category}
            onChange={(e) => setForm({ ...form, category: e.target.value as ProjectCategory })}
            className="w-full h-9 px-3 rounded-xl border border-[#D8DCE3] focus:border-[#1D4ED8] focus:outline-none text-[13px]"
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
          <label className="block text-[12px] font-medium text-[#525866] mb-1">
            技术栈标签 (逗号分隔)
          </label>
          <input
            type="text"
            value={form.stackText}
            onChange={(e) => setForm({ ...form, stackText: e.target.value })}
            className="w-full h-9 px-3 rounded-xl border border-[#D8DCE3] focus:border-[#1D4ED8] focus:outline-none text-[13px] font-mono"
          />
        </div>
        <div className="col-span-2">
          <label className="block text-[12px] font-medium text-[#525866] mb-1">项目简介</label>
          <textarea
            rows={2}
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            className="w-full px-3 py-2 rounded-xl border border-[#D8DCE3] focus:border-[#1D4ED8] focus:outline-none text-[13px] resize-none"
          />
        </div>
      </div>

      <div className="rounded-2xl border border-[#E4E7EC] p-4 space-y-3 bg-[#FAFBFD]">
        <div className="text-[13px] font-semibold text-[#111318]">前端配置</div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-[11.5px] font-medium text-[#525866] mb-1">前端类型</label>
            <select
              value={form.frontendType}
              onChange={(e) => setForm({ ...form, frontendType: e.target.value as any })}
              className="w-full h-9 px-3 rounded-xl bg-white border border-[#D8DCE3] text-[12.5px]"
            >
              <option value="dev-server">开发服务器 (Vite / Next)</option>
              <option value="static-html">静态 HTML 代理</option>
              <option value="integrated">由后端托管页面</option>
              <option value="external">自定义链接</option>
            </select>
          </div>
          <div>
            <label className="block text-[11.5px] font-medium text-[#525866] mb-1">前端端口</label>
            <input
              type="number"
              value={form.frontendPort}
              onChange={(e) => setForm({ ...form, frontendPort: e.target.value })}
              placeholder="5173"
              className="w-full h-9 px-3 rounded-xl bg-white border border-[#D8DCE3] text-[12.5px] font-mono"
            />
          </div>
          <div className="col-span-2">
            <label className="block text-[11.5px] font-medium text-[#525866] mb-1">前端启动命令</label>
            <input
              type="text"
              value={form.frontendCommand}
              onChange={(e) => setForm({ ...form, frontendCommand: e.target.value })}
              placeholder="npm run dev"
              className="w-full h-9 px-3 rounded-xl bg-white border border-[#D8DCE3] text-[12.5px] font-mono"
            />
          </div>
          <div>
            <label className="block text-[11.5px] font-medium text-[#525866] mb-1">静态入口文件</label>
            <input
              type="text"
              value={form.frontendEntry}
              onChange={(e) => setForm({ ...form, frontendEntry: e.target.value })}
              placeholder="index.html"
              className="w-full h-9 px-3 rounded-xl bg-white border border-[#D8DCE3] text-[12.5px] font-mono"
            />
          </div>
          <div>
            <label className="block text-[11.5px] font-medium text-[#525866] mb-1">自定义访问 URL</label>
            <input
              type="text"
              value={form.frontendUrl}
              onChange={(e) => setForm({ ...form, frontendUrl: e.target.value })}
              placeholder="http://localhost:5173"
              className="w-full h-9 px-3 rounded-xl bg-white border border-[#D8DCE3] text-[12.5px] font-mono"
            />
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-[#E4E7EC] p-4 space-y-3 bg-[#FAFBFD]">
        <div className="flex items-center justify-between">
          <div className="text-[13px] font-semibold text-[#111318]">后端 / 服务启动配置</div>
          <label className="inline-flex items-center gap-2 text-[12px] text-[#475569] cursor-pointer">
            <input
              type="checkbox"
              checked={form.backendEnabled}
              onChange={(e) => setForm({ ...form, backendEnabled: e.target.checked })}
              className="rounded accent-[#1D4ED8]"
            />
            启用后端控制
          </label>
        </div>
        <div className="grid grid-cols-3 gap-3">
          <div className="col-span-2">
            <label className="block text-[11.5px] font-medium text-[#525866] mb-1">后端启动命令</label>
            <input
              type="text"
              value={form.backendCommand}
              onChange={(e) => setForm({ ...form, backendCommand: e.target.value })}
              placeholder="python server.py / npm run dev:server"
              className="w-full h-9 px-3 rounded-xl bg-white border border-[#D8DCE3] text-[12.5px] font-mono"
            />
          </div>
          <div>
            <label className="block text-[11.5px] font-medium text-[#525866] mb-1">后端端口</label>
            <input
              type="number"
              value={form.backendPort}
              onChange={(e) => setForm({ ...form, backendPort: e.target.value })}
              placeholder="3001"
              className="w-full h-9 px-3 rounded-xl bg-white border border-[#D8DCE3] text-[12.5px] font-mono"
            />
          </div>
          <div className="col-span-3">
            <label className="block text-[11.5px] font-medium text-[#525866] mb-1">
              一键全栈联合命令（可选，如 concurrently）
            </label>
            <input
              type="text"
              value={form.combinedCommand}
              onChange={(e) => setForm({ ...form, combinedCommand: e.target.value })}
              placeholder="npm run dev"
              className="w-full h-9 px-3 rounded-xl bg-white border border-[#D8DCE3] text-[12.5px] font-mono"
            />
          </div>
        </div>
      </div>

      {!project.isSelfHub && (
        <div className="rounded-2xl border border-[#E4E7EC] p-4 space-y-2.5 bg-[#FAFBFD]">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[13px] font-semibold text-[#111318]">
                <Power
                  size={15}
                  weight="bold"
                  className={form.autoStart && hasStartableCommand ? 'text-indigo-600' : 'text-[#64748B]'}
                />
                开机自动启动（随 Portdeck 启动拉起）
              </div>
              <p className="text-[11.5px] text-[#64748B] mt-0.5 leading-relaxed">
                {hasStartableCommand
                  ? '开启后，每次 Portdeck 后台启动时将静默自动拉起该项目的服务进程（若外部已在运行则自动跳过）。'
                  : '当前项目未配置启动命令（静态 HTML 页面随 Portdeck 启动即可直接访问，无需单独拉起进程）。'}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={form.autoStart && hasStartableCommand}
              disabled={!hasStartableCommand}
              onClick={() => setForm((prev) => ({ ...prev, autoStart: !prev.autoStart }))}
              className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                form.autoStart && hasStartableCommand ? 'bg-indigo-600' : 'bg-[#CBD5E1]'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                  form.autoStart && hasStartableCommand ? 'translate-x-4.5' : 'translate-x-0.5'
                }`}
              />
            </button>
          </div>

          {form.autoStart && hasStartableCommand && needsSystemAutoStart && onEnableSystemAutoStart && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-[#E4E7EC] text-[12px]">
              <span className="text-amber-700">
                {systemAutoStart?.stalePath
                  ? 'Portdeck 系统自启动路径已过期，请同步以保证开机生效'
                  : '尚未开启 Portdeck 自身「开机静默自启」，重启电脑后需手动打开 Portdeck 才会拉起'}
              </span>
              <button
                type="button"
                disabled={systemAutoStart?.busy}
                onClick={() => {
                  void onEnableSystemAutoStart();
                }}
                className="h-7 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11.5px] font-medium transition-colors cursor-pointer disabled:opacity-60"
              >
                {systemAutoStart?.busy
                  ? '设置中...'
                  : systemAutoStart?.stalePath
                  ? '修复 Portdeck 自启路径'
                  : '一键开启 Portdeck 静默自启'}
              </button>
            </div>
          )}
        </div>
      )}

      <div className="flex items-center justify-between pt-2">
        <button
          type="button"
          onClick={async () => {
            try {
              const res = await api.inspectFolder(project.path);
              if (res.detected && res.project) {
                const d = res.project;
                setForm((prev) => ({
                  ...prev,
                  category: d.category || prev.category,
                  stackText: (d.stack || []).join(', ') || prev.stackText,
                  frontendType: d.frontend?.type || prev.frontendType,
                  frontendEntry: d.frontend?.entryFile || '',
                  frontendCommand: d.frontend?.command || '',
                  frontendPort: d.frontend?.port ? String(d.frontend.port) : '',
                  frontendUrl: d.frontend?.url || '',
                  backendEnabled: Boolean(d.backend?.enabled),
                  backendCommand: d.backend?.command || '',
                  backendPort: d.backend?.port ? String(d.backend.port) : '',
                  combinedCommand: d.combinedCommand || '',
                }));
                onNotify(`已重新识别：${d.detectedReason}，点击右侧「保存配置」生效`, 'success');
              } else {
                onNotify('未检测到新的启动配置', 'info');
              }
            } catch (err: any) {
              onNotify(err.message || '重新识别失败', 'error');
            }
          }}
          className="h-10 px-4 rounded-xl bg-[#EFF4FF] hover:bg-[#DBEAFE] text-[#1D4ED8] text-[12.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
        >
          <MagicWand size={15} weight="bold" />
          重新自动识别命令
        </button>
        <button
          type="submit"
          disabled={savingConfig}
          className="h-10 px-5 rounded-xl bg-[#111318] hover:bg-[#1F242D] text-white text-[13px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
        >
          <FloppyDisk size={15} weight="bold" />
          {savingConfig ? '保存中...' : '保存配置'}
        </button>
      </div>
    </form>
  );
}
