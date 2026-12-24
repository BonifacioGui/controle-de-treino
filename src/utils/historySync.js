import { normalizeHistory, sortHistoryNewestFirst } from './historyModel';

export const HISTORY_SYNC_STATUS = Object.freeze({
  synced: 'synced',
  create: 'pending-create',
  update: 'pending-update',
  delete: 'pending-delete',
});

export const sessionFingerprint = (entry) => entry.sessionId
  ? `session:${entry.sessionId}`
  : [
      entry.dateKey,
      entry.workoutName,
      Math.round(entry.totalVolume || 0),
      Math.round(entry.duration || 0),
    ].join(':');

export const isPendingHistoryEntry = (entry) => entry.syncStatus !== HISTORY_SYNC_STATUS.synced;
export const isVisibleHistoryEntry = (entry) => entry.syncStatus !== HISTORY_SYNC_STATUS.delete;

// Compare the observed revision on the server as part of the write itself.
export function guardHistoryWrite(query, entry) {
  return entry.baseRevisionToken
    ? query.eq('report_snapshot->>revisionToken', entry.baseRevisionToken)
    : query;
}

export const mergeCloudAndLocalHistory = (cloudEntries, localEntries) => {
  const local = normalizeHistory(localEntries);
  const byRemote = new Map(local.filter(entry => entry.id != null).map(entry => [entry.id, entry]));
  const bySession = new Map(local.filter(entry => entry.sessionId).map(entry => [entry.sessionId, entry]));
  const cloud = normalizeHistory(cloudEntries).map((entry) => ({
    ...entry,
    localId: byRemote.get(entry.id)?.localId || bySession.get(entry.sessionId)?.localId || entry.localId,
    syncStatus: HISTORY_SYNC_STATUS.synced,
  }));
  const acknowledged = new Set(cloud.map(row => row.reportSnapshot?.revisionToken).filter(Boolean));
  const pending = local.filter(isPendingHistoryEntry).filter(entry => (
    entry.syncStatus === HISTORY_SYNC_STATUS.delete || !acknowledged.has(entry.reportSnapshot?.revisionToken)
  )).map(entry => {
    // A create may already have reached the server before a second offline edit.
    if (!entry.sessionId || entry.id || entry.syncStatus !== HISTORY_SYNC_STATUS.create) return entry;
    const match = cloud.find(item => item.sessionId === entry.sessionId);
    if (!match || entry.localRevision <= 1) return entry;
    return { ...entry, id: match.id, syncStatus: HISTORY_SYNC_STATUS.update };
  });
  const remoteIdsReplacedLocally = new Set(
    pending
      .filter((entry) => entry.id && [HISTORY_SYNC_STATUS.update, HISTORY_SYNC_STATUS.delete].includes(entry.syncStatus))
      .map((entry) => String(entry.id)),
  );
  const deletedFingerprintsWithoutRemoteId = new Set(
    pending
      .filter((entry) => !entry.id && entry.syncStatus === HISTORY_SYNC_STATUS.delete)
      .map(sessionFingerprint),
  );
  const cloudFingerprints = new Set(cloud.map(sessionFingerprint));
  const pendingWithoutAlreadySyncedCreates = pending.filter((entry) => !(
    [HISTORY_SYNC_STATUS.create, 'pending'].includes(entry.syncStatus)
    && cloudFingerprints.has(sessionFingerprint(entry))
  ));
  const untouchedCloud = cloud.filter((entry) => (
    !remoteIdsReplacedLocally.has(String(entry.id))
    && !deletedFingerprintsWithoutRemoteId.has(sessionFingerprint(entry))
  ));

  return sortHistoryNewestFirst([...pendingWithoutAlreadySyncedCreates, ...untouchedCloud]);
};

export const getVisibleHistory = (history) => history.filter(isVisibleHistoryEntry);
