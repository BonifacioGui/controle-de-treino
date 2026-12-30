import React from 'react';

const regions = {
  OMBROS: 'M39 34 Q19 34 20 56 L32 51 Z',
  BRAÇOS: 'M20 58 L32 54 Q34 64 26 79 L18 104 L12 101 L15 79 Z',
  PERNAS: 'M31 100 L49 106 L48 142 L44 181 L34 183 L31 159 L33 144 Q24 121 31 100Z',
  PEITO: 'M40 35 L49 38 L49 61 Q39 64 31 55 Z',
  CORE: 'M32 60 L49 65 L49 102 L32 95 L36 80Z',
  COSTAS: 'M40 35 L49 36 L49 102 L32 95 L36 80 L28 58Z',
};
export default function MuscleMap({ selected, onSelect, counts }) {
  return (
    <svg
      viewBox="0 0 226 210"
      className="mx-auto h-60 max-w-full"
      aria-label="Mapa muscular. Selecione uma região"
    >
      {[false, true].map((back) => (
        <g key={String(back)} transform={back ? 'translate(126 0)' : undefined}>
          <path fill="currentColor" opacity=".25" d="M44 29 Q30 4 50 4 Q70 4 56 29 L57 35 H43Z" />
          {Object.entries(regions)
            .filter(([name]) => (back ? !['PEITO', 'CORE'].includes(name) : name !== 'COSTAS'))
            .map(([name, d]) => (
              <g
                key={name}
                role="button"
                tabIndex="0"
                aria-label={name + ' · ' + (counts[name] || 0) + ' séries'}
                aria-pressed={selected === name}
                onClick={() => onSelect(name)}
                onKeyDown={(e) => {
                  if (['Enter', ' '].includes(e.key)) {
                    e.preventDefault();
                    onSelect(name);
                  }
                }}
                className="cursor-pointer outline-offset-2"
                fill={
                  selected === name
                    ? 'rgb(var(--primary))'
                    : counts[name]
                      ? 'rgb(var(--secondary))'
                      : 'currentColor'
                }
                opacity={selected === name ? 1 : counts[name] ? 0.55 : 0.17}
              >
                <path d={d} />
                <path transform="translate(100 0) scale(-1 1)" d={d} />
              </g>
            ))}
          <text x="50" y="201" textAnchor="middle" fill="currentColor" fontSize="10">
            {back ? 'Costas' : 'Frente'}
          </text>
        </g>
      ))}
    </svg>
  );
}
