import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { it, expect, vi } from 'vitest';
import { Ascension, Rewards } from './Ascension';
import { Profile } from './Profile';
import { demo, start, finish } from './model';
import { journey } from './ascent';
it('integra vitória, afinidade e moldura em uma jornada salva', () => {
  vi.stubGlobal('location', { hash: '#ascensao' });
  try {
    let data = { ...demo(), history: [], frame: 'Eclipse' };
    for (let day = 1; day <= 5; day++) {
      const session = start(1, []);
      session.rows.forEach((r) => (r.done = true));
      data = finish({ ...data, session }, new Date(2026, 11, day, 12).getTime());
    }
    const game = journey(data.history, 4, new Date(2026, 11, 6));
    const props = { data, game, update: vi.fn(), nav: vi.fn() };
    expect(renderToStaticMarkup(<Ascension {...props} />)).toContain('Vigia Carmesim');
    expect(renderToStaticMarkup(<Rewards result={game.log.get(data.history[0])} />)).toContain('60 de dano excedente');
    expect(renderToStaticMarkup(<Profile {...props} />)).toContain('data-frame="Eclipse"');
  } finally {
    vi.unstubAllGlobals();
  }
});
