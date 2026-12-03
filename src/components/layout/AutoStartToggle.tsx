import { useEffect, useState } from 'react';
import { Power } from '@phosphor-icons/react';
import { api } from '../../api';

interface AutoStartToggleProps {
  onNotify?: (text: string, type?: 'success' | 'error' | 'info') => void;
}

export function AutoStartToggle({ onNotify }: AutoStartToggleProps) {
  const [supported, setSupported] = useState(true);
  const [enabled, setEnabled] = useState(false);
  const [stalePath, setStalePath] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    api
      .getAutoStart()
      .then((res) => {
        if (!active) return;
        setSupported(res.supported);
        setEnabled(res.enabled);
        setStalePath(Boolean(res.stalePath));
        setLoaded(true);
      })
      .catch(() => {
        if (active) setLoaded(true);
      });
    return () => {
      active = false;
    };
  }, []);

  if (!loaded || !supported) return null;

  async function handleToggle() {
    if (busy) return;
    const next = stalePath ? true : !enabled;
    setBusy(true);
    try {
      const res = await api.setAutoStart(next);
      setEnabled(res.enabled);
      setStalePath(Boolean(res.stalePath));
      onNotify?.(
        res.enabled
          ? '已开启开机静默自启动（登录 Windows 后后台无窗启动服务）'
          : '已关闭开机静默自启动',
        res.enabled ? 'success' : 'info'
      );
    } catch (err: any) {
      onNotify?.(err.message || '更新开机自启动设置失败', 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      type="button"
      onClick={handleToggle}
      disabled={busy}
      title={
        enabled
          ? stalePath
            ? '检测到项目目录已移动，点击重新同步静默自启动路径'
            : '已开启：登录 Windows 后在后台静默启动 Portdeck（不弹黑框、不自动弹浏览器）'
          : '开启后，登录 Windows 时将在后台静默启动 Portdeck 服务（不弹黑框、不弹浏览器）'
      }
      className="w-full mb-2.5 px-2.5 py-2 rounded-xl border border-[#E4E7EC] bg-white hover:border-[#CBD5E1] flex items-center justify-between gap-2 transition-colors disabled:opacity-60 cursor-pointer"
    >
      <span className="flex items-center gap-2 min-w-0">
        <Power
          size={14}
          weight="bold"
          className={enabled ? 'text-emerald-600 shrink-0' : 'text-[#64748B] shrink-0'}
        />
        <span className="text-[12px] font-medium text-[#111318] truncate">
          {stalePath ? '修复静默自启路径' : '开机静默自启'}
        </span>
      </span>

      <span
        className={`relative inline-flex h-4.5 w-8 shrink-0 items-center rounded-full transition-colors ${
          enabled && !stalePath ? 'bg-emerald-500' : stalePath ? 'bg-amber-500' : 'bg-[#CBD5E1]'
        }`}
      >
        <span
          className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-xs transition-transform ${
            enabled && !stalePath ? 'translate-x-4' : 'translate-x-0.5'
          }`}
        />
      </span>
    </button>
  );
}
