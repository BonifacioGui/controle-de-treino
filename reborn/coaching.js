import { exerciseId } from './model';

export function visibleHistory(history) {
  const real = history.filter((x) => !x.demo);
  return real.length ? real : history;
}

export function nextPending(rows, index) {
  const pending = rows.filter((r) => !r.done && r.index !== index);
  return (pending.find((r) => r.index > index) ?? pending[0])?.index;
}

function best(entry, id) {
  let top;
  for (const r of entry.rows) {
    if (
      !r.done ||
      exerciseId(r) !== id ||
      !Number.isFinite(r.kg) ||
      r.kg < 0 ||
      !Number.isInteger(r.reps) ||
      r.reps <= 0
    )
      continue;
    if (!top || r.kg > top.kg || (r.kg === top.kg && r.reps > top.reps)) top = r;
  }
  return top;
}

export function recent(history, id, before, demo = false) {
  return history
    .filter((x) => Boolean(x.demo) === demo && x.at < before)
    .sort((a, b) => b.at - a.at)
    .map((x) => ({ at: x.at, row: best(x, id) }))
    .filter((x) => x.row)
    .slice(0, 3);
}

export function comparison(history, entry, id) {
  const current = best(entry, id);
  const last = recent(history, id, entry.at, Boolean(entry.demo));
  const previous = last[0]?.row;
  if (!current || !previous) return null;
  const kg = Math.round((current.kg - previous.kg) * 100) / 100;
  const reps = current.reps - previous.reps;
  const signed = (n) => (n > 0 ? '+' : '') + n.toLocaleString('pt-BR');
  if (kg * reps < 0) return 'Mudança de intensidade';
  if (!kg && !reps)
    return last.length === 3 && last.every(({ row }) => row.kg === current.kg && row.reps === current.reps)
      ? 'Mesma melhor série em 4 treinos'
      : 'Melhor série mantida';
  return [kg && signed(kg) + ' kg', reps && signed(reps) + ' rep.'].filter(Boolean).join(' · ');
}
