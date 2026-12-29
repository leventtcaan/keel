/**
 * Links to screens whose place another one took (ADR-286, K-1591): from outside the app (a widget drawn by an earlier version, a link kept
 * somewhere) they open the new one. A link to a screen that is gone and has no such place opens Today (`+not-found`).
 */
export const OLD_LINKS: Readonly<Record<string, string>> = {
  '/call': '/weekly-update',
  '/check-in': '/weekly-update',
  '/ledger': '/progress',
};

/** The link as it came, or the new screen's with the same query. Only this app's own links: a path, or one under its scheme. */
export function currentLink(link: string): string {
  const [, route, query = ''] = /^(?:keel:\/{0,2})?(\/[^?#]*?)\/?(\?[^#]*)?$/.exec(link) ?? [];
  // Object.hasOwn: a link is text from outside, never a name of the object's own ("/constructor").
  return route !== undefined && Object.hasOwn(OLD_LINKS, route) ? `${OLD_LINKS[route]}${query}` : link;
}
