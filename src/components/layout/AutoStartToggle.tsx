import { Power } from '@phosphor-icons/react';
import type { SystemAutoStartState } from '../../hooks/useSystemAutoStart';

interface AutoStartToggleProps {
  state: SystemAutoStartState;
  autoStartProjectCount?: number;
  onToggle: () => void;
}

export function AutoStartToggle({
  state,
  autoStartProjectCount = 0,
  onToggle,
}: AutoStartToggleProps) {
  const { supported, enabled, stalePath, busy, loaded } = state;

  if (!loaded || !supported) return null;

  const projectHint =
    autoStartProjectCount > 0
      ? `（将自动拉起 ${autoStartProjectCount} 个已设自启的项目）`
      : '';

  return (
    <button
      type="button"
      onClick={onToggle}
      disabled={busy}
      title={
        enabled
          ? stalePath
            ? '检测到项目目录已移动，点击重新同步静默自启动路径'
            : `已开启：登录 Windows 后在后台静默启动 Portdeck（不弹黑框、不弹浏览器）${projectHint}`
          : `开启后，登录 Windows 时将在后台静默启动 Portdeck 服务（不弹黑框、不弹浏览器）${projectHint}`
      }
      className="w-full mb-2.5 px-2.5 py-2 rounded-xl border border-[#E4E7EC] bg-white hover:border-[#CBD5E1] flex items-center justify-between gap-2 transition-colors disabled:opacity-60 cursor-pointer"
    >
      <span className="flex items-center gap-1.5 min-w-0">
        <Power
          size={14}
          weight="bold"
          className={enabled ? 'text-emerald-600 shrink-0' : 'text-[#64748B] shrink-0'}
        />
        <span className="text-[12px] font-medium text-[#111318] truncate">
          {stalePath ? '修复静默自启路径' : '开机静默自启'}
        </span>
        {autoStartProjectCount > 0 && (
          <span
            className="px-1.5 py-0.2 rounded-full bg-indigo-50 text-indigo-700 text-[10px] font-mono font-semibold shrink-0"
            title={`已设置 ${autoStartProjectCount} 个子项目随 Portdeck 自动启动`}
          >
            {autoStartProjectCount}项
          </span>
        )}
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
