import React, { useState } from 'react';
import { countByGroup, regions, forms, stageOf } from './ascent';
import { Check, Zap } from 'lucide-react';

// Coordinates are in the original paired illustration, scaled to 660 units.
const male = {
  Peito: [169, 'M167 127 Q135 114 106 154 Q110 188 165 168Z'],
  Bíceps: [169, 'M102 169 Q75 163 65 209 Q76 234 99 208 Q110 191 102 169Z'],
  Quadríceps: [168, 'M127 286 Q85 350 108 401 L134 403 Q154 379 163 318Z'],
  Costas: [490, 'M488 107 L474 107 L429 145 Q420 181 457 229 L482 244Z'],
  Tríceps: [490, 'M421 164 Q399 161 387 212 Q398 229 424 195Z'],
  Glúteos: [490, 'M488 270 Q449 246 443 304 Q460 327 487 315Z'],
  Posteriores: [490, 'M439 314 Q415 350 434 413 L454 419 Q482 357 485 325 Q454 332 439 314Z'],
  Panturrilhas: [490, 'M424 439 Q391 463 410 522 Q464 504 442 440Z'],
};
const female = {
  Peito: [180, 'M177 157 Q146 155 135 194 Q133 231 177 206Z'],
  Bíceps: [180, 'M128 193 Q110 187 99 238 Q110 260 130 215Z'],
  Quadríceps: [180, 'M140 308 Q101 355 132 424 L150 423 Q171 373 176 333Z'],
  Costas: [481, 'M479 144 L462 145 Q423 177 440 212 L457 250 L477 259Z'],
  Tríceps: [481, 'M429 192 Q405 195 402 250 Q419 247 432 211Z'],
  Glúteos: [481, 'M478 281 Q442 262 432 320 Q453 346 478 329Z'],
  Posteriores: [481, 'M430 330 Q402 373 438 425 L453 419 L475 341 Q450 347 430 330Z'],
  Panturrilhas: [481, 'M418 453 Q392 483 409 527 Q454 513 432 453Z'],
};
export function FighterChoice({ fighter, update }) {
  return (
    <div className="switcher" role="group" aria-label="Avatar">
      {['male', 'female'].map((id, i) => (
        <button key={id} aria-pressed={(fighter || 'male') === id} onClick={() => update({ fighter: id })}>
          {i ? 'Feminino' : 'Masculino'}
        </button>
      ))}
    </div>
  );
}
export function Atlas({ history, weekly, level, solo = false, fighter, update }) {
  const shape = fighter === 'female' ? female : male;
  const actual = stageOf(level || 1);
  const [preview, show] = useState(null);
  const intensity = preview ?? actual;
  const next = forms[actual + 1];
  const [period, select] = useState('Último treino');
  const [focus, focusOn] = useState('');
  const [charged, transform] = useState(Boolean(level));
  const entries = period === 'Semana' ? weekly : period === 'Tudo' ? history : history.slice(0, 1);
  const groups = countByGroup(entries);
  const chosen = focus || Object.keys(groups)[0] || 'Peito';
  const lines = groups[chosen] || [];
  const current = entries[0];

  return (
    <section className={'atlas panel ' + (solo ? 'compact' : '')}>
      <div className="row">
        <h3>Mapa muscular</h3>
        {level && (
          <button
            className="soft"
            aria-pressed={charged}
            onClick={() => {
              show(null);
              transform(!charged);
            }}
          >
            <Zap size={16} />
            {charged ? 'Aura ativa' : 'Ativar aura'}
          </button>
        )}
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
        <div className={'anatomy ' + ('stage' + (charged ? intensity : 0))}>
          <img
            src={fighter === 'female' ? '/female.webp' : '/male.webp'}
            alt="Atleta do SOLO de frente e de costas"
            width="660"
            height="660"
          />
          {charged && intensity >= 2 && (
            <svg className="bolts" aria-hidden="true" viewBox="0 0 660 660">
              {[0, 1].map((i) => (
                <path
                  key={i}
                  transform={'translate(' + 330 * i + ' 0)'}
                  d="M59 482L26 393 44 402 15 326 24 332 8 242 31 279 24 201 64 132 55 176 92 96 M220 102L274 138 262 112 310 212 296 199 324 297 304 283 322 377 290 348 302 441 276 486 295 568"
                />
              ))}
            </svg>
          )}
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
          {!solo && (
            <>
              <FighterChoice fighter={fighter} update={update} />
              {level && (
                <div className="formPanel">
                  <div className="row">
                    <strong aria-live="polite">
                      {preview !== null ? 'Prévia · ' : ''}
                      {forms[intensity].name}
                    </strong>
                    {preview !== null ? (
                      <button className="link" onClick={() => show(null)}>
                        Voltar ao meu nível
                      </button>
                    ) : (
                      <small>Nível {level}</small>
                    )}
                  </div>
                  <div className="forms">
                    {forms.map((f, i) => (
                      <button
                        key={f.at}
                        aria-pressed={intensity === i}
                        onClick={() => {
                          show(i === actual ? null : i);
                          transform(true);
                        }}
                      >
                        <small>Nv. {f.at}</small>
                        {f.name}
                      </button>
                    ))}
                  </div>
                  <small>
                    {next
                      ? 'Próxima forma no nível ' + next.at + ' · Toque para visualizar'
                      : 'Transformação máxima'}
                  </small>
                </div>
              )}
            </>
          )}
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
            Laranja indica os grupos treinados. O contorno branco indica a seleção. Cada série conta para o
            grupo principal do exercício.
          </small>
        </div>
      </div>
    </section>
  );
}
