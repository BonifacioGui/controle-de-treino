import { validate } from './backup';

const prefs = ['goal', 'rest', 'rpg', 'name', 'fighter', 'title', 'look', 'frame'];
const pick = (data, keys) => Object.fromEntries(keys.filter((k) => data[k] !== undefined).map((k) => [k, data[k]]));
const canonical = (value) => JSON.stringify(value, (_, v) =>
  v && typeof v === 'object' && !Array.isArray(v) ? pick(v, Object.keys(v).sort()) : v);
const equal = (a,b) => canonical(a) === canonical(b);

export function portable(data) {
  if (new Set(data.measurements?.map(m => m.date)).size !== (data.measurements?.length ?? 0))
    throw Error('Há medidas repetidas na mesma data. Confira o backup.');
  const history = data.history.filter((x) => !x.demo);
  return validate({
    ...pick(data, prefs), id: data.id, session: null, history,
    templates: data.templates, goals: data.goals ?? {}, measurements: data.measurements ?? [],
  });
}

export function baseline(data) {
  return pick(data, [...prefs, 'templates', 'goals', 'measurements']);
}

// Treat complete history as an append-only multiset, including simultaneous sets.
function union(a, b) {
  const counts = new Map();
  const result = [...a];
  for (const entry of a) {
    const key = canonical(entry);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  for (const entry of b) {
    const key = canonical(entry);
    if (counts.get(key)) counts.set(key, counts.get(key) - 1);
    else result.push(entry);
  }
  return result.sort((x,y) => y.at - x.at || canonical(x).localeCompare(canonical(y)));
}

export function reconcile(device, remote, base, choices = {}) {
  const local = portable(device);
  if (!remote) return { data: local, conflicts: [], pending: false };
  const cloud = portable(remote);
  const conflicts = [];
  function resolve(key, title, left, right, prior) {
    if (equal(left, right)) return left;
    if (!prior || (left && right)) {
      if (equal(right, prior)) return left;
      if (equal(left, prior)) return right;
    }
    conflicts.push({ key, title, left, right });
    return choices[key] === 'cloud' ? right : left;
  }
  const data = { history: union(local.history, cloud.history), session: null, templates:{}, goals:{} };
  const defaults = { goal:4, rest:75, rpg:true };
  const prefsOf = (v) => pick(v, prefs);
  Object.assign(data,resolve('profile','Perfil e preferências',prefsOf(local),prefsOf(cloud),prefsOf(base ?? defaults)));
  const plan = (v,k) => v?.templates?.[k] && { rows:v.templates[k], goals:v.goals?.[k] ?? {} };
  for (const k of new Set([...Object.keys(local.templates), ...Object.keys(cloud.templates)])) {
    const value = resolve('plan'+k,'Ficha '+['B','C','A'][k],plan(local,k),plan(cloud,k),plan(base,k));
    if (value) {
      data.templates[k] = value.rows;
      data.goals[k] = value.goals;
    }
  }
  const byDay = (v) => new Map((v?.measurements ?? []).map((m) => [m.date,m]));
  const l = byDay(local), r = byDay(cloud), p = byDay(base);
  data.measurements = [...new Set([...l.keys(), ...r.keys()])].sort().map((day) =>
    resolve(day, 'Medidas de ' + day.split('-').reverse().join('/'), l.get(day), r.get(day), p.get(day))
  ).filter(Boolean);
  data.id = (cloud.history[0]?.at ?? 0) > (local.history[0]?.at ?? 0) ? cloud.id : local.id;
  return { data:validate(data), conflicts, pending:conflicts.some((x) => !choices[x.key]) };
}
