import React, { useMemo, useState } from 'react';
import { alternatives, byExercise, exercises, searchExercises } from './catalog';
import { exerciseId } from './model';
import { recent } from './coaching';

const groups = [...new Set(exercises.map((x) => x.group))];
const equipment = [...new Set(exercises.map((x) => x.gear))].sort((a,b) => a.localeCompare(b, 'pt-BR'));

function Guide({ item, history }) {
  const { guide, gear, name } = item;
  const [asOf] = useState(Date.now);
  const last = useMemo(() => recent(history, item.id, asOf), [history, item.id, asOf]);
  return (
    <div className="guideBody">
      <h3>{name}</h3>
      <small>{item.group} · {gear}</small>
      <p>{guide.muscles.join(' · ')}</p>
      <h4>Preparação · guia do movimento</h4>
      <p>{guide.position}</p>
      <h4>Movimento</h4>
      <p>{guide.execution}</p>
      <details>
        <summary>Respiração e erros comuns</summary>
        <p>{guide.breathing}</p>
        <ul>{guide.errors.map((error) => <li key={error}>{error}</li>)}</ul>
      </details>
      {last.length > 0 && <details>
        <summary>Melhores séries recentes</summary>
        {last.map(({ at, row }, i) => (
          <p key={i}>{new Date(at).toLocaleDateString('pt-BR')} · {row.kg.toLocaleString('pt-BR')} kg × {row.reps}</p>
        ))}
      </details>}
    </div>
  );
}

export function ExerciseLibrary({ history }) {
  const [q, query] = useState('');
  const [group, filter] = useState('');
  const [gear, selectGear] = useState('');
  const [id, setId] = useState(null);
  const scroll = React.useRef(0);
  const source = React.useRef(null);
  const select = (event, next) => {
    const dialog = event.currentTarget.closest('dialog');
    if (dialog && !id) {
      scroll.current = dialog.scrollTop;
      source.current = next;
    }
    setId(next);
    requestAnimationFrame(() => {
      if (dialog?.open) {
        dialog.scrollTop = next ? 0 : scroll.current;
        const target = next ? '.library .link' : '[data-result="' + source.current + '"]';
        dialog.querySelector(target)?.focus({ preventScroll: true });
      }
    });
  };
  const [limit, expand] = useState(15);
  const matches = searchExercises(q, group, gear);
  const item = byExercise.get(id);
  const choices = alternatives(id);
  if (item) return (
    <section className="library">
      <button className="link" onClick={(e) => select(e, null)}>Voltar à busca</button>
      <Guide key={item.id} item={item} history={history} />
      {!!choices.length && <details>
        <summary>Variações do movimento</summary>
        {choices.map((option) => (
          <button className="line" key={option.id} onClick={(e) => select(e, option.id)}>{option.name}</button>
        ))}
      </details>}
    </section>
  );
  return (
    <section className="library">
      <h2>Exercícios</h2>
      <input type="search" aria-label="Buscar exercícios" placeholder="Nome, músculo ou equipamento"
        value={q} onChange={(e) => { query(e.target.value); expand(15); }} />
      <div className="libraryFilters">
        {[[groups, group, filter, 'Grupos'], [equipment, gear, selectGear, 'Equipamentos']].map(
          ([options, value, update, label]) => (
            <select key={label} value={value} aria-label={label}
              onChange={(e) => { update(e.target.value); expand(15); }}>
              <option value="">{label}</option>
              {options.map((choice) => <option key={choice}>{choice}</option>)}
            </select>
          ),
        )}
      </div>
      <small role="status">{matches.length} de {exercises.length} exercícios</small>
      {!matches.length && <button className="link" onClick={() => {
        query(''); filter(''); selectGear('');
      }}>Limpar filtros</button>}
      {matches.slice(0, limit).map((x) => (
        <button key={x.id} data-result={x.id} className="line" onClick={(e) => select(e, x.id)}>
          <span>{x.name}<small>{x.group} · {x.gear}</small></span>
        </button>
      ))}
      {limit < matches.length && <button className="soft" onClick={() => expand(limit + 15)}>Mostrar mais</button>}
    </section>
  );
}

export function MoveGuide({ rows, index, history, onSwap, live = false }) {
  const [open, show] = useState(false);
  const [choice, choose] = useState('');
  const current = rows.filter((r) => r.index === index);
  const item = current.length && byExercise.get(exerciseId(current[0]));
  const currentId = item?.id;
  const options = alternatives(currentId, rows.map(exerciseId));
  if (!item) return null;
  const locked = current.some((r) => r.done);
  const selected = options.find((x) => x.id === choice);
  return (
    <details className="moveGuide" onToggle={(e) => show(e.currentTarget.open)}>
      <summary>{locked || !options.length ? 'Ver execução' : 'Execução e substituições'}</summary>
      {open && <>
        {!locked && options.length > 0 && <>
          <select aria-label={'Substituir ' + item.name} value={choice} onChange={(e) => choose(e.target.value)}>
            <option value="">Escolher uma variação</option>
            {options.map((x) => <option value={x.id} key={x.id}>{x.name}</option>)}
          </select>
          {selected && <>
            <p>{live ? 'Troca só neste treino.' : 'A troca vale ao salvar a ficha.'} Os campos atuais serão substituídos pelo último registro desta variação ou ficarão em branco.</p>
            <button className="soft" onClick={() => onSwap(selected.id)}>Usar {selected.name}</button>
          </>}
        </>}
        {locked && <small>Após registrar uma série, o exercício fica fixo.</small>}
        <Guide key={choice} item={selected ?? item} history={history} />
      </>}
    </details>
  );
}
