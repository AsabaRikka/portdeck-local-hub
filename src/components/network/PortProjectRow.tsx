import {
  ArrowSquareOut,
  Check,
  Copy,
  FolderOpen,
  MagicWand,
  PencilSimple,
  Play,
  Stop,
  X,
} from '@phosphor-icons/react';
import { api } from '../../api';
import type { PortMatrix, Project } from '../../types';

type ProjectPortRowData = PortMatrix['projectRows'][number];

interface PortProjectRowProps {
  row: ProjectPortRowData;
  project?: Project;
  busyTarget: string | null;
  editingKey: string | null;
  editingVal: string;
  savingPort: boolean;
  onStartEdit: (key: string, initialVal: string) => void;
  onChangeEditVal: (val: string) => void;
  onCancelEdit: () => void;
  onSaveInlinePort: (projectId: string, role: 'frontend' | 'backend') => void;
  onSuggestAndApply: (projectId: string, role: 'frontend' | 'backend') => void;
  onOpenInspector: (project: Project, tab?: 'overview' | 'logs' | 'versions' | 'config') => void;
  onStart: (project: Project, target: 'frontend' | 'backend' | 'combined' | 'all') => void;
  onStop: (project: Project, target: 'frontend' | 'backend' | 'combined' | 'all') => void;
  onCopyText: (text: string, label: string) => void;
}

