import { getCanonicalLoad, getSetLoadMode, isCanonicalLoadMode, LOAD_MODES } from './loadModel';
import { parseDecimalInput, parsePositiveInteger } from './numberUtils';

function comparable(row, mode, count, plan) {
  if (!row?.comparable || row.best.mode !== mode || row.sets.length !== count) return false;
  return row.sets.every(set => {
    const effort = parseDecimalInput(set.rpe);
    const bar = parseDecimalInput(set.barWeight ?? row.best.exercise.barWeight ?? 20);
    return (!set.technique || set.technique === 'standard')
      && getCanonicalLoad(set, row.best.exercise) === row.best.canonicalLoad
      && (mode !== LOAD_MODES.perSide || bar === parseDecimalInput(plan.barWeight ?? 20))
      && (set.rpe == null || set.rpe === '' || (effort > 0 && effort <= 8));
  });
}

// A target is a draft. Never infer what increments exist at the gym.
export function nextGoal([last, prior], plan) {
  const target = String(plan.sets || '').match(/^\s*(\d+)\s*[x×]\s*(\d+)(?:\s*[-–]\s*(\d+))?\s*$/i);
  if (!target || !last) return null;
  const count = Number(target[1]), low = Number(target[2]), high = Number(target[3] || target[2]);
  const mode = last.best.mode;
  if (!count || count > 30 || !low || high < low || !Number.isSafeInteger(high)
    || !isCanonicalLoadMode(mode) || getSetLoadMode({}, plan) !== mode
    || !comparable(last, mode, count, plan)) return null;
  const reps = last.sets.map(set => parsePositiveInteger(set.reps));
  const weight = parseDecimalInput(last.best.set.weight);
  if (reps.some(n => n < low)) return null;
  if (reps.every(n => n >= high)) {
    if (!comparable(prior, mode, count, plan) || prior.best.canonicalLoad !== last.best.canonicalLoad
      || !prior.sets.every(set => parsePositiveInteger(set.reps) >= high)) return null;
    return { kind:'load', weight, reps:reps.map(() => low), mode };
  }
  if (reps.some(n => n > high)) return null;
  const index = reps.indexOf(Math.min(...reps));
  reps[index]++;
  return { kind:'reps', weight, reps, index, mode };
}

export function goalDraft(goal, input) {
  const weight = goal.kind === 'load' ? parseDecimalInput(input) : goal.weight;
  if (weight === null || (goal.kind === 'load' && weight <= goal.weight)) return null;
  return goal.reps.map(reps => ({ weight, reps, completed:false }));
}

export function canApplyGoal(goal, progress, count) {
  return Boolean(goal && !progress.skipped && !progress.sets?.length && goal.reps.length === count);
}

// Undo is available only while every row still matches the original draft.
export function canUndoGoal(progress) {
  return Boolean(progress?.goalDraft && !progress.skipped
    && JSON.stringify(progress.sets) === JSON.stringify(progress.goalDraft));
}

export function changeGoal(progress, id, draft) {
  const current = progress[id] || {};
  if (draft) {
    if (current.skipped || current.sets?.length || !draft.length) return progress;
    return { ...progress, [id]: { ...current, sets:draft, goalDraft:draft } };
  }
  if (!canUndoGoal(current)) return progress;
  const next = { ...current };
  delete next.sets;
  delete next.goalDraft;
  return { ...progress, [id]:next };
}
