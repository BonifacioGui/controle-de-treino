import { readChanges, diagnose } from '../features/device';
import { changeGoal } from '../utils/doubleProgression';
import { draftStorage } from '../utils/draftStorage';
import { dataStatus, summarizeQueue, writeHistoryChecked } from '../utils/dataCenter';
import { projectRewards } from '../utils/rewardHistory';
import { renameExercise } from '../data/exerciseCatalog';
import { recoverSession, matchesSession, previousHistory, recordedAt, validateSession } from '../utils/sessionRules';
import { isValidSet } from '../utils/loadModel';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '../services/supabaseClient';
import { initialWorkoutData } from '../data/workoutData';
import { createRecoveredWorkoutPlan } from '../data/recoveredWorkoutPlan';
import { isPersonalPlanRecoveryUser } from '../config/appConfig';
import { calculateStats, calculateStreak } from '../utils/rpgSystem';
import { getUnlockedBadges } from '../utils/gameLogic';
import { getLocalDateKey, isSameLocalDay, normalizeLocalDateKey } from '../utils/dateUtils';
import {
  normalizeHistory,
  normalizeHistoryEntry,
  normalizeWorkoutSet,
  sortHistoryNewestFirst,
  isExtendedHistorySchemaError,
} from '../utils/historyModel';
import {
  getVisibleHistory,
  guardHistoryWrite,
  resolveDeleteTarget,
  retryDelay,
  HISTORY_SYNC_STATUS,
  isPendingHistoryEntry,
  mergeCloudAndLocalHistory,
  sessionFingerprint,
} from '../utils/historySync';
import { evaluatePerformance, earnedSessionXp } from '../utils/achievementRules';
import {
  canAutoSyncPlan,
  DEFAULT_PLAN_SYNC,
  markPlanDirty,
  markPlanSynced,
  normalizePlanSync,
  reconcileWorkoutPlan,
  resolvePlanConflict,
} from '../utils/planSync';
import {
  appendExerciseToWorkoutSnapshot,
  buildSessionExercises,
  calculateCompletedVolume,
  createSessionId,
  createSessionExercise,
  getSessionCompletion,
  getSessionProgress,
  createHistoryEdit,
  moveSessionExercise,
  matchesProgressKey,
  SESSION_STATUS,
} from '../utils/sessionModel';
import { createBossEncounter, updateBossEncounter } from '../utils/bossModel';
import {
  adjustRestTimerEndTime,
  createRestTimerState,
  finishRestTimerState,
  getIdleRestTimerState,
  isRestSourceUndone,
  REST_TIMER_STATUS,
  restoreRestTimerState,
  shouldStartRestTimer,
} from '../utils/restTimerModel';
import { dailyGoals } from '../utils/questSystem';
import { consistency } from '../features/identity';
import { scoreDay } from '../utils/dailyRewards';
import {
  migrateLegacyStorage,
  appendUserPlanBackup,
  getOrCreateDeviceId,
  readUserStoredJSON,
  readUserStoredText,
  removeUserStoredItem,
  STORAGE_KEYS,
  writeUserStoredJSON,
  writeUserStoredText,
} from '../utils/storage';
import { calculateSessionXp } from '../utils/xpModel';
import { classifyVolumeProgress, findPreviousComparableVolume } from '../utils/overloadModel';
import {
  addAlternativeToWorkout,
  getEffectiveExercise,
  hasRecordedExerciseData,
  resolveSubstitutionMetadata,
  updateWorkoutExerciseAlternatives,
} from '../utils/substitutionModel';
import {
  claimHapticAttempt,
  getHapticDelivery,
  HAPTIC_DELIVERY,
  HAPTIC_TYPES,
  isHapticRetryFresh,
  triggerHaptic,
} from '../utils/haptics';
import {
  getWorkoutDayAfterCompletion,
  resolveSelectedWorkoutDay,
} from '../utils/workoutSelection';
import { useWorkoutSession } from './useWorkoutSession';

const getInitialWorkout = (data) => Object.keys(data || {})[0] || 'A';
const normalizeWorkoutPlan = (plan) => {
  if (!plan || typeof plan !== 'object' || Array.isArray(plan)) return {};
  if (Object.keys(plan).length === 1 && plan['INÍCIO']) return {};
  return plan;
};
const normalizeBodyHistory = (entries) => Array.isArray(entries)
  ? entries.map((entry) => ({ ...entry, date: normalizeLocalDateKey(entry.date) })).filter((entry) => entry.date)
  : [];

const isPlanVersioningSchemaError = (error) => {
  const message = `${error?.message || ''} ${error?.details || ''} ${error?.hint || ''}`.toLowerCase();
  return error?.code === '42703'
    || error?.code === 'PGRST204'
    || message.includes('version_id')
    || message.includes('updated_by_device');
};

const isPlanConflictError = (error) => (
  error?.code === '40001' || String(error?.message || '').includes('PLAN_CONFLICT')
);

