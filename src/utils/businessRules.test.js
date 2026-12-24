import { projectRewards } from './rewardHistory';
import { describe, expect, it } from 'vitest';
import { ALL_EXERCISES, CATALOG, catalogItem, filterExerciseCatalog } from '../data/exerciseCatalog';
import { earnedSessionXp, evaluatePerformance } from './achievementRules';
import { createBossEncounter, updateBossEncounter } from './bossModel';
import { calculateStreak as badgeStreak, calculateTotalXP } from './gameLogic';
import { normalizeHistoryEntry, sortHistoryNewestFirst } from './historyModel';
import { guardHistoryWrite, mergeCloudAndLocalHistory } from './historySync';
import { isValidSet } from './loadModel';
import { getLoadPrs } from './progressionUtils';
import { calculateStreak } from './rpgSystem';
import { buildSessionExercises, calculateCompletedVolume, createSessionExercise } from './sessionModel';
import { matchesSession, previousHistory, validateSession } from './sessionRules';

const dateKey = '2026-12-10';
const ex = (weight, reps = 8) => ({ name: 'Supino reto', loadMode: 'total', sets: [{ weight, reps, completed: true }] });
const session = (localId, weight = 60) => normalizeHistoryEntry({
  dateKey, localId, workoutName: 'A', exercises: [ex(weight)], reportSnapshot: { scoringVersion: 3 },
});

describe('integridade de sessões', () => {
  it('seleciona só o alvo offline mesmo com dois ids remotos nulos', () => {
    const a = session('a'), b = session('b');
    expect([b, a].find(row => matchesSession(row, a))).toBe(a);
    expect(matchesSession(a, { id: null })).toBe(false);
    expect(previousHistory([b, a], dateKey, b)).toEqual([a]);
  });
  it('retém edição offline posterior à primeira confirmação da nuvem', () => {
    const local = { ...session('a'), sessionId: 's', localRevision: 2, note: 'corrigida' };
    const remote = { ...session('b'), sessionId: 's', id: 8 };
    expect(mergeCloudAndLocalHistory([remote], [local])).toMatchObject([
      { id: 8, localId: 'a', note: 'corrigida', syncStatus: 'pending-update' },
    ]);
  });
  it('ordena o mesmo dia e exclui o próprio treino e o futuro', () => {
    const sessions = sortHistoryNewestFirst([1, 3, 2].map(i => ({
      ...session(String(i), i * 10), reportSnapshot: { recordedAt: i },
    })));
    const prior = previousHistory([{ ...session('4'), dateKey: '2026-12-11' }, ...sessions], dateKey, sessions[1]);
    expect(prior.map(row => row.localId)).toEqual(['1']);
    expect(getLoadPrs([ex(20)], prior)).toHaveLength(1);
  });
  it('bloqueia treino inteiramente pulado', () => {
    expect(() => validateSession([{ skipped: true, sets: [] }])).toThrow('série válida');
  });
  it.each(['', 0, -1, 1.2])('rejeita repetição inválida %s em sessão, volume e PR', reps => {
    const exercise = ex(100, reps);
    expect(() => validateSession([exercise])).toThrow('Revise');
    expect(getLoadPrs([exercise], [session('a')])).toHaveLength(0);
    expect(calculateCompletedVolume(exercise.sets, exercise)).toBe(0);
  });
  it('preserva séries realizadas antes do encerramento parcial', () => {
    const workout = { exercises: [{ ...ex(60), sets: '3x8' }] };
    const result = buildSessionExercises(workout, { [dateKey + '-A-0']: { ...ex(60), skipped: true } }, dateKey, 'A');
    expect(result[0].skipped).toBe(false);
    expect(validateSession(result)).toBe(1);
    expect(getLoadPrs(result, [session('a', 40)])).toHaveLength(1);
  });
});

