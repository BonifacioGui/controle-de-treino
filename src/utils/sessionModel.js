import { catalogItem } from '../data/exerciseCatalog';
import { parsePositiveInteger } from './numberUtils';
import {
  calculateSetCanonicalVolume,
  isValidSet,
  getSetLoadMode,
  LOAD_MODES,
} from './loadModel';
import { getEffectiveExercise } from './substitutionModel';

export const MAX_SETS_PER_EXERCISE = 30;

const clampSetCount = (value) => Math.min(value, MAX_SETS_PER_EXERCISE);

export const normalizeSessionSetCountInput = (value) => {
  const digits = String(value ?? '').replace(/\D/g, '');
  if (!digits) return '';
  const parsed = Number(digits);
  if (!Number.isSafeInteger(parsed)) return String(MAX_SETS_PER_EXERCISE);
  return String(clampSetCount(Math.max(1, parsed)));
};

export const SESSION_STATUS = Object.freeze({
  idle: 'idle',
  active: 'active',
  paused: 'paused',
  finishing: 'finishing',
  completed: 'completed',
});

export const createSessionExercise = (exercise) => {
  const source = typeof exercise === 'string' ? { name: exercise } : (exercise || {});
  const name = String(source.name || '').trim();
  if (!name) return null;
  return {
    ...source,
    name,
    exerciseId: source.exerciseId || catalogItem(name)?.id,
    sets: source.sets || '3x10',
    note: source.note || '',
    alternatives: Array.isArray(source.alternatives) ? [...source.alternatives] : [],
    loadMode: source.loadMode || source.mode || catalogItem(name)?.loadMode || getSetLoadMode({}, { ...source, name, sets: source.sets || '3x10' }),
  };
};

export const appendExerciseToWorkoutSnapshot = (workoutSnapshot, exercise) => {
  const normalizedExercise = createSessionExercise(exercise);
  if (!workoutSnapshot || !normalizedExercise) return workoutSnapshot;
  return {
    ...workoutSnapshot,
    exercises: [
      ...(workoutSnapshot.exercises || []),
      normalizedExercise,
    ],
  };
};

export const getExerciseMode = (exercise = {}) => {
  const loadMode = getSetLoadMode({}, exercise);
  if (loadMode === LOAD_MODES.distance) return 'distance';
  if (loadMode === LOAD_MODES.duration) return 'duration';
  if (loadMode === LOAD_MODES.bodyweight) return 'bodyweight';
  if (loadMode === LOAD_MODES.repsOnly) return 'reps';
  if (loadMode === LOAD_MODES.assisted) return 'assisted';
  return 'strength';
};

export const getExpectedSetCount = (exercise = {}, actualSets) => {
  const override = parsePositiveInteger(actualSets);
  if (override) return clampSetCount(override);
  const prescription = String(exercise.sets || '').trim();
  const match = prescription.match(/^(\d+)\s*[xX×]/);
  if (match) {
    const prescribed = Number(match[1]);
    if (Number.isFinite(prescribed) && prescribed > 0) return clampSetCount(prescribed);
  }
  return 1;
};

export const isSetCompleted = (set) => set?.completed === true;

export const getActiveSessionSets = (exercise = {}, exerciseProgress = {}) => {
  const expected = getExpectedSetCount(exercise, exerciseProgress.actualSets);
  const sets = Array.isArray(exerciseProgress.sets) ? exerciseProgress.sets : [];
  return sets.slice(0, expected);
};

export const isExerciseCompleted = (exercise, exerciseProgress = {}) => {
  if (exerciseProgress.skipped === true) return true;
  const expected = getExpectedSetCount(exercise, exerciseProgress.actualSets);
  const completed = getActiveSessionSets(exercise, exerciseProgress).filter(set => isSetCompleted(set) && isValidSet(set, getEffectiveExercise(exercise, exerciseProgress))).length;
  return expected > 0 && completed === expected;
};

export const getSessionCompletion = (workout, progress, dateKey, workoutName) => {
  const exercises = workout?.exercises || [];
  return exercises.reduce((summary, exercise, index) => {
    const id = `${dateKey}-${workoutName}-${index}`;
    const exerciseProgress = progress?.[id] || {};
    const expected = getExpectedSetCount(exercise, exerciseProgress.actualSets);
    const completed = getActiveSessionSets(exercise, exerciseProgress).filter(set => isSetCompleted(set) && isValidSet(set, getEffectiveExercise(exercise, exerciseProgress))).length;
    const skipped = exerciseProgress.skipped === true;
    return {
      totalSets: summary.totalSets + expected,
      completedSets: summary.completedSets + completed,
      incompleteSets: summary.incompleteSets + (skipped ? 0 : Math.max(0, expected - completed)),
      skippedExercises: summary.skippedExercises + (skipped ? 1 : 0),
      completedExercises: summary.completedExercises + (isExerciseCompleted(exercise, exerciseProgress) ? 1 : 0),
    };
  }, { totalSets: 0, completedSets: 0, incompleteSets: 0, skippedExercises: 0, completedExercises: 0 });
};

