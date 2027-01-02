import { openDB } from 'idb';
import { key, openStore, checkpointNeeded, validate, encode, previous, undo, damaged } from './backup';

const stores = ['meta', 'sessions', 'workouts', 'plans', 'measurements', 'copies', 'outbox'];
const marker = key + '.indexed';
const copyKeys = [previous, undo, damaged];
const conflict = 'Outra aba salvou dados mais recentes. Recarregue o Reborn antes de continuar.';

async function transaction(db, work) {
  const tx = db.transaction(stores, 'readwrite');
  const done = tx.done;
  try {
    const result = await work(tx);
    await done;
    return result;
  } catch (err) {
    try { tx.abort(); } catch { /* already aborted */ }
    await done.catch(() => {});
    throw err;
  }
}

function split(data) {
  const { history, templates, goals, measurements, session, ...profile } = data;
  return { history, templates, goals, measurements, session, profile };
}

// Only metadata is queued. Sync requires a separate, explicit review.
async function persist(tx, data, old, revision, reset = false) {
  const { history, templates, goals, measurements, session, profile } = split(data);
  const modified = [];
  const jobs = [];
  if (reset) jobs.push(tx.objectStore('outbox').clear());
  if (!old || old.history !== history) {
    const rows = tx.objectStore('workouts');
    // Negative keys keep getAll() newest-first, including duplicate timestamps.
    const appended = old && history.length === old.history.length + 1 &&
      old.history.every((entry, i) => history[i + 1] === entry);
    if (appended) jobs.push(rows.add(history[0], -history.length));
    else {
      jobs.push(rows.clear());
      history.forEach((entry, i) => jobs.push(rows.put(entry, i - history.length)));
    }
    if (history.some((x) => !x.demo) || old?.history.some((x) => !x.demo)) modified.push('workouts');
  }
  if (!old || old.measurements !== measurements) {
    const body = tx.objectStore('measurements');
    jobs.push(body.clear());
    for (const entry of measurements ?? []) jobs.push(body.put(entry, entry.date));
    if (measurements?.length || old?.measurements?.length) modified.push('measurements');
  }
  if (!old || old.templates !== templates || old.goals !== goals) {
    jobs.push(tx.objectStore('plans').put({ templates, goals }, 'current'));
    if (Object.keys(templates).length || old && Object.keys(old.templates).length) modified.push('plans');
  }
  if (!old || old.session !== session) jobs.push(tx.objectStore('sessions').put(session, 'active'));
  if (old ? JSON.stringify(split(old).profile) !== JSON.stringify(profile) : history.some((x) => !x.demo) || profile.name)
    modified.push('profile');
  const time = Date.now();
  for (const scope of modified) {
    jobs.push(tx.objectStore('outbox').put({ scope, revision, time, status: 'local-only' }, scope));
  }
  jobs.push(tx.objectStore('meta').put({
    revision, time, profile, count: history.length, measured: measurements?.length ?? null,
  }, 'head'));
  await Promise.all(jobs);
}

async function load(tx, head) {
  const [history, plan, session, measurements] = await Promise.all([
    tx.objectStore('workouts').getAll(), tx.objectStore('plans').get('current'),
    tx.objectStore('sessions').get('active'), tx.objectStore('measurements').getAll(),
  ]);
  const data = { ...head.profile, ...plan, history, session };
  if (head.measured !== null || measurements.length) data.measurements = measurements;
  if (head.count === history.length && (head.measured ?? 0) === measurements.length) {
    try { return { data: validate(data) }; }
    catch { /* Preserve unreadable records for the recovery screen. */ }
  }
  return { recovery: true, raw: JSON.stringify(data) };
}

export async function connect(storage, name = 'solo.reborn') {
  const db = await openDB(name, 1, {
    upgrade(database) { for (const table of stores) database.createObjectStore(table); },
    blocking() { db.close(); },
  });
  try {
    const boot = await transaction(db, async (tx) => {
      const meta = tx.objectStore('meta');
      const head = await meta.get('head');
      const copies = tx.objectStore('copies');
      const saved = {};
      for (const slot of copyKeys) saved[slot] = await copies.get(slot);
      if (head) return { ...await load(tx, head), revision: head.revision, saved };
      // Do not silently reinstate an old migration source after database loss.
      const legacy = openStore(storage);
      for (const slot of copyKeys) {
        const value = storage.getItem(slot);
        if (!saved[slot] && value !== null) {
          saved[slot] = value;
          await copies.put(value, slot);
        }
      }
      if (legacy.recovery || storage.getItem(marker) || Object.values(saved).some(Boolean) && !legacy.raw)
        return { recovery: true, revision: 0, raw: legacy.raw, saved };
      await persist(tx, legacy.data, null, 1);
      return { data: legacy.data, revision: 1, saved };
    });
    function mark() {
      try { storage.setItem(marker, '1'); } catch { /* IndexedDB remains authoritative */ }
    }
    if (boot.data) mark();
    let revision = boot.revision;
    let current = boot.data;
    let queue = Promise.resolve();
    let failed = false;
    async function review(owner) {
      await queue;
      return transaction(db, async (tx) => {
        const meta = tx.objectStore('meta');
        if (failed || (await meta.get('head'))?.revision !== revision) throw Error(conflict);
        if (current.session) throw Error('Finalize o treino antes de sincronizar.');
        const link = await meta.get('cloud');
        if (link && link.owner !== owner) throw Error('Este navegador já está vinculado a outra conta.');
        return link?.base;
      });
    }
    function write(data, restore = false, link = null) {
      const task = queue.then(async () => {
        if (failed) throw Error('Recarregue antes de tentar salvar novamente.');
        const next = revision + 1;
        const slot = restore ? (current ? undo : damaged) :
          checkpointNeeded(current, data) ? previous : null;
        const snapshot = slot && (current ? encode(current) : boot.raw);
        if (restore) validate(data);
        await transaction(db, async (tx) => {
          const head = await tx.objectStore('meta').get('head');
          if ((head?.revision ?? 0) !== revision) throw Error(conflict);
          if (snapshot != null) await tx.objectStore('copies').put(snapshot, slot);
          await persist(tx, data, restore ? null : current, next, restore);
          if (restore) {
            const meta = tx.objectStore('meta');
            const old = await meta.get('cloud');
            if (link) {
              if (old && old.owner !== link.owner) throw Error(conflict);
              await meta.put(link, 'cloud');
              await tx.objectStore('outbox').clear();
            } else if (old) await meta.put({ owner:old.owner }, 'cloud');
          }
        });
        if (snapshot != null) boot.saved[slot] = snapshot;
        current = data;
        revision = next;
        if (restore) mark();
      });
      queue = task.catch(() => { if (!restore) failed = true; });
      return task;
    }
    return { ...boot, review, write, close: () => db.close(), idle: () => queue };
  } catch (err) {
    db.close();
    throw err;
  }
}
