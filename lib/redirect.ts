/**
 * Only allows internal paths as a post-sign-in destination.
 */
export function safeNextPath(value: string | null | undefined): string {
  if (!value) return '/today';
  if (
    !value.startsWith('/') ||
    value.startsWith('//') ||
    value.includes('\\') ||
    /[\u0000-\u001f]/.test(value)
  ) {
    return '/today';
  }

  const pathOnly = value.split(/[?#]/)[0];
  if (
    pathOnly === '/login' ||
    pathOnly.startsWith('/login/') ||
    pathOnly === '/auth' ||
    pathOnly.startsWith('/auth/')
  ) {
    return '/today';
  }

  return value;
}
