import { useEffect, useRef } from 'react';
import {
  ArrowsClockwise,
  MagnifyingGlass,
  Plus,
  Scan,
  StopCircle,
  X,
} from '@phosphor-icons/react';

interface TopBarProps {
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onSyncDisk: () => void;
  syncingDisk?: boolean;
  onOpenScanner: () => void;
  onOpenAddModal: () => void;
  runningCount: number;
  onStopAll: () => void;
  sortBy: 'updated' | 'name' | 'running';
  onSortChange: (s: 'updated' | 'name' | 'running') => void;
}

export function TopBar({
  searchQuery,
  onSearchChange,
  onSyncDisk,
  syncingDisk = false,
  onOpenScanner,
  onOpenAddModal,
  runningCount,
  onStopAll,
  sortBy,
  onSortChange,
}: TopBarProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  return (
    <header className="h-16 shrink-0 bg-white/90 backdrop-blur-md border-b border-[#E4E7EC] px-6 flex items-center justify-between gap-4 sticky top-0 z-20">
      {/* Search Bar */}
      <div className="relative flex-1 max-w-md">
        <MagnifyingGlass
          size={16}
          className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#868C98] pointer-events-none"
        />
        <input
          ref={inputRef}
          type="text"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="搜索项目名、目录、技术栈或端口号..."
          className="w-full h-10 pl-10 pr-16 rounded-xl bg-[#F4F5F7] border border-transparent focus:border-[#1D4ED8] focus:bg-white focus:outline-none text-[13.5px] text-[#111318] placeholder:text-[#868C98] transition-all"
        />
        {searchQuery ? (
          <button
            onClick={() => onSearchChange('')}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-[#868C98] hover:text-[#111318] cursor-pointer"
          >
            <X size={14} weight="bold" />
          </button>
        ) : (
          <kbd className="absolute right-3 top-1/2 -translate-y-1/2 hidden sm:inline-flex items-center px-1.5 py-0.5 rounded-md bg-white border border-[#E4E7EC] text-[10.5px] font-mono text-[#868C98]">
            Ctrl K
          </kbd>
        )}
      </div>

      {/* Right Action Group */}
      <div className="flex items-center gap-2.5 shrink-0">
        {/* Sort Switcher */}
        <div className="hidden lg:flex items-center bg-[#F4F5F7] p-1 rounded-xl border border-[#EAECF0]">
          {[
            { id: 'updated', label: '最近更新' },
            { id: 'running', label: '运行优先' },
            { id: 'name', label: '名称' },
          ].map((opt) => (
            <button
              key={opt.id}
              onClick={() => onSortChange(opt.id as 'updated' | 'name' | 'running')}
              className={`px-2.5 py-1 rounded-lg text-[12px] font-medium transition-all cursor-pointer whitespace-nowrap ${
                sortBy === opt.id
                  ? 'bg-white text-[#111318] shadow-xs'
                  : 'text-[#6B7280] hover:text-[#111318]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {runningCount > 0 && (
          <button
            onClick={onStopAll}
            className="h-9 px-3 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-[12.5px] font-medium inline-flex items-center gap-1.5 transition-all active:scale-[0.98] cursor-pointer whitespace-nowrap"
          >
            <StopCircle size={15} weight="fill" />
            全部停止 ({runningCount})
          </button>
        )}

        <button
          onClick={onSyncDisk}
          disabled={syncingDisk}
          title="同步磁盘目录变化（自动清理已删除/已清空项目，刷新已合并项目的配置与运行状态）"
          className="h-9 px-3 rounded-xl bg-white hover:bg-[#F9FAFB] border border-[#D8DCE3] text-[#111318] text-[12.5px] font-medium inline-flex items-center gap-1.5 transition-all active:scale-[0.98] disabled:opacity-60 cursor-pointer whitespace-nowrap"
        >
          <ArrowsClockwise size={15} className={syncingDisk ? 'animate-spin' : ''} />
          同步状态
        </button>

        <button
          onClick={onOpenScanner}
          className="h-9 px-3.5 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[13px] font-medium inline-flex items-center gap-1.5 shadow-xs transition-all active:scale-[0.98] cursor-pointer whitespace-nowrap"
        >
          <Scan size={16} weight="bold" />
          扫描目录
        </button>

        <button
          onClick={onOpenAddModal}
          className="h-9 px-3.5 rounded-xl bg-white hover:bg-[#F9FAFB] border border-[#D8DCE3] text-[#111318] text-[13px] font-medium inline-flex items-center gap-1.5 transition-all active:scale-[0.98] cursor-pointer whitespace-nowrap"
        >
          <Plus size={15} weight="bold" />
          添加项目
        </button>
      </div>
    </header>
  );
}
