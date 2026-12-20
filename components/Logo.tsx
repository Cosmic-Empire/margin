interface LogoMarkProps {
  className?: string;
}

/**
 * A coral dot with a thin orbit ring around it.
 */
export function LogoMark({ className = 'h-8 w-8' }: LogoMarkProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 48 48"
      fill="none"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <ellipse
        cx="24"
        cy="24"
        rx="19"
        ry="10.5"
        transform="rotate(-28 24 24)"
        stroke="currentColor"
        strokeWidth="2.4"
      />
      <circle cx="24" cy="24" r="5.5" fill="currentColor" />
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
  markClassName = 'h-7 w-7',
  wordClassName = 'text-2xl',
}: LogoProps) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <LogoMark className={`${markClassName} text-accent`} />
      <span
        className={`font-display font-semibold tracking-tight text-ink ${wordClassName}`}
      >
        Orbit
      </span>
    </span>
  );
}
