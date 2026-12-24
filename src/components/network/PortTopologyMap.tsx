import { Browsers, HardDrives, Warning } from '@phosphor-icons/react';
import type { PortNode } from '../../types';

export function MetricTile({
  label,
  value,
  unit,
  tone = 'neutral',
  onClick,
}: {
  label: string;
  value: number;
  unit: string;
  tone?: 'neutral' | 'emerald' | 'amber' | 'rose';
  onClick?: () => void;
}) {
  const valueColor =
    tone === 'emerald'
      ? 'text-emerald-600'
      : tone === 'amber'
      ? 'text-amber-600'
      : tone === 'rose'
      ? 'text-rose-600'
      : 'text-[#111318]';

  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      onClick={onClick}
      className={`text-left rounded-xl bg-white border px-4 py-3 transition ${
        onClick
          ? 'border-amber-300 bg-amber-50/35 hover:bg-amber-50/70 cursor-pointer'
          : 'border-[#E4E7EC]'
      }`}
    >
      <div className="flex items-center justify-between text-[11px] text-[#868C98]">
        <span>{label}</span>
        <span className="font-mono text-[10px]">{unit}</span>
      </div>
      <div className={`text-[22px] font-bold font-mono leading-tight mt-1 ${valueColor}`}>
        {value}
      </div>
    </Tag>
  );
}

interface PortTopologyMapProps {
  feNodes: PortNode[];
  beNodes: PortNode[];
  hubNode?: PortNode;
  selectedPort: number | null;
  onSelectPort: (port: number | null) => void;
}

export function PortTopologyMap({
  feNodes,
  beNodes,
  hubNode,
  selectedPort,
  onSelectPort,
}: PortTopologyMapProps) {
  return (
    <div className="bg-white rounded-2xl border border-[#E4E7EC] p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-[15px] font-bold text-[#111318]">端口占用可视化拓扑</h2>
          <p className="text-[12px] text-[#64748B]">
            点击任意端口节点可筛选下方对应项目，快速排查重口与占用情况
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3.5 text-[11.5px] text-[#525866]">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            运行监听中
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-amber-500" />
            多项目冲突
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-rose-500" />
            外部进程占用
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#CBD5E1]" />
            已分配待机
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-2xl border border-[#EAECF0] bg-[#FAFBFD] p-4">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <Browsers size={16} className="text-[#1D4ED8]" weight="duotone" />
              <span className="text-[13px] font-semibold text-[#111318]">前端开发端口池</span>
            </div>
            <span className="text-[11px] font-mono text-[#868C98]">{feNodes.length} 个端口</span>
          </div>
          {feNodes.length === 0 ? (
            <div className="text-[12px] text-[#94A3B8] py-4 text-center">暂无独立前端端口</div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {feNodes.map((node) => (
                <PortNodeCard
                  key={node.port}
                  node={node}
                  selected={selectedPort === node.port}
                  onClick={() => onSelectPort(selectedPort === node.port ? null : node.port)}
                />
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-[#EAECF0] bg-[#FAFBFD] p-4">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <HardDrives size={16} className="text-emerald-700" weight="duotone" />
              <span className="text-[13px] font-semibold text-[#111318]">后端 / 服务端口池</span>
            </div>
            <span className="text-[11px] font-mono text-[#868C98]">{beNodes.length} 个端口</span>
          </div>
          {beNodes.length === 0 ? (
            <div className="text-[12px] text-[#94A3B8] py-4 text-center">暂无后端服务端口</div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {beNodes.map((node) => (
                <PortNodeCard
                  key={node.port}
                  node={node}
                  selected={selectedPort === node.port}
                  onClick={() => onSelectPort(selectedPort === node.port ? null : node.port)}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      {hubNode && (
        <div className="rounded-xl border border-[#E4E7EC] bg-[#F8FAFC] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[12px]">
          <div className="flex items-center gap-2.5">
            <span className="w-2 h-2 rounded-full bg-[#1D4ED8]" />
            <span className="font-mono font-semibold text-[#111318]">:{hubNode.port}</span>
            <span className="text-[#475569]">
              Portdeck 控制台与静态前端内置代理（托管所有静态 HTML 项目{' '}
              <code className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-white border border-[#E4E7EC] text-[#1D4ED8]">
                /preview/:id/*
              </code>
              ）
            </span>
          </div>
          <span className="font-mono text-[11px] text-[#64748B]">
            http://localhost:{hubNode.port}
          </span>
        </div>
      )}
    </div>
  );
}

function PortNodeCard({
  node,
  selected,
  onClick,
}: {
  node: PortNode;
  selected: boolean;
  onClick: () => void;
}) {
  const anyRunning = node.bindings.some((b) => b.managedRunning);
  const statusStyles = node.hasConflict
    ? 'border-amber-400 bg-amber-50/70 shadow-[0_1px_4px_rgba(217,119,6,0.12)]'
    : node.status === 'managed-live' || anyRunning
    ? 'border-emerald-300 bg-emerald-50/40'
    : node.isExternalOccupied
    ? 'border-rose-300 bg-rose-50/40'
    : 'border-[#E4E7EC] bg-white hover:border-[#CBD5E1]';

  return (
    <button
      onClick={onClick}
      className={`text-left rounded-xl border p-3 transition-all cursor-pointer ${statusStyles} ${
        selected ? 'ring-2 ring-[#1D4ED8] border-[#1D4ED8]' : ''
      }`}
    >
      <div className="flex items-center justify-between gap-1.5 mb-1.5">
        <span className="font-mono font-bold text-[15px] text-[#111318]">:{node.port}</span>
        <div className="flex items-center gap-1 shrink-0">
          {node.hasConflict && (
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-amber-200/80 text-amber-950 text-[10px] font-semibold">
              <Warning size={10} weight="fill" />
              冲突 ×{node.bindings.length}
            </span>
          )}
          {anyRunning ? (
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-medium">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              运行中
            </span>
          ) : !node.hasConflict && node.isExternalOccupied ? (
            <span className="px-1.5 py-0.5 rounded-full bg-rose-100 text-rose-700 text-[10px] font-mono">
              外部占用{node.externalPid ? ` PID ${node.externalPid}` : ''}
            </span>
          ) : !node.hasConflict ? (
            <span className="px-1.5 py-0.5 rounded-full bg-[#F1F5F9] text-[#64748B] text-[10px]">
              待机
            </span>
          ) : null}
        </div>
      </div>

      <div className="space-y-0.5">
        {node.bindings.slice(0, 3).map((b) => (
          <div key={b.key} className="flex items-center gap-1.5 text-[11.5px] text-[#475569] min-w-0">
            <span
              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                b.managedRunning ? 'bg-emerald-500' : 'bg-[#CBD5E1]'
              }`}
              title={b.managedRunning ? '运行中' : '待机'}
            />
            <span className="truncate">{b.projectName}</span>
          </div>
        ))}
        {node.bindings.length > 3 && (
          <div className="text-[10.5px] text-[#94A3B8]">等 {node.bindings.length} 个项目...</div>
        )}
      </div>
    </button>
  );
}
