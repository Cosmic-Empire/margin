import {
  BookOpen,
  Calendar,
  CalendarClock,
  CreditCard,
  Handshake,
  MapPin,
  RefreshCw,
  Undo2,
  UserRound,
  type LucideIcon,
} from 'lucide-react';
import type { ReactNode } from 'react';

import { KIND_LABELS } from '@/lib/constants';
import type { ItemKind } from '@/lib/types';

export const KIND_ICONS: Record<ItemKind, LucideIcon> = {
  deadline: CalendarClock,
  event: Calendar,
  payment: CreditCard,
  return: Undo2,
  renewal: RefreshCw,
  followup: UserRound,
  promise: Handshake,
  errand: MapPin,
  read_later: BookOpen,
};

export function KindIcon({ kind, className = 'h-4 w-4' }: { kind: ItemKind; className?: string }) {
  const Icon = KIND_ICONS[kind];
  return <Icon className={className} strokeWidth={1.5} aria-hidden="true" />;
}

export function KindTag({ kind }: { kind: ItemKind }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded border border-line px-1.5 py-0.5 font-mono text-2xs uppercase tracking-wide text-muted">
      <KindIcon kind={kind} className="h-3 w-3" />
      {KIND_LABELS[kind]}
    </span>
  );
}

export function PageHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1 font-mono text-xs text-muted">{subtitle}</p>}
      </div>
      {action && <div className="flex items-center gap-2">{action}</div>}
    </header>
  );
}

export function EmptyState({
  title,
  children,
}: {
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="rounded-card border border-dashed border-line bg-surface px-6 py-10 text-center">
      <p className="text-sm font-medium">{title}</p>
      {children && <p className="mt-1 text-sm text-muted">{children}</p>}
    </div>
  );
}

export function SectionTitle({
  title,
  count,
}: {
  title: string;
  count?: number;
}) {
  return (
    <h2 className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted">
      {title}
      {typeof count === 'number' && (
        <span className="font-mono text-2xs font-normal">({count})</span>
      )}
    </h2>
  );
}

export const btnPrimary =
  'inline-flex items-center justify-center gap-1.5 rounded border border-inverse bg-inverse px-3 py-2 text-sm font-medium text-inverse-ink transition-colors duration-150 hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40';

export const btnSecondary =
  'inline-flex items-center justify-center gap-1.5 rounded border border-line bg-background px-3 py-2 text-sm font-medium text-ink transition-colors duration-150 hover:bg-surface disabled:cursor-not-allowed disabled:opacity-40';

export const btnGhost =
  'inline-flex items-center justify-center gap-1.5 rounded px-2.5 py-2 text-sm font-medium text-muted transition-colors duration-150 hover:bg-surface hover:text-ink disabled:cursor-not-allowed disabled:opacity-40';

export const inputClass =
  'w-full rounded border border-line bg-background px-3 py-2 text-sm text-ink placeholder:text-muted focus:border-ink focus:outline-none';

export const labelClass = 'block text-xs font-medium uppercase tracking-wider text-muted';
