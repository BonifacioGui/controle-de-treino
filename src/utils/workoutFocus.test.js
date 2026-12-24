import { describe, expect, it } from 'vitest';
import { createSessionExercise } from './sessionModel';
import { normalizeHistory } from './historyModel';
import { getExercisePerformance, suggestSet } from './performanceModel';
import { countLoadPrs, getLoadPrs, getMaxCompletedLoad } from './progressionUtils';

const name = 'Supino reto (halter)';
const plan = { name, loadMode: 'per_hand' };
const confirmed = { weight: 20, reps: 8, completed: true };
const historyOf = (exercise) => normalizeHistory([{
  workout_date: '2026-10-10', workout_name: 'A', exercises: [exercise],
}]);

describe('Referências no treino ativo', () => {
  it('preserva o recorde por halter ao normalizar histórico sem modo', () => {
    const history = historyOf({ name: 'Supino com halteres', sets: [confirmed] });
    expect(getExercisePerformance(history, name, plan).prRecord.canonicalLoad).toBe(40);
    expect(countLoadPrs([{ ...plan, sets: [{ ...confirmed, weight: 21 }] }], history)).toBe(1);
    expect(getMaxCompletedLoad(history[0].exercises, name, 'total')).toBe(0);
  });

  it('seleciona o modo por série, mesmo se a primeira tiver outro equipamento', () => {
    const history = historyOf({ name, sets: [
      { ...confirmed, weight: 90, loadMode: 'total' },
      { ...confirmed, loadMode: 'per_hand' },
      { ...confirmed, weight: 50, loadMode: 'per_hand', completed: false },
    ] });
    expect(getExercisePerformance(history, name, plan).prRecord.canonicalLoad).toBe(40);
    expect(getMaxCompletedLoad(history[0].exercises, name, 'per_hand')).toBe(40);
  });

  it('ignora exercícios pulados e não duplica PR por exercício e modo', () => {
    const history = historyOf({ ...plan, sets: [confirmed] });
    const current = { ...plan, sets: [{ ...confirmed, weight: 22 }] };
    expect(countLoadPrs([current, current], history)).toBe(1);
    expect(countLoadPrs([{ ...current, skipped: true }], history)).toBe(0);
    expect(countLoadPrs([current], [])).toBe(0);
  });

  it('sugere sem confirmar, copiar esforço ou alterar progresso', () => {
    const original = {};
    expect(suggestSet(original, { ...confirmed, rpe: 9 }, plan)).toEqual({ weight: 20, reps: 8 });
    expect(original).toEqual({});
    expect(suggestSet({ weight: 0 }, confirmed, plan)).toEqual({ weight: 0 });
    expect(suggestSet({}, { ...confirmed, completed: false }, plan)).toEqual({});
    expect(suggestSet({}, confirmed, { loadMode: 'per_side', barWeight: 15 })).toEqual({});
  });
});

it('sugere o modo na inclusão sem substituir escolhas explícitas', () => {
  expect(createSessionExercise(name).loadMode).toBe('per_hand');
  expect(createSessionExercise('Cadeira Extensora').loadMode).toBe('machine');
  expect(createSessionExercise({ name, loadMode: 'total' }).loadMode).toBe('total');
});

it('não transforma qualquer nome contendo leg em Leg Press', () => {
  const exercises = [{ name: 'Leg Curl', loadMode: 'machine', sets: [confirmed] }];
  expect(getMaxCompletedLoad(exercises, 'Leg Press', 'machine')).toBe(0);
});

it('identifica o exercício do recorde sem contar cada série como um PR', () => {
  const history = historyOf({ ...plan, sets: [confirmed] });
  const sets = [22, 24].map((weight) => ({ ...confirmed, weight }));
  expect(getLoadPrs([{ ...plan, sets }], history)).toEqual([{ name, mode: 'per_hand' }]);
  expect(getLoadPrs([{ ...plan, sets: [confirmed] }], history)).toEqual([]);
});
