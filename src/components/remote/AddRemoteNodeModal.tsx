import { useEffect, useState } from 'react';
import {
  CheckCircle,
  HardDrives,
  Lightning,
  Plug,
  Plus,
  WarningCircle,
  X,
} from '@phosphor-icons/react';
import { api } from '../../api';
import type { DiscoveredDeskcraftPeer, RemoteNode } from '../../types';

interface AddRemoteNodeModalProps {
  onClose: () => void;
  onAdded: (node: RemoteNode, autoInspect: boolean) => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export function AddRemoteNodeModal({
  onClose,
  onAdded,
  onNotify,
}: AddRemoteNodeModalProps) {
  const [discovered, setDiscovered] = useState<DiscoveredDeskcraftPeer[]>([]);
  const [loadingDiscover, setLoadingDiscover] = useState(true);
  const [importingHost, setImportingHost] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [host, setHost] = useState('');
  const [port, setPort] = useState('3848');
  const [token, setToken] = useState('');
  const [rootsText, setRootsText] = useState('');

  const [testing, setTesting] = useState(false);
  const [testState, setTestState] = useState<{ ok: boolean; msg: string } | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api
      .discoverDeskcraftPeers()
      .then((res) => setDiscovered(res.peers || []))
      .catch(() => setDiscovered([]))
      .finally(() => setLoadingDiscover(false));
  }, []);

  async function handleImportPeer(peer: DiscoveredDeskcraftPeer) {
    setImportingHost(`${peer.host}:${peer.port}`);
    try {
      const res = await api.importDiscoveredPeers([`${peer.host}:${peer.port}`]);
      const added = res.imported[0] || res.nodes.find((n) => n.host === peer.host);
      if (added) {
        onNotify(`已导入组网电脑「${added.name}」，正在发起一键检索...`, 'success');
        onAdded(added, true);
        onClose();
      }
    } catch (err: any) {
      onNotify(err.message || '导入已配对节点失败', 'error');
    } finally {
      setImportingHost(null);
    }
  }

  async function handleTest() {
    if (!host.trim() || !token.trim()) {
      setTestState({ ok: false, msg: '请先填写主机 IP 和访问密钥 Token' });
      return;
    }
    setTesting(true);
    setTestState(null);
    try {
      const res = await api.testRemoteNode({
        host: host.trim(),
        port: Number(port) || 3848,
        token: token.trim(),
      });
      if (!name.trim() && res.info?.nodeName) {
        setName(res.info.nodeName);
      }
      setTestState({
        ok: true,
        msg: `连通成功：${res.info?.nodeName || res.info?.hostname || host}（盘符 ${(res.info?.system?.drives || []).join(' ')}）`,
      });
    } catch (err: any) {
      setTestState({ ok: false, msg: err.message || '无法连接到该远程节点' });
    } finally {
      setTesting(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!host.trim() || !token.trim()) {
      onNotify('请填写远程主机 IP/域名 与访问密钥 Token', 'error');
      return;
    }
    setSaving(true);
    try {
      const scanRoots = rootsText
        .split(/[\r\n,;]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const saved = await api.addRemoteNode({
        name: name.trim() || host.trim(),
        host: host.trim(),
        port: Number(port) || 3848,
        token: token.trim(),
        scanRoots,
      });
      onNotify(`已添加组网电脑「${saved.name}」`, 'success');
      onAdded(saved, true);
      onClose();
    } catch (err: any) {
      onNotify(err.message || '添加组网电脑失败', 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        onClick={onClose}
        className="fixed inset-0 bg-[#111318]/40 backdrop-blur-[2px]"
      />
      <div className="relative z-10 w-full max-w-[560px] bg-white rounded-2xl border border-[#E4E7EC] shadow-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#EEF0F4] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#111318] text-white flex items-center justify-center">
              <HardDrives size={17} weight="bold" />
            </div>
            <div>
              <h2 className="text-[15.5px] font-bold text-[#111318]">
                添加组网电脑（远程节点）
              </h2>
              <p className="text-[12px] text-[#64748B]">
                原生对接 DeskCraft Remote Agent（端口 3848），支持 Tailscale 与局域网
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-lg hover:bg-[#F4F5F7] text-[#64748B] flex items-center justify-center cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <div className="p-6 space-y-5 max-h-[78vh] overflow-y-auto">
          {/* Auto-discovered from project 63 remote-agent */}
          <div className="rounded-xl bg-[#F8FAFC] border border-[#E4E7EC] p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="text-[12.5px] font-semibold text-[#111318] inline-flex items-center gap-1.5">
                <Lightning size={14} weight="fill" className="text-[#1D4ED8]" />
                从 DeskCraft Remote Agent 自动发现已配对电脑
              </div>
              <span className="text-[11px] font-mono text-[#868C98]">
                project 63/remote-agent
              </span>
            </div>

            {loadingDiscover ? (
              <div className="text-[12px] text-[#64748B]">正在读取本机已配对节点...</div>
            ) : discovered.length === 0 ? (
              <div className="text-[12px] text-[#64748B]">
                暂未在本机 DeskCraft 配置中发现其他已配对电脑，可在下方手动添加。
              </div>
            ) : (
              <div className="space-y-2">
                {discovered.map((peer) => {
                  const key = `${peer.host}:${peer.port}`;
                  return (
                    <div
                      key={key}
                      className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl bg-white border border-[#E4E7EC]"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-[13.5px] text-[#111318]">
                            {peer.name}
                          </span>
                          <span className="text-[11.5px] font-mono text-[#1D4ED8] bg-[#EFF4FF] px-2 py-0.5 rounded-md">
                            {peer.host}:{peer.port}
                          </span>
                        </div>
                        <div className="text-[11px] text-[#868C98] mt-0.5">
                          {peer.source} · 密钥 {peer.tokenMasked}
                        </div>
                      </div>
                      <button
                        disabled={importingHost === key}
                        onClick={() => handleImportPeer(peer)}
                        className="h-8 px-3 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[12px] font-medium inline-flex items-center gap-1 shrink-0 cursor-pointer disabled:opacity-50"
                      >
                        <Plus size={13} weight="bold" />
                        {peer.alreadyAdded ? '重新导入并检索' : '一键导入并检索'}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Manual Entry Form */}
          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div className="text-[12.5px] font-semibold text-[#111318]">
              或手动填写其他组网电脑
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-5">
                <label className="block text-[12px] font-medium text-[#525866] mb-1">
                  节点名称
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="例如：RIKKA / 公司台式机"
                  className="w-full h-9 px-3 rounded-xl border border-[#D8DCE3] focus:border-[#1D4ED8] focus:outline-none text-[13px]"
                />
              </div>
              <div className="sm:col-span-5">
                <label className="block text-[12px] font-medium text-[#525866] mb-1">
                  Tailscale / 局域网 IP *
                </label>
                <input
                  type="text"
                  required
                  value={host}
                  onChange={(e) => setHost(e.target.value)}
                  placeholder="例如：100.102.198.8"
                  className="w-full h-9 px-3 rounded-xl border border-[#D8DCE3] focus:border-[#1D4ED8] focus:outline-none text-[13px] font-mono"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[12px] font-medium text-[#525866] mb-1">
                  端口
                </label>
                <input
                  type="number"
                  value={port}
                  onChange={(e) => setPort(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-xl border border-[#D8DCE3] focus:border-[#1D4ED8] focus:outline-none text-[13px] font-mono"
                />
              </div>
            </div>

            <div>
              <label className="block text-[12px] font-medium text-[#525866] mb-1">
                远程节点访问密钥 Token *
              </label>
              <input
                type="password"
                required
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="来自对方 DeskCraft Remote Agent 托盘面板的 Token"
                className="w-full h-9 px-3 rounded-xl border border-[#D8DCE3] focus:border-[#1D4ED8] focus:outline-none text-[13px] font-mono"
              />
            </div>

            <div>
              <label className="block text-[12px] font-medium text-[#525866] mb-1">
                远程项目扫描目录（可选，留空自动探测常见目录）
              </label>
              <textarea
                rows={2}
                value={rootsText}
                onChange={(e) => setRootsText(e.target.value)}
                placeholder={'每行一个路径，例如：\nE:\\cherry project\nD:\\projects'}
                className="w-full px-3 py-2 rounded-xl border border-[#D8DCE3] focus:border-[#1D4ED8] focus:outline-none text-[12.5px] font-mono resize-none"
              />
            </div>

            {testState && (
              <div
                className={`px-3 py-2 rounded-xl text-[12px] flex items-center gap-2 border ${
                  testState.ok
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-rose-50 border-rose-200 text-rose-700'
                }`}
              >
                {testState.ok ? (
                  <CheckCircle size={15} weight="fill" className="shrink-0" />
                ) : (
                  <WarningCircle size={15} weight="fill" className="shrink-0" />
                )}
                <span>{testState.msg}</span>
              </div>
            )}

            <div className="pt-2 flex items-center justify-between gap-2">
              <button
                type="button"
                disabled={testing}
                onClick={handleTest}
                className="h-9 px-3.5 rounded-xl bg-white hover:bg-[#F4F5F7] border border-[#D8DCE3] text-[#111318] text-[12.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plug size={14} />
                {testing ? '测试中...' : '测试连通性'}
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="h-9 px-4 rounded-xl border border-[#D8DCE3] text-[#525866] hover:bg-[#F4F5F7] text-[13px] font-medium cursor-pointer"
                >
                  取消
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="h-9 px-4 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[13px] font-semibold inline-flex items-center gap-1.5 shadow-xs cursor-pointer disabled:opacity-50"
                >
                  {saving ? '保存中...' : '保存并立即检索'}
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
