import {
  ArrowCounterClockwise,
  CheckCircle,
  GitDiff,
  Minus,
  Plus,
  X,
} from '@phosphor-icons/react';
import type { GitFileStatus } from '../../types';

interface GitWorkingTreeProps {
  files: GitFileStatus[];
  stagedCount: number;
  diffTitle: string | null;
  diffText: string;
  diffLoading: boolean;
  onStageAll: () => void;
  onUnstageAll: () => void;
  onStageFile: (path: string) => void;
  onUnstageFile: (path: string) => void;
  onDiscardFile: (file: GitFileStatus) => void;
  onOpenFileDiff: (file: GitFileStatus) => void;
  onCloseDiff: () => void;
}

export function GitWorkingTree({
  files,
  stagedCount,
  diffTitle,
  diffText,
  diffLoading,
  onStageAll,
  onUnstageAll,
  onStageFile,
  onUnstageFile,
  onDiscardFile,
  onOpenFileDiff,
  onCloseDiff,
}: GitWorkingTreeProps) {
  return (
    <>
      <section className="rounded-2xl border border-[#E4E7EC] bg-white overflow-hidden">
        <div className="px-4 py-2.5 bg-[#FAFBFD] border-b border-[#EEF0F4] flex items-center justify-between">
          <span className="text-[12.5px] font-semibold text-[#111318]">
            工作区文件变更 ({files.length})
          </span>
          {files.length > 0 && (
            <div className="flex items-center gap-2 text-[11.5px]">
              <button onClick={onStageAll} className="text-[#1D4ED8] hover:underline font-medium cursor-pointer">
                全部暂存
              </button>
              {stagedCount > 0 && (
                <button onClick={onUnstageAll} className="text-[#64748B] hover:text-[#111318] hover:underline cursor-pointer">
                  取消暂存
                </button>
              )}
            </div>
          )}
        </div>

        {files.length === 0 ? (
          <div className="py-6 px-4 text-center text-[12.5px] text-emerald-700 flex items-center justify-center gap-1.5">
            <CheckCircle size={16} weight="fill" />
            工作区干净，没有未提交的修改
          </div>
        ) : (
          <div className="divide-y divide-[#EEF0F4] max-h-[220px] overflow-y-auto">
            {files.map((f) => (
              <div
                key={f.path}
                className="px-4 py-2 flex items-center justify-between gap-2 hover:bg-[#FAFBFD] text-[12px]"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`w-6 text-center py-0.5 rounded font-mono text-[10.5px] font-bold shrink-0 ${
                      f.untracked
                        ? 'bg-emerald-50 text-emerald-700'
                        : f.statusCode === 'D'
                        ? 'bg-rose-50 text-rose-700'
                        : 'bg-amber-50 text-amber-700'
                    }`}
                  >
                    {f.statusCode}
                  </span>
                  <button
                    onClick={() => onOpenFileDiff(f)}
                    className="font-mono text-[#111318] hover:text-[#1D4ED8] truncate text-left cursor-pointer"
                    title={`点击查看 Diff: ${f.path}`}
                  >
                    {f.path}
                  </button>
                  {f.staged && (
                    <span className="px-1.5 py-0.2 rounded bg-[#EFF4FF] text-[#1D4ED8] text-[10px] shrink-0">
                      已暂存
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    onClick={() => onOpenFileDiff(f)}
                    title="查看 Diff"
                    className="p-1 rounded text-[#64748B] hover:text-[#1D4ED8] hover:bg-[#EFF4FF] cursor-pointer"
                  >
                    <GitDiff size={13} />
                  </button>
                  {f.staged ? (
                    <button
                      onClick={() => onUnstageFile(f.path)}
                      title="移出暂存区"
                      className="p-1 rounded text-[#64748B] hover:text-[#111318] hover:bg-[#EEF0F4] cursor-pointer"
                    >
                      <Minus size={13} weight="bold" />
                    </button>
                  ) : (
                    <button
                      onClick={() => onStageFile(f.path)}
                      title="暂存此文件"
                      className="p-1 rounded text-[#64748B] hover:text-[#1D4ED8] hover:bg-[#EFF4FF] cursor-pointer"
                    >
                      <Plus size={13} weight="bold" />
                    </button>
                  )}
                  <button
                    onClick={() => onDiscardFile(f)}
                    title="丢弃修改"
                    className="p-1 rounded text-[#94A3B8] hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                  >
                    <ArrowCounterClockwise size={13} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {diffTitle && (
        <section className="rounded-2xl border border-[#1E2430] bg-[#0F1117] text-[#E2E8F0] overflow-hidden">
          <div className="px-4 py-2 bg-[#161A23] border-b border-white/10 flex items-center justify-between gap-2">
            <span className="font-mono text-[11.5px] text-sky-300 truncate">{diffTitle}</span>
            <button onClick={onCloseDiff} className="p-1 rounded text-white/60 hover:text-white cursor-pointer">
              <X size={14} weight="bold" />
            </button>
          </div>
          <div className="p-3 font-mono text-[11.5px] leading-relaxed max-h-[260px] overflow-auto terminal-scroll">
            {diffLoading ? (
              <div className="text-slate-400">正在加载差异内容...</div>
            ) : (
              diffText.split('\n').map((line, i) => (
                <div
                  key={i}
                  className={
                    line.startsWith('+') && !line.startsWith('+++')
                      ? 'text-emerald-300 bg-emerald-500/10 px-1'
                      : line.startsWith('-') && !line.startsWith('---')
                      ? 'text-rose-300 bg-rose-500/10 px-1'
                      : line.startsWith('@@')
                      ? 'text-sky-300 px-1'
                      : 'text-slate-300 px-1'
                  }
                >
                  {line || ' '}
                </div>
              ))
            )}
          </div>
        </section>
      )}
    </>
  );
}
