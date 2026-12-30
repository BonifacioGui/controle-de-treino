import { readHistoryPages } from '../utils/historySync';

let database;
function openDevice() {
  if (!database)
    database = new Promise((resolve, reject) => {
      const request = indexedDB.open('solo-device-v2', 1);
      request.onupgradeneeded = () => {
        for (const name of ['photos', 'history', 'versions', 'diagnostics'])
          request.result.createObjectStore(name);
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  return database;
}

export async function device(table, owner, method = 'get', value) {
  if (!owner) throw new Error('Conta necessária');
  const db = await openDevice();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(table, method === 'get' ? 'readonly' : 'readwrite');
    const store = tx.objectStore(table);
    const req = method === 'put' ? store.put(value, owner) : store.get(owner);
    tx.oncomplete = () => resolve(req.result);
    tx.onabort = () => reject(tx.error);
  });
}

export async function diagnose(userId, kind) {
  if (!userId) return;
  try {
    const rows = (await device('diagnostics', userId)) || [];
    await device('diagnostics', userId, 'put', [{ kind, at: Date.now() }, ...rows].slice(0, 20));
  } catch {
    /* Diagnostics must not block a workout. */
  }
}

export async function reconcileRows(index, cached, fetchRows) {
  const rows = new Map(cached.map((row) => [row.id, row]));
  const changed = index.filter(
    (item) => !item.revision || rows.get(item.id)?.report_snapshot?.revisionToken !== item.revision,
  );
  for (let start = 0; start < changed.length; start += 80) {
    const batch = changed.slice(start, start + 80);
    const received = await fetchRows(batch.map((row) => row.id));
    const byId = new Map(received.map((row) => [row.id, row]));
    for (const item of batch) {
      const row = byId.get(item.id);
      if (!row || (item.revision && row.report_snapshot?.revisionToken !== item.revision))
        throw new Error('O histórico mudou durante a leitura. Tente novamente.');
      rows.set(item.id, row);
    }
  }
  return index.map((item) => rows.get(item.id));
}

// The server index is authoritative for deletions. Local pending changes
// are merged by the existing queue after the entire read succeeds.
export async function readChanges(client, userId, signal) {
  const cached = await device('history', userId).catch(() => null);
  const query = (fields, ids) =>
    readHistoryPages((from, to) => {
      let request = client.from('workout_history').select(fields, { count: 'exact' }).eq('user_id', userId);
      if (ids) request = request.in('id', ids);
      return request
        .order('workout_date', { ascending: false })
        .order('id', { ascending: false })
        .range(from, to)
        .abortSignal(signal);
    });
  let rows;
  if (cached?.length) {
    const index = await query('id,revision:report_snapshot->>revisionToken');
    rows = await reconcileRows(index, cached, (ids) => query('*', ids));
  } else rows = await query('*');
  if (!signal.aborted) await device('history', userId, 'put', rows).catch(() => {});
  return rows;
}
