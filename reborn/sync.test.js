import { expect, it } from 'vitest';
import { demo, start } from './model';
import { portable, reconcile, baseline } from './sync';
import { syncRequest } from './syncServer';

it('exclui dados locais e mantém treinos distintos no mesmo instante sem duplicar no reenvio', () => {
  const a = demo();
  const x = {...a.history[0], demo:false};
  const y = {...x, seconds:x.seconds+1};
  const local = {...a, history:[x,...a.history], friends:[], session:start(0,[])};
  const cloud = {...a, history:[x,y]};
  const first = reconcile(local,cloud).data;
  expect(first.history).toHaveLength(2);
  expect(first.session).toBeNull();
  expect(first.friends).toBeUndefined();
  expect(reconcile(first,cloud).data).toEqual(first);
});

it('mescla edições independentes e exige escolha para alterações concorrentes ou exclusão', () => {
  const a = portable(demo());
  const m = {date:'2026-12-31',weight:80};
  const b = {...a,measurements:[m],templates:{0:start(0,[]).rows}};
  const c = {...a,goal:3};
  const result = reconcile(b,c,baseline(a));
  expect(result.pending).toBe(false);
  expect(result.data.goal).toBe(3);
  expect(result.data.measurements).toEqual([m]);
  expect(reconcile(b,c,baseline(b)).pending).toBe(true);
  const other = structuredClone(b);
  other.templates[0][0].kg++;
  other.measurements[0].weight++;
  expect(reconcile(b,other).conflicts).toHaveLength(2);
  const resolved = reconcile(b,other,null,{plan0:'cloud',[m.date]:'local'});
  expect(resolved.pending).toBe(false);
  expect(resolved.data.templates).toEqual(other.templates);
  expect(resolved.data.measurements).toEqual([m]);
});

it('isola contas e impede criação duplicada, troca de conta e gravação obsoleta', async () => {
  const files = new Map();
  const bucket = {
    get:key => files.get(key),
    put(key,body,{onlyIf}) {
      const old = files.get(key);
      if (onlyIf instanceof Headers ? old || onlyIf.get('If-None-Match') !== '*' :
        !old || onlyIf.etagMatches !== old.etag) return null;
      const file = {etag:crypto.randomUUID(), json:()=>JSON.parse(body)};
      files.set(key,file);
      return file;
    },
  };
  function call(user, input, origin='https://solo.test') {
    return syncRequest(new Request('https://solo.test/api/reborn-sync',{
      method:input?'PUT':'GET',body:JSON.stringify(input),
      headers:{origin,'Content-Type':'application/json','X-Solo-Client':'reborn','oai-authenticated-user-id':user},
    }),bucket);
  }
  expect((await call('')).status).toBe(401);
  const input = {owner:'a',etag:null,data:demo()};
  expect((await call('b',input)).status).toBe(403);
  expect((await call('a',input,'https://other.test')).status).toBe(403);
  expect((await call('a',{...input,etag:undefined})).status).toBe(400);
  const first = await (await call('a',input)).json();
  expect(first.etag).toBeTruthy();
  expect((await call('a',input)).status).toBe(409);
  expect((await (await call('b')).json()).data).toBeNull();
  input.etag = first.etag;
  expect((await call('a',input)).status).toBe(200);
  expect((await call('a',input)).status).toBe(409);
  expect((await (await call('a')).json()).data.history).toEqual([]);
});
