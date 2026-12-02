// FitFit AI proxy — a Cloudflare Worker that forwards the app's requests
// to the Anthropic API, injecting the API key server-side so it never
// ships to browsers. Deploy steps: see worker/README.md.
//
// Env (Settings → Variables and Secrets on the Worker):
//   ANTHROPIC_API_KEY  (secret, required)  your sk-ant-… key
//   PROXY_TOKEN        (secret, optional but strongly recommended)
//                      shared token the app must send as `x-proxy-token`;
//                      without it, anyone with the URL can spend your quota
//   ALLOWED_ORIGINS    (text, optional)    comma-separated list of allowed
//                      page origins, e.g. "https://me.github.io"

const UPSTREAM = 'https://api.anthropic.com/v1/messages';
const ANTHROPIC_VERSION = '2023-06-01';

export function isAllowedOrigin(origin, allowedOrigins) {
  const list = (allowedOrigins || '').split(',').map(s => s.trim().replace(/\/$/, '')).filter(Boolean);
  if (!list.length) return true; // no allowlist configured → any origin
  return list.includes((origin || '').replace(/\/$/, ''));
}

export function corsHeaders(origin) {
  return {
    'Access-Control-Allow-Origin': origin || '*',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, x-proxy-token',
    'Access-Control-Max-Age': '86400',
    'Vary': 'Origin',
  };
}

function deny(status, message, origin) {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: { 'Content-Type': 'application/json', ...corsHeaders(origin) },
  });
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin');

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(origin) });
    }

    if (request.method !== 'POST') return deny(405, 'POST only', origin);

    const path = new URL(request.url).pathname;
    if (path !== '/v1/messages' && path !== '/') return deny(404, 'not found', origin);

    if (!isAllowedOrigin(origin, env.ALLOWED_ORIGINS)) {
      return deny(403, 'origin not allowed', origin);
    }
    if (env.PROXY_TOKEN && request.headers.get('x-proxy-token') !== env.PROXY_TOKEN) {
      return deny(401, 'bad proxy token', origin);
    }
    if (!env.ANTHROPIC_API_KEY) {
      return deny(500, 'ANTHROPIC_API_KEY secret not set on the Worker', origin);
    }

    const upstream = await fetch(UPSTREAM, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'anthropic-version': ANTHROPIC_VERSION,
        'x-api-key': env.ANTHROPIC_API_KEY,
      },
      body: request.body,
    });

    // Pass the Anthropic response through, adding CORS for the browser.
    const headers = new Headers(corsHeaders(origin));
    headers.set('Content-Type', upstream.headers.get('Content-Type') || 'application/json');
    return new Response(upstream.body, { status: upstream.status, headers });
  },
};
