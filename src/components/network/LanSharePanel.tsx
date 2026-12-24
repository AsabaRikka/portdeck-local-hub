import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  ArrowClockwise,
  Broadcast,
  Copy,
  Globe,
  ShieldCheck,
  StopCircle,
  WifiHigh,
} from '@phosphor-icons/react';
import { api } from '../../api';
import type { LanShareStatus, Project } from '../../types';
import { LanHubShareCard } from './LanHubShareCard';
import { LanProjectRow } from './LanProjectRow';
import { LanQrModal } from './LanQrModal';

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

      <LanHubShareCard
        status={status}
        busy={busyKey === 'hub'}
        editing={editingPortId === 'hub'}
        editingPortVal={editingPortVal}
        onStartEdit={() => {
          setEditingPortId('hub');
          setEditingPortVal(String(status.hubLanPort || 4161));
        }}
        onChangeEditVal={setEditingPortVal}
        onCancelEdit={() => setEditingPortId(null)}
        onSavePort={() => handleSaveCustomPort('hub')}
        onToggleHub={(enable) => handleToggleHub(enable)}
        onCopyText={onCopyText}
        onOpenQr={openQrModal}
      />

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
            {filteredItems.map((item) => (
              <LanProjectRow
                key={item.projectId}
                item={item}
                fullProject={projectMap.get(item.projectId)}
                rowBusy={busyKey === item.projectId}
                editing={editingPortId === item.projectId}
                editingPortVal={editingPortVal}
                onStartEdit={() => {
                  setEditingPortId(item.projectId);
                  setEditingPortVal(String(item.lanPort || ''));
                }}
                onChangeEditVal={setEditingPortVal}
                onCancelEdit={() => setEditingPortId(null)}
                onSavePort={() => handleSaveCustomPort(item.projectId)}
                onToggleProject={(enable) => handleToggleProject(item.projectId, enable)}
                onStartProject={onStartProject}
                onCopyText={onCopyText}
                onOpenQr={openQrModal}
              />
            ))}
          </div>
        )}
      </div>

      {qrModal && (
        <LanQrModal
          title={qrModal.title}
          url={qrModal.url}
          dataUrl={qrModal.dataUrl}
          onClose={() => setQrModal(null)}
          onCopyText={onCopyText}
        />
      )}
    </div>
  );
}
