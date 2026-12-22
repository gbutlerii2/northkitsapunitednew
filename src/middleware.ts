import { defineMiddleware } from 'astro:middleware';
import { readSession, SESSION_COOKIE } from './lib/auth';
import { applyImageInfo, CACHE_TAG, getImageInfo } from './lib/content';

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

function setHeader(res: Response, name: string, value: string) {
  try {
    res.headers.set(name, value);
  } catch {
    /* some responses (e.g. redirects) have read-only headers */
  }
}

// Same as public/_headers. Netlify adds those to every response, but Cloudflare only
// adds them to static files, so pages get them here.
const SECURITY_HEADERS: Record<string, string> = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'SAMEORIGIN',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
};

async function withImageInfo(res: Response, origin: string): Promise<Response> {
  let info;
  try {
    info = await getImageInfo();
  } catch {
    return res; // storage unreachable: show the page as built
  }
  if (!Object.keys(info).length) return res;
  const html = applyImageInfo(await res.text(), info, origin);
  const headers = new Headers(res.headers);
  headers.delete('content-length');
  return new Response(html, { status: res.status, statusText: res.statusText, headers });
}

export const onRequest = defineMiddleware(async (ctx, next) => {
  const { pathname } = ctx.url;
  const method = ctx.request.method.toUpperCase();
  const isAdminApi = pathname.startsWith('/api/admin/');
  const isFormApi = pathname.startsWith('/api/forms/');
  const isAdminPage = pathname === '/admin-panel' || pathname.startsWith('/admin-panel/');
  const isUpload = pathname.startsWith('/uploads/');

  const cookie = ctx.cookies.get(SESSION_COOKIE)?.value;
  const session = cookie && !isUpload ? await readSession(cookie) : null;
  ctx.locals.admin = session ? { email: session.email } : null;

  if (isAdminApi || isFormApi) {
    // Block cross-site requests to the admin and form APIs.
    if (method !== 'GET' && method !== 'HEAD') {
      const origin = ctx.request.headers.get('origin');
      let sameHost = false;
      try {
        sameHost = !!origin && new URL(origin).host === ctx.url.host;
      } catch {
        sameHost = false;
      }
      if (!sameHost) return json(403, { error: 'Cross-site request blocked.' });
    }
    if (isAdminApi && !session && pathname !== '/api/admin/login') return json(401, { error: 'Please log in again.' });
  }

  if (isAdminPage && !session && pathname !== '/admin-panel' && pathname !== '/admin-panel/') {
    return ctx.redirect('/admin-panel?next=' + encodeURIComponent(pathname + ctx.url.search), 302);
  }

  let res = await next();
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) setHeader(res, name, value);

  if (isAdminApi || isAdminPage || isFormApi) {
    setHeader(res, 'Cache-Control', 'private, no-store');
    setHeader(res, 'X-Robots-Tag', 'noindex, nofollow');
    return res;
  }

  // Cloudflare stage, PR previews and the Worker's own workers.dev address are test copies:
  // keep them out of search engines. Only the real domain gets indexed.
  if (ctx.url.hostname.endsWith('.workers.dev')) setHeader(res, 'X-Robots-Tag', 'noindex, nofollow');

  const type = res.headers.get('content-type') || '';
  if (type.includes('text/html') && method === 'GET' && res.status === 200) {
    // Admin > Images: put each picture's saved description (alt) and title on every page that shows it.
    res = await withImageInfo(res, ctx.url.origin);
  }
  if (type.includes('text/html')) {
    // Header scripts sit before <meta charset>, so say UTF-8 in the header too.
    if (!/charset=/i.test(type)) setHeader(res, 'Content-Type', 'text/html; charset=utf-8');
    // Logged-in editors and visitors get separate cache entries.
    setHeader(res, 'Netlify-Vary', `cookie=${SESSION_COOKIE}`);
    if (session) {
      setHeader(res, 'Cache-Control', 'private, no-store');
    } else if (method === 'GET' && res.status === 200 && !res.headers.has('Netlify-CDN-Cache-Control')) {
      // Browsers always re-check; Netlify's CDN keeps a copy until an edit purges it.
      setHeader(res, 'Cache-Control', 'public, max-age=0, must-revalidate');
      setHeader(res, 'Netlify-CDN-Cache-Control', 'public, durable, s-maxage=3600, stale-while-revalidate=86400');
      setHeader(res, 'Netlify-Cache-Tag', CACHE_TAG);
    }
  }
  return res;
});
