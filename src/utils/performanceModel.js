import {
  formatEnteredLoad,
  getCanonicalLoad,
  getSetLoadMode,
  getPerformanceLoadMode,
  isCanonicalLoadMode,
  LOAD_MODES,
} from './loadModel';
import { parseDecimalInput, parsePositiveInteger } from './numberUtils';
import { isSameExercise } from './workoutUtils';

const formatNumber = (value) => (parseDecimalInput(value) ?? 0).toLocaleString('pt-BR');

const withPerformanceLoadMode = (exercise, mode) => (
  exercise.loadMode || exercise.mode ? exercise : { ...exercise, loadMode: mode }
);

export const formatPerformanceSet = (set = {}, exercise = {}) => {
  const mode = getPerformanceLoadMode(set, exercise);
  const effectiveExercise = withPerformanceLoadMode(exercise, mode);
  if (mode === LOAD_MODES.duration) return set.duration ? `${formatNumber(set.duration)} s` : null;
  if (mode === LOAD_MODES.distance) return set.distance ? `${formatNumber(set.distance)} km` : null;
  if ([LOAD_MODES.bodyweight, LOAD_MODES.repsOnly].includes(mode)) {
    return set.reps ? `${formatNumber(set.reps)} reps` : null;
  }
  if (set.weight === '' || set.weight === null || set.weight === undefined) return null;
  const entered = formatEnteredLoad(set, effectiveExercise);
  return entered ? `${entered} × ${set.reps || '—'}` : null;
};

export const formatLoadPr = (record) => {
  if (!record) return null;
  if ([LOAD_MODES.bodyweight, LOAD_MODES.repsOnly].includes(record.mode)) {
    return { primary: `${formatNumber(record.reps)} reps`, secondary: null };
  }
  if (record.mode === LOAD_MODES.duration) {
    return { primary: `${formatNumber(record.duration)} s`, secondary: null };
  }
  if (record.mode === LOAD_MODES.distance) {
    return { primary: `${formatNumber(record.distance)} km`, secondary: null };
  }
  const primary = formatEnteredLoad(record.set, record.exercise);
  if (!primary) return null;
  if (record.mode === LOAD_MODES.assisted) {
    return { primary: `${primary} × ${record.reps}`, secondary: null };
  }
  const showCanonicalTotal = [LOAD_MODES.perHand, LOAD_MODES.perSide].includes(record.mode);
  return {
    primary,
    secondary: showCanonicalTotal ? `Total canônico: ${formatNumber(record.canonicalLoad)} kg` : null,
  };
};

const comparePerformanceRecords = (left, right) => {
  if (!left) return 1;
  if (!right) return -1;
  if (isCanonicalLoadMode(left.mode)) {
    return (right.canonicalLoad - left.canonicalLoad) || (right.reps - left.reps);
  }
  if (left.mode === LOAD_MODES.assisted) {
    return (left.assistance - right.assistance) || (right.reps - left.reps);
  }
  if ([LOAD_MODES.bodyweight, LOAD_MODES.repsOnly].includes(left.mode)) return right.reps - left.reps;
  if (left.mode === LOAD_MODES.duration) return right.duration - left.duration;
  if (left.mode === LOAD_MODES.distance) return right.distance - left.distance;
  return 0;
};

const isSamePerformanceRecord = (left, right) => {
  if (!left || !right || left.mode !== right.mode) return false;
  if (isCanonicalLoadMode(left.mode)) {
    return left.canonicalLoad === right.canonicalLoad && left.reps === right.reps;
  }
  if (left.mode === LOAD_MODES.assisted) {
    return left.assistance === right.assistance && left.reps === right.reps;
  }
  if ([LOAD_MODES.bodyweight, LOAD_MODES.repsOnly].includes(left.mode)) return left.reps === right.reps;
  if (left.mode === LOAD_MODES.duration) return left.duration === right.duration;
  if (left.mode === LOAD_MODES.distance) return left.distance === right.distance;
  return false;
};

const getCompletedSets = (exercise = {}) => (exercise.sets || []).filter(
  (set) => set.completed === true && set.technique !== 'warmup',
);

