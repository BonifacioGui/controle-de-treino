import React from 'react';
export default function Collection({ history, paths, active, onSelect }) {
  const wins = history.filter((r) => r.bossEncounter?.defeated);
  return (
    <details
      className="v2-panel"
      style={
        wins.length ? { borderLeft: '3px solid ' + (wins.length >= 5 ? '#f6c475' : '#65d7ce') } : undefined
      }
    >
      <summary>Minha trajetória · {active || 'Escolher classe'}</summary>
      <p className="mb-3 text-sm text-muted">
        Escolha um classe para exibir neste perfil. Toque novamente para remover.
      </p>
      {paths.map(([name, n, t, reason]) => (
        <button
          key={name}
          disabled={n < t}
          aria-pressed={name === active}
          className="block min-h-14 w-full text-left aria-pressed:text-primary disabled:text-muted"
          onClick={() => {
            const next = active === name ? '' : name;
            onSelect(next);
          }}
        >
          <strong>
            {name} {active === name ? '✓' : ''}
          </strong>{' '}
          · {Math.min(n, t)}/{t} <span className="text-sm">{reason}</span>
        </button>
      ))}
      <h3 className="mt-4 font-semibold">Chefes derrotados · {wins.length}</h3>
      <p className="text-sm text-muted">
        A primeira vitória libera a faixa turquesa. Com cinco, a faixa fica dourada.
      </p>
      {wins.map((r, i) => (
        <p className="pt-2 text-sm" key={i}>
          {r.dateKey.split('-').reverse().join('/')} · {r.bossEncounter.bossName} · {r.workoutName}
        </p>
      ))}
    </details>
  );
}
