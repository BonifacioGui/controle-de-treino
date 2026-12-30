import { it, expect } from 'vitest';
import { journey, fighterArt, stageOf } from './ascent';
import { start } from './model';
import { portrait, uniform, objective, order } from './classes';
const date = new Date(2026, 11, 30, 12);
const sample = (day = 30) => ({
  id: 0,
  at: new Date(2026, 11, day, 12).getTime(),
  rows: start(0, []).rows.map((r) => ({ ...r, done: true })),
});
it('atribui uma posição exclusiva para os doze retratos', () => {
  expect(
    new Set(['male', 'female'].flatMap((f) => order.map((label) => JSON.stringify(uniform(f, label))))).size,
  ).toBe(12);
});
it('respeita o bloqueio de Monarca, o visual escolhido e a gamificação desativada', () => {
  const game = journey([], 3, date);
  const data = { fighter: 'female', title: 'Titã', rpg: true };
  expect(portrait(data, game)).toEqual(uniform('female', 'Titã'));
  for (const patch of [{ title: 'Monarca' }, { look: 'level' }, { rpg: false }])
    expect(portrait({ ...data, ...patch }, game)).toEqual(fighterArt('female', stageOf(game.level)));
});
it('conta dias únicos, exercícios distintos, vitórias e séries da semana sem novos pontos', () => {
  const game = journey([sample(), sample(), sample(20)], 3, date);
  const xp = game.xp;
  expect(order.map((t) => objective(t, game)[1])).toEqual([1, 2, 6, 0, 200, 2]);
  expect(game.xp).toBe(xp);
  expect(objective('Atleta', game)).toBeNull();
});
it('exclui série pendente e treino antigo dos objetivos', () => {
  const entry = sample();
  entry.rows.slice(1).forEach((r) => (r.done = false));
  const game = journey([entry, sample(20)], 4, date);
  expect(order.map((t) => objective(t, game)[1])).toEqual([1, 0, 0, 0, 4, 1]);
});
