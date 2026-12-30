import { it, expect } from 'vitest';
import { start, finish, demo, total } from './model';
it('retoma um treino parcial e avança só depois de salvar uma série', () => {
  const state = demo();
  state.session = start(0, state.history);
  expect(finish(state, Date.now())).toBe(state);
  state.session.rows[2] = { ...state.session.rows[2], kg: 47.5, reps: 8, done: true };
  const saved = finish(JSON.parse(JSON.stringify(state)), Date.now());
  expect(total(saved.history[0].rows)).toBe(380);
  expect(saved.id).toBe(1);
  expect(saved.session).toBe(null);
  const resumed = start(0, saved.history);
  expect(resumed.rows[0].kg).toBe(40);
  expect(resumed.rows[2].kg).toBe(47.5);
});

import { contours } from './signature';
it('desenha uma curva por série, estável após reabrir e sensível à carga e às repetições', () => {
  const x = demo().history[0];
  const print = contours(x);
  expect(print).toHaveLength(x.rows.length);
  expect(contours(JSON.parse(JSON.stringify(x)))).toEqual(print);
  x.rows[0].kg += 1;
  expect(contours(x)).not.toEqual(print);
  x.rows[0].kg -= 1;
  x.rows[0].reps += 1;
  expect(contours(x)).not.toEqual(print);
});
import { progress } from './model';
it('preserva o planejamento personalizado e impede séries duplicadas de completar a ficha', () => {
  const state = demo();
  state.session = start(
    0,
    [],
    start(0, []).rows.filter((r) => r.n < 2),
  );
  state.session.rows.forEach((r) => (r.done = true));
  const entry = finish(state, Date.now()).history[0];
  expect(progress(entry)).toEqual({ count: 12, complete: true });
  entry.rows[1] = entry.rows[0];
  expect(progress(entry).complete).toBe(false);
});
