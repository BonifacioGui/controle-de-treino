export const techniques = Object.freeze({
  standard: 'Normal', warmup: 'Aquecimento', drop: 'Drop set', superset: 'Supersérie',
});

export function restAfterSet(set, next, seconds = 90) {
  return set.technique === 'superset' || (next?.technique === 'drop' && !next.completed) ? 0 : seconds;
}
