import React, { useEffect, useRef } from 'react';
import { Check, Lock } from 'lucide-react';
import { getWorkoutCardState, requestWorkoutSelection } from '../../utils/workoutSelectorModel';

const WorkoutSelector = ({ workoutData, activeDay, sessionActive, workoutStatuses = {}, onSelect }) => {
  const activeCardRef = useRef(null);
  const selectorRef = useRef(null);

  useEffect(() => {
    let resizeFrame;
    const revealActiveCard = (behavior = 'smooth') => {
      const card = activeCardRef.current;
      const selector = selectorRef.current;
      if (!card || !selector) return;
      const left = card.offsetLeft - ((selector.clientWidth - card.clientWidth) / 2);
      selector.scrollTo({ left: Math.max(0, left), behavior });
    };
    const frame = window.requestAnimationFrame(() => revealActiveCard());
    const onResize = () => {
      window.cancelAnimationFrame(resizeFrame);
      resizeFrame = window.requestAnimationFrame(() => revealActiveCard('auto'));
    };
    window.addEventListener('resize', onResize);
    return () => {
      window.cancelAnimationFrame(frame);
      window.cancelAnimationFrame(resizeFrame);
      window.removeEventListener('resize', onResize);
    };
  }, [activeDay]);

  return (
    <nav ref={selectorRef} aria-label="Treinos do plano" className="mb-1 flex scroll-px-4 gap-2 overflow-x-auto px-4 pb-1 scrollbar-hide">
      {Object.entries(workoutData || {}).map(([day, workout]) => {
        const status = workoutStatuses[day];
        const { isActive, locked } = getWorkoutCardState({ day, activeDay, sessionActive, status });
        const title = workout.title || `Treino ${day}`;
        const recovery = !isActive && !locked && !status?.completedOnDate && status?.recent;
        const hint = recovery
          ? `${title}, realizado há ${status.days} ${status.days === 1 ? 'dia' : 'dias'}. Confirme a recuperação para abrir.`
          : title;
        return (
          <button
            type="button"
            key={day}
            ref={isActive ? activeCardRef : null}
            onClick={() => requestWorkoutSelection({ day, status, isActive, locked, onSelect })}
            disabled={locked}
            aria-current={isActive ? 'page' : undefined}
            aria-label={locked ? `${title}, bloqueado enquanto outro treino está em andamento` : recovery ? `${day} · ${hint}` : `${day} · ${title}${isActive ? ', Selecionado' : ''}${status?.completedOnDate ? ', Feito' : ''}`} title={hint}
            data-workout-day={day}
            data-workout-state={isActive ? 'selected' : locked ? 'locked' : status?.completedOnDate ? 'completed' : recovery ? 'recovery' : 'available'}
            className={`touch-target flex flex-1 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-2 text-sm font-semibold transition-colors disabled:cursor-not-allowed ${isActive ? 'bg-primary/10 text-primary' : recovery ? 'bg-warning/10 text-warning ring-1 ring-inset ring-warning/40 hover:bg-warning/15' : 'text-muted hover:bg-card'}`}
          >
            {recovery && <Lock aria-hidden="true" size={15} strokeWidth={2.25} className="shrink-0" />}
            {day.length <= 3 ? `Treino ${day}` : day}
            {locked && <><Lock aria-hidden="true" size={14} /> Bloqueado</>}
            {!locked && status?.completedOnDate && <Check aria-hidden="true" size={16} className="text-success" />}
          </button>
        );
      })}
    </nav>
  );
};

export default WorkoutSelector;
