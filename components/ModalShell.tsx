'use client';

import { useEffect, type ReactNode } from 'react';

interface ModalShellProps {
  titleId: string;
  onClose: () => void;
  children: ReactNode;
}

export function ModalShell({ titleId, onClose, children }: ModalShellProps) {
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
    }

    document.addEventListener('keydown', handleKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-4 backdrop-blur-[2px] sm:items-center"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="max-h-[calc(100dvh-2rem)] w-full max-w-sm animate-fade-up overflow-y-auto rounded-card border border-line bg-surface p-5 shadow-lift sm:p-6"
      >
        {children}
      </div>
    </div>
  );
}
