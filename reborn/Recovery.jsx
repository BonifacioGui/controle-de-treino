import React, { useState } from 'react';
import { damaged, decode, encode, limit, previous, undo } from './backup';
import { plans } from './model';

function download(raw, title) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([raw], { type: 'application/json' }));
  link.download = title + '-' + new Date().toISOString().replace(/[:.]/g, '-') + '.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 3000);
}

function copies(database) {
  return [[previous, 'Ponto automático'], [undo, 'Antes da restauração']].flatMap(([key, label]) => {
    try {
      const raw = database?.saved[key];
      return raw === null ? [] : [{ ...decode(raw, Infinity), label }];
    } catch { return []; }
  });
}

function Details({ data }) {
  const count = data.history.filter((e) => !e.demo).length;
  return <div className="backupStats">
    <b>{data.name || 'Perfil local'}</b>
    <small>{count} treinos pessoais · {data.measurements?.length ?? 0} medições · {Object.keys(data.templates).length} fichas editadas</small>
    {data.session && <small>Em andamento · {plans[data.session.id].name} · {data.session.rows.filter((r) => r.done).length} séries feitas</small>}
  </div>;
}

export function Recovery({ data, raw, database, exportOnly = false }) {
  const [saved] = useState(() => copies(database));
  const quarantined = database?.saved[damaged] ?? null;
  const [candidate, preview] = useState(null);
  const [error, warn] = useState('');
  const [busy, wait] = useState(false);
  async function read(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    wait(true);
    warn('');
    try {
      if (file.size > limit) throw Error();
      preview({ ...decode(await file.text()), label: file.name });
    } catch {
      warn('Arquivo inválido ou incompatível. Escolha um JSON do Reborn de até 12 MB.');
    } finally { wait(false); }
  }
  async function restore() {
    wait(true);
    try {
      await database.write(candidate.data, true);
      location.reload();
    } catch (err) {
      wait(false);
      warn(err.name === 'Error' ? err.message : 'Não foi possível guardar a cópia de segurança e restaurar. Verifique o espaço disponível.');
    }
  }
  return (
    <section className="recovery">
      <h2>{candidate ? 'Confirmar restauração' : 'Backup e recuperação'}</h2>
      {error && <p role="alert">{error}</p>}
      {candidate ? <>
        <b>{candidate.label}</b>
        {candidate.at && <small>{new Date(candidate.at).toLocaleString('pt-BR')}</small>}
        <Details data={candidate.data} />
        <p>Esta cópia substituirá todos os dados deste navegador, inclusive o treino em andamento. Os históricos não serão somados.</p>
        {data && <>
          <small>Dados atuais</small>
          <Details data={data} />
          <p>A versão atual ficará disponível para desfazer até a próxima restauração.</p>
        </>}
        <button className="primary" disabled={busy} onClick={restore}>Substituir e reabrir</button>
        <button className="flat" disabled={busy} onClick={() => { preview(null); warn(''); }}>Cancelar</button>
      </> : <>
        {data ? <>
          <Details data={data} />
          <button className="primary" onClick={() => download(encode(data), 'solo-reborn')}>Baixar backup JSON</button>
          <p>O arquivo inclui medidas e dados pessoais sem criptografia. Guarde-o em um local privado fora deste navegador.</p>
        </> : <>
          <p>Não foi possível abrir seus dados. A gravação foi interrompida para preservar o conteúdo local.</p>
          {raw !== null && <button className="soft" onClick={() => download(raw, 'solo-original')}>Baixar conteúdo original</button>}
        </>}
        {exportOnly ? <p>Esta cópia contém alterações sem confirmação. Baixe o arquivo antes de recarregar o aplicativo.</p> : <>
        {quarantined !== null && <button className="link" onClick={() => download(quarantined, 'solo-dados-nao-lidos')}>
          Baixar dados não lidos na última recuperação
        </button>}
        <label>Restaurar arquivo do Reborn
          <input type="file" accept=".json,application/json" onChange={read} disabled={busy} />
        </label>
        {busy && <small role="status">Conferindo arquivo…</small>}
        {saved.map((item) => <button className="line" key={item.label} disabled={busy}
          onClick={() => { preview(item); warn(''); }}>
          <span>{item.label}<small>{new Date(item.at).toLocaleString('pt-BR')}</small></span>
          Revisar
        </button>)}
        {!data && <button className="flat" disabled={busy} onClick={() => {
          warn('');
          preview({ label: 'Novo perfil sem histórico', data: {
            id: 0, templates: {}, history: [], session: null, rpg: true, goal: 4, rest: 75,
          } });
        }}>Revisar opção de começar do zero</button>}
        </>}
        <small>As cópias locais também são apagadas se você limpar os dados do site. A sincronização manual, quando disponível, não inclui treinos em andamento.</small>
      </>}
    </section>
  );
}
