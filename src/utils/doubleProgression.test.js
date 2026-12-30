import { describe, expect, it } from 'vitest';
import { canApplyGoal, goalDraft, changeGoal, canUndoGoal } from './doubleProgression';
import { trainingInsight } from './performanceModel';
import { getCanonicalLoad } from './loadModel';
import { calculateCompletedVolume } from './sessionModel';

const plan = {name:'Supino',loadMode:'total',sets:'3×8–10'};
const row = (reps, extra = {}, exercise = plan) => ({
  ...exercise, sets:reps.map(n => ({ weight:40, reps:n, completed:true, ...extra })),
});
const full = row([10,10,10]);

describe('Progressão dupla', () => {
  it('acrescenta uma única repetição e preserva os registros anteriores', () => {
    const last = row([10,9,8]);
    const {goal} = trainingInsight([last], plan);
    expect(goal).toMatchObject({kind:'reps',reps:[10,9,9],index:2,weight:40});
    expect(last.sets[2].reps).toBe(8);
    const draft = goalDraft(goal);
    expect(draft.every(set => !set.completed)).toBe(true);
    expect(calculateCompletedVolume(draft, plan)).toBe(0);
  });
  it('exige duas metas e uma nova carga explícita sem fixar o incremento', () => {
    expect(trainingInsight([full],plan).goal).toBeNull();
    const {goal} = trainingInsight([full,full],plan);
    expect(goal.kind).toBe('load');
    for (const input of ['', 'a', '0', '40', '-2', '39,9']) expect(goalDraft(goal,input)).toBeNull();
    expect(goalDraft(goal,'42,5')).toEqual(Array(3).fill({weight:42.5,reps:8,completed:false}));
  });
  it('preserva séries alteradas, puladas ou concluídas', () => {
    const {goal} = trainingInsight([full,full],plan);
    expect(canApplyGoal(goal,{},3)).toBe(true);
    for (const current of [{skipped:true},{sets:[{weight:0}]},{sets:[{completed:true}]},{sets:[{reps:''}]}])
      expect(canApplyGoal(goal,current,3)).toBe(false);
    expect(canApplyGoal(goal,{},4)).toBe(false);
  });
  it('não sugere com esforço alto, série incompleta, carga variável ou abaixo da faixa', () => {
    for (const extra of [{rpe:9},{completed:false},{technique:'drop'},{weight:35}]) {
      const last = row([10,9,8]);
      Object.assign(last.sets[1],extra);
      expect(trainingInsight([last,full],plan).goal).toBeNull();
    }
    expect(trainingInsight([row([9,9,7])],plan).goal).toBeNull();
  });
  it('preserva carga por halter e recusa troca de barra', () => {
    const hand = {...plan,loadMode:'per_hand'};
    const last = row([10,10,10],{},hand);
    const {goal} = trainingInsight([last,last],hand);
    expect(getCanonicalLoad(goalDraft(goal,41)[0],hand)).toBe(82);
    const side = {...plan,loadMode:'per_side',barWeight:15};
    expect(trainingInsight([row([10,9,9],{barWeight:20},side)],side).goal).toBeNull();
  });
  it('não inventa metas para modalidades incompatíveis', () => {
    for (const loadMode of ['bodyweight','assisted','reps_only']) {
      const exercise = {...plan,loadMode};
      expect(trainingInsight([row([10,9,9],{},exercise)],exercise).goal).toBeNull();
    }
  });
});

it('desfaz a meta inteira e preserva ajustes manuais e séries confirmadas', () => {
  const initial = { a:{actualSets:'3',swappedName:'Supino'} };
  const rows = goalDraft(trainingInsight([full,full],plan).goal,'42');
  const progress = changeGoal(initial,'a',rows);
  expect(changeGoal(progress,'a',null)).toEqual(initial);
  expect(canUndoGoal(JSON.parse(JSON.stringify(progress.a)))).toBe(true);
  for (const patch of [{completed:true},{reps:7},{weight:41}]) {
    const edited = structuredClone(progress);
    edited.a.sets = [{...rows[0],...patch}, ...rows.slice(1)];
    expect(changeGoal(edited,'a',null)).toBe(edited);
    expect(changeGoal(edited,'a',rows)).toBe(edited);
  }
});

it('não ignora uma tentativa recente sem séries válidas para recomendar aumento', () => {
  const incomplete = row([10,10,10],{completed:false});
  expect(trainingInsight([incomplete,full,full],plan).goal).toBeNull();
  expect(trainingInsight([full,incomplete,full],plan).goal).toBeNull();
});
