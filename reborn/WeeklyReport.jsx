import React, { useState } from 'react';
import { weekReport } from './weekReport';
import { offset } from './model';

const date = (d) => d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
const kg = (n) => n.toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + ' kg';
const mark = (row) => kg(row.kg) + ' × ' + row.reps;

export function WeeklyReport({ history, log, today, goal }) {
  const [past, select] = useState(false);
  const { current, prior, changes, groups, start, through, demo } = weekReport(history, log, today, past);
  const gains = changes.filter((x) => x.improved);
  const highlight = gains[0];
  return (
    <section className="panel weeklyReport">
      <div className="row">
        <h3>{past ? 'Semana anterior' : 'Sua semana'}</h3>
        <button className="link" onClick={() => select(!past)}>{past ? 'Ver atual' : 'Ver anterior'}</button>
      </div>
      <small>{date(start)} – {date(through)}{demo && ' · Exemplo'}</small>
      {!current.workouts ? <p>Nenhum treino registrado neste período.</p> : <>
        <p>{current.workouts} {current.workouts === 1 ? 'treino' : 'treinos'} · {current.days}
          {!past && ' de ' + goal} {past && current.days === 1 ? 'dia' : 'dias'} · {current.records.length}{' '}
          {current.records.length === 1 ? 'recorde' : 'recordes'}</p>
        {highlight && <p className="gain">{highlight.name} · {mark(highlight.old)} → {mark(highlight.now)}</p>}
        {!changes.length && <small>A comparação aparece quando você repete um exercício nos dois períodos.</small>}
        <details className="fold">
          <summary>{changes.length ? 'Comparar exercícios e séries' : 'Ver volume e séries'}</summary>
          <small>De {date(offset(-7, start))} a {date(offset(-7, through))} → de {date(start)} a {date(through)}.
            {!past && ' Hoje ainda está em andamento.'}</small>
          <p>Volume · {prior.workouts ? kg(prior.volume) + ' → ' : ''}{kg(current.volume)}</p>
          {!!changes.length && <>
            <small>Melhor série de cada período pela maior carga e, em empate, mais repetições.</small>
            {changes.map((x) => <div className="weekChange" key={x.id}>
              <b>{x.name}</b>
              <small>{x.label} · {mark(x.old)} → {mark(x.now)}</small>
            </div>)}
          </>}
          <h4>Séries por grupo principal</h4>
          {groups.map(([name, n]) => <div key={name} className="row"><span>{name}</span><b>{n}</b></div>)}
        </details>
      </>}
    </section>
  );
}
