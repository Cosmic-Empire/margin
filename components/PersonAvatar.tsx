const AVATAR_COLORS = [
  '#A65643',
  '#547586',
  '#705F97',
  '#587B5D',
  '#8D6A3B',
  '#905874',
];

const SIZE_CLASSES = {
  sm: 'h-9 w-9 text-sm',
  md: 'h-11 w-11 text-base',
  lg: 'h-14 w-14 text-xl',
} as const;

type AvatarSize = keyof typeof SIZE_CLASSES;

/**
 * Picks one of six muted tones from the person's name. The same name always
 * gets the same color.
 */
export function avatarColorForName(name: string): string {
  let hash = 0;
  for (let index = 0; index < name.length; index += 1) {
    hash = (hash * 31 + name.charCodeAt(index)) >>> 0;
  }
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}

export function avatarInitial(name: string): string {
  const first = Array.from(name.trim())[0];
  return first ? first.toUpperCase() : '?';
}

interface PersonAvatarProps {
  name: string;
  size?: AvatarSize;
  className?: string;
}

export function PersonAvatar({
  name,
  size = 'md',
  className = '',
}: PersonAvatarProps) {
  return (
    <span
      aria-hidden="true"
      style={{ backgroundColor: avatarColorForName(name) }}
      className={`inline-flex shrink-0 select-none items-center justify-center rounded-full font-sans font-semibold leading-none text-white ${SIZE_CLASSES[size]} ${className}`}
    >
      {avatarInitial(name)}
    </span>
  );
}
