import { demo, plans, exerciseId } from './model';
import { byExercise } from './catalog';
import { measurement } from './body';
import { parseGoal } from './progression';

export const key = 'solo.reborn.1';
export const previous = key + '.previous';
export const undo = key + '.before-import';
export const damaged = key + '.unreadable';
const format = 'solo-reborn';
export const limit = 12 * 1024 * 1024;

const object = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const integer = (n, min, max) => Number.isInteger(n) && n >= min && n <= max;
const planId = (id) => integer(id, 0, plans.length - 1);
const timestamp = (n) => integer(n, 1, 8640000000000000);
const optional = (x, test) => x == null || test(x);
const text = (s) => typeof s === 'string' && s.length <= 200;
const numeric = (n) => Number.isFinite(n) && n >= 0 && n <= 9999.99;
const draft = (v) => typeof v === 'string' && v.length <= 100;

function check(ok) {
  if (!ok) throw Error('Dados incompletos ou incompatíveis com o SOLO Reborn.');
}

function validateRows(rows, id, mode) {
  const moves = plans[id].moves;
  check(Array.isArray(rows) && rows.length && rows.length <= moves.length * 8);
  const slots = new Set();
  const ids = new Map();
  for (const row of rows) {
    check(object(row) && text(row.name) && row.name.trim() && integer(row.index, 0, moves.length - 1)
      && integer(row.n, 0, 7) && typeof row.done === 'boolean');
    const move = exerciseId(row);
    check(byExercise.has(move));
    check(!ids.has(row.index) || ids.get(row.index) === move);
    ids.set(row.index, move);
    const slot = move + '/' + row.n;
    check(!slots.has(slot));
    slots.add(slot);
    if (mode === 'history') check(row.done);
    if (mode === 'template') check(!row.done);
    const pending = mode === 'session' && !row.done;
    check(numeric(row.kg) || (pending && draft(row.kg)));
    check(integer(row.reps, 1, 999) || (pending && draft(row.reps)));
  }
  check(new Set(ids.values()).size === ids.size);
  if (mode !== 'history') {
    check(ids.size === moves.length);
    rows.forEach((r, i) => {
      const prev = rows[i - 1];
      check(r.index === prev?.index ? r.n === prev.n + 1 : r.n === 0 && r.index === (prev?.index ?? -1) + 1);
    });
  }
  return slots;
}

function validateGoals(goals) {
  if (goals == null) return;
  check(object(goals));
  for (const [id, g] of Object.entries(goals)) {
    check(byExercise.has(id) && object(g) && parseGoal(g) && Number.isInteger(g.min)
      && Number.isInteger(g.max) && numeric(g.step));
  }
}

function validateExerciseData(entry) {
  validateGoals(entry.goals);
  if (entry.effort != null) {
    check(object(entry.effort) && Object.values(entry.effort).every((v) => [null, 'reserve', 'limit'].includes(v)));
  }
}

