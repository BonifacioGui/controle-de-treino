import React, { useState } from 'react';
import { Check, Lock, ChevronRight } from 'lucide-react';
import { forms, stageOf, levelMeter, fighterArt } from './ascent';
import { FighterChoice } from './Atlas';
function Crest({ name }) {
  const i = ['Guardião', 'Estrategista', 'Titã', 'Caçador', 'Berserker', 'Monarca'].indexOf(name);
  return i < 0 ? null : (
    <i
      aria-hidden="true"
      className="crest"
      style={{ backgroundPosition: (i % 3) * 50 + '% ' + Math.floor(i / 3) * 100 + '%' }}
    />
  );
}
export function Classes({ data, update, game }) {
  const active = game.unlocked.includes(data.title) ? data.title : 'Atleta';
  return (
    <div className="choices">
      <p>Escolha livremente. Trocar de classe mantém seu XP e o domínio de cada especialidade.</p>
      {game.paths.slice(1).map(([label, n, t, desc]) => {
        const locked = !game.unlocked.includes(label);
        return (
          <button
            key={label}
            className="line"
            disabled={locked}
            aria-pressed={active === label}
            onClick={() => update({ title: label })}
          >
            <Crest name={label} />
            <span>
              <b>{label}</b>
              <small>
                {label === 'Monarca' ? 'Domine as cinco classes' : desc} · {Math.min(n, t)}/{t}
              </small>
            </span>
            {locked ? <Lock /> : active === label ? <Check /> : n >= t ? <small>Domínio</small> : null}
          </button>
        );
      })}
    </div>
  );
}
export function Profile({ data, game, update, nav }) {
  const [preview, show] = useState(null);
  const actual = stageOf(game.level),
    i = preview ?? actual;
  const active = game.unlocked.includes(data.title) ? data.title : 'Atleta';
  const meter = levelMeter(game.xp);
  const name = data.name || 'Guilherme Bonifácio';
  return (
    <>
      <div className="row">
        <h2>Perfil</h2>
        <button
          className="soft"
          onClick={() => document.getElementById('prefs').scrollIntoView({ block: 'center' })}
        >
          Ajustes
        </button>
      </div>
      <div className="bioGrid">
        <section className="panel identity">
          {data.rpg && (
            <div
              className="heroPortrait"
              role="img"
              aria-label={'Avatar · ' + forms[i].name}
              style={fighterArt(data.fighter, i)}
            >
              <Crest name={active} />
            </div>
          )}
          <div className="bioInfo">
            <small className="tag">{data.rpg ? active + ' · Nível ' + game.level : 'Atleta'}</small>
            <h2>{name}</h2>
            {data.rpg && (
              <>
                <div className="row">
                  <b>{preview === null ? forms[i].name : 'Prévia · ' + forms[i].name}</b>
                  <small>
                    {meter.value} / {meter.max} XP
                  </small>
                </div>
                <progress aria-label="Progresso do nível atual" value={meter.value} max={meter.max} />
                <div className="forms">
                  {forms.map((f, j) => (
                    <button key={f.at} aria-pressed={i === j} onClick={() => show(j === actual ? null : j)}>
                      <small>Nv. {f.at}</small>
                      {f.name}
                    </button>
                  ))}
                </div>
                {preview !== null && (
                  <button className="link" onClick={() => show(null)}>
                    Voltar à minha forma
                  </button>
                )}
              </>
            )}
          </div>
        </section>
        <section className="panel profileSide">
          <h3>Trajetória</h3>
          <div className="figures">
            {[
              [data.history.length, 'Treinos'],
              [game.records, 'Recordes'],
              [game.streak, 'Semanas seguidas'],
            ].map(([n, label]) => (
              <div key={label}>
                <b>{n}</b>
                <small>{label}</small>
              </div>
            ))}
          </div>
          {data.history.some((r) => r.demo) && <small>Inclui treinos de exemplo.</small>}
          {data.rpg && (
            <>
              <details className="classPicker">
                <summary>{active === 'Atleta' ? 'Escolher classe' : 'Classe · ' + active}</summary>
                <Classes {...{ data, game, update }} />
              </details>
              <button className="line" onClick={() => nav(3)}>
                <span>
                  Ascensão<small>Chefes, missões e conquistas</small>
                </span>
                <ChevronRight />
              </button>
            </>
          )}
          <button className="line" onClick={() => nav(2)}>
            <span>
              Evolução<small>Medidas, mapa muscular e histórico</small>
            </span>
            <ChevronRight />
          </button>
          <details>
            <summary>Personalizar perfil</summary>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const value = new FormData(e.currentTarget).get('name').trim();
                if (value) update({ name: value });
              }}
            >
              <label>
                Nome de exibição
                <input name="name" required pattern=".*\S.*" maxLength={40} defaultValue={name} />
              </label>
              <button className="soft">Salvar nome</button>
            </form>
            <FighterChoice fighter={data.fighter} update={update} />
          </details>
        </section>
      </div>
    </>
  );
}
