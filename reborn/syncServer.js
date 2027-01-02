import { portable } from './sync';
import { limit } from './backup';

const reply = (body, status = 200) => Response.json(body, {
  status, headers:{ 'Cache-Control':'private, no-store', 'X-Content-Type-Options':'nosniff' },
});

// Only deploy behind the private Sites identity gateway. No browser-supplied owner key.
export async function syncRequest(request, bucket) {
  const user = request.headers.get('oai-authenticated-user-id');
  if (!user) return reply({},401);
  if (request.headers.get('X-Solo-Client') !== 'reborn') return reply({},403);
  const owner = encodeURIComponent(user);
  const key = 'reborn/v1/' + owner + '.json';
  if (request.method === 'GET') {
    const file = await bucket.get(key);
    const value = file ? await file.json() : null;
    return reply({ owner, email:request.headers.get('oai-authenticated-user-email'), etag:file?.etag ?? null,
      data:value?.data ?? null, saved:value?.saved ?? null });
  }
  if (request.method !== 'PUT') return reply({},405);
  if (request.headers.get('Origin') !== new URL(request.url).origin ||
      request.headers.get('Content-Type') !== 'application/json') return reply({},403);
  if (Number(request.headers.get('content-length')) > limit) return reply({},413);
  let input, data;
  try {
    const bytes = await request.arrayBuffer();
    if (bytes.byteLength > limit) return reply({},413);
    input = JSON.parse(new TextDecoder().decode(bytes));
    if (input.owner !== owner) return reply({},403);
    if (input.etag !== null && (typeof input.etag !== "string" || !/^[a-z0-9-]{1,128}$/i.test(input.etag))) return reply({},400);
    data = portable(input.data);
  } catch { return reply({},400); }
  const saved = Date.now();
  const onlyIf = input.etag === null ? new Headers({'If-None-Match':'*'}) : {etagMatches:input.etag};
  const file = await bucket.put(key,JSON.stringify({data,saved,nonce:crypto.randomUUID()}),{
    onlyIf, httpMetadata:{contentType:'application/json'},
  });
  return file ? reply({etag:file.etag,saved}) : reply({},409);
}
