import { liveRecords } from './records';
import { CloudSync } from './CloudSync';
import { connect } from './database';
import { Recovery } from './Recovery';
import { ExerciseLibrary, MoveGuide } from './ExerciseLibrary';
import { replaceMove } from './replacement';
import { GoalEditor, Guidance } from './Guidance';
import { parseGoal, prepareSession } from './progression';
import { visibleHistory, recent, comparison, nextPending } from './coaching';
import { Profile } from './Profile';
import { Body } from './Body';

import { progress, exerciseId, displayName } from './model';
import { portrait } from './classes';
import React, { useState, useRef, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import {
  Cloud,
  House,
  Dumbbell,
  ChartNoAxesCombined,
  UserRound,
  Play,
  Clock3,
  List,
  Check,
  ChevronRight,
  ChevronLeft,
  X,
  Timer,
  Trophy,
  Flame,
  CalendarDays,
  Layers,
  SlidersHorizontal,
  Download,
  RotateCcw,
  Repeat2,
} from 'lucide-react';
import { plans, start, finish, offset, stamp, clock, total } from './model';
import { SymbolMark, Current, Print, Stamp } from './Identity';
import styles from './style.css?inline';
import theme from './violet.css?inline';
import { journey } from './ascent';
import { WeeklyReport } from './WeeklyReport';
import { Ascension, BossLink, Rewards } from './Ascension';
import { Atlas } from './Atlas';
const labels = ['Hoje', 'Fichas', 'Evolução', 'Perfil'];
const icons = [House, Dumbbell, ChartNoAxesCombined, UserRound];
const fmt = (n) => n.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
const form = (d, opts = { day: 'numeric', month: 'short' }) =>
  new Date(d).toLocaleDateString('pt-BR', opts).replaceAll('.', '');
function Logo() {
  return (
    <strong className="logo">
      <SymbolMark />
      SOLO
    </strong>
  );
}
function Sheet({ close, children, locked }) {
  const ref = useRef();
  useEffect(() => {
    const node = ref.current;
    node.showModal();
    return () => node.close();
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={(e) => locked ? e.preventDefault() : close()}
      onClick={(e) => {
        if (!locked && e.target === ref.current) close();
      }}
    >
      <article>
        <button className="circle exit" aria-label="Fechar" disabled={locked} onClick={close}>
          <X />
        </button>
        {children}
      </article>
    </dialog>
  );
}
export default function App() {
  const [boot, ready] = useState(null);
  useEffect(() => {
    let mounted = true;
    let database;
    Promise.resolve().then(() => connect(localStorage)).then((result) => {
      database = result;
      if (mounted) ready(result);
      else result.close();
    }).catch(() => { if (mounted) ready({ blocked: true }); });
    return () => { mounted = false; database?.close(); };
  }, []);
  if (!boot) return <main role="status">Abrindo seus treinos…</main>;
  if (boot.blocked) return <main>
    <h2>Armazenamento indisponível</h2>
    <p>Libere o armazenamento do navegador para acessar os dados locais.</p>
    <button className="primary" onClick={() => location.reload()}>Tentar novamente</button>
  </main>;
  if (boot.recovery) return <main><Recovery raw={boot.raw} database={boot} /></main>;
  return <Workspace boot={boot} />;
}

function Workspace({ boot }) {
  const [syncing, lockSync] = useState(false);
  const [data, set] = useState(boot.data);
  const [pending, countPending] = useState(0);
  const [unsaved, preserve] = useState(null);
  const busy = useRef(false);
  useEffect(() => {
    if (!pending && !unsaved) return;
    const protect = (event) => { event.preventDefault(); event.returnValue = true; };
    window.addEventListener('beforeunload', protect);
    return () => window.removeEventListener('beforeunload', protect);
  }, [pending, unsaved]);
  const [page, go] = useState(() =>
      ['#ascensao', '#corpo'].includes(location.hash)
        ? 3
        : location.hash === '#perfil'
          ? 4
          : location.hash === '#medidas'
            ? 2
            : 0,
    ),
    [sheet, show] = useState(''),
    [selected, choose] = useState(0),
    [range, period] = useState(4),
    [error, fail] = useState('');
  const h = React.useMemo(() => visibleHistory(data.history), [data.history]);
  const visibleData = { ...data, history: h };
  const { id, session: s, goal, rest, rpg } = data,
    p = plans[id],
    next = (id + 1) % 3;
  async function save(newState) {
    if (busy.current || unsaved) return false;
    // Session inputs stay responsive while the database serializes their writes.
    const editing = Boolean(data.session && newState.session);
    if (editing) set(newState);
    else busy.current = true;
    countPending((n) => n + 1);
    try {
      await boot.write(newState);
      if (!editing) set(newState);
      return true;
    } catch (err) {
      preserve(newState);
      fail((message) => message || (err.name === 'Error' ? err.message :
        'Alteração não salva. Verifique o armazenamento e faça um backup.'));
      return false;
    } finally {
      if (!editing) busy.current = false;
      countPending((n) => n - 1);
    }
  }
  const update = (patch) => save({ ...data, ...patch });
  const close = () => show('');
  function nav(i) {
    if (location.hash) window.history.replaceState(null, '', location.pathname + location.search);
    go(i);
    close();
    window.scrollTo(0, 0);
  }
  function pick(i) {
    choose(i);
    show('detail');
  }
  const [today, setToday] = useState(() => new Date());
  useEffect(() => {
    const midnight = new Date();
    midnight.setHours(24, 0, 0, 0);
    const timer = setTimeout(() => setToday(new Date()), Math.max(100, midnight.getTime() - Date.now() + 50));
    return () => clearTimeout(timer);
  }, [today]);
  const monday = offset(-((today.getDay() + 6) % 7)),
    week = Array.from({ length: 7 }, (_, i) => offset(i, monday));
  const trained = new Set(h.map((x) => stamp(new Date(x.at))));
  const count = week.filter((d) => trained.has(stamp(d))).length;

  const game = React.useMemo(() => journey(h, goal, today), [h, goal, today]);
  const mins = (i) => {
    const log = h.filter((x) => x.id === i && progress(x).complete).slice(0, 5);
    return log.length
      ? Math.round(log.reduce((n, r) => n + r.seconds, 0) / 60 / log.length)
      : plans[i].moves.length * 8;
  };
  async function open(i) {
    if (await update({ id: i, session: prepareSession(i, h, data.templates[i], data.goals?.[i]) })) nav(0);
  }
  async function complete() {
    if (await save(finish(data, Date.now()))) show('result');
  }
  const stats = (n) => {
    const a = offset(-7 * n, monday);
    a.setHours(0, 0, 0, 0);
    return h.filter((x) => x.at >= +a && x.at < +offset(7, a));
  };
  const volumes = Array.from({ length: range }, (_, i) =>
    stats(range - 1 - i).reduce((n, x) => n + total(x.rows), 0),
  );
  const current = volumes.at(-1),
    prev = volumes.at(-2),
    best = Math.max(1, ...volumes);
  const [entry, setEntry] = useState(null);
  function review(x) {
    setEntry(x);
    show('entry');
  }
  const preview = selected != null ? plans[selected] : p;
  function planRow(i) {
    const a = plans[i];
    return (
      <button className="line" key={i} onClick={() => pick(i)}>
        <img alt="" src={'/' + a.art + '.webp'} />
        <span>
          <small>Treino {a.letter}</small>
          <b>{a.name}</b>
        </span>
        <ChevronRight />
      </button>
    );
  }
  const intro = (
    <>
      <small className="tag">SOLO Reborn</small>
      <h2>Seu espaço de teste</h2>
      <p>
        Você começou com três fichas, cargas ilustrativas e um histórico de exemplo. Ajuste os valores antes
        de treinar. Após o primeiro treino salvo, apenas os seus registros contam para o progresso.
      </p>
      <p>
        Seus registros ficam neste navegador até você optar por sincronizar. Nenhum dado da sua conta SOLO é alterado. Limpar os dados do
        site apaga os registros locais.
      </p>
      <button className="primary" onClick={close}>
        Entendi
      </button>
    </>
  );
  return (
    <>
      {pending > 0 && <span role="status" className="persisting">Salvando…</span>}
      {error && !sheet && <div className="saveWarning" role="alert">
        {error}
        <button className="link" disabled={pending > 0} onClick={() => show('backup')}>Abrir backup</button>
      </div>}
      {!s && (
        <header>
          <div className="top">
            <button aria-label="Início" onClick={() => nav(0)}>
              <Logo />
            </button>
            <nav>
              {labels.map((l, i) => {
                const Icon = icons[i];
                return (
                  <button
                    key={l}
                    aria-current={(i === 3 ? page >= 3 : page === i) ? 'page' : undefined}
                    onClick={() => nav(i === 3 ? 4 : i)}
                  >
                    <Icon />
                    {l}
                  </button>
                );
              })}
            </nav>
            <div className="account">
              <button className="demo" onClick={() => show('info')}>
                Demo
              </button>
              <button
                aria-label="Meu perfil"
                className="avatar"
                style={portrait(data, game)}
                onClick={() => nav(4)}
              >
                GB
              </button>
            </div>
          </div>
        </header>
      )}
      {s ? (
        <Session
          history={h}
          key={s.start}
          s={s}
          rest={rest}
          change={(patch) => update({ session: { ...s, ...patch } })}
          done={() => show('finish')}
          cancel={() => show('discard')}
        />
      ) : (
        <main key={page}>
          {page === 0 && (
            <>
              <div className="greet">
                <h2>
                  Olá, {(data.name || 'Guilherme').split(' ')[0]}
                  <span>.</span>
                </h2>
                <button onClick={() => show('calendar')}>
                  <CalendarDays />
                  {form(today, { weekday: 'long', day: 'numeric', month: 'long' }).replace(/^./, (c) =>
                    c.toUpperCase(),
                  )}
                </button>
              </div>
              <section className={'hero ' + p.art} style={{ '--art': 'url(/' + p.art + '.webp)' }}>
                <Current id={id} />
                <div className="caption">
                  <small className="tag">
                    <SymbolMark />
                    Treino de hoje <em>/</em> {p.letter}
                  </small>
                  <h1>
                    {p.name.split(' & ')[0]} <span>&</span>
                    <br />
                    {p.name.split(' & ')[1]}
                  </h1>
                  <div className="meta">
                    <span>
                      <Dumbbell />
                      {p.moves.length} exercícios
                    </span>
                    <em />
                    <span>
                      <Clock3 />~{mins(id)} min
                    </span>
                  </div>
                  <div className="actions">
                    <button className="primary" onClick={() => open(id)}>
                      <Play fill="currentColor" />
                      Iniciar treino
                    </button>
                    <button
                      className="circle"
                      title="Ver exercícios"
                      aria-label="Ver exercícios"
                      onClick={() => pick(id)}
                    >
                      <List />
                    </button>
                  </div>
                </div>
                <button className="swap" onClick={() => show('swap')}>
                  <Repeat2 />
                  Trocar treino
                </button>
              </section>
              {rpg && <BossLink boss={game.boss} onOpen={() => {
                nav(3);
                requestAnimationFrame(() => {
                  const boss = document.getElementById('boss');
                  boss?.focus({ preventScroll: true });
                  boss?.scrollIntoView({ block: 'center' });
                });
              }} />}
              <div className="below">
                <section className="panel frequency">
                  <div className="row">
                    <h3>Sua semana</h3>
                    <button className="counter" onClick={() => show('goal')}>
                      {count} <span>/ {goal} dias</span>
                      <SlidersHorizontal />
                    </button>
                  </div>
                  <div className="days">
                    {week.map((d, i) => {
                      const yes = trained.has(stamp(d)),
                        now = stamp(today) === stamp(d);
                      return (
                        <button
                          key={i}
                          onClick={() => {
                            const log = h.find((r) => stamp(new Date(r.at)) === stamp(d));
                            if (log) review(log);
                            else show('calendar');
                          }}
                          aria-label={form(d) + (yes ? ', treino concluído' : '') + (now ? ', hoje' : '')}
                          className={now ? 'now' : ''}
                        >
                          <small>{['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'][i]}</small>
                          <b className={yes ? 'yes' : ''}>{yes ? <Check /> : d.getDate()}</b>
                        </button>
                      );
                    })}
                  </div>
                </section>
                <section className="panel">
                  <div className="row">
                    <h3>Próximo treino</h3>
                    <button className="link" onClick={() => nav(1)}>
                      Ver todos
                    </button>
                  </div>
                  {planRow(next)}
                </section>
              </div>
            </>
          )}
          {page === 1 && (
            <>
              <small className="tag">Minha rotina</small>
              <div className="row">
                <h2>Fichas</h2>
                <button className="soft" onClick={() => show('library')}>Biblioteca</button>
              </div>
              <section className="panel">{[id, next, (id + 2) % 3].map(planRow)}</section>
              <p>Abra uma ficha para ajustar as cargas e repetições ou escolher o treino de hoje.</p>
            </>
          )}
          {page === 2 && (
            <>
              <h2>Evolução</h2>
              <WeeklyReport history={h} log={game.log} today={today} goal={goal} />
              <section className="panel">
                <div className="row">
                  <small className="tag">Volume semanal</small>
                  <button className="soft" onClick={() => period(range === 4 ? 8 : 4)}>
                    {range} semanas <Repeat2 />
                  </button>
                </div>
                <h1>
                  {fmt(current)} <span>kg</span>
                </h1>
                <p>
                  {stats(1).length ? 'Semana anterior completa · ' + fmt(prev) + ' kg' : 'Sem treino na semana anterior'}
                </p>
                <div className="chart">
                  {volumes.map((n, i) => (
                    <div key={i}>
                      <small>{fmt(n)}</small>
                      <div style={{ height: Math.max(1, (125 * n) / best) }} />
                      <small>{i === range - 1 ? 'Atual' : form(offset(-7 * (range - i - 1), monday))}</small>
                    </div>
                  ))}
                </div>
              </section>
              <Body data={data} update={update} />
              <Atlas
                fighter={data.fighter}
                update={update}
                history={h}
                weekly={game.weekly}
                level={rpg ? game.level : undefined}
              />
              <h3>Histórico</h3>
              {h.length > 0 && (
                <p className="guide">
                  Abra um treino para ver sua marca. Cada linha representa uma série, e as curvas variam com a
                  carga e as repetições.
                </p>
              )}
              <section className="panel">
                {h.length === 0 && <p>Seu primeiro treino vai aparecer aqui.</p>}
                {h.map((x, i) => (
                  <button key={i} className="line" onClick={() => review(x)}>
                    <Print entry={x} mini />
                    <span>
                      <small>
                        {form(x.at)}
                        {x.demo ? ' · Exemplo' : ''}
                      </small>
                      <b>{plans[x.id].name}</b>
                      {game.log.get(x)?.prs.length > 0 && (
                        <small className="gold">{game.log.get(x).prs.length} PR</small>
                      )}
                    </span>
                    <span>{fmt(total(x.rows))} kg</span>
                    <ChevronRight />
                  </button>
                ))}
              </section>
            </>
          )}
          {page === 3 && <Ascension game={game} data={visibleData} update={update} />}
          {page === 4 && (
            <>
              <Profile {...{ data: visibleData, game, update, nav }} />
              {h.length > 0 && (
                <section className="panel prints">
                  <div className="row">
                    <h3>Suas marcas</h3>
                    <button className="link" onClick={() => nav(2)}>
                      Ver histórico
                    </button>
                  </div>
                  <div className="gallery">
                    {h.slice(0, 6).map((x, i) => (
                      <button
                        key={i}
                        aria-label={plans[x.id].name + ' · ' + form(x.at)}
                        onClick={() => review(x)}
                      >
                        <Print entry={x} />
                        <small>{form(x.at)}</small>
                      </button>
                    ))}
                  </div>
                </section>
              )}
              <section id="prefs" className="panel options">
                <h3>Ajustes</h3>
                <button onClick={() => show('goal')}>
                  <Flame />
                  Meta semanal <b>{goal} dias</b>
                </button>
                <button onClick={() => show('rest')}>
                  <Clock3 />
                  Descanso <b>{rest ? clock(rest) : 'Desligado'}</b>
                </button>
                <button onClick={() => update({ rpg: !rpg })}>
                  <Trophy />
                  Gamificação <b>{rpg ? 'Ativa' : 'Desativada'}</b>
                </button>
                <button onClick={() => show('info')}>
                  <Layers />
                  Sobre a demonstração
                </button>
                <button disabled={pending > 0 || !!unsaved || !!data.session} onClick={() => show('cloud')}>
                  <Cloud /> Sincronizar dispositivos
                </button>
                <button disabled={pending > 0} onClick={() => show('backup')}>
                  <Download />
                  Backup e recuperação
                </button>
                {data.history.some((x) => x.demo) && (
                  <button onClick={() => show('clear')}>
                    <RotateCcw />
                    Remover histórico de exemplo
                  </button>
                )}
              </section>
            </>
          )}
        </main>
      )}
      {sheet && (
        <Sheet locked={syncing} close={close}>
          {error && <p role="alert">{error}</p>}
          {error && sheet !== 'backup' && <button className="link" disabled={pending > 0} onClick={() => show('backup')}>Salvar cópia do rascunho</button>}
          {sheet === 'cloud' && <CloudSync busy={syncing} lock={lockSync} data={data} database={boot} />}
          {sheet === 'backup' && <Recovery data={unsaved ?? data} database={boot} exportOnly={!!unsaved} />}
          {sheet === 'info' && intro}
          {sheet === 'library' && <ExerciseLibrary history={h} />}
          {sheet === 'swap' && (
            <>
              <h2>Trocar treino</h2>
              {plans.map((_, i) => planRow(i))}
            </>
          )}
          {sheet === 'detail' && (
            <>
              <small className="tag">
                Treino {preview.letter} · {mins(selected)} min
              </small>
              <h2>{preview.name}</h2>
              {preview.moves.map(([m], j) => (
                <div key={m} className="exercise">
                  <span>{data.templates[selected]?.find((r) => r.index === j)?.name ?? m}</span>
                  <small>{data.templates[selected]?.filter((r) => r.index === j).length ?? 3} série(s)</small>
                </div>
              ))}
              <button className="primary" onClick={() => open(selected)}>
                <Play fill="currentColor" />
                Iniciar treino
              </button>
              {selected !== id && (
                <button
                  className="flat"
                  onClick={async () => {
                    if (await update({ id: selected })) nav(0);
                  }}
                >
                  Escolher para hoje
                </button>
              )}
              <button className="flat" onClick={() => show('edit')}>
                Editar exercícios e progressão
              </button>
            </>
          )}
          {sheet === 'edit' && (
            <Edit
              history={h}
              rows={start(selected, h, data.templates[selected]).rows}
              goals={data.goals?.[selected]}
              submit={async (rows, goals) => {
                if (await update({
                  templates: { ...data.templates, [selected]: rows },
                  goals: { ...data.goals, [selected]: goals },
                })) show('detail');
              }}
            />
          )}
          {sheet === 'calendar' && (
            <>
              <h2>Esta semana</h2>
              {week.map((d, i) => (
                <div className="exercise" key={i}>
                  <span>{form(d, { weekday: 'short', day: 'numeric' })}</span>
                  {h
                    .filter((x) => stamp(new Date(x.at)) === stamp(d))
                    .map((x) => plans[x.id].name)
                    .join(', ') || '—'}
                </div>
              ))}
              <button className="flat" onClick={() => nav(2)}>
                Ver histórico
              </button>
            </>
          )}
          {['rest', 'goal'].includes(sheet) && (
            <>
              <h2>{sheet === 'rest' ? 'Descanso' : 'Meta semanal'}</h2>
              {(sheet === 'rest' ? [0, 30, 45, 60, 75, 90, 120, 180] : [1, 2, 3, 4, 5, 6, 7]).map((n) => (
                <button
                  key={n}
                  className="line"
                  onClick={async () => {
                    if (await update({ [sheet]: n })) close();
                  }}
                >
                  {sheet === 'rest' ? (n ? clock(n) : 'Desligado') : n + ' ' + (n === 1 ? 'dia' : 'dias')}
                  {data[sheet] === n && <Check />}
                </button>
              ))}
            </>
          )}
          {sheet === 'clear' && (
            <>
              <h2>Remover exemplos?</h2>
              <p>Os treinos que você registrou ficam salvos. O nível será recalculado.</p>
              <button
                className="primary"
                onClick={async () => {
                  if (await update({ history: h.filter((x) => !x.demo) })) close();
                }}
              >
                Remover exemplos
              </button>
            </>
          )}
          {sheet === 'discard' && (
            <>
              <h2>Treino em andamento</h2>
              <button className="link" disabled={pending > 0} onClick={() => show('backup')}>Backup e recuperação</button>
              <p>Descartar remove as séries desta sessão.</p>
              <button className="primary" onClick={close}>
                Continuar treino
              </button>
              <button
                className="flat"
                onClick={async () => {
                  if (await update({ session: null })) nav(0);
                }}
              >
                Descartar sessão
              </button>
            </>
          )}
          {sheet === 'finish' && (
            <>
              <h2>Finalizar treino?</h2>
              <p>
                {s.rows.filter((x) => x.done).length} de {s.rows.length} séries concluídas. Só as séries
                marcadas vão para o histórico.
              </p>
              <button className="primary" onClick={complete}>
                Salvar treino
              </button>
              <button className="flat" onClick={close}>
                Continuar treino
              </button>
            </>
          )}
          {['entry', 'result'].includes(sheet) && (
            <Summary
              history={h}
              fighter={data.fighter}
              game={game}
              rpg={rpg}
              x={sheet === 'entry' ? entry : h[0]}
              done={sheet === 'result'}
              close={() => nav(0)}
            />
          )}
        </Sheet>
      )}
    </>
  );
}
function Summary({ history, fighter, x, done, close, game, rpg }) {
  return (
    <>
      <small className="tag">{done ? 'Treino concluído' : form(x.at) + (x.demo ? ' · Exemplo' : '')}</small>
      <h2>{plans[x.id].name}</h2>
      <p>
        {clock(x.seconds)} · {x.rows.length} {x.rows.length === 1 ? 'série' : 'séries'} · {fmt(total(x.rows))}{' '}
        kg de volume
      </p>
      {rpg && <Rewards result={game.log.get(x)} animate={done} />}
      <Stamp entry={x} />
      <details className="fold">
        <summary>Grupos trabalhados</summary>
        <Atlas fighter={fighter} history={[x]} weekly={[x]} level={rpg ? game.level : undefined} solo />
      </details>
      {[...new Set(x.rows.map(exerciseId))].map((id) => {
        const marks = game.log.get(x)?.prs.filter((pr) => pr.id === id) ?? [];
        const delta = comparison(history, x, id);
        const name = displayName(x.rows.find((r) => exerciseId(r) === id));
        return (
          <div className="exercise" key={id}>
            <span>
              {name}{' '}
              {marks.length > 0 && <small className="tag">PR</small>}
            </span>
            <small>
              {x.rows
                .filter((r) => exerciseId(r) === id)
                .map((r) => fmt(r.kg) + ' kg × ' + r.reps)
                .join(' · ')}
              {marks.map((pr) =>
                pr.kind === 'Carga' ? (
                  <span className="recordGain" key={pr.kind}>
                    Recorde de carga · {fmt(pr.from)} → {fmt(pr.to)} kg
                  </span>
                ) : pr.gains.map((gain) => (
                  <span className="recordGain" key={gain.kg}>
                    Recorde com {fmt(gain.kg)} kg · {gain.from} → {gain.to} reps
                  </span>
                )),
              )}
              {x.effort?.[id] && (
                <span className="delta">{x.effort[id] === 'reserve' ? 'Com folga' : 'No limite'}</span>
              )}
              {!marks.length && delta && <span className="delta">Melhor série · {delta}</span>}
            </small>
          </div>
        );
      })}
      {done && (
        <button className="primary" onClick={close}>
          Voltar ao início
        </button>
      )}
    </>
  );
}
function valid(r) {
  return /^\d{1,4}([.,]\d{1,2})?$/.test(String(r.kg)) && /^\d{1,3}$/.test(String(r.reps)) && +r.reps > 0;
}
const numbers = (r) => ({ ...r, kg: Number(String(r.kg).replace(',', '.')), reps: Number(r.reps) });
function Inputs({ r, edit }) {
  return ['kg', 'reps'].map((k) => (
    <input
      key={k}
      aria-label={r.name + ' série ' + (r.n + 1) + ' ' + k}
      inputMode={k === 'kg' ? 'decimal' : 'numeric'}
      maxLength={100}
      disabled={r.done}
      value={r[k]}
      onFocus={(e) => e.target.select()}
      onChange={(e) => edit({ ...r, [k]: e.target.value })}
    />
  ));
}
function Edit({ rows, goals, submit, history }) {
  const [draft, setDraft] = useState(goals ?? {});
  const parsed = Object.entries(draft).filter(([, goal]) => goal).map(([id, goal]) => [id, parseGoal(goal)]);
  const ready = parsed.every(([, goal]) => goal);
  const [temp, set] = useState(rows);
  return (
    <>
      <h2>Editar ficha</h2>
      <p>Informe carga total em kg e repetições por série. Em exercícios sem carga externa, use 0 kg.</p>
      {temp.map((r, i) => (
        <React.Fragment key={i}>
          {r.n === 0 && (
            <div className="row">
              <h3>{r.name}</h3>
              <div className="setAdjust">
                <button
                  className="soft"
                  aria-label={'Remover série de ' + r.name}
                  disabled={temp.filter((x) => x.index === r.index).length <= 1}
                  onClick={() =>
                    set(temp.filter((x, j) => x.index !== r.index || temp[j + 1]?.index === r.index))
                  }
                >
                  −
                </button>
                <button
                  className="soft"
                  aria-label={'Adicionar série de ' + r.name}
                  disabled={temp.filter((x) => x.index === r.index).length >= 8}
                  onClick={() => {
                    const group = temp.filter((x) => x.index === r.index);
                    const at = i + group.length;
                    set([...temp.slice(0, at), { ...group.at(-1), n: group.length }, ...temp.slice(at)]);
                  }}
                >
                  +
                </button>
              </div>
            </div>
          )}
          {r.n === 0 && (
            <MoveGuide key={exerciseId(r)} rows={temp} index={r.index} history={history}
              onSwap={(id) => {
                set(replaceMove(temp, r.index, id, history, Date.now()));
                setDraft({ ...draft, [exerciseId(r)]: null });
              }} />
          )}
          {r.n === 0 && (
            <GoalEditor name={r.name} goal={draft[exerciseId(r)]}
              setGoal={(goal) => setDraft({ ...draft, [exerciseId(r)]: goal })} />
          )}
          <div className="set">
            {r.n + 1}
            <Inputs r={r} edit={(v) => set(temp.map((a, j) => (i === j ? v : a)))} />
          </div>
        </React.Fragment>
      ))}
      <button disabled={!ready || !temp.every(valid)} className="primary"
        onClick={() => submit(temp.map(numbers), Object.fromEntries(parsed))}>
        Salvar ficha
      </button>
    </>
  );
}
function Session({ history, s, rest, change, cancel, done }) {
  const [now, tick] = useState(Date.now),
    [menu, list] = useState(false);
  useEffect(() => {
    const t = setInterval(() => tick(Date.now()), 500);
    return () => clearInterval(t);
  }, []);
  const p = plans[s.id],
    moves = p.moves.map(([name], j) => [s.rows.find((r) => r.index === j)?.name ?? name]),
    i = s.index,
    checked = s.rows.filter((r) => r.done).length;
  const moveId = exerciseId(s.rows.find((r) => r.index === i));
  const records = React.useMemo(() => recent(history, moveId, s.start), [history, moveId, s.start]);
  const personal = React.useMemo(() => liveRecords(history, s, moveId), [history, s, moveId]);
  const next = nextPending(s.rows, i);
  const left = Math.max(0, Math.ceil((s.rest - now) / 1000));
  function set(v, patch = {}) {
    change({
      rows: s.rows.map((r) => (r.index === v.index && r.n === v.n ? v : r)),
      ...(s.goals?.[moveId] && {
        edited: { ...s.edited, [moveId]: true },
        beforeSuggestion: { ...s.beforeSuggestion, [moveId]: null },
      }),
      ...(s.effort?.[moveId] && { effort: { ...s.effort, [moveId]: null } }),
      ...patch,
    });
  }
  return (
    <main className="session">
      <div className="row">
        <button className="circle" aria-label="Sair do treino" onClick={cancel}>
          <X />
        </button>
        <b>
          <Timer /> {clock(Math.max(0, Math.floor((now - s.start) / 1000)))}
        </b>
        <button className="link" disabled={!checked} onClick={done}>
          Finalizar
        </button>
      </div>
      <div
        className="tracks"
        role="progressbar"
        aria-label="Séries completas"
        aria-valuemin={0}
        aria-valuenow={checked}
        aria-valuemax={s.rows.length}
      >
        {s.rows.map((r, j) => (
          <i
            key={j}
            className={[
              r.done ? 'filled' : r.index === i ? 'active' : '',
              s.rows[j + 1]?.index !== r.index ? 'endMove' : '',
            ].join(' ')}
          />
        ))}
      </div>
      <div className="row">
        <small className="tag">
          <SymbolMark /> Exercício {i + 1} de {moves.length}
        </small>
        <button className="soft" onClick={() => list(true)}>
          <List />
          {checked}/{s.rows.length} séries
        </button>
      </div>
      <h2>{moves[i][0]}</h2>
      <MoveGuide key={'guide-' + moveId} rows={s.rows} index={i} history={history} live
        onSwap={(id) => change({
          rows: replaceMove(s.rows, i, id, history, s.start),
          beforeSuggestion: { ...s.beforeSuggestion, [moveId]: null },
          effort: { ...s.effort, [moveId]: null },
        })} />
      <div className="liveRecords" role="status" aria-live="polite">
        {personal?.marks.map(mark => mark.kind === 'Carga' ?
          <small className="gold" key={mark.kind}>PR de carga · {fmt(mark.to)} kg</small> :
          mark.gains.map(gain => <small className="gold" key={gain.kg}>
            PR com {fmt(gain.kg)} kg · {gain.from} → {gain.to} reps
          </small>))}
      </div>
      {records.length ? (
        <details className="pastSets" key={moveId}>
          <summary>
            Última melhor série · {fmt(records[0].row.kg)} kg × {records[0].row.reps}
          </summary>
          {personal && <div className="row">
            <small>Maior carga anterior</small>
            <b>{fmt(personal.peak)} kg × {personal.reps}</b>
          </div>}
          {records.map(({ at, row }, j) => (
            <div className="row" key={j}>
              <small>{form(at)}</small>
              <b>
                {fmt(row.kg)} kg × {row.reps}
              </b>
            </div>
          ))}
          <small>Maior carga total de cada treino. Em empate, vale a série com mais repetições.</small>
        </details>
      ) : (
        <p>Confira a carga total e marque cada série.</p>
      )}
      {s.goals?.[moveId] && (
        <Guidance key={moveId} history={history} session={s} id={moveId} change={change} />
      )}
      <div className="set">
        <small>Série</small>
        <small>Kg total</small>
        <small>Reps</small>
        <Check />
      </div>
      {s.rows
        .filter((r) => r.index === i)
        .map((r) => (
          <div key={r.n} className={'set ' + (r.done ? 'checked' : '')}>
            <b>{r.n + 1}</b>
            <Inputs r={r} edit={set} />
            <button
              className="circle"
              disabled={!valid(r)}
              aria-label={(r.done ? 'Desmarcar' : 'Concluir') + ' série ' + (r.n + 1)}
              aria-pressed={r.done}
              onClick={() => {
                const t = Date.now();
                tick(t);
                set(
                  { ...numbers(r), done: !r.done },
                  { rest: r.done || checked + 1 === s.rows.length ? 0 : t + 1000 * rest },
                );
              }}
            >
              <Check />
            </button>
          </div>
        ))}
      {left > 0 && (
        <div className="rest">
          <b>Descanso {clock(left)}</b>
          <button aria-label="Adicionar quinze segundos" onClick={() => change({ rest: s.rest + 15000 })}>
            +15 s
          </button>
          <button onClick={() => change({ rest: 0 })}>Pular</button>
        </div>
      )}
      <div className="actions">
        <button
          className="circle"
          aria-label="Exercício anterior"
          disabled={!i}
          onClick={() => change({ index: i - 1 })}
        >
          <ChevronLeft />
        </button>
        {next !== undefined ? (
          <button className="primary" onClick={() => change({ index: next })}>
            {next < i ? 'Retomar pendências' : 'Próximo exercício'}
          </button>
        ) : (
          <button className="primary" disabled={!checked} onClick={done}>
            {checked === s.rows.length ? 'Finalizar treino' : 'Revisar e finalizar'}
          </button>
        )}
      </div>
      {menu && (
        <Sheet close={() => list(false)}>
          <h2>{p.name}</h2>
          {moves.map(([name], j) => (
            <button
              key={name}
              className="line"
              onClick={() => {
                change({ index: j });
                list(false);
              }}
            >
              {name}
              <small>
                {s.rows.filter((r) => r.done && r.index === j).length}/
                {s.rows.filter((r) => r.index === j).length}
              </small>
            </button>
          ))}
        </Sheet>
      )}
    </main>
  );
}
// Deliver the theme in the same bundle as the UI, even on a cold private-site load.
createRoot(document.getElementById('root')).render(
  <>
    <style>{styles + theme}</style>
    <App />
  </>,
);
