import React, { useEffect, useRef } from 'react';
import { toast } from 'sonner';
import { Toaster } from '@/components/ui/sonner';

export default function ToastContainer({ toasts = [], onDismiss }) {
  const shownIds = useRef(new Set());

  useEffect(() => {
    toasts.forEach((t) => {
      if (shownIds.current.has(t.id)) return;
      shownIds.current.add(t.id);
      const opts = {
        description: t.message || undefined,
        duration: 2800,
        onDismiss: () => onDismiss?.(t.id),
        onAutoClose: () => onDismiss?.(t.id),
      };
      if (t.type === 'success') toast.success(t.title, opts);
      else if (t.type === 'error') toast.error(t.title, opts);
      else toast.info(t.title, opts);
    });
  }, [toasts, onDismiss]);

  return <Toaster position="bottom-right" richColors={false} />;
}
