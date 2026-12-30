import ProgressionGoal from './ProgressionGoal';
import { canApplyGoal, canUndoGoal } from '../../utils/doubleProgression';
import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  BookOpen,
  RefreshCcw,
  Ellipsis, Plus,
  SkipForward,
  Trophy,
  X,
} from 'lucide-react';
import { techniques, restAfterSet } from '../../utils/setTechnique';
import { parseDecimalInput } from '../../utils/numberUtils';
import {
  calculateCompletedVolume,
  getActiveSessionSets,
  getExerciseMode,
  getExpectedSetCount,
  isExerciseCompleted,
  MAX_SETS_PER_EXERCISE,
  normalizeSessionSetCountInput,
} from '../../utils/sessionModel';
import {
  isValidSet,
  getCanonicalLoad,
  getLoadModeOption,
  getSetLoadMode,
  LOAD_MODES,
} from '../../utils/loadModel';
import { getExercisePerformance, suggestRow, trainingInsight } from '../../utils/performanceModel';
import {
  getAlternativeName,
  getEffectiveExercise,
  hasRecordedExerciseData,
  resolveSubstitutionMetadata,
} from '../../utils/substitutionModel';
import { suggestedAlternatives } from '../../data/exerciseInstructions';
import { formatLocalDate } from '../../utils/dateUtils';
import ExerciseGuide from './ExerciseGuide';
import ExercisePerformanceSummary from './ExercisePerformanceSummary';
import ExerciseSearchModal from './ExerciseSearchModal';

const Field = ({ label, value, onChange, inputMode = 'decimal', placeholder = '—' }) => {
  const parsed = parseDecimalInput(value);
  const invalid = Boolean(value && (parsed === null || parsed < 0));
  return (
    <label className="min-w-0 flex-1">
      <span className="sr-only">{label}</span>
      <input
        type="text"
        inputMode={inputMode}
        aria-label={label}
        aria-invalid={invalid}
        placeholder={placeholder}
        value={value ?? ''}
        onChange={onChange}
        className={`exercise-input h-12 w-full rounded-xl border bg-input px-2 text-center tabular-nums text-lg font-bold text-main outline-none transition focus-visible:ring-2 focus-visible:ring-primary/70 ${
          invalid ? 'border-danger' : 'border-border focus:border-primary'
        }`}
      />
    </label>
  );
};

