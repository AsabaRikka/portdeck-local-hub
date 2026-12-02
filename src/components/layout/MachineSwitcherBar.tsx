import {
  ArrowsClockwise,
  Desktop,
  HardDrives,
  MagnifyingGlass,
  Plus,
  WifiHigh,
} from '@phosphor-icons/react';
import type { LocalHostMeta, RemoteNode } from '../../types';

interface MachineSwitcherBarProps {
  localHost: LocalHostMeta | null;
  localProjectCount: number;
  localRunningCount: number;
  remoteNodes: RemoteNode[];
  selectedMachineId: 'local' | string;
  inspectingNodeId: string | null;
  onSelectMachine: (id: 'local' | string) => void;
  onInspectNode: (node: RemoteNode) => void;
  onInspectAll: () => void;
  onOpenAddNode: () => void;
}

export function MachineSwitcherBar({
  localHost,
  localProjectCount,
  localRunningCount,
  remoteNodes,
  selectedMachineId,
  inspectingNodeId,
  onSelectMachine,
  onInspectNode,
  onInspectAll,
  onOpenAddNode,
}: MachineSwitcherBarProps) {
  const isLocalSelected = selectedMachineId === 'local';

  return (
    <section className="shrink-0 bg-white border-b border-[#E4E7EC] px-6 py-3 bg-arch-grid">
      <div className="max-w-[1440px] mx-auto flex flex-col gap-2.5">
        {/* Section Header Row */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#EFF4FF] text-[#1D4ED8] text-[11px] font-semibold shrink-0 whitespace-nowrap">
              <WifiHigh size={12} weight="bold" />
              多机组网控制台
            </span>
            <span className="text-[12px] text-[#64748B] truncate">
              {remoteNodes.length > 0
                ? `已接入 1 台本机 + ${remoteNodes.length} 台组网电脑（兼容 DeskCraft Remote Agent）`
                : '支持通过 DeskCraft Remote Agent 一键接入 Tailscale / 局域网电脑，统一检索项目、运行服务与 AI 会话'}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {remoteNodes.length > 0 && (
              <button
                onClick={onInspectAll}
                disabled={inspectingNodeId !== null}
                className="h-7.5 px-2.5 rounded-lg bg-white hover:bg-[#EFF4FF] border border-[#D8DCE3] hover:border-[#1D4ED8]/40 text-[#334155] hover:text-[#1D4ED8] text-[12px] font-medium inline-flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                <ArrowsClockwise
                  size={13}
                  className={inspectingNodeId === 'all' ? 'animate-spin' : ''}
                />
                一键检索全部远程电脑
              </button>
            )}
            <button
              onClick={onOpenAddNode}
              className="h-7.5 px-3 rounded-lg bg-[#111318] hover:bg-[#1F2430] text-white text-[12px] font-medium inline-flex items-center gap-1.5 shadow-2xs transition-all active:scale-[0.98] cursor-pointer whitespace-nowrap"
            >
              <Plus size={13} weight="bold" />
              添加组网电脑
            </button>
          </div>
        </div>

        {/* Machine Cards Horizontal Rail */}
        <div className="flex items-stretch gap-2.5 overflow-x-auto pb-0.5">
          {/* Local Host Card */}
          <button
            onClick={() => onSelectMachine('local')}
            className={`group text-left min-w-[240px] max-w-[300px] shrink-0 px-3.5 py-2.5 rounded-xl border transition-all cursor-pointer ${
              isLocalSelected
                ? 'bg-[#EFF4FF]/70 border-[#1D4ED8] ring-2 ring-[#1D4ED8]/15 shadow-xs'
                : 'bg-[#FAFBFD] hover:bg-white border-[#E4E7EC] hover:border-[#CBD5E1]'
            }`}
          >
            <div className="flex items-center justify-between gap-2 mb-1">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${
                    isLocalSelected
                      ? 'bg-[#1D4ED8] text-white'
                      : 'bg-[#111318] text-white'
                  }`}
                >
                  <Desktop size={14} weight="bold" />
                </span>
                <span className="font-semibold text-[13px] text-[#111318] truncate">
                  本机 · {localHost?.hostname || 'Localhost'}
                </span>
              </div>
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-medium shrink-0">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                当前本机
              </span>
            </div>
            <div
              className="flex items-center justify-between gap-2 text-[11px] font-mono text-[#64748B]"
              title={[
                localHost?.lanIp ? `局域网: ${localHost.lanIp}` : '',
                localHost?.tailscaleIp ? `Tailscale: ${localHost.tailscaleIp}` : '',
              ]
                .filter(Boolean)
                .join(' · ')}
            >
              <span className="truncate">
                {[localHost?.lanIp, localHost?.tailscaleIp].filter(Boolean).join(' · ') || 'localhost'}
              </span>
              <span className="shrink-0 font-sans text-[#475569]">
                {localProjectCount} 项目 · <strong className="text-emerald-600">{localRunningCount}</strong> 运行
              </span>
            </div>
          </button>

          {/* Remote Networked Computer Cards */}
          {remoteNodes.map((node) => {
            const active = selectedMachineId === node.id;
            const busy = inspectingNodeId === node.id || inspectingNodeId === 'all';
            const snap = node.lastSnapshot;
            const projCnt = snap?.projects?.length || 0;
            const liveCnt = snap?.liveServices?.length || 0;
            const sessCnt = snap?.sessions?.length || 0;

            return (
              <div
                key={node.id}
                onClick={() => onSelectMachine(node.id)}
                className={`group min-w-[260px] max-w-[330px] shrink-0 px-3.5 py-2.5 rounded-xl border transition-all cursor-pointer flex flex-col justify-between ${
                  active
                    ? 'bg-[#EFF4FF]/70 border-[#1D4ED8] ring-2 ring-[#1D4ED8]/15 shadow-xs'
                    : 'bg-[#FAFBFD] hover:bg-white border-[#E4E7EC] hover:border-[#CBD5E1]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${
                        node.online
                          ? 'bg-emerald-600 text-white'
                          : 'bg-[#64748B] text-white'
                      }`}
                    >
                      <HardDrives size={14} weight="bold" />
                    </span>
                    <span className="font-semibold text-[13px] text-[#111318] truncate">
                      {node.name}
                    </span>
                    <span
                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                        node.online ? 'bg-emerald-500 animate-pulse' : 'bg-[#CBD5E1]'
                      }`}
                      title={node.online ? '在线' : node.lastError || '待检索 / 离线'}
                    />
                  </div>

                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectMachine(node.id);
                      onInspectNode(node);
                    }}
                    disabled={busy}
                    title="一键检索该电脑的项目、运行服务与 AI 会话"
                    className="h-6 px-2 rounded-md bg-white hover:bg-[#1D4ED8] border border-[#D8DCE3] hover:border-[#1D4ED8] text-[#334155] hover:text-white text-[11px] font-medium inline-flex items-center gap-1 transition-colors disabled:opacity-50 cursor-pointer shrink-0"
                  >
                    {busy ? (
                      <ArrowsClockwise size={11} className="animate-spin" />
                    ) : (
                      <MagnifyingGlass size={11} weight="bold" />
                    )}
                    {busy ? '检索中' : '一键检索'}
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-[#64748B]">
                  <span className="truncate">
                    {node.host}:{node.port}
                  </span>
                  <span className="shrink-0 font-sans text-[#475569]">
                    {snap ? (
                      <>
                        {projCnt} 项目 · <strong className="text-emerald-600">{liveCnt}</strong> 运行 · {sessCnt} 会话
                      </>
                    ) : (
                      <span className="text-[#94A3B8]">点击一键检索</span>
                    )}
                  </span>
                </div>
              </div>
            );
          })}

          {/* Quick Add Empty Slot */}
          {remoteNodes.length === 0 && (
            <button
              onClick={onOpenAddNode}
              className="min-w-[230px] shrink-0 px-4 py-2.5 rounded-xl border border-dashed border-[#CBD5E1] hover:border-[#1D4ED8] bg-[#FAFBFD]/60 hover:bg-[#EFF4FF]/40 text-[#525866] hover:text-[#1D4ED8] flex items-center justify-center gap-2 text-[12.5px] font-medium transition-all cursor-pointer"
            >
              <Plus size={15} weight="bold" />
              导入 DeskCraft 已配对电脑
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
