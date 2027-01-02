import { exerciseId, start } from './model';

export function parseGoal({ min, max, step }) {
  if (![min, max].every((n) => /^[1-9]\d{0,2}$/.test(String(n))) || +min >= +max) return null;
  if (!/^\d{1,4}([.,]\d{1,2})?$/.test(String(step))) return null;
  const kg = Number(String(step).replace(',', '.'));
  return kg > 0 ? { min: +min, max: +max, step: kg } : null;
}

function sample(entry, id, count) {
  const sets = entry.rows.filter((r) => exerciseId(r) === id).sort((a, b) => a.n - b.n);
  const planned = entry.planned?.filter((key) => key.startsWith(id + '/'));
  if (planned?.length !== count || sets.length !== count) return null;
  const kg = sets[0].kg;
  if (!Number.isFinite(kg) || kg <= 0 || sets.some((r, n) =>
    !r.done || r.n !== n || !planned.includes(id + '/' + n) || r.kg !== kg ||
    !Number.isInteger(r.reps) || r.reps <= 0
  )) return null;
  const reps = sets.map((r) => r.reps);
  return { kg, reps, total: reps.reduce((a, b) => a + b, 0), effort: entry.effort?.[id],
    goal: entry.goals?.[id], at: entry.at };
}

function samePlan(saved, current) {
  return !!current?.baseline && saved?.baseline === current.baseline &&
    saved.min === current.min && saved.max === current.max && saved.step === current.step;
}

// Preserve explicit template edits. Only repeat completed work under an unchanged plan.
export function prepareSession(id, history, custom, goals) {
  const session = start(id, history, custom);
  if (!goals) return session;
  session.goals = {};
  for (const [key, goal] of Object.entries(goals)) {
    const rows = session.rows.filter((r) => exerciseId(r) === key);
    if (!rows.length || !parseGoal(goal)) continue;
    const baseline = JSON.stringify(rows.map((r) => [r.n, r.kg, r.reps]));
    session.goals[key] = { ...goal, baseline };
    const last = priorEntries(history, session, key)[0];
    if (!last || !samePlan(last.goals?.[key], session.goals[key]) ||
        rows.some((r) => r.kg !== rows[0].kg)) continue;
    const previous = sample(last, key, rows.length);
    if (!previous) continue;
    for (const r of rows) {
      r.kg = previous.kg;
      r.reps = previous.reps[r.n];
    }
  }
  return session;
}

function priorEntries(history, session, id) {
  return history.filter((x) => !x.demo && x.id === session.id && x.at < session.start &&
    (x.planned?.some(key => key.startsWith(id + '/')) ||
      x.rows.some((r) => exerciseId(r) === id && r.done)))
    .sort((a, b) => b.at - a.at).slice(0, 4);
}

export function suggest(history, session, id) {
  const goal = parseGoal(session.goals?.[id] ?? {});
  if (!goal) return null;
  const rows = session.rows.filter((r) => exerciseId(r) === id);
  const info = (reason) => ({ reason });
  if (!rows.length || rows.some((r) => r.kg !== rows[0].kg)) {
    return info('A progressão compara séries com carga uniforme.');
  }
  const entries = priorEntries(history, session, id);
  if (entries.length && !entries[0].rows.some(r => exerciseId(r) === id && r.done))
    return info('Exercício pulado no último treino. Registre uma nova referência.');
  if (entries[0] && !samePlan(entries[0].goals?.[id],session.goals[id]))
    return info('Ficha ou meta alterada. Registre uma sessão com os novos valores.');
  const samples = entries.map((x) => sample(x, id, rows.length));
  const last = samples[0];
  if (!last) return info('Registre todas as séries com a mesma carga positiva para criar uma referência.');
  const { kg, reps } = last;
  const comparable = [];
  for (const item of samples) {
    if (!item || item.kg !== kg || !samePlan(item.goal,session.goals[id]) ||
        comparable.at(-1)?.at === item.at) break;
    comparable.push(item);
  }
  const steady = comparable.length === 4 && comparable.every(s =>
    s.total === last.total && s.effort === last.effort);
  const plateau = steady ? 'Mesmo total em quatro sessões (' + last.total + ' reps com ' +
    kg.toLocaleString('pt-BR') + ' kg). ' : '';
  const falling = comparable.length >= 3 && last.total < comparable[1].total &&
    comparable[1].total < comparable[2].total;
  if (falling) return info('O total de repetições caiu em duas sessões seguidas (' +
    comparable.slice(0,3).reverse().map(s => s.total).join(' → ') + '). Revise a meta e o esforço.');
  if (last.effort === 'limit') return info(plateau + 'Última sessão no limite. Sem aumento sugerido.');
  if (last.effort !== 'reserve') return info(plateau +
    'Registre o esforço ao terminar o exercício para avaliar a progressão.');
  const lowest = Math.min(...reps);
  if (lowest < goal.min) return info('A última sessão ficou abaixo da faixa em pelo menos uma série.');
  if (lowest >= goal.max) {
    const prior = comparable[1];
    if (prior?.effort !== 'reserve' || prior.reps.some((n) => n < goal.max)) {
      return info('Topo da faixa atingido com folga. Repita o resultado para confirmar.');
    }
    const next = Math.round((kg + goal.step) * 100) / 100;
    if (next > 9999.99) return info('A próxima carga ultrapassa o limite do registro.');
    return { kg: next, reps: reps.map(() => goal.min),
      reason: 'Duas sessões completas no topo da faixa com folga. A sugestão usa um incremento e volta ao mínimo.' };
  }
  if (reps.some((r) => r > goal.max)) return info('As séries variaram acima da faixa. Revise a meta.');
  const index = reps.indexOf(lowest);
  return { kg, reps: reps.map((r, i) => i === index ? r + 1 : r),
    reason: plateau +
      'Última sessão com folga. Uma repetição a mais na série ' + (index + 1) + ', mantendo a carga.' };
}

// A suggestion only prefills unedited inputs. It never completes a set.
export function applySuggestion(rows, id, target) {
  const group = rows.filter((r) => exerciseId(r) === id);
  if (!target?.reps || group.length !== target.reps.length || group.some((r) =>
    r.done || typeof r.kg !== 'number' || typeof r.reps !== 'number' || !target.reps[r.n]
  )) return rows;
  return rows.map((r) => exerciseId(r) === id ? { ...r, kg: target.kg, reps: target.reps[r.n] } : r);
}
