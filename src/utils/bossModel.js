import { catalogItem } from '../data/exerciseCatalog';
import { evaluatePerformance } from './achievementRules';
import { getExpectedSetCount } from './sessionModel';
import { calculateSetCanonicalVolume, getCanonicalLoad, getSetLoadMode, isCanonicalLoadMode } from './loadModel';
import { parsePositiveInteger } from './numberUtils';
import { getCompletedLoadBenchmarks } from './progressionUtils';

const createBossForms = (assetKey) => Object.freeze(Array.from({ length: 5 }, (_, index) => Object.freeze({
  stage: index + 1,
  assetKey,
})));

export const BOSS_CATALOG = Object.freeze([
  { id: 'scavenger-unit', name: 'SCAVENGER UNIT', tier: 1, rarity: 'common', assetKey: 'scavenger', aura: '#8b9bb4', forms: createBossForms('scavenger') },
  { id: 'neon-revenant', name: 'NEON REVENANT', tier: 2, rarity: 'uncommon', assetKey: 'revenant', aura: '#00f3ff', forms: createBossForms('revenant') },
  { id: 'void-colossus', name: 'VOID COLOSSUS', tier: 3, rarity: 'rare', assetKey: 'colossus', aura: '#6e7bff', forms: createBossForms('colossus') },
  { id: 'iron-titan', name: 'IRON TITAN', tier: 4, rarity: 'epic', assetKey: 'iron-titan', aura: '#d946ef', forms: createBossForms('iron-titan') },
  { id: 'redline-warden', name: 'REDLINE WARDEN', tier: 5, rarity: 'legendary', assetKey: 'warden', aura: '#ff3d81', forms: createBossForms('warden') },
]);

export const BOSS_FORM_THRESHOLDS = Object.freeze([
  Object.freeze({ stage: 1, minDefeats: 0, label: 'Forma I' }),
  Object.freeze({ stage: 2, minDefeats: 3, label: 'Forma II' }),
  Object.freeze({ stage: 3, minDefeats: 6, label: 'Forma III' }),
  Object.freeze({ stage: 4, minDefeats: 10, label: 'Forma IV' }),
  Object.freeze({ stage: 5, minDefeats: 15, label: 'Forma V' }),
]);

export const getBossEvolutionStage = (defeats = 0) => BOSS_FORM_THRESHOLDS.reduce(
  (current, form) => (Number(defeats) >= form.minDefeats ? form : current),
  BOSS_FORM_THRESHOLDS[0],
);

const hashSeed = (value) => {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
};

export const selectBoss = ({ workoutName, workoutTitle = '' }) => {
  const familyKey = String(workoutName || workoutTitle || 'workout');
  const index = hashSeed(familyKey) % BOSS_CATALOG.length;
  return BOSS_CATALOG[index];
};

export const isBossEligibleWorkout = (workout = {}) => (workout.exercises || []).some(
  (exercise) => isCanonicalLoadMode(getSetLoadMode({}, exercise)),
);

export const calculateBossMaxHp = (history = [], workoutName) => {
  const workoutHistory = history
    .filter((entry) => entry.workoutName === workoutName)
    .sort((left, right) => String(right.dateKey || '').localeCompare(String(left.dateKey || '')));
  const recentVolumes = workoutHistory
    .map((entry) => Number(entry.bossEncounter?.baseDamage) || Number(entry.totalVolume) || 0)
    .filter((volume) => volume > 0)
    .slice(0, 3);
  const previousBossMaxHp = workoutHistory.reduce(
    (maxHp, entry) => Math.max(maxHp, Number(entry.bossEncounter?.maxHp) || 0),
    0,
  );
  const average = recentVolumes.length > 0
    ? recentVolumes.reduce((sum, volume) => sum + volume, 0) / recentVolumes.length
    : 0;
  const candidateHp = Math.round(average * 1.05);
  return Math.max(5000, candidateHp, previousBossMaxHp);
};

export const createBossEncounter = ({ sessionId, workoutName, workout, history = [], relative = false, dateKey }) => {
  if (!sessionId || !workout?.exercises?.length || (!relative && !isBossEligibleWorkout(workout))) return null;
  const counts = new Map();
  for (const exercise of workout.exercises) {
    const group = catalogItem(exercise.name)?.group;
    if (group) counts.set(group,(counts.get(group)||0)+getExpectedSetCount(exercise));
  }
  const muscle = [...counts].sort((a,b)=>b[1]-a[1])[0]?.[0];
  const slot = { Peito:0, Costas:1, Pernas:2, Ombros:3, Braços:4, Core:3, Cardio:1 }[muscle];
  const boss = relative && slot != null ? BOSS_CATALOG[slot] : selectBoss({ workoutName, workoutTitle: workout?.title });

  const previousDefeats = history.filter((entry) => (
    entry.workoutName === workoutName && entry.bossEncounter?.defeated === true
  )).length;
  const evolution = getBossEvolutionStage(previousDefeats);
  const maxHp = relative ? 6000 + (evolution.stage - 1) * 250 : calculateBossMaxHp(history, workoutName);
  const form = boss.forms?.find((candidate) => candidate.stage === evolution.stage);
  return {
    encounterId: `${sessionId}:boss`,
    sessionId,
    ...(relative && muscle && {muscle}),
    bossId: boss.id,
    bossName: boss.name,
    bossTier: boss.tier,
    bossRarity: boss.rarity,
    bossAssetKey: form?.assetKey || boss.assetKey,
    bossAura: boss.aura,
    evolutionStage: evolution.stage,
    evolutionLabel: evolution.label,
    maxHp,
    ...(relative && dateKey && {
      consistencyCredit: history.find(row => row.workoutName === workoutName
        && row.dateKey < dateKey && row.bossEncounter)?.bossEncounter.nextCredit || 0,
    }),
    plannedSets: relative ? workout.exercises.reduce((sum, ex) => sum + getExpectedSetCount(ex), 0) : undefined,
    damage: 0,
    baseDamage: 0,
    criticalBonus: 0,
    criticalHits: 0,
    powerBonus: 0,
    powerHits: 0,
    remainingHp: maxHp,
    overkill: 0,
    defeated: false,
    metricType: relative ? 'relative_v3' : 'canonical_volume_kg',
    createdAt: Date.now(),
  };
};

