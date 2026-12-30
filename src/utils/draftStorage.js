// Keep only the newest failed draft per key. A durable history write must
// still throw on failure, so this buffer is never used for finalizing a workout.
const buffers = new WeakMap();
const listeners = new Set();

export function subscribeDrafts(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function draftStorage(storage = localStorage) {
  if (buffers.has(storage)) return buffers.get(storage);
  const pending = new Map();
  function write(key, raw) {
    const hadError = pending.has(key);
    try {
      if (raw === null) storage.removeItem(key);
      else storage.setItem(key, raw);
      pending.delete(key);
    } catch {
      pending.set(key, raw);
    }
    if (hadError !== pending.has(key)) listeners.forEach(listener => listener());
    return !pending.has(key);
  }
  const adapter = {
    getItem: key => pending.has(key) ? pending.get(key) : storage.getItem(key),
    setItem: write,
    removeItem: key => write(key, null),
    hasPending: keys => keys.some(key => pending.has(key)),
    retry(keys) {
      for (const key of keys) if (pending.has(key)) write(key, pending.get(key));
      return !adapter.hasPending(keys);
    },
  };
  buffers.set(storage, adapter);
  return adapter;
}
