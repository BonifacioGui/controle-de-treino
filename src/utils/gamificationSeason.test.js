import { describe, expect, it } from 'vitest';
import { applyRelativeDamage, createBossEncounter } from './bossModel';
import { dailyGoals, eligibleQuests } from './questSystem';
import { projectRewards } from './rewardHistory';
import { calculateStats } from './rpgSystem';
import { normalizeHistory } from './historyModel';

const dates = Array.from({ length: 181 }, (_, day) => new Date(Date.UTC(2026, 0, 1 + day)));
const chest = ['Supino reto', 'Supino inclinado', 'Crucifixo', 'Crossover'];
const legs = ['Agachamento livre', 'Leg press', 'Cadeira extensora', 'Mesa flexora'];

function entry(id, dateKey, options = {}) {
  const { count = 3, mode = 'total', load = 40, names = chest, reps = 8, goal,
    note = '', version = 4, technique } = options;
  const exercises = names.map(name => ({
    name, loadMode: mode,
    sets: Array.from({ length: count }, () => ({ completed: true, reps, weight: load, technique })),
  }));
  const totalSets = names.length * count;
  const workout = { exercises: exercises.map(ex => ({ ...ex, sets: count + 'x8' })) };
  return { sessionId: String(id), workoutName: 'A', dateKey, note, exercises,
    bossEncounter: createBossEncounter({ sessionId: String(id), workoutName: 'A', workout, relative: true }),
    reportSnapshot: { scoringVersion: version, dailyGoal: goal, completedSets: totalSets, totalSets } };
}

function season({ weekdays, step, base, pause = false, names, mode, count = 3 }) {
  const rows = [];
  for (const date of dates) {
    if (!weekdays.includes(date.getUTCDay()) || (pause && [2,3].includes(date.getUTCMonth()))) continue;
    const day = date.toISOString().slice(0,10);
    const i = rows.length;
    const row = entry(i, day, { load: base + (step ? Math.floor(i / step) * 2 : 0),
      note: i % 2 ? '' : 'Execução registrada', names, mode, count });
    row.workoutName = i % 2 ? 'B' : 'A';
    row.reportSnapshot.dailyGoal = dailyGoals(day, row, rows);
    rows.unshift(row);
  }
  const projected = projectRewards(rows);
  const { xp, level } = calculateStats(projected);
  return { sessions: rows.length, xp, level, wins: projected.filter(e => e.bossEncounter.defeated).length,
    quests: projected.reduce((sum, e) => sum + e.bonusXp, 0),
    prs: projected.reduce((sum, e) => sum + e.prsBroken, 0) };
}

describe('temporada de janeiro a junho de 2026', () => {
  const standard = { weekdays: [1,2,4,5], step: 8, base: 40 };
  it('compara frequência, progresso e interrupção em seis meses', () => {
    const profiles = {
      iniciante: { weekdays: [1,3,5], step: 6, base: 10, count: 2 },
      intermediario: standard,
      avancado: { weekdays: [1,2,3,4,5], step: 16, base: 80, count: 4 },
      irregular: { ...standard, pause: true },
      veterano: { ...standard, step: 0, base: 100 },
    };
    const report = Object.fromEntries(Object.entries(profiles).map(([key,p]) => [key, season(p)]));
    console.table(report);
    expect(report.intermediario.sessions).toBe(104);
    expect(dates.at(-1).toISOString().slice(0, 10)).toBe('2026-06-30');
    expect(report.irregular.xp).toBeLessThan(report.intermediario.xp);
    expect(report.avancado.level).toBeGreaterThan(report.iniciante.level);
    expect(report.veterano.prs).toBe(0);
    expect(report.veterano.wins).toBeGreaterThan(6);
  });
  it('não favorece máquinas, pernas ou pesos maiores em condições equivalentes', () => {
    const reference = season(standard);
    expect(season({ ...standard, names: legs, mode: 'machine' })).toEqual(reference);
    expect(season({ ...standard, base: 100 })).toEqual(reference);
    expect(season({ ...standard, mode: 'per_hand' })).toEqual(reference);
  });
  it('mantém a mesma pontuação com dois halteres de 15 kg ou 30 kg totais', () => {
    const total = entry('total', '2026-02-10', { load: 30 });
    const pair = entry('pair', '2026-02-10', { load: 15, mode: 'per_hand' });
    const [a, b] = [total, pair].map(row => projectRewards([row])[0]);
    expect(a.earnedXp).toBe(b.earnedXp);
    expect(a.bossEncounter.damage).toBe(b.bossEncounter.damage);
  });
  it('só aplica o crédito de constância em outra data, na mesma ficha e com desempenho completo', () => {
    const rows = [1,2,3,4,4].map((d,i) => entry(i, '2026-01-0' + d)).reverse();
    const history = projectRewards(rows);
    expect(history[0].bossEncounter).toMatchObject({ defeated: false, nextCredit: 250, consistencyBonus: 0 });
    const fight = createBossEncounter({ relative: true, sessionId: 'next', dateKey: '2026-01-05',
      workoutName: 'A', workout: { exercises: [{ sets: '12x8' }] }, history });
    expect(fight.consistencyCredit).toBe(250);
    for (const completed of [11,12]) {
      const result = applyRelativeDamage(fight, { completed, relative: 1, progress: 0, records: [] });
      expect(result.defeated).toBe(completed === 12);
    }
    const [next] = projectRewards([entry('next','2026-01-05'), ...history]);
    expect(next.bossEncounter).toMatchObject({ defeated: true, consistencyBonus: 250, nextCredit: 0 });
    const [other] = projectRewards([{ ...entry('b', '2026-01-05'), workoutName: 'B' }, ...history]);
    expect(other.bossEncounter.consistencyCredit).toBe(0);
  });
  it('não multiplica XP ao dividir 12 séries e preserva a regra antiga', () => {
    const split = version => Array.from({ length: 12 }, (_, i) => entry(i, '2026-01-10',
      { count: 1, names: [chest[0]], version }));
    expect(calculateStats(projectRewards(split(3))).xp).toBe(1260);
    expect(calculateStats(projectRewards(split(4))).xp).toBe(160);
    expect(calculateStats(projectRewards([entry('a', '2026-01-10')])).xp).toBe(160);
  });
  it('limita séries e missões por dia após recarga, edição ou exclusão', () => {
    const options = { goal: 'perfect_focus', note: 'boa' };
    const a = entry(1, '2026-01-01', options);
    const b = entry(2, '2026-01-01', options);
    const c = entry(3, '2026-01-02', options);
    const rows = projectRewards([c,b,a]);
    expect(rows.map(e => e.earnedXp)).toEqual([260,40,260]);
    expect(projectRewards(normalizeHistory(JSON.parse(JSON.stringify(rows)))).map(e => e.earnedXp)).toEqual([260,40,260]);
    expect(projectRewards([b])[0].earnedXp).toBe(260);
    expect(projectRewards([{ ...a, note: '', partial: true }])[0].bonusXp).toBe(0);
  });
  it('não premia aquecimento isolado nem oferece PR sem referência válida', () => {
    const row = entry(1, '2026-01-01', { goal: 'perfect_focus', note: 'teste', technique: 'warmup' });
    expect(projectRewards([row])[0].earnedXp).toBe(0);
    expect(eligibleQuests(row, [row]).map(q => q.type)).not.toContain('pr');
  });
});
