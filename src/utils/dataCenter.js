import { getLocalDateKey } from './dateUtils';
import { HISTORY_SYNC_STATUS, isPendingHistoryEntry, getVisibleHistory } from './historySync';
import { readBackupPlan } from './planRestore';
import { getSoloBackup } from './storage';
import { toSupabaseHistoryRow } from './historyModel';

export function summarizeQueue(history, planSync) {
  const pending = history.filter(isPendingHistoryEntry);
  const deletions = pending.filter(row => row.syncStatus === HISTORY_SYNC_STATUS.delete).length;
  return { workouts: pending.length - deletions, deletions, plan: Boolean(planSync.dirty || planSync.conflict) };
}

export function dataStatus(status, pending, schemaReady, conflict) {
  if (conflict) return 'conflict';
  if (!schemaReady) return 'migration-required';
  return status === 'synced' && pending ? 'pending' : status;
}

export function inspectBackup(text) {
  const backup = JSON.parse(text);
  const { workoutPlan, history, bodyHistory } = backup?.data || {};
  if (![3, 4].includes(backup?.version) || !Array.isArray(history) || !Array.isArray(bodyHistory)
    || !workoutPlan || typeof workoutPlan !== 'object' || Array.isArray(workoutPlan)
    || !history.every(row => row && Array.isArray(row.exercises))
    || !bodyHistory.every(row => row && typeof row === 'object' && !Array.isArray(row))) {
    throw new Error('Arquivo incompatível.');
  }
  const plan = Object.keys(workoutPlan).length ? readBackupPlan(text) : null;
  return { workouts: getVisibleHistory(history).length, measurements: bodyHistory.length, plan };
}

export function downloadBackup(userId, snapshot = getSoloBackup(userId)) {
  const data = JSON.stringify(snapshot, null, 2);
  const url = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `solo-backup-v4-${getLocalDateKey()}.json`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Do not retry without session_id and report_snapshot. A partial write would
// lose the identity needed to reconcile a retry or a later correction.
export async function writeHistoryChecked(operation, entry, userId) {
  const result = await operation(toSupabaseHistoryRow(entry, userId));
  if (result.error) return result;
  const row = result.data;
  if (row?.id == null || row.user_id !== userId || (entry.sessionId && row.session_id !== entry.sessionId)
    || (entry.reportSnapshot?.revisionToken && row.report_snapshot?.revisionToken !== entry.reportSnapshot.revisionToken)) {
    throw new Error('A nuvem não confirmou a versão enviada.');
  }
  return result;
}

export function deferUpdate({ isHydrated, sessionActive, hasPendingChanges, syncStatus }) {
  return !isHydrated || sessionActive || hasPendingChanges || syncStatus === 'syncing';
}
