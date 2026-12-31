import React, { useMemo } from 'react';
import { exerciseId } from './model';
import { applySuggestion, parseGoal, suggest } from './progression';

export function GoalEditor({ name, goal, setGoal }) {
  const fields = [['min', 'Mín. reps'], ['max', 'Máx. reps'], ['step', 'Passo (kg)']];
  return (
    <div className="goalEditor">
      <label>
        <input type="checkbox" checked={!!goal} aria-label={'Progressão de ' + name}
          onChange={() => setGoal(goal ? null : { min: '', max: '', step: '' })} />
        Progressão opcional
      </label>
      {goal && <>
        <div>
          {fields.map(([key, label]) => (
            <label key={key}>{label}
              <input value={goal[key]} inputMode={key === 'step' ? 'decimal' : 'numeric'}
                aria-label={name + ' · ' + label}
                onChange={(e) => setGoal({ ...goal, [key]: e.target.value })} />
            </label>
          ))}
        </div>
        <small>Use uma faixa crescente e o menor aumento disponível de carga total em kg.</small>
        {!parseGoal(goal) && <small role="status">Preencha os três valores positivos. Exemplo: 8 a 12 reps, passo de 2,5 kg.</small>}
      </>}
    </div>
  );
}

export function Guidance({ history, session, id, change }) {
  const original = session.beforeSuggestion?.[id];
  const target = useMemo(() => suggest(history, session, id), [history, session, id]);
  const goal = session.goals?.[id];
  if (!target) return null;
  const group = session.rows.filter((r) => exerciseId(r) === id);
  const complete = group.every((r) => r.done);
  const effort = session.effort?.[id];
  if (complete) return (
    <div className="effort">
      <small>Como terminou o exercício? · Opcional</small>
      <div className="switcher">
        {[['reserve', 'Com folga'], ['limit', 'No limite']].map(([value, label]) => (
          <button key={value} aria-pressed={effort === value}
            onClick={() => change({ effort: { ...session.effort, [id]: effort === value ? null : value } })}>
            {label}
          </button>
        ))}
      </div>
    </div>
  );
  if (session.edited?.[id] || group.some((r) => r.done || typeof r.kg !== 'number' || typeof r.reps !== 'number')) return null;
  const label = target.reps && target.kg.toLocaleString('pt-BR') + ' kg · ' + target.reps.join(' / ') + ' reps';
  return (
    <details className="guidance">
      <summary>{label ? 'Sugestão · ' + label : 'Meta · ' + goal.min + ' a ' + goal.max + ' reps'}</summary>
      <small>{target.reason}</small>
      {label && <button className="soft" onClick={() => {
        const rows = original
          ? session.rows.map((r) => exerciseId(r) === id ? original[r.n] : r)
          : applySuggestion(session.rows, id, target);
        change({
          rows,
          beforeSuggestion: { ...session.beforeSuggestion, [id]: original ? null : group },
        });
      }}>{original ? 'Desfazer sugestão' : 'Preencher séries'}</button>}
    </details>
  );
}
