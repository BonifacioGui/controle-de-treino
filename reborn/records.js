import { exerciseId, displayName } from './model';

function collect(rows, only) {
  const groups = new Map();
  for (const row of rows) {
    if (!row.done || !Number.isFinite(row.kg) || row.kg < 0 ||
        !Number.isInteger(row.reps) || row.reps <= 0) continue;
    const id = exerciseId(row);
    if (only && id !== only) continue;
    if (!groups.has(id)) groups.set(id, { name:displayName(row), reps:new Map() });
    const { reps } = groups.get(id);
    reps.set(row.kg, Math.max(reps.get(row.kg) ?? 0, row.reps));
  }
  return groups;
}

// Advance a caller-owned ledger once per workout, never once per set.
export function recordMarks(rows, ledger, only) {
  const marks = [];
  for (const [id,{ name,reps }] of collect(rows, only)) {
    const best = ledger.get(id) ?? { max:-1, reps:new Map() };
    const peak = Math.max(...reps.keys());
    if (best.max >= 0 && peak > best.max)
      marks.push({ id, name, kind:'Carga', from:best.max, to:peak });
    const gains = [];
    for (const [kg,to] of reps) {
      const from = best.reps.get(kg);
      if (from !== undefined && to > from) gains.push({kg,from,to});
      best.reps.set(kg,Math.max(from ?? 0,to));
    }
    if (gains.length) marks.push({ id, name, kind:'Repetições', gains });
    best.max = Math.max(best.max,peak);
    ledger.set(id,best);
  }
  return marks;
}

export function liveRecords(history, session, id) {
  const ledger = new Map();
  for (const entry of history) {
    if (!entry.demo && entry.at < session.start) recordMarks(entry.rows,ledger,id);
  }
  const previous = ledger.get(id);
  if (!previous) return null;
  const peak = previous.max;
  const reps = previous.reps.get(peak);
  const marks = recordMarks(session.rows,ledger,id);
  return { peak, reps, marks };
}
