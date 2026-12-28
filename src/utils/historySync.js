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

export function resolveDeleteTarget(entry, candidates) {
  const matches = normalizeHistory(candidates || []).filter(candidate =>
    sessionFingerprint(candidate) === sessionFingerprint(entry));
  if (!matches.length) return null;
  if (matches.length > 1 || !entry.sessionId || !matches[0].id) {
    throw new Error('Exclusão ambígua. Não foi possível identificar a sessão com segurança.');
  }
  const token = entry.baseRevisionToken ?? entry.reportSnapshot?.revisionToken;
  if (!token || matches[0].reportSnapshot?.revisionToken !== token) {
    throw new Error('A sessão foi alterada em outro dispositivo.');
  }
  return { id: matches[0].id, baseRevisionToken: token };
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

// A retried upload may return two rows for one session. Keep the queue intact,
// but never count the same session twice for XP, volume or records.
export function getVisibleHistory(history) {
  const seen = new Map();
  const result = [];
  for (const entry of history) {
    if (!isVisibleHistoryEntry(entry)) continue;
    const id = entry.sessionId;
    if (!id || !seen.has(id)) {
      if (id) seen.set(id, result.length);
      result.push(entry);
      continue;
    }
    const index = seen.get(id);
    const other = result[index];
    if (isPendingHistoryEntry(entry) && !isPendingHistoryEntry(other)) result[index] = entry;
  }
  return result;
}

// A partial result must never replace the local history. Use the actual page
// length because the server may impose a smaller range than requested.
export async function readHistoryPages(readPage) {
  const rows = [];
  const seen = new Set();
  let total;
  do {
    const { data, count, error } = await readPage(rows.length, rows.length + 499);
    if (error) throw error;
    total ??= count;
    if (!Number.isSafeInteger(total) || total < 0 || count !== total || !Array.isArray(data)
      || (!data.length && rows.length < total) || rows.length + data.length > total) {
      throw new Error('Histórico incompleto. Tente sincronizar novamente.');
    }
    for (const row of data) {
      if (row.id == null || seen.has(row.id)) throw new Error('Histórico mudou durante a leitura.');
      seen.add(row.id);
      rows.push(row);
    }
  } while (rows.length < total);
  return rows;
}

export const retryDelay = attempt => [5000, 15000, 60000][attempt] ?? null;
