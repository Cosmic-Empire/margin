'use client';

import { Check, Loader2, Trash2, UserPlus } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';

import type { Person } from '@/lib/types';
import { btnGhost, btnPrimary, inputClass, labelClass } from './ui';

interface PersonRow extends Person {
  openCount: number;
  nextDueAt: string | null;
}

export function PeopleView({
  people,
  timezone,
  nowIso,
}: {
  people: PersonRow[];
  timezone: string;
  nowIso: string;
}) {
  const router = useRouter();
  const [name, setName] = useState('');
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const now = new Date(nowIso);

  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!name.trim() || pending) return;
    setPending('add');
    setError(null);
    try {
      const response = await fetch('/api/people', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name }),
      });
      if (!response.ok) {
        const payload = await response.json().catch(() => null);
        setError(payload?.error ?? 'Could not add that person.');
        return;
      }
      setName('');
      router.refresh();
    } catch {
      setError('Could not reach the server.');
    } finally {
      setPending(null);
    }
  }

  async function markContacted(id: string) {
    if (pending) return;
    setPending(id);
    try {
      await fetch(`/api/people/${id}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ contacted: true }),
      });
      router.refresh();
    } finally {
      setPending(null);
    }
  }

  async function remove(id: string, personName: string) {
    if (pending) return;
    if (!window.confirm(`Delete ${personName}? Their items stay in your list.`)) return;
    setPending(id);
    try {
      await fetch(`/api/people/${id}`, { method: 'DELETE' });
      router.refresh();
    } finally {
      setPending(null);
    }
  }

  return (
    <div className="space-y-6">
      <form onSubmit={add} className="flex flex-wrap items-end gap-2 rounded-card border border-line p-4">
        <div className="min-w-[12rem] flex-1">
          <label htmlFor="person-name" className={labelClass}>
            Add a person
          </label>
          <input
            id="person-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Mia Chen"
            className={`${inputClass} mt-1`}
            maxLength={80}
          />
        </div>
        <button type="submit" disabled={pending === 'add' || !name.trim()} className={btnPrimary}>
          {pending === 'add' ? (
            <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.5} />
          ) : (
            <UserPlus className="h-4 w-4" strokeWidth={1.5} />
          )}
          Add
        </button>
        {error && <p className="w-full text-sm">{error}</p>}
      </form>

      {people.length === 0 ? (
        <div className="rounded-card border border-dashed border-line bg-surface px-6 py-10 text-center">
          <p className="text-sm font-medium">No people yet.</p>
          <p className="mt-1 text-sm text-muted">Add someone, or capture a follow-up from a page.</p>
        </div>
      ) : (
        <ul className="divide-y divide-line rounded-card border border-line">
          {people.map((person) => (
            <li key={person.id} className="flex flex-wrap items-center gap-3 p-4">
              <div className="min-w-0 flex-1">
                <p className="font-medium">{person.name}</p>
                <p className="mt-0.5 font-mono text-xs text-muted">
                  {person.openCount > 0
                    ? `${person.openCount} open ${person.openCount === 1 ? 'follow-up' : 'follow-ups'}${
                        person.nextDueAt
                          ? ` · next ${new Intl.DateTimeFormat('en-US', {
                              timeZone: timezone,
                              month: 'short',
                              day: 'numeric',
                            }).format(new Date(person.nextDueAt))}`
                          : ''
                      }`
                    : 'No open follow-ups'}
                  {' · '}
                  {person.lastContactedAt
                    ? `contacted ${new Intl.DateTimeFormat('en-US', {
                        timeZone: timezone,
                        month: 'short',
                        day: 'numeric',
                      }).format(new Date(person.lastContactedAt))}`
                    : 'not contacted yet'}
                </p>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => markContacted(person.id)}
                  disabled={pending === person.id}
                  className={btnGhost}
                  title="Mark contacted today"
                >
                  <Check className="h-4 w-4" strokeWidth={1.5} />
                  Contacted
                </button>
                <button
                  type="button"
                  onClick={() => remove(person.id, person.name)}
                  disabled={pending === person.id}
                  aria-label={`Delete ${person.name}`}
                  className={btnGhost}
                >
                  <Trash2 className="h-4 w-4" strokeWidth={1.5} />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs text-muted">
        Today is {new Intl.DateTimeFormat('en-US', { timeZone: timezone, weekday: 'long', month: 'long', day: 'numeric' }).format(now)}.
      </p>
    </div>
  );
}
