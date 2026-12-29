import { describe, expect, it, vi } from 'vitest';
import { dataStatus, inspectBackup, summarizeQueue, writeHistoryChecked } from './dataCenter';
import { getSoloBackup, STORAGE_KEYS, writeUserStoredJSON } from './storage';
import { appendRecoveredPlan } from './planRestore';
import { mergeCloudAndLocalHistory } from './historySync';

const week = Array.from({ length: 7 }, (_, i) => ({
  workoutName: 'A', dateKey: '2026-12-0' + (i + 1), sessionId: 'session-' + i,
  localId: 'local-' + i, reportSnapshot: { revisionToken: 'rev-' + i },
  exercises: [{ name: 'Supino', sets: [{ weight: 30, reps: 8, completed: true }] }],
  syncStatus: 'pending-create',
}));

describe('Central de Dados', () => {
  it('isola contas, confere o backup e recupera a ficha sem substituir outra', () => {
    const map = new Map();
    const store = { setItem: (k,v) => map.set(k,v), getItem: k => map.get(k) ?? null };
    writeUserStoredJSON('a', STORAGE_KEYS.history, week, store);
    writeUserStoredJSON('a', STORAGE_KEYS.workoutPlan, { A: { title: 'Cópia', exercises: [{ name: 'Supino', sets: '3x8' }] } }, store);
    expect(getSoloBackup('b', store).data.history).toEqual([]);
    const backup = inspectBackup(JSON.stringify(getSoloBackup('a', store)));
    expect(backup.workouts).toBe(7);
    const plan = appendRecoveredPlan({ A: { title: 'Atual' } }, backup.plan);
    expect(plan.A.title).toBe('Atual');
    expect(plan['A (2)'].title).toBe('Cópia');
  });
  it('rejeita um arquivo incompleto antes de oferecer recuperação', () => {
    expect(() => inspectBackup('{"version":4,"data":{"history":[]}}')).toThrow();
  });
  it('recupera uma semana após interrupção sem repetir a gravação confirmada', async () => {
    const remote = [];
    for (const entry of week) {
      await writeHistoryChecked(async row => {
        remote.push({ ...row, id: remote.length + 1 });
        return { data: remote.at(-1) };
      }, entry, 'a');
    }
    const interrupted = mergeCloudAndLocalHistory(remote.slice(0,1), week);
    expect(summarizeQueue(interrupted, {}).workouts).toBe(6);
    const recovered = mergeCloudAndLocalHistory(remote, interrupted);
    expect(recovered).toHaveLength(7);
    expect(summarizeQueue(recovered, {}).workouts).toBe(0);
    expect(mergeCloudAndLocalHistory(remote, [])).toHaveLength(7);
  });
  it('separa exclusão, alteração, criação e conflito', () => {
    const history = [{syncStatus:'pending-delete'}, {syncStatus:'pending-update'},week[0],{syncStatus:'synced'}];
    expect(summarizeQueue(history, {conflict:{}})).toEqual({workouts:2, deletions:1, plan:true});
    expect(dataStatus('synced',true,true,{})).toBe('conflict');
    expect(dataStatus('synced',true,true,null)).toBe('pending');
    expect(dataStatus('synced',false,false,null)).toBe('migration-required');
  });
  it.each([{user_id:'b'}, {session_id:'other'}, {report_snapshot:null}, {id:null}])('não confirma uma resposta divergente %j', async patch => {
    await expect(writeHistoryChecked(async row => ({data:{...row,id:1,...patch}}),week[0],'a')).rejects.toThrow();
  });
  it('preserva a identificação quando o servidor está desatualizado', async () => {
    const error = {code:'PGRST204',message:'missing session_id'};
    const send = vi.fn(async () => ({ error }));
    expect(await writeHistoryChecked(send,week[0],'a')).toEqual({error});
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0][0].session_id).toBe('session-0');
  });
});
