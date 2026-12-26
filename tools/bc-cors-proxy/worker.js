// Locked-down CORS & HTTP Range proxy for BC public geospatial servers
// (LidarBC on nrs.objectstore.gov.bc.ca and DataBC WFS on openmaps.gov.bc.ca).
// Streams upstream bodies directly without buffering.

const ALLOWED_HOSTS = new Set([
  'nrs.objectstore.gov.bc.ca',
  'openmaps.gov.bc.ca',
]);

const ALLOWED_ORIGINS = new Set([
  'https://chromamaps.github.io',
]);

function allowedOrigin(origin) {
  if (!origin) return null;
  if (ALLOWED_ORIGINS.has(origin)) return origin;
  if (/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) return origin;
  return null;
}

function corsHeaders(origin) {
  const h = new Headers();
  if (origin) {
    h.set('Access-Control-Allow-Origin', origin);
    h.set('Vary', 'Origin');
  }
  h.set('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
  h.set('Access-Control-Allow-Headers', 'Range, If-Range, Content-Type');
  h.set('Access-Control-Expose-Headers', 'Accept-Ranges, Content-Length, Content-Range, Content-Type, ETag, Last-Modified');
  h.set('Access-Control-Max-Age', '86400');
  return h;
}

function allowedUpstream(raw) {
  let u;
  try { u = new URL(raw); } catch { return null; }
  if (u.protocol !== 'https:' || u.port || u.username || u.password || !ALLOWED_HOSTS.has(u.hostname)) return null;
  return u;
}

export default {
  async fetch(request) {
    const origin = allowedOrigin(request.headers.get('Origin'));
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(origin) });
    }
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response('Method Not Allowed', { status: 405, headers: corsHeaders(origin) });
    }

    const reqUrl = new URL(request.url);
    const target = reqUrl.searchParams.get('url');
    if (!target) {
      return new Response('Missing ?url= parameter', { status: 400, headers: corsHeaders(origin) });
    }

    let parsed = false;
    try { new URL(target); parsed = true; } catch {}
    if (!parsed) {
      return new Response('Invalid target URL', { status: 400, headers: corsHeaders(origin) });
    }

    let upstreamUrl = allowedUpstream(target);
    if (!upstreamUrl) {
      return new Response('Host not allowed', { status: 403, headers: corsHeaders(origin) });
    }

    const forwardHeaders = new Headers();
    for (const key of ['Range', 'If-Range', 'If-None-Match', 'If-Modified-Since', 'Accept']) {
      const val = request.headers.get(key);
      if (val) forwardHeaders.set(key, val);
    }

    let upstream;
    for (let hop = 0; hop <= 3; hop++) {
      upstream = await fetch(upstreamUrl.toString(), {
        method: request.method,
        headers: forwardHeaders,
        redirect: 'manual',
      });
      if (upstream.status < 300 || upstream.status >= 400) break;
      const loc = upstream.headers.get('Location');
      if (!loc) break;
      if (hop === 3) {
        return new Response('Too many redirects', { status: 502, headers: corsHeaders(origin) });
      }
      const nextUrl = allowedUpstream(new URL(loc, upstreamUrl).toString());
      if (!nextUrl) {
        return new Response('Redirect host not allowed', { status: 403, headers: corsHeaders(origin) });
      }
      upstreamUrl = nextUrl;
    }

    const headers = corsHeaders(origin);
    for (const key of ['Content-Type', 'Content-Length', 'Content-Range', 'Accept-Ranges', 'ETag', 'Last-Modified', 'Cache-Control']) {
      const val = upstream.headers.get(key);
      if (val) headers.set(key, val);
    }
    if (!headers.has('Cache-Control') && upstream.ok) {
      headers.set('Cache-Control', 'public, max-age=3600');
    }

    return new Response(upstream.body, {
      status: upstream.status,
      statusText: upstream.statusText,
      headers,
    });
  },
};
