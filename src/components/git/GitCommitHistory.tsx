import { Copy, GitCommit } from '@phosphor-icons/react';
import type { GitDetail } from '../../types';

interface GitCommitHistoryProps {
  commits: GitDetail['commits'];
  onOpenCommitDiff: (hash: string, shortHash: string, subject: string) => void;
  onCopyHash: (hash: string, shortHash: string) => void;
}

export function GitCommitHistory({
  commits,
  onOpenCommitDiff,
  onCopyHash,
}: GitCommitHistoryProps) {
  return (
    <section className="space-y-2.5">
      <div className="text-[13px] font-semibold text-[#111318]">
        最近提交记录 ({commits.length})
      </div>
      {commits.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#D8DCE3] p-4 text-[12.5px] text-[#868C98] text-center">
          暂无提交记录
        </div>
      ) : (
        <div className="rounded-2xl border border-[#E4E7EC] bg-white divide-y divide-[#EEF0F4] overflow-hidden">
          {commits.map((c) => (
            <div
              key={c.hash}
              className="px-4 py-2.5 hover:bg-[#FAFBFD] flex items-start justify-between gap-3"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 mb-0.5 flex-wrap">
                  <GitCommit size={14} className="text-[#1D4ED8] shrink-0" />
                  <button
                    onClick={() => onOpenCommitDiff(c.hash, c.shortHash, c.subject)}
                    className="text-[13px] font-medium text-[#111318] hover:text-[#1D4ED8] text-left truncate cursor-pointer"
                  >
                    {c.subject}
                  </button>
                </div>
                <div className="flex items-center gap-2 text-[11px] text-[#868C98] pl-5">
                  <span className="font-mono text-[#475569]">{c.shortHash}</span>
                  <span>·</span>
                  <span>{c.author}</span>
                  <span>·</span>
                  <span>{c.relativeDate}</span>
                </div>
              </div>
              <button
                onClick={() => onCopyHash(c.hash, c.shortHash)}
                title="复制完整 Hash"
                className="p-1.5 rounded-lg text-[#94A3B8] hover:text-[#111318] hover:bg-[#EEF0F4] shrink-0 cursor-pointer"
              >
                <Copy size={13} />
              </button>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
