import { createSessionExercise } from './sessionModel';
import { LOAD_MODES } from './loadModel';

// Import only the plan. Never replay pending writes, credentials or rewards.
export function readBackupPlan(text) {
  const backup = JSON.parse(text);
  const plan = backup?.data?.workoutPlan;
  if (![3, 4].includes(backup?.version) || !plan || typeof plan !== 'object'
    || Array.isArray(plan) || !Object.keys(plan).length || Object.keys(plan).length > 100) {
    throw new Error('Backup sem ficha compatível.');
  }
  const string = value => typeof value === 'string' ? value.trim().slice(0, 500) : '';
  return Object.fromEntries(Object.entries(plan).map(([day, workout]) => {
    if (!day.trim() || day in Object.prototype || day.length > 100
      || !Array.isArray(workout?.exercises) || workout.exercises.length > 200) throw new Error('Ficha inválida.');
    const exercises = workout.exercises.map(ex => {
      if (!string(ex?.name)) throw new Error('Exercício inválido.');
      const rest = Number(ex.restSeconds);
      return createSessionExercise({
        name: string(ex.name), sets: string(ex.sets) || '3x10', note: string(ex.note),
        loadMode: Object.values(LOAD_MODES).includes(ex.loadMode) ? ex.loadMode : undefined,
        barWeight: typeof ex.barWeight === 'number' ? ex.barWeight : string(ex.barWeight) || undefined,
        restSeconds: ex.restSeconds != null && Number.isInteger(rest) && rest >= 0 && rest <= 3600 ? rest : 90,
        alternatives: Array.isArray(ex.alternatives)
          ? ex.alternatives.map(item => string(item?.name ?? item)).filter(Boolean) : [],
      });
    });
    return [day, { title: string(workout.title), focus: string(workout.focus), exercises }];
  }));
}

export function appendRecoveredPlan(current, plan) {
  const next = { ...current };
  for (const [day, workout] of Object.entries(plan)) {
    let key = day;
    for (let n = 2; key in next; n++) key = day + ' (' + n + ')';
    next[key] = workout;
  }
  return next;
}