export const getBestCompletedSet = (exercise = {}) => {
  const completedSets = getCompletedSets(exercise);
  if (completedSets.length === 0) return null;
  const representativeSet = completedSets.find((set) => (
    set.loadMode || set.weight !== undefined || set.duration !== undefined || set.distance !== undefined
  )) || completedSets[0];
  const mode = getPerformanceLoadMode(representativeSet, exercise);
  const effectiveExercise = withPerformanceLoadMode(exercise, mode);
  const compatibleSets = completedSets.filter((set) => getPerformanceLoadMode(set, exercise) === mode);

  const candidates = compatibleSets.map((set) => {
    const reps = parsePositiveInteger(set.reps);
    if (isCanonicalLoadMode(mode)) {
      const canonicalLoad = getCanonicalLoad(set, effectiveExercise);
      return canonicalLoad !== null && canonicalLoad > 0 && reps !== null
        ? { set, exercise: effectiveExercise, mode, canonicalLoad, reps }
        : null;
    }
    if (mode === LOAD_MODES.assisted) {
      const assistance = parseDecimalInput(set.weight);
      return assistance !== null && assistance >= 0 && reps !== null
        ? { set, exercise: effectiveExercise, mode, assistance, reps }
        : null;
    }
    if ([LOAD_MODES.bodyweight, LOAD_MODES.repsOnly].includes(mode)) {
      return reps !== null ? { set, exercise: effectiveExercise, mode, reps } : null;
    }
    if (mode === LOAD_MODES.duration) {
      const duration = parseDecimalInput(set.duration);
      return duration !== null && duration > 0 ? { set, exercise: effectiveExercise, mode, duration } : null;
    }
    if (mode === LOAD_MODES.distance) {
      const distance = parseDecimalInput(set.distance);
      return distance !== null && distance > 0 ? { set, exercise: effectiveExercise, mode, distance } : null;
    }
    return null;
  }).filter(Boolean);

  return candidates.sort(comparePerformanceRecords)[0] || null;
};

export const getBestPerformanceRecord = (exercises = [], requiredMode = null) => exercises
  .map((exercise) => getBestCompletedSet(requiredMode ? {
    ...exercise,
    sets: (exercise.sets || []).filter((set) => getPerformanceLoadMode(set, exercise) === requiredMode),
  } : exercise))
  .filter((record) => record && (!requiredMode || record.mode === requiredMode))
  .sort(comparePerformanceRecords)[0] || null;

export const getExercisePerformance = (history = [], exerciseName, plannedExercise = {}) => {
  const requiredMode = getSetLoadMode({}, plannedExercise);
  const exercises = history
    .flatMap((session, sessionIndex) => (session.exercises || []).map((exercise) => ({
      ...exercise,
      dateKey: session.dateKey,
      sessionIndex,
    })))
    .filter((exercise) => !exercise.skipped && (
      plannedExercise.exerciseId && exercise.exerciseId
        ? plannedExercise.exerciseId === exercise.exerciseId
        : isSameExercise(exerciseName, exercise.name)
    ))
    .map((exercise) => ({
      ...exercise,
      sets: (exercise.sets || []).filter((set) => getPerformanceLoadMode(set, exercise) === requiredMode),
    }))
    .filter((exercise) => exercise.sets.length > 0)
    .sort((left, right) => String(right.dateKey || '').localeCompare(String(left.dateKey || '')));
  const lastExercise = exercises.find((exercise) => getBestCompletedSet(exercise)) || null;
  const lastSets = (lastExercise?.sets || [])
    .filter((set) => set.completed === true && set.technique !== 'warmup')
    .map((set) => formatPerformanceSet(set, lastExercise))
    .filter(Boolean);
  const lastBestRecord = getBestCompletedSet(lastExercise || {});
  const lastBestSummary = lastBestRecord
    ? formatPerformanceSet(lastBestRecord.set, lastBestRecord.exercise)
    : null;
  const prRecord = getBestPerformanceRecord(exercises, requiredMode);
  const lastBestIsPr = isSamePerformanceRecord(lastBestRecord, prRecord);

  return {
    exercises,
    lastExercise,
    lastSets,
    lastBestRecord,
    lastBestSummary,
    lastBestIsPr,
    lastSummary: lastBestSummary || '',
    prRecord,
    pr: formatLoadPr(prRecord),
  };
};

