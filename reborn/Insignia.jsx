import React from 'react';
import { Check, Lock } from 'lucide-react';
import { rivals } from './battle';

// Saved "frame" keys remain the identifiers of the original boss rewards.
const marks = {
  Eclipse: (
    <>
      <path d="M29 5A19 19 0 1 0 43 25A16 16 0 1 1 29 5Z" />
      <path d="M30 8L32 17L41 20L32 22L29 32L27 23L18 20L27 18Z" />
    </>
  ),
  Carmesim: (
    <>
      <path d="M3 6L18 15L21 25L10 18L17 31L6 21ZM45 6L30 15L27 25L38 18L31 31L42 21Z" />
      <path d="M24 3L28 12L24 23L20 12ZM14 24L24 31L34 24L24 45Z" />
    </>
  ),
  Vazio: (
    <>
      <path fillRule="evenodd" d="M24 2L42 17L24 39L6 17ZM24 9L13 18L24 31L35 18Z" />
      <path d="M24 14L28 18L24 25L20 18ZM3 21L22 42L22 46L5 33ZM45 21L26 42L26 46L43 33Z" />
    </>
  ),
};

export function Insignia({ id }) {
  const rival = rivals.find((r) => r.frame === id);
  if (!rival) return null;
  return (
    <svg className="insignia" aria-hidden="true" viewBox="0 0 48 48" fill={rival.color}>
      {marks[id]}
    </svg>
  );
}

export function TrophyCase({ game, selected, update }) {
  return (
    <details className="trophies">
      <summary>Insígnias de chefe · {game.frames.length}/{rivals.length}</summary>
      <p>Escolha uma insígnia para exibir ao lado do nome.</p>
      {rivals.map(({ frame, name }) => {
        const wins = game.results.filter((w) => w.frame === frame);
        const active = selected === frame;
        const first = wins.at(-1);
        return (
          <button key={frame} disabled={!first} aria-pressed={active}
            onClick={() => update({ frame: active ? null : frame })}>
            <Insignia id={frame} />
            <span>
              <b>{frame}</b>
              <small>{first
                ? wins.length + (wins.length === 1 ? ' vitória' : ' vitórias') + ' · ' +
                  new Date(first.at).toLocaleDateString('pt-BR') + (first.demo ? ' · Exemplo' : '')
                : 'Derrote o ' + name}</small>
            </span>
            {!first ? <Lock aria-label="Bloqueada" /> : active && <Check aria-label="Em uso" />}
          </button>
        );
      })}
      {selected && <button className="link" onClick={() => update({ frame: null })}>Ocultar insígnia</button>}
    </details>
  );
}
