import React, { useState } from 'react';
import { downloadBackup } from '../../utils/dataCenter';
import { betaProfiles, prepareRestore, restoreBeta, switchBeta } from '../../utils/betaRestore';
import { getSoloBackup } from '../../utils/storage';

const button = 'touch-target rounded-xl border border-border px-3 text-sm font-semibold text-main disabled:opacity-50';
const endpoint = '/api/backups';

export default function BetaCenter({ userId, sessionActive }) {
  const [preview, setPreview] = useState(null);
  const [copies, setCopies] = useState(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const profiles = betaProfiles();
  async function run(task) {
    setBusy(true);
    setMessage('');
    setPreview(null);
    try { await task(); }
    catch (error) {
      setMessage(error.name === 'QuotaExceededError'
        ? 'Faltou espaço no aparelho. Sua cópia anterior continua selecionada.'
        : 'Não foi possível concluir. Confira o arquivo, o espaço livre e a conexão para acessar a nuvem.');
    } finally { setBusy(false); }
  }
  async function remote(path = '', options) {
    const result = await fetch(endpoint + path, { cache: 'no-store', ...options });
    if (!result.ok || !result.headers.get('content-type')?.includes('application/json')) throw new Error();
    return result;
  }
  return <section className="space-y-3 rounded-2xl border border-border bg-card p-4 text-sm text-muted">
    <h2 className="font-bold text-main text-lg">Central de Dados <span className="text-primary">· Beta</span></h2>
    <p>Treinos salvos neste aparelho. A conta oficial fica separada. Baixe uma cópia antes de limpar o navegador.</p>
    <button className={button} onClick={() => downloadBackup(userId)}>Baixar backup local</button>
    {sessionActive ? <p>Finalize o treino antes de trocar os dados.</p> : <>
      <label className="block space-y-2 border-t border-border pt-3">
        <strong className="block text-main">Restaurar backup do SOLO</strong>
        <input className="max-w-full" disabled={busy} type="file" accept=".json,application/json" onChange={event => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) run(async () => {
            if (file.size > 20 * 1024 * 1024) throw new Error();
            setPreview(prepareRestore(await file.text()));
          });
        }} />
      </label>
      {profiles.length > 1 && <details>
        <summary className="cursor-pointer py-2">Voltar a uma cópia anterior</summary>
        {profiles.slice(1).map((id, i) => {
          const data = getSoloBackup(id).data;
          return <button className={button + ' mb-2 block'} key={id} disabled={busy} onClick={() => run(() => {
            switchBeta(userId, id);
            window.location.reload();
          })}>Abrir {i === 0 ? 'anterior' : 'cópia ' + (i + 1)} · {data.history.length} treinos · {data.bodyHistory.length} medidas</button>;
        })}
      </details>}
    </>}
    <details className="border-t border-border pt-2">
      <summary className="cursor-pointer py-2 font-semibold text-main">Cópias privadas na nuvem do Beta</summary>
      <p>O envio é manual e inclui o histórico e as medidas pessoais. Cada envio cria uma cópia separada para abrir em outro aparelho.</p>
      <div className="my-2 flex flex-wrap gap-2">
        <button disabled={busy} className={button} onClick={() => run(async () => {
          await remote('', { method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify(getSoloBackup(userId)) });
          setCopies(null);
          setMessage('Cópia salva na nuvem do Beta.');
        })}>Enviar cópia</button>
        <button disabled={busy} className={button} onClick={() => run(async () => setCopies(await (await remote()).json()))}>Ver cópias</button>
      </div>
      {copies?.length === 0 && <p>Nenhuma cópia encontrada.</p>}
      {copies?.map(id => <button key={id} className={button + ' mb-1 block'} disabled={busy || sessionActive} onClick={() => run(async () => {
        setPreview(prepareRestore(await (await remote('/' + id)).text()));
      })}>Conferir · {new Date(Number(id.split('-')[0])).toLocaleString('pt-BR')}</button>)}
    </details>
    {preview && !sessionActive && <div className="space-y-2 rounded-xl bg-page p-3">
      <strong className="text-main">{preview.workouts} treinos · {preview.measurements} medidas · {Object.keys(preview.values.workoutPlan).length} fichas</strong>
      <p>Abre uma nova cópia local com seu progresso e preferências. Você pode voltar à anterior. Login e foto do perfil ficam de fora.</p>
      {preview.values.activeSession && <p>O treino em andamento será aberto em pausa.</p>}
      <div className="flex flex-wrap gap-2">
        <button className={button + ' bg-primary text-on-primary'} disabled={busy} onClick={() => run(() => {
          restoreBeta(preview.values, userId);
          window.location.reload();
        })}>Restaurar no Beta</button>
        <button className={button} onClick={() => setPreview(null)}>Cancelar</button>
      </div>
    </div>}
    <p role="status">{busy ? 'Aguarde…' : message}</p>
  </section>;
}