export const calculateCompletedVolume = (sets = [], exercise = {}) => sets.reduce((total, set) => {
  if (!isSetCompleted(set)) return total;
  return total + calculateSetCanonicalVolume(set, exercise);
}, 0);

export const createSessionId = () => globalThis.crypto?.randomUUID?.()
  || `session-${Date.now()}-${Math.random().toString(16).slice(2)}`;

export function matchesProgressKey(key, prefix) {
  return key.startsWith(prefix) && /^\d+$/.test(key.slice(prefix.length));
}

export const getSessionProgress = (progress = {}, dateKey, workoutName) => {
  const prefix = `${dateKey}-${workoutName}-`;
  return Object.fromEntries(Object.entries(progress).filter(([key]) => matchesProgressKey(key, prefix)));
};

export const buildSessionExercises = (workout, progress, dateKey, workoutName) => (
  (workout?.exercises || []).map((exercise, index) => {
    const id = `${dateKey}-${workoutName}-${index}`;
    const exerciseProgress = progress?.[id] || {};
    const effectiveExercise = getEffectiveExercise(exercise, exerciseProgress);
    const loadMode = getSetLoadMode({}, effectiveExercise);
    const performedName = effectiveExercise.name;
    const expectedSets = getExpectedSetCount(exercise, exerciseProgress.actualSets);
    return {
      name: performedName,
      exerciseId: effectiveExercise.exerciseId || catalogItem(performedName)?.id,
      plannedName: exercise.plannedName || exercise.name,
      performedName,
      sets: getActiveSessionSets(exercise, exerciseProgress).map((set) => ({
        ...set,
        loadMode: exerciseProgress.swappedName ? loadMode : set.loadMode || loadMode,
        barWeight: exerciseProgress.swappedName
          ? effectiveExercise.barWeight ?? null
          : set.barWeight ?? exercise.barWeight ?? null,
      })),
      skipped: exerciseProgress.skipped === true && !getActiveSessionSets(exercise, exerciseProgress).some(isSetCompleted),
      actualSets: expectedSets,
      loadMode,
      barWeight: effectiveExercise.barWeight ?? null,
    };
  })
);

// Change display order only. Set data, swaps and timers keep the original index.
export function sessionOrder(workout) {
  const indices = (workout?.exercises || []).map((_, index) => index);
  const order = Array.isArray(workout?.displayOrder) ? workout.displayOrder : [];
  return [...new Set([...order.filter(i => indices.includes(i)), ...indices])];
}

export function moveSessionExercise(workout, index, delta) {
  const order = sessionOrder(workout);
  const from = order.indexOf(index);
  const to = from + delta;
  if (from < 0 || ![-1, 1].includes(delta) || to < 0 || to >= order.length) return workout;
  [order[to], order[from]] = [order[from], order[to]];
  return { ...workout, displayOrder: order };
}

export function createHistoryEdit(entry, activeDay, selectedDate) {
  const workoutSnapshot = {
    title: entry.workoutTitle || entry.workoutName,
    focus: entry.workoutFocus || '',
    exercises: (entry.exercises || []).map((exercise) => ({
      name: exercise.name,
      plannedName: exercise.plannedName || exercise.name,
      exerciseId: exercise.exerciseId,
      sets: exercise.actualSets || `${Math.max(1, exercise.sets?.length || 1)}x`,
      note: exercise.note || '',
      alternatives: exercise.alternatives || [],
      loadMode: exercise.loadMode,
      barWeight: exercise.barWeight ?? null,
    })),
  };
  const restoredProgress = Object.fromEntries((entry.exercises || []).map((exercise, index) => [
    `${entry.dateKey}-${entry.workoutName}-${index}`,
    {
      sets: exercise.sets || [],
      actualSets: exercise.actualSets,
      skipped: exercise.skipped === true,
    },
  ]));
  return {
    sessionId: entry.sessionId,
    workoutName: entry.workoutName,
    workoutTitle: entry.workoutTitle,
    workoutFocus: entry.workoutFocus,
    workoutSnapshot,
    dateKey: entry.dateKey,
    elapsedSeconds: entry.duration,
    note: entry.note,
    progress: restoredProgress,
    bossEncounter: entry.bossEncounter,
    editTarget: {
      revisionToken: entry.reportSnapshot?.revisionToken,
      sessionId: entry.sessionId,
      id: entry.id,
      localId: entry.localId,
      previousWorkoutName: activeDay,
      previousDate: selectedDate,
    },
  };
}
