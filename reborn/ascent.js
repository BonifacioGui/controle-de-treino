import { plans, stamp, offset } from './model';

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
export const level = (x) => 1 + Math.floor(x / 300);
export const countByGroup = (entries) => {
  const out = {};
  for (const e of entries)
    for (const row of e.rows) {
      const group = muscles[row.name];
      if (!group || !row.done) continue;
      (out[group] ??= []).push(row);
    }
  return out;
};
export const bosses = ['Vigia do Eclipse', 'Vigia Carmesim', 'Vigia do Vazio'];
export function battle(damage) {
  let wins = 0;
  while (damage >= 500 + 100 * Math.min(wins, 5)) {
    damage -= 500 + 100 * Math.min(wins, 5);
    wins++;
  }
  const max = 500 + 100 * Math.min(wins, 5);
  return {
    wins,
    max,
    health: max - damage,
    name: bosses[wins % 3],
    phase: damage / max >= 0.7 ? 'Fúria' : damage / max >= 0.35 ? 'Desperto' : 'Vigília',
  };
}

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
  for (const entry of [...history].reverse()) {
    const date = new Date(entry.at),
      day = stamp(date),
      key = season(date);
    const rows = entry.rows.filter((r) => r.done);
    if (!rows.length) continue;
    const complete = rows.length >= plans[entry.id].moves.length * 3;
    const prs = [];
    const names = new Set(rows.map((r) => r.name));
    for (const name of names) {
      const work = rows.filter((r) => r.name === name);
      const best = bests.get(name) || { max: -1, reps: new Map() };
      const peak = Math.max(...work.map((r) => r.kg));
      const heavier = best.max >= 0 && peak > best.max;
      const longer = work.some((r) => best.reps.has(r.kg) && best.reps.get(r.kg) < r.reps);
      if (heavier || longer) prs.push({ name, kind: heavier ? 'Carga' : 'Repetições' });
      if (heavier) strength++;
      best.max = Math.max(best.max, peak);
      for (const r of work) best.reps.set(r.kg, Math.max(best.reps.get(r.kg) || 0, r.reps));
      bests.set(name, best);
    }
    const daily = days.has(day) ? 0 : 30;
    const damage = rows.length * 4 + (complete ? 28 : 0);
    const earned = daily + rows.length * 3 + (complete ? 26 : 0) + Math.min(30, prs.length * 5);
    const before = months.get(key) || 0;
    months.set(key, before + damage);
    log.set(entry, {
      earned,
      damage,
      prs,
      newForm:
        stageOf(level(xp + earned)) > stageOf(level(xp)) ? forms[stageOf(level(xp + earned))].name : null,
      levelUp: level(xp + earned) > level(xp),
      victory: battle(before).wins < battle(before + damage).wins ? battle(before).name : null,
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
  const boss = battle(months.get(month) || 0);
  const seasonRows = history.filter((x) => season(new Date(x.at)) === month);
  const seasonGoal = [
    ['Órbita', new Set(seasonRows.map((x) => x.id)).size, 3, 'fichas diferentes'],
    ['Horizonte', new Set(seasonRows.map((x) => stamp(new Date(x.at)))).size, 8, 'dias de treino'],
    ['Eclipse', boss.wins, 2, 'chefes derrotados'],
  ][now.getMonth() % 3];
  const wins = [...months.values()].reduce((n, d) => n + battle(d).wins, 0);
  const paths = [
    ['Atleta', 1, 1, 'classe inicial'],
    ['Guardião', days.size, 5, 'dias treinados'],
    ['Estrategista', full, 4, 'fichas completas'],
    ['Titã', strength, 5, 'recordes de carga'],
    ['Caçador', records, 10, 'recordes'],
    ['Berserker', wins, 2, 'vitórias contra chefes'],
  ];
  paths.push(['Monarca', paths.slice(1).filter(([, n, t]) => n >= t).length, 5, 'classes conquistadas']);
  const unlocked = paths.filter(([, n, t]) => n >= t).map(([name]) => name);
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
    weekly,
    week,
    weekDays: weekDays.size,
    month,
    boss,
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
export function fighterArt(fighter) {
  return {
    backgroundImage: fighter === 'female' ? 'url(/female.webp)' : 'url(/male.webp)',
    backgroundPosition: fighter === 'female' ? '22% 6%' : '21% 1%',
  };
}
