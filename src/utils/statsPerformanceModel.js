import { getLoadModeOption, getPerformanceLoadMode, getSetLoadMode, isCanonicalLoadMode } from './loadModel';
import { formatLoadPr } from './performanceModel';
import { getMaxCompletedLoadRecord } from './progressionUtils';
import { isSameExercise, movementLabel } from './workoutUtils';

const getPlanExercises = (workoutData = {}) => Object.values(workoutData || {})
  .flatMap((workout) => workout?.exercises || []);
const getHistoryExercises = (history = []) => (history || [])
  .flatMap((session) => session?.exercises || []);

const resolveExerciseSource = (exerciseName, history, workoutData) => (
  getPlanExercises(workoutData).find((exercise) => isSameExercise(exerciseName, exercise.name))
  || getHistoryExercises(history).find((exercise) => isSameExercise(exerciseName, exercise.name))
  || null
);

function loadOptions(history, workoutData) {
  const modes = new Map();
  const add = (exercise, mode) => {
    if (!isCanonicalLoadMode(mode)) return;
    const name = movementLabel(exercise.name);
    if (!name) return;
    if (!modes.has(name)) modes.set(name, new Set());
    modes.get(name).add(mode);
  };
  for (const exercise of getPlanExercises(workoutData)) add(exercise, getSetLoadMode({}, exercise));
  for (const exercise of getHistoryExercises(history)) {
    if (exercise.skipped) continue;
    const types = new Set((exercise.sets || []).map(set => getPerformanceLoadMode(set, exercise)));
    for (const mode of types) add(exercise, mode);
  }
  const options = new Map();
  for (const [name, types] of modes) {
    for (const mode of types) {
      const label = types.size === 1 ? name : `${name} · ${getLoadModeOption(mode).shortLabel}`;
      options.set(label, { name, mode });
    }
  }
  return options;
}

export const getTrackableExerciseNames = (history = [], workoutData = {}) =>
  [...loadOptions(history, workoutData).keys()].sort((a, b) => a.localeCompare(b, 'pt-BR'));

export const getSemanticHallOfFame = (history = [], workoutData = {}, limit = 6) => {
  const planned = new Set(getPlanExercises(workoutData).map(ex => movementLabel(ex.name)));
  // Keep historical records even after the plan moves to another load mode.
  const best = new Map();
  for (const exercise of getHistoryExercises(history)) {
    if (exercise.skipped) continue;
    const name = movementLabel(exercise.name);
    if (!name) continue;
    const modes = new Set((exercise.sets || []).map(set => getPerformanceLoadMode(set, exercise)));
    for (const mode of modes) {
      if (!isCanonicalLoadMode(mode)) continue;
      const record = getMaxCompletedLoadRecord([exercise], exercise.name, mode);
      const key = JSON.stringify([name, mode]);
      if (!record || best.get(key)?.canonicalLoad >= record.canonicalLoad) continue;
      best.set(key, { name, mode, canonicalLoad: record.canonicalLoad, ...formatLoadPr(record) });
    }
  }
  return [...best.values()]
    .sort((left, right) => right.canonicalLoad - left.canonicalLoad
      || Number(planned.has(right.name)) - Number(planned.has(left.name)))
    .slice(0, limit);
};

export const getSemanticLoadSeries = (history = [], exerciseName, workoutData = {}) => {
  if (!exerciseName) return [];
  const option = loadOptions(history, workoutData).get(exerciseName);
  const name = option?.name || exerciseName;
  const mode = option?.mode || getSetLoadMode({}, resolveExerciseSource(name, history, workoutData) || {});
  if (!isCanonicalLoadMode(mode)) return [];
  return history
    .map((session) => {
      const record = getMaxCompletedLoadRecord(session.exercises || [], name, mode);
      return record ? { dateKey: session.dateKey, canonicalLoad: record.canonicalLoad, mode } : null;
    })
    .filter(Boolean);
};
