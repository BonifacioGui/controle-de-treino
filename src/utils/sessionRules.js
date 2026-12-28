import { isValidSet } from './loadModel';

export const matchesSession = (entry, target) => Boolean(target && (
  (target.localId && entry.localId === target.localId)
  || (target.sessionId && entry.sessionId === target.sessionId)
  || (target.id != null && target.id !== '' && entry.id === target.id)
));

// History is newest first. For old entries without timestamps keep the existing order.
export const recordedAt = (entry) => entry.reportSnapshot?.recordedAt
  || Math.max(0, ...(entry.exercises || []).flatMap(ex => (ex.sets || []).map(set => Number(set.finishedAt) || 0)));

export function previousHistory(history, date, target) {
  const position = target ? history.findIndex(entry => matchesSession(entry, target)) : -1;
  return history.filter((entry, index) => entry.dateKey < date ||
    (entry.dateKey === date && (!target || (position >= 0 && index > position))));
}

export function validateSession(exercises) {
  let count = 0;
  for (const exercise of exercises) {
    for (const [index, set] of exercise.sets.entries()) {
      if (!set.completed) continue;
      if (!isValidSet(set, exercise)) {
        throw new Error(`Revise a série ${index + 1} de ${exercise.name} antes de finalizar.`);
      }
      count++;
    }
  }
  if (!count) throw new Error('Conclua ao menos uma série válida antes de finalizar o treino.');
  return count;
}

// A tab can close between the local history commit and removal of its draft.
export function recoverSession(draft, history) {
  if (!draft || draft.status === 'completed') return null;
  if (!draft.editTarget && draft.sessionId && history.some(entry => entry.sessionId === draft.sessionId)) return null;
  if (draft.status === 'finishing') return { ...draft, status: 'paused', startedAt: null };
  return draft;
}
