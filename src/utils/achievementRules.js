import { getCanonicalLoad, getPerformanceLoadMode, isCanonicalLoadMode, isValidSet, LOAD_MODES } from './loadModel';
import { parseDecimalInput } from './numberUtils';
import { calculate1RM, movementKey } from './workoutUtils';

function metrics(exercises) {
  const groups = new Map();
  for (const [index, exercise] of exercises.entries()) {
    if (exercise.skipped) continue;
    const identity = exercise.exerciseId || movementKey(exercise.name);
    for (const set of exercise.sets || []) {
      if (!set?.completed || set.technique === 'warmup' || !isValidSet(set, exercise)) continue;
      const mode = getPerformanceLoadMode(set, exercise);
      const load = isCanonicalLoadMode(mode) ? getCanonicalLoad(set, { ...exercise, loadMode: mode }) : null;
      if (isCanonicalLoadMode(mode) && !(load > 0)) continue;
      const key = JSON.stringify([identity, mode]);
      const group = groups.get(key) || { name: exercise.name, mode, values: new Map(), owners: new Map(), count: 0 };
      groups.set(key, group);
      group.count++;
      const values = group.values;
      const best = (type, value) => {
        if (value <= (values.get(type) ?? -Infinity)) return;
        values.set(type, value);
        group.owners.set(type, index);
      };
      const reps = parseDecimalInput(set.reps);
      if (isCanonicalLoadMode(mode)) {
        best('Carga', load);
        best(`Repetições@${load}`, reps);
        group.owners.set('Volume', index);
        values.set('Volume', (values.get('Volume') || 0) + load * reps);
        const estimate = calculate1RM(load, reps);
        if (estimate !== null) best('1RM estimado', estimate);
      } else if (mode === LOAD_MODES.assisted) {
        const assistance = parseDecimalInput(set.weight);
        best(`Menor assistência@${reps}`, -assistance);
        best(`Repetições@${assistance}`, reps);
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

// Repeated exercises share a single reward. Each metric belongs to its contributing card.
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
      // Equal fractional totals may differ by a few floating point units.
      const tolerance = 1e-10 * Math.max(1, Math.abs(benchmark));
      if (value - benchmark > tolerance) {
        const label = type.split('@')[0];
        types.add(label);
        if (byIndex) {
          const owner = group.owners.get(type);
          const labels = byIndex.get(owner) || [];
          if (!labels.includes(label)) labels.push(label);
          byIndex.set(owner, labels);
        }
      }
      const fraction = benchmark > 0 ? value / benchmark : (1 - benchmark) / (1 - value);
      ratio = Math.max(ratio, Math.min(1, fraction));
    }
    relative += prior ? ratio : 1;
    if (types.size) {
      const record = { name: group.name, mode: group.mode, types: [...types] };
      records.push(record);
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
