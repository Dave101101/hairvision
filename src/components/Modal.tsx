import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';
import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@/lib/cn';

export function Modal({ open, onClose, title, children, wide, bare }: { open: boolean; onClose: () => void; title?: ReactNode; children: ReactNode; wide?: boolean; bare?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [open, onClose]);

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[90] flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center sm:p-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
          <motion.div role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}
            initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 30, opacity: 0 }} transition={{ type: 'spring', damping: 28, stiffness: 320 }}
            className={cn(bare ? '' : 'card max-h-[92dvh] w-full overflow-y-auto rounded-b-none p-6 sm:rounded-3xl', !bare && (wide ? 'sm:max-w-3xl' : 'sm:max-w-lg'))}>
            {!bare && (
              <div className="mb-4 flex items-start justify-between gap-4">
                {title && <h2 className="text-2xl">{title}</h2>}
                <button onClick={onClose} aria-label="Close" className="-mr-2 -mt-1 grid size-9 place-items-center rounded-xl text-muted hover:bg-surface-2 hover:text-text"><X className="size-5" /></button>
              </div>
            )}
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
