import { describe, it, expect } from 'vitest';
import { stageOf, level, journey, countByGroup, weekStart, readScore, battle } from './ascent';
import { start } from './model';

const date = new Date(2026, 11, 30, 12);
const workout = (id = 0, day = 30) => ({
  id,
  at: new Date(2026, 11, day, 12).getTime(),
  rows: start(id, []).rows.map((r) => ({ ...r, done: true })),
});
describe('Ascensão', () => {
  it('não conta série em aberto, mesmo ao reabrir um treino', () => {
    const x = workout();
    x.rows.forEach((r) => (r.done = false));
    const j = journey([x], 4, date);
    expect(j.xp).toBe(0);
    expect(j.boss.health).toBe(500);
    expect(countByGroup([x])).toEqual({});
  });
  it('classifica todas as séries das três fichas uma vez', () => {
    const groups = countByGroup([workout(0), workout(1), workout(2)]);
    expect(Object.values(groups).flat()).toHaveLength(51);
    expect(groups.Costas).toHaveLength(12);
    expect(groups.Peito).toHaveLength(9);
    expect(groups.Quadríceps).toHaveLength(9);
    expect(groups.Tríceps).toHaveLength(6);
  });
  it('bonifica só o primeiro registro por dia e dispensa carga absoluta', () => {
    const a = workout(),
      b = workout(1);
    b.rows.forEach((r) => (r.kg *= 4));
    const j = journey([b, a], 4, date);
    expect(j.log.get(a).earned).toBe(110);
    expect(j.log.get(b).earned).toBe(80);
    expect(j.weekDays).toBe(1);
    expect(j.boss.health).toBe(300);
    expect(j.records).toBe(0);
  });
  it('distingue recordes de repetições e de carga sem repetir por série', () => {
    const x = workout(),
      y = workout(0, 29);
    x.rows[0].kg += 2;
    x.rows[1].kg += 2;
    x.rows[3].reps++;
    expect(
      journey([x, y], 4, date)
        .log.get(x)
        .prs.map((p) => p.kind),
    ).toEqual(['Carga', 'Repetições']);
  });
  it('troca de chefe sem perder excedente e preserva vitórias e XP após virar o mês', () => {
    const h = Array.from({ length: 5 }, (_, i) => workout(0, 30 - i));
    const dec = journey(h, 4, date),
      jan = journey(h, 4, new Date(2027, 0, 1));
    expect(dec.log.get(h[0]).victory).toBe('Vigia do Eclipse');
    expect(dec.boss.max).toBe(600);
    expect(battle(512).health).toBe(588);
    expect(jan.boss.health).toBe(500);
    expect(jan.wins).toBe(1);
    expect(jan.xp).toBe(dec.xp);
    expect(jan.unlocked).toContain('Guardião');
    expect(jan.weekDays).toBe(dec.weekDays);
  });
  it('rejeita placares inválidos, excessivos ou fora da semana', () => {
    const week = weekStart(date);
    expect(readScore('SOLO1|' + week + '|3|D', week).demo).toBe(true);
    for (const bad of ['SOLO1|' + week + '|8|R', 'SOLO1|2026/12/21|1|R', 'invalid'])
      expect(() => readScore(bad, week)).toThrow();
  });
});
it('mantém a sequência no início de uma nova semana até o domingo e troca o desafio mensal', () => {
  const rows = [workout(0, 30), workout(1, 22)];
  const dec = journey(rows, 3, date);
  expect(dec.streak).toBe(2);
  expect(journey(rows, 3, new Date(2027, 0, 4)).streak).toBe(2);
  expect(journey(rows, 3, new Date(2027, 0, 11)).streak).toBe(0);
  expect(journey(rows, 3, new Date(2027, 0, 4)).seasonGoal[0]).not.toBe(dec.seasonGoal[0]);
});

it.each([
  [0, 0],
  [899, 0],
  [900, 1],
  [2099, 1],
  [2100, 2],
  [3299, 2],
  [3300, 3],
  [16000, 3],
])('transformação automática com %i XP', (xp, index) => {
  expect(stageOf(level(xp))).toBe(index);
});
it('registra dois tipos de recorde simultâneos apesar da mudança do nome', () => {
  const a = workout(0, 28),
    b = workout();
  a.rows.forEach((r) => {
    delete r.exerciseId;
    r.name = r.name.toUpperCase();
  });
  b.rows[0].kg++;
  b.rows[1].reps++;
  b.rows[1].name = 'Outro nome';
  expect(
    journey([a, b], 4, date)
      .log.get(b)
      .prs.map((p) => p.kind),
  ).toEqual(['Carga', 'Repetições']);
});
it('limita o ganho diário sem descartar treinos', () => {
  const j = journey([workout(), workout(), workout()], 4, date);
  expect([j.xp, j.boss.health, j.sets]).toEqual([200, 300, 54]);
});
it('libera classes básicas e reserva Monarca para o domínio das cinco', () => {
  const j = journey([], 4, date);
  expect(j.unlocked).toContain('Titã');
  expect(j.unlocked).not.toContain('Monarca');
});

it('mantém a melhor marca por carga com um único PR de repetições por exercício', () => {
  const entry = (at, sets) => ({
    id: 0, at, rows: sets.map(([kg, reps], n) => ({
      name: 'Puxada frontal', exerciseId: 'lat-pull', kg, reps, done: true, n,
    })),
  });
  const prior = entry(1, [[40, 7], [42, 6]]);
  const next = entry(2, [[40, 8], [40, 10], [42, 9], [42.25, 4]]);
  const game = journey([next, prior], 3, date);
  expect(game.log.get(next).prs).toMatchObject([
    { id: 'lat-pull', kind: 'Carga', from: 42, to: 42.25 },
    { id: 'lat-pull', kind: 'Repetições', gains: [
      { kg: 40, from: 7, to: 10 },
      { kg: 42, from: 6, to: 9 },
    ] },
  ]);
  expect(game.records).toBe(2);
});
