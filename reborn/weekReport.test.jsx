import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { it, expect } from 'vitest';
import { start } from './model';
import { journey } from './ascent';
import { weekReport } from './weekReport';
import { WeeklyReport } from './WeeklyReport';
import { BossLink, Rewards } from './Ascension';

const today = new Date(2027, 0, 1, 15);
function workout(day, kg = 40, reps = 10) {
  return { id: 2, at: +new Date(2027, 0, day, 12),
    rows: [{ ...start(2, []).rows[0], done: true, kg, reps }] };
}
const report = (history, past) => weekReport(history, journey(history, 4, today).log, today, past);

it('compara segunda a sexta na virada do ano e exclui o fim de semana anterior', () => {
  const history = [workout(1, 45), workout(-3), workout(-5, 100), workout(-6, 30), workout(-10)];
  const r = report(history);
  expect(r.start).toEqual(new Date(2026, 11, 28));
  expect(r.current.workouts).toBe(2);
  expect(r.prior.workouts).toBe(2);
  expect(r.prior.volume).toBe(700);
  expect(report(history, true).current.workouts).toBe(3);
  expect(r.groups).toEqual([['Peito', 2]]);
});
it('separa frequência de sessões e usa os PRs reais mesmo com a gamificação oculta', () => {
  const h = [workout(1, 45), { ...workout(1), at: +today - 4 * 3600000 }, workout(-6)];
  const r = report(h);
  expect(r.current.days).toBe(1);
  expect(r.current.workouts).toBe(2);
  expect(r.current.records).toHaveLength(1);
  expect(r.changes[0].label).toBe('Mais carga');
});
it('não atribui ganho quando sobem os kg e caem as repetições', () => {
  expect(report([workout(1, 45, 6), workout(-6)]).changes[0])
    .toMatchObject({ improved: false, label: 'Mudança de intensidade' });
});
it('mantém variações distintas e ignora exemplos e séries em aberto', () => {
  const x = workout(-6);
  x.rows[0].exerciseId = 'catalog:supino_reto_halter';
  const pending = workout(1);
  pending.rows[0].done = false;
  const r = report([pending, workout(1), { ...workout(-6), demo: true }, x]);
  expect(r.changes).toHaveLength(0);
  expect(r.current.workouts).toBe(1);
  expect(r.prior.workouts).toBe(1);
});
it('exibe evolução objetiva e o estado sem registros', () => {
  const html = (history) => renderToStaticMarkup(
    <WeeklyReport history={history} log={journey(history, 4, today).log} today={today} goal={4} />
  );
  expect(html([])).toContain('Nenhum treino');
  expect(html([workout(1, 40, 12), workout(-6)])).toContain('40 kg × 10 → 40 kg × 12');
});
it('o atalho mostra a vida real e a animação fica restrita ao encerramento', () => {
  const x = workout(1);
  const game = journey([x], 4, today);
  const html = renderToStaticMarkup(<BossLink boss={game.boss} />);
  expect(html).toContain('Boss · Vigia do Eclipse');
  expect(html).toContain('496 / 500 HP');
  const result = game.log.get(x);
  expect(renderToStaticMarkup(<Rewards result={result} animate />)).toContain('bossHit');
  expect(renderToStaticMarkup(<Rewards result={result} />)).not.toContain('bossHit');
});
