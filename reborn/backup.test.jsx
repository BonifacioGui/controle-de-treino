import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { it, expect } from 'vitest';
import { demo, finish, start } from './model';
import { checkpointNeeded, commit, decode, encode, key, openStore, previous, undo } from './backup';
import { Recovery } from './Recovery';
import { prepareSession } from './progression';

function storage(raw = null) {
  const items = new Map([[key, raw]]);
  return {
    removeItem(k) { items.delete(k); },
    getItem(k) { return items.get(k) ?? null; },
    setItem(k, value) {
      if (this.full === k) throw new DOMException('Sem espaço', 'QuotaExceededError');
      items.set(k, value);
    },
  };
}
function sample() {
  const data = demo();
  const goals = { 'lat-pull': { min: 8, max: 12, step: 1.25 } };
  const rows = start(0, []).rows;
  const session = prepareSession(0, [], rows, goals);
  session.rows[0].done = true;
  session.rows[1].kg = '41,';
  session.rows[2].reps = '';
  return { ...data, name: 'Atleta', session, templates: {0:rows}, goals:{0:goals},
    measurements:[{date:'2026-12-31',weight:78.5}], friends:[{week:'2026/12/28',alias:'A',days:2}] };
}
it('abre JSON antigo e backup versionado mantendo rascunhos e medidas', () => {
  const state = sample();
  expect(decode(JSON.stringify(state)).data).toEqual(state);
  expect(decode(encode(state,123))).toEqual({data:state, at:123});
});
it('mantém a sessão exata ao recarregar e permite recuperar antes de finalizar', () => {
  const current = sample();
  const db = storage();
  const raw = commit(db,null,current);
  const loaded = openStore(db).data;
  expect(loaded).toEqual(current);
  const done = finish(loaded, loaded.session.start+9500);
  commit(db,raw,done,{checkpoint:checkpointNeeded(loaded,done)});
  expect(openStore(db).data).toEqual(done);
  expect(decode(db.getItem(previous)).data).toEqual(current);
});
it('ignora mudanças de foco e cria um ponto ao marcar a série ou descartar', () => {
  const x = sample();
  const y = structuredClone(x.session);
  expect(checkpointNeeded(x,{...x,session:y})).toBeFalsy();
  y.rows[0].done = false;
  expect(checkpointNeeded(x,{...x,session:y})).toBeTruthy();
  expect(checkpointNeeded(x,{...x,session:null})).toBeTruthy();
});
it('não inicia demonstração sobre dados corrompidos ou cópia recuperável', () => {
  const db = storage('{');
  expect(openStore(db)).toEqual({raw:'{',recovery:true});
  expect(db.getItem(key)).toBe('{');
  commit(db,'{',sample(),{restore:true});
  expect(db.getItem(key+'.unreadable')).toBe('{');
  db.setItem(previous,encode(sample()));
  db.setItem(key,null);
  expect(openStore(db).recovery).toBe(true);
});
it('a versão anterior à importação sobrevive a novos checkpoints e pode ser restaurada', () => {
  const old = sample();
  const db = storage(JSON.stringify(old));
  const raw = commit(db,db.getItem(key),demo(),{restore:true});
  const next = commit(db,raw,{...demo(),name:'B'},{checkpoint:true});
  const copy = decode(db.getItem(undo)).data;
  expect(copy).toEqual(old);
  commit(db,next,copy,{restore:true});
  expect(openStore(db).data).toEqual(old);
  expect(decode(db.getItem(undo)).data.name).toBe('B');
});
it.each([undo, key])('mantém o original quando falta espaço ao gravar %s', (full) => {
  const raw = JSON.stringify(sample());
  const db = storage(raw);
  db.full = full;
  expect(() => commit(db,raw,demo(),{restore:true})).toThrow();
  expect(db.getItem(key)).toBe(raw);
});
it('impede que uma aba desatualizada substitua um treino novo', () => {
  const db = storage();
  const a = openStore(db);
  const raw = commit(db,null,sample());
  expect(() => commit(db,a.raw,demo(),{restore:true})).toThrow(/outra aba/);
  expect(db.getItem(key)).toBe(raw);
  expect(db.getItem(undo)).toBeNull();
});
it('recusa versão desconhecida, arquivo alheio e listas inconsistentes', () => {
  const x = sample();
  for (const patch of [
    {id:99}, {history:[{}]}, {templates:{0:[]}}, {measurements:[{date:'2026-02-31',weight:55}]},
    {session:{...x.session,index:77}}, {session:{...x.session,rows:x.session.rows.slice(1)}},
    {history:[{...x.history[0],rows:[x.history[0].rows[0],x.history[0].rows[0]]}]},
    {name:{}}, {goals:{0:{'lat-pull':{min:12,max:8,step:1}}}},
  ]) expect(() => decode(encode({...x,...patch}))).toThrow();
  for (const raw of ['{', '{}', 'null', '{"version":2}', '{"format":"outro"}'])
    expect(() => decode(raw)).toThrow();
});
it('explica o treino pendente e oferece exportação também na recuperação', () => {
  const html=renderToStaticMarkup(<Recovery data={sample()} />);
  expect(html).toContain('Em andamento');
  expect(html).toContain('Baixar backup JSON');
  expect(renderToStaticMarkup(<Recovery raw="{" />)).toContain('Baixar conteúdo original');
});

it('não perde a cópia de desfazer se a segunda gravação falhar', () => {
  const raw = JSON.stringify(sample());
  const db = storage(raw);
  const earlier = encode(demo());
  db.setItem(undo, earlier);
  db.full = key;
  expect(() => commit(db,raw,demo(),{restore:true})).toThrow(/Sem espaço/);
  expect(db.getItem(undo)).toBe(earlier);
  expect(db.getItem(key)).toBe(raw);
});
it('recusa um arquivo inválido antes de alterar os pontos de recuperação', () => {
  const raw = JSON.stringify(demo());
  const db = storage(raw);
  expect(() => commit(db,raw,{history:[]},{restore:true})).toThrow();
  expect(db.getItem(key)).toBe(raw);
  expect(db.getItem(undo)).toBeNull();
});
