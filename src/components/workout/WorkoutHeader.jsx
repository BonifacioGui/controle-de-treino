import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  Calendar,
  Pause,
  Play,
  Timer as TimerIcon,
  Trash2,
  X,
} from 'lucide-react';
import ScreenLock from './ScreenLock';
import CyberCalendar from '../dashboard/CyberCalendar';
import { formatLocalDate } from '../../utils/dateUtils';
import { formatTime } from '../../utils/workoutUtils';

const formatWorkoutDate = (dateKey) => {
  const label = formatLocalDate(dateKey, {
    weekday: 'short',
    day: '2-digit',
    month: 'long',
    year: undefined,
  });
  return label ? `${label.charAt(0).toUpperCase()}${label.slice(1)}` : '';
};

const WorkoutHeader = ({
  selectedDate,
  setSelectedDate,
  isCalendarOpen,
  setIsCalendarOpen,
  workoutTimer,
  onPauseResume,
  onAbandon,
  isTutorialDay,
  sessionActive,
}) => {
  const [isAbandonModalOpen, setIsAbandonModalOpen] = useState(false);

  const confirmAbandon = () => {
    onAbandon();
    setIsAbandonModalOpen(false);
  };

  return (
    <section className="relative z-10">
      <div className="relative z-10 space-y-2">
        {!sessionActive && <button
          type="button"
          onClick={() => setIsCalendarOpen(true)}
          disabled={sessionActive}
          aria-label={`Selecionar data. Data atual: ${formatLocalDate(selectedDate)}`}
          className="touch-target flex min-h-11 w-full items-center justify-between gap-3 rounded-xl text-left transition-colors hover:bg-primary/5 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <div className="min-w-0">
            <p className="sr-only">Data do treino</p>
            <p className="truncate text-lg font-bold text-main sm:text-base">
              {formatWorkoutDate(selectedDate)}
            </p>
          </div>
          <span className="flex h-10 w-10 shrink-0 items-center justify-center text-muted">
            <Calendar size={18} />
          </span>
        </button>}

        {sessionActive && !isTutorialDay && (
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <span className={`flex shrink-0 items-center justify-center ${workoutTimer.isRunning ? 'text-primary' : 'text-muted'}`}>
                <TimerIcon size={20} />
              </span>
              <div>
                <p className="sr-only">Duração</p>
                <p className="tabular-nums text-2xl font-bold text-main">{formatTime(workoutTimer.elapsed)}</p>
              </div>
            </div>
            <div className="flex gap-1">
              <ScreenLock running={workoutTimer.isRunning} />
              <button
                type="button"
                onClick={onPauseResume}
                aria-label={workoutTimer.isRunning ? 'Pausar treino' : 'Retomar treino'}
                className="touch-target flex h-11 w-11 items-center justify-center rounded-full bg-input text-main hover:text-primary"
              >
                {workoutTimer.isRunning ? <Pause size={20} fill="currentColor" /> : <Play size={20} fill="currentColor" />}
              </button>
              <button
                type="button"
                onClick={() => setIsAbandonModalOpen(true)}
                aria-label="Encerrar e descartar esta sessão"
                className="touch-target flex h-11 w-11 items-center justify-center rounded-full text-muted"
              >
                <Trash2 size={20} />
              </button>
            </div>
          </div>
        )}
      </div>

      {isCalendarOpen && typeof document !== 'undefined' && createPortal(
        <div role="dialog" aria-modal="true" aria-label="Calendário" className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/80 p-4 backdrop-blur-md" onClick={() => setIsCalendarOpen(false)}>
          <div className="relative flex justify-center" onClick={(event) => event.stopPropagation()}>
            <button type="button" onClick={() => setIsCalendarOpen(false)} aria-label="Fechar calendário" className="touch-target absolute -top-12 right-0 text-white"><X size={30} /></button>
            <CyberCalendar selectedDate={selectedDate} onSelect={setSelectedDate} onClose={() => setIsCalendarOpen(false)} />
          </div>
        </div>,
        document.body,
      )}

      {isAbandonModalOpen && typeof document !== 'undefined' && createPortal(
        <div role="dialog" aria-modal="true" aria-labelledby="abandon-title" className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/80 p-4 backdrop-blur-md">
          <div className="w-full max-w-sm rounded-3xl border border-danger/60 bg-card p-6 shadow-2xl">
            <AlertTriangle className="mb-4 text-danger" size={34} />
            <h2 id="abandon-title" className="text-xl font-bold text-main">Encerrar este treino?</h2>
            <p className="mt-3 text-sm leading-relaxed text-muted">As séries e o tempo desta sessão serão descartados deste dispositivo. O histórico já salvo não será alterado.</p>
            <div className="mt-6 space-y-3">
              <button type="button" onClick={() => setIsAbandonModalOpen(false)} className="touch-target w-full rounded-xl border border-primary font-semibold text-primary">Continuar treino</button>
              <button type="button" onClick={confirmAbandon} className="touch-target w-full rounded-xl bg-danger font-semibold text-on-danger">Encerrar e descartar</button>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </section>
  );
};

export default WorkoutHeader;
