import { it, expect } from 'vitest';
import { battle, openingHP, strike, equippedFrame } from './battle';
import { journey } from './ascent';
import { start, finish } from './model';
const hit = (patch = {}) =>
  strike({
    prior: 0,
    base: 500,
    remaining: 200,
    count: 18,
    complete: true,
    groups: { Quadríceps: [1] },
    version: 2,
    ...patch,
  });
const when = (day) => new Date(2026, 11, day, 12);
function workout(day, id = 1, short = false) {
  const session = start(id, []);
  if (short) session.rows = session.rows.filter((r) => !r.n);
  session.rows.forEach((r) => (r.done = true));
  return finish({ session, history: [] }, when(day).getTime()).history[0];
}
it('limita a afinidade à ficha completa, sem exigir um grupo para causar dano', () => {
  expect(hit().damage).toBe(112);
  expect(hit({ complete: false }).damage).toBe(72);
  expect(hit({ groups: { Peito: [1] } }).damage).toBe(100);
  expect(hit({ version: undefined }).damage).toBe(100);
  expect(hit({ remaining: 104 })).toMatchObject({ damage: 104, bonusDamage: 4, clipped: true });
});
it('transfere o excedente uma vez, inclusive nas fronteiras de fase', () => {
  expect(battle(174).phase).toBe('Vigília');
  expect(battle(175).phase).toBe('Desperto');
  expect(battle(350).phase).toBe('Fúria');
  expect(hit({ prior: 388 }).carry).toBe(0);
  const last = hit({ prior: 448 });
  expect(last.carry).toBe(60);
  expect(last.after).toMatchObject({ name: 'Vigia Carmesim', health: 540 });
});
it('escala a vida pela mediana e protege amostras curtas', () => {
  expect(openingHP([36, 40, 40, 40, 40])).toBe(500);
  expect(openingHP([52, 52, 52, 52, 52, 52])).toBe(300);
  expect(openingHP([52, 100, 80, 100, 80, 52])).toBe(400);
});
it('congela a dificuldade do mês e respeita a temporada antiga', () => {
  const past = Array.from({ length: 6 }, (_, i) => workout(-i, 0, true));
  const before = journey(past, 4, when(1));
  expect(before.boss.base).toBe(300);
  const next = workout(4);
  expect(journey([next, ...past], 4, when(6)).boss.base).toBe(300);
  delete next.battleVersion;
  expect(journey([next, ...past], 4, when(6)).boss.base).toBe(500);
});
it('preserva a moldura na virada do mês e rejeita equipar sem conquista', () => {
  const history = Array.from({ length: 5 }, (_, i) => workout(i + 1));
  const j = journey(history, 3, when(32));
  expect(j.wins).toBe(1);
  expect(j.boss.health).toBe(500);
  expect(j.log.get(history[4])).toMatchObject({ reward: 'Eclipse', carry: 60 });
  expect(equippedFrame({ rpg: true, frame: 'Eclipse' }, j)?.frame).toBe('Eclipse');
  expect(equippedFrame({ rpg: true, frame: 'Vazio' }, j)).toBeUndefined();
  expect(equippedFrame({ rpg: false, frame: 'Eclipse' }, j)).toBeUndefined();
});
it('mantém o XP inalterado e reproduz o mesmo saldo após recarregar', () => {
  const list = [workout(1), workout(2)];
  const game = journey(list, 3, when(3));
  expect(game.xp).toBe(
    journey(
      list.map((e) => ({ ...e, battleVersion: 1 })),
      3,
      when(3),
    ).xp,
  );
  expect(journey(JSON.parse(JSON.stringify(list)), 3, when(3)).arena).toEqual(game.arena);
});