const ExerciseCard = ({
  ex,
  id,
  index,
  position = index,
  moveExercise,
  progress,
  history,
  recordTypes = [],
  isCurrent,
  exerciseCount,
  expanded,
  onToggle,
  updateSetData,
  applyGoal,
  updateSessionSets,
  toggleSetComplete,
  skipExercise,
  onSwap,
}) => {
  const storedProgress = progress[id];
  const exerciseProgress = storedProgress || {};
  const effectiveExercise = useMemo(() => getEffectiveExercise(ex, storedProgress), [ex, storedProgress]);
  const displayName = effectiveExercise.name;
  const mode = getExerciseMode(effectiveExercise);
  const loadMode = getSetLoadMode({}, effectiveExercise);
  const loadModeOption = getLoadModeOption(loadMode);
  const expectedSets = getExpectedSetCount(ex, exerciseProgress.actualSets);
  const activeSets = getActiveSessionSets(ex, exerciseProgress);
  const nextSet = Array.from({ length: expectedSets }).findIndex((_, i) => !activeSets[i]?.completed);
  const completedSets = activeSets.filter((set) => set.completed).length;
  const isDone = isExerciseCompleted(ex, exerciseProgress);
  const [focusedRow, setFocusedRow] = useState(null);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [showSwap, setShowSwap] = useState(false);
  const [showSwapSearch, setShowSwapSearch] = useState(false);
  const [swapChoice, setSwapChoice] = useState(displayName);
  const [swapWarning, setSwapWarning] = useState('');
  const [confirmSkip, setConfirmSkip] = useState(false);
  const [validationSet, setValidationSet] = useState(null);
  const [showGuide, setShowGuide] = useState(false);

  const performance = useMemo(
    () => getExercisePerformance(history, displayName, effectiveExercise),
    [history, displayName, effectiveExercise],
  );
  const { lastExercise } = performance;
  const insight = useMemo(() => expanded ? trainingInsight(performance.exercises, effectiveExercise) : null,
    [expanded, performance, effectiveExercise]);
  const offerGoal = canApplyGoal(insight?.goal, exerciseProgress, expectedSets);
  const showHint = insight?.hint && insight.goal?.kind !== 'load';
  const suggestions = showSwap ? suggestedAlternatives(displayName,
    [ex.name, ...(ex.alternatives || []).map(getAlternativeName)]) : [];
  const volume = calculateCompletedVolume(activeSets, effectiveExercise);
  const hasRecordedSets = hasRecordedExerciseData(exerciseProgress);

  const rowValues = index => suggestRow(activeSets, index, lastExercise, effectiveExercise);
  const bar = parseDecimalInput(effectiveExercise.barWeight) ?? 20;
  const total = focusedRow === null ? null : getCanonicalLoad(rowValues(focusedRow), effectiveExercise);
  const unitHint = loadMode === LOAD_MODES.perHand ? 'Peso de um halter'
    : loadMode === LOAD_MODES.perSide ? `Por lado · barra de ${bar.toLocaleString('pt-BR')} kg`
      : null;

  const applySwap = (scope) => {
    if (!swapChoice || swapChoice === displayName) {
      setShowSwap(false);
      return;
    }
    if (hasRecordedSets) {
      setSwapWarning('Há dados registrados neste exercício. A troca foi bloqueada para não atribuir séries a outro movimento.');
      return;
    }
    const substitution = resolveSubstitutionMetadata(ex, swapChoice);
    const applied = onSwap(id, swapChoice, {
      scope,
      exerciseIndex: index,
      plannedName: ex.name,
      swappedLoadMode: substitution.loadMode,
      swappedBarWeight: substitution.barWeight,
    });
    if (applied === false) {
      setSwapWarning('A troca não foi aplicada porque este exercício já possui dados registrados.');
      return;
    }
    setSwapWarning('');
    setShowSwap(false);
  };

  const renderFields = (set, setIndex) => {
    if (mode === 'duration') {
      return <Field label={`Tempo da série ${setIndex + 1}, em segundos`} value={set.duration} onChange={(event) => updateSetData(id, setIndex, 'duration', event.target.value, set)} />;
    }
    if (mode === 'distance') {
      return <Field label={`Distância da série ${setIndex + 1}, em quilômetros`} value={set.distance} onChange={(event) => updateSetData(id, setIndex, 'distance', event.target.value, set)} />;
    }
    if (mode === 'bodyweight' || mode === 'reps') {
      return <Field label={`Repetições da série ${setIndex + 1}`} inputMode="numeric" value={set.reps} onChange={(event) => updateSetData(id, setIndex, 'reps', event.target.value, set)} />;
    }
    return (
      <>
        <Field label={`${loadModeOption.label} da série ${setIndex + 1}, em quilos`} value={set.weight} onChange={(event) => updateSetData(id, setIndex, 'weight', event.target.value, set)} />
        <Field label={`Repetições da série ${setIndex + 1}`} inputMode="numeric" value={set.reps} onChange={(event) => updateSetData(id, setIndex, 'reps', event.target.value, set)} />
      </>
    );
  };

  return (
    <article id={`exercise-${id}`} className={`scroll-mt-20 exercise-card rounded-2xl border bg-card transition ${isDone ? 'exercise-card--complete border-success/50' : isCurrent ? 'exercise-card--current border-border' : 'border-border'}`}>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={expanded}
        className="flex min-h-16 w-full items-center justify-between gap-3 rounded-2xl px-4 py-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <div className="min-w-0 flex-1">
          {expanded && <p className="mb-1 text-xs font-semibold uppercase tracking-widest text-muted">Exercício {position + 1} de {exerciseCount}</p>}
          <div className="flex items-center gap-2">
            {!expanded && <span className="exercise-index inline-flex h-7 min-w-7 shrink-0 items-center justify-center rounded-lg border border-border px-1 font-mono text-xs font-semibold">{String(position + 1).padStart(2, '0')}</span>}
            {isDone && <Check size={18} className="shrink-0 text-success" aria-hidden="true" />}
            <h3 className="min-w-0 break-words text-xl font-bold tracking-tight text-main">{displayName}</h3>
            {recordTypes.length > 0 && (
              <span className="exercise-pr-badge shrink-0 inline-flex items-center gap-1 rounded-md border border-gold/50 bg-gold/10 px-2 py-1 text-xs font-semibold text-gold">
                <Trophy aria-hidden="true" size={12} /> Novo PR
              </span>
            )}
          </div>
          {expanded && recordTypes.length > 0 && (
            <span className="mt-1 block text-xs font-semibold text-gold">{recordTypes.join(' · ')}</span>
          )}
          <p className="mt-1 text-xs font-semibold text-muted">
            {exerciseProgress.skipped ? (completedSets ? 'Encerrado parcialmente' : 'Exercício pulado') : `${completedSets}/${expectedSets} séries`}
            {!exerciseProgress.skipped && ex.sets ? ` • Meta ${ex.sets}` : ''}
            {volume > 0 ? ` • Volume ${volume.toLocaleString('pt-BR')} kg` : ''}
          </p>
        </div>
        {expanded ? <ChevronUp size={22} className="shrink-0 text-primary" /> : <ChevronDown size={22} className="shrink-0 text-muted" />}
      </button>

      {expanded && (
        <div className="space-y-3 px-3 pb-4 sm:px-4">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <ExercisePerformanceSummary performance={performance} compact className="text-xs leading-relaxed" />
            </div>
            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                aria-label="Como fazer"
                onClick={() => setShowGuide(true)}
                className="touch-target inline-flex min-w-11 items-center justify-center gap-1 rounded-lg px-2 text-xs font-semibold text-muted transition hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <BookOpen size={19} /><span className="hidden whitespace-nowrap sm:inline">Como fazer</span>
              </button>
            </div>
          </div>

          {offerGoal && <ProgressionGoal
            key={JSON.stringify([id, displayName, insight.goal])}
            goal={insight.goal} exercise={effectiveExercise}
            onApply={rows => applyGoal(id, rows)}
          />}
          {canUndoGoal(exerciseProgress) && <div className="flex items-center justify-between gap-2 text-sm">
            <span role="status" className="text-muted">Meta preenchida · confirme cada série</span>
            <button type="button" className="touch-target font-semibold text-primary" onClick={() => applyGoal(id, null)}>Desfazer</button>
          </div>}
          {ex.note && <p className="border-l-2 border-border pl-3 text-sm text-muted">{ex.note}</p>}

          <div className="space-y-2">
            {unitHint && (
              <p className="text-xs text-muted" aria-live="polite">
                {unitHint}
                {total !== null && <strong className="text-primary"> · {total.toLocaleString('pt-BR')} kg no total</strong>}
              </p>
            )}
            <div className="flex items-center gap-2 px-2 text-center text-xs font-semibold text-muted">
              <span className="w-6">Série</span>
              {['strength', 'assisted'].includes(mode) && <span className="flex-1">{mode === 'assisted' ? 'Assistência (kg)' : 'Carga (kg)'}</span>}
              <span className="flex-1">{mode === 'duration' ? 'Segundos' : mode === 'distance' ? 'Km' : 'Repetições'}</span>
              <span className="w-12">Feita</span>
            </div>
            {Array.from({ length: expectedSets }).map((_, setIndex) => {
              const set = rowValues(setIndex);
              const rpe = parseDecimalInput(set.rpe);
              const valid = set.completed || isValidSet(set, effectiveExercise);
              const rpeLabel = rpe === null ? null : rpe >= 10 ? 'máximo' : rpe >= 9 ? 'muito alto' : rpe >= 8 ? 'alto' : rpe >= 7 ? 'moderado' : 'leve';
              return (
                <div key={setIndex} aria-current={!exerciseProgress.skipped && setIndex === nextSet ? 'step' : undefined} className={`exercise-set-row rounded-xl border px-2 py-1 ${set.completed ? 'is-complete border-transparent' : 'border-transparent'}`}>
                  <div className="flex items-center gap-2">
                    <span className="w-6 shrink-0 text-center font-mono text-sm font-semibold text-muted">{setIndex + 1}</span>
                    <div className="flex min-w-0 flex-1 gap-2"
                      onFocus={() => setFocusedRow(setIndex)} onBlur={() => setFocusedRow(null)}>
                      {renderFields(set, setIndex)}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (!valid) {
                          setValidationSet(setIndex);
                          return;
                        }
                        setValidationSet(null);
                        toggleSetComplete(id, setIndex, restAfterSet(set, activeSets[setIndex + 1], ex.restSeconds), set);
                      }}
                      aria-label={set.completed ? `Reabrir série ${setIndex + 1}` : `Concluir série ${setIndex + 1}`}
                      className={`touch-target flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-2 transition active:scale-95 ${set.completed ? 'border-primary bg-primary text-on-primary' : 'border-primary/50 text-primary hover:bg-primary/10'}`}
                    >
                      {set.completed ? <Check size={24} /> : null}
                    </button>
                  </div>
                  {validationSet === setIndex && !valid && <p role="alert" className="mt-2 pl-8 text-xs font-bold text-danger">Preencha valores válidos antes de concluir a série.</p>}
                  {!showAdvanced && set.technique && techniques[set.technique] && (
                    <p className="pl-8 text-xs text-primary">{techniques[set.technique]}</p>
                  )}
                  {showAdvanced && (
                    <div className="mt-2 space-y-2 pl-8">
                      <select className="h-11 w-full rounded-xl bg-input px-3 text-sm text-main"
                        aria-label={`Tipo da série ${setIndex + 1}`} value={set.technique || 'standard'}
                        onChange={event => updateSetData(id, setIndex, 'technique', event.target.value, set)}>
                        {Object.entries(techniques).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                      </select>
                      {set.technique === 'warmup' && <p className="text-xs text-muted">Conta no volume, sem gerar PR.</p>}
                      {set.technique === 'superset' && <p className="text-xs text-muted">Sem descanso após esta série. Abra o exercício seguinte.</p>}
                      {set.technique === 'drop' && <p className="text-xs text-muted">Marque antes de concluir a série anterior para emendar as duas.</p>}
                      <div className="flex items-center gap-2">
                      <Field label={`RPE da série ${setIndex + 1}`} placeholder="RPE" inputMode="decimal" value={set.rpe} onChange={(event) => updateSetData(id, setIndex, 'rpe', event.target.value, set)} />
                      <span className="min-w-20 text-xs text-muted">{rpeLabel ? `RPE ${rpe} — ${rpeLabel}` : 'Opcional'}</span>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {insight && (
            <details className="rounded-xl bg-input px-3 text-sm">
              <summary className="cursor-pointer py-3 font-semibold text-primary">
                {showHint ? 'Revisar progressão' : 'Últimos treinos'}
                {insight.comparison && <span className="ml-2 text-xs text-muted">{insight.comparison}</span>}
              </summary>
              <div className="space-y-2 pb-3">
                {showHint && <p className="text-main">{insight.hint}</p>}
                <p className="text-xs text-muted">Melhor série de cada treino, do mais recente ao mais antigo</p>
                {insight.recent.map((row, i) => <p key={i} className="flex justify-between gap-3 text-xs">
                  <span className="text-muted">{formatLocalDate(row.date)}</span>
                  <strong className="text-right tabular-nums">{row.summary}</strong>
                </p>)}
              </div>
            </details>
          )}
          <div className="flex items-center justify-between gap-3">
            <button type="button" disabled={expectedSets >= MAX_SETS_PER_EXERCISE}
              onClick={() => updateSessionSets(id, String(expectedSets + 1))}
              className="touch-target inline-flex items-center gap-2 text-sm font-semibold text-primary disabled:opacity-40">
              <Plus size={17} /> Adicionar série
            </button>
            <button type="button" aria-expanded={showAdvanced} aria-label="Opções de séries e esforço" onClick={() => setShowAdvanced((value) => !value)} className="touch-target inline-flex items-center gap-2 rounded-xl border border-border px-3 text-xs font-semibold text-muted hover:text-primary">
              <Ellipsis size={20} />
            </button>
          </div>

          {showAdvanced && (
            <div className="space-y-3 border-t border-border pt-3">
              {moveExercise && exerciseCount > 1 && (
                <div className="flex gap-2">
                  {[-1, 1].map(delta => <button type="button" key={delta}
                    disabled={position + delta < 0 || position + delta >= exerciseCount}
                    onClick={() => moveExercise(index, delta)}
                    className="touch-target flex-1 rounded-xl border border-border text-xs font-semibold text-main disabled:opacity-40">
                    {delta < 0 ? '↑ Mover para cima' : '↓ Mover para baixo'}
                  </button>)}
                </div>
              )}
              <label className="flex items-center gap-2 text-xs font-medium text-muted">
                Séries
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={2}
                  aria-label={`Quantidade de séries, de 1 a ${MAX_SETS_PER_EXERCISE}`}
                  title={`Entre 1 e ${MAX_SETS_PER_EXERCISE} séries`}
                  className="h-11 w-14 rounded-xl border border-border bg-input text-center font-mono text-base font-bold text-main focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  value={exerciseProgress.actualSets ?? expectedSets}
                  onChange={(event) => updateSessionSets(id, normalizeSessionSetCountInput(event.target.value))}
                  onBlur={(event) => {
                    if (normalizeSessionSetCountInput(event.target.value) === '') {
                      updateSessionSets(id, String(expectedSets));
                    }
                  }}
                />
              </label>
              {mode === 'assisted' && (
                <p className="text-xs text-muted">Menos assistência com as mesmas repetições conta como recorde.</p>
              )}
              <div className="flex flex-col gap-2 sm:flex-row">
                <button type="button" onClick={() => { setSwapChoice(displayName); setSwapWarning(''); setShowSwap(true); }} className="touch-target inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-warning/50 px-3 text-xs font-bold text-warning hover:bg-warning/10">
                  <RefreshCcw size={16} /> Substituir exercício
                </button>
                {!confirmSkip ? (
                  <button type="button" onClick={() => setConfirmSkip(true)} className="touch-target inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-border px-3 text-xs font-bold text-muted hover:text-main">
                    <SkipForward size={16} /> {exerciseProgress.skipped ? 'Retomar exercício' : completedSets ? 'Encerrar exercício' : 'Pular exercício'}
                  </button>
                ) : (
                  <div className="flex flex-1 gap-2">
                    <button type="button" onClick={() => setConfirmSkip(false)} className="touch-target flex-1 rounded-xl border border-border text-xs font-bold">Cancelar</button>
                    <button type="button" onClick={() => { skipExercise(id, !exerciseProgress.skipped); setConfirmSkip(false); }} className="touch-target flex-1 rounded-xl bg-warning text-xs font-black text-on-warning">Confirmar</button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {showSwap && createPortal(
        <div role="dialog" aria-modal="true" aria-labelledby={`swap-title-${index}`} className="fixed inset-0 z-[1000] flex items-end justify-center bg-black/80 p-3 sm:items-center">
          <div className="max-h-[85dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-warning/50 bg-card p-5 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 id={`swap-title-${index}`} className="text-base font-bold text-main">Substituir exercício</h3>
              <button type="button" onClick={() => setShowSwap(false)} aria-label="Fechar seletor" className="touch-target flex items-center justify-center rounded-xl text-muted hover:text-main"><X /></button>
            </div>
            <div className="space-y-2">
              {[...new Set([ex.name, displayName, ...(ex.alternatives || []).map(getAlternativeName).filter(Boolean), ...suggestions.map(item => item.name)])].map((option) => {
                const selected = swapChoice === option;
                return (
                  <button
                    key={option}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setSwapChoice(option)}
                    className={`flex min-h-12 w-full cursor-pointer items-center gap-3 rounded-xl border px-3 text-left text-sm text-main transition-colors ${selected ? 'border-warning bg-warning/10' : 'border-border hover:border-warning/50'}`}
                  >
                    <span aria-hidden="true" className={`h-4 w-4 shrink-0 rounded-full border-2 ${selected ? 'border-warning bg-warning shadow-[inset_0_0_0_3px_var(--color-card)]' : 'border-muted'}`} />
                    <span>{option}{suggestions.some(item => item.name === option) && (
                      <small className="block text-muted">Sugestão · {getLoadModeOption(resolveSubstitutionMetadata(ex, option).loadMode).label}</small>
                    )}</span>
                  </button>
                );
              })}
              {!suggestions.length && (ex.alternatives || []).filter(Boolean).length === 0 && <p className="rounded-xl border border-dashed border-border p-3 text-sm text-muted">Nenhuma alternativa foi definida para este exercício.</p>}
              <button type="button" onClick={() => setShowSwapSearch(true)} className="touch-target w-full rounded-xl border border-primary/50 bg-primary/5 px-3 text-sm font-semibold text-primary">Buscar outro exercício</button>
            </div>
            {swapWarning && <p role="alert" className="mt-4 flex gap-2 rounded-xl border border-warning/40 bg-warning/10 p-3 text-sm text-main"><AlertTriangle className="shrink-0 text-warning" size={18} /> {swapWarning}</p>}
            <p className="mt-5 text-sm text-muted">Onde deseja aplicar esta troca?</p>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              <button type="button" onClick={() => applySwap('session')} className="touch-target rounded-xl border border-primary px-3 text-sm font-semibold text-primary">Somente nesta sessão</button>
              <button type="button" onClick={() => applySwap('alternative')} className="touch-target rounded-xl bg-warning px-3 text-sm font-semibold text-on-warning">Usar agora e salvar na ficha</button>
            </div>
          </div>
        </div>,
        document.body,
      )}

      {showSwapSearch && createPortal(
        <ExerciseSearchModal
          onSelect={(exercise) => setSwapChoice(exercise)}
          onClose={() => setShowSwapSearch(false)}
        />,
        document.body,
      )}

      {showGuide && (
        <ExerciseGuide history={history} exerciseName={displayName} onClose={() => setShowGuide(false)} />
      )}
    </article>
  );
};

export default ExerciseCard;
