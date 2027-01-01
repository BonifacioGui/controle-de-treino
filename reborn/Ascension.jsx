import { Insignia } from './Insignia';
import { Classes, ClassGoal } from './Profile';
import { levelMeter } from './ascent';
import { portrait } from './classes';
import { stageOf } from './ascent';
import React, { useState } from 'react';
import { Check, ChevronRight, Swords, Shield, Star, Crown, Flame, Lock, Copy, Trash2 } from 'lucide-react';
import { Atlas } from './Atlas';
import { readScore } from './ascent';

function Circle({ game, data, update }) {
  const [alias, name] = useState(''),
    [code, type] = useState(''),
    [note, notify] = useState('');
  const peers = (data.friends || []).filter((x) => x.week === game.week);
  const self = { alias: 'Você', days: game.weekDays, demo: game.weekly.some((x) => x.demo), me: true };
  const token = ['SOLO1', game.week, self.days, self.demo ? 'D' : 'R'].join('|');
  async function add(e) {
    e.preventDefault();
    try {
      const item = readScore(code, game.week);
      const label = alias.trim();
      if (!label || label.toLowerCase() === 'você') throw new Error('Escolha outro apelido.');
      if (!await update({ friends: [...peers.filter((x) => x.alias !== label), { ...item, alias: label }] })) return;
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

export function BossLink({ boss, onOpen }) {
  return (
    <button className="bossLink" onClick={onOpen}>
      <span className="bossPortrait" aria-hidden="true" />
      <span className="bossData">
        <span className="bossTitle"><b>Boss · {boss.name}</b><small>{boss.health} / {boss.max} HP</small></span>
        <span className="bossTrack" aria-hidden="true">
          <span style={{ width: (100 * boss.health / boss.max) + '%' }} />
        </span>
      </span>
      <ChevronRight />
    </button>
  );
}

export function Rewards({ result, animate = false }) {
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
      <div className="hitSummary">
        {result.opponent} · {result.healthBefore} → {result.healthAfter} HP
      </div>
      {result.healthMax > 0 && (
        <div className="bossTrack" aria-hidden="true">
          <span className={animate && result.damage ? 'bossHit' : ''}
            style={{ '--before': (100 * result.healthBefore / result.healthMax) + '%',
              width: (100 * result.healthAfter / result.healthMax) + '%' }} />
        </div>
      )}
      {result.bonusDamage > 0 && <small>Inclui {result.bonusDamage} de dano por afinidade.</small>}
      {result.clipped && <p>Limite diário de dano atingido. Todas as séries foram registradas.</p>}
      {result.phaseChange && <p>O chefe entrou em {result.phaseChange}.</p>}
      {result.victory && (
        <p>
          Vitória sobre {result.victory}!{' '}
          {result.carry > 0 && result.nextOpponent + ' recebeu ' + result.carry + ' de dano excedente.'}
        </p>
      )}
      {result.reward && <p className="newInsignia">
          <Insignia id={result.reward} />
          Insígnia {result.reward} desbloqueada. Equipe em Perfil.
        </p>}
    </div>
  );
}

export function Ascension({ data, update, game }) {
  const { level, xp, boss, unlocked, attributes, missions, badges } = game;
  const meter = levelMeter(xp);
  const active = unlocked.includes(data.title) ? data.title : 'Atleta';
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
              <div className="portrait" style={portrait(data, game)} />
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
                  <b>
                    {meter.value} / {meter.max} XP
                  </b>
                  <small>Nível {level + 1}</small>
                </div>
                <progress value={meter.value} max={meter.max} aria-label="Progresso no nível" />
              </div>
            </section>
            <section id="boss" tabIndex={-1} aria-label={boss.name} data-phase={boss.phase} className={'panel enemy phase' + (boss.wins % 3)}>
              <small className="tag">
                <Swords />
                Boss · {new Date().toLocaleDateString('pt-BR', { month: 'long' })}
              </small>
              <h1>{boss.name}</h1>
              <p>
                {boss.phase} · {boss.wins} {boss.wins === 1 ? 'vitória' : 'vitórias'}
              </p>
              <span className="affinity">Afinidade · {boss.focus}</span>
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
          <details className="panel fold">
            <summary>Batalha do mês · {game.arena.total} de dano</summary>
            <p>
              Qualquer ficha causa dano. Uma ficha completa com {boss.focus.toLowerCase()} soma até 12 de dano
              extra contra {boss.name}. Mantenha a ordem do seu plano.
            </p>
            <div className="row task">
              <Insignia id={boss.frame} />
              <span>Insígnia {boss.frame}</span>
              <small>{game.frames.some((f) => f.frame === boss.frame) ? 'Conquistada' : 'Ao vencer'}</small>
            </div>
            <div className="row task">
              <span>Treinos com dano</span>
              <b>{game.arena.hits}</b>
            </div>
            <div className="row task">
              <span>Bônus incluído no total</span>
              <b>{game.arena.bonus}</b>
            </div>
            <div className="row task">
              <span>Vida inicial da temporada</span>
              <b>{game.arena.base} HP</b>
            </div>
            <p>
              A partir de seis fichas completas no mês anterior, o primeiro chefe usa cinco vezes a mediana do
              dano básico dessas fichas, arredondada para dezenas, entre 300 e 500 HP. Sem essa referência ou
              em uma temporada iniciada nas regras anteriores, são 500 HP.
            </p>
            <p>
              O chefe desperta após perder 35% da vida e entra em Fúria aos 70%. A primeira vitória contra
              cada tipo libera uma insígnia. O dano que sobra passa ao próximo chefe.
            </p>
          </details>
          <section className="panel quests">
            <ClassGoal game={game} active={active} />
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
              Cada uma das primeiras 18 séries previstas e concluídas rende 3 XP e causa 4 de dano. Completar
              a ficha soma 26 XP e mais 28 de dano. O primeiro registro do dia dá 30 XP. Cada exercício com
              recorde vale 5 XP, até 30 extras por treino. Limite diário de 200 XP e 200 de dano.
            </p>
            <p>
              Até o nível 12 são 300 XP por nível. Depois, o custo aumenta em 20 XP a cada nível. O chefe muda
              a cada vitória e ganha até 500 HP adicionais. A batalha recomeça no primeiro dia do mês. Você
              mantém XP, classes e medalhas. As missões acompanham sua meta semanal e reiniciam toda segunda.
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
              Visualize as transformações no Perfil. O mapa mostra séries registradas, sem estimar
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
            <Classes {...{ data, game, update }} />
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
            {game.results.map((win, i) => (
              <div className="row task" key={i}>
                <Insignia id={win.frame} />
                <span>
                  {win.name}
                  <small style={{ display: 'block' }}>
                    {win.max} HP{win.carry > 0 && ' · ' + win.carry + ' de dano excedente'}
                    {win.demo ? ' · Exemplo' : ''}
                  </small>
                </span>
                <small>{new Date(win.at).toLocaleDateString('pt-BR')}</small>
              </div>
            ))}
            {!game.wins && <p>Registre suas séries para reduzir a vida do primeiro chefe.</p>}
          </section>
        </>
      )}
    </>
  );
}
