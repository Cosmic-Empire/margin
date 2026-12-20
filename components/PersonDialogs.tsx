'use client';

import {
  useCallback,
  useId,
  useState,
  type FormEvent,
} from 'react';

import { firstNameOf } from '@/lib/names';
import type { PersonHeader, PersonLite } from '@/lib/types';
import { ModalShell } from './ModalShell';
import { ChevronDownIcon, Spinner } from './icons';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function errorMessage(payload: unknown, fallback: string): string {
  return isRecord(payload) && typeof payload.error === 'string'
    ? payload.error
    : fallback;
}

interface RenameDialogProps {
  person: PersonHeader;
  onClose: () => void;
  onRenamed: () => void;
}

export function RenameDialog({
  person,
  onClose,
  onRenamed,
}: RenameDialogProps) {
  const [name, setName] = useState(person.name);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const titleId = useId();
  const inputId = useId();

  const handleClose = useCallback(() => {
    if (!saving) onClose();
  }, [saving, onClose]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;

    const clean = name.replace(/\s+/g, ' ').trim();
    if (!clean) {
      setError('Enter a name.');
      return;
    }

    setSaving(true);
    setError(null);

    try {
      const response = await fetch(`/api/people/${person.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: clean }),
      });
      const payload: unknown = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(
          errorMessage(
            payload,
            'Could not rename that person. Please try again.',
          ),
        );
      }

      onRenamed();
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : 'Could not rename that person. Please try again.',
      );
      setSaving(false);
    }
  }

  return (
    <ModalShell titleId={titleId} onClose={handleClose}>
      <form onSubmit={handleSubmit} noValidate>
        <h2
          id={titleId}
          className="font-display text-2xl font-semibold text-ink"
        >
          Rename person
        </h2>
        <p className="mt-1.5 text-sm leading-relaxed text-muted">
          Use the name you’ll recognise later.
        </p>

        <label
          htmlFor={inputId}
          className="mt-5 block text-sm font-medium text-ink"
        >
          Name
        </label>
        <input
          id={inputId}
          autoFocus
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            if (error) setError(null);
          }}
          maxLength={80}
          autoComplete="off"
          disabled={saving}
          className="mt-2 w-full rounded-2xl border border-line bg-background px-4 py-3 text-base text-ink placeholder:text-muted/70 transition focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20 disabled:opacity-60"
        />

        {error && (
          <p role="alert" className="mt-3 text-sm leading-relaxed text-danger">
            {error}
          </p>
        )}

        <div className="mt-6 flex justify-end gap-2">
          <button
            type="button"
            onClick={handleClose}
            disabled={saving}
            className="rounded-full border border-line bg-surface px-4 py-2.5 text-sm font-medium text-ink transition hover:border-muted/40 disabled:cursor-not-allowed disabled:opacity-60"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-full bg-accent px-5 py-2.5 text-sm font-semibold text-on-accent shadow-soft transition hover:brightness-95 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {saving && <Spinner className="h-4 w-4" />}
            {saving ? 'Saving…' : 'Save'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

interface MergeDialogProps {
  person: PersonHeader;
  others: PersonLite[];
  onClose: () => void;
  onMerged: (targetId: string) => void;
}

export function MergeDialog({
  person,
  others,
  onClose,
  onMerged,
}: MergeDialogProps) {
  const [targetId, setTargetId] = useState('');
  const [merging, setMerging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const titleId = useId();
  const selectId = useId();

  const targets = others.filter((other) => other.id !== person.id);
  const firstName = firstNameOf(person.name) || person.name;

  const handleClose = useCallback(() => {
    if (!merging) onClose();
  }, [merging, onClose]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (merging) return;

    if (!targetId) {
      setError('Choose a person first.');
      return;
    }

    setMerging(true);
    setError(null);

    try {
      const response = await fetch(`/api/people/${person.id}/merge`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetId }),
      });
      const payload: unknown = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(
          errorMessage(
            payload,
            'Could not merge those people. Please try again.',
          ),
        );
      }

      onMerged(targetId);
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : 'Could not merge those people. Please try again.',
      );
      setMerging(false);
    }
  }

  return (
    <ModalShell titleId={titleId} onClose={handleClose}>
      {targets.length === 0 ? (
        <div>
          <h2
            id={titleId}
            className="font-display text-2xl font-semibold text-ink"
          >
            Merge {firstName} with someone
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            There’s no one else to merge with yet. Add a note about someone
            else first.
          </p>
          <div className="mt-6 flex justify-end">
            <button
              type="button"
              onClick={handleClose}
              className="rounded-full bg-accent px-5 py-2.5 text-sm font-semibold text-on-accent shadow-soft transition hover:brightness-95 active:scale-[0.98]"
            >
              Close
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate>
          <h2
            id={titleId}
            className="font-display text-2xl font-semibold text-ink"
          >
            Merge {firstName} into someone else
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            All of {firstName}’s notes and follow-ups move to the person you
            choose. {firstName} is then removed.
          </p>

          <label
            htmlFor={selectId}
            className="mt-5 block text-sm font-medium text-ink"
          >
            Move everything to
          </label>
          <div className="relative mt-2">
            <select
              id={selectId}
              value={targetId}
              onChange={(event) => {
                setTargetId(event.target.value);
                if (error) setError(null);
              }}
              disabled={merging}
              className="w-full appearance-none rounded-2xl border border-line bg-background px-4 py-3 pr-10 text-base text-ink transition focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20 disabled:opacity-60"
            >
              <option value="" disabled>
                Choose a person
              </option>
              {targets.map((target) => (
                <option key={target.id} value={target.id}>
                  {target.name}
                </option>
              ))}
            </select>
            <ChevronDownIcon className="pointer-events-none absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          </div>

          {error && (
            <p
              role="alert"
              className="mt-3 text-sm leading-relaxed text-danger"
            >
              {error}
            </p>
          )}

          <div className="mt-6 flex justify-end gap-2">
            <button
              type="button"
              onClick={handleClose}
              disabled={merging}
              className="rounded-full border border-line bg-surface px-4 py-2.5 text-sm font-medium text-ink transition hover:border-muted/40 disabled:cursor-not-allowed disabled:opacity-60"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={merging}
              className="inline-flex items-center gap-2 rounded-full bg-accent px-5 py-2.5 text-sm font-semibold text-on-accent shadow-soft transition hover:brightness-95 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {merging && <Spinner className="h-4 w-4" />}
              {merging ? 'Merging…' : 'Merge people'}
            </button>
          </div>
        </form>
      )}
    </ModalShell>
  );
}