export function PortProjectRow({
  row,
  project,
  busyTarget,
  editingKey,
  editingVal,
  savingPort,
  onStartEdit,
  onChangeEditVal,
  onCancelEdit,
  onSaveInlinePort,
  onSuggestAndApply,
  onOpenInspector,
  onStart,
  onStop,
  onCopyText,
}: PortProjectRowProps) {
  const feKey = `${row.projectId}:frontend`;
  const beKey = `${row.projectId}:backend`;
  const isAnyRunning = project?.runtime.anyRunning || false;

  return (
    <div className="px-5 py-3.5 hover:bg-[#FAFBFD] transition-colors grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
      {/* Column 1: Project Name & Local Path */}
      <div className="lg:col-span-4 min-w-0">
        <div className="flex items-center gap-2 mb-1">
          <button
            onClick={() => project && onOpenInspector(project, 'overview')}
            className="font-semibold text-[14px] text-[#111318] hover:text-[#1D4ED8] truncate text-left cursor-pointer"
          >
            {row.name}
          </button>
          <span className="px-1.5 py-0.5 rounded bg-[#F4F5F7] text-[#64748B] text-[10.5px] font-mono shrink-0">
            v{row.version}
          </span>
        </div>
        <div className="flex items-center gap-1.5 text-[11.5px] font-mono text-[#64748B]">
          <FolderOpen size={13} className="shrink-0 text-[#94A3B8]" />
          <span className="truncate" title={row.path}>
            {row.path}
          </span>
          <button
            onClick={() => onCopyText(row.path, '本地路径')}
            title="复制本地路径"
            className="p-1 rounded hover:bg-[#EEF0F4] text-[#94A3B8] hover:text-[#111318] shrink-0 cursor-pointer"
          >
            <Copy size={12} />
          </button>
          <button
            onClick={() => api.openFolder(row.path)}
            title="在资源管理器中打开"
            className="p-1 rounded hover:bg-[#EEF0F4] text-[#94A3B8] hover:text-[#1D4ED8] shrink-0 cursor-pointer"
          >
            <ArrowSquareOut size={12} />
          </button>
        </div>
      </div>

      {/* Column 2: Frontend Address & Port */}
      <div className="lg:col-span-3 min-w-0">
        <div className="text-[10.5px] font-medium text-[#868C98] mb-1">前端地址与端口</div>
        <div className="flex items-center gap-1.5 flex-wrap">
          {editingKey === feKey ? (
            <div className="inline-flex items-center gap-1">
              <input
                type="number"
                autoFocus
                value={editingVal}
                onChange={(e) => onChangeEditVal(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') onSaveInlinePort(row.projectId, 'frontend');
                  if (e.key === 'Escape') onCancelEdit();
                }}
                className="w-20 h-7 px-2 rounded-lg border border-[#1D4ED8] text-[12px] font-mono focus:outline-none"
              />
              <button
                disabled={savingPort}
                onClick={() => onSaveInlinePort(row.projectId, 'frontend')}
                className="p-1 rounded-md bg-[#1D4ED8] text-white cursor-pointer"
              >
                <Check size={12} weight="bold" />
              </button>
              <button
                onClick={onCancelEdit}
                className="p-1 rounded-md bg-[#EEF0F4] text-[#475569] cursor-pointer"
              >
                <X size={12} weight="bold" />
              </button>
            </div>
          ) : (
            <div className="inline-flex items-center gap-1">
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11.5px] font-mono font-medium border ${
                  row.frontend.conflict
                    ? 'bg-amber-50 border-amber-300 text-amber-800'
                    : row.frontend.listening
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                    : 'bg-[#F4F5F7] border-[#E4E7EC] text-[#475569]'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    row.frontend.conflict
                      ? 'bg-amber-500'
                      : row.frontend.listening
                      ? 'bg-emerald-500'
                      : 'bg-[#94A3B8]'
                  }`}
                />
                {row.frontend.port ? `:${row.frontend.port}` : '无端口'}
              </span>
              {row.frontend.editablePort && (
                <>
                  <button
                    onClick={() => onStartEdit(feKey, row.frontend.port ? String(row.frontend.port) : '')}
                    title="修改前端端口"
                    className="p-1 rounded-md text-[#94A3B8] hover:text-[#1D4ED8] hover:bg-[#EFF4FF] cursor-pointer"
                  >
                    <PencilSimple size={12} />
                  </button>
                  <button
                    onClick={() => onSuggestAndApply(row.projectId, 'frontend')}
                    title="自动分配空闲前端端口"
                    className="p-1 rounded-md text-[#94A3B8] hover:text-[#1D4ED8] hover:bg-[#EFF4FF] cursor-pointer"
                  >
                    <MagicWand size={12} />
                  </button>
                </>
              )}
            </div>
          )}
        </div>
        {row.frontend.url && (
          <div className="flex items-center gap-1 mt-1 text-[11.5px] font-mono text-[#475569]">
            <a
              href={row.frontend.url}
              target="_blank"
              rel="noopener noreferrer"
              className="truncate hover:text-[#1D4ED8] hover:underline"
              title={row.frontend.url}
            >
              {row.frontend.url.replace(/^https?:\/\//, '')}
            </a>
            <button
              onClick={() => onCopyText(row.frontend.url, '前端地址')}
              className="p-0.5 text-[#94A3B8] hover:text-[#111318] shrink-0 cursor-pointer"
              title="复制前端地址"
            >
              <Copy size={11} />
            </button>
          </div>
        )}
      </div>

      {/* Column 3: Backend Address & Port */}
      <div className="lg:col-span-3 min-w-0">
        <div className="text-[10.5px] font-medium text-[#868C98] mb-1">后端接口与端口</div>
        {row.backend.enabled ? (
          <>
            <div className="flex items-center gap-1.5 flex-wrap">
              {editingKey === beKey ? (
                <div className="inline-flex items-center gap-1">
                  <input
                    type="number"
                    autoFocus
                    value={editingVal}
                    onChange={(e) => onChangeEditVal(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') onSaveInlinePort(row.projectId, 'backend');
                      if (e.key === 'Escape') onCancelEdit();
                    }}
                    className="w-20 h-7 px-2 rounded-lg border border-emerald-600 text-[12px] font-mono focus:outline-none"
                  />
                  <button
                    disabled={savingPort}
                    onClick={() => onSaveInlinePort(row.projectId, 'backend')}
                    className="p-1 rounded-md bg-emerald-600 text-white cursor-pointer"
                  >
                    <Check size={12} weight="bold" />
                  </button>
                  <button
                    onClick={onCancelEdit}
                    className="p-1 rounded-md bg-[#EEF0F4] text-[#475569] cursor-pointer"
                  >
                    <X size={12} weight="bold" />
                  </button>
                </div>
              ) : (
                <div className="inline-flex items-center gap-1">
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11.5px] font-mono font-medium border ${
                      row.backend.conflict
                        ? 'bg-amber-50 border-amber-300 text-amber-800'
                        : row.backend.listening
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                        : 'bg-[#F4F5F7] border-[#E4E7EC] text-[#475569]'
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        row.backend.conflict
                          ? 'bg-amber-500'
                          : row.backend.listening
                          ? 'bg-emerald-500 animate-pulse'
                          : 'bg-[#94A3B8]'
                      }`}
                    />
                    {row.backend.port ? `:${row.backend.port}` : '动态'}
                  </span>
                  <button
                    onClick={() => onStartEdit(beKey, row.backend.port ? String(row.backend.port) : '')}
                    title="修改后端端口"
                    className="p-1 rounded-md text-[#94A3B8] hover:text-emerald-700 hover:bg-emerald-50 cursor-pointer"
                  >
                    <PencilSimple size={12} />
                  </button>
                  <button
                    onClick={() => onSuggestAndApply(row.projectId, 'backend')}
                    title="自动分配空闲后端端口"
                    className="p-1 rounded-md text-[#94A3B8] hover:text-emerald-700 hover:bg-emerald-50 cursor-pointer"
                  >
                    <MagicWand size={12} />
                  </button>
                </div>
              )}
            </div>
            {row.backend.url && (
              <div className="flex items-center gap-1 mt-1 text-[11.5px] font-mono text-[#475569]">
                <a
                  href={row.backend.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="truncate hover:text-emerald-700 hover:underline"
                  title={row.backend.url}
                >
                  {row.backend.url.replace(/^https?:\/\//, '')}
                </a>
                <button
                  onClick={() => onCopyText(row.backend.url, '后端地址')}
                  className="p-0.5 text-[#94A3B8] hover:text-[#111318] shrink-0 cursor-pointer"
                  title="复制后端地址"
                >
                  <Copy size={11} />
                </button>
              </div>
            )}
          </>
        ) : (
          <span className="text-[12px] text-[#94A3B8]">纯前端 / 无独立后端</span>
        )}
      </div>

      {/* Column 4: Quick Start / Stop Controls */}
      <div className="lg:col-span-2 flex items-center lg:justify-end gap-1.5">
        {project && (project.combinedCommand || project.backend.command || project.frontend.command) ? (
          isAnyRunning ? (
            <button
              onClick={() => onStop(project, 'all')}
              disabled={Boolean(busyTarget && busyTarget.startsWith(project.id))}
              className="h-8 px-3 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-[12px] font-medium inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <Stop size={12} weight="fill" />
              停止
            </button>
          ) : (
            <button
              onClick={() =>
                onStart(
                  project,
                  project.combinedCommand
                    ? 'combined'
                    : project.backend.enabled && project.backend.command
                    ? 'backend'
                    : 'frontend'
                )
              }
              disabled={Boolean(busyTarget && busyTarget.startsWith(project.id))}
              className="h-8 px-3 rounded-xl bg-[#111318] hover:bg-[#1F242D] text-white text-[12px] font-medium inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <Play size={12} weight="fill" />
              启动
            </button>
          )
        ) : null}

        {row.frontend.url && (
          <button
            onClick={() => window.open(row.frontend.url, '_blank', 'noopener,noreferrer')}
            title="新标签访问前端地址"
            className="h-8 px-2.5 rounded-xl bg-white hover:bg-[#EFF4FF] border border-[#D8DCE3] hover:border-[#1D4ED8]/40 text-[#334155] hover:text-[#1D4ED8] text-[12px] font-medium inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <ArrowSquareOut size={13} weight="bold" />
            访问
          </button>
        )}
      </div>
    </div>
  );
}
