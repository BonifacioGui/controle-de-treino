import { alternatives } from './catalog';
import { exerciseId } from './model';

export function replaceMove(rows, index, nextId, history, before) {
  const current = rows.filter((r) => r.index === index);
  if (!current.length || current.some((r) => r.done)) return rows;
  const options = alternatives(exerciseId(current[0]), rows.map(exerciseId));
  const next = options.find((option) => option.id === nextId);
  if (!next?.region) return rows;
  const prior = history.filter((x) => !x.demo && x.at < before)
    .sort((a, b) => b.at - a.at)
    .find((x) => x.rows.some((r) => r.done && exerciseId(r) === next.id));
  return rows.map((r) => {
    if (r.index !== index) return r;
    const last = prior?.rows.find((v) => v.done && exerciseId(v) === next.id && v.n === r.n);
    return { name: next.name, exerciseId: next.id, index, n: r.n, done: false,
      kg: last?.kg ?? '', reps: last?.reps ?? '' };
  });
}
