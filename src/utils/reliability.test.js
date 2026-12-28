import { describe, it, expect } from 'vitest';
import { getVisibleHistory, mergeCloudAndLocalHistory, readHistoryPages, resolveDeleteTarget } from './historySync';
import { projectRewards } from './rewardHistory';
import { markPlanDirty, markPlanSynced, reconcileWorkoutPlan } from './planSync';
import { recoverSession, previousHistory } from './sessionRules';
import { buildSessionExercises } from './sessionModel';

function row(index, weight = 50) {
  return {
    id: index, sessionId: 'session-' + index, localId: 'local-' + index,
    workoutName: 'A', syncStatus: 'synced',
    dateKey: new Date(Date.UTC(2021, 0, 1 + index)).toISOString().slice(0, 10),
    reportSnapshot: { revisionToken: 'rev-' + index, scoringVersion: 3 },
    exercises: [{ name: 'Supino reto', loadMode: 'total', sets: [{ completed: true, weight, reps: 8 }] }],
  };
}

describe('continuidade do treino', () => {
  it('recupera a sessão com a ficha original mesmo após trocar a ficha e reabrir', () => {
    const plan = { exercises: [{ name: 'Supino reto', loadMode: 'total', sets: '3x8' }] };
    const draft = { sessionId: 'a', status: 'active', workoutSnapshot: structuredClone(plan),
      progress: { '2026-01-01-A-0': row(1).exercises[0] }, note: 'teste', startedAt: 100 };
    plan.exercises[0].name = 'Remada';
    const saved = recoverSession(JSON.parse(JSON.stringify(draft)), []);
    expect(saved).toEqual(draft);
    expect(buildSessionExercises(saved.workoutSnapshot, saved.progress, '2026-01-01', 'A')[0])
      .toMatchObject({ name: 'Supino reto', sets: [{ weight: 50, reps: 8 }] });
  });
  it('retoma uma finalização interrompida ou ignora o rascunho já salvo', () => {
    const draft = { status: 'finishing', sessionId: 'session-1', elapsedSeconds: 125 };
    expect(recoverSession(draft, [])).toMatchObject({ status: 'paused', elapsedSeconds: 125 });
    expect(recoverSession(draft, [row(1)])).toBeNull();
    expect(recoverSession({ ...draft, editTarget: row(1) }, [row(1)])).not.toBeNull();
  });
  it('não duplica uma gravação aceita antes da queda da conexão', () => {
    const pending = { ...row(1), id: null, syncStatus: 'pending-create' };
    const merged = mergeCloudAndLocalHistory([row(1)], [pending]);
    expect(merged).toHaveLength(1);
    expect(merged[0].syncStatus).toBe('synced');
    expect(mergeCloudAndLocalHistory([row(1)], merged)).toEqual(merged);
  });
  it('não apaga revisão de outro aparelho nem usa só volume, duração e nome para excluir', () => {
    const pending = { ...row(1), id: null, syncStatus: 'pending-delete' };
    expect(resolveDeleteTarget(pending, [row(1)])).toEqual({ id: 1, baseRevisionToken: 'rev-1' });
    expect(() => resolveDeleteTarget(pending, [{ ...row(1), reportSnapshot: { revisionToken: 'other' } }])).toThrow();
    expect(() => resolveDeleteTarget({ ...pending, sessionId: null }, [{ ...row(1), sessionId: null }])).toThrow();
    expect(resolveDeleteTarget(pending, [])).toBeNull();
  });
  it('preserva a próxima alteração local e identifica uma versão concorrente', () => {
    const sent = markPlanDirty({ baseVersionId: 'v1', remoteRevision: 1 });
    const editing = markPlanDirty(sent);
    const next = markPlanSynced(editing, sent.revision, { versionId: 'v2', revision: 2 }, 'v1');
    expect(next).toMatchObject({ baseVersionId: 'v2', dirty: true, revision: editing.revision });
    const input = { localPlan: { A: { title: 'Local' } }, syncState: next };
    const remote = { planData: { B: {} }, versionId: 'v2', revision: 2 };
    expect(reconcileWorkoutPlan({ ...input, remote }).action).toBe('upload');
    expect(reconcileWorkoutPlan({ ...input, remote: { ...remote, versionId: 'v3', revision: 3 } }).action).toBe('conflict');
  });
  it('reavalia PR e XP após corrigir um treino antigo e excluir o recorde', () => {
    const [latest, initial] = projectRewards([row(2, 60), row(1, 50)]);
    expect(latest.prsBroken).toBe(1);
    const changed = projectRewards([latest, row(1, 70)]);
    expect(changed[0].prsBroken).toBe(0);
    expect(changed[0].earnedXp).toBeLessThan(latest.earnedXp);
    expect(projectRewards(getVisibleHistory([{ ...latest, syncStatus: 'pending-delete' }, initial]))).toEqual([initial]);
    expect(previousHistory(changed, initial.dateKey, initial)).toEqual([]);
  });
  it('preserva cinco anos, inclusive o dia bissexto, após paginação e recarga', async () => {
    const all = Array.from({ length: 1826 }, (_, i) => row(i + 1, 50 + i % 10)).reverse();
    const cloud = await readHistoryPages(async (from, to) => ({ count: all.length, data: all.slice(from, to + 1) }));
    const first = projectRewards(mergeCloudAndLocalHistory(cloud, []));
    const next = projectRewards(mergeCloudAndLocalHistory(cloud, JSON.parse(JSON.stringify(first))));
    expect(next).toHaveLength(1826);
    expect(next[0].dateKey).toBe('2026-01-01');
    expect(next.some(d => d.dateKey === '2024-02-29')).toBe(true);
    expect(next.map(d => d.earnedXp)).toEqual(first.map(d => d.earnedXp));
    expect(next.filter(d => d.prsBroken)).toHaveLength(9);
  });
});