// Suggestions stay out of progress and volume until the user edits or confirms a row.
export const suggestSet = (stored = {}, previous, exercise) => {
  if ((previous?.technique === 'drop') !== (stored.technique === 'drop')) return stored;
  const fields = ['weight', 'reps', 'distance', 'duration'];
  if (!previous?.completed || previous.technique === 'warmup' || stored.technique === 'warmup' || stored.completed || stored.rpe ||
      fields.some((key) => (stored[key] ?? '') !== '')) return stored;
  const mode = getSetLoadMode({}, exercise);
  if (previous.loadMode && getPerformanceLoadMode(previous, exercise) !== mode) return stored;
  if (mode === LOAD_MODES.perSide &&
      Number(previous.barWeight ?? 20) !== Number(exercise.barWeight ?? 20)) return stored;
  const keys = mode === LOAD_MODES.duration ? ['duration']
    : mode === LOAD_MODES.distance ? ['distance']
      : [LOAD_MODES.bodyweight, LOAD_MODES.repsOnly].includes(mode) ? ['reps'] : ['weight', 'reps'];
  return { ...stored, ...Object.fromEntries(keys.map((key) => [key, previous[key] ?? ''])) };
};

// Compare sessions, not individual sets. Never silently change a planned load.
export function trainingInsight(exercises, plan) {
  const recent = [];
  const sessions = new Set();
  for (const exercise of exercises) {
    if (sessions.has(exercise.sessionIndex)) continue;
    const best = getBestCompletedSet(exercise);
    if (!best) continue;
    if (exercise.sessionIndex != null) sessions.add(exercise.sessionIndex);
    recent.push({ date: exercise.dateKey, best, sets: getCompletedSets(exercise) });
    if (recent.length === 4) break;
  }
  const [last, prior] = recent;
  if (!last) return null;
  const mode = last.best.mode;
  const target = String(plan.sets || '').match(/^\s*(\d+)\s*[x×]\s*(\d+)(?:\s*[-–]\s*(\d+))?\s*$/i);
  let hint = '';
  if (prior && target && isCanonicalLoadMode(mode) && last.best.canonicalLoad > 0
    && last.best.canonicalLoad === prior.best.canonicalLoad
    && Number(target[1]) > 0 && Number(target[3] || target[2]) > 0
    && [last, prior].every(row => row.sets.length >= Number(target[1])
      && row.sets.every(set => set.technique !== 'drop' && parsePositiveInteger(set.reps) >= Number(target[3] || target[2])
        && getCanonicalLoad(set, row.best.exercise) === last.best.canonicalLoad
        && (set.rpe == null || set.rpe === '' || (parseDecimalInput(set.rpe) > 0 && parseDecimalInput(set.rpe) <= 8))))) {
    hint = 'Meta cumprida em dois treinos. Se a execução estiver confortável, considere o menor aumento de carga disponível.';
  } else if (recent.length === 4 && recent.every(row => isSamePerformanceRecord(last.best, row.best))) {
    hint = 'Melhor série igual em quatro treinos. Confira se a meta continua adequada.';
  }
  let comparison = '';
  if (prior) {
    const a = last.best, b = prior.best;
    let delta, unit;
    if (isCanonicalLoadMode(mode) && a.canonicalLoad !== b.canonicalLoad) {
      delta = a.canonicalLoad - b.canonicalLoad;
      unit = 'kg no total';
    } else if (mode === LOAD_MODES.duration) {
      delta = a.duration - b.duration;
      unit = 's';
    } else if (mode === LOAD_MODES.distance) {
      delta = a.distance - b.distance;
      unit = 'km';
    } else if (mode === LOAD_MODES.assisted && a.assistance !== b.assistance) {
      if (a.reps === b.reps) { delta = a.assistance - b.assistance; unit = 'kg de assistência'; }
    } else {
      delta = a.reps - b.reps;
      unit = 'rep.';
    }
    if (delta) comparison = (delta > 0 ? '+' : '') + formatNumber(delta) + ' ' + unit;
  }
  return { hint, comparison, recent: recent.map(row => ({
    date: row.date, summary: formatPerformanceSet(row.best.set, row.best.exercise),
  })) };
}
