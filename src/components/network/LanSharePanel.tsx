import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  ArrowClockwise,
  ArrowSquareOut,
  Broadcast,
  Check,
  Copy,
  DeviceMobile,
  Globe,
  PencilSimple,
  Play,
  QrCode,
  ShieldCheck,
  StopCircle,
  WifiHigh,
  X,
} from '@phosphor-icons/react';
import { api } from '../../api';
import type { LanShareStatus, Project } from '../../types';

interface LanSharePanelProps {
  status: LanShareStatus | null;
  loading: boolean;
  projects: Project[];
  onRefresh: () => Promise<void>;
  onStatusChanged: (next: LanShareStatus) => void;
  onStartProject: (project: Project) => void;
  onCopyText: (text: string, label: string) => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

const CAT_LABEL: Record<string, string> = {
  fullstack: '全栈应用',
  integrated: '前后端一体化',
  frontend: '前端工程',
  'python-web': 'Python 服务',
  tool: '本地工具',
  static: '静态页面',
};

export function LanSharePanel({
  status,
  loading,
  projects,
  onRefresh,
  onStatusChanged,
  onStartProject,
  onCopyText,
  onNotify,
}: LanSharePanelProps) {
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [filterMode, setFilterMode] = useState<'all' | 'shared' | 'running'>('all');
  const [editingPortId, setEditingPortId] = useState<string | null>(null);
  const [editingPortVal, setEditingPortVal] = useState('');
  const [qrModal, setQrModal] = useState<{ title: string; url: string; dataUrl: string } | null>(null);
  const [showFirewallGuide, setShowFirewallGuide] = useState(false);

  const projectMap = new Map(projects.map((p) => [p.id, p]));

  async function openQrModal(title: string, url: string) {
    try {
      const dataUrl = await QRCode.toDataURL(url, {
        width: 240,
        margin: 2,
        color: { dark: '#111318', light: '#FFFFFF' },
      });
      setQrModal({ title, url, dataUrl });
    } catch {
      onNotify('生成二维码失败', 'error');
    }
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setQrModal(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  async function handleSelectIp(ip: string) {
    setBusyKey('ip');
    try {
      const next = await api.updateLanConfig({ preferredIp: ip });
      onStatusChanged(next);
      onNotify(`已切换局域网广播地址为 ${ip}`, 'success');
    } catch (err: any) {
      onNotify(err.message || '切换网卡地址失败', 'error');
    } finally {
      setBusyKey(null);
    }
  }

  async function handleToggleHub(enable: boolean, customPort?: number) {
    setBusyKey('hub');
    try {
      const next = await api.updateLanConfig({
        shareHub: enable,
        ...(customPort ? { hubLanPort: customPort } : {}),
      });
      onStatusChanged(next);
      onNotify(
        enable
          ? `已开启 Portdeck 控制台局域网共享 (${next.hubUrl})`
          : '已关闭 Portdeck 控制台局域网共享',
        enable ? 'success' : 'info'
      );
    } catch (err: any) {
      onNotify(err.message || '操作失败', 'error');
    } finally {
      setBusyKey(null);
    }
  }

  async function handleToggleProject(projectId: string, enable: boolean, lanPort?: number) {
    setBusyKey(projectId);
    try {
      const next = await api.toggleProjectLanShare(projectId, { enabled: enable, lanPort });
      onStatusChanged(next);
      const item = next.items.find((i) => i.projectId === projectId);
      if (enable && item?.lanUrl) {
        onNotify(`已共享「${item.name}」至局域网：${item.lanUrl}`, 'success');
      } else if (item) {
        onNotify(`已关闭「${item.name}」的局域网共享`, 'info');
      }
    } catch (err: any) {
      onNotify(err.message || '切换局域网共享失败', 'error');
    } finally {
      setBusyKey(null);
    }
  }

  async function handleSaveCustomPort(key: 'hub' | string) {
    const num = Number(editingPortVal.trim());
    if (!num || Number.isNaN(num) || num < 1025 || num > 65000) {
      onNotify('请输入 1025 - 65000 之间的端口号', 'error');
      return;
    }
    setEditingPortId(null);
    if (key === 'hub') {
      await handleToggleHub(true, num);
    } else {
      await handleToggleProject(key, true, num);
    }
  }

  async function handleShareAllRunning() {
    setBusyKey('all-start');
    try {
      const res = await api.shareAllRunningLan();
      onStatusChanged(res);
      if (res.startedCount > 0) {
        onNotify(`已为 ${res.startedCount} 个运行中项目开启局域网共享`, 'success');
      } else {
        onNotify('所有运行中的项目均已处于共享状态', 'info');
      }
    } catch (err: any) {
      onNotify(err.message || '批量开启共享失败', 'error');
    } finally {
      setBusyKey(null);
    }
  }

  async function handleStopAll() {
    setBusyKey('all-stop');
    try {
      const res = await api.stopAllLanShares();
      onStatusChanged(res);
      onNotify('已关闭全部局域网共享代理', 'info');
    } catch (err: any) {
      onNotify(err.message || '批量关闭失败', 'error');
    } finally {
      setBusyKey(null);
    }
  }

  if (!status) {
    return (
      <div className="bg-white rounded-2xl border border-[#E4E7EC] p-12 text-center text-[#64748B]">
        正在探测本机局域网网卡与共享代理状态...
      </div>
    );
  }

  const runningItems = status.items.filter((i) => i.running);
  const sharedItems = status.items.filter((i) => i.active);
  const filteredItems = status.items.filter((i) => {
    if (filterMode === 'shared') return i.active;
    if (filterMode === 'running') return i.running;
    return true;
  });

  const firewallPorts = status.activePorts.length > 0 ? status.activePorts.join(',') : '4161,19001-19020';
  const firewallCmd = `New-NetFirewallRule -DisplayName "Portdeck LAN Share" -Direction Inbound -Protocol TCP -LocalPort ${firewallPorts} -Action Allow -Profile Private,Domain`;

  return (
    <div className="space-y-6">
      {/* Top Hero Banner */}
      <div className="bg-white rounded-2xl border border-[#E4E7EC] p-6 bg-arch-grid shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#EFF4FF] text-[#1D4ED8] text-[11.5px] font-medium mb-2">
              <Broadcast size={13} weight="fill" />
              局域网反向代理网关 · 零改代码直连
            </div>
            <h1 className="text-[22px] font-bold tracking-tight text-[#111318]">
              局域网共享与手机扫码访问
            </h1>
            <p className="text-[13.5px] text-[#525866] mt-1 max-w-2xl">
              无需修改各项目的 Vite / Python 启动参数，也无需重启已有服务。开启共享后，Portdeck 会自动起一条 0.0.0.0 反向代理并重写 Host 头（同时兼容 IPv4/IPv6 与 WebSocket），同一 Wi-Fi / 局域网下的手机、平板和同事电脑均可直接访问。
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              disabled={busyKey !== null || runningItems.length === 0}
              onClick={handleShareAllRunning}
              className="h-9 px-3.5 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[12.5px] font-medium inline-flex items-center gap-1.5 shadow-xs disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              <WifiHigh size={15} weight="bold" />
              一键共享运行中 ({runningItems.length})
            </button>
            {status.activeCount > 0 && (
              <button
                disabled={busyKey !== null}
                onClick={handleStopAll}
                className="h-9 px-3.5 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-[12.5px] font-medium inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                <StopCircle size={15} weight="fill" />
                全部关闭 ({status.activeCount})
              </button>
            )}
            <button
              onClick={() => onRefresh()}
              disabled={loading}
              className="h-9 px-3 rounded-xl bg-white hover:bg-[#F4F5F7] border border-[#D8DCE3] text-[#111318] text-[12.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <ArrowClockwise size={14} className={loading ? 'animate-spin' : ''} />
              刷新
            </button>
          </div>
        </div>

        {/* Network Interface Selector & KPI Strip */}
        <div className="mt-5 pt-5 border-t border-[#EEF0F4] grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
          <div className="lg:col-span-6 flex flex-wrap items-center gap-2.5">
            <span className="text-[12px] font-medium text-[#525866] inline-flex items-center gap-1.5">
              <Globe size={15} className="text-[#1D4ED8]" />
              当前局域网出口 IP：
            </span>
            <select
              value={status.activeIp}
              disabled={busyKey === 'ip'}
              onChange={(e) => handleSelectIp(e.target.value)}
              className="h-9 px-3 rounded-xl bg-[#F8FAFC] border border-[#D8DCE3] focus:border-[#1D4ED8] focus:outline-none text-[13px] font-mono text-[#111318]"
            >
              {status.interfaces.map((iface) => (
                <option key={`${iface.name}:${iface.address}`} value={iface.address}>
                  {iface.address} — {iface.name} ({iface.label}
                  {iface.recommended ? ' · 推荐' : ''})
                </option>
              ))}
            </select>
            <button
              onClick={() => onCopyText(status.activeIp, '本机局域网 IP')}
              className="h-9 px-2.5 rounded-xl bg-white hover:bg-[#F4F5F7] border border-[#E4E7EC] text-[#525866] hover:text-[#111318] text-[12px] inline-flex items-center gap-1 cursor-pointer"
              title="复制当前局域网 IP"
            >
              <Copy size={13} />
              复制 IP
            </button>
          </div>

          <div className="lg:col-span-6 flex flex-wrap items-center lg:justify-end gap-3">
            <div className="px-3.5 py-2 rounded-xl bg-[#FAFBFD] border border-[#EAECF0] flex items-center gap-3">
              <div>
                <div className="text-[11px] text-[#868C98]">已开启局域网共享</div>
                <div className="text-[17px] font-bold font-mono text-emerald-600 leading-tight">
                  {status.activeCount}
                </div>
              </div>
              <div className="h-6 w-px bg-[#E4E7EC]" />
              <div>
                <div className="text-[11px] text-[#868C98]">可共享活跃项目</div>
                <div className="text-[17px] font-bold font-mono text-[#111318] leading-tight">
                  {status.items.length}
                </div>
              </div>
            </div>

            <button
              onClick={() => setShowFirewallGuide((v) => !v)}
              className="h-9 px-3 rounded-xl bg-white hover:bg-[#FAFBFD] border border-[#E4E7EC] text-[#475569] text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ShieldCheck size={15} className="text-[#1D4ED8]" />
              {showFirewallGuide ? '收起防火墙提示' : '无法访问？防火墙放行'}
            </button>
          </div>
        </div>

        {/* Collapsible Windows Firewall Helper */}
        {showFirewallGuide && (
          <div className="mt-4 p-4 rounded-xl bg-[#F8FAFC] border border-[#E4E7EC] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="text-[12.5px] font-semibold text-[#111318]">
                如果同一局域网下的手机或同事电脑打不开链接，通常是 Windows 防火墙拦截了入站端口
              </div>
              <button
                onClick={() => onCopyText(firewallCmd, '防火墙放行命令')}
                className="h-7 px-2.5 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[11.5px] font-medium inline-flex items-center gap-1 cursor-pointer shrink-0"
              >
                <Copy size={12} />
                复制放行命令
              </button>
            </div>
            <p className="text-[12px] text-[#525866]">
              以管理员身份打开 PowerShell 运行下面命令，仅在「专用网络 / 域网络」放行当前共享端口：
            </p>
            <pre className="p-2.5 rounded-lg bg-[#111318] text-slate-100 text-[11.5px] font-mono overflow-x-auto select-all">
              {firewallCmd}
            </pre>
          </div>
        )}
      </div>

      {/* Portdeck Hub Self Share Card */}
      <div className="bg-white rounded-2xl border border-[#E4E7EC] p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5 min-w-0">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
              status.shareHub ? 'bg-emerald-600 text-white' : 'bg-[#111318] text-white'
            }`}
          >
            <DeviceMobile size={20} weight="fill" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-[15px] text-[#111318]">
                共享 Portdeck 控制台本身到局域网
              </span>
              {status.shareHub ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-medium">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  局域网在线
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded-full bg-[#F4F5F7] text-[#64748B] text-[11px]">
                  仅本机访问
                </span>
              )}
              {status.shareHub && status.hubRequestCount > 0 && (
                <span className="text-[11px] font-mono text-[#64748B]">
                  {status.hubRequestCount} 次请求
                </span>
              )}
            </div>
            <p className="text-[12.5px] text-[#525866] mt-0.5">
              开启后，局域网设备也可以直接打开 Portdeck 面板浏览和启停项目（主控制台 localhost:4160 不受影响）。
            </p>
            {status.shareHub && (status.hubUrl || status.hubTailscaleUrl) && (
              <div className="mt-2 flex flex-wrap items-center gap-2">
                {status.hubUrl && (
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-[12px] font-mono text-emerald-800">
                    <span className="font-sans text-[10.5px] font-semibold text-emerald-700">局域网</span>
                    <a
                      href={status.hubUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="hover:underline"
                    >
                      {status.hubUrl}
                    </a>
                    <button
                      onClick={() => onCopyText(status.hubUrl!, '控制台局域网地址')}
                      className="p-0.5 rounded hover:bg-white/70 cursor-pointer"
                      title="复制局域网地址"
                    >
                      <Copy size={12} />
                    </button>
                    <button
                      onClick={() => openQrModal('Portdeck 控制台 (局域网)', status.hubUrl!)}
                      className="p-0.5 rounded hover:bg-white/70 cursor-pointer"
                      title="局域网扫码"
                    >
                      <QrCode size={13} />
                    </button>
                  </div>
                )}
                {status.hubTailscaleUrl && status.hubTailscaleUrl !== status.hubUrl && (
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#EFF4FF] border border-[#1D4ED8]/25 text-[12px] font-mono text-[#1D4ED8]">
                    <span className="font-sans text-[10.5px] font-semibold">Tailscale</span>
                    <a
                      href={status.hubTailscaleUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="hover:underline"
                    >
                      {status.hubTailscaleUrl}
                    </a>
                    <button
                      onClick={() => onCopyText(status.hubTailscaleUrl!, '控制台 Tailscale 地址')}
                      className="p-0.5 rounded hover:bg-white/70 cursor-pointer"
                      title="复制 Tailscale 地址"
                    >
                      <Copy size={12} />
                    </button>
                    <button
                      onClick={() => openQrModal('Portdeck 控制台 (Tailscale)', status.hubTailscaleUrl!)}
                      className="p-0.5 rounded hover:bg-white/70 cursor-pointer"
                      title="Tailscale 扫码"
                    >
                      <QrCode size={13} />
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {editingPortId === 'hub' ? (
            <div className="flex items-center gap-1">
              <input
                type="number"
                value={editingPortVal}
                onChange={(e) => setEditingPortVal(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSaveCustomPort('hub')}
                className="w-20 h-8 px-2 rounded-lg border border-[#1D4ED8] text-[12.5px] font-mono focus:outline-none"
                autoFocus
              />
              <button
                onClick={() => handleSaveCustomPort('hub')}
                className="w-8 h-8 rounded-lg bg-[#1D4ED8] text-white flex items-center justify-center cursor-pointer"
              >
                <Check size={14} weight="bold" />
              </button>
              <button
                onClick={() => setEditingPortId(null)}
                className="w-8 h-8 rounded-lg border border-[#E4E7EC] text-[#64748B] flex items-center justify-center cursor-pointer"
              >
                <X size={13} />
              </button>
            </div>
          ) : (
            <button
              onClick={() => {
                setEditingPortId('hub');
                setEditingPortVal(String(status.hubLanPort || 4161));
              }}
              className="h-8 px-2.5 rounded-lg bg-[#F8FAFC] hover:bg-[#F1F5F9] border border-[#E4E7EC] text-[12px] font-mono text-[#475569] inline-flex items-center gap-1 cursor-pointer"
              title="自定义共享端口"
            >
              :{status.hubLanPort}
              <PencilSimple size={12} />
            </button>
          )}

          <button
            disabled={busyKey === 'hub'}
            onClick={() => handleToggleHub(!status.shareHub)}
            className={`h-9 px-4 rounded-xl text-[13px] font-medium transition-all cursor-pointer whitespace-nowrap ${
              status.shareHub
                ? 'bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700'
                : 'bg-[#111318] hover:bg-[#1F2430] text-white'
            }`}
          >
            {status.shareHub ? '关闭共享' : '开启共享'}
          </button>
        </div>
      </div>

      {/* Project LAN Share Table */}
      <div className="bg-white rounded-2xl border border-[#E4E7EC] overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <div className="px-5 py-3.5 bg-[#FAFBFD] border-b border-[#EEF0F4] flex flex-wrap items-center justify-between gap-3">
          <div className="text-[13.5px] font-semibold text-[#111318]">
            项目前端局域网共享列表 ({filteredItems.length})
          </div>
          <div className="flex items-center gap-1 bg-[#F1F3F7] p-1 rounded-xl">
            {[
              { id: 'all', label: `全部 (${status.items.length})` },
              { id: 'shared', label: `已共享 (${sharedItems.length})` },
              { id: 'running', label: `运行中 (${runningItems.length})` },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setFilterMode(tab.id as 'all' | 'shared' | 'running')}
                className={`px-2.5 py-1 rounded-lg text-[12px] font-medium transition-all cursor-pointer ${
                  filterMode === tab.id
                    ? 'bg-white text-[#111318] shadow-2xs'
                    : 'text-[#64748B] hover:text-[#111318]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {filteredItems.length === 0 ? (
          <div className="py-12 px-6 text-center text-[13px] text-[#64748B]">
            当前筛选条件下暂无项目
          </div>
        ) : (
          <div className="divide-y divide-[#EEF0F4]">
            {filteredItems.map((item) => {
              const rowBusy = busyKey === item.projectId;
              const fullProject = projectMap.get(item.projectId);
              return (
                <div
                  key={item.projectId}
                  className="px-5 py-4 hover:bg-[#FAFBFD] transition-colors flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          item.running ? 'bg-emerald-500' : 'bg-[#CBD5E1]'
                        }`}
                      />
                      <span className="font-semibold text-[14.5px] text-[#111318] truncate">
                        {item.name}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-[#F4F5F7] text-[#525866] text-[11px]">
                        {CAT_LABEL[item.category] || item.category}
                      </span>
                      <span className="text-[11.5px] font-mono text-[#868C98]">
                        {item.localPort ? `本地 :${item.localPort}` : '动态端口'}
                      </span>
                      {!item.running && (
                        <span className="text-[11px] px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200/70">
                          服务未启动
                        </span>
                      )}
                    </div>

                    {item.active && (item.lanUrl || item.tailscaleUrl) ? (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {item.lanUrl && (
                          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-[12px] font-mono font-medium">
                            <span className="font-sans text-[10.5px] font-semibold text-emerald-700">局域网</span>
                            <a
                              href={item.lanUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="hover:text-emerald-950 hover:underline inline-flex items-center gap-1"
                            >
                              {item.lanUrl}
                              <ArrowSquareOut size={11} />
                            </a>
                            <button
                              onClick={() => onCopyText(item.lanUrl!, `${item.name} 局域网地址`)}
                              className="p-0.5 rounded hover:bg-white/70 cursor-pointer"
                              title="复制局域网地址"
                            >
                              <Copy size={12} />
                            </button>
                            <button
                              onClick={() => openQrModal(`${item.name} (局域网)`, item.lanUrl!)}
                              className="p-0.5 rounded hover:bg-white/70 cursor-pointer"
                              title="局域网扫码"
                            >
                              <QrCode size={13} />
                            </button>
                          </div>
                        )}
                        {item.tailscaleUrl && item.tailscaleUrl !== item.lanUrl && (
                          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#EFF4FF] border border-[#1D4ED8]/25 text-[#1D4ED8] text-[12px] font-mono font-medium">
                            <span className="font-sans text-[10.5px] font-semibold">Tailscale</span>
                            <a
                              href={item.tailscaleUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="hover:text-[#1E40AF] hover:underline inline-flex items-center gap-1"
                            >
                              {item.tailscaleUrl}
                              <ArrowSquareOut size={11} />
                            </a>
                            <button
                              onClick={() => onCopyText(item.tailscaleUrl!, `${item.name} Tailscale 地址`)}
                              className="p-0.5 rounded hover:bg-white/70 cursor-pointer"
                              title="复制 Tailscale 地址"
                            >
                              <Copy size={12} />
                            </button>
                            <button
                              onClick={() => openQrModal(`${item.name} (Tailscale)`, item.tailscaleUrl!)}
                              className="p-0.5 rounded hover:bg-white/70 cursor-pointer"
                              title="Tailscale 扫码"
                            >
                              <QrCode size={13} />
                            </button>
                          </div>
                        )}
                        {item.requestCount > 0 && (
                          <span className="text-[11px] font-mono text-[#868C98]">
                            已转发 {item.requestCount} 次请求
                          </span>
                        )}
                      </div>
                    ) : (
                      <div className="text-[12px] text-[#868C98]">
                        未开启局域网共享 · 开启后将自动分配独立局域网端口并转发到本机前端
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {!item.running && fullProject && (
                      <button
                        onClick={() => onStartProject(fullProject)}
                        className="h-8 px-3 rounded-xl bg-white hover:bg-[#EFF4FF] border border-[#D8DCE3] text-[#111318] hover:text-[#1D4ED8] text-[12px] font-medium inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                      >
                        <Play size={12} weight="fill" />
                        先启动服务
                      </button>
                    )}

                    {editingPortId === item.projectId ? (
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          value={editingPortVal}
                          onChange={(e) => setEditingPortVal(e.target.value)}
                          onKeyDown={(e) => e.key === 'Enter' && handleSaveCustomPort(item.projectId)}
                          placeholder="19001"
                          className="w-20 h-8 px-2 rounded-lg border border-[#1D4ED8] text-[12px] font-mono focus:outline-none"
                          autoFocus
                        />
                        <button
                          onClick={() => handleSaveCustomPort(item.projectId)}
                          className="w-8 h-8 rounded-lg bg-[#1D4ED8] text-white flex items-center justify-center cursor-pointer"
                        >
                          <Check size={13} weight="bold" />
                        </button>
                        <button
                          onClick={() => setEditingPortId(null)}
                          className="w-8 h-8 rounded-lg border border-[#E4E7EC] text-[#64748B] flex items-center justify-center cursor-pointer"
                        >
                          <X size={13} />
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={() => {
                          setEditingPortId(item.projectId);
                          setEditingPortVal(String(item.lanPort || ''));
                        }}
                        className="h-8 px-2.5 rounded-lg bg-[#F8FAFC] hover:bg-[#F1F5F9] border border-[#E4E7EC] text-[12px] font-mono text-[#475569] inline-flex items-center gap-1 cursor-pointer"
                        title="自定义该项目的局域网共享端口"
                      >
                        {item.lanPort ? `:${item.lanPort}` : '自动端口'}
                        <PencilSimple size={11} />
                      </button>
                    )}

                    <button
                      disabled={rowBusy}
                      onClick={() => handleToggleProject(item.projectId, !item.active)}
                      className={`h-8 px-3.5 rounded-xl text-[12.5px] font-medium inline-flex items-center gap-1.5 transition-all disabled:opacity-50 cursor-pointer whitespace-nowrap ${
                        item.active
                          ? 'bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700'
                          : 'bg-[#1D4ED8] hover:bg-[#1E40AF] text-white shadow-2xs'
                      }`}
                    >
                      <Broadcast size={14} weight={item.active ? 'fill' : 'bold'} />
                      {item.active ? '停止共享' : '共享到局域网'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Offline QR Code Modal */}
      {qrModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            onClick={() => setQrModal(null)}
            className="fixed inset-0 bg-[#111318]/40 backdrop-blur-[2px]"
          />
          <div className="relative z-10 w-full max-w-[340px] bg-white rounded-2xl border border-[#E4E7EC] shadow-2xl p-6 text-center space-y-4">
            <div className="flex items-center justify-between">
              <div className="text-[14.5px] font-bold text-[#111318] truncate pr-2">
                {qrModal.title}
              </div>
              <button
                onClick={() => setQrModal(null)}
                className="w-7 h-7 rounded-lg hover:bg-[#F4F5F7] text-[#64748B] flex items-center justify-center cursor-pointer"
              >
                <X size={15} />
              </button>
            </div>
            <div className="bg-[#FAFBFD] border border-[#EAECF0] rounded-2xl p-4 inline-flex items-center justify-center mx-auto">
              <img src={qrModal.dataUrl} alt={qrModal.url} className="w-[216px] h-[216px]" />
            </div>
            <div className="text-[12px] text-[#525866]">
              确保手机与本机连接在同一个 Wi-Fi / 局域网下，直接微信或系统相机扫码访问
            </div>
            <div className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#F4F5F7] font-mono text-[12px] text-[#111318]">
              <span className="truncate flex-1 text-left">{qrModal.url}</span>
              <button
                onClick={() => onCopyText(qrModal.url, '局域网地址')}
                className="p-1 rounded hover:bg-white text-[#1D4ED8] cursor-pointer shrink-0"
                title="复制地址"
              >
                <Copy size={14} />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
