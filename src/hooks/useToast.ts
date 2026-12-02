import { useCallback, useRef, useState } from 'react';
import type { ToastMessage } from '../components/layout/Toast';

export type NotifyFn = (text: string, type?: 'success' | 'error' | 'info') => void;

export function useToast() {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const toastIdRef = useRef(1);

  const notify: NotifyFn = useCallback((text, type = 'info') => {
    const id = toastIdRef.current++;
    setToasts((prev) => [...prev, { id, text, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const handleCopyText = useCallback(
    (text: string, label: string) => {
      navigator.clipboard.writeText(text).then(
        () => notify(`已复制${label}`, 'success'),
        () => notify(`复制${label}失败`, 'error')
      );
    },
    [notify]
  );

  return { toasts, notify, dismissToast, handleCopyText };
}
