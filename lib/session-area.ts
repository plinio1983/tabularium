export type SessionArea = 'app' | 'admin';

export const sessionCookies = {
  app: {name: 'tabularium_session', path: '/'},
  admin: {name: 'tabularium_admin_session', path: '/admin'}
} as const;

export function isAdminPath(path: string) {
  return path === '/admin' || path.startsWith('/admin/');
}

export function loginDestination(next: string | undefined, area: SessionArea) {
  const fallback = area === 'admin' ? '/admin' : '/';
  if (!next?.startsWith('/') || next.startsWith('//') || next.includes('\\') || /[\r\n\t]/.test(next)) return fallback;
  const url = new URL(next, 'https://local.invalid');
  if (url.origin !== 'https://local.invalid' || url.pathname.startsWith('//') ||
      isAdminPath(url.pathname) !== (area === 'admin') ||
      ['/admin/login', '/admin/setup', '/login', '/logout'].includes(url.pathname)) return fallback;
  url.searchParams.delete('_rsc');
  url.searchParams.delete('__flight__');
  return url.pathname + url.search;
}
