import { displayName, exerciseId, offset, stamp, total } from './model';
import { countByGroup } from './ascent';
import { visibleHistory } from './coaching';

function summarize(entries, log) {
  const best = new Map();
  const records = [];
  let volume = 0;
  for (const entry of entries) {
    const rows = entry.rows.filter((r) => r.done);
    volume += total(rows);
    records.push(...(log.get(entry)?.prs ?? []));
    for (const row of rows) {
      const id = exerciseId(row);
      const previous = best.get(id);
      if (!previous || row.kg > previous.kg || (row.kg === previous.kg && row.reps > previous.reps))
        best.set(id, row);
    }
  }
  return { best, volume, records, workouts: entries.length,
    days: new Set(entries.map((e) => stamp(new Date(e.at)))).size };
}

export function weekReport(history, log, today, lastWeek = false) {
  const day = (today.getDay() + 6) % 7;
  const start = offset(-day - (lastWeek ? 7 : 0), today);
  start.setHours(0, 0, 0, 0);
  const end = offset(lastWeek ? 7 : day + 1, start);
  const active = visibleHistory(history).filter((e) => e.rows.some((r) => r.done));
  const between = (a, b) => active.filter((e) => e.at >= +a && e.at < +b);
  const entries = between(start, end);
  const current = summarize(entries, log);
  const prior = summarize(between(offset(-7, start), offset(-7, end)), log);
  const changes = [];
  for (const [id, now] of current.best) {
    const old = prior.best.get(id);
    if (!old) continue;
    const kg = now.kg - old.kg;
    const reps = now.reps - old.reps;
    const label = kg * reps < 0 ? 'Mudança de intensidade'
      : kg > 0 ? 'Mais carga' : reps > 0 ? 'Mais repetições'
      : kg < 0 || reps < 0 ? 'Marca menor' : 'Marca mantida';
    changes.push({ id, name: displayName(now), old, now, label, improved: kg >= 0 && reps >= 0 && (kg > 0 || reps > 0) });
  }
  const groups = Object.entries(countByGroup(entries)).map(([name, rows]) => [name, rows.length])
    .sort((a, b) => b[1] - a[1]);
  return { start, through: offset(-1, end), current, prior, changes, groups,
    demo: active.some((x) => x.demo) };
}
