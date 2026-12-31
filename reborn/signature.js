// Every recorded set draws a closed contour. Interpolate the same path for SVG
// and the exported canvas, so offline rendering doesn't require an image service.
export function contours(entry) {
  const { id, rows } = entry;
  const sum = rows.reduce((n, row) => n + Number(row.kg) * Number(row.reps), 0);
  const turn = 26 + 13 * id + 21 * Math.sin(sum / 650);
  return rows.map(({ kg, reps, index, n }, i) => {
    const t = rows.length === 1 ? 0.35 : i / (rows.length - 1);
    const angle = -24 + id * 27 + t * turn + index * 2 + n * 0.65;
    const reach = 64 + Math.min(38, 9 * Math.log1p(Number(kg) / 4));
    const depth = 52 + Math.min(42, Number(reps) * 2.5);
    const r = 1 - 0.68 * t;
    const d = 'M 0 -'+reach+' C 46 -'+reach+' 100 -70 80 -22 C 69 6 29 7 44 46 '+
      'C 64 99 -18 '+(depth+33)+' -64 '+(depth-20)+' C -107 22 -60 3 -64 -23 '+
      'C -72 -66 -45 -'+reach+' 0 -'+reach+' Z';
    return { d, angle, r, color: 'hsl('+Math.round(26-12*t)+' 100% '+Math.round(79-20*t)+'%)' };
  });
}

export const glyph = [
  'M42 4H16C-3 4 -3 30 16 30H26C30 30 30 36 26 36H0',
  'M42 9H16C4 9 4 25 16 25H26C37 25 37 41 26 41H0',
  'M42 14H16C12 14 12 20 16 20H26C45 20 45 46 26 46H0',
];
