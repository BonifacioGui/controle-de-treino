/* global assets */
const prefix = '/api/backups';
const privateHeaders = { 'Cache-Control':'no-store', 'Content-Type':'application/json', 'X-Content-Type-Options':'nosniff' };
const reply = (value,status=200) => Response.json(value,{ status,headers:privateHeaders });

export async function snapshots(request, bucket) {
  const user = request.headers.get('oai-authenticated-user-id');
  if (!user) return reply(null,401);
  const folder = 'private/' + encodeURIComponent(user) + '/';
  const url = new URL(request.url);
  const path = url.pathname;
  if (path === prefix && request.method === 'POST') {
    if (request.headers.get('Origin') !== url.origin || request.headers.get('Content-Type') !== 'application/json') return reply(null,403);
    const max = 20 * 1024 * 1024;
    const size = Number(request.headers.get('content-length'));
    if (!size || size > max) return reply(null,413);
    const raw = await request.text();
    let backup;
    try { backup = JSON.parse(raw); } catch { return reply(null,400); }
    if (backup?.version !== 4 || !Array.isArray(backup.data?.history) || !Array.isArray(backup.data?.bodyHistory) || !backup.data?.workoutPlan) return reply(null,400);
    const id = Date.now() + '-' + crypto.randomUUID();
    await bucket.put(folder + id,raw);
    return reply({id},201);
  }
  if (request.method !== 'GET') return reply(null,405);
  if (path === prefix) {
    const ids = [];
    let cursor;
    do {
      const page = await bucket.list({ prefix:folder, cursor });
      ids.push(...page.objects.map(obj => obj.key.slice(folder.length)));
      cursor = page.truncated ? page.cursor : null;
    } while (cursor);
    return reply(ids.sort().reverse());
  }
  const id = path.slice(prefix.length + 1);
  if (!/^\d{13}-[a-f0-9-]{36}$/.test(id)) return reply(null,404);
  const file = await bucket.get(folder + id);
  return file ? new Response(file.body,{headers:privateHeaders}) : reply(null,404);
}

export default {
  async fetch(request,env) {
    const path = new URL(request.url).pathname;
    if (path === prefix || path.startsWith(prefix + '/')) return snapshots(request,env.BUCKET);
    const asset = assets[path === '/' ? '/index.html' : path];
    if (!Array.isArray(asset)) return new Response('Não encontrado',{status:404});
    return new Response(Uint8Array.from(atob(asset[1]), c => c.charCodeAt(0)),{
      headers:{ 'Content-Type':asset[0], 'Cache-Control':'no-cache','X-Content-Type-Options':'nosniff' },
    });
  },
};
