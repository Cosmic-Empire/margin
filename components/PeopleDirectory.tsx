'use client';

import Link from 'next/link';
import { useId, useMemo, useRef, useState } from 'react';

import {
  clampText,
  formatRelativeLastContacted,
} from '@/lib/dates';
import type { PersonListItem } from '@/lib/types';
import { PersonAvatar } from './PersonAvatar';
import { SearchIcon, XIcon } from './icons';

interface PeopleDirectoryProps {
  people: PersonListItem[];
  nowIso: string;
  timezone: string;
}

export function PeopleDirectory({
  people,
  nowIso,
  timezone,
}: PeopleDirectoryProps) {
  const [query, setQuery] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);
  const searchId = useId();
  const now = new Date(nowIso);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return people;
    return people.filter(
      (person) =>
        person.name.toLowerCase().includes(needle) ||
        (person.lastNoteText ?? '').toLowerCase().includes(needle),
    );
  }, [people, query]);

  function clearSearch() {
    setQuery('');
    searchRef.current?.focus();
  }

  return (
    <div>
      <header className="mb-6">
        <h1 className="font-display text-4xl font-semibold tracking-tight text-ink sm:text-5xl">
          People
        </h1>
        <p className="mt-1.5 text-sm font-medium text-muted">
          {people.length === 1 ? '1 person' : `${people.length} people`}
        </p>
      </header>

      {people.length === 0 ? (
        <section className="rounded-card border border-dashed border-line bg-surface/60 px-6 py-12 text-center">
          <p className="font-display text-xl font-semibold text-ink">
            No one here yet.
          </p>
          <p className="mx-auto mt-1.5 max-w-xs text-sm leading-relaxed text-muted">
            Add a note on Today and they’ll show up here.
          </p>
          <Link
            href="/today"
            className="mt-5 inline-flex items-center rounded-full bg-accent px-5 py-2.5 text-sm font-semibold text-on-accent shadow-soft transition hover:brightness-95 active:scale-[0.98]"
          >
            Go to Today
          </Link>
        </section>
      ) : (
        <>
          <div className="relative mb-5">
            <SearchIcon className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <label htmlFor={searchId} className="sr-only">
              Search people
            </label>
            <input
              ref={searchRef}
              id={searchId}
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search people"
              autoComplete="off"
              enterKeyHint="search"
              className="w-full rounded-full border border-line bg-surface py-3 pl-11 pr-11 text-base text-ink shadow-soft placeholder:text-muted/80 transition focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
            />
            {query && (
              <button
                type="button"
                onClick={clearSearch}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-muted transition hover:bg-background hover:text-ink"
              >
                <XIcon className="h-4 w-4" />
              </button>
            )}
          </div>

          {filtered.length === 0 ? (
            <section className="rounded-card border border-dashed border-line bg-surface/60 px-6 py-10 text-center">
              <p className="break-words font-display text-xl font-semibold text-ink">
                No one matches “{clampText(query.trim(), 40)}”.
              </p>
              <button
                type="button"
                onClick={clearSearch}
                className="mt-4 inline-flex items-center rounded-full border border-line bg-surface px-4 py-2 text-sm font-medium text-ink transition hover:border-muted/40 active:scale-[0.98]"
              >
                Clear search
              </button>
            </section>
          ) : (
            <ul className="space-y-3">
              {filtered.map((person) => (
                <li key={person.id}>
                  <Link
                    href={`/people/${person.id}`}
                    className="flex items-center gap-3.5 rounded-card border border-line bg-surface p-4 shadow-soft transition duration-200 hover:-translate-y-0.5 hover:shadow-lift"
                  >
                    <PersonAvatar name={person.name} size="md" />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline justify-between gap-3">
                        <span className="truncate font-display text-lg font-semibold text-ink">
                          {person.name}
                        </span>
                        <span className="shrink-0 text-xs text-muted">
                          {formatRelativeLastContacted(
                            person.lastContactedAt,
                            now,
                            timezone,
                          )}
                        </span>
                      </span>
                      <span className="mt-0.5 block truncate text-sm text-muted">
                        {person.lastNoteText
                          ? clampText(person.lastNoteText, 120)
                          : 'No notes yet'}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
