import { syncRequest } from './syncServer';

// The private deployment bundles the Vite output into the Worker at build time.
const assets = /*__ASSETS__*/ {};
export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname;
    if (path === '/api/reborn-sync') return syncRequest(request, env.BUCKET);
    const entry = assets[path === '/' ? '/index.html' : path];
    if (!Array.isArray(entry)) return new Response('Not found', {status:404});
    const [type, body] = entry;
    return new Response(request.method === 'HEAD' ? null : Uint8Array.from(atob(body), (c) => c.charCodeAt(0)),
      {headers:{'Content-Type':type,'Cache-Control':path.startsWith('/assets/') ? 'private, max-age=31536000, immutable' : 'private, no-cache'}});
  },
};
