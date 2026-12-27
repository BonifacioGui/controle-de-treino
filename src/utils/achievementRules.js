import { getCanonicalLoad, getPerformanceLoadMode, isCanonicalLoadMode, isValidSet, LOAD_MODES } from './loadModel';
import { parseDecimalInput } from './numberUtils';
import { calculate1RM } from './workoutUtils';
import { catalogItem } from '../data/exerciseCatalog';
import { getCanonicalName } from './exerciseParser';

function metrics(exercises) {
  const groups = new Map();
  for (const [index, exercise] of exercises.entries()) {
    if (exercise.skipped) continue;
    const identity = exercise.exerciseId || catalogItem(exercise.name)?.id
      || catalogItem(getCanonicalName(exercise.name))?.id || getCanonicalName(exercise.name);
    for (const set of exercise.sets || []) {
      if (!set?.completed || set.technique === 'warmup' || !isValidSet(set, exercise)) continue;
      const mode = getPerformanceLoadMode(set, exercise);
      const key = JSON.stringify([identity, mode]);
      const group = groups.get(key) || { name: exercise.name, mode, values: new Map(), count: 0 };
      groups.set(key, group);
      group.count++;
      group.lastIndex = index;
      const values = group.values;
      const best = (type, value) => values.set(type, Math.max(values.get(type) ?? -Infinity, value));
      const reps = parseDecimalInput(set.reps);
      if (isCanonicalLoadMode(mode)) {
        const load = getCanonicalLoad(set, { ...exercise, loadMode: mode });
        if (!(load > 0)) continue;
        best('Carga', load);
        best(`Repetições@${load}`, reps);
        values.set('Volume', (values.get('Volume') || 0) + load * reps);
        if (reps <= 10) best('1RM estimado', reps === 1 ? load : calculate1RM(load, reps));
      } else if (mode === LOAD_MODES.assisted) {
        best(`Menor assistência@${reps}`, -parseDecimalInput(set.weight));
      } else if (mode === LOAD_MODES.duration) best('Tempo', parseDecimalInput(set.duration));
      else if (mode === LOAD_MODES.distance) best('Distância', parseDecimalInput(set.distance));
      else best('Repetições', reps);
    }
  }
  return groups;
}

// One reward per exercise and mode. Different bests remain visible as labels.
export function addBenchmarks(references, exercises) {
  for (const [key, group] of metrics(exercises)) {
    const previous = references.get(key) || new Map();
    references.set(key, previous);
    for (const [type, value] of group.values) previous.set(type, Math.max(previous.get(type) ?? -Infinity, value));
  }
}

export function evaluatePerformance(exercises, history = [], references = new Map()) {
  return comparePerformance(exercises, buildBenchmarks(history, references));
}

export function buildBenchmarks(history, references = new Map()) {
  for (const session of history) addBenchmarks(references, session.exercises || []);
  return references;
}

// Repeated exercises share a single reward. Show it on the last contributing card.
export function liveRecordTypes(exercises, references) {
  const byIndex = new Map();
  comparePerformance(exercises, references, byIndex);
  return byIndex;
}

function comparePerformance(exercises, references, byIndex) {
  const current = metrics(exercises);
  const records = [];
  let completed = 0;
  let relative = 0;
  let progress = 0;
  for (const [key, group] of current) {
    const prior = references.get(key);
    completed += group.count;
    const types = new Set();
    let ratio = 0;
    for (const [type, value] of group.values) {
      if (!prior?.has(type)) continue;
      const benchmark = prior.get(type);
      if (value > benchmark) types.add(type.split('@')[0]);
      const fraction = benchmark > 0 ? value / benchmark : (1 - benchmark) / (1 - value);
      ratio = Math.max(ratio, Math.min(1, fraction));
    }
    relative += prior ? ratio : 1;
    if (types.size) {
      const record = { name: group.name, mode: group.mode, types: [...types] };
      records.push(record);
      byIndex?.set(group.lastIndex, record.types);
      progress++;
    }
  }
  return { completed, records, relative: relative / (current.size || 1), progress: progress / (current.size || 1) };
}

export function earnedSessionXp({ completed, relative, progress, records }, bonus = 0) {
  if (!completed) return 0;
  return 50 + Math.min(100, completed * 5) + Math.round(75 * progress + 50 * relative)
    + Math.min(50, records.length * 10) + bonus;
}
