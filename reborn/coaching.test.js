import { expect, it } from 'vitest';
import { start } from './model';
import { journey } from './ascent';
import { mastery } from './classes';
import { comparison, recent, visibleHistory, nextPending } from './coaching';

const session = (at, kg = 40, reps = 10) => ({
  id: 0,
  at,
  rows: [{ name: 'Puxada frontal', kg, reps, n: 0, done: true }],
});
it('separa os exemplos sem apagar o histórico armazenado', () => {
  const samples = [{ ...session(2, 99), demo: true }];
  expect(visibleHistory(samples)).toBe(samples);
  const mixed = [...samples, session(1, 33)];
  expect(visibleHistory(mixed)).toEqual([mixed[1]]);
  expect(start(0, mixed).rows[0].kg).toBe(33);
  expect(mixed).toHaveLength(2);
  expect(comparison(mixed, session(1), 'lat-pull')).toBeNull();
  expect(recent(samples, 'lat-pull', 3)).toEqual([]);
});
it('ignora o futuro, séries incompletas e nomes iguais com outros IDs', () => {
  const x = session(1);
  const row = x.rows[0];
  x.rows.push(
    { ...row, kg: 90, done: false },
    { ...row, exerciseId: 'custom', kg: 80 },
    { ...row, reps: 12 },
  );
  const history = [x, session(3, 99), session(2, 45)];
  expect(recent(history, 'lat-pull', 3).map((r) => r.row.reps)).toEqual([10, 12]);
  expect(x.rows[0]).toBe(row);
  expect(comparison(history, session(2, 40, 13), 'lat-pull')).toBe('+1 rep.');
});
it.each([
  [45, 6, 'Mudança de intensidade'],
  [35, 12, 'Mudança de intensidade'],
  [42.5, 10, '+2,5 kg'],
  [40, 8, '-2 rep.'],
  [40, 10, 'Melhor série mantida'],
])('interpreta %s kg por %s repetições', (kg, reps, result) => {
  expect(comparison([session(1)], session(2, kg, reps), 'lat-pull')).toBe(result);
});
it('identifica quatro desempenhos iguais sem diagnosticar estagnação', () => {
  expect(comparison([session(1), session(2), session(3)], session(4), 'lat-pull')).toContain('4 treinos');
});
it('retoma as pendências após a última série sem circular no exercício atual', () => {
  const rows = start(0, []).rows;
  rows.forEach((r) => (r.done = ![1, 5].includes(r.index)));
  expect(nextPending(rows, 0)).toBe(1);
  expect(nextPending(rows, 1)).toBe(5);
  expect(nextPending(rows, 5)).toBe(1);
  rows.forEach((r) => (r.done = r.index !== 5));
  expect(nextPending(rows, 5)).toBeUndefined();
});
it('calcula graus de classe sem somar XP nem antecipar o Monarca', () => {
  const game = journey([], 4, new Date());
  const xp = game.xp;
  for (const rank of [0, 1, 2, 3]) {
    for (const path of game.paths.slice(1, -1)) path[1] = path[2] * [0, 1, 2, 4][rank];
    expect(mastery('Titã', game).rank).toBe(rank);
    expect(mastery('Monarca', game).rank).toBe(rank);
  }
  game.paths[1][1]--;
  expect(mastery('Monarca', game)).toMatchObject({ rank: 2, value: 4, target: 5 });
  expect(game.xp).toBe(xp);
});

it('exibe os mesmos PRs durante a sessão e ao finalizar, inclusive em carga menor', async () => {
  const {liveRecords} = await import('./records');
  const history = [session(4,55,5),session(3,52),session(2,50),session(1,40,10)];
  const current = {...session(6,40,12), start:5};
  current.rows.push({...current.rows[0],kg:56,n:1});
  const past = [...history, {...session(1,100),demo:true},session(7,90)];
  const preview = liveRecords(past,current,'lat-pull');
  expect(preview.peak).toBe(55);
  expect(preview.marks).toEqual(journey([current,...history],4,new Date()).log.get(current).prs);
  expect(preview.marks).toMatchObject([{kind:'Carga'},{gains:[{kg:40,from:10,to:12}]}]);
  current.rows[1].done = false;
  current.rows[0].reps = 10;
  expect(liveRecords(past,current,'lat-pull').marks).toEqual([]);
  expect(liveRecords([],current,'lat-pull')).toBeNull();
});
