import React, { useState } from 'react';
import { formatEnteredLoad, getCanonicalLoad, LOAD_MODES } from '../../utils/loadModel';
import { goalDraft } from '../../utils/doubleProgression';

export default function ProgressionGoal({ goal, exercise, onApply }) {
  const [input, setInput] = useState('');
  const load = goal.kind === 'load';
  const draft = goalDraft(goal, input);
  const unit = goal.mode === LOAD_MODES.perHand ? 'kg por halter'
    : goal.mode === LOAD_MODES.perSide ? 'kg por lado' : 'kg';
  const weight = formatEnteredLoad({weight:goal.weight}, exercise);
  const total = draft && getCanonicalLoad(draft[0], exercise);
  return <details className="rounded-xl bg-input px-3 text-sm">
    <summary className="touch-target cursor-pointer py-3 font-semibold text-primary">
      {load ? 'Meta opcional · revisar carga' : `Meta opcional · +1 repetição na série ${goal.index + 1}`}
    </summary>
    <div className="space-y-2 pb-3">
      <p className="text-muted">{load
        ? `Você atingiu o topo da faixa em dois treinos com ${weight}. Se quiser aumentar, informe a próxima carga disponível.`
        : `Mantenha ${weight}. A sugestão acrescenta uma repetição à série com menos repetições no último treino.`}</p>
      {load && <label className="block font-semibold">
        Nova carga ({unit})
        <input inputMode="decimal" type="text" value={input} onChange={e => setInput(e.target.value)}
          className="mt-1 h-12 w-full rounded-lg border border-border bg-card px-3 text-base text-main" />
      </label>}
      {load && input && !draft && <p role="alert" className="text-warning">Informe uma carga maior que a anterior em {unit}.</p>}
      <p aria-live="polite" className="font-semibold text-main">{goal.reps.join(' · ')} reps
        {draft && ` · ${total.toLocaleString('pt-BR')} kg no total`}</p>
      <button type="button" disabled={!draft} onClick={() => onApply(draft)}
        className="touch-target w-full rounded-xl bg-primary px-2 font-bold text-on-primary disabled:opacity-50">Preencher sem concluir séries</button>
    </div>
  </details>;
}
