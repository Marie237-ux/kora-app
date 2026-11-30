import type { Locale } from './copy';

export type SiteStatus = { maintenance: boolean; message: string | null; until: string | null; bypass: boolean };

const base = () => import.meta.env.API_INTERNAL_URL || 'http://localhost:8000';
const cache = new Map<Locale, { at: number; value: SiteStatus }>();

async function read(locale: Locale, headers: Record<string, string> = {}): Promise<SiteStatus | null> {
  try {
    const r = await fetch(base() + '/api/v1/site/status', {
      headers: { Accept: 'application/json', 'X-Kora-Locale': locale, ...headers },
      cache: 'no-store',
      signal: AbortSignal.timeout(4000),
    });
    return r.ok ? ((await r.json()) as { data: SiteStatus }).data : null;
  } catch {
    return null;
  }
}

/** Public status, kept 10 s per language so pages do not each ask the API; null when the API does not answer. */
export async function siteStatus(locale: Locale): Promise<SiteStatus | null> {
  const hit = cache.get(locale);
  if (hit && Date.now() - hit.at < 10_000) return hit.value;
  const value = await read(locale);
  if (value) cache.set(locale, { at: Date.now(), value });
  return value ?? hit?.value ?? null;
}

/** During maintenance: is this visitor a signed-in team member? Asked with their own session cookie. */
export async function teamBypass(locale: Locale, cookie: string, origin: string): Promise<boolean> {
  return (await read(locale, { Cookie: cookie, Referer: origin + '/', Origin: origin }))?.bypass ?? false;
}
