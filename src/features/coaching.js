import { getLocalDateKey, parseLocalDateKey, daysBetweenLocalDates } from '../utils/dateUtils';
import { getVolumeMuscleGroup, lastTrainingByGroup } from '../utils/muscleVolumeModel';
import { isValidSet, getPerformanceLoadMode, getCanonicalLoad } from '../utils/loadModel';
import { movementKey, movementLabel } from '../utils/workoutUtils';
import { getExpectedSetCount } from '../utils/sessionModel';

export const groupOf = (ex) => getVolumeMuscleGroup(ex.performedName || ex.name);
const valid = (set, ex) => set.completed && set.technique !== 'warmup' && isValidSet(set, ex);
const sum = (list) => list.reduce((a, b) => a + b, 0);
export function week(history, date = getLocalDateKey(), offset = 0) {
  const weekday = ((parseLocalDateKey(date) || new Date()).getDay() + 6) % 7;
  const rows = history.filter((row) => {
    const d = daysBetweenLocalDates(row.dateKey, date);
    return d !== null && d >= offset * 7 && d <= offset * 7 + weekday && row.syncStatus !== 'pending-delete';
  });
  const groups = {},
    best = new Map();
  for (const row of rows)
    for (const ex of row.exercises || []) {
      if (ex.skipped) continue;
      const group = groupOf(ex);
      for (const set of ex.sets || []) {
        if (!valid(set, ex)) continue;
        groups[group] = (groups[group] || 0) + 1;
        const mode = getPerformanceLoadMode(set, ex);
        const kg = getCanonicalLoad(set, { ...ex, loadMode: mode });
        const performed = ex.performedName || ex.name;
        const name = movementLabel(performed);
        const key = JSON.stringify([
          ex.performedName ? movementKey(performed) : ex.exerciseId || movementKey(performed),
          mode,
        ]);
        if (kg > (best.get(key)?.kg || 0)) best.set(key, { kg, name });
      }
    }
  return {
    rows,
    groups,
    best,
    sets: sum(Object.values(groups)),
    records: sum(rows.map((r) => r.prsBroken || 0)),
    days: new Set(rows.map((row) => row.dateKey)).size,
  };
}

export function weeklyReport(history, date, plan) {
  const current = week(history, date);
  const previous = week(history, date, 1);
  const gains = [...current.best]
    .flatMap(([key, item]) => {
      const before = previous.best.get(key)?.kg;
      return before ? [{ ...item, before, percent: Math.round(100 * (item.kg / before - 1)) }] : [];
    })
    .sort((a, b) => b.percent - a.percent);
  const planned = {};
  for (const day of Object.values(plan || {}))
    for (const ex of day.exercises || []) {
      const group = groupOf(ex);
      planned[group] = (planned[group] || 0) + getExpectedSetCount(ex);
    }
  return { current, previous, gains, planned };
}

export function todayPlan(plan, history, date, active) {
  const past = history
    .filter((row) => row.dateKey <= date && row.syncStatus !== 'pending-delete')
    .sort((a, b) => b.dateKey.localeCompare(a.dateKey));
  const keys = Object.keys(plan || {}).filter((key) => plan[key]?.exercises?.length);
  const last = past.find((row) => keys.includes(row.workoutName));
  const next = (keys.indexOf(last?.workoutName) + 1) % keys.length;
  const rotation = keys.slice(next).concat(keys.slice(0, next));
  const intervals = lastTrainingByGroup(past, date);
  const groups = (key) =>
    [...new Set((plan[key]?.exercises || []).map(groupOf))].filter((g) => g !== 'OUTROS');
  const gap = intervals
    .filter((i) => i.days >= 10 && keys.some((key) => groups(key).includes(i.group)))
    .sort((a, b) => b.days - a.days)[0];
  const available = rotation.filter(
    (key) => !past.some((row) => row.workoutName === key && daysBetweenLocalDates(row.dateKey, date) < 3),
  );
  const recommended =
    available.find((key) => groups(key).includes(gap?.group)) || available[0] || rotation[0];
  const samples = past
    .filter((r) => r.workoutName === active && !r.partial && r.duration > 0)
    .slice(0, 5)
    .map((r) => r.duration)
    .sort((a, b) => a - b);
  const n = samples.length;
  const minutes = n
    ? Math.max(1, Math.round((samples[Math.floor((n - 1) / 2)] + samples[Math.floor(n / 2)]) / 120))
    : null;
  const yesterday = intervals
    .filter((i) => i.days === 1)
    .map((i) => i.group.toLowerCase())
    .slice(0, 2);
  const note = gap
    ? `Há ${gap.days} dias sem treinar ${gap.group.toLowerCase()}.`
    : yesterday.length
      ? `Ontem você treinou ${yesterday.join(' e ')}.`
      : '';
  return {
    recommended,
    groups: groups(active),
    minutes,
    note,
    samples: n,
    sessions: week(past, date).rows.length,
  };
}
