/** Resolve the landing page above the current docs mount without using browser globals. */
export function docsLandingPath(baseHref: string | null | undefined): string {
  if (!baseHref || !/^\/(?:[\w.~%-]+\/?)*$/.test(baseHref) || baseHref.includes('//')) return '/';

  const segments = baseHref.split('/').filter(Boolean);
  if (segments.some((segment) => segment === '.' || segment === '..' || segment.includes('%')))
    return '/';

  const parent = segments.slice(0, -1).join('/');
  return parent ? '/' + parent + '/' : '/';
}
