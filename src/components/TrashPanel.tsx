import { useState } from 'react';
import {
  Archive,
  ArrowCounterClockwise,
  FolderOpen,
  MagnifyingGlass,
  ShieldCheck,
  Trash,
  Warning,
  X,
} from '@phosphor-icons/react';
import { api, formatRelativeTime } from '../api';
import type { Project } from '../types';

interface TrashPanelProps {
  trashedProjects: Project[];
  onRestore: (project: Project) => Promise<void>;
  onRestoreAll: () => Promise<void>;
  onDeleteRecord: (project: Project) => Promise<void>;
  onEmptyRecords: () => Promise<void>;
  onRecycleDisk: (project: Project) => Promise<void>;
}

const CAT_LABEL: Record<string, string> = {
  fullstack: '全栈应用',
  integrated: '前后端一体化',
  frontend: '前端工程',
  'python-web': 'Python 服务',
  static: '静态页面',
  tool: '本地工具',
};

export function TrashPanel({
  trashedProjects,
  onRestore,
  onRestoreAll,
  onDeleteRecord,
  onEmptyRecords,
  onRecycleDisk,
}: TrashPanelProps) {
  const [query, setQuery] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmRecycle, setConfirmRecycle] = useState<Project | null>(null);

  const filtered = trashedProjects.filter((p) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return [p.name, p.folderName, p.path, p.description, p.trashReason || '']
      .join(' ')
      .toLowerCase()
      .includes(q);
  });

  async function runBusy(key: string, fn: () => Promise<void>) {
    setBusyId(key);
    try {
      await fn();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-white rounded-2xl border border-[#E4E7EC] p-6 bg-arch-grid shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#F4F5F7] text-[#475569] text-[11.5px] font-medium mb-2">
              <Archive size={13} weight="fill" />
              项目隔离箱 / 回收站
            </div>
            <h1 className="text-[22px] font-bold tracking-tight text-[#111318]">
              暂时不用的项目收纳在这里（{trashedProjects.length}）
            </h1>
            <p className="text-[13.5px] text-[#525866] mt-1 max-w-2xl">
              放入隔离箱的项目会自动从主控制台、端口冲突检测与 Git 待提交提醒中隐藏，再次扫描 Agent 目录也不会被重复导入；本地磁盘代码完整保留，可随时一键恢复或安全移入 Windows 系统回收站。
            </p>
          </div>

          {trashedProjects.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                disabled={busyId !== null}
                onClick={() => runBusy('restore-all', onRestoreAll)}
                className="h-9 px-3.5 rounded-xl bg-white hover:bg-[#EFF4FF] border border-[#D8DCE3] hover:border-[#1D4ED8]/40 text-[#111318] hover:text-[#1D4ED8] text-[12.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <ArrowCounterClockwise size={14} weight="bold" />
                全部恢复
              </button>
              <button
                disabled={busyId !== null}
                onClick={() => {
                  if (
                    !window.confirm(
                      `确认清空隔离箱中的 ${trashedProjects.length} 条记录吗？\n（仅从 Portdeck 列表移除，不会删除本地硬盘文件，下次扫描可重新识别）`
                    )
                  ) {
                    return;
                  }
                  runBusy('empty', onEmptyRecords);
                }}
                className="h-9 px-3.5 rounded-xl bg-white hover:bg-rose-50 border border-[#D8DCE3] hover:border-rose-200 text-[#64748B] hover:text-rose-700 text-[12.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Trash size={14} />
                清空隔离记录
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Content */}
      {trashedProjects.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#E4E7EC] py-16 px-6 text-center shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <div className="w-12 h-12 rounded-2xl bg-[#F4F5F7] text-[#64748B] flex items-center justify-center mx-auto mb-3">
            <ShieldCheck size={24} weight="duotone" />
          </div>
          <div className="text-[15px] font-semibold text-[#111318]">
            隔离箱是空的
          </div>
          <p className="text-[13px] text-[#64748B] mt-1 max-w-md mx-auto">
            在主面板任意项目卡片右上角点击「放入回收站 / 隔离箱」图标，即可把暂时不用的旧项目或实验页面一键隔离到这里。
          </p>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-[#E4E7EC] overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          {/* Search Toolbar */}
          <div className="px-5 py-3.5 bg-[#FAFBFD] border-b border-[#EEF0F4] flex flex-wrap items-center justify-between gap-3">
            <div className="text-[13.5px] font-semibold text-[#111318]">
              已隔离项目 ({filtered.length})
            </div>
            <div className="relative w-64">
              <MagnifyingGlass
                size={14}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-[#868C98]"
              />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="筛选已隔离项目..."
                className="w-full h-8 pl-8 pr-7 rounded-lg bg-white border border-[#D8DCE3] focus:border-[#1D4ED8] focus:outline-none text-[12.5px]"
              />
              {query && (
                <button
                  onClick={() => setQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-[#94A3B8] hover:text-[#111318] cursor-pointer"
                >
                  <X size={12} weight="bold" />
                </button>
              )}
            </div>
          </div>

          <div className="divide-y divide-[#EEF0F4]">
            {filtered.map((p) => {
              const rowBusy = busyId === p.id;
              return (
                <div
                  key={p.id}
                  className="px-5 py-4 hover:bg-[#FAFBFD] transition-colors flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <span className="font-semibold text-[14.5px] text-[#111318]">
                        {p.name}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-[#F4F5F7] text-[#525866] text-[11px]">
                        {CAT_LABEL[p.category] || p.category}
                      </span>
                      <span className="text-[11px] font-mono text-[#868C98]">
                        隔离于 {formatRelativeTime(p.trashedAt || p.updatedAt)}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-[12px] font-mono text-[#64748B]">
                      <FolderOpen size={13} className="shrink-0 text-[#94A3B8]" />
                      <span className="truncate" title={p.path}>
                        {p.path}
                      </span>
                      <button
                        onClick={() => api.openFolder(p.path)}
                        title="在资源管理器中查看本地文件夹"
                        className="text-[11px] font-sans text-[#1D4ED8] hover:underline shrink-0 cursor-pointer"
                      >
                        打开目录
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      disabled={rowBusy}
                      onClick={() => runBusy(p.id, () => onRestore(p))}
                      className="h-8 px-3.5 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[12.5px] font-medium inline-flex items-center gap-1.5 shadow-2xs cursor-pointer whitespace-nowrap"
                    >
                      <ArrowCounterClockwise size={13} weight="bold" />
                      恢复到面板
                    </button>

                    <button
                      disabled={rowBusy}
                      onClick={() => {
                        if (
                          !window.confirm(
                            `仅移出「${p.name}」的记录？\n本地硬盘文件不会受影响，下次扫描目录时会再次识别到它。`
                          )
                        ) {
                          return;
                        }
                        runBusy(p.id, () => onDeleteRecord(p));
                      }}
                      className="h-8 px-3 rounded-xl bg-white hover:bg-[#F4F5F7] border border-[#D8DCE3] text-[#475569] text-[12px] font-medium cursor-pointer whitespace-nowrap"
                    >
                      仅移出记录
                    </button>

                    <button
                      disabled={rowBusy}
                      onClick={() => setConfirmRecycle(p)}
                      className="h-8 px-3 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-[12px] font-medium inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    >
                      <Trash size={13} />
                      移入系统回收站
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Safe Confirmation Modal for Moving Folder to Windows Recycle Bin */}
      {confirmRecycle && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            onClick={() => setConfirmRecycle(null)}
            className="fixed inset-0 bg-[#111318]/40 backdrop-blur-[2px]"
          />
          <div className="relative z-10 w-full max-w-[460px] bg-white rounded-2xl border border-[#E4E7EC] shadow-2xl p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                <Warning size={22} weight="fill" />
              </div>
              <div>
                <h3 className="text-[15.5px] font-bold text-[#111318]">
                  将本地文件夹移入 Windows 系统回收站？
                </h3>
                <p className="text-[12.5px] text-[#525866] mt-1 leading-relaxed">
                  该操作会把下方真实磁盘目录移动到 Windows 桌面「回收站」（可从系统回收站还原，非永久粉碎），并同时删除 Portdeck 记录：
                </p>
              </div>
            </div>

            <div className="rounded-xl bg-[#FAFBFD] border border-[#E4E7EC] p-3">
              <div className="text-[13px] font-semibold text-[#111318] mb-1">
                {confirmRecycle.name}
              </div>
              <div className="text-[12px] font-mono text-rose-700 break-all">
                {confirmRecycle.path}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                onClick={() => setConfirmRecycle(null)}
                className="h-9 px-4 rounded-xl border border-[#D8DCE3] text-[13px] font-medium text-[#475569] hover:bg-[#F4F5F7] cursor-pointer"
              >
                取消
              </button>
              <button
                disabled={busyId === confirmRecycle.id}
                onClick={async () => {
                  const target = confirmRecycle;
                  setConfirmRecycle(null);
                  await runBusy(target.id, () => onRecycleDisk(target));
                }}
                className="h-9 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Trash size={14} weight="bold" />
                确认移入系统回收站
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
