import React, { useState } from 'react';
import { appendRecoveredPlan, readBackupPlan } from '../../utils/planRestore';

export default function BackupImport({ setWorkoutData, sessionActive }) {
  const [plan, setPlan] = useState(null);
  const [message, setMessage] = useState('');
  const [reading, setReading] = useState(false);
  async function read(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    event.target.value = '';
    setReading(true);
    setPlan(null);
    setMessage('');
    try {
      if (file.size > 20 * 1024 * 1024) throw new Error();
      setPlan(readBackupPlan(await file.text()));
    } catch {
      setMessage('Não foi possível ler a ficha. Escolha um backup JSON do SOLO de até 20 MB.');
    } finally {
      setReading(false);
    }
  }
  function restore() {
    setWorkoutData(current => appendRecoveredPlan(current, plan));
    setPlan(null);
    setMessage('Ficha adicionada. Seus treinos anteriores foram preservados.');
  }
  return <details className="rounded-xl border border-border bg-card px-4 text-sm text-muted">
    <summary className="cursor-pointer py-4 font-semibold text-main">Restaurar ficha de um backup</summary>
    <div className="space-y-3 pb-4">
      <p>Adiciona cópias à sua ficha e mantém os treinos atuais. Histórico, medidas e XP ficam como estão.</p>
      {sessionActive ? <p>Finalize o treino para restaurar uma ficha.</p> : <>
        <input className="max-w-full file:mr-2 file:rounded-lg file:bg-input file:p-3 file:text-main" type="file" aria-label="Backup do SOLO" accept=".json,application/json" disabled={reading} onChange={read} />
        {plan && <>
          {Object.entries(plan).map(([key, day]) => <p key={key} className="break-words">{key} · {day.title} · {day.exercises.length} exercícios</p>)}
          <div className="flex gap-2">
            <button type="button" className="touch-target flex-1 rounded-lg bg-input" onClick={() => setPlan(null)}>Cancelar</button>
            <button type="button" className="touch-target flex-1 rounded-lg bg-primary font-bold text-on-primary" onClick={restore}>Adicionar à ficha</button>
          </div>
        </>}
      </>}
      <p role="status">{message}</p>
    </div>
  </details>;
}
