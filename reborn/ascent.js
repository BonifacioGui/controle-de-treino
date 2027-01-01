import { byExercise } from './catalog';
import { battle, openingHP, strike } from './battle';
export { battle } from './battle';
import { progress, exerciseId, displayName, stamp, offset } from './model';

export const muscles = {
  'Puxada frontal': 'Costas',
  'Remada curvada': 'Costas',
  'Remada baixa': 'Costas',
  Pulldown: 'Costas',
  'Rosca direta': 'Bíceps',
  'Rosca martelo': 'Bíceps',
  'Agachamento livre': 'Quadríceps',
  'Leg press 45°': 'Quadríceps',
  'Cadeira extensora': 'Quadríceps',
  'Mesa flexora': 'Posteriores',
  'Elevação pélvica': 'Glúteos',
  'Panturrilha em pé': 'Panturrilhas',
  'Supino reto': 'Peito',
  'Supino inclinado': 'Peito',
  Crucifixo: 'Peito',
  'Tríceps na polia': 'Tríceps',
  'Tríceps francês': 'Tríceps',
};
export const regions = [...new Set(Object.values(muscles))];
export const weekStart = (d) => stamp(offset(-((d.getDay() + 6) % 7), d));
export const season = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
export const forms = [
  { at: 1, name: 'Base' },
  { at: 4, name: 'Despertar' },
  { at: 8, name: 'Super' },
  { at: 12, name: 'Ápice' },
];
export const stageOf = (n) => forms.filter((f) => n >= f.at).length - 1;
// Preserve the first 12 levels. Later levels cost 20 additional XP each.
export const threshold = (n) => 300 * (n - 1) + 10 * Math.max(0, n - 12) * Math.max(0, n - 11);
export function level(x) {
  let n = 1;
  while (threshold(n + 1) <= x) n++;
  return n;
}
export function levelMeter(x) {
  const n = level(x);
  return { value: x - threshold(n), max: threshold(n + 1) - threshold(n) };
}
export const countByGroup = (entries) => {
  const out = {};
  for (const e of entries)
    for (const row of e.rows) {
      const group = byExercise.get(exerciseId(row))?.region ?? muscles[displayName(row)];
      if (!group || !row.done) continue;
      (out[group] ??= []).push(row);
    }
  return out;
};
export function journey(history, goal, now = new Date()) {
  const days = new Set(),
    months = new Map(),
    weekDays = new Set(),
    log = new Map(),
    bests = new Map();
  let xp = 0,
    records = 0,
    strength = 0,
    full = 0,
    sets = 0,
    weekFull = 0,
    weekSets = 0;
  const week = weekStart(now),
    month = season(now),
    weekly = [];
  const groups = countByGroup(history);
  const budgets = new Map();
  const frames = new Map();
  const results = [];
  const completedDamage = new Map();
  function startMonth(date) {
    const previous = season(new Date(date.getFullYear(), date.getMonth() - 1, 1));
    return { total: 0, base: openingHP(completedDamage.get(previous)), hits: 0, bonus: 0 };
  }
  for (const entry of [...history].reverse().sort((a, b) => a.at - b.at)) {
    const date = new Date(entry.at),
      day = stamp(date),
      key = season(date);
    const rows = entry.rows.filter((r) => r.done);
    if (!rows.length) continue;
    const { complete, count } = progress(entry);
    const prs = [];
    const names = new Set(rows.map(exerciseId));
    for (const keyId of names) {
      const work = rows.filter((r) => exerciseId(r) === keyId);
      const best = bests.get(keyId) || { max: -1, reps: new Map() };
      const peak = Math.max(...work.map((r) => r.kg));
      const heavier = best.max >= 0 && peak > best.max;
      // Group by load so a second improvement in the same workout updates the
      // mark without granting another reward.
      const reps = new Map();
      for (const r of work) reps.set(r.kg, Math.max(reps.get(r.kg) || 0, r.reps));
      const gains = [...reps]
        .filter(([kg, n]) => best.reps.has(kg) && best.reps.get(kg) < n)
        .map(([kg, n]) => ({ kg, from: best.reps.get(kg), to: n }));
      const name = displayName(work[0]);
      if (heavier) prs.push({ id: keyId, name, kind: 'Carga', from: best.max, to: peak });
      if (gains.length) prs.push({ id: keyId, name, kind: 'Repetições', gains });
      if (heavier) strength++;
      best.max = Math.max(best.max, peak);
      for (const [kg, n] of reps) best.reps.set(kg, Math.max(best.reps.get(kg) || 0, n));
      bests.set(keyId, best);
    }
    const daily = days.has(day) ? 0 : 30;
    const budget = budgets.get(day) ?? { xp: 200, hp: 200 };
    const credited = Math.min(18, count);
    const bonus = Math.min(new Set(prs.map((p) => p.id)).size * 5, 30);
    const arena = months.get(key) ?? startMonth(date);
    // A season already under way before v2 keeps its original HP.
    if (!months.has(key) && entry.battleVersion !== 2) arena.base = 500;
    const hit = strike({
      prior: arena.total,
      base: arena.base,
      remaining: budget.hp,
      count,
      complete,
      groups: countByGroup([entry]),
      version: entry.battleVersion,
    });
    const { damage, target, after, victory, bonusDamage } = hit;
    if (complete) {
      const samples = completedDamage.get(key) ?? [];
      samples.push(credited * 4 + 28);
      completedDamage.set(key, samples);
    }
    const earned = Math.min(budget.xp, daily + credited * 3 + (complete ? 26 : 0) + bonus);
    budgets.set(day, { xp: budget.xp - earned, hp: budget.hp - damage });
    arena.total += damage;
    arena.bonus += bonusDamage;
    if (damage) arena.hits++;
    months.set(key, arena);
    const reward = victory && !frames.has(target.frame) ? target.frame : null;
    if (victory) {
      frames.set(target.frame, target);
      results.push({
        at: entry.at,
        name: target.name,
        frame: target.frame,
        max: target.max,
        carry: hit.carry,
        demo: !!entry.demo,
      });
    }
    log.set(entry, {
      earned,
      damage,
      prs,
      newForm:
        stageOf(level(xp + earned)) > stageOf(level(xp)) ? forms[stageOf(level(xp + earned))].name : null,
      levelUp: level(xp + earned) > level(xp),
      victory,
      reward,
      bonusDamage,
      carry: hit.carry,
      clipped: hit.clipped,
      opponent: target.name,
      healthMax: target.max,
      healthBefore: target.health,
      healthAfter: Math.max(0, target.health - damage),
      nextOpponent: after.name,
      phaseChange: !victory && after.phase !== target.phase ? after.phase : null,
    });
    xp += earned;
    days.add(day);
    records += prs.length;
    sets += rows.length;
    if (complete) full++;
    if (weekStart(date) === week) {
      weekDays.add(day);
      weekSets += rows.length;
      weekly.push(entry);
      if (complete) weekFull++;
    }
  }
  const activeWeeks = new Set(
    history.filter((x) => x.rows.some((r) => r.done)).map((x) => weekStart(new Date(x.at))),
  );
  let streak = 0;
  const start = activeWeeks.has(week) ? 0 : 1;
  while (activeWeeks.has(weekStart(offset(-7 * (start + streak), now)))) streak++;
  const arena = months.get(month) ?? startMonth(now);
  const boss = battle(arena.total, arena.base);
  const seasonRows = history.filter((x) => season(new Date(x.at)) === month && x.rows.some((r) => r.done));
  const seasonGoal = [
    ['Órbita', new Set(seasonRows.map((x) => x.id)).size, 3, 'fichas diferentes'],
    ['Horizonte', new Set(seasonRows.map((x) => stamp(new Date(x.at)))).size, 8, 'dias de treino'],
    ['Eclipse', boss.wins, 2, 'chefes derrotados'],
  ][now.getMonth() % 3];
  const wins = results.length;
  const paths = [
    ['Atleta', 1, 1, 'classe inicial'],
    ['Guardião', days.size, 5, 'dias treinados'],
    ['Estrategista', full, 4, 'fichas completas'],
    ['Titã', strength, 5, 'recordes de carga'],
    ['Caçador', records, 10, 'recordes'],
    ['Berserker', wins, 2, 'vitórias contra chefes'],
  ];
  paths.push(['Monarca', paths.slice(1).filter(([, n, t]) => n >= t).length, 5, 'classes conquistadas']);
  const unlocked = paths.filter(([name, n, t]) => name !== 'Monarca' || n >= t).map(([name]) => name);
  const badges = [
    ['Primeiro passo', days.size, 1, 'dia treinado', 'Comum'],
    ['Corpo inteiro', Object.keys(groups).length, regions.length, 'grupos treinados', 'Rara'],
    ['Ruptura', records, 5, 'recordes', 'Rara'],
    ['Quebra-eclipse', wins, 1, 'chefe derrotado', 'Épica'],
    ['Imparável', days.size, 30, 'dias treinados', 'Lendária'],
  ];
  const target = Math.min(goal, Math.max(1, Math.ceil(goal / 2)));
  const missions = [
    ['Treinar em dias diferentes', weekDays.size, goal],
    ['Concluir fichas inteiras', weekFull, target],
    ['Registrar séries', weekSets, goal * 10],
  ];
  return {
    streak,
    seasonGoal,
    days: days.size,
    xp,
    level: level(xp),
    records,
    full,
    sets,
    weekly: weekly.reverse(),
    week,
    weekDays: weekDays.size,
    month,
    boss,
    arena,
    results: results.reverse(),
    frames: [...frames.values()],
    wins,
    missions,
    paths,
    unlocked,
    badges,
    log,
    attributes: [
      ['Força', strength, 'recordes de carga'],
      ['Constância', days.size, 'dias treinados'],
      ['Disciplina', full, 'treinos completos'],
      ['Resistência', sets, 'séries concluídas'],
    ],
  };
}

export function readScore(text, week) {
  const [prefix, date, days, example, ...extra] = text.trim().split('|');
  if (
    prefix !== 'SOLO1' ||
    date !== week ||
    !/^\d$/.test(days) ||
    +days > 7 ||
    !['D', 'R'].includes(example) ||
    extra.length
  )
    throw new Error('Cole um código SOLO válido desta semana.');
  return { week, days: +days, demo: example === 'D' };
}
export function fighterArt(fighter, i = 0) {
  return {
    backgroundImage: 'url(/forms.webp)',
    backgroundSize: '400% 200%',
    backgroundPosition: (i * 100) / 3 + '% ' + (fighter === 'female' ? 100 : 0) + '%',
  };
}
