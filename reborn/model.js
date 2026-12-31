import { byExercise, resolveCatalogName } from './catalog';
export const plans = [
  {
    name: 'Costas & Bíceps',
    art: 'back',
    letter: 'B',
    moves: [
      ['Puxada frontal', 40, 10, 'lat-pull'],
      ['Remada curvada', 36, 8, 'bent-row'],
      ['Remada baixa', 35, 10, 'cable-row'],
      ['Pulldown', 20, 12, 'pullover'],
      ['Rosca direta', 16, 10, 'bar-curl'],
      ['Rosca martelo', 14, 10, 'hammer-curl'],
    ],
  },
  {
    name: 'Pernas & Glúteos',
    art: 'legs',
    letter: 'C',
    moves: [
      ['Agachamento livre', 40, 8, 'squat'],
      ['Leg press 45°', 100, 10, 'press45'],
      ['Cadeira extensora', 30, 12, 'leg-extension'],
      ['Mesa flexora', 25, 12, 'prone-curl'],
      ['Elevação pélvica', 50, 10, 'hip-thrust'],
      ['Panturrilha em pé', 30, 12, 'standing-calf'],
    ],
  },
  {
    name: 'Peito & Tríceps',
    art: 'chest',
    letter: 'A',
    moves: [
      ['Supino reto', 40, 8, 'bench'],
      ['Supino inclinado', 30, 10, 'incline-bench'],
      ['Crucifixo', 16, 12, 'fly'],
      ['Tríceps na polia', 20, 12, 'pushdown'],
      ['Tríceps francês', 12, 10, 'overhead-extension'],
    ],
  },
];
const canonical = (name) =>
  name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ');
const moves = plans.flatMap((plan) => plan.moves);
const byName = new Map(moves.map(([name, , , id]) => [canonical(name), id]));
const byId = new Map(moves.map(([name, , , id]) => [id, name]));
export const exerciseId = (row) =>
  row.exerciseId || byName.get(canonical(row.name)) || resolveCatalogName(canonical(row.name)) || 'legacy:' + canonical(row.name);
export const displayName = (row) => byId.get(exerciseId(row)) || byExercise.get(exerciseId(row))?.name || row.name;
const slot = (row) => exerciseId(row) + '/' + row.n;
export function progress(entry) {
  const expected = new Set(
    entry.planned ?? plans[entry.id].moves.flatMap(([, , , id]) => [0, 1, 2].map((n) => id + '/' + n)),
  );
  const completed = new Set(entry.rows.filter((r) => r.done && expected.has(slot(r))).map(slot));
  return { count: completed.size, complete: expected.size > 0 && completed.size === expected.size };
}
export const stamp = (d) => [d.getFullYear(), d.getMonth() + 1, d.getDate()].join('/');
export function offset(n, d = new Date()) {
  let day = new Date(d);
  day.setDate(day.getDate() + n);
  return day;
}
export const total = (rows) => rows.reduce((n, r) => n + r.kg * r.reps, 0);
export const clock = (s) => [Math.floor(s / 60), s % 60].map((x) => String(x).padStart(2, '0')).join(':');
export function start(id, history, custom) {
  const rows = plans[id].moves.flatMap(([name, w, r, idKey], index) => {
    const last = history
      .filter((h) => !h.demo && h.id === id)
      .map((h) => h.rows.filter((x) => x.done && exerciseId(x) === idKey))
      .find((x) => x.length);
    return Array.from({ length: 3 }, (_, n) => ({
      name,
      exerciseId: idKey,
      index,
      n,
      kg: last?.find((a) => a.n === n)?.kg ?? w,
      reps: last?.find((a) => a.n === n)?.reps ?? r,
      done: false,
    }));
  });
  return {
    id,
    rows: custom ? custom.map((r) => ({ ...r, exerciseId: exerciseId(r), done: false })) : rows,
    start: Date.now(),
    index: 0,
    rest: 0,
  };
}
export function demo() {
  const history = Array.from({ length: 18 }, (_, k) => {
    const id = 2 - (k % 3),
      at = offset(-1 - Math.floor((k * 7) / 3)).getTime();
    return {
      id,
      at,
      seconds: 60 * (45 + [1, 3, -2, 0, 5, 1, -1][k % 7]),
      demo: true,
      rows: start(id, []).rows.map((r) => ({
        ...r,
        done: true,
        kg: Math.max(2, r.kg - 2 * Math.floor(k / 6)),
      })),
    };
  });
  return { history, id: 0, session: null, goal: 4, rest: 75, rpg: true, templates: {} };
}
export function finish(state, now) {
  const s = state.session,
    rows = s.rows.filter((r) => r.done);
  if (!rows.length) return state;
  const entry = {
    id: s.id,
    planned: s.rows.map(slot),
    battleVersion: 2,
    goals: s.goals,
    effort: s.effort,
    rows,
    seconds: Math.max(1, Math.floor((now - s.start) / 1000)),
    at: now,
  };
  return { ...state, session: null, history: [entry, ...state.history], id: (s.id + 1) % 3 };
}
