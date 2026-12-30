import { parseDecimalInput } from '../utils/numberUtils';
import { daysBetweenLocalDates } from '../utils/dateUtils';

export function identities(history) {
  const days = new Set(history.map((row) => row.dateKey));
  const records = history.flatMap((row) => row.reportSnapshot?.records || []);
  const intense = history.filter((row) =>
    row.exercises?.some(
      (ex) =>
        !ex.skipped &&
        ex.sets?.some(
          (s) =>
            s.completed &&
            s.technique !== 'warmup' &&
            parseDecimalInput(s.rpe) >= 7 &&
            parseDecimalInput(s.rpe) <= 8,
        ),
    ),
  );
  const paths = [
    ['Titã', records.filter((r) => r.types?.includes('Carga')).length, 3, 'recordes de carga'],
    ['Berserker', intense.length, 3, 'treinos com esforço registrado entre 7 e 8'],
    ['Guardião', days.size, 7, 'dias de treino'],
    [
      'Estrategista',
      history.filter(
        (r) =>
          !r.partial &&
          r.reportSnapshot?.totalSets > 0 &&
          r.reportSnapshot.completedSets >= r.reportSnapshot.totalSets,
      ).length,
      5,
      'treinos completos',
    ],
    ['Caçador', records.length, 5, 'recordes pessoais'],
  ];
  return [...paths, ['Monarca', paths.filter(([, n, t]) => n >= t).length, 5, 'classes desbloqueadas']];
}

export function consistency(history, date) {
  return new Set(
    history
      .filter((r) => {
        const days = daysBetweenLocalDates(r.dateKey, date);
        return days > 0 && days < 7;
      })
      .map((r) => r.dateKey),
  ).size;
}
