import MuscleMap from './MuscleMap';
import React, { useMemo, useState } from 'react';
import { getLocalDateKey } from '../utils/dateUtils';
import { weeklyReport } from './coaching';

export default function Weekly({ history, plan }) {
  const date = getLocalDateKey();
  const { current, previous, gains, planned } = useMemo(
    () => weeklyReport(history, date, plan),
    [history, date, plan],
  );
  const [selected, setSelected] = useState('');
  const groups = [
    ...new Set([...Object.keys(planned), ...Object.keys(current.groups), ...Object.keys(previous.groups)]),
  ];
  const focus = selected || groups[0];
  const leader = gains.find((g) => g.percent > 0);
  return (
    <section className="v2-panel space-y-3">
      <h1 className="text-xl font-semibold">Sua semana</h1>
      <p>
        {current.rows.length} treinos · {current.sets} séries · {current.records} recordes
      </p>
      <p className="text-sm text-muted">
        Até este mesmo dia na semana anterior, você fez {previous.rows.length} treinos e {previous.sets}{' '}
        séries.
      </p>
      {leader && (
        <p className="text-sm">
          {leader.name} · maior carga de {leader.before} para {leader.kg} kg (+{leader.percent}%).
        </p>
      )}
      <details>
        <summary>Distribuição por músculo</summary>
        <MuscleMap selected={focus} onSelect={setSelected} counts={current.groups} />
        <div className="flex flex-wrap gap-2">
          {groups.map((g) => (
            <button key={g} aria-pressed={focus === g} className="v2-chip" onClick={() => setSelected(g)}>
              {g}
            </button>
          ))}
        </div>
        {focus && (
          <div className="my-3 space-y-2 text-sm">
            <p>
              {current.groups[focus] || 0} séries nesta semana · {previous.groups[focus] || 0} no período
              anterior
            </p>
            <progress
              className="w-full accent-primary"
              max={Math.max(1, planned[focus] || 0, current.groups[focus] || 0)}
              value={current.groups[focus] || 0}
              aria-label={focus}
            />
            <p className="text-muted">
              Uma volta completa da ficha prevê {planned[focus] || 0} séries. Aquecimentos ficam fora da
              contagem.
            </p>
          </div>
        )}
        {!focus && <p>Adicione exercícios para comparar os grupos.</p>}
      </details>
      <details>
        <summary>Histórico de recordes</summary>
        {history
          .filter((row) => row.prsBroken > 0)
          .map((row, i) => (
            <p key={i} className="py-2 text-sm">
              {row.dateKey.split('-').reverse().join('/')} ·{' '}
              {row.reportSnapshot?.records
                ?.map((r) => r.name + ' (' + (r.types || []).join(', ') + ')')
                .join(' · ') || row.workoutName + ' · ' + row.prsBroken}
            </p>
          ))}
        {!history.some((row) => row.prsBroken > 0) && <p>Seus próximos recordes aparecerão aqui.</p>}
      </details>
    </section>
  );
}
