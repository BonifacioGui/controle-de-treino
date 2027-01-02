import 'fake-indexeddb/auto';
import { openDB } from 'idb';
import { it, expect, afterEach } from 'vitest';
import { connect } from './database';
import { decode, encode, key, previous, undo, damaged } from './backup';
import { demo, start, finish } from './model';

const handles = [];
afterEach(() => { for (const h of handles.splice(0)) h.close(); });
function fixture(raw = null) {
  const name = crypto.randomUUID();
  const items = new Map([[key, raw]]);
  const storage = {
    getItem(k) { return items.get(k) ?? null; },
    setItem(k, v) { items.set(k, v); },
  };
  const add = async (promise) => {
    const h = await promise;
    handles.push(h);
    return h;
  };
  return { storage, boot: () => add(connect(storage, name)), inspect: () => add(openDB(name)) };
}

function training() {
  const data = demo();
  const session = start(0, []);
  session.rows[0].done = true;
  session.rows[1].kg = '42,';
  return { ...data, name: 'Solo', session, measurements: [{date:'2026-12-29',weight:80}],
    templates: { 0: start(0, []).rows } };
}

it('migra dados e cópias apenas uma vez e mantém a origem anterior', async () => {
  const data = training();
  const raw = JSON.stringify(data);
  const { storage, boot, inspect } = fixture(raw);
  storage.setItem(previous,encode(demo()));
  const first = await boot();
  expect(first.data).toEqual(data);
  expect(decode(first.saved[previous]).data.measurements).toBeUndefined();
  const changed = { ...first.data, name: 'Novo nome' };
  await first.write(changed);
  expect(storage.getItem(key)).toBe(raw);
  expect((await boot()).data).toEqual(changed);
  const db = await inspect();
  expect(await db.count('workouts')).toBe(data.history.length);
  expect(await db.get('measurements','2026-12-29')).toEqual(data.measurements[0]);
  expect(await db.get('sessions','active')).toEqual(data.session);
});

it('serializa digitação rápida, conclusão e o ponto de recuperação', async () => {
  const data = training();
  const { boot } = fixture(JSON.stringify(data));
  const repo = await boot();
  const states = ['4','42','42,5'].map((kg) => {
    const session = structuredClone(data.session);
    session.rows[1].kg = kg;
    return {...data,session};
  });
  const completed = finish(states[2],Date.now()+100);
  await Promise.all([...states,completed].map((state) => repo.write(state)));
  const loaded = await boot();
  expect(loaded.data).toEqual(completed);
  expect(decode(loaded.saved[previous]).data.session.rows[1].kg).toBe('42,5');
  expect(loaded.revision).toBe(5);
});

it('impede duas abas de confirmar a mesma revisão', async () => {
  const { boot } = fixture();
  const [a,b] = await Promise.all([boot(),boot()]);
  const results = await Promise.allSettled([a.write({...a.data,name:'A'}),b.write({...b.data,name:'B'})]);
  expect(results.filter((r)=>r.status==='fulfilled')).toHaveLength(1);
  expect(results.find((r)=>r.status==='rejected').reason.message).toMatch(/Outra aba/);
  expect((await boot()).revision).toBe(2);
});

it('reverte todos os compartimentos se a transação falhar', async () => {
  const state = training();
  const { boot, inspect } = fixture(JSON.stringify(state));
  const repo = await boot();
  const db = await inspect();
  const old = await db.getAll('outbox');
  const invalid = { ...state, history: [], session: { ...state.session, bad: () => 1 } };
  await expect(repo.write(invalid)).rejects.toThrow();
  expect((await boot()).data).toEqual(state);
  expect(await db.getAll('outbox')).toEqual(old);
  expect(await db.count('copies')).toBe(0);
});

it('não coloca exemplos ou rascunhos na fila e agrupa alterações por área', async () => {
  const { boot, inspect } = fixture();
  const repo = await boot();
  const db = await inspect();
  const draft = {...repo.data, session:start(0,[])};
  await repo.write(draft);
  expect(await db.count('outbox')).toBe(0);
  for (const name of ['A','B','C']) await repo.write({...draft,name});
  const rows = await db.getAll('outbox');
  expect(rows).toEqual([{ scope:'profile', revision:5, time:expect.any(Number), status:'local-only' }]);
});

it('preserva o original ilegível, restaura e permite desfazer', async () => {
  const {boot} = fixture('{');
  const first = await boot();
  expect(first.recovery).toBe(true);
  await first.write(training(),true);
  const restored = await boot();
  expect(restored.saved[damaged]).toBe('{');
  await restored.write(demo(),true);
  const next = await boot();
  await next.write(decode(next.saved[undo]).data,true);
  expect((await boot()).data).toEqual(restored.data);
});

it('detecta perda de registros sem voltar silenciosamente aos dados anteriores', async () => {
  const { boot, inspect } = fixture(JSON.stringify(training()));
  await boot();
  const db = await inspect();
  await db.clear('workouts');
  expect((await boot()).recovery).toBe(true);
  await db.clear('meta');
  expect((await boot()).recovery).toBe(true);
});

it('acrescenta dois treinos no mesmo instante em ordem e sem duplicar a fila', async () => {
  const { boot, inspect } = fixture();
  const repo = await boot();
  const time = Date.now();
  let data = repo.data;
  for (const id of [1, 2]) {
    const session = start(id, []);
    session.rows[0].done = true;
    data = finish({...data,session},time);
    await repo.write(data);
  }
  const db = await inspect();
  expect((await boot()).data.history.slice(0,2).map(x=>x.id)).toEqual([2,1]);
  expect((await db.get('outbox','workouts')).revision).toBe(3);
  expect(await db.count('workouts')).toBe(20);
});

it('recusa restauração inválida sem apagar os dados e sem bloquear nova tentativa', async () => {
  const {boot} = fixture();
  const repo = await boot();
  await expect(repo.write({history:[]},true)).rejects.toThrow();
  expect((await boot()).revision).toBe(1);
  await repo.write(training(),true);
  expect((await boot()).data.session.rows[1].kg).toBe('42,');
});

it('vincula a conta e salva a cópia anterior na mesma transação', async () => {
  const {boot,inspect} = fixture();
  const a = await boot();
  const b = await boot();
  const link = {owner:'a',base:{goal:5}};
  await a.write({...a.data,goal:5},true,link);
  expect(await a.review('a')).toEqual(link.base);
  expect(await (await inspect()).count('outbox')).toBe(0);
  await expect(b.review('a')).rejects.toThrow(/aba/);
  await expect(a.review('b')).rejects.toThrow(/conta/);
  await a.write(decode(a.saved[undo]).data,true);
  expect(await a.review('a')).toBeUndefined();
  await expect(a.review('b')).rejects.toThrow(/conta/);
  await a.write(training());
  await expect(a.review('a')).rejects.toThrow(/treino/);
});
