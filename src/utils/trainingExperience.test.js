import { lastTrainingByGroup } from "./muscleVolumeModel";
import { evaluatePerformance } from "./achievementRules";
import { restAfterSet } from "./setTechnique";
import { normalizeWorkoutSet } from "./historyModel";
import { getExercisePerformance } from "./performanceModel";
import { describe, expect, it } from 'vitest';
import { CATALOG, renameExercise } from '../data/exerciseCatalog';
import { suggestedAlternatives } from '../data/exerciseInstructions';
import { getVisibleHistory, readHistoryPages, retryDelay } from './historySync';
import { trainingInsight } from './performanceModel';
import { readBackupPlan, appendRecoveredPlan } from './planRestore';
import { eligibleQuests } from './questSystem';
import { getSessionProgress, buildSessionExercises, moveSessionExercise, sessionOrder } from './sessionModel';

const plan = { name: 'Supino Reto (Barra)', sets: '2x8-10', loadMode: 'total', exerciseId: 'supino_reto_barra' };
const session = (reps, weight = 40, rpe = 7) => ({
  ...plan, sets: Array.from({ length: 2 }, () => ({ reps, weight, rpe, completed: true })),
});

describe('treino e ficha', () => {
  it('só sugere progressão com duas sessões completas e comparáveis', () => {
    const hit = session(10);
    expect(trainingInsight([hit, hit], plan).hint).toContain('aumento');
    for (const prior of [session(9), session(10, 50), session(10, 40, 9), { ...hit, sets: hit.sets.slice(1) }]) {
      expect(trainingInsight([hit, prior], plan).hint).toBe('');
    }
    expect(trainingInsight([hit, session(8)], plan).comparison).toBe('+2 rep.');
    expect(trainingInsight(Array(4).fill(session(8)), plan).hint).toContain('quatro');
  });
  it('não herda o recorde de um exercício renomeado', () => {
    expect(renameExercise(plan, 'Personalizado').exerciseId).toBeUndefined();
    expect(renameExercise(plan, 'Supino Reto (Halter)').loadMode).toBe('per_hand');
  });
  it('não sugere exercícios de outro movimento ou já escolhidos', () => {
    expect(new Set(CATALOG.map(item => item.id)).size).toBe(CATALOG.length);
    const suggestions = suggestedAlternatives(plan.name, ['Supino Inclinado (Barra)']);
    expect(suggestions.length).toBeGreaterThan(0);
    expect(suggestions.every(item => item.name.startsWith('Supino') && item.id !== plan.exerciseId && item.id !== 'supino_inclinado_barra')).toBe(true);
    expect(suggestedAlternatives('Desconhecido')).toEqual([]);
  });
  it('mantém a carga no exercício de origem ao mover e acrescentar exercícios', () => {
    const before = { exercises: [plan, { ...plan, name: 'Teste' }] };
    const after = moveSessionExercise(before, 0, 1);
    expect(sessionOrder(after)).toEqual([1, 0]);
    expect(sessionOrder({ ...after, exercises: [...after.exercises, plan] })).toEqual([1, 0, 2]);
    const result = buildSessionExercises(after, { 'data-A-0': session(10) }, 'data', 'A');
    expect(result[0].sets[0].weight).toBe(40);
    expect(result[1].sets).toHaveLength(0);
    expect(sessionOrder(before)).toEqual([0, 1]);
  });
  it('restaura uma cópia da ficha sem alterar o original ou importar XP', () => {
    const backup = JSON.stringify({ version: 4, data: { workoutPlan: { A: { exercises: [plan] } }, history: [{ earnedXp: 200 }] } });
    const current = { A: { exercises: [] } };
    const merged = appendRecoveredPlan(current, readBackupPlan(backup));
    expect(merged.A).toBe(current.A);
    expect(merged['A (2)'].exercises[0].name).toBe(plan.name);
    expect(merged.history).toBeUndefined();
    expect(() => readBackupPlan('{}')).toThrow();
    expect(() => readBackupPlan('{"version":4,"data":{"workoutPlan":{"__proto__":{"exercises":[]}}}}')).toThrow();
  });
  it('não oferece missão de tonelagem ou de PR na estreia sem carga', () => {
    const types = eligibleQuests({ exercises: [{ name: 'Prancha', loadMode: 'duration' }] }).map(q => q.type);
    expect(types).toEqual(['perfect_focus', 'note']);
    expect(eligibleQuests({ exercises: [plan] }, [{ exercises: [session(8)] }]).map(q => q.type)).toContain('pr');
  });
});

describe('histórico extenso e reconexão', () => {
  it('lê 2501 sessões mesmo se o servidor limitar cada página a 200', async () => {
    const rows = Array.from({ length: 2501 }, (_, id) => ({ id }));
    expect(await readHistoryPages(async from => ({ data: rows.slice(from, from + 200), count: rows.length }))).toEqual(rows);
  });
  it('não devolve um histórico parcial em caso de queda, duplicação ou mudança de contagem', async () => {
    for (const page of [{ error: Error('offline') }, { data: [], count: 2 }, { data: [{ id: 1 }], count: 2 }, { data: [{ id: 2 }], count: 3 }]) {
      await expect(readHistoryPages(async from => from ? page : { data: [{ id: 1 }], count: 2 })).rejects.toThrow();
    }
    expect([0, 1, 2, 3].map(retryDelay)).toEqual([5000, 15000, 60000, null]);
  });
  it('evita XP duplicado, prioriza a edição local e preserva treinos sem ID de sessão', () => {
    const a = { sessionId: '1', syncStatus: 'synced' };
    const b = { ...a, syncStatus: 'pending-update' };
    expect(getVisibleHistory([a, a, b, {}, {}])).toEqual([b, {}, {}]);
  });
});

it('mantém a técnica e não usa aquecimento em recordes ou sugestões', () => {
  const warmup = normalizeWorkoutSet({ weight: 80, reps: 10, completed: true, technique: 'warmup' });
  expect(warmup.technique).toBe('warmup');
  const row = { ...plan, sets: [warmup] };
  expect(evaluatePerformance([row], [{ exercises: [session(8)] }]).records).toEqual([]);
  expect(getExercisePerformance([{ exercises: [row] }], plan.name, plan).pr).toBeNull();
  expect(restAfterSet({ technique: 'superset' }, undefined, 120)).toBe(0);
  expect(restAfterSet({}, { technique: 'drop' }, 120)).toBe(0);
  expect(restAfterSet({}, { technique: 'drop', completed: true }, 120)).toBe(120);
});
it('conta uma sessão por vez na sugestão, mesmo com exercícios repetidos', () => {
  const { exercises } = getExercisePerformance([{ exercises: [session(10), session(10)] }], plan.name, plan);
  expect(trainingInsight(exercises, plan).hint).toBe('');
});
it('conta séries por tempo sem misturar prancha lateral com ombros e ignora datas futuras', () => {
  const item = { name: 'Prancha lateral', loadMode: 'duration', sets: [{ completed: true, duration: 45 }] };
  const days = lastTrainingByGroup(['2026-12-24', '2026-12-28'].map(dateKey => ({ dateKey, exercises: [item] })), '2026-12-27');
  expect(days.find(x => x.group === 'CORE').days).toBe(3);
  expect(days.find(x => x.group === 'OMBROS').days).toBeNull();
});

it('isola fichas com nomes que compartilham um prefixo', () => {
  const progress = { '2026-12-27-A-0': 1, '2026-12-27-A-2-0': 2 };
  expect(getSessionProgress(progress, '2026-12-27', 'A')).toEqual({ '2026-12-27-A-0': 1 });
});
