import {fighterArt} from './ascent';
import { stageOf } from './ascent';
import React, { useState } from 'react';
import { Check, Trophy, Swords, Shield, Star, Crown, Flame, Lock, Copy, Trash2 } from 'lucide-react';
import { Atlas } from './Atlas';
import { readScore } from './ascent';

function Circle({ game, data, update }) {
  const [alias, name] = useState(''),
    [code, type] = useState(''),
    [note, notify] = useState('');
  const peers = (data.friends || []).filter((x) => x.week === game.week);
  const self = { alias: 'Você', days: game.weekDays, demo: game.weekly.some((x) => x.demo), me: true };
  const token = ['SOLO1', game.week, self.days, self.demo ? 'D' : 'R'].join('|');
  function add(e) {
    e.preventDefault();
    try {
      const item = readScore(code, game.week);
      const label = alias.trim();
      if (!label || label.toLowerCase() === 'você') throw new Error('Escolha outro apelido.');
      update({ friends: [...peers.filter((x) => x.alias !== label), { ...item, alias: label }] });
      type('');
      name('');
      notify('Placar atualizado.');
    } catch (error) {
      notify(error.message);
    }
  }
  return (
    <details className="panel fold">
      <summary>Ranking entre amigos</summary>
      <p>
        Opcional e local. Troquem códigos para comparar os dias treinados nesta semana. Os resultados são
        declarados, sem verificação online. O código inclui só a semana, os dias e a indicação de exemplo.
      </p>
      <button
        className="soft"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(token);
            notify('Código copiado.');
          } catch {
            notify('Selecione o código para copiar.');
          }
        }}
      >
        <Copy />
        Copiar meu placar
      </button>
      <code>{token}</code>
      <form onSubmit={add}>
        <input
          placeholder="Apelido do amigo"
          aria-label="Apelido do amigo"
          maxLength={24}
          value={alias}
          required
          onChange={(e) => name(e.target.value)}
        />
        <input
          placeholder="Código da semana"
          aria-label="Código da semana"
          value={code}
          maxLength={60}
          required
          onChange={(e) => type(e.target.value)}
        />
        <button className="soft">Adicionar ou atualizar</button>
      </form>
      <small role="status">{note}</small>
      {[self, ...peers]
        .sort((a, b) => b.days - a.days)
        .map((item) => (
          <div className="row peer" key={item.alias}>
            <b>
              {item.alias} {item.demo && <small>· Exemplo</small>}
            </b>
            <span>{item.days} / 7 dias</span>
            {!item.me && (
              <button
                aria-label={'Remover ' + item.alias}
                onClick={() => update({ friends: peers.filter((p) => p !== item) })}
              >
                <Trash2 />
              </button>
            )}
          </div>
        ))}
    </details>
  );
}

export function Rewards({ result }) {
  if (!result) return null;
  return (
    <div className="reward">
      <div className="row">
        <strong>+{result.earned} XP</strong>
        <b>
          <Swords /> {result.damage} de dano
        </b>
      </div>
      {result.levelUp && (
        <p>Você subiu de nível! {result.newForm && 'Nova forma desbloqueada · ' + result.newForm}</p>
      )}
      {result.victory && <p>Vitória sobre {result.victory}!</p>}
      {result.prs.map((pr) => (
        <div key={pr.name}>
          <Trophy /> {pr.name} · Recorde de {pr.kind.toLowerCase()}
        </div>
      ))}
    </div>
  );
}

