import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import PwaUpdatePrompt from './PwaUpdatePrompt';
import { deferUpdate } from '../../utils/dataCenter';

vi.mock('virtual:pwa-register/react', () => ({
  useRegisterSW: () => ({ needRefresh: [true, vi.fn()], updateServiceWorker: vi.fn() }),
}));

describe('atualização do SOLO', () => {
  const ready = { isHydrated: true, syncStatus: 'synced' };
  it.each([{sessionActive:true}, {hasPendingChanges:true}, {syncStatus:'syncing'}, {isHydrated:false}])(
    'adia o aviso com %j', patch => {
      const blocked = deferUpdate({ ...ready, ...patch });
      expect(renderToStaticMarkup(<PwaUpdatePrompt blocked={blocked} />)).toBe('');
    });
  it('volta a oferecer a atualização sem treino ou pendências', () => {
    expect(renderToStaticMarkup(<PwaUpdatePrompt blocked={deferUpdate(ready)} />)).toContain('Nova versão disponível');
  });
});
