import { expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { contours } from './signature';

const colors = Object.fromEntries(
  [...readFileSync(new URL('./style.css', import.meta.url), 'utf8').matchAll(/--([\w-]+):\s*#([\da-f]{6});/gi)].map(([, name, hex]) => [name, hex]),
);
function luminance(hex) {
  const [r, g, b] = hex.match(/../g).map((pair) => {
    const c = parseInt(pair, 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
it.each([
  ['canvas', 'action'],
  ['canvas', 'success'],
  ['panel', 'ink'],
  ['panel', 'gray'],
  ['panel', 'gold'],
  ['panel', 'accent'],
  ['selected', 'accent'],
])('mantém contraste legível entre %s e %s', (dark, light) => {
  const ratio = (luminance(colors[light]) + 0.05) / (luminance(colors[dark]) + 0.05);
  expect(ratio).toBeGreaterThanOrEqual(4.5);
});
it('mantém a assinatura compartilhada no espectro quente da primeira à última série', () => {
  const rows = Array.from({ length: 18 }, (_, n) => ({ index: 0, n, kg: 40, reps: 8 }));
  for (const { color } of contours({ id: 0, rows })) {
    const hue = Number(color.match(/^hsl\((\d+)/)[1]);
    expect(hue).toBeGreaterThanOrEqual(10);
    expect(hue).toBeLessThanOrEqual(35);
  }
});
