import { useCallback, useEffect, useState } from 'react';
import { api } from '../api';
import type { NotifyFn } from './useToast';

export interface SystemAutoStartState {
  supported: boolean;
  enabled: boolean;
  stalePath: boolean;
  loaded: boolean;
  busy: boolean;
}

export function useSystemAutoStart(notify: NotifyFn) {
  const [state, setState] = useState<SystemAutoStartState>({
    supported: true,
    enabled: false,
    stalePath: false,
    loaded: false,
    busy: false,
  });

  useEffect(() => {
    let active = true;
    api
      .getAutoStart()
      .then((res) => {
        if (!active) return;
        setState((prev) => ({
          ...prev,
          supported: res.supported,
          enabled: res.enabled,
          stalePath: Boolean(res.stalePath),
          loaded: true,
        }));
      })
      .catch(() => {
        if (active) setState((prev) => ({ ...prev, loaded: true }));
      });
    return () => {
      active = false;
    };
  }, []);

  const updateSystemAutoStart = useCallback(
    async (next: boolean) => {
      setState((prev) => ({ ...prev, busy: true }));
      try {
        const res = await api.setAutoStart(next);
        setState((prev) => ({
          ...prev,
          supported: res.supported,
          enabled: res.enabled,
          stalePath: Boolean(res.stalePath),
          busy: false,
        }));
        notify(
          res.enabled
            ? '已开启 Portdeck 开机静默自启动（登录 Windows 后后台无窗启动服务）'
            : '已关闭 Portdeck 开机静默自启动',
          res.enabled ? 'success' : 'info'
        );
      } catch (err: any) {
        setState((prev) => ({ ...prev, busy: false }));
        notify(err.message || '更新开机自启动设置失败', 'error');
      }
    },
    [notify]
  );

  const toggleSystemAutoStart = useCallback(async () => {
    if (state.busy) return;
    const next = state.stalePath ? true : !state.enabled;
    await updateSystemAutoStart(next);
  }, [state.busy, state.stalePath, state.enabled, updateSystemAutoStart]);

  const enableSystemAutoStart = useCallback(async () => {
    if (state.busy) return;
    await updateSystemAutoStart(true);
  }, [state.busy, updateSystemAutoStart]);

  return {
    state,
    toggleSystemAutoStart,
    enableSystemAutoStart,
  };
}
