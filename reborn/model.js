export const plans = [
  {
    name: 'Costas & Bíceps',
    art: 'back',
    letter: 'B',
    moves: [
      ['Puxada frontal', 40, 10],
      ['Remada curvada', 36, 8],
      ['Remada baixa', 35, 10],
      ['Pulldown', 20, 12],
      ['Rosca direta', 16, 10],
      ['Rosca martelo', 14, 10],
    ],
  },
  {
    name: 'Pernas & Glúteos',
    art: 'legs',
    letter: 'C',
    moves: [
      ['Agachamento livre', 40, 8],
      ['Leg press 45°', 100, 10],
      ['Cadeira extensora', 30, 12],
      ['Mesa flexora', 25, 12],
      ['Elevação pélvica', 50, 10],
      ['Panturrilha em pé', 30, 12],
    ],
  },
  {
    name: 'Peito & Tríceps',
    art: 'chest',
    letter: 'A',
    moves: [
      ['Supino reto', 40, 8],
      ['Supino inclinado', 30, 10],
      ['Crucifixo', 16, 12],
      ['Tríceps na polia', 20, 12],
      ['Tríceps francês', 12, 10],
    ],
  },
];
export const stamp = (d) => [d.getFullYear(), d.getMonth() + 1, d.getDate()].join('/');
export function offset(n, d = new Date()) {
  let day = new Date(d);
  day.setDate(day.getDate() + n);
  return day;
}
export const total = (rows) => rows.reduce((n, r) => n + r.kg * r.reps, 0);
export const clock = (s) => [Math.floor(s / 60), s % 60].map((x) => String(x).padStart(2, '0')).join(':');
export function start(id, history, custom) {
  const rows = plans[id].moves.flatMap(([name, w, r], index) => {
    const last = history
      .filter((h) => h.id === id)
      .map((h) => h.rows.filter((x) => x.name === name))
      .find((x) => x.length);
    return Array.from({ length: 3 }, (_, n) => ({
      name,
      index,
      n,
      kg: last?.find((a) => a.n === n)?.kg ?? w,
      reps: last?.find((a) => a.n === n)?.reps ?? r,
      done: false,
    }));
  });
  return { id, rows: custom || rows, start: Date.now(), index: 0, rest: 0 };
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
  const entry = { id: s.id, rows, seconds: Math.max(1, Math.floor((now - s.start) / 1000)), at: now };
  return { ...state, session: null, history: [entry, ...state.history], id: (s.id + 1) % 3 };
}
