'use client';

import {
  useId,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react';

import { MAX_NOTE_LENGTH } from '@/lib/constants';
import type { CaptureResponse } from '@/lib/types';
import { SendIcon, Spinner, XIcon } from './icons';

interface CaptureBarProps {
  timezone: string;
  onCaptured: (response: CaptureResponse) => void;
  personId?: string;
  personName?: string;
  placeholder?: string;
  className?: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function CaptureBar({
  timezone,
  onCaptured,
  personId,
  personName,
  placeholder = "Jake's interview is Friday…",
  className = '',
}: CaptureBarProps) {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const sendingRef = useRef(false);
  const inputId = useId();

  const ariaLabel = personName
    ? `Add a note about ${personName}`
    : 'Add a note';

  function resizeTextarea() {
    const element = textareaRef.current;
    if (!element) return;
    element.style.height = 'auto';
    element.style.height = `${Math.min(element.scrollHeight, 128)}px`;
  }

  async function submit() {
    const clean = text.replace(/\r\n/g, '\n').trim();
    if (!clean || sendingRef.current) return;

    sendingRef.current = true;
    setSending(true);
    setError(null);

    try {
      const response = await fetch('/api/capture', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: clean,
          timezone,
          ...(personId ? { personId } : {}),
        }),
      });

      const payload: unknown = await response.json().catch(() => null);

      if (!response.ok) {
        const message =
          isRecord(payload) && typeof payload.error === 'string'
            ? payload.error
            : 'Could not save that note. Please try again.';
        setError(message);
        return;
      }

      if (
        !isRecord(payload) ||
        !Array.isArray(payload.captures) ||
        !isRecord(payload.undo)
      ) {
        setError('The server sent an unexpected answer. Please try again.');
        return;
      }

      setText('');
      if (textareaRef.current) {
        textareaRef.current.style.height = 'auto';
      }
      onCaptured(payload as unknown as CaptureResponse);
      window.requestAnimationFrame(() => textareaRef.current?.focus());
    } catch {
      setError('Could not reach the server. Check your connection and try again.');
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void submit();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (
      event.key === 'Enter' &&
      !event.shiftKey &&
      !event.nativeEvent.isComposing
    ) {
      event.preventDefault();
      void submit();
    }
  }

  return (
    <div className={className}>
      {error && (
        <div
          role="alert"
          className="mb-2 flex animate-fade-up items-start gap-2 rounded-2xl border border-danger/25 bg-surface px-4 py-2.5 text-sm leading-relaxed text-danger shadow-soft"
        >
          <span className="min-w-0 flex-1">{error}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            aria-label="Dismiss error"
            className="-mr-1 mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-danger transition hover:bg-danger/10"
          >
            <XIcon className="h-4 w-4" />
          </button>
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        aria-busy={sending}
        className="flex items-end gap-2 rounded-[26px] border border-line bg-surface p-2 pl-4 shadow-lift transition focus-within:border-accent/60 focus-within:ring-2 focus-within:ring-accent/15"
      >
        <label htmlFor={inputId} className="sr-only">
          {ariaLabel}
        </label>
        <textarea
          ref={textareaRef}
          id={inputId}
          rows={1}
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            resizeTextarea();
            if (error) setError(null);
          }}
          onKeyDown={handleKeyDown}
          readOnly={sending}
          maxLength={MAX_NOTE_LENGTH}
          placeholder={placeholder}
          enterKeyHint="send"
          autoComplete="off"
          spellCheck
          className="max-h-32 min-h-[2.5rem] flex-1 resize-none bg-transparent py-2 text-base leading-6 text-ink placeholder:text-muted/80 focus-visible:outline-none"
        />
        <button
          type="submit"
          disabled={sending || text.trim().length === 0}
          aria-label="Save note"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-accent text-on-accent shadow-soft transition hover:brightness-95 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {sending ? (
            <Spinner className="h-5 w-5" />
          ) : (
            <SendIcon className="h-5 w-5" />
          )}
        </button>
      </form>
    </div>
  );
}
