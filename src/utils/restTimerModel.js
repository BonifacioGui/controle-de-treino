export const getRestSecondsRemaining = (endTime, now = Date.now()) => Math.max(
  0,
  Math.ceil((Number(endTime) - now) / 1000),
);

export const REST_TIMER_STATUS = Object.freeze({
  idle: 'idle',
  active: 'active',
  finished: 'finished',
});

export const getIdleRestTimerState = () => ({
  active: false,
  status: REST_TIMER_STATUS.idle,
  timerId: null,
  duration: 90,
  endTime: null,
  finishedAt: null,
});

export const createRestTimerState = (duration = 90, now = Date.now()) => {
  const safeDuration = Math.max(0, Number(duration) || 0);
  return safeDuration > 0
    ? {
        active: true,
        status: REST_TIMER_STATUS.active,
        timerId: `rest-${now}-${safeDuration}`,
        duration: safeDuration,
        endTime: now + safeDuration * 1000,
        finishedAt: null,
      }
    : getIdleRestTimerState();
};

// Older saved timers have no source. Keep them running until they expire.
export function isRestSourceUndone(timer, progress) {
  const source = timer.source;
  return Boolean(timer.active && source && !progress[source.id]?.sets?.[source.index]?.completed);
}

export const restoreRestTimerState = (state, now = Date.now()) => {
  if (!state?.active) return getIdleRestTimerState();
  if (Number(state.endTime) <= now) {
    return {
      ...state,
      active: false,
      status: REST_TIMER_STATUS.finished,
      timerId: state.timerId || `rest-restored-${Number(state.endTime)}`,
      finishedAt: Number(state.endTime) || now,
      endTime: null,
    };
  }
  return {
    ...state,
    active: true,
    status: REST_TIMER_STATUS.active,
    timerId: state.timerId || `rest-restored-${Number(state.endTime)}`,
    finishedAt: null,
  };
};

export const finishRestTimerState = (state = getIdleRestTimerState(), now = Date.now()) => {
  const scheduledEndTime = Number(state.endTime);
  const canFinish = state.active === true
    && state.status !== REST_TIMER_STATUS.finished
    && scheduledEndTime <= now;
  if (!canFinish) return { didFinish: false, state };
  return {
    didFinish: true,
    state: {
      ...state,
      active: false,
      status: REST_TIMER_STATUS.finished,
      endTime: null,
      // Preserve when the countdown really ended so delayed tabs do not emit stale feedback.
      finishedAt: scheduledEndTime,
    },
  };
};

export const adjustRestTimerEndTime = (endTime, seconds, now = Date.now()) => Math.max(
  now,
  Math.max(now, Number(endTime) || now) + (Number(seconds) || 0) * 1000,
);

export const shouldStartRestTimer = ({ setCompleted, completion }) => Boolean(
  setCompleted && completion?.incompleteSets > 0,
);
