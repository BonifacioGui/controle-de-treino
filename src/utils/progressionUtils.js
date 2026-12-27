import { isValidSet, getCanonicalLoad, getPerformanceLoadMode, isCanonicalLoadMode } from './loadModel';
import { parsePositiveInteger } from './numberUtils';
import { isSameExercise } from './workoutUtils';

export const getMaxCompletedLoadRecord = (exercises = [], exerciseName, requiredMode = null) => exercises.reduce((best, exercise) => {
  if (!isSameExercise(exerciseName, exercise.name)) return best;
  if (exercise.skipped) return best;
  return (exercise.sets || []).reduce((currentBest, set) => {
    if (set.technique === 'warmup' || set.completed !== true || !isValidSet(set, exercise)) return currentBest;
    const mode = getPerformanceLoadMode(set, exercise);
    if (!isCanonicalLoadMode(mode) || (requiredMode && mode !== requiredMode)) return currentBest;
    const canonicalLoad = getCanonicalLoad(set, { ...exercise, loadMode: mode });
    if (canonicalLoad === null || canonicalLoad <= (currentBest?.canonicalLoad || 0)) return currentBest;
    return { canonicalLoad, exercise, mode, set };
  }, best);
}, null);

export const getMaxCompletedLoad = (exercises = [], exerciseName, requiredMode = null) => (
  getMaxCompletedLoadRecord(exercises, exerciseName, requiredMode)?.canonicalLoad || 0
);

export const getCompletedLoadBenchmarks = (exercises = [], exerciseName, requiredMode) => {
  const bestRepsByLoad = new Map();
  let bestLoad = 0;

  exercises.forEach((exercise) => {
    if (exercise.skipped || !isSameExercise(exerciseName, exercise.name)) return;
    (exercise.sets || []).forEach((set) => {
      if (set.technique === 'warmup' || set.completed !== true) return;
      const mode = getPerformanceLoadMode(set, exercise);
      if (!isCanonicalLoadMode(mode) || mode !== requiredMode) return;
      const canonicalLoad = getCanonicalLoad(set, { ...exercise, loadMode: mode });
      const reps = parsePositiveInteger(set.reps);
      if (canonicalLoad === null || canonicalLoad < 0 || reps === null) return;
      bestLoad = Math.max(bestLoad, canonicalLoad);
      bestRepsByLoad.set(canonicalLoad, Math.max(bestRepsByLoad.get(canonicalLoad) || 0, reps));
    });
  });

  return { bestLoad, bestRepsByLoad };
};

export const getLoadPrs = (currentExercises = [], history = []) => {
  const past = history.flatMap((session) => session.exercises || []);
  const records = [];
  for (const exercise of currentExercises) {
    if (exercise.skipped) continue;
    for (const set of exercise.sets || []) {
      if (set.technique === 'warmup' || !set.completed || !isValidSet(set, exercise)) continue;
      const mode = getPerformanceLoadMode(set, exercise);
      if (!isCanonicalLoadMode(mode)) continue;
      if (records.some((item) => item.mode === mode && isSameExercise(item.name, exercise.name))) continue;
      const previous = getMaxCompletedLoad(past, exercise.name, mode);
      const load = getCanonicalLoad(set, { ...exercise, loadMode: mode });
      if (previous > 0 && load > previous) records.push({ name: exercise.name, mode });
    }
  }
  return records;
};

export const countLoadPrs = (exercises, history) => getLoadPrs(exercises, history).length;
