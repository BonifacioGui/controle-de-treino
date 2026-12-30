import React, { useState } from 'react';
import { countByGroup, regions } from './ascent';
import { Check, Zap } from 'lucide-react';

// Coordinates are in the original paired illustration, scaled to 660 units.
const shape = {
  Peito: [169, 'M167 126 Q136 116 113 141 L108 152 Q117 167 150 161 Q170 159 167 145Z'],
  Bíceps: [169, 'M100 161 Q83 162 75 188 Q67 211 74 219 Q95 208 103 187 Q109 168 100 161Z'],
  Quadríceps: [167, 'M129 260 Q102 299 99 344 Q98 375 115 401 L130 395 Q157 343 151 310 L140 288Z'],
  Costas: [495, 'M492 91 L477 95 Q466 112 423 126 Q438 138 435 180 L457 226 L473 206 L490 222Z'],
  Tríceps: [495, 'M424 160 Q399 171 397 191 L401 218 Q431 206 431 180Z'],
  Glúteos: [495, 'M492 263 Q479 239 457 255 Q442 276 443 303 Q465 326 493 309Z'],
  Posteriores: [495, 'M441 307 Q415 346 433 397 L448 419 Q481 351 482 320 Q460 321 441 307Z'],
  Panturrilhas: [495, 'M432 439 Q411 450 411 486 Q411 510 420 530 Q454 511 458 489 Q454 453 445 444Z'],
};
export function Atlas({ history, weekly, level = 1, solo = false }) {
  const [period, select] = useState('Último treino');
  const [focus, focusOn] = useState('');
  const [charged, transform] = useState(true);
  const entries = period === 'Semana' ? weekly : period === 'Tudo' ? history : history.slice(0, 1);
  const groups = countByGroup(entries);
  const chosen = focus || Object.keys(groups)[0] || 'Peito';
  const lines = groups[chosen] || [];
  const current = entries[0];
  const intensity = level >= 8 ? 3 : level >= 4 ? 2 : 1;
  return (
    <section className={'atlas panel ' + (solo ? 'compact' : '')}>
      <div className="row">
        <h3>Mapa muscular</h3>
        <button className="soft" aria-pressed={charged} onClick={() => transform(!charged)}>
          <Zap size={16} />
          {charged ? 'Aura ativa' : 'Ativar aura'}
        </button>
      </div>
      {!solo && (
        <div className="switcher">
          {['Último treino', 'Semana', 'Tudo'].map((label) => (
            <button
              key={label}
              aria-pressed={period === label}
              onClick={() => {
                select(label);
                focusOn('');
              }}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      <div className="maplayout">
        <div className={'anatomy ' + (charged ? 'charged stage' + intensity : '')}>
          <img src="/atlas.webp" alt="Atleta do SOLO de frente e de costas" width="660" height="660" />
          <svg viewBox="0 0 660 660" aria-label="Áreas musculares">
            {regions.map((name) => {
              const [axis, d] = shape[name];
              return (
                <g
                  key={name}
                  className={(groups[name] ? 'trained ' : '') + (name === chosen ? 'chosen' : '')}
                  role="button"
                  tabIndex={0}
                  aria-label={
                    name +
                    ', ' +
                    (groups[name]?.length || 0) +
                    (groups[name]?.length === 1 ? ' série' : ' séries')
                  }
                  aria-pressed={name === chosen}
                  onClick={() => focusOn(name)}
                  onKeyDown={(e) => {
                    if (['Enter', ' '].includes(e.key)) {
                      e.preventDefault();
                      focusOn(name);
                    }
                  }}
                >
                  <path d={d} />
                  <path transform={'translate(' + axis * 2 + ' 0) scale(-1 1)'} d={d} />
                </g>
              );
            })}
          </svg>
        </div>
        <div>
          <small className="tag">
            {period === 'Último treino' && current
              ? new Date(current.at).toLocaleDateString('pt-BR') + (current.demo ? ' · Exemplo' : '')
              : 'Séries por grupo'}
          </small>
          <h3>
            {chosen} · {lines.length} {lines.length === 1 ? 'série' : 'séries'}
          </h3>
          {lines.length ? (
            <div className="breakdown">
              {[...new Set(lines.map((r) => r.name))].map((name) => (
                <div className="row" key={name}>
                  {name}
                  <b>{lines.filter((r) => r.name === name).length}</b>
                </div>
              ))}
            </div>
          ) : (
            <p>Sem séries registradas para este grupo.</p>
          )}
          <div className="groupList">
            {regions.map((name) => (
              <button key={name} aria-pressed={chosen === name} onClick={() => focusOn(name)}>
                {groups[name] && <Check />}
                {name}
              </button>
            ))}
          </div>
          <small>
            Violeta indica os grupos treinados. Dourado indica a seleção. Cada série conta para o grupo
            principal do exercício.
          </small>
        </div>
      </div>
    </section>
  );
}
