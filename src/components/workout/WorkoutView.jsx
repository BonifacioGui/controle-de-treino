import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  CloudOff,
  Dumbbell,
  Loader2,
  Play,
  Plus,
  RotateCcw,
} from 'lucide-react';
import { todayPlan } from '../../features/coaching';
import { getUserStorageKey } from '../../utils/storage';
import WorkoutHeader from './WorkoutHeader';
import BossSection from './BossSection';
import ExerciseCard from './ExerciseCard';
import ExerciseGuide from './ExerciseGuide';
import ExercisePerformanceSummary from './ExercisePerformanceSummary';
import ExerciseSearchModal from './ExerciseSearchModal';
import WorkoutQuestSummary from './WorkoutQuestSummary';
import pushArt from '../../assets/focus-0.webp';
import pullArt from '../../assets/focus-1.webp';
import legsArt from '../../assets/focus-2.webp';
import armsArt from '../../assets/focus-3.webp';
import trainingArt from '../../assets/training.webp';
import { getLocalDateKey, parseLocalDateKey, daysBetweenLocalDates, formatLocalDate } from '../../utils/dateUtils';
import { buildBenchmarks, liveRecordTypes } from '../../utils/achievementRules';
import { getExercisePerformance } from '../../utils/performanceModel';
import {
  buildSessionExercises,
  sessionOrder,
  getSessionCompletion,
  isExerciseCompleted,
  SESSION_STATUS,
} from '../../utils/sessionModel';
import { getNextExpandedExerciseId, toggleExpandedExerciseId } from '../../utils/workoutAccordionModel';

function selectCover({ title = '', focus = '' }) {
  const name = `${title} ${focus}`.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  if (/perna|coxa|gluteo|quadriceps|inferior|lower|legs/.test(name)) return legsArt;
  if (/peito|peitoral|push|chest|supino/.test(name)) return pushArt;
  if (/costas|dorsal|pull|back/.test(name)) return pullArt;
  if (/braco|biceps|triceps|arms/.test(name)) return armsArt;
  return trainingArt;
}

