import React, { useEffect, useState } from 'react';
import { getRestSecondsRemaining } from '../../utils/restTimerModel';

const RestTimer = ({ endTime, onAdjust, onSkip }) => {
  const [timeLeft, setTimeLeft] = useState(() => getRestSecondsRemaining(endTime));

  useEffect(() => {
    const update = () => {
      const next = getRestSecondsRemaining(endTime);
      setTimeLeft(next);
    };
    update();
    const interval = window.setInterval(update, 500);
    return () => window.clearInterval(interval);
  }, [endTime]);

  return (
    <aside aria-label="Temporizador de descanso" className="fixed bottom-[calc(0.75rem+env(safe-area-inset-bottom))] left-2 right-2 z-50 mx-auto max-w-md rounded-2xl border border-border bg-card p-2 shadow-xl">
      <div className="flex items-center justify-between gap-1">
        <div className="pl-1">
          <p className="text-xs font-bold text-muted">Descanso</p>
          <p role="timer" className="font-mono text-xl font-bold text-primary">{Math.floor(timeLeft / 60)}:{String(timeLeft % 60).padStart(2, '0')}</p>
        </div>
        {[-15, 15].map((seconds) => (
          <button key={seconds} type="button" onClick={() => onAdjust(seconds)} className="touch-target rounded-xl bg-input px-2 text-sm font-bold text-main">{seconds > 0 ? '+' : '−'}15 s</button>
        ))}
        <button type="button" onClick={onSkip} className="touch-target px-2 text-sm font-bold text-primary">Pular</button>
      </div>
    </aside>
  );
};

export default RestTimer;
