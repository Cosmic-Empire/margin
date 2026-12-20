interface LogoMarkProps {
  className?: string;
}

/** A thin vertical margin rule with a solid dot beside it. */
export function LogoMark({ className = 'h-7 w-7' }: LogoMarkProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 32 32"
      fill="none"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <line x1="10" y1="4" x2="10" y2="28" stroke="currentColor" strokeWidth="2" />
      <circle cx="21" cy="16" r="4.5" fill="currentColor" />
    </svg>
  );
}

interface LogoProps {
  className?: string;
  markClassName?: string;
  wordClassName?: string;
}

export function Logo({
  className = '',
  markClassName = 'h-6 w-6',
  wordClassName = 'text-lg',
}: LogoProps) {
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <LogoMark className={markClassName} />
      <span className={`font-semibold tracking-tight ${wordClassName}`}>
        Margin
      </span>
    </span>
  );
}
