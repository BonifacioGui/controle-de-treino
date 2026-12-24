import React, { useEffect, useRef, useState } from 'react';
import { getRestSecondsRemaining } from '../../utils/restTimerModel';

const RestTimer = ({ endTime, duration = 90, onAdjust, onSkip }) => {
  const dockRef = useRef(null);
  useEffect(() => {
    const dock = dockRef.current;
    const shell = dock.closest('.solo-shell');
    if (!shell) return undefined;
    const measure = () => shell.style.setProperty('--rest-inset', `${dock.offsetHeight}px`);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(dock);
    return () => {
      observer.disconnect();
      shell.style.removeProperty('--rest-inset');
    };
  }, []);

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
    <aside ref={dockRef} aria-label="Temporizador de descanso" className="fixed inset-x-0 bottom-0 z-50 border-t border-border bg-card px-3 pt-2 pb-[calc(.5rem+env(safe-area-inset-bottom))]">
      <div className="absolute inset-x-0 top-0 h-0.5 bg-input">
        <div className="h-full bg-primary motion-safe:transition-[width]" style={{ width: `${100 * timeLeft / Math.max(timeLeft, duration, 1)}%` }} />
      </div>
      <div className="mx-auto flex max-w-md items-center justify-between gap-1">
        <div className="pl-1">
          <p className="text-xs font-bold text-muted">Descanso</p>
          <p role="timer" className="tabular-nums text-xl font-bold text-primary">{Math.floor(timeLeft / 60)}:{String(timeLeft % 60).padStart(2, '0')}</p>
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
