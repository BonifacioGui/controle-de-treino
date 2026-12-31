import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { it, expect } from 'vitest';
import { byExercise, exercises, alternatives, searchExercises } from './catalog';
import { exerciseId, plans, progress, start, finish } from './model';
import { countByGroup, journey, muscles } from './ascent';
import { replaceMove } from './replacement';
import { ExerciseLibrary, MoveGuide } from './ExerciseLibrary';

const alt = 'catalog:supino_reto_halter';
const base = () => start(2, []).rows;
it('oferece 300 identificadores distintos e guias completos', () => {
  expect(byExercise.size).toBe(300);
  for (const x of exercises) {
    expect(exerciseId({name:x.name})).toBe(x.id);
    expect(x.guide.execution).toBeTruthy();
    expect(x.guide.errors).toHaveLength(3);
    expect(x.guide.family).toBeTruthy();
  }
});
it('mantém os IDs e músculos de todas as fichas já salvas', () => {
  for (const [name,,,id] of plans.flatMap((p) => p.moves)) {
    expect(exerciseId({name})).toBe(id);
    expect(byExercise.get(id)?.region).toBe(muscles[name]);
  }
  expect(exerciseId({name:'Pullover'})).toBe('catalog:pullover');
  expect(exerciseId({name:'Pulldown'})).toBe('pullover');
  expect(exerciseId({name:'lat pulldown'})).toBe('lat-pull');
});
it('combina filtros, acentos e apelidos sem usar busca aproximada para PRs', () => {
  expect(searchExercises('dumbbell bench press','Peito','Halteres').map(x=>x.id)).toContain(alt);
  expect(searchExercises('triceps', 'Pernas')).toHaveLength(0);
  expect(searchExercises('pÉlViCa').length).toBeGreaterThan(1);
  expect(exerciseId({name:'supino especial'})).toBe('legacy:supino especial');
});
it('restringe variações à família do exercício e impede duplicações', () => {
  const rows = base();
  expect(alternatives('bench',rows.map(exerciseId)).some(x=>x.id===alt)).toBe(true);
  for (const id of ['incline-bench','squat','fly','bench','unknown'])
    expect(replaceMove(rows,0,id,[],10)).toBe(rows);
  rows[1].done = true;
  expect(replaceMove(rows,0,alt,[],10)).toBe(rows);
});
it('não transfere cargas e só recupera séries da variação correta', () => {
  const rows = base();
  const prior = {at:1, rows:[{...rows[0], exerciseId:alt,kg:26,reps:9,done:true}]};
  const history = [prior, {...prior, at:3, demo:true, rows:[{...prior.rows[0],kg:999}]}];
  const changed = replaceMove(rows,0,alt,history,4);
  expect(changed[0]).toMatchObject({exerciseId:alt,kg:26,reps:9,done:false});
  expect(changed[1]).toMatchObject({kg:'',reps:''});
  expect(changed[3]).toBe(rows[3]);
  expect(rows[0].exerciseId).toBe('bench');
  expect(replaceMove(rows,0,alt,history,1)[0].kg).toBe('');
});
it('conclui o plano alterado, mantém o mapa e separa os recordes', () => {
  let state={history:[]};
  for (const [at,kg] of [[1,30],[2,40],[3,42]]) {
    const session=start(2,[]);
    if (at>1) session.rows=replaceMove(session.rows,0,alt,[],at);
    session.rows.forEach(r=>{
      r.done=true;
      if (r.index===0) Object.assign(r,{kg,reps:8});
    });
    state=finish({...state,session},at);
  }
  const [latest,first] = state.history;
  const game=journey(state.history,3,new Date(4));
  expect(progress(first).complete).toBe(true);
  expect(countByGroup([latest]).Peito).toHaveLength(9);
  expect(game.log.get(first).prs).toHaveLength(0);
  expect(game.log.get(latest).prs).toMatchObject([{id:alt,from:40,to:42}]);
});
it('apresenta a busca e restringe a troca na interface após uma série', () => {
  const rows=base();
  const html=()=>renderToStaticMarkup(<MoveGuide rows={rows} index={0} history={[]} />);
  expect(html()).toContain('substituições');
  rows[0].done=true;
  expect(html()).not.toContain('substituições');
  expect(renderToStaticMarkup(<ExerciseLibrary history={[]} />)).toContain('300 de 300');
});