export function Ascension({ data, update, game }) {
  const { level, xp, boss, unlocked, paths, attributes, missions, badges } = game;
  const active = unlocked.includes(data.title) ? data.title : unlocked.at(-1);
  const [mode, setMode] = useState(() => (location.hash === '#corpo' ? 'Corpo' : 'Jornada'));
  if (!data.rpg)
    return (
      <>
        <h2>Ascensão</h2>
        <p>As recompensas estão ocultas. Você pode exibi-las a qualquer momento.</p>
        <button className="primary" onClick={() => update({ rpg: true })}>
          Mostrar gamificação
        </button>
        <Atlas fighter={data.fighter} update={update} history={data.history} weekly={game.weekly} />
      </>
    );
  return (
    <>
      <div className="row">
        <h2>Ascensão</h2>
        <small className="gold">
          <Crown /> Nível {level}
        </small>
      </div>
      <div className="switcher sections">
        {['Jornada', 'Corpo', 'Coleção'].map((v) => (
          <button key={v} aria-pressed={mode === v} onClick={() => setMode(v)}>
            {v}
          </button>
        ))}
      </div>
      {mode === 'Jornada' && (
        <>
          <div className="questGrid">
            <section className={'panel player stage' + stageOf(level)}>
              <div
                className="portrait"
                style={{ backgroundImage: fighterArt(data.fighter).backgroundImage }}
              />
              <small className="tag">
                <Shield />
                Classe
              </small>
              <h1>{active}</h1>
              <button className="soft" onClick={() => setMode('Corpo')}>
                Mapa muscular
              </button>
              <div className="meter">
                <div className="row">
                  <b>{xp % 300} / 300 XP</b>
                  <small>Nível {level + 1}</small>
                </div>
                <progress value={xp % 300} max={300} aria-label="Progresso no nível" />
              </div>
            </section>
            <section data-phase={boss.phase} className={'panel enemy phase' + (boss.wins % 3)}>
              <small className="tag">
                <Swords />
                Temporada de {new Date().toLocaleDateString('pt-BR', { month: 'long' })}
              </small>
              <h1>{boss.name}</h1>
              <p>
                {boss.phase} · {boss.wins} {boss.wins === 1 ? 'vitória' : 'vitórias'}
              </p>
              <div className="meter">
                <div className="row">
                  <b>
                    {boss.health} / {boss.max} HP
                  </b>
                  <small>Vida restante</small>
                </div>
                <progress value={boss.health} max={boss.max} aria-label="Vida do chefe" />
              </div>
            </section>
          </div>
          <section className="panel quests">
            <div className="row">
              <h3>Missões da semana</h3>
              <small>
                {missions.filter(([, n, t]) => n >= t).length} / {missions.length}
              </small>
            </div>
            {missions.map(([label, n, t]) => (
              <div className="row task" key={label}>
                {n >= t ? <Check /> : <Flame />}
                <span>{label}</span>
                <progress aria-label={label} max={t} value={Math.min(n, t)} />
                <b>
                  {Math.min(n, t)}/{t}
                </b>
              </div>
            ))}
            <small>
              {game.streak} {game.streak === 1 ? 'semana ativa' : 'semanas ativas seguidas'} · pelo menos um
              treino por semana
            </small>
            {data.history.some((x) => x.demo) && (
              <small>Inclui treinos de exemplo. Você pode removê-los pelo perfil.</small>
            )}
          </section>
          <details className="panel fold">
            <summary>
              Temporada {game.seasonGoal[0]} ·{' '}
              {game.seasonGoal[1] >= game.seasonGoal[2] ? 'Desafio concluído' : 'Desafio mensal'}
            </summary>
            <div className="row task">
              <Star />
              <span>{game.seasonGoal[3]}</span>
              <b>
                {game.seasonGoal[1]}/{game.seasonGoal[2]}
              </b>
            </div>
            <p>
              Cada série concluída rende 3 XP e causa 4 de dano. Completar a ficha soma 26 XP e mais 28 de
              dano. O primeiro registro do dia dá 30 XP. Cada exercício com recorde vale 5 XP, até 30 extras
              por treino.
            </p>
            <p>
              A cada 300 XP, você sobe de nível. O chefe muda a cada vitória e ganha até 500 HP adicionais. A
              batalha recomeça no primeiro dia do mês. Você mantém XP, classes e medalhas. As missões
              acompanham sua meta semanal e reiniciam toda segunda.
            </p>
          </details>
          <Circle game={game} data={data} update={update} />
        </>
      )}
      {mode === 'Corpo' && (
        <>
          <Atlas
            fighter={data.fighter}
            update={update}
            history={data.history}
            weekly={game.weekly}
            level={level}
          />
          <details className="panel fold">
            <summary>Atributos e transformação</summary>
            <p>
              A aura amarela evolui nos níveis 4, 8 e 12. O mapa mostra séries registradas, sem estimar
              recuperação.
            </p>
            {attributes.map(([label, n, desc]) => (
              <div className="row task" key={label}>
                <b>{label}</b>
                <small>
                  {n} {desc}
                </small>
              </div>
            ))}
          </details>
        </>
      )}
      {mode === 'Coleção' && (
        <>
          <section className="panel">
            <h3>Escolha sua classe</h3>
            {paths.map(([label, n, t, desc]) => (
              <button
                className="line"
                key={label}
                disabled={n < t}
                aria-pressed={label === active}
                onClick={() => update({ title: label })}
              >
                {n < t ? <Lock /> : <Shield />}
                <span>
                  <b>{label}</b>
                  <small>
                    {t} · {desc}
                  </small>
                </span>
                {label === active ? <Check /> : Math.min(n, t) + '/' + t}
              </button>
            ))}
          </section>
          <section className="panel">
            <h3>Conquistas</h3>
            {badges.map(([label, n, t, desc, rarity]) => (
              <div key={label} className="line medal" data-earned={n >= t} data-rarity={rarity}>
                {n < t ? <Lock /> : <Star />}
                <span>
                  <b>{label}</b>
                  <small>
                    {Math.min(n, t)}/{t} · {desc}
                  </small>
                </span>
                <small>{rarity}</small>
              </div>
            ))}
          </section>
          <section className="panel">
            <h3>Chefes derrotados · {game.wins}</h3>
            {data.history
              .filter((x) => game.log.get(x)?.victory)
              .map((x, i) => (
                <div className="row task" key={i}>
                  <Trophy />
                  <span>{game.log.get(x).victory}</span>
                  <small>{new Date(x.at).toLocaleDateString('pt-BR')}</small>
                </div>
              ))}
            {!game.wins && <p>Registre suas séries para reduzir a vida do primeiro chefe.</p>}
          </section>
        </>
      )}
    </>
  );
}
