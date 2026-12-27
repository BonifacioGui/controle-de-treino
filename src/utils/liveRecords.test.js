import { describe, expect, it } from 'vitest';
import { buildBenchmarks, evaluatePerformance, liveRecordTypes } from './achievementRules';
import { buildSessionExercises } from './sessionModel';

const exercise = (loadMode, fields) => ({
  name: 'Teste', loadMode, sets: [{ completed: true, reps: 8, ...fields }],
});

describe('recordes durante o treino', () => {
  it.each([
    ['total', { weight: 50 }, { weight: 55 }, 'Carga'],
    ['machine', { weight: 50 }, { weight: 50, reps: 10 }, 'Repetições'],
    ['assisted', { weight: 25 }, { weight: 20 }, 'Menor assistência'],
    ['duration', { duration: 30 }, { duration: 40 }, 'Tempo'],
    ['distance', { distance: 1 }, { distance: '1,5' }, 'Distância'],
    ['bodyweight', {}, { reps: 12 }, 'Repetições'],
  ])('mostra os mesmos critérios do resumo em %s e retira o PR ao desfazer', (mode, before, after, type) => {
    const history = [{ exercises: [exercise(mode, before)] }];
    const current = [exercise(mode, after)];
    const references = buildBenchmarks(history);
    const types = liveRecordTypes(current, references).get(0);
    expect(types).toContain(type);
    expect(types).toEqual(evaluatePerformance(current, history).records[0].types);
    current[0].sets[0].completed = false;
    expect(liveRecordTypes(current, references).size).toBe(0);
    current[0].sets[0].completed = true;
    expect(liveRecordTypes(current, references).get(0)).toEqual(types);
  });

  it('soma o volume sem duplicar o PR quando o exercício se repete', () => {
    const item = exercise('total', { weight: 50 });
    const refs = buildBenchmarks([{ exercises: [item] }]);
    expect([...liveRecordTypes([item, item], refs)]).toEqual([[1, ['Volume']]]);
    expect(liveRecordTypes([item], refs).size).toBe(0);
  });

  it('ignora sugestões, séries inválidas e modos incompatíveis', () => {
    const refs = buildBenchmarks([{ exercises: [exercise('total', { weight: 40 })] }]);
    const plan = { exercises: [{ name: 'Teste', loadMode: 'total', sets: '3x8' }] };
    const progress = { '2026-12-27-A-0': { sets: [
      { weight: 55, reps: 10, completed: false },
      { weight: 55, reps: 0, completed: true },
      { weight: 55, reps: 10, completed: true, loadMode: 'per_hand' },
    ] } };
    expect(liveRecordTypes(buildSessionExercises(plan, progress, '2026-12-27', 'A'), refs).size).toBe(0);
  });
});