const WorkoutView = ({
  activeDay,
  workoutData,
  activeWorkout,
  bossEncounter,
  theme,
  experienceMode,
  selectedDate,
  setSelectedDate,
  progress,
  sessionNote,
  setSessionNote,
  finishWorkout,
  history,
  calendarHistory = history,
  workoutTimer,
  syncStatus,
  actions,
  userId,
  previewQuests,
  openPlan, chooseDay,
}) => {
  const [isCalendarOpen, setIsCalendarOpen] = useState(false);
  const [finishConfirmation, setFinishConfirmation] = useState(null);
  const [errorMessage, setErrorMessage] = useState('');
  const [guideExercise, setGuideExercise] = useState(null);
  const [isExerciseSearchOpen, setIsExerciseSearchOpen] = useState(false);
  const [pendingExercise, setPendingExercise] = useState('');
  const [addExerciseToPlan, setAddExerciseToPlan] = useState(false);
  const [isAddingExercise, setIsAddingExercise] = useState(false);
  const [expandedExerciseId, setExpandedExerciseId] = useState(null);
  const addExerciseOperationRef = useRef(null);
  const addExerciseHandledRef = useRef(false);
  const previousCurrentExerciseIdRef = useRef(null);
  const currentWorkout = activeWorkout || workoutData[activeDay];
  const sessionActive = [SESSION_STATUS.active, SESSION_STATUS.paused, SESSION_STATUS.finishing]
    .includes(workoutTimer.status);
  const isFinishing = workoutTimer.status === SESSION_STATUS.finishing;
  const isTutorialDay = activeDay === 'INÍCIO';

  const completedToday = history.some((entry) => (
    entry.workoutName === activeDay && entry.dateKey === selectedDate
  ));
  const historyForDay = history.filter((entry) => entry.workoutName === activeDay);
  const lastSession = historyForDay[0];
  const daysSinceLast = lastSession
    ? daysBetweenLocalDates(lastSession.dateKey, selectedDate)
    : null;
  const completion = useMemo(() => getSessionCompletion(
    currentWorkout,
    progress,
    selectedDate,
    activeDay,
  ), [activeDay, currentWorkout, progress, selectedDate]);
  const benchmarks = useMemo(() => sessionActive ? buildBenchmarks(history) : null, [sessionActive, history]);
  const liveRecords = useMemo(() => benchmarks && liveRecordTypes(
    buildSessionExercises(currentWorkout, progress, selectedDate, activeDay), benchmarks,
  ), [activeDay, benchmarks, currentWorkout, progress, selectedDate]);
  const order = sessionOrder(currentWorkout);
  const currentExerciseIndex = order.find(index => {
    const exercise = currentWorkout.exercises[index];
    const id = `${selectedDate}-${activeDay}-${index}`;
    return !isExerciseCompleted(exercise, progress[id] || {});
  }) ?? -1;
  const currentExerciseId = currentExerciseIndex >= 0
    ? `${selectedDate}-${activeDay}-${currentExerciseIndex}`
    : null;

  useEffect(() => {
    if (!sessionActive) return;
    const previousCurrentId = previousCurrentExerciseIdRef.current;
    // Mantém uma escolha manual aberta; caso contrário, acompanha o exercício atual.
    setExpandedExerciseId((current) => getNextExpandedExerciseId({
      expandedId: current,
      previousCurrentId,
      nextCurrentId: currentExerciseId,
    }));
    previousCurrentExerciseIdRef.current = currentExerciseId;
  }, [currentExerciseId, sessionActive]);
  useEffect(() => {
    if (!sessionActive || !currentExerciseId || expandedExerciseId !== currentExerciseId) return;
    const card = document.getElementById(`exercise-${currentExerciseId}`);
    if (card && card.getBoundingClientRect().top > window.innerHeight / 2) {
      card.scrollIntoView({ block: 'start' });
    }
  }, [currentExerciseId, expandedExerciseId, sessionActive]);

  const completionPercent = completion.totalSets > 0
    ? Math.round((completion.completedSets / completion.totalSets) * 100)
    : 0;

  const selectExerciseToAdd = (exerciseName) => {
    setPendingExercise(exerciseName);
    setAddExerciseToPlan(false);
    addExerciseHandledRef.current = false;
    addExerciseOperationRef.current = globalThis.crypto?.randomUUID?.()
      || `append-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  };

  const confirmExerciseAddition = () => {
    if (!pendingExercise || addExerciseHandledRef.current) return;
    addExerciseHandledRef.current = true;
    setIsAddingExercise(true);
    const added = actions.addExerciseToActiveSession?.(pendingExercise, {
      addToPlan: addExerciseToPlan,
      operationId: addExerciseOperationRef.current,
    });
    if (!added) {
      addExerciseHandledRef.current = false;
      setErrorMessage('Não foi possível adicionar o exercício à sessão atual. Tente novamente.');
      setIsAddingExercise(false);
      return;
    }
    setPendingExercise('');
    setIsAddingExercise(false);
  };
  const handleFinish = async (allowPartial = false) => {
    if (isFinishing) return;
    setErrorMessage('');
    try {
      const result = await finishWorkout({ allowPartial });
      if (result?.requiresConfirmation) {
        setFinishConfirmation(result.completion);
        return;
      }
      setFinishConfirmation(null);
    } catch (error) {
      setErrorMessage(error.message || 'Não foi possível finalizar agora. Seus dados continuam neste dispositivo.');
      actions.restoreAfterFailedFinish?.();
    }
  };

  const weekKey = userId ? getUserStorageKey(userId,'weekly-target') : null;
  const [target,setTarget] = useState(() => weekKey && typeof window !== 'undefined' ? localStorage.getItem(weekKey) || '' : '');
  const today = useMemo(() => sessionActive ? null : todayPlan(workoutData,calendarHistory,selectedDate,activeDay),
    [sessionActive,workoutData,calendarHistory,selectedDate,activeDay]);
  const selected = parseLocalDateKey(selectedDate) || new Date();
  const trained = useMemo(() => new Set(calendarHistory.map((entry) => entry.dateKey)), [calendarHistory]);
  if (!currentWorkout) return null;

  return (
    <>
      <main data-session={sessionActive ? 'active' : 'ready'} className="solo-training relative mx-auto max-w-2xl space-y-3 pb-10">
        {workoutTimer.recovered && sessionActive && (
          <div className="flex flex-col gap-3 rounded-2xl border border-primary/50 bg-primary/10 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-bold text-primary">Treino em andamento encontrado</p>
              <p className="mt-1 text-sm text-muted">Seu progresso e cronômetro foram recuperados neste dispositivo.</p>
            </div>
            <button type="button" onClick={actions.acknowledgeRecovery} className="touch-target rounded-xl bg-primary px-4 text-sm font-semibold text-on-primary">
              Continuar treino
            </button>
          </div>
        )}

        <WorkoutHeader
          selectedDate={selectedDate}
          setSelectedDate={setSelectedDate}
          isCalendarOpen={isCalendarOpen}
          setIsCalendarOpen={setIsCalendarOpen}
          workoutTimer={workoutTimer}
          onPauseResume={actions.toggleWorkoutTimer}
          onAbandon={actions.resetWorkoutTimer}
          isTutorialDay={isTutorialDay}
          sessionActive={sessionActive}
        />

        {!sessionActive && !isTutorialDay && (
          <details className="v2-week">
            <summary>{today.sessions}{target ? ' de ' + target : ''} {today.sessions === 1 && !target ? 'treino' : 'treinos'} na semana</summary>
          <ol aria-label="Treinos da semana" className="flex justify-around text-xs font-bold">
            {Array.from('STQQSSD', (day, index) => {
              const date = new Date(selected);
              date.setDate(date.getDate() - ((selected.getDay() + 6) % 7) + index);
              const key = getLocalDateKey(date);
              return (
                <li key={key} aria-label={formatLocalDate(key) + (trained.has(key) ? ', treinado' : '')}
                  className="grid justify-items-center gap-1 text-muted">
                  {day}
                  <span className={`grid h-7 w-7 place-items-center rounded-full ${key === selectedDate ? 'ring-1 ring-primary' : ''}`}>
                    {trained.has(key) ? <CheckCircle2 size={16} className="text-primary" /> : date.getDate()}
                  </span>
                </li>
              );
            })}
          </ol>
          <label className="mt-3 flex items-center justify-between text-sm">Meta semanal
            <select className="touch-target rounded-lg bg-input px-3" value={target} onChange={e=>{
              setTarget(e.target.value);
              if(weekKey) localStorage.setItem(weekKey,e.target.value);
            }}>
              <option value="">Sem meta</option>
              {[1,2,3,4,5,6,7].map(n=><option value={n} key={n}>{n}</option>)}
            </select>
          </label></details>
        )}
        <section className={sessionActive ? 'pb-2' : 'pb-3'}>
          {!sessionActive && (
            <div className={isTutorialDay ? '' : 'training-cover'}>
              {!isTutorialDay && <img src={selectCover(currentWorkout)} alt="" />}
              <div className="relative">
                <p className="mb-1 text-xs font-bold uppercase tracking-widest text-primary">{today.recommended === activeDay ? 'Treino recomendado' : 'Sua escolha'} · {activeDay}</p>
                <h1 className="text-balance break-words text-[clamp(1.5rem,6.9vw,2.25rem)] font-bold leading-[1.1] tracking-tight">{currentWorkout.title || `Treino ${activeDay}`}</h1>
                <p className="mt-3 text-sm font-medium opacity-80">
                  {today.groups.length>0 && <span className="mb-2 block lowercase first-letter:uppercase">{today.groups.join(' · ')}</span>}
                  {currentWorkout.exercises?.length || 0} exercícios
                  {today.minutes && <span title={`Mediana dos últimos ${today.samples} treinos completos`}> · ≈ {today.minutes} min</span>}
                  {!today.minutes && lastSession && <span title={formatLocalDate(lastSession.dateKey)}> · Último treino {daysSinceLast === 0 ? 'hoje' : daysSinceLast === 1 ? 'ontem' : daysSinceLast > 1 ? `há ${daysSinceLast} dias` : formatLocalDate(lastSession.dateKey, { year: undefined })}</span>}
                </p>
              </div>
            </div>
          )}
          {!sessionActive && !isTutorialDay && (
            <>
              {today.note && <p className="mt-3 text-sm text-muted">{today.note}</p>}
              {today.recommended && today.recommended!==activeDay && <button className="touch-target text-left text-sm font-bold text-primary" onClick={()=>chooseDay(today.recommended)}>Ver sugestão · {workoutData[today.recommended].title || today.recommended}</button>}
              {completedToday && (
                <p className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-semibold text-success"><CheckCircle2 aria-hidden="true" size={13} /> {selectedDate === getLocalDateKey() ? 'Registrado hoje' : 'Registrado nesta data'} · você ainda pode repetir</p>
              )}
              <button type="button" onClick={currentWorkout.exercises.length ? actions.startSession : openPlan} className="bg-primary touch-target mt-3 flex min-h-14 w-full items-center justify-center gap-3 rounded-2xl text-lg font-bold text-on-primary">
                {currentWorkout.exercises.length ? <><Play size={20} fill="currentColor" /> Iniciar treino</> : <><Plus /> Adicionar exercícios</>}
              </button>
            </>
          )}
          {sessionActive && (
            <div className="pt-1">
              <div className="flex items-center justify-between gap-3 text-sm">
                <span className="font-semibold text-muted"><strong className="text-main">{completion.completedSets}/{completion.totalSets}</strong> séries</span>
                <span className="tabular-nums font-semibold text-muted">{completionPercent}%</span>
              </div>
              <div className="mt-2 h-1 overflow-hidden rounded-full bg-input" role="progressbar" aria-label="Progresso do treino" aria-valuemin="0" aria-valuemax="100" aria-valuenow={completionPercent}>
                <div className="h-full rounded-full bg-primary transition-[width] duration-300" style={{ width: `${completionPercent}%` }} />
              </div>
            </div>
          )}
        </section>

        {sessionActive && (
          <>
            {experienceMode === 'immersive' && <BossSection key={userId} encounter={bossEncounter} theme={theme} experienceMode={experienceMode} userId={userId} />}

            <div className="space-y-3">
              {order.map((index, position) => {
                const exercise = currentWorkout.exercises[index];
                const id = `${selectedDate}-${activeDay}-${index}`;
                return (
                  <ExerciseCard
                    exerciseCount={currentWorkout.exercises.length}
                    key={id}
                    id={id}
                    index={index}
                    position={position}
                    moveExercise={actions.moveExercise}
                    ex={exercise}
                    progress={progress}
                    history={history}
                    recordTypes={liveRecords.get(index)}
                    sessionActive={sessionActive}
                    isCurrent={currentExerciseIndex === index}
                    expanded={expandedExerciseId === id}
                    onToggle={() => setExpandedExerciseId((current) => toggleExpandedExerciseId(current, id))}
                    applyGoal={actions.applyGoal}
                    updateSetData={actions.updateSetData}
                    updateSessionSets={actions.updateSessionSets}
                    onSwap={actions.onSwap}
                    skipExercise={actions.skipExercise}
                    toggleSetComplete={actions.toggleSetComplete}
                  />
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setIsExerciseSearchOpen(true)}
              disabled={isFinishing}
              className="touch-target flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-dashed border-primary/50 bg-primary/5 text-sm font-semibold text-primary transition hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Plus aria-hidden="true" size={18} /> Adicionar exercício
            </button>

            <label className="block">
              <span className="mb-2 block text-sm font-bold text-main">Nota da sessão <span className="font-normal text-muted">(opcional)</span></span>
              <textarea
                placeholder="Como foi o treino?"
                className="min-h-24 w-full rounded-xl border border-border bg-input p-4 text-base text-main outline-none focus-visible:ring-2 focus-visible:ring-primary"
                value={sessionNote}
                onChange={(event) => setSessionNote(event.target.value)}
              />
            </label>

            {completion.incompleteSets === 0 && (
              <div role="status" className="rounded-2xl border border-success/40 bg-success/10 p-4 text-center">
                <p className="font-bold text-success">Todas as séries foram concluídas</p>
                <p className="mt-1 text-sm text-muted">Nenhum novo descanso será iniciado. Finalize quando estiver pronto.</p>
              </div>
            )}

            <button type="button" onClick={() => handleFinish(false)} disabled={isFinishing} className="workout-finish-action touch-target flex min-h-14 w-full items-center justify-center gap-3 rounded-2xl bg-primary px-5 text-base font-semibold text-on-primary shadow-[0_0_20px_rgba(var(--primary),0.25)] disabled:opacity-50">
              {isFinishing ? <><Loader2 className="animate-spin" /> Salvando treino...</> : <><CheckCircle2 /> Finalizar treino</>}
            </button>
          </>
        )}

        {!sessionActive && !isTutorialDay && currentWorkout.exercises.length > 0 && (
          <details aria-label="Exercícios da ficha"><summary>Ver ficha · {completion.totalSets} séries</summary>
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-main">Exercícios</h2>
              <span className="text-sm text-muted">{completion.totalSets} séries</span>
            </div>
            <ol className="divide-y divide-border">
              {currentWorkout.exercises.map((exercise, index) => (
                <li key={index}>
                  <details className="solo-exercise-preview">
                    <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 py-2">
                      <span className="text-xs font-semibold tabular-nums text-muted">{String(index + 1).padStart(2, '0')}</span>
                      <span className="min-w-0 flex-1 break-words text-sm font-semibold">{exercise.name || 'Exercício sem nome'}</span>
                      <span className="text-sm font-semibold text-primary">{exercise.sets}</span>
                      <ChevronDown size={16} aria-hidden="true" className="text-muted" />
                    </summary>
                    <div className="space-y-2 pb-3 pl-6">
                      <ExercisePerformanceSummary performance={getExercisePerformance(history, exercise.name, exercise)} className="text-xs leading-relaxed" />
                      {exercise.note && <p className="text-sm text-muted">{exercise.note}</p>}
                      {exercise.alternatives?.length > 0 && <p className="text-xs text-muted">Alternativas · {exercise.alternatives.map(item => item?.name || item).join(', ')}</p>}
                      <button type="button" onClick={() => setGuideExercise(exercise.name)}
                        aria-label={`Ver como fazer ${exercise.name}`} className="touch-target inline-flex items-center gap-2 text-sm font-semibold text-primary">
                        <Dumbbell size={16} /> Como fazer
                      </button>
                    </div>
                  </details>
                </li>
              ))}
            </ol>
          </details>
        )}
        {!sessionActive && !isTutorialDay && experienceMode !== 'discreet' && (
          <details><summary>Missões do dia</summary><WorkoutQuestSummary userId={userId} questsOverride={previewQuests} /></details>
        )}

        {syncStatus === 'offline' && sessionActive && (
          <div className="flex items-center gap-3 rounded-xl border border-warning/40 bg-warning/10 p-3 text-sm text-muted">
            <CloudOff className="shrink-0 text-warning" /> Offline — alterações salvas neste dispositivo.
          </div>
        )}

        {errorMessage && (
          <div role="alert" className="flex items-start gap-3 rounded-xl border border-danger/50 bg-danger/10 p-4 text-sm text-main">
            <AlertTriangle className="shrink-0 text-danger" />
            <div><p className="font-bold">Não foi possível concluir a ação.</p><p className="mt-1 text-muted">{errorMessage}</p></div>
          </div>
        )}
      </main>

      {guideExercise && (
        <ExerciseGuide history={history} exerciseName={guideExercise} onClose={() => setGuideExercise(null)} />
      )}

      {isExerciseSearchOpen && (
        <ExerciseSearchModal
          onSelect={selectExerciseToAdd}
          onClose={() => setIsExerciseSearchOpen(false)}
        />
      )}

      {pendingExercise && createPortal(
        <div role="dialog" aria-modal="true" aria-labelledby="append-exercise-title" className="fixed inset-0 z-[1150] flex items-end justify-center bg-black/75 p-3 backdrop-blur-sm sm:items-center" onClick={() => !isAddingExercise && setPendingExercise('')}>
          <div className="w-full max-w-sm rounded-2xl border border-primary/40 bg-card p-5 shadow-2xl" onClick={(event) => event.stopPropagation()}>
            <h2 id="append-exercise-title" className="text-lg font-bold text-main">Adicionar à sessão atual?</h2>
            <p className="mt-2 text-sm text-muted"><strong className="text-main">{pendingExercise}</strong> será incluído ao final, sem alterar as séries já registradas.</p>
            <p className="mt-3 text-xs font-bold text-primary">Padrão seguro: adicionar apenas neste treino.</p>
            <label className="mt-4 flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border border-border bg-input/40 px-3 text-sm text-main">
              <input type="checkbox" checked={addExerciseToPlan} disabled={isAddingExercise || isFinishing} onChange={(event) => setAddExerciseToPlan(event.target.checked)} className="h-5 w-5 accent-primary" />
              <span><strong className="block">Adicionar também à ficha</strong><span className="text-xs text-muted">Desmarcado: vale apenas para este treino.</span></span>
            </label>
            <div className="mt-5 grid grid-cols-2 gap-3">
              <button type="button" disabled={isAddingExercise} onClick={() => setPendingExercise('')} className="touch-target rounded-xl border border-border font-bold text-main disabled:opacity-50">Cancelar</button>
              <button type="button" disabled={isAddingExercise || isFinishing} onClick={confirmExerciseAddition} className="touch-target rounded-xl bg-primary font-semibold text-on-primary disabled:opacity-50">{isAddingExercise ? 'Adicionando...' : 'Adicionar'}</button>
            </div>
          </div>
        </div>, document.body,
      )}

      {finishConfirmation && createPortal(
        <div role="dialog" aria-modal="true" aria-labelledby="finish-partial-title" className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/80 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-warning/50 bg-card p-6">
            <AlertTriangle className="mb-4 text-warning" size={32} />
            <h2 id="finish-partial-title" className="text-lg font-bold text-main">Ainda existem {finishConfirmation.incompleteSets} séries não concluídas.</h2>
            <p className="mt-3 text-sm leading-relaxed text-muted">Você pode voltar e completar o treino ou salvar esta sessão como parcial. Somente séries confirmadas contam para volume, XP e recordes.</p>
            <div className="mt-6 space-y-3">
              <button type="button" onClick={() => setFinishConfirmation(null)} className="touch-target w-full rounded-xl border border-primary font-semibold text-primary">Voltar ao treino</button>
              <button type="button" onClick={() => handleFinish(true)} className="touch-target flex w-full items-center justify-center gap-2 rounded-xl bg-warning font-semibold text-on-warning"><RotateCcw size={17} /> Finalizar mesmo assim</button>
            </div>
          </div>
        </div>, document.body,
      )}
    </>
  );
};

export default WorkoutView;
