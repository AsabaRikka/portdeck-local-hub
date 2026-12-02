import { useEffect, useRef, useState } from 'react';
import { Terminal } from '@phosphor-icons/react';
import type { ProjectLogs } from '../../types';

interface ProjectLogsTabProps {
  projectId: string;
  logs: ProjectLogs;
  onClearLogs: (projectId: string) => void;
}

export function ProjectLogsTab({ projectId, logs, onClearLogs }: ProjectLogsTabProps) {
  const [logFilter, setLogFilter] = useState<'all' | 'frontend' | 'backend' | 'combined'>('all');
  const logEndRef = useRef<HTMLDivElement>(null);

  const mergedLogs = [
    ...(logFilter === 'all' || logFilter === 'combined'
      ? logs.combined.map((l) => ({ ...l, source: 'ALL' }))
      : []),
    ...(logFilter === 'all' || logFilter === 'backend'
      ? logs.backend.map((l) => ({ ...l, source: 'API' }))
      : []),
    ...(logFilter === 'all' || logFilter === 'frontend'
      ? logs.frontend.map((l) => ({ ...l, source: 'WEB' }))
      : []),
  ];

  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [mergedLogs.length]);

  return (
    <div className="flex flex-col h-full min-h-[460px]">
      <div className="flex items-center justify-between gap-2 mb-3">
        <div className="flex items-center bg-[#F4F5F7] p-0.5 rounded-lg">
          {[
            { id: 'all', label: '全部' },
            { id: 'backend', label: '后端' },
            { id: 'frontend', label: '前端' },
            { id: 'combined', label: '全栈' },
          ].map((f) => (
            <button
              key={f.id}
              onClick={() => setLogFilter(f.id as typeof logFilter)}
              className={`px-2.5 py-1 rounded-md text-[12px] font-medium cursor-pointer ${
                logFilter === f.id
                  ? 'bg-white text-[#111318] shadow-xs'
                  : 'text-[#64748B] hover:text-[#111318]'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
        <button
          onClick={() => onClearLogs(projectId)}
          className="px-2.5 py-1.5 rounded-lg text-[12px] text-[#64748B] hover:text-[#111318] hover:bg-[#F4F5F7] cursor-pointer"
        >
          清空日志
        </button>
      </div>

      <div className="flex-1 bg-[#0F1117] text-[#E2E8F0] rounded-2xl p-4 font-mono text-[12px] leading-relaxed overflow-y-auto terminal-scroll border border-[#1E2430]">
        {mergedLogs.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-[#64748B] py-20 text-center">
            <Terminal size={28} className="mb-2 opacity-60" />
            <div>暂无运行日志</div>
            <div className="text-[11px] mt-1">启动前端或后端服务后，实时输出会显示在这里</div>
          </div>
        ) : (
          <div className="space-y-1">
            {mergedLogs.map((line, i) => (
              <div key={i} className="flex gap-2 break-all">
                <span className="text-[#475569] shrink-0 select-none">{line.ts}</span>
                <span
                  className={`shrink-0 px-1 rounded text-[10px] h-fit mt-0.5 ${
                    line.source === 'API'
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : line.source === 'WEB'
                      ? 'bg-blue-500/20 text-blue-300'
                      : 'bg-slate-600/30 text-slate-300'
                  }`}
                >
                  {line.source}
                </span>
                <span
                  className={
                    line.stream === 'stderr'
                      ? 'text-amber-300'
                      : line.stream === 'system'
                      ? 'text-sky-300 font-medium'
                      : 'text-[#E2E8F0]'
                  }
                >
                  {line.text}
                </span>
              </div>
            ))}
            <div ref={logEndRef} />
          </div>
        )}
      </div>
    </div>
  );
}
