export const fields = [
  ['weight', 'Peso', 'kg'],
  ['waist', 'Cintura'],
  ['chest', 'Peito'],
  ['hip', 'Quadril'],
  ['abdomen', 'Abdômen'],
  ['shoulder', 'Ombros'],
  ['armL', 'Braço esq.'],
  ['armR', 'Braço dir.'],
  ['legL', 'Coxa esq.'],
  ['legR', 'Coxa dir.'],
  ['calfL', 'Panturrilha esq.'],
  ['calfR', 'Panturrilha dir.'],
  ['fat', 'Gordura corporal', '%'],
];
export function dayKey(d = new Date()) {
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-');
}
export function measurement(input, today = dayKey()) {
  const date = input.date;
  if (!date || date > today || dayKey(new Date(date + 'T12:00:00')) !== date)
    throw Error('Escolha uma data válida até hoje.');
  const record = { date };
  for (const [key, label] of fields) {
    const raw = String(input[key] ?? '')
      .trim()
      .replace(',', '.');
    if (!raw) continue;
    if (!/^\d{1,3}(\.\d{1,2})?$/.test(raw) || +raw <= 0 || (key === 'fat' && +raw > 100))
      throw Error('Confira o valor de ' + label + '.');
    record[key] = Number(raw);
  }
  if (Object.keys(record).length === 1) throw Error('Preencha ao menos uma medida.');
  return record;
}
export const differences = (a, b) =>
  fields
    .filter(([key]) => a[key] != null && b[key] != null)
    .map(([key, label, unit = 'cm']) => ({
      key,
      label,
      unit,
      before: a[key],
      after: b[key],
      delta: Number((b[key] - a[key]).toFixed(2)),
    }));