describe('progresso e recompensas', () => {
  it('compartilha a tolerância de descanso e ignora dias duplicados e futuros', () => {
    const rows = [3, 4, 5, 6, 7, 7, 12].map(day => ({ dateKey: '2026-12-' + String(day).padStart(2, '0') }));
    for (const fn of [badgeStreak, calculateStreak]) {
      expect(fn(rows, dateKey)).toBe(5);
      expect(fn(rows, '2026-12-11')).toBe(0);
    }
  });
  it('usa XP real para a conquista de XP', () => {
    expect(calculateTotalXP([{ totalVolume: 10000, earnedXp: 123 }])).toBe(123);
  });
  it('separa repetição, volume e força sem triplicar a recompensa', () => {
    const result = evaluatePerformance([ex(60, 10)], [session('a')]);
    expect(result.records).toHaveLength(1);
    expect(result.records[0].types).toEqual(['Repetições', 'Volume', '1RM estimado']);
  });
  it.each([
    ['duration', 'duration', 60, 90, 'Tempo'],
    ['distance', 'distance', 3, 5, 'Distância'],
    ['assisted', 'weight', 40, 30, 'Menor assistência'],
    ['bodyweight', 'reps', 10, 15, 'Repetições'],
  ])('reconhece evolução e XP em %s', (loadMode, key, before, after, label) => {
    const item = value => ({ name: 'Teste', loadMode, sets: [{ completed: true, reps: 8, [key]: value }] });
    const result = evaluatePerformance([item(after)], [{ exercises: [item(before)] }]);
    expect(result.records[0].types).toEqual([label]);
    expect(earnedSessionXp(result)).toBeGreaterThan(0);
  });
  it('remove PR derivado após excluir a referência sem reemitir o bônus', () => {
    const a = session('a', 60), b = { ...session('b', 70), bonusXp: 15 };
    expect(projectRewards([b, a])[0].prsBroken).toBe(1);
    const [alone] = projectRewards([b]);
    expect(alone.prsBroken).toBe(0);
    expect(projectRewards([alone])[0].earnedXp).toBe(alone.earnedXp);
    expect(projectRewards([{ ...a, reportSnapshot: null, earnedXp: 999 }])[0].earnedXp).toBe(999);
  });
  it('recalcula dano sem acumular e permite desfazer prancha', () => {
    const exercise = { name: 'Prancha', loadMode: 'duration', sets: '1x60' };
    const boss = createBossEncounter({ relative: true, sessionId: 'a', workoutName: 'A', workout: { exercises: [exercise] } });
    const performed = [{ ...exercise, sets: [{ duration: 60, completed: true }] }];
    const won = updateBossEncounter(boss, performed);
    expect(won.defeated).toBe(true);
    expect(updateBossEncounter(won, performed).damage).toBe(won.damage);
    expect(updateBossEncounter(won, [])).toMatchObject({ damage: 0, defeated: false });
  });
  it('mantém IDs distintos e modos explícitos para todo o catálogo', () => {
    expect(new Set(CATALOG.map(row => row.id)).size).toBe(ALL_EXERCISES.length);
    for (const row of CATALOG) expect(createSessionExercise(row.name).loadMode).toBe(row.loadMode);
    expect(filterExerciseCatalog('dumbbell bench press')).toContain('Supino Reto (Halter)');
    expect(catalogItem('Supino com halteres').id).toBe(catalogItem('Supino Reto (Halter)').id);
    expect(isValidSet({ weight: 0, reps: 10 }, { loadMode: 'assisted' })).toBe(true);
  });
});

it('recalcula o boss das sessões seguintes após correção da referência', () => {
  const b = { ...session('b', 70), bossEncounter: { metricType: 'relative_v3', plannedSets: 1 } };
  const [before] = projectRewards([b, session('a', 60)]);
  const [after] = projectRewards([b, session('a', 80)]);
  expect(before.bossEncounter.damage).toBeGreaterThan(after.bossEncounter.damage);
  expect(after.bossEncounter.defeated).toBe(false);
  expect(after.prsBroken).toBe(0);
});

it('condiciona a escrita à revisão observada e reconhece uma resposta perdida', () => {
  const query = { eq: (field, value) => [field, value] };
  expect(guardHistoryWrite(query, { baseRevisionToken: 'v1' })).toEqual(['report_snapshot->>revisionToken', 'v1']);
  const entry = { ...session('x'), id: 10, reportSnapshot: { revisionToken: 'v2' } };
  const pending = { ...entry, baseRevisionToken: 'v1', syncStatus: 'pending-update' };
  expect(mergeCloudAndLocalHistory([entry], [pending])).toMatchObject([{ id: 10, syncStatus: 'synced' }]);
  const changed = { ...entry, reportSnapshot: { revisionToken: 'v3' } };
  expect(mergeCloudAndLocalHistory([changed], [pending])).toMatchObject([{ id: 10, syncStatus: 'pending-update' }]);
});
