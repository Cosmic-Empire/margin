import type { MomentKind } from '@/lib/types';

const KIND_STYLES: Record<MomentKind, { label: string; className: string }> = {
  event: { label: 'Event', className: 'bg-accent/15 text-ink' },
  status: { label: 'Status', className: 'bg-success/25 text-ink' },
  promise: { label: 'Promise', className: 'bg-[#705F97]/15 text-ink' },
  fact: { label: 'Detail', className: 'border border-line bg-background text-muted' },
};

export function MomentBadge({ kind }: { kind: MomentKind }) {
  const style = KIND_STYLES[kind];
  return (
    <span
      className={`mt-0.5 inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${style.className}`}
    >
      {style.label}
    </span>
  );
}