export function validate(state) {
  check(object(state) && planId(state.id) && Array.isArray(state.history) && object(state.templates)
    && typeof state.rpg === 'boolean' && integer(state.goal, 1, 7) && integer(state.rest, 0, 3600)
    && (state.session === null || object(state.session)));
  for (const prop of ['name','fighter','look','title','frame']) check(optional(state[prop], text));
  for (const entry of state.history) {
    check(object(entry) && planId(entry.id) && timestamp(entry.at) && integer(entry.seconds, 0, Number.MAX_SAFE_INTEGER)
      && optional(entry.demo, (v) => typeof v === 'boolean'));
    const slots = validateRows(entry.rows, entry.id, 'history');
    if (entry.planned != null) {
      check(Array.isArray(entry.planned) && entry.planned.every(text) &&
        new Set(entry.planned).size === entry.planned.length && [...slots].every((slot) => entry.planned.includes(slot)));
    }
    validateExerciseData(entry);
  }
  for (const [id, rows] of Object.entries(state.templates)) {
    check(planId(+id) && String(+id) === id);
    validateRows(rows, +id, 'template');
  }
  if (state.goals != null) {
    check(object(state.goals));
    Object.values(state.goals).forEach(validateGoals);
  }
  const s = state.session;
  if (s) {
    check(planId(s.id) && integer(s.index, 0, plans[s.id].moves.length - 1)
      && timestamp(s.start) && (s.rest === 0 || timestamp(s.rest)));
    validateRows(s.rows, s.id, 'session');
    validateExerciseData(s);
    // Transient undo buffers must never inject unchecked rows after an import.
    if (s.beforeSuggestion != null) {
      check(object(s.beforeSuggestion));
      for (const [id, group] of Object.entries(s.beforeSuggestion)) {
        if (group == null) continue;
        const current = s.rows.filter((r) => exerciseId(r) === id);
        check(Array.isArray(group) && current.length && current.length === group.length &&
          group.every((r, n) => object(r) && r.n === n && r.index === current[n].index &&
            r.done === false && text(r.name) && exerciseId(r) === id && numeric(r.kg) && integer(r.reps, 1, 999)));
      }
    }
  }
  if (state.measurements != null) {
    check(Array.isArray(state.measurements));
    for (const m of state.measurements) {
      check(object(m) && text(m.date));
      const normalized = measurement(m, '9999-12-31');
      check(Object.keys(m).every((k) => normalized[k] === m[k]));
    }
  }
  check(optional(state.friends, (list) => Array.isArray(list) && list.every((f) =>
    object(f) && text(f.alias) && text(f.week) && integer(f.days, 0, 7))));
  return state;
}

export function encode(data, at = Date.now()) {
  return JSON.stringify({ format, version: 1, at, data });
}

export function decode(raw, maxSize = limit) {
  check(typeof raw === 'string' && raw.length <= maxSize);
  const file = JSON.parse(raw);
  if (object(file) && ('format' in file || 'version' in file)) {
    check(file.format === format && file.version === 1 && timestamp(file.at));
    return { data: validate(file.data), at: file.at };
  }
  return { data: validate(file), at: null };
}

export function openStore(storage) {
  const raw = storage.getItem(key);
  if (raw === null) {
    if ([previous, undo, damaged].some((slot) => storage.getItem(slot) !== null))
      return { raw, recovery: true };
    return { raw, data: demo() };
  }
  try {
    return { raw, data: decode(raw).data };
  } catch {
    return { raw, recovery: true };
  }
}

export function commit(storage, expected, data, { checkpoint = false, restore = false } = {}) {
  const raw = JSON.stringify(data);
  if (restore) decode(raw);
  if (storage.getItem(key) !== expected) throw Error('Os dados mudaram em outra aba. Recarregue antes de continuar.');
  let slot, prior;
  if (expected !== null && (restore || checkpoint)) {
    let copy;
    try { copy = decode(expected).data; } catch {
      if (!restore) throw Error('O registro anterior precisa de recuperação.');
    }
    slot = copy ? (restore ? undo : previous) : damaged;
    prior = storage.getItem(slot);
    storage.setItem(slot, copy ? encode(copy) : expected);
  }
  try {
    if (storage.getItem(key) !== expected) throw Error('Outra aba alterou o histórico. Recarregue antes de continuar.');
    storage.setItem(key, raw);
  } catch (err) {
    // If the main write exceeds quota, retain the older recovery point as well.
    if (slot && storage.getItem(key) === expected) {
      if (prior === null) storage.removeItem(slot);
      else storage.setItem(slot, prior);
    }
    throw err;
  }
  return raw;
}

export function checkpointNeeded(old, next) {
  return old.history !== next.history || old.templates !== next.templates ||
    old.measurements !== next.measurements || (old.session && !next.session) ||
    (old.session && next.session &&
      old.session.rows.filter((r) => r.done).length !== next.session.rows.filter((r) => r.done).length);
}
