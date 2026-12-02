import { useCallback, useMemo, useState } from 'react';
import { api } from '../api';
import type { LocalHostMeta, RemoteNode } from '../types';
import type { NotifyFn } from './useToast';

export function useRemoteNodes(notify: NotifyFn) {
  const [localHostMeta, setLocalHostMeta] = useState<LocalHostMeta | null>(null);
  const [remoteNodes, setRemoteNodes] = useState<RemoteNode[]>([]);
  const [selectedMachineId, setSelectedMachineId] = useState<'local' | string>('local');
  const [inspectingNodeId, setInspectingNodeId] = useState<string | null>(null);

  const loadRemoteNodes = useCallback(async () => {
    try {
      const res = await api.getRemoteNodes();
      setLocalHostMeta(res.localHost);
      setRemoteNodes(res.nodes || []);
    } catch {
      // silent background failure
    }
  }, []);

  const handleInspectRemoteNode = useCallback(
    async (node: RemoteNode) => {
      setInspectingNodeId(node.id);
      try {
        const res = await api.inspectRemoteNode(node.id);
        setRemoteNodes((prev) => prev.map((n) => (n.id === res.node.id ? res.node : n)));
        const snap = res.node.lastSnapshot;
        notify(
          `已完成「${res.node.name}」一键检索：${snap?.projects?.length || 0} 个项目 · ${snap?.liveServices?.length || 0} 个运行中服务 · ${snap?.sessions?.length || 0} 条 AI 会话`,
          'success'
        );
      } catch (err: any) {
        await loadRemoteNodes();
        notify(err.message || `检索「${node.name}」失败`, 'error');
      } finally {
        setInspectingNodeId(null);
      }
    },
    [notify, loadRemoteNodes]
  );

  const handleInspectAllRemoteNodes = useCallback(async () => {
    if (remoteNodes.length === 0) return;
    setInspectingNodeId('all');
    try {
      const res = await api.inspectAllRemoteNodes();
      setRemoteNodes(res.nodes || []);
      const okCount = (res.results || []).filter((r) => r.ok).length;
      const failCount = (res.results || []).length - okCount;
      notify(
        failCount > 0
          ? `远程检索完成：${okCount} 台成功，${failCount} 台暂不可达`
          : `已一键检索全部 ${okCount} 台组网电脑`,
        okCount > 0 ? 'success' : 'error'
      );
    } catch (err: any) {
      notify(err.message || '批量检索远程节点失败', 'error');
    } finally {
      setInspectingNodeId(null);
    }
  }, [remoteNodes.length, notify]);

  const handleDeleteRemoteNode = useCallback(
    async (node: RemoteNode) => {
      try {
        const res = await api.deleteRemoteNode(node.id);
        setRemoteNodes(res.nodes || []);
        setSelectedMachineId((cur) => (cur === node.id ? 'local' : cur));
        notify(`已移除远程电脑「${node.name}」`, 'info');
      } catch (err: any) {
        notify(err.message || '移除远程电脑失败', 'error');
      }
    },
    [notify]
  );

  const handleRemoteNodeAdded = useCallback(
    (added: RemoteNode, autoInspect: boolean) => {
      setRemoteNodes((prev) => {
        const exists = prev.some((n) => n.id === added.id);
        return exists ? prev.map((n) => (n.id === added.id ? added : n)) : [...prev, added];
      });
      setSelectedMachineId(added.id);
      if (autoInspect) {
        handleInspectRemoteNode(added);
      }
    },
    [handleInspectRemoteNode]
  );

  const handleRemoteNodeUpdated = useCallback((updated: RemoteNode) => {
    setRemoteNodes((prev) => prev.map((n) => (n.id === updated.id ? updated : n)));
  }, []);

  const activeRemoteNode = useMemo(
    () =>
      selectedMachineId !== 'local'
        ? remoteNodes.find((n) => n.id === selectedMachineId) || null
        : null,
    [selectedMachineId, remoteNodes]
  );

  return {
    localHostMeta,
    remoteNodes,
    selectedMachineId,
    setSelectedMachineId,
    inspectingNodeId,
    activeRemoteNode,
    loadRemoteNodes,
    handleInspectRemoteNode,
    handleInspectAllRemoteNodes,
    handleDeleteRemoteNode,
    handleRemoteNodeAdded,
    handleRemoteNodeUpdated,
  };
}
