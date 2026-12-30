import { rivals, equippedFrame } from './battle';
import React, { useState } from 'react';
import { Check, Lock, ChevronRight } from 'lucide-react';
import { forms, stageOf, levelMeter, fighterArt } from './ascent';
import { order, equipped, portrait, uniform, mastery, objective } from './classes';
import { FighterChoice } from './Atlas';
function Crest({ name, rank }) {
  const i = order.indexOf(name);
  return i < 0 ? null : (
    <i
      aria-hidden="true"
      className="crest"
      data-rank={rank}
      style={{ backgroundPosition: (i % 3) * 50 + '% ' + Math.floor(i / 3) * 100 + '%' }}
    />
  );
}
export function Classes({ data, update, game, onChoose }) {
  const active = equipped(data, game);
  return (
    <div className="choices">
      <p>Trocar de classe mantém o XP e o domínio de todas as especialidades.</p>
      <div className="uniforms">
        {game.paths.slice(1).map(([title]) => {
          const { rank, value, target, label } = mastery(title, game);
          const locked = !game.unlocked.includes(title);
          return (
            <button
              key={title}
              aria-pressed={active === title}
              disabled={locked}
              onClick={() => {
                if (update({ title, look: 'class' })) onChoose?.();
              }}
            >
              <span className="miniArt" style={uniform(data.fighter, title)}>
                {locked ? <Lock /> : active === title ? <Check /> : null}
              </span>
              <b>{title}</b>
              <small>
                {rank > 0 && <strong>Grau {rank} · </strong>}
                {rank === 3 ? 'Domínio máximo' : value + '/' + target + ' ' + label}
              </small>
            </button>
          );
        })}
      </div>
      {!game.unlocked.includes('Monarca') && <small>Monarca exige o domínio das cinco especialidades.</small>}
    </div>
  );
}
export function ClassGoal({ game, active }) {
  const task = objective(active, game);
  if (!task) return null;
  const [label, n, t] = task;
  return (
    <div className="classGoal">
      <div className="row">
        <small className="tag">{active} · Semana</small>
        <b>{n >= t ? 'Concluída' : n + ' / ' + t}</b>
      </div>
      <div>{label}</div>
      <progress aria-label={label} value={Math.min(n, t)} max={t} />
    </div>
  );
}
export function Profile({ data, game, update, nav }) {
  const [preview, show] = useState(null);
  const actual = stageOf(game.level),
    i = preview ?? actual;
  const active = equipped(data, game);
  const meter = levelMeter(game.xp);
  const frame = equippedFrame(data, game);
  const wearing = active !== 'Atleta' && data.look !== 'level' && preview === null;
  const chooseLook = (look) => {
    show(null);
    update({ look });
  };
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
              aria-label={'Avatar · ' + (wearing ? active : forms[i].name)}
              data-frame={frame?.frame}
              style={{
                ...(preview === null ? portrait(data, game) : fighterArt(data.fighter, i)),
                '--rim': frame?.color,
              }}
            >
              <Crest name={active} rank={mastery(active, game)?.rank} />
            </div>
          )}
          <div className="bioInfo">
            <small className="tag">{data.rpg ? active + ' · Nível ' + game.level : 'Atleta'}</small>
            <h2>{name}</h2>
            {data.rpg && (
              <>
                <div className="row">
                  <b>
                    {wearing
                      ? 'Traje de ' +
                        active +
                        (mastery(active, game)?.rank ? ' · Grau ' + mastery(active, game).rank : '')
                      : preview === null
                        ? forms[i].name
                        : 'Prévia · ' + forms[i].name}
                  </b>
                  <small>
                    {meter.value} / {meter.max} XP
                  </small>
                </div>
                <progress aria-label="Progresso do nível atual" value={meter.value} max={meter.max} />
                {active !== 'Atleta' && (
                  <div className="switcher look">
                    <button aria-pressed={wearing} onClick={() => chooseLook('class')}>
                      Traje da classe
                    </button>
                    <button aria-pressed={!wearing} onClick={() => chooseLook('level')}>
                      Forma do nível
                    </button>
                  </div>
                )}
                {!wearing && (
                  <div className="forms">
                    {forms.map((f, j) => (
                      <button key={f.at} aria-pressed={i === j} onClick={() => show(j === actual ? null : j)}>
                        <small>Nv. {f.at}</small>
                        {f.name}
                      </button>
                    ))}
                  </div>
                )}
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
              <ClassGoal game={game} active={active} />
              <details className="classPicker" open={active === 'Atleta'}>
                <summary>{active === 'Atleta' ? 'Escolher classe' : 'Classe · ' + active}</summary>
                <Classes {...{ data, game, update }} onChoose={() => show(null)} />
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
            {data.rpg && (
              <fieldset className="trophies">
                <legend>Moldura do perfil</legend>
                <button className="soft" aria-pressed={!frame} onClick={() => update({ frame: null })}>
                  Sem moldura
                </button>
                {rivals.map((r) => {
                  const locked = !game.frames.some((f) => f.frame === r.frame);
                  return (
                    <button
                      className="soft"
                      key={r.frame}
                      disabled={locked}
                      aria-pressed={frame?.frame === r.frame}
                      onClick={() => update({ frame: r.frame })}
                    >
                      {locked ? <Lock size={14} /> : <i style={{ borderColor: r.color }} />}
                      {r.frame}
                    </button>
                  );
                })}
                <small>
                  Vença o chefe correspondente para liberar cada moldura. As vitórias de exemplo contam
                  enquanto estiverem no histórico.
                </small>
              </fieldset>
            )}
          </details>
        </section>
      </div>
    </>
  );
}