export const calculateWorkoutBossDamage = (exercises = [], history = []) => {
  let baseDamage = 0;
  let criticalBonus = 0;
  let criticalHits = 0;
  let powerBonus = 0;
  let powerHits = 0;
  const historicalExercises = history.flatMap((entry) => entry.exercises || []);

  exercises.forEach((exercise) => {
    const currentMode = getSetLoadMode({}, exercise);
    if (!isCanonicalLoadMode(currentMode)) return;
    const benchmarks = getCompletedLoadBenchmarks(historicalExercises, exercise.name, currentMode);
    let runningBest = benchmarks.bestLoad;
    const runningBestRepsByLoad = new Map(benchmarks.bestRepsByLoad);
    (exercise.sets || []).forEach((set) => {
      if (!set.completed) return;
      if (getSetLoadMode(set, exercise) !== currentMode) return;
      const setDamage = calculateSetCanonicalVolume(set, exercise);
      const canonicalLoad = getCanonicalLoad(set, exercise) ?? 0;
      const reps = parsePositiveInteger(set.reps);
      if (setDamage <= 0 || reps === null) return;
      baseDamage += setDamage;

      if (runningBest > 0 && canonicalLoad > runningBest) {
        criticalBonus += setDamage * 0.2;
        criticalHits += 1;
      } else {
        const previousBestReps = runningBestRepsByLoad.get(canonicalLoad) || 0;
        if (previousBestReps > 0 && reps > previousBestReps) {
          powerBonus += setDamage * 0.1;
          powerHits += 1;
        }
      }

      runningBest = Math.max(runningBest, canonicalLoad);
      runningBestRepsByLoad.set(canonicalLoad, Math.max(
        runningBestRepsByLoad.get(canonicalLoad) || 0,
        reps,
      ));
    });
  });

  const round = (value) => Math.round(value * 100) / 100;
  return {
    baseDamage: round(baseDamage),
    criticalBonus: round(criticalBonus),
    criticalHits,
    powerBonus: round(powerBonus),
    powerHits,
    damage: round(baseDamage + criticalBonus + powerBonus),
  };
};

function applyDamage(encounter, damageReport) {
  const maxHp = Math.max(1, Number(encounter.maxHp) || 1);
  const remainingHp = Math.max(0, maxHp - damageReport.damage);
  return {
    ...encounter,
    ...damageReport,
    remainingHp,
    defeated: damageReport.damage >= maxHp,
    overkill: Math.max(0, damageReport.damage - maxHp),
  };
}

export function applyRelativeDamage(encounter, score) {
  const completion = Math.min(1, score.completed / Math.max(1, encounter.plannedSets));
  const baseDamage = Math.round(completion * (4000 + 2000 * score.relative));
  const powerBonus = Math.round(2500 * score.progress * completion);
  const criticalBonus = Math.min(1000, score.records.length * 250);
  // Only full performance can use a credit. Replaying on the same date
  // never stacks additional credit against the same boss.
  const credit = encounter.consistencyCredit || 0;
  const damage = baseDamage + powerBonus + criticalBonus;
  const consistencyBonus = baseDamage === 6000 ? Math.min(credit, Math.max(0, encounter.maxHp - damage)) : 0;
  const defeated = damage + consistencyBonus >= encounter.maxHp;
  const nextCredit = defeated ? 0 : baseDamage === 6000 ? Math.min(1000, credit + 250) : credit;
  return applyDamage(encounter, {
    ...(encounter.consistencyCredit != null && { consistencyBonus, nextCredit }),
    baseDamage, powerBonus, criticalBonus, criticalHits: score.records.length,
    powerHits: score.records.length, damage: damage + consistencyBonus,
  });
}

export const updateBossEncounter = (encounter, exercises = [], history = []) => {
  if (!encounter) return null;
  return encounter.metricType === 'relative_v3'
    ? applyRelativeDamage(encounter, evaluatePerformance(exercises, history))
    : applyDamage(encounter, calculateWorkoutBossDamage(exercises, history));
};

export const getBossBattleReport = (encounter, prsBroken = 0) => {
  if (!encounter) return 'Sessão registrada com métricas reais.';
  const ratio = encounter.maxHp > 0 ? encounter.damage / encounter.maxHp : 0;
  if (ratio >= 1 && prsBroken > 0) return 'Alvo neutralizado com novo recorde.';
  if (ratio >= 1) return 'Alvo neutralizado.';
  if (ratio >= 0.8) return 'Alvo em estado crítico.';
  if (ratio >= 0.5) return 'Dano significativo. Progresso registrado.';
  return 'O alvo permanece ativo. Sessão registrada.';
};
