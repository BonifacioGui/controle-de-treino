import { describe, it, expect, vi } from 'vitest';
import { draftStorage, subscribeDrafts } from './draftStorage';
import { getSoloBackup, STORAGE_KEYS, workoutDraftKeys, writeUserStoredJSON } from './storage';
import { prepareRestore } from './betaRestore';

function device() {
  const data = new Map();
  return {
    full: false,
    getItem: key => data.get(key) ?? null,
    removeItem: key => data.delete(key),
    setItem(key, raw) {
      if (this.full) throw new DOMException('full', 'QuotaExceededError');
      data.set(key, raw);
    },
  };
}

describe('Rascunho de treino', () => {
  it('mantém a última alteração no backup mesmo sem espaço e permite tentar novamente', () => {
    const store = device();
    const drafts = draftStorage(store);
    const keys = workoutDraftKeys('a');
    const listener = vi.fn();
    const stop = subscribeDrafts(listener);
    store.full = true;
    for (const reps of [7, 8]) {
      const progress = { '2026-12-29-A-0': { sets: [{ completed:true, weight:40, reps }] } };
      writeUserStoredJSON('a', STORAGE_KEYS.activeSession, {
        sessionId:'a1', workoutName:'A', dateKey:'2026-12-29', progress, status:'paused',
      },drafts);
      writeUserStoredJSON('a', STORAGE_KEYS.progress, progress, drafts);
    }
    expect(listener).toHaveBeenCalledTimes(2);
    expect(drafts.retry(keys)).toBe(false);
    expect(drafts.hasPending(workoutDraftKeys('b'))).toBe(false);
    expect(getSoloBackup('b', store).data.activeSession).toBeNull();
    const {values} = prepareRestore(JSON.stringify(getSoloBackup('a', store)));
    expect(values.activeSession.progress).toEqual(values.progress);
    expect(values.progress['2026-12-29-A-0'].sets[0].reps).toBe(8);
    store.full = false;
    expect(drafts.retry(keys)).toBe(true);
    expect(JSON.parse(store.getItem(keys[0])).progress).toEqual(values.progress);
    expect(listener).toHaveBeenCalledTimes(4);
    stop();
  });
  it('não recupera uma sessão descartada após uma falha', () => {
    const store = device();
    const drafts = draftStorage(store);
    const keys = workoutDraftKeys('a');
    store.full = true;
    drafts.setItem(keys[0], '{}');
    drafts.removeItem(keys[0]);
    store.full = false;
    expect(drafts.retry(keys)).toBe(true);
    expect(store.getItem(keys[0])).toBeNull();
  });
  it('mantém falhas no histórico explícitas para impedir conclusão indevida', () => {
    const store = device();
    store.full = true;
    expect(() => writeUserStoredJSON('a',STORAGE_KEYS.history,[],store)).toThrow();
  });
});
