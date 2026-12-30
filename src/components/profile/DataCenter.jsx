import BetaCenter from './BetaCenter';
import React, { useState } from 'react';
import { Cloud, ChevronDown, RefreshCw, Download } from 'lucide-react';
import { downloadBackup, inspectBackup } from '../../utils/dataCenter';
import { appendRecoveredPlan } from '../../utils/planRestore';

const messages = {
  synced: 'Sincronização confirmada',
  syncing: 'Sincronizando…',
  pending: 'Envio pendente',
  offline: 'Sem conexão',
  error: 'Falha na sincronização',
  conflict: 'Conflito na ficha',
  'migration-required': 'Banco de dados desatualizado',
};

export default function DataCenter({ userId, status, queue, lastSync, sessionActive, onSync, setWorkoutData, error }) {
  const [preview, setPreview] = useState(null);
  const [message, setMessage] = useState('');
  const [reading, setReading] = useState(false);
  async function checkFile(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setReading(true);
    setMessage('');
    setPreview(null);
    try {
      if (file.size > 20 * 1024 * 1024) throw new Error();
      setPreview(inspectBackup(await file.text()));
    } catch {
      setMessage('Não foi possível conferir o arquivo. Escolha um backup JSON do SOLO de até 20 MB.');
    } finally { setReading(false); }
  }
  if (import.meta.env.MODE === 'beta') return <BetaCenter userId={userId} sessionActive={sessionActive} />;
  const busy = status === 'syncing';
  const button = 'touch-target inline-flex items-center justify-center gap-2 rounded-xl border border-border px-2 font-semibold text-main disabled:opacity-50';
  return <details className="group rounded-2xl border border-border bg-card px-4 text-sm text-muted">
    <summary className="flex min-h-16 cursor-pointer list-none items-center gap-3 py-3">
      <Cloud size={20} className={status === 'synced' ? 'text-success' : 'text-warning'} />
      <span className="flex-1"><strong className="block text-main">Central de Dados</strong>{messages[status]}</span>
      <ChevronDown size={18} className="group-open:rotate-180" />
    </summary>
    <div className="space-y-4 border-t border-border py-4">
      <dl className="space-y-2">
        {[
          ['Última sincronização', lastSync ? new Date(lastSync).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : 'Sem confirmação'],
          ['Treinos a enviar', queue.workouts], ['Exclusões pendentes', queue.deletions],
          ['Ficha pendente', queue.plan ? 'Sim' : 'Não'],
        ].map(([key,value]) => <div key={key} className="flex flex-wrap justify-between gap-1"><dt>{key}</dt><dd className="font-semibold text-main">{value}</dd></div>)}
      </dl>
      {sessionActive && <p>O treino em andamento fica neste aparelho até ser finalizado.</p>}
      {status === 'error' && <p role="alert" className="text-warning">{error || 'Confira a conexão e tente novamente.'}</p>}
      {status === 'conflict' && <p>Escolha a versão da ficha que deseja manter.</p>}
      {status === 'migration-required' && <p>O envio da ficha depende de uma atualização no servidor.</p>}
      {status !== 'synced' && <p>Guarde uma cópia antes de trocar de aparelho. Não limpe os dados locais enquanto houver pendências.</p>}
      <div className="grid grid-cols-2 gap-2">
        <button type="button" className={button} disabled={busy || status === 'offline' || status === 'conflict'} onClick={onSync}><RefreshCw size={16} />Sincronizar</button>
        <button type="button" className={button} onClick={() => downloadBackup(userId)}><Download size={16} />Baixar backup</button>
      </div>
      <details>
        <summary className="cursor-pointer py-2 font-semibold text-primary">Conferir backup e recuperar ficha</summary>
        <p className="mb-3">O arquivo contém dados pessoais. A conferência é local. Só a ficha pode ser importada. Para recuperar histórico e medidas já sincronizados, entre na mesma conta e sincronize.</p>
        <input type="file" aria-label="Conferir backup do SOLO" className="max-w-full" accept=".json,application/json" onChange={checkFile} disabled={reading} />
        {preview && <div className="mt-3 space-y-3">
          <p>{preview.workouts} treinos · {preview.measurements} medidas · {Object.keys(preview.plan || {}).length} fichas</p>
          {preview.plan && (sessionActive ? <p>Finalize o treino antes de importar.</p> : <>
            <p>As fichas serão adicionadas como cópias, sem substituir as atuais.</p>
            <button type="button" className={button} disabled={busy || status === 'conflict'} onClick={() => {
              setWorkoutData(current => appendRecoveredPlan(current, preview.plan));
              setPreview(null);
              setMessage('Ficha adicionada. Histórico e medidas preservados.');
            }}>Adicionar cópia da ficha</button>
          </>)}
        </div>}
        <p role="status">{message}</p>
      </details>
    </div>
  </details>;
}
