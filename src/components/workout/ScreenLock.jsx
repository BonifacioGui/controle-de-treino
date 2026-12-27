import React, { useEffect, useState } from 'react';
import { Sun } from 'lucide-react';

export default function ScreenLock({ running }) {
  const [enabled, setEnabled] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!enabled || !running) return;
    let disposed = false;
    let lock;
    let pending = false;
    async function acquire() {
      if (document.hidden || pending || (lock && !lock.released)) return;
      pending = true;
      try {
        lock = await navigator.wakeLock.request('screen');
        if (disposed) await lock.release();
        else lock.addEventListener('release', () => {
          if (!disposed && !document.hidden) setEnabled(false);
        });
      } catch {
        if (!disposed) { setFailed(true); setEnabled(false); }
      } finally {
        pending = false;
      }
    }
    acquire();
    document.addEventListener('visibilitychange', acquire);
    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', acquire);
      lock?.release().catch(() => {});
    };
  }, [enabled, running]);
  if (typeof navigator === 'undefined' || !navigator.wakeLock || !running) return null;
  return (
    <button type="button" aria-label="Manter tela ligada" title="Manter tela ligada"
      aria-pressed={enabled} onClick={() => { setFailed(false); setEnabled(!enabled); }}
      className={`touch-target relative flex h-11 w-11 items-center justify-center rounded-full ${enabled ? 'bg-primary/10 text-primary' : 'text-muted'}`}>
      <Sun size={19} />
      {failed && <span role="status" className="absolute top-full z-10 w-40 rounded-xl bg-card p-2 text-xs text-warning">O dispositivo não permitiu manter a tela ligada.</span>}
    </button>
  );
}
