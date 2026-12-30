import { normalizeLocalDateKey } from './dateUtils';
import { normalizeHistory } from './historyModel';
import { getVisibleHistory } from './historySync';
import { inspectBackup } from './dataCenter';
import { getUserStorageKey, STORAGE_KEYS } from './storage';
import { recoverSession } from './sessionRules';

const pointer = 'solo-beta:profiles';
const object = value => value && typeof value === 'object' && !Array.isArray(value);
const valid = condition => { if (!condition) throw new Error('Backup inválido ou incompatível.'); };

export function betaProfiles(store = localStorage) {
  return JSON.parse(store.getItem(pointer) || '["beta-local"]');
}

function validateExercise(ex, historical) {
  valid(object(ex) && typeof ex.name === 'string' && ex.name.trim());
  if (historical) valid(Array.isArray(ex.sets) && ex.sets.every(object));
  else valid(!ex.alternatives || Array.isArray(ex.alternatives));
}

export function prepareRestore(text) {
  const summary = inspectBackup(text);
  const { data, exportedAt } = JSON.parse(text, (key, value) => {
    valid(!['__proto__', 'constructor', 'prototype'].includes(key));
    return value;
  });
  for (const day of Object.values(data.workoutPlan)) {
    day.exercises.forEach(ex => validateExercise(ex, false));
  }
  const ids = new Set();
  for (const row of getVisibleHistory(data.history)) {
    valid(normalizeLocalDateKey(row.dateKey || row.workout_date || row.date));
    row.exercises.forEach(ex => validateExercise(ex, true));
    for (const key of ['sessionId','localId','id']) {
      if (row[key] == null) continue;
      const id = key + ':' + row[key];
      valid(!ids.has(id));
      ids.add(id);
    }
  }
  const history = normalizeHistory(getVisibleHistory(data.history));
  const bodyHistory = data.bodyHistory.map((row, i) => {
    const date = normalizeLocalDateKey(row.date);
    valid(date);
    const copy = { ...row, date, id: row.id ?? 'measure-' + i };
    delete copy.user_id;
    return copy;
  });
  const values = { history, bodyHistory, workoutPlan: data.workoutPlan, activeDay: data.activeDay || '' };
  valid(typeof values.activeDay === 'string');
  for (const key of ['progress', 'questData', 'settings', 'notifications']) {
    valid(data[key] == null || object(data[key]));
    values[key] = data[key] || {};
  }
  for (const key of ['quests', 'planBackups']) {
    valid(data[key] == null || (Array.isArray(data[key]) && data[key].every(object)));
    values[key] = data[key] || [];
  }
  const session = recoverSession(data.activeSession, history);
  if (session && session.status !== 'idle') {
    valid(['paused','active'].includes(session.status) && typeof session.workoutName === 'string');
    if (session.workoutSnapshot) {
      valid(Array.isArray(session.workoutSnapshot.exercises));
      session.workoutSnapshot.exercises.forEach(ex => validateExercise(ex, false));
    }
    const elapsed = session.status === 'active' && session.startedAt
      ? Math.max(0, Math.floor((Date.parse(exportedAt) - session.startedAt) / 1000)) : 0;
    values.activeSession = { ...session, status: 'paused', startedAt: null,
      elapsedSeconds: (Number(session.elapsedSeconds) || 0) + (elapsed || 0) };
  }
  // An expired rest alarm must never fire on the receiving device.
  if (values.activeSession && data.restTimer?.endTime > Date.now()) values.restTimer = data.restTimer;
  return { ...summary, values };
}

// Commit only after all keys are durable. Undo swaps profiles, never records.
export function restoreBeta(values, current, store = localStorage) {
  const profiles = betaProfiles(store);
  valid(current === profiles[0] && !store.getItem(getUserStorageKey(current, STORAGE_KEYS.activeSession)));
  const next = 'beta-' + crypto.randomUUID();
  const written = [];
  try {
    for (const [name, value] of Object.entries({ ...values, migrationVersion: 4 })) {
      const key = getUserStorageKey(next, STORAGE_KEYS[name]);
      const raw = name === 'activeDay' ? value : JSON.stringify(value);
      store.setItem(key, raw);
      written.push(key);
      valid(store.getItem(key) === raw);
    }
    valid(betaProfiles(store)[0] === current);
    store.setItem(pointer, JSON.stringify([next, ...profiles]));
  } catch (err) {
    written.forEach(key => store.removeItem(key));
    throw err;
  }
  return next;
}

export function switchBeta(current, target, store = localStorage) {
  const profiles = betaProfiles(store);
  valid(current === profiles[0] && profiles.includes(target));
  valid(!store.getItem(getUserStorageKey(current, STORAGE_KEYS.activeSession)));
  store.setItem(pointer, JSON.stringify([target, ...profiles.filter(id => id !== target)]));
}
