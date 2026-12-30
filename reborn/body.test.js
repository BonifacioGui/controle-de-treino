import { it, expect } from 'vitest';
import { measurement, differences } from './body';
const date = '2026-01-01';
it('preserva frações e compara somente campos em comum', () => {
  const a = measurement({ date, waist: '83,9', weight: '75' }, date);
  const b = measurement({ date, waist: '82.8' }, date);
  expect(differences(a, b).map((x) => x.delta)).toEqual([-1.1]);
});
it.each([
  { date },
  { date, weight: '-4' },
  { date, fat: '104' },
  { date: '2026-04-31', hip: 80 },
  { date: '2027-01-01', hip: 80 },
])('recusa dados inválidos %o', (r) => expect(() => measurement(r, '2026-10-01')).toThrow());
