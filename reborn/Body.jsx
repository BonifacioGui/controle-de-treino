import React, { useState } from 'react';
import { fields, measurement, dayKey, differences } from './body';
const fmt = (n) => n.toLocaleString('pt-BR');
const date = (d) => d.split('-').reverse().join('/');
export function Body({ data, update }) {
  const rows = data.measurements || [];
  const [editing, edit] = useState(null),
    [message, tell] = useState(''),
    [pair, compare] = useState([]);
  const a = rows.find((r) => r.date === pair[0]) || rows[0],
    b = rows.find((r) => r.date === pair[1]) || rows.at(-1);
  const diff = a && b ? differences(a, b) : [];
  async function save(e) {
    e.preventDefault();
    try {
      const record = measurement(Object.fromEntries(new FormData(e.currentTarget)));
      if (!editing.date && rows.some((r) => r.date === record.date))
        throw Error('Já existe um registro nesse dia. Abra o registro para editar.');
      const saved = await update({
        measurements: [...rows.filter((r) => r.date !== record.date), record].sort((x, y) =>
          x.date.localeCompare(y.date),
        ),
      });
      if (!saved) throw Error('Não foi possível salvar as medidas. Tente novamente.');
      compare([]);
      edit(null);
      tell('Medidas salvas neste navegador.');
    } catch (err) {
      tell(err.message);
    }
  }
  function open(r) {
    tell('');
    edit(r);
  }
  return (
    <section className="panel measures">
      <div className="row">
        <h3>Medidas corporais</h3>
        {!editing && (
          <button className="soft" onClick={() => open({})}>
            + Registrar
          </button>
        )}
      </div>
      <p>Dados locais e opcionais. Não afetam XP, classe ou aparência.</p>
      {editing ? (
        <form onSubmit={save}>
          <label>
            Data
            <input
              type="date"
              name="date"
              max={dayKey()}
              readOnly={!!editing.date}
              required
              defaultValue={editing.date || dayKey()}
            />
          </label>
          <div className="measureFields">
            {fields.map(([key, label, u = 'cm']) => (
              <label key={key}>
                {label} ({u})<input name={key} inputMode="decimal" defaultValue={editing[key] ?? ''} />
              </label>
            ))}
          </div>
          <div className="row">
            <button type="button" className="soft" onClick={() => open(null)}>
              Cancelar
            </button>
            <button className="primary">Salvar</button>
          </div>
        </form>
      ) : (
        <>
          {rows.length < 2 ? (
            <small>Registre duas datas para comparar suas medidas.</small>
          ) : (
            <>
              <div className="measureFields">
                {['De', 'Até'].map((title, i) => (
                  <label key={title}>
                    {title}
                    <select
                      value={i ? b.date : a.date}
                      onChange={(e) => compare(i ? [a.date, e.target.value] : [e.target.value, b.date])}
                    >
                      {rows.map((r) => (
                        <option
                          key={r.date}
                          disabled={i ? r.date <= a.date : r.date >= b.date}
                          value={r.date}
                        >
                          {date(r.date)}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
              {diff.length ? (
                diff.map(({ key, label, unit, before, after, delta }) => (
                  <div className="row task" key={key}>
                    <span>
                      {label}
                      <small style={{ display: 'block' }}>
                        {fmt(before)} → {fmt(after)} {unit}
                      </small>
                    </span>
                    <b>
                      {delta > 0 ? '+' : ''}
                      {fmt(delta)} {unit === '%' ? 'p.p.' : unit}
                    </b>
                  </div>
                ))
              ) : (
                <p>Nenhuma medida em comum nas datas escolhidas.</p>
              )}
              <small>A comparação inclui apenas os campos preenchidos nas duas datas.</small>
            </>
          )}
          {rows.length > 0 && (
            <details>
              <summary>Registros ({rows.length})</summary>
              {[...rows].reverse().map((r) => (
                <div className="row task" key={r.date}>
                  <b>{date(r.date)}</b>
                  <button className="link" onClick={() => open(r)}>
                    Ver / editar
                  </button>
                  <button
                    className="link"
                    onClick={async () => {
                      if (window.confirm('Excluir as medidas de ' + date(r.date) + '?')) {
                        if (!await update({ measurements: rows.filter((x) => x.date !== r.date) })) return;
                        compare([]);
                        tell('Registro removido.');
                      }
                    }}
                  >
                    Excluir
                  </button>
                </div>
              ))}
            </details>
          )}
        </>
      )}
      <div role="status">{message}</div>
    </section>
  );
}
