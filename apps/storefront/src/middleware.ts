import { defineMiddleware } from 'astro:middleware';
import { siteStatus, teamBypass } from './lib/site-status';

// Files, the API proxy and the maintenance page itself are never held back.
const passThrough = /^\/(api|sanctum|_astro|_image|brand)\/|\.[a-z0-9]+$/i;

/**
 * Maintenance (switched from the back office): every page shows the maintenance page with a 503, at the same address,
 * except to signed-in team members who keep seeing the site. If the API cannot be reached the site is not closed:
 * each page shows its own server error page.
 */
export const onRequest = defineMiddleware(async (ctx, next) => {
  const path = ctx.url.pathname;
  if (passThrough.test(path) || /^\/(fr|en)\/maintenance\/?$/.test(path)) return next();
  const locale = path.startsWith('/en') ? 'en' : 'fr';
  const status = await siteStatus(locale);
  if (!status?.maintenance) return next();
  const cookie = ctx.request.headers.get('cookie');
  if (cookie && (await teamBypass(locale, cookie, ctx.url.origin))) return next();
  return ctx.rewrite('/' + locale + '/maintenance');
});
