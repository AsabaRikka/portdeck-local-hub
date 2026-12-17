import { CheckCircle, Info, WarningCircle, X } from '@phosphor-icons/react';
import { AnimatePresence, motion } from 'motion/react';

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface ToastMessage {
  id: number;
  text: string;
  type: 'success' | 'error' | 'info';
  action?: ToastAction;
}

export function ToastStack({
  toasts,
  onDismiss,
}: {
  toasts: ToastMessage[];
  onDismiss: (id: number) => void;
}) {
  return (
    <div className="fixed bottom-5 right-5 z-50 flex flex-col gap-2 pointer-events-none">
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            initial={{ opacity: 0, y: 12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.96 }}
            className="pointer-events-auto flex items-center gap-2.5 px-4 py-2.5 rounded-xl bg-[#111318] text-white text-[13px] shadow-lg border border-white/10 max-w-md"
          >
            {t.type === 'success' && (
              <CheckCircle size={17} weight="fill" className="text-emerald-400 shrink-0" />
            )}
            {t.type === 'error' && (
              <WarningCircle size={17} weight="fill" className="text-rose-400 shrink-0" />
            )}
            {t.type === 'info' && (
              <Info size={17} weight="fill" className="text-sky-400 shrink-0" />
            )}
            <span className="flex-1 leading-snug">{t.text}</span>
            {t.action && (
              <button
                type="button"
                onClick={() => {
                  t.action?.onClick();
                  onDismiss(t.id);
                }}
                className="px-2.5 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#0B1117] text-[11.5px] font-semibold shrink-0 transition-colors cursor-pointer"
              >
                {t.action.label}
              </button>
            )}
            <button
              onClick={() => onDismiss(t.id)}
              className="text-white/50 hover:text-white cursor-pointer"
            >
              <X size={14} />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
