import { describe, expect, it } from 'vitest';
import { buildBenchmarks, earnedSessionXp, evaluatePerformance, liveRecordTypes } from './achievementRules';
import { getExercisePerformance, suggestSet, trainingInsight } from './performanceModel';
import { getSemanticHallOfFame, getSemanticLoadSeries, getTrackableExerciseNames } from './statsPerformanceModel';
import { applyRelativeDamage } from './bossModel';
import { projectRewards } from './rewardHistory';
import { calculate1RM, isSameExercise, movementLabel } from './workoutUtils';
import { calculateCompletedVolume } from './sessionModel';
import { getCanonicalLoad } from './loadModel';
import { CATALOG } from '../data/exerciseCatalog';

const set = (weight, reps = 8, technique) => ({ completed: true, weight, reps, technique });
const ex = (sets, loadMode = 'total', name = 'Supino reto') => ({ name, loadMode, sets });
const session = (...exercises) => ({ exercises, workoutName: 'A', reportSnapshot: { scoringVersion: 3 } });
const boss = { metricType: 'relative_v3', plannedSets: 1, maxHp: 6000 };

describe('coerência entre treino, evolução e recompensas', () => {
  it('usa a mesma referência para supino antigo e o exercício do catálogo', () => {
    const history = [session(ex([set(50)]))];
    const current = ex([set(55)], 'total', 'Supino Reto (Barra)');
    expect(getExercisePerformance(history, current.name, current).lastSummary).toBeTruthy();
    expect(evaluatePerformance([current], history).records[0]?.types).toContain('Carga');
  });
  it('separa Smith da barra livre inclusive com nome abreviado', () => {
    expect(isSameExercise('Supino reto Smith', 'Supino reto no Smith')).toBe(true);
    expect(isSameExercise('Supino reto', 'Supino reto no Smith')).toBe(false);
    const history = [session(ex([set(85)], 'total', 'Supino reto no Smith'), ex([set(55)]))];
    expect(getSemanticLoadSeries(history, 'Supino reto')[0].canonicalLoad).toBe(55);
    expect(getSemanticHallOfFame(history).map(r => r.canonicalLoad)).toEqual([85, 55]);
  });
  it('preserva cada movimento do catálogo em seu próprio gráfico', () => {
    const rows = CATALOG.filter(e => ['total','machine','per_hand','per_side'].includes(e.loadMode));
    const history = [session(...rows.map((e,i) => ({ ...e, sets: [set(i+1)] })))];
    expect(getSemanticHallOfFame(history, {}, rows.length)).toHaveLength(rows.length);
    const labels = new Set(getTrackableExerciseNames(history));
    expect(labels.size).toBe(rows.length);
    for (const exercise of history[0].exercises) {
      const name = movementLabel(exercise.name);
      expect(labels.has(name), name).toBe(true);
      expect(getSemanticLoadSeries(history, name), name).toEqual([
        expect.objectContaining({ mode: exercise.loadMode, canonicalLoad: getCanonicalLoad(exercise.sets[0], exercise) }),
      ]);
    }
  });
  it('mantém recordes por modo mesmo após mudar a ficha', () => {
    const history = [session(ex([set(30)], 'per_side'), ex([set(70)]))];
    expect(getSemanticHallOfFame(history).map(r => r.canonicalLoad)).toEqual([80, 70]);
    const labels = getTrackableExerciseNames(history);
    expect(labels).toHaveLength(2);
    expect(labels.map(label => getSemanticLoadSeries(history, label).map(row => row.canonicalLoad)))
      .toEqual(expect.arrayContaining([[80], [70]]));
  });
  it('reconhece repetições com assistência igual, do cartão ao dano e XP', () => {
    const assisted = (kg, reps) => ex([set(kg, reps)], 'assisted', 'Gravitron');
    const history = [session(assisted(25, 8))];
    const current = [assisted(25, 10)];
    const score = evaluatePerformance(current, history);
    expect(liveRecordTypes(current, buildBenchmarks(history)).get(0)).toEqual(['Repetições']);
    const [saved] = projectRewards([{ ...session(...current), bossEncounter: boss }, ...history]);
    expect(saved.prsBroken).toBe(1);
    const [reloaded] = projectRewards(JSON.parse(JSON.stringify([saved, ...history])));
    expect(reloaded).toEqual(saved);
    expect(saved.earnedXp).toBe(earnedSessionXp(score));
    expect(saved.bossEncounter.damage).toBe(applyRelativeDamage(boss, score).damage);
    expect(evaluatePerformance([assisted(30,10)], history).records).toEqual([]);
  });
  it('recalcula os bônus sem duplicar XP ou dano por tipo de PR', () => {
    const history = [session(ex([set(50)]))];
    const current = [ex([set(55)])];
    const score = evaluatePerformance(current, history);
    expect(score.records[0].types).toEqual(['Carga', 'Volume', '1RM estimado']);
    expect(earnedSessionXp(score, 10)).toBe(200);
    const result = applyRelativeDamage(boss, score);
    expect(result).toMatchObject({ criticalHits: 1, criticalBonus: 250, damage: 8750 });
    const [revised] = projectRewards([{ ...session(...current), bossEncounter: boss }, session(ex([set(60)]))]);
    expect(revised.prsBroken).toBe(0);
    expect(revised.bossEncounter.criticalBonus).toBe(0);
    expect(revised.earnedXp).toBeLessThan(earnedSessionXp(score));
  });
  it('não inventa recorde por erro de ponto flutuante no volume', () => {
    const prior = ex([set(0.1, 1), set(0.1, 1), set(0.1, 1), set(0.1, 1), set(0.1, 1), set(0.1, 1)]);
    const current = ex([set(0.1, 3), set(0.1, 3)]);
    expect(evaluatePerformance([current], [session(prior)]).records[0].types).not.toContain('Volume');
  });
  it('usa a carga real para uma repetição e limita a estimativa a dez', () => {
    expect(calculate1RM(82.5,1)).toBe(82.5);
    expect(calculate1RM(60,10)).toBe(80);
    expect(calculate1RM(60,11)).toBeNull();
    expect(calculate1RM(60,1.5)).toBeNull();
  });
  it('não sugere aumento ou preenchimento normal a partir de drop set', () => {
    const drop = set(40,10,'drop');
    const row = ex([set(40,10),drop]);
    expect(trainingInsight([row,row],{sets:'2x10'}).hint).toBe('');
    expect(suggestSet({},drop,row)).toEqual({});
    expect(suggestSet({}, { ...set(25), loadMode: 'per_hand' }, row)).toEqual({});
    expect(calculateCompletedVolume(row.sets,row)).toBe(800);
  });
  it('não dá XP ou dano por aquecimento ou carga total zerada', () => {
    for (const s of [set(60,10,'warmup'),set(0)]) {
      const score = evaluatePerformance([ex([s])]);
      expect(earnedSessionXp(score)).toBe(0);
      expect(applyRelativeDamage(boss,score).damage).toBe(0);
    }
    expect(evaluatePerformance([ex([set(0)],'per_side')]).completed).toBe(1);
  });
});