export const useWorkout = (userId, { hapticFeedback = true } = {}) => {
  const canRecoverPersonalPlan = isPersonalPlanRecoveryUser(userId);
  const {
    session,
    isHydrated: isSessionHydrated,
    workoutTimer,
    startSession,
    reopenSession,
    pauseSession,
    resumeSession,
    toggleWorkoutTimer,
    markFinishing,
    restoreAfterFailedFinish,
    completeSession,
    resetSession,
    acknowledgeRecovery,
    updateSessionNote,
    updateSessionSnapshot,
  } = useWorkoutSession(userId);
  const [hydratedUserId, setHydratedUserId] = useState(null);
  const [workoutData, setWorkoutDataState] = useState({});
  const [planSync, setPlanSync] = useState(DEFAULT_PLAN_SYNC);
  const [activeDay, setActiveDay] = useState('A');
  const [selectedDate, setSelectedDate] = useState(getLocalDateKey);
  const [sessionNote, setSessionNoteState] = useState('');
  const [weightInput, setWeightInput] = useState('');
  const [waistInput, setWaistInput] = useState('');
  const [view, setView] = useState('workout');
  const retryAttempt = useRef(0);
  const [lastSync, setLastSync] = useState(null);
  const [syncError, setSyncError] = useState('');
  const reportSyncError = useCallback((error) => {
    if (activeUserRef.current !== userId) return;
    diagnose(userId,'Sincronização');
    setSyncError(isExtendedHistorySchemaError(error) || isPlanVersioningSchemaError(error)
      ? 'O servidor precisa de atualização. Baixe um backup antes de sair.'
      : isPlanConflictError(error) || error?.code === 'PGRST116'
        ? 'Os dados mudaram em outro aparelho. Sincronize para conferir as versões.'
        : 'A nuvem não confirmou os dados. Verifique a conexão e tente novamente.');
    setSyncStatus(navigator.onLine ? 'error' : 'offline');
  }, [userId]);
  const [syncStatus, setSyncStatus] = useState(navigator.onLine ? 'synced' : 'offline');
  const [isCloudSyncReady, setIsCloudSyncReady] = useState(false);
  const [planSchemaReady, setPlanSchemaReady] = useState(true);
  const [lastSessionStats, setLastSessionStats] = useState({ duration: 0, volume: 0, xp: 0 });
  const syncInFlight = useRef(false);
  const activeUserRef = useRef(userId);
  activeUserRef.current = userId;

  const [progress, setProgress] = useState({});
  const [history, setHistory] = useState([]);
  const [bodyHistory, setBodyHistory] = useState([]);
  const [timerState, setTimerState] = useState(getIdleRestTimerState);
  const handledRestTimersRef = useRef(new Set());
  const pendingRestHapticRef = useRef(null);
  const attemptedRestHapticsRef = useRef(new Set());
  const hapticFeedbackRef = useRef(hapticFeedback);
  hapticFeedbackRef.current = hapticFeedback;
  const historyRef = useRef(history);
  historyRef.current = history;
  const progressRef = useRef(progress);
  progressRef.current = progress;
  const restoredSessionRef = useRef(null);
  const appendedExerciseOperationsRef = useRef(new Set());
  const isHydrated = Boolean(userId && hydratedUserId === userId && isSessionHydrated);
  const visibleHistory = useMemo(() => projectRewards(sortHistoryNewestFirst(getVisibleHistory(history))), [history]);
  const sessionActive = [SESSION_STATUS.active, SESSION_STATUS.paused, SESSION_STATUS.finishing]
    .includes(session.status);
  const activeWorkout = sessionActive
    ? (session.workoutSnapshot || workoutData[session.workoutName || activeDay])
    : workoutData[activeDay];
  const activeSessionProgress = useMemo(() => (
    sessionActive
      ? getSessionProgress(progress, session.dateKey || selectedDate, session.workoutName || activeDay)
      : {}
  ), [activeDay, progress, selectedDate, session.dateKey, session.workoutName, sessionActive]);
  const activeSessionExercises = useMemo(() => (
    sessionActive && activeWorkout
      ? buildSessionExercises(
          activeWorkout,
          progress,
          session.dateKey || selectedDate,
          session.workoutName || activeDay,
        )
      : []
  ), [activeDay, activeWorkout, progress, selectedDate, session.dateKey, session.workoutName, sessionActive]);
  const referenceHistory = useMemo(() => previousHistory(
    visibleHistory, sessionActive ? session.dateKey || selectedDate : selectedDate,
    sessionActive ? session.editTarget : null,
  ), [visibleHistory, sessionActive, session.dateKey, selectedDate, session.editTarget]);
  const bossHistory = useMemo(() => referenceHistory.filter(
    entry => entry.workoutName === (session.workoutName || activeDay),
  ), [referenceHistory, session.workoutName, activeDay]);
  const activeBossEncounter = useMemo(() => updateBossEncounter(
    session.bossEncounter,
    activeSessionExercises,
    session.bossEncounter?.metricType === 'relative_v3' ? referenceHistory : bossHistory,
    session.workoutName || activeDay,
  ), [activeDay, activeSessionExercises, bossHistory, referenceHistory, session.bossEncounter, session.workoutName]);

  useEffect(() => {
    appendedExerciseOperationsRef.current.clear();
  }, [session.sessionId]);

  const cancelPendingRestHaptic = useCallback(() => {
    const timerId = pendingRestHapticRef.current?.timerId;
    pendingRestHapticRef.current = null;
    if (timerId) claimHapticAttempt(attemptedRestHapticsRef.current, timerId);
  }, []);

  const deliverPendingRestHaptic = useCallback(() => {
    const pending = pendingRestHapticRef.current;
    const timerId = pending?.timerId;
    if (!timerId) return;
    if (attemptedRestHapticsRef.current.has(timerId) || !isHapticRetryFresh(pending)) {
      cancelPendingRestHaptic();
      return;
    }

    const delivery = getHapticDelivery({
      enabled: hapticFeedbackRef.current,
      visibilityState: document.visibilityState,
      hasBeenActive: navigator.userActivation?.hasBeenActive ?? true,
    });

    if (delivery === HAPTIC_DELIVERY.skip) {
      cancelPendingRestHaptic();
      return;
    }
    if (delivery !== HAPTIC_DELIVERY.now) return;

    const result = triggerHaptic(HAPTIC_TYPES.restComplete, { enabled: true });
    if (result.retryable) return;
    cancelPendingRestHaptic();
  }, [cancelPendingRestHaptic]);

  const setWorkoutData = useCallback((update) => {
    setWorkoutDataState((current) => (typeof update === 'function' ? update(current) : update));
    setPlanSync(markPlanDirty);
    setSyncStatus(navigator.onLine ? 'syncing' : 'offline');
  }, []);

  useEffect(() => {
    if (!isHydrated || !sessionActive) return;
    const progressChanged = JSON.stringify(session.progress || {}) !== JSON.stringify(activeSessionProgress);
    const bossChanged = JSON.stringify(session.bossEncounter || null) !== JSON.stringify(activeBossEncounter || null);
    if (!progressChanged && !bossChanged) return;
    updateSessionSnapshot({ progress: activeSessionProgress, bossEncounter: activeBossEncounter });
  }, [activeBossEncounter, activeSessionProgress, isHydrated, session.bossEncounter, session.progress, sessionActive, updateSessionSnapshot]);

  useEffect(() => {
    if (!userId) {
      setHydratedUserId(null);
      setWorkoutDataState({});
      setPlanSync(DEFAULT_PLAN_SYNC);
      setActiveDay('A');
      setProgress({});
      setHistory([]);
      setBodyHistory([]);
      setTimerState(getIdleRestTimerState());
      handledRestTimersRef.current.clear();
      pendingRestHapticRef.current = null;
      attemptedRestHapticsRef.current.clear();
      setLastSessionStats({ duration: 0, volume: 0, xp: 0 });
      setView('workout');
      setIsCloudSyncReady(false);
      setPlanSchemaReady(true);
      return;
    }

    setLastSync(readUserStoredText(userId, STORAGE_KEYS.lastSync, '') || null);
    setSyncError('');
    retryAttempt.current = 0;
    migrateLegacyStorage(userId);
    const plan = normalizeWorkoutPlan(readUserStoredJSON(
      userId,
      STORAGE_KEYS.workoutPlan,
      initialWorkoutData,
    ));
    const savedDay = readUserStoredText(userId, STORAGE_KEYS.activeDay, '');
    const savedTimer = readUserStoredJSON(userId, STORAGE_KEYS.restTimer, null);
    setWorkoutDataState(plan);
    setPlanSync(normalizePlanSync(readUserStoredJSON(userId, STORAGE_KEYS.planSync, DEFAULT_PLAN_SYNC)));
    setActiveDay(savedDay && plan[savedDay] ? savedDay : getInitialWorkout(plan));
    const savedHistory = normalizeHistory(readUserStoredJSON(userId, STORAGE_KEYS.history, []));
    const draft = recoverSession(readUserStoredJSON(userId, STORAGE_KEYS.activeSession, null), savedHistory);
    // Hydrate both views of the draft together, before the first autosave.
    const savedProgress = { ...readUserStoredJSON(userId, STORAGE_KEYS.progress, {}), ...draft?.progress };
    setProgress(savedProgress);
    progressRef.current = savedProgress;
    setHistory(savedHistory);
    setBodyHistory(normalizeBodyHistory(readUserStoredJSON(userId, STORAGE_KEYS.bodyHistory, [])));
    setTimerState(restoreRestTimerState(savedTimer));
    handledRestTimersRef.current.clear();
    pendingRestHapticRef.current = null;
    attemptedRestHapticsRef.current.clear();
    setSelectedDate(getLocalDateKey());
    setSessionNoteState('');
    setLastSessionStats({ duration: 0, volume: 0, xp: 0 });
    setView('workout');
    setIsCloudSyncReady(false);
    setPlanSchemaReady(true);
    setSyncStatus(navigator.onLine ? 'syncing' : 'offline');
    setHydratedUserId(userId);
  }, [userId]);

  useEffect(() => {
    if (!isHydrated || session.status === SESSION_STATUS.idle) return;
    if (session.workoutName) setActiveDay(session.workoutName);
    if (session.dateKey) setSelectedDate(session.dateKey);
    setSessionNoteState(session.note || '');
  }, [isHydrated, session.dateKey, session.note, session.status, session.workoutName]);

  useEffect(() => {
    if (!isHydrated || session.status === SESSION_STATUS.idle) return;
    const recoveryKey = `${userId}:${session.sessionId || session.dateKey}:${session.workoutName}`;
    if (restoredSessionRef.current === recoveryKey) return;
    restoredSessionRef.current = recoveryKey;
    if (session.progress && Object.keys(session.progress).length > 0) {
      setProgress((current) => {
        const next = { ...current, ...session.progress };
        progressRef.current = next;
        return next;
      });
    }
  }, [isHydrated, session.dateKey, session.progress, session.sessionId, session.status, session.workoutName, userId]);

  useEffect(() => {
    if (!isHydrated || !sessionActive) return;
    const workoutName = session.workoutName || activeDay;
    const workoutSnapshot = session.workoutSnapshot || workoutData[workoutName];
    if (!workoutSnapshot) return;
    const patch = {};
    const upgradedSessionId = session.sessionId || createSessionId();
    if (!session.sessionId) patch.sessionId = upgradedSessionId;
    if (!session.workoutName) patch.workoutName = workoutName;
    if (!session.workoutSnapshot) patch.workoutSnapshot = structuredClone(workoutSnapshot);
    if (!session.workoutTitle) patch.workoutTitle = workoutSnapshot.title || workoutName;
    if (!session.workoutFocus) patch.workoutFocus = workoutSnapshot.focus || '';
    if (!session.bossEncounter) {
      const bossEncounter = createBossEncounter({
        relative: true,
        sessionId: upgradedSessionId,
        dateKey: session.dateKey || selectedDate,
        workoutName,
        workout: workoutSnapshot,
        history: referenceHistory,
      });
      if (bossEncounter) patch.bossEncounter = bossEncounter;
    }
    if (Object.keys(patch).length > 0) updateSessionSnapshot(patch);
  }, [activeDay, isHydrated, selectedDate, session.bossEncounter, session.dateKey, session.sessionId, session.workoutFocus, session.workoutName, session.workoutSnapshot, session.workoutTitle, sessionActive, updateSessionSnapshot, referenceHistory, workoutData]);

  const setSessionNote = useCallback((note) => {
    setSessionNoteState(note);
    updateSessionNote(note);
  }, [updateSessionNote]);

  const queue = useMemo(() => summarizeQueue(history, planSync), [history, planSync]);
  const hasPendingChanges = import.meta.env.MODE !== 'beta' && Boolean(queue.plan || queue.workouts || queue.deletions);
  const displayStatus = import.meta.env.MODE === 'beta' ? 'local' : dataStatus(syncStatus, hasPendingChanges, planSchemaReady, planSync.conflict);
  useEffect(() => {
    if (!isHydrated || !isCloudSyncReady || displayStatus !== 'synced' || !navigator.onLine) return;
    const confirmed = new Date().toISOString();
    setLastSync(confirmed);
    writeUserStoredText(userId, STORAGE_KEYS.lastSync, confirmed);
  }, [displayStatus, isCloudSyncReady, isHydrated, userId]);
  const fetchCloudData = useCallback(async (signal = new AbortController().signal) => {
    if (import.meta.env.MODE === 'beta' || !isHydrated || !userId) return;
    try {
      setSyncStatus(navigator.onLine ? 'syncing' : 'offline');
      const [bodyResult, historyResult] = await Promise.all([
        supabase.from('body_stats').select('*').eq('user_id', userId).order('date', { ascending: false }),
        readChanges(supabase,userId,signal),
      ]);
      if (activeUserRef.current !== userId) return;
      if (bodyResult.error) throw bodyResult.error;
      if (signal.aborted) return;

      let schemaReady = true;
      let planResult = await supabase
        .from('workout_plans')
        .select('plan_data, version_id, revision, updated_at, updated_by_device')
        .eq('user_id', userId)
        .limit(1);
      if (planResult.error && isPlanVersioningSchemaError(planResult.error)) {
        schemaReady = false;
        planResult = await supabase
          .from('workout_plans')
          .select('plan_data')
          .eq('user_id', userId)
          .limit(1);
      }
      if (signal.aborted || activeUserRef.current !== userId) return;
      if (planResult.error) throw planResult.error;
      setPlanSchemaReady(schemaReady);

      if (bodyResult.data) {
        setBodyHistory(normalizeBodyHistory(bodyResult.data));
      }

      const cloudHistory = normalizeHistory(historyResult);
      setHistory((current) => mergeCloudAndLocalHistory(cloudHistory, current));

      const planRow = planResult.data?.[0];
      const parsedRemotePlan = planRow?.plan_data
        ? normalizeWorkoutPlan(typeof planRow.plan_data === 'string'
          ? JSON.parse(planRow.plan_data)
          : planRow.plan_data)
        : null;
      const remotePlan = parsedRemotePlan ? {
        planData: parsedRemotePlan,
        versionId: planRow.version_id || null,
        revision: planRow.revision || 0,
        updatedAt: planRow.updated_at || null,
        updatedByDevice: planRow.updated_by_device || null,
      } : null;
      if (remotePlan) {
        appendUserPlanBackup(userId, remotePlan.planData, {
          source: 'cloud',
          versionId: remotePlan.versionId,
          revision: remotePlan.revision,
          updatedAt: remotePlan.updatedAt,
        });
      }

      const reconciliation = reconcileWorkoutPlan({
        localPlan: Object.keys(workoutData).length > 0 ? workoutData : null,
        syncState: planSync,
        remote: remotePlan,
        schemaReady,
      });
      setPlanSync(reconciliation.sync);

      if (reconciliation.action === 'remote' && reconciliation.plan) {
        setWorkoutDataState(reconciliation.plan);
        const latestSession = cloudHistory[0];
        setActiveDay((current) => resolveSelectedWorkoutDay({
          plan: reconciliation.plan,
          currentDay: current,
          sessionStatus: session.status,
          sessionWorkoutName: session.workoutName,
          latestSession,
        }));
        if (session.status !== SESSION_STATUS.idle && session.dateKey) setSelectedDate(session.dateKey);
      }
      if (!schemaReady) setSyncStatus('migration-required');
      else if (reconciliation.action === 'conflict') setSyncStatus('conflict');
      else if (reconciliation.action === 'upload') setSyncStatus('syncing');
      else setSyncStatus('synced');
      setIsCloudSyncReady(true);
    } catch (error) {
      if (!signal.aborted) reportSyncError(error);
    }
  }, [isHydrated, reportSyncError, planSync, session.dateKey, session.status, session.workoutName, userId, workoutData]);

  const shouldReadCloud = import.meta.env.MODE !== 'beta' && isHydrated && !isCloudSyncReady && syncStatus !== 'error' && syncStatus !== 'offline';
  useEffect(() => {
    if (!shouldReadCloud || !navigator.onLine) return;
    const controller = new AbortController();
    fetchCloudData(controller.signal);
    return () => controller.abort();
  }, [fetchCloudData, shouldReadCloud]);

  useEffect(() => {
    if ((syncStatus === 'synced' && !hasPendingChanges) || syncStatus === 'offline') retryAttempt.current = 0;
    if (syncStatus !== 'error' || !isHydrated || !navigator.onLine) return;
    const delay = retryDelay(retryAttempt.current);
    if (delay === null) return;
    const id = window.setTimeout(() => {
      retryAttempt.current++;
      setIsCloudSyncReady(false);
      setSyncStatus('syncing');
    }, delay);
    return () => window.clearTimeout(id);
  }, [hasPendingChanges, isHydrated, syncStatus, userId]);

  // Do not serialize years of sessions on every keystroke in a set.
  useEffect(() => {
    if (isHydrated) writeUserStoredJSON(userId, STORAGE_KEYS.history, history);
  }, [history, isHydrated, userId]);

  useEffect(() => {
    if (!isHydrated) return;
    writeUserStoredJSON(userId, STORAGE_KEYS.workoutPlan, workoutData);
    writeUserStoredJSON(userId, STORAGE_KEYS.planSync, planSync);
    writeUserStoredJSON(userId, STORAGE_KEYS.bodyHistory, bodyHistory);
    writeUserStoredText(userId, STORAGE_KEYS.activeDay, activeDay);
  }, [activeDay, bodyHistory, isHydrated, planSync, userId, workoutData]);

  useEffect(() => {
    if (isHydrated) writeUserStoredJSON(userId, STORAGE_KEYS.progress, progress, draftStorage());
  }, [isHydrated, progress, userId]);

  useEffect(() => {
    if (!isHydrated) return;
    if (timerState.active) writeUserStoredJSON(userId, STORAGE_KEYS.restTimer, timerState, draftStorage());
    else removeUserStoredItem(userId, STORAGE_KEYS.restTimer, draftStorage());
  }, [isHydrated, timerState, userId]);

  useEffect(() => {
    document.addEventListener('visibilitychange', deliverPendingRestHaptic);
    document.addEventListener('pointerup', deliverPendingRestHaptic, { passive: true });
    document.addEventListener('keydown', deliverPendingRestHaptic);
    document.addEventListener('click', deliverPendingRestHaptic);
    return () => {
      document.removeEventListener('visibilitychange', deliverPendingRestHaptic);
      document.removeEventListener('pointerup', deliverPendingRestHaptic);
      document.removeEventListener('keydown', deliverPendingRestHaptic);
      document.removeEventListener('click', deliverPendingRestHaptic);
    };
  }, [deliverPendingRestHaptic]);

  useEffect(() => {
    if (!hapticFeedback) cancelPendingRestHaptic();
  }, [cancelPendingRestHaptic, hapticFeedback]);

  useEffect(() => {
    const timerId = timerState.timerId;
    if (!isHydrated
      || timerState.status !== REST_TIMER_STATUS.finished
      || !timerId
      || attemptedRestHapticsRef.current.has(timerId)) return;

    pendingRestHapticRef.current = {
      timerId,
      finishedAt: Number(timerState.finishedAt) || Date.now(),
    };
    deliverPendingRestHaptic();
  }, [deliverPendingRestHaptic, isHydrated, timerState.finishedAt, timerState.status, timerState.timerId]);

  useEffect(() => {
    if (!timerState.active || !timerState.endTime || !timerState.timerId) return undefined;
    const timerId = timerState.timerId;
    const finishIfExpired = () => {
      if (handledRestTimersRef.current.has(timerId)) return;
      setTimerState((current) => {
        if (current.timerId !== timerId) return current;
        const transition = finishRestTimerState(current);
        if (!transition.didFinish) return current;
        handledRestTimersRef.current.add(timerId);
        return transition.state;
      });
    };
    const delay = Math.max(0, Number(timerState.endTime) - Date.now());
    const timeout = window.setTimeout(finishIfExpired, delay);
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') finishIfExpired();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.clearTimeout(timeout);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [timerState.active, timerState.endTime, timerState.timerId]);

  const syncPendingWorkoutPlan = useCallback(async () => {
    if (activeUserRef.current !== userId || !planSchemaReady || !canAutoSyncPlan(planSync)) return;
    const revision = planSync.revision;
    const planSnapshot = workoutData;
    const { data, error } = await supabase.rpc('save_workout_plan', {
      p_plan_data: planSnapshot,
      p_expected_version_id: planSync.baseVersionId,
      p_device_id: getOrCreateDeviceId(),
      p_source: planSync.pendingSource || 'user-edit',
    });
    if (activeUserRef.current !== userId) return;
    if (error) {
      if (isPlanConflictError(error)) setIsCloudSyncReady(false);
      throw error;
    }
    const saved = Array.isArray(data) ? data[0] : data;
    if (!saved?.version_id || !(Number(saved.revision) > 0)) throw new Error('Ficha sem confirmação.');
    setPlanSync((current) => markPlanSynced(current, revision, {
      versionId: saved?.version_id,
      revision: saved?.revision,
      updatedAt: saved?.updated_at,
    }, planSync.baseVersionId));
    appendUserPlanBackup(userId, planSnapshot, {
      source: 'cloud-synced',
      versionId: saved?.version_id,
      revision: saved?.revision,
      updatedAt: saved?.updated_at,
    });
  }, [planSchemaReady, planSync, userId, workoutData]);

  const syncPendingHistory = useCallback(async () => {
    const pending = history.filter(isPendingHistoryEntry);
    for (const entry of pending) {
      if (activeUserRef.current !== userId) return;
      if (entry.syncStatus === HISTORY_SYNC_STATUS.delete) {
        if (entry.id) {
          const { error, data } = await guardHistoryWrite(supabase
            .from('workout_history')
            .delete()
            .eq('id', entry.id)
            .eq('user_id', userId), entry).select('id');
          if (error) throw error;
          if (entry.baseRevisionToken && !data?.length) {
            const check = await supabase.from('workout_history').select('id')
              .eq('id', entry.id).eq('user_id', userId).maybeSingle();
            if (check.error || check.data) throw new Error('A sessão foi alterada em outro dispositivo.');
          }
        } else {
          const { data: possibleMatches, error: queryError } = await supabase
            .from('workout_history')
            .select('*')
            .eq('user_id', userId)
            .eq('workout_date', entry.dateKey)
            .eq('workout_name', entry.workoutName);
          if (queryError) throw queryError;
          if (activeUserRef.current !== userId) return;
          const target = resolveDeleteTarget(entry, possibleMatches);
          if (target) {
            const { error, data } = await guardHistoryWrite(supabase
              .from('workout_history').delete()
              .eq('id', target.id).eq('user_id', userId), target).select('id');
            if (error) throw error;
            if (!data?.length) throw new Error('A sessão mudou durante a exclusão.');
          }
        }
        if (activeUserRef.current !== userId) return;
        setHistory((current) => current.filter((item) => item.localId !== entry.localId));
        continue;
      }

      let syncedEntry;
      if (entry.syncStatus === HISTORY_SYNC_STATUS.update && entry.id) {
        const { data, error } = await writeHistoryChecked(
          (row) => guardHistoryWrite(supabase
            .from('workout_history')
            .update(row)
            .eq('id', entry.id)
            .eq('user_id', userId), entry)
            .select()
            .single(),
          entry,
          userId,
        );
        if (error) throw error;
        if (activeUserRef.current !== userId) return;
        syncedEntry = normalizeHistoryEntry(data);
      } else {
        const { data: possibleMatches, error: queryError } = await supabase
          .from('workout_history')
          .select('*')
          .eq('user_id', userId)
          .eq('workout_date', entry.dateKey)
          .eq('workout_name', entry.workoutName);
        if (queryError) throw queryError;
        const existing = normalizeHistory(possibleMatches || [])
          .find((candidate) => sessionFingerprint(candidate) === sessionFingerprint(entry));
        if (activeUserRef.current !== userId) return;
        if (existing && entry.sessionId && entry.localRevision > 1) {
          setHistory(current => current.map(item => item.localId !== entry.localId ? item : {
            ...item, id: existing.id,
            syncStatus: item.syncStatus === HISTORY_SYNC_STATUS.delete ? item.syncStatus : HISTORY_SYNC_STATUS.update,
          }));
          continue;
        }
        syncedEntry = existing;
        if (!syncedEntry) {
          const { data, error } = await writeHistoryChecked(
            (row) => supabase.from('workout_history').insert([row]).select().single(),
            entry,
            userId,
          );
          if (error) throw error;
          if (activeUserRef.current !== userId) return;
          syncedEntry = normalizeHistoryEntry(data);
        }
      }

      if (activeUserRef.current !== userId) return;
      // Only explicit pending-delete entries authorize a remote deletion.
      if (!historyRef.current.some(item => item.localId === entry.localId)) continue;
      setHistory((current) => current.map((item) => {
        if (item.localId !== entry.localId) return item;
        if (item.syncStatus === HISTORY_SYNC_STATUS.delete) {
          return { ...item, id: syncedEntry.id, baseRevisionToken: syncedEntry.reportSnapshot?.revisionToken };
        }
        if (item.localRevision !== entry.localRevision) {
          return {
            ...item,
            baseRevisionToken: syncedEntry.reportSnapshot?.revisionToken,
            id: syncedEntry.id,
            syncStatus: HISTORY_SYNC_STATUS.update,
          };
        }
        return {
          ...syncedEntry,
          localId: entry.localId,
          partial: entry.partial,
          earnedXp: entry.earnedXp,
          sessionId: entry.sessionId,
          workoutTitle: entry.workoutTitle,
          workoutFocus: entry.workoutFocus,
          bossEncounter: entry.bossEncounter,
          reportSnapshot: entry.reportSnapshot,
          localRevision: entry.localRevision,
          syncStatus: HISTORY_SYNC_STATUS.synced,
        };
      }));
    }
  }, [history, userId]);

  const hasAutoSyncChanges = (planSchemaReady && canAutoSyncPlan(planSync)) || history.some(isPendingHistoryEntry);
  const refreshCloud = useCallback(() => {
    if (!isHydrated || !navigator.onLine || syncInFlight.current) return;
    retryAttempt.current = 0;
    setIsCloudSyncReady(false);
    setSyncStatus('syncing');
  }, [isHydrated]);

  const syncPendingChanges = useCallback(async () => {
    if (syncStatus === 'error' && navigator.onLine && !syncInFlight.current) {
      retryAttempt.current = 0;
      setIsCloudSyncReady(false);
      setSyncStatus('syncing');
      return;
    }
    if (!isCloudSyncReady || !isHydrated || !userId || !navigator.onLine || syncInFlight.current) return;
    if (!canAutoSyncPlan(planSync) && !history.some(isPendingHistoryEntry)) {
      if (!planSchemaReady) setSyncStatus('migration-required');
      else if (planSync.conflict) setSyncStatus('conflict');
      else setSyncStatus('synced');
      return;
    }

    syncInFlight.current = true;
    setSyncStatus('syncing');
    try {
      await syncPendingHistory();
      await syncPendingWorkoutPlan();
      if (activeUserRef.current === userId) setSyncStatus('synced');
    } catch (error) {
      reportSyncError(error);
    } finally {
      syncInFlight.current = false;
      if (activeUserRef.current !== userId) setIsCloudSyncReady(false);
    }
  }, [syncStatus, reportSyncError, history, isCloudSyncReady, isHydrated, planSchemaReady, planSync, syncPendingHistory, syncPendingWorkoutPlan, userId]);

  useEffect(() => {
    const onOnline = () => {
      setSyncStatus('syncing');
      setIsCloudSyncReady(false);
    };
    const onOffline = () => setSyncStatus('offline');
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  useEffect(() => {
    if (hasAutoSyncChanges && navigator.onLine && syncStatus !== 'error') {
      syncPendingChanges();
    }
  }, [hasAutoSyncChanges, syncPendingChanges, syncStatus]);

  const streak = useMemo(() => calculateStreak(visibleHistory), [visibleHistory]);
  const globalRPG = useMemo(() => calculateStats(visibleHistory), [visibleHistory]);

  const updateSetData = useCallback((id, index, field, value, draft) => {
    setProgress((currentProgress) => {
      const exerciseProgress = currentProgress[id] || { sets: [] };
      const sets = [...(exerciseProgress.sets || [])];
      while (sets.length <= index) sets.push(normalizeWorkoutSet());
      sets[index] = { ...sets[index], ...draft, [field]: value };
      const indexInPlan = Number(id.split('-').at(-1));
      const exercise = activeWorkout?.exercises?.[indexInPlan];
      if (sets[index].completed && exercise && !isValidSet(sets[index], getEffectiveExercise(exercise, exerciseProgress))) {
        sets[index] = { ...sets[index], completed: false, finishedAt: null };
      }
      const next = { ...currentProgress, [id]: { ...exerciseProgress, goalDraft: undefined, sets } };
      progressRef.current = next;
      return next;
    });
  }, [activeWorkout]);

  const closeRestTimer = useCallback(() => {
    cancelPendingRestHaptic();
    setTimerState(getIdleRestTimerState());
  }, [cancelPendingRestHaptic]);

  useEffect(() => {
    if (isHydrated && isRestSourceUndone(timerState, progress)) closeRestTimer();
  }, [isHydrated, timerState, progress, closeRestTimer]);

  const startRestTimer = useCallback((duration, source) => {
    cancelPendingRestHaptic();
    setTimerState({ ...createRestTimerState(duration), source });
  }, [cancelPendingRestHaptic]);

  const toggleSetComplete = useCallback((id, setIndex, restSeconds = 90, draft) => {
    const currentProgress = progressRef.current;
    const exerciseProgress = currentProgress[id] || { sets: [] };
    const sets = [...(exerciseProgress.sets || [])];
    while (sets.length <= setIndex) sets.push(normalizeWorkoutSet());
    const completed = sets[setIndex]?.completed !== true;
    sets[setIndex] = {
      ...normalizeWorkoutSet(draft ?? sets[setIndex]),
      completed,
      finishedAt: completed ? Date.now() : null,
    };
    const nextProgress = {
      ...currentProgress,
      [id]: { ...exerciseProgress, goalDraft: undefined, skipped: false, sets },
    };
    if (sessionActive && userId) {
      const snapshot = getSessionProgress(nextProgress, session.dateKey || selectedDate, session.workoutName || activeDay);
      writeUserStoredJSON(userId, STORAGE_KEYS.activeSession, {
        ...session, progress: snapshot, recovered: false, updatedAt: Date.now(),
      }, draftStorage());
      updateSessionSnapshot({ progress: snapshot });
    }
    writeUserStoredJSON(userId, STORAGE_KEYS.progress, nextProgress, draftStorage());
    progressRef.current = nextProgress;
    setProgress(nextProgress);

    if (completed) {
      const workoutName = session.workoutName || activeDay;
      const dateKey = session.dateKey || selectedDate;
      const workout = session.workoutSnapshot || workoutData[workoutName];
      const completion = getSessionCompletion(workout, nextProgress, dateKey, workoutName);
      if (shouldStartRestTimer({ setCompleted: true, completion })) startRestTimer(restSeconds, { id, index: setIndex });
      else closeRestTimer();
      triggerHaptic(HAPTIC_TYPES.setComplete, { enabled: hapticFeedback });
    }
  }, [activeDay, closeRestTimer, hapticFeedback, selectedDate, session, sessionActive, startRestTimer, updateSessionSnapshot, userId, workoutData]);

  const beginSession = useCallback(() => {
    const workout = workoutData[activeDay];
    if (!workout) return;
    const sessionId = createSessionId();
    const sessionProgress = getSessionProgress(progressRef.current, selectedDate, activeDay);
    const bossEncounter = createBossEncounter({
      relative: true,
      sessionId,
      dateKey: selectedDate,
      workoutName: activeDay,
      workout,
      history: referenceHistory,
    });
    startSession({
      sessionId,
      workoutName: activeDay,
      dateKey: selectedDate,
      workoutSnapshot: workout,
      progress: sessionProgress,
      bossEncounter,
    });
    setSessionNoteState('');
  }, [activeDay, selectedDate, startSession, referenceHistory, workoutData]);

  const finishWorkout = useCallback(async ({ allowPartial = false } = {}) => {
    const safeDay = session.workoutName || (workoutData[activeDay] ? activeDay : Object.keys(workoutData)[0]);
    const workout = session.workoutSnapshot || workoutData[safeDay];
    if (!workout) throw new Error('O treino selecionado não existe mais no plano.');
    const sessionDateKey = session.dateKey || selectedDate;
    const completion = getSessionCompletion(workout, progress, sessionDateKey, safeDay);
    if (completion.completedSets === 0) {
      throw new Error('Conclua ao menos uma série antes de finalizar o treino.');
    }
    if (completion.incompleteSets > 0 && !allowPartial) {
      return { requiresConfirmation: true, completion };
    }

    const exercises = buildSessionExercises(workout, progress, sessionDateKey, safeDay)
      .map((exercise) => ({
        ...exercise,
        sets: exercise.sets.map(normalizeWorkoutSet),
      }));
    const totalVolume = exercises.reduce(
      (sum, exercise) => sum + calculateCompletedVolume(exercise.sets, exercise),
      0,
    );
    const durationSeconds = Math.max(1, workoutTimer.elapsed);
    const editTarget = session.editTarget;
    validateSession(exercises);
    const existingEntry = editTarget && visibleHistory.find(entry => matchesSession(entry, editTarget));
    if (editTarget?.revisionToken && existingEntry?.reportSnapshot?.revisionToken !== editTarget.revisionToken) {
      throw new Error('A sessão mudou durante a edição. Reabra o registro atualizado.');
    }
    if (!editTarget && session.sessionId && historyRef.current.some(entry => entry.sessionId === session.sessionId)) {
      throw new Error('Esta sessão já foi registrada. Confira o histórico.');
    }
    if (editTarget && !existingEntry) throw new Error('A sessão original não está mais disponível. Confira o histórico.');
    markFinishing();
    const historyForMetrics = previousHistory(visibleHistory, sessionDateKey, editTarget);
    const previousSessions = historyForMetrics.filter(entry => entry.workoutName === safeDay);
    const previousVolume = findPreviousComparableVolume(previousSessions.filter(entry => !entry.partial));
    const overloadStatus = classifyVolumeProgress({ currentVolume: totalVolume, previousVolume });

    const score = evaluatePerformance(exercises, historyForMetrics);
    const { records } = score;
    const prsBroken = records.length;
    const exercisesSwapped = exercises
      .filter(exercise => exercise.name !== exercise.plannedName).length;
    const partial = completion.incompleteSets > 0 || completion.skippedExercises > 0;
    const scoringVersion = existingEntry ? existingEntry.reportSnapshot?.scoringVersion || 2 : 5;
    const priorDays = consistency(historyForMetrics,sessionDateKey);
    const dailyGoal = existingEntry ? existingEntry.reportSnapshot?.dailyGoal
      : isSameLocalDay(sessionDateKey, getLocalDateKey()) ? dailyGoals(sessionDateKey, workout, historyForMetrics) : null;
    const priorDayState = historyForMetrics.find(row =>
      row.dateKey === sessionDateKey && row.reportSnapshot?.dailyState)?.reportSnapshot.dailyState;
    const daily = [4,5].includes(scoringVersion) ? scoreDay(score, {
      note: sessionNote, partial,
      reportSnapshot: { scoringVersion, priorDays, dailyGoal, totalSets: completion.totalSets, completedSets: completion.completedSets },
    }, priorDayState) : null;
    const bonusXp = daily?.bonusXp ?? existingEntry?.bonusXp ?? 0;
    const xpGained = daily?.earnedXp ?? (scoringVersion === 3 ? earnedSessionXp(score, bonusXp) : calculateSessionXp({
      totalVolume, bonusXp, overloadStatus,
    }));
    const statsBefore = calculateStats(visibleHistory);
    const badgesBefore = new Set(getUnlockedBadges(visibleHistory).filter((badge) => badge.unlocked).map((badge) => badge.id));
    const bossEncounter = updateBossEncounter(
      session.bossEncounter,
      exercises,
      session.bossEncounter?.metricType === 'relative_v3' ? historyForMetrics : previousSessions,
      safeDay,
    );
    const workoutDayAfterCompletion = getWorkoutDayAfterCompletion({
      plan: workoutData,
      completedDay: safeDay,
      isHistoryEdit: Boolean(editTarget),
      previousDay: editTarget?.previousWorkoutName,
    });
    const nextWorkout = !editTarget && workoutDayAfterCompletion
      ? {
          day: workoutDayAfterCompletion,
          title: workoutData[workoutDayAfterCompletion]?.title || `Treino ${workoutDayAfterCompletion}`,
          focus: workoutData[workoutDayAfterCompletion]?.focus || '',
        }
      : null;
    const reportSnapshot = {
      version: 2,
      scoringVersion, priorDays,
      ...(daily && { dailyGoal, totalSets: completion.totalSets, claimedQuests: daily.claimedQuests }),
      revisionToken: createSessionId(),
      records,
      recordNames: records.map(record => record.name),
      recordedAt: existingEntry ? recordedAt(existingEntry) : Date.now(),
      sessionId: session.sessionId || createSessionId(),
      dateKey: sessionDateKey,
      workoutName: safeDay,
      workoutTitle: session.workoutTitle || workout.title || safeDay,
      workoutFocus: session.workoutFocus || workout.focus || '',
      duration: durationSeconds,
      volume: totalVolume,
      completedSets: completion.completedSets,
      earnedXp: xpGained,
      prsBroken,
      overloadStatus,
      partial,
      bossEncounter,
      nextWorkout,
    };

    let localEntry = normalizeHistoryEntry({
      id: existingEntry?.id || null,
      localId: existingEntry?.localId,
      baseRevisionToken: existingEntry?.baseRevisionToken ?? existingEntry?.reportSnapshot?.revisionToken,
      sessionId: reportSnapshot.sessionId,
      dateKey: sessionDateKey,
      workoutName: safeDay,
      workoutTitle: reportSnapshot.workoutTitle,
      workoutFocus: reportSnapshot.workoutFocus,
      note: sessionNote,
      exercises,
      totalVolume,
      bonusXp,
      duration: durationSeconds,
      hasNote: Boolean(sessionNote.trim()),
      exercisesSwapped,
      prsBroken,
      overloadStatus,
      partial,
      earnedXp: xpGained,
      bossEncounter,
      reportSnapshot,
      localRevision: (existingEntry?.localRevision || 0) + 1,
      syncStatus: existingEntry?.id ? HISTORY_SYNC_STATUS.update : HISTORY_SYNC_STATUS.create,
    });
    const localHistory = sortHistoryNewestFirst(existingEntry
      ? history.map((entry) => entry.localId === existingEntry.localId ? localEntry : entry)
      : [localEntry, ...history]);

    try {
      writeUserStoredJSON(userId, STORAGE_KEYS.history, localHistory);
    } catch {
      throw new Error('Não foi possível salvar no aparelho. Libere espaço e tente novamente antes de fechar o treino.');
    }
    historyRef.current = localHistory;
    setHistory(localHistory);
    setLastSessionStats({
      duration: Math.max(1, Math.floor(durationSeconds / 60)),
      volume: totalVolume,
      xp: xpGained,
    });
    const currentPrefix = `${sessionDateKey}-${safeDay}-`;
    setProgress((current) => Object.fromEntries(
      Object.entries(current).filter(([key]) => !matchesProgressKey(key, currentPrefix)),
    ));
    progressRef.current = Object.fromEntries(
      Object.entries(progressRef.current).filter(([key]) => !matchesProgressKey(key, currentPrefix)),
    );
    setSessionNoteState('');
    closeRestTimer();
    completeSession();
    if (editTarget) setSelectedDate(editTarget.previousDate || getLocalDateKey());
    if (workoutDayAfterCompletion) {
      setActiveDay(workoutDayAfterCompletion);
      writeUserStoredText(userId, STORAGE_KEYS.activeDay, workoutDayAfterCompletion);
    }

    let savedToCloud = false;
    if (userId && isCloudSyncReady && navigator.onLine && !syncInFlight.current) {
      syncInFlight.current = true;
      const submittedRevision = localEntry.localRevision;
      try {
        setSyncStatus('syncing');
        const { data, error } = await writeHistoryChecked(
          (row) => localEntry.id
            ? guardHistoryWrite(supabase
                .from('workout_history')
                .update(row)
                .eq('id', localEntry.id)
                .eq('user_id', userId), localEntry)
                .select()
                .single()
            : supabase.from('workout_history').insert([row]).select().single(),
          localEntry,
          userId,
        );
        if (error) throw error;
        const synced = {
          ...normalizeHistoryEntry(data),
          localId: localEntry.localId,
          partial: localEntry.partial,
          earnedXp: localEntry.earnedXp,
          sessionId: localEntry.sessionId,
          workoutTitle: localEntry.workoutTitle,
          workoutFocus: localEntry.workoutFocus,
          bossEncounter: localEntry.bossEncounter,
          reportSnapshot: localEntry.reportSnapshot,
          localRevision: localEntry.localRevision,
          syncStatus: HISTORY_SYNC_STATUS.synced,
        };
        localEntry = synced;
        savedToCloud = true;
        if (activeUserRef.current === userId) {
          setHistory((current) => current.map((entry) => {
            if (entry.localId !== synced.localId) return entry;
            if (entry.syncStatus === HISTORY_SYNC_STATUS.delete) {
              return { ...entry, id: synced.id, baseRevisionToken: synced.reportSnapshot?.revisionToken };
            }
            if (entry.localRevision !== submittedRevision) {
              return {
                ...entry,
                baseRevisionToken: synced.reportSnapshot?.revisionToken,
                id: synced.id,
                syncStatus: HISTORY_SYNC_STATUS.update,
              };
            }
            return synced;
          }));
          setSyncStatus('synced');
        }
      } catch (error) {
        reportSyncError(error);
      } finally {
        syncInFlight.current = false;
      }
    } else if (!navigator.onLine) {
      setSyncStatus('offline');
    }

    const finalHistory = sortHistoryNewestFirst(existingEntry
      ? visibleHistory.map((entry) => entry.localId === existingEntry.localId ? localEntry : entry)
      : [localEntry, ...visibleHistory]);
    const projectedHistory = projectRewards(finalHistory);
    const statsAfter = calculateStats(projectedHistory);
    const newBadges = getUnlockedBadges(projectedHistory)
      .filter((badge) => badge.unlocked && !badgesBefore.has(badge.id));

    return {
      requiresConfirmation: false,
      savedLocally: true,
      savedToCloud,
      syncStatus: savedToCloud ? 'synced' : 'pending',
      subiuDeNivel: (statsAfter.level || 1) > (statsBefore.level || 1),
      sessionXp: xpGained,
      sessionVolume: totalVolume,
      sessionDuration: Math.max(1, Math.floor(durationSeconds / 60)),
      completedSets: completion.completedSets,
      prsBroken,
      newLevel: statsAfter.level || 1,
      newStreak: calculateStreak(finalHistory),
      newBadges,
      newlyCompletedQuests: existingEntry ? [] : daily?.newlyCompleted || [],
      overloadStatus,
      partial,
      reportSnapshot: {
        ...reportSnapshot,
        streak: calculateStreak(finalHistory),
        level: statsAfter.level || 1,
        totalXp: statsAfter.xp,
        levelUp: (statsAfter.level || 1) > (statsBefore.level || 1),
        newBadges,
        syncStatus: savedToCloud ? 'synced' : (navigator.onLine ? 'pending' : 'offline'),
      },
    };
  }, [activeDay, isCloudSyncReady, closeRestTimer, completeSession, reportSyncError, history, markFinishing, progress, selectedDate, session, sessionNote, userId, visibleHistory, workoutData, workoutTimer.elapsed]);

  const abandonSession = useCallback(() => {
    const workoutName = session.workoutName || activeDay;
    const dateKey = session.dateKey || selectedDate;
    const prefix = `${dateKey}-${workoutName}-`;
    const nextProgress = Object.fromEntries(
      Object.entries(progressRef.current).filter(([key]) => !matchesProgressKey(key, prefix)),
    );
    progressRef.current = nextProgress;
    setProgress(nextProgress);
    setSessionNoteState('');
    closeRestTimer();
    resetSession();
    if (session.editTarget) setSelectedDate(session.editTarget.previousDate || getLocalDateKey());
    const previousWorkoutName = session.editTarget?.previousWorkoutName;
    if (previousWorkoutName && workoutData[previousWorkoutName]) {
      setActiveDay(previousWorkoutName);
      writeUserStoredText(userId, STORAGE_KEYS.activeDay, previousWorkoutName);
    }
  }, [activeDay, closeRestTimer, resetSession, selectedDate, session.dateKey, session.editTarget, session.workoutName, userId, workoutData]);

  const addExerciseToActiveSession = useCallback((exercise, options = {}) => {
    if (!sessionActive) return false;
    const workoutName = session.workoutName || activeDay;
    const baseSnapshot = session.workoutSnapshot || workoutData[workoutName];
    if (!baseSnapshot) return false;
    const operationId = options.operationId || null;
    if (operationId && appendedExerciseOperationsRef.current.has(operationId)) return false;

    const nextSnapshot = appendExerciseToWorkoutSnapshot(baseSnapshot, exercise);
    if (nextSnapshot === baseSnapshot) return false;
    if (operationId) appendedExerciseOperationsRef.current.add(operationId);

    updateSessionSnapshot((current) => ({
      workoutSnapshot: appendExerciseToWorkoutSnapshot(current.workoutSnapshot || baseSnapshot, exercise),
    }));

    if (options.addToPlan) {
      const exerciseToAdd = nextSnapshot.exercises.at(-1);
      setWorkoutData((currentPlan) => {
        const currentWorkout = currentPlan[workoutName];
        if (!currentWorkout) return currentPlan;
        return {
          ...currentPlan,
          [workoutName]: {
            ...currentWorkout,
            exercises: [
              ...(currentWorkout.exercises || []),
              { ...exerciseToAdd, alternatives: [...(exerciseToAdd.alternatives || [])] },
            ],
          },
        };
      });
    }
    return true;
  }, [activeDay, session.workoutName, session.workoutSnapshot, sessionActive, setWorkoutData, updateSessionSnapshot, workoutData]);

  const reopenHistoryEntry = useCallback((id) => {
    if (sessionActive) throw new Error('Finalize ou descarte o treino atual antes de corrigir outra sessão.');
    const entry = visibleHistory.find((item) => item.id === id || item.localId === id);
    if (!entry) throw new Error('A sessão selecionada não foi encontrada.');
    const draft = createHistoryEdit(entry, activeDay, selectedDate);
    const prefix = `${entry.dateKey}-${entry.workoutName}-`;
    setProgress((current) => {
      const withoutPrevious = Object.fromEntries(
        Object.entries(current).filter(([key]) => !matchesProgressKey(key, prefix)),
      );
      const next = { ...withoutPrevious, ...draft.progress };
      progressRef.current = next;
      return next;
    });
    setActiveDay(entry.workoutName);
    setSelectedDate(entry.dateKey);
    setSessionNoteState(entry.note || '');
    closeRestTimer();
    reopenSession(draft);
    return true;
  }, [activeDay, closeRestTimer, reopenSession, selectedDate, sessionActive, visibleHistory]);

  const recoverWorkoutPlan = useCallback(() => {
    if (!canRecoverPersonalPlan) return false;
    appendUserPlanBackup(userId, workoutData, { source: 'before-recovery' });
    const recovered = createRecoveredWorkoutPlan();
    setWorkoutDataState(recovered);
    setActiveDay('A');
    setPlanSync((current) => {
      const normalized = normalizePlanSync(current);
      const conflictRemote = normalized.conflict;
      const base = conflictRemote ? {
        ...normalized,
        baseVersionId: conflictRemote.remoteVersionId,
        remoteRevision: conflictRemote.remoteRevision,
        remoteUpdatedAt: conflictRemote.remoteUpdatedAt,
      } : normalized;
      return markPlanDirty(base, 'recovered-abc-plan');
    });
    setSyncStatus(planSchemaReady && navigator.onLine ? 'syncing' : 'migration-required');
    return true;
  }, [canRecoverPersonalPlan, planSchemaReady, userId, workoutData]);

  const resolveWorkoutPlanConflict = useCallback((choice) => {
    const resolution = resolvePlanConflict(planSync, choice);
    if (!resolution.plan) return false;
    const discardedPlan = choice === 'remote'
      ? planSync.conflict?.localPlan
      : planSync.conflict?.remotePlan;
    appendUserPlanBackup(userId, discardedPlan, { source: `conflict-discarded-${choice}` });
    setWorkoutDataState(resolution.plan);
    setPlanSync(resolution.sync);
    setActiveDay((current) => (resolution.plan[current] ? current : getInitialWorkout(resolution.plan)));
    setSyncStatus(choice === 'local'
      ? (planSchemaReady && navigator.onLine ? 'syncing' : 'migration-required')
      : (planSchemaReady ? 'synced' : 'migration-required'));
    return true;
  }, [planSchemaReady, planSync, userId]);

  const actions = useMemo(() => ({
    updateSetData,
    toggleSetComplete,
    startSession: beginSession,
    pauseSession,
    resumeSession,
    toggleWorkoutTimer,
    resetWorkoutTimer: abandonSession,
    acknowledgeRecovery,
    restoreAfterFailedFinish,
    addExerciseToActiveSession,
    reopenHistoryEntry,
    finishWorkout,
    refreshCloud,
    syncPendingSessions: syncPendingChanges,
    syncPendingChanges,
    syncPendingWorkoutPlan,
    recoverWorkoutPlan,
    resolveWorkoutPlanConflict,
    moveExercise: (index, delta) => updateSessionSnapshot(current => ({
      workoutSnapshot: moveSessionExercise(current.workoutSnapshot, index, delta),
    })),
    applyGoal: (id, draft) => setProgress(current => {
      const next = changeGoal(current, id, draft);
      progressRef.current = next;
      return next;
    }),
    updateSessionSets: (id, value) => setProgress((current) => {
      const next = { ...current, [id]: { ...current[id], actualSets: value } };
      progressRef.current = next;
      return next;
    }),
    skipExercise: (id, skipped = true) => setProgress((current) => {
      const next = { ...current, [id]: { ...current[id], skipped } };
      progressRef.current = next;
      return next;
    }),
    onSwap: (id, newName, options = {}) => {
      if (hasRecordedExerciseData(progressRef.current[id])) return false;
      const workoutName = session.workoutName || activeDay;
      const snapshotWorkout = session.workoutSnapshot || workoutData[workoutName];
      const plannedExercise = snapshotWorkout?.exercises?.[options.exerciseIndex]
        || { name: options.plannedName };
      const substitution = resolveSubstitutionMetadata(plannedExercise, {
        name: newName,
        loadMode: options.swappedLoadMode,
        barWeight: options.swappedBarWeight,
      });
      if (options.scope === 'alternative' && Number.isInteger(options.exerciseIndex)) {
        const alternativeOptions = {
          exerciseIndex: options.exerciseIndex,
          plannedName: options.plannedName,
          alternative: newName,
        };
        updateSessionSnapshot((current) => ({
          workoutSnapshot: addAlternativeToWorkout(
            current.workoutSnapshot || workoutData[workoutName],
            alternativeOptions,
          ),
        }));
        setWorkoutData((currentPlan) => {
          const currentWorkout = currentPlan[workoutName];
          if (!currentWorkout) return currentPlan;
          const updatedWorkout = addAlternativeToWorkout(currentWorkout, alternativeOptions);
          return updatedWorkout === currentWorkout
            ? currentPlan
            : { ...currentPlan, [workoutName]: updatedWorkout };
        });
      }
      setProgress((current) => {
        const updatedExercise = {
          ...current[id],
          swappedName: substitution.name,
          swappedLoadMode: substitution.loadMode,
        };
        if (substitution.barWeight === null) delete updatedExercise.swappedBarWeight;
        else updatedExercise.swappedBarWeight = substitution.barWeight;
        const next = { ...current, [id]: updatedExercise };
        progressRef.current = next;
        return next;
      });
      return true;
    },
    setWeight: setWeightInput,
    setWaist: setWaistInput,
    setNote: setSessionNote,
    handleDateChange: (dateKey) => {
      setSelectedDate(dateKey);
      const entry = bodyHistory.find((item) => normalizeLocalDateKey(item.date) === dateKey);
      setWeightInput(entry?.weight || '');
      setWaistInput(entry?.waist || '');
    },
    closeTimer: closeRestTimer,
    adjustRestTimer: (seconds) => setTimerState((current) => ({
      ...current,
      active: true,
      status: 'active',
      endTime: adjustRestTimerEndTime(current.endTime, seconds),
    })),
    fetchCloudData,
    deleteEntry: async (id, type) => {
      if (type === 'body') {
        if (import.meta.env.MODE === 'beta') {
          setBodyHistory(current => current.filter(entry => entry.id !== id));
          return;
        }
        if (id == null || !navigator.onLine || activeUserRef.current !== userId) throw new Error('Medição indisponível.');
        const { data, error } = await supabase.from('body_stats').delete()
          .eq('id', id).eq('user_id', userId).select('id');
        if (error || !data?.length) throw new Error('Exclusão não confirmada.');
        if (activeUserRef.current === userId) setBodyHistory(current => current.filter(entry => entry.id !== id));
        return;
      }
      setSyncStatus(navigator.onLine ? 'syncing' : 'offline');
      setHistory((current) => {
        const target = current.find((entry) => entry.id === id || entry.localId === id);
        if (!target) return current;
        const next = current.map((entry) => entry.localId === target.localId ? {
          ...entry,
          baseRevisionToken: entry.baseRevisionToken ?? entry.reportSnapshot?.revisionToken,
          localRevision: (entry.localRevision || 0) + 1,
          syncStatus: HISTORY_SYNC_STATUS.delete,
        } : entry);
        historyRef.current = next;
        return next;
      });
    },
    updateHistoryEntry: async (id, updatedSession) => {
      setSyncStatus(navigator.onLine ? 'syncing' : 'offline');
      setHistory((current) => {
        const next = current.map((entry) => {
          if (entry.id !== id && entry.localId !== id) return entry;
          const normalized = normalizeHistoryEntry({
            ...updatedSession,
            id: entry.id,
            localId: entry.localId,
          });
          const totalVolume = normalized.exercises.reduce(
            (sum, exercise) => sum + calculateCompletedVolume(exercise.sets, exercise), 0,
          );
          const earnedXp = calculateSessionXp({ ...normalized, totalVolume, earnedXp: undefined });
          return {
            ...normalized,
            totalVolume,
            earnedXp,
            localRevision: (entry.localRevision || 0) + 1,
            syncStatus: entry.id ? HISTORY_SYNC_STATUS.update : HISTORY_SYNC_STATUS.create,
          };
        });
        historyRef.current = next;
        return next;
      });
    },
    manageData: {
      add: (day) => setWorkoutData((current) => ({
        ...current,
        [day]: {
          ...current[day],
          exercises: [...current[day].exercises, { name: 'Novo exercício', sets: '3x12', note: '', loadMode: 'total' }],
        },
      })),
      addFromCatalog: (day, exercisesToAdd) => setWorkoutData((current) => ({
        ...current,
        [day]: {
          ...current[day],
          exercises: [
            ...(current[day]?.exercises || []),
            ...exercisesToAdd.map(createSessionExercise).filter(Boolean),
          ],
        },
      })),
      remove: (day, index) => setWorkoutData((current) => ({
        ...current,
        [day]: { ...current[day], exercises: current[day].exercises.filter((_, itemIndex) => itemIndex !== index) },
      })),
      edit: (day, index, field, value) => {
        const plannedName = workoutData[day]?.exercises?.[index]?.name;
        setWorkoutData((current) => {
          const exercises = [...current[day].exercises];
          exercises[index] = field === 'name'
            ? renameExercise(exercises[index], value)
            : { ...exercises[index], [field]: value };
          return { ...current, [day]: { ...current[day], exercises } };
        });
        if (field === 'alternatives'
          && sessionActive
          && day === session.workoutName
          && plannedName) {
          updateSessionSnapshot((current) => ({
            workoutSnapshot: updateWorkoutExerciseAlternatives(current.workoutSnapshot, {
              exerciseIndex: index,
              plannedName,
              alternatives: value,
            }),
          }));
        }
      },
      addDay: (day) => setWorkoutData((current) => (current[day] ? current : {
        ...current,
        [day]: { title: `Treino ${day}`, focus: 'Geral', exercises: [] },
      })),
      removeDay: (day) => setWorkoutData((current) => Object.fromEntries(
        Object.entries(current).filter(([key]) => key !== day),
      )),
    },
  }), [
    activeDay,
    abandonSession,
    addExerciseToActiveSession,
    acknowledgeRecovery,
    beginSession,
    bodyHistory,
    closeRestTimer,
    fetchCloudData,
    finishWorkout,
    pauseSession,
    reopenHistoryEntry,
    recoverWorkoutPlan,
    resolveWorkoutPlanConflict,
    restoreAfterFailedFinish,
    resumeSession,
    setSessionNote,
    setWorkoutData,
    refreshCloud,
    syncPendingChanges,
    syncPendingWorkoutPlan,
    toggleSetComplete,
    toggleWorkoutTimer,
    updateSetData,
    updateSessionSnapshot,
    userId,
    session.workoutName,
    session.workoutSnapshot,
    sessionActive,
    workoutData,
  ]);

  return {
    state: {
      activeDay,
      sessionNote,
      selectedDate,
      weightInput,
      waistInput,
      view,
      workoutData,
      activeWorkout,
      bossEncounter: activeBossEncounter,
      progress,
      history: visibleHistory,
      referenceHistory,
      bodyHistory,
      timerState,
      workoutTimer,
      session,
      syncStatus: displayStatus,
      syncError, queue, lastSync,
      planSync,
      planSchemaReady,
      canRecoverPersonalPlan,
      hasPendingChanges,
      isHydrated,
      userId,
    },
    setters: {
      setActiveDay,
      setSessionNote,
      setSelectedDate,
      setWeightInput,
      setWaistInput,
      setView,
      setWorkoutData,
    },
    actions,
    stats: {
      latest: bodyHistory[0] || { weight: '--', waist: '--' },
      streak,
      lastSessionStats,
      level: globalRPG.level,
      xp: globalRPG.xp,
      title: globalRPG.title,
      progress: globalRPG.nextLevelProgress,
      xpRemaining: globalRPG.xpRemaining,
    },
  };
};
