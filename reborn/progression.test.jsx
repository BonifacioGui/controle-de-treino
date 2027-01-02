import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { start, finish } from './model';
import { parseGoal, prepareSession, suggest, applySuggestion } from './progression';
import { Guidance } from './Guidance';

const id = 'lat-pull';
const goals = { [id]: { min: 8, max: 12, step: 1.25 } };
const template = start(0, []).rows;
const begin = (history = [], rows = template) => prepareSession(0, history, rows, goals);
function entry(at, reps = [12, 12, 12], effort = 'reserve', kg = 40) {
  const session = begin();
  session.effort = { [id]: effort };
  session.rows.slice(0, reps.length).forEach((r, i) => Object.assign(r, { done: true, kg, reps: reps[i] }));
  return finish({ session, history: [] }, at).history[0];
}
const advice = (history) => suggest(history, begin(history), id);

it('aceita passo decimal e valida a faixa antes de salvar', () => {
  expect(parseGoal({min: '8', max: '12', step: '1,25'})).toEqual(goals[id]);
  for (const invalid of [{min: 12}, {min: 0}, {max: 5}, {step: '0'}, {step: '1.005'}, {max: '9.1'}])
    expect(parseGoal({...goals[id], ...invalid})).toBeNull();
});
it('só propõe um passo de carga após duas sessões com folga', () => {
  expect(advice([entry(1)]).kg).toBeUndefined();
  expect(advice([entry(1), entry(2)])).toMatchObject({kg:41.25, reps:[8,8,8]});
  expect(advice([entry(1), entry(2, undefined, 'reserve', 42)]).kg).toBeUndefined();
});
it('aumenta uma única repetição na primeira série com menos reps', () => {
  expect(advice([entry(1,[12,9,9])])).toMatchObject({kg:40, reps:[12,10,9]});
});
it('respeita esforço ausente, limite, treino parcial e séries abaixo da faixa', () => {
  for (const last of [entry(3,[12]), entry(3,undefined,'limit'), entry(3,undefined,null), entry(3,[7,9,10])])
    expect(advice([last, entry(2), entry(1)]).kg).toBeUndefined();
});
it('exclui exemplos, datas futuras, séries duplicadas e cargas variáveis', () => {
  const mixed = entry(2);
  mixed.rows[1].kg = 20;
  const duplicate = entry(2);
  duplicate.rows[2].n = 1;
  for (const other of [mixed, duplicate, {...entry(2), demo:true}, entry(Date.now()+100000)])
    expect(advice([entry(1), other]).kg).toBeUndefined();
});
it('sinaliza repetição do desempenho e bloqueia avanço em queda recorrente', () => {
  expect(advice([1,2,3,4].map(n=>entry(n,[10,10,10]))).reason).toContain('quatro sessões');
  const drop = advice([entry(1),entry(2,[11,11,11]),entry(3,[10,10,10])]);
  expect(drop.reason).toContain('caiu');
  expect(drop.kg).toBeUndefined();
});
it('não aplica sobre série concluída ou campo editado e não marca séries automaticamente', () => {
  const target = advice([entry(1), entry(2)]);
  const rows = begin().rows;
  const applied = applySuggestion(rows, id, target);
  expect(applied[0]).toMatchObject({kg:41.25, reps:8, done:false});
  expect(applied[3]).toBe(rows[3]);
  expect(rows[0].kg).toBe(40);
  for (const patch of [{done:true}, {kg:'40,5'}, {reps:''}]) {
    const manual = [{...rows[0], ...patch}, ...rows.slice(1)];
    expect(applySuggestion(manual, id, target)).toBe(manual);
  }
});
it('retoma o último resultado sem alterar a ficha ou ignorar uma edição posterior', () => {
  const history = JSON.parse(JSON.stringify([entry(1,[9,9,9],'reserve',41.25)]));
  expect(begin(history).rows[0]).toMatchObject({kg:41.25,reps:9});
  expect(template[0].kg).toBe(40);
  const edited = begin(history, template.map(r=>({...r,kg:35})));
  expect(edited.rows[0].kg).toBe(35);
  expect(suggest(history,edited,id).kg).toBeUndefined();
});
it('exibe a proposta antes do treino, o esforço ao concluir e nada sem meta', () => {
  const history = [entry(1), entry(2)];
  const render = (session) => renderToStaticMarkup(
    <Guidance session={session} history={history} id={id} change={vi.fn()} />
  );
  const session = begin(history);
  expect(render(session)).toContain('41,25 kg');
  session.rows.slice(0,3).forEach(r=>r.done=true);
  expect(render(session)).toContain('Com folga');
  expect(render(start(0, []))).toBe('');
});
it('não sugere uma série acima do teto nem substitui uma ficha com cargas variadas', () => {
  expect(advice([entry(1,[14,10,9])]).kg).toBeUndefined();
  const pyramid = template.map((r, i) => i === 0 ? {...r, kg: 30} : r);
  const history = [entry(1)];
  history[0].goals = begin([], pyramid).goals;
  expect(begin(history, pyramid).rows[0].kg).toBe(30);
});
it('respeita edições e permite desfazer após reabrir o treino antes da primeira série', () => {
  const history = [entry(1), entry(2)];
  const session = begin(history);
  session.beforeSuggestion = { [id]: session.rows.slice(0,3) };
  session.rows = applySuggestion(session.rows, id, advice(history));
  const render = () => renderToStaticMarkup(
    <Guidance session={JSON.parse(JSON.stringify(session))} history={history} id={id} change={vi.fn()} />
  );
  expect(render()).toContain('Desfazer sugestão');
  session.edited = { [id]: true };
  expect(render()).toBe('');
});

it('reinicia a comparação depois de alterar faixa, passo ou ficha', () => {
  for (const edit of [{min:7},{step:5},{baseline:'antiga'}]) {
    const older = entry(1);
    Object.assign(older.goals[id],edit);
    expect(advice([older,entry(2)]).kg).toBeUndefined();
    expect(advice([older,entry(2,[11,11,11]),entry(3,[10,10,10])]).reason).not.toContain('caiu');
    expect(begin([older]).rows[0].reps).toBe(10);
  }
});
it('não ignora um exercício planejado e pulado entre duas sessões completas', () => {
  const skipped = entry(2);
  skipped.rows = [{...template[3],done:true}];
  expect(advice([entry(1),skipped,entry(3)]).kg).toBeUndefined();
  expect(advice([entry(1),skipped]).reason).toContain('pulado');
});
it('avalia o total mesmo com repetições redistribuídas e respeita mudanças de esforço', () => {
  const history = [1,2,3,4].map(n => entry(n,n%2 ? [10,9,11] : [11,10,9],'limit'));
  expect(advice(history).reason).toContain('30 reps');
  expect(advice(history).kg).toBeUndefined();
  history[3].effort[id] = 'reserve';
  expect(advice(history).reason).not.toContain('quatro');
});
it('não usa registros simultâneos como confirmação independente', () => {
  expect(advice([entry(1),entry(1)]).kg).toBeUndefined();
});
