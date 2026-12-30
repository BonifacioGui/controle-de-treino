import { sharedPlan } from './sharedPlan';
import { describe, expect, it, vi } from 'vitest';
import { todayPlan, weeklyReport } from './coaching';
import { consistency, identities } from './identity';
import { reconcileRows } from './device';
import { trainingInsight } from '../utils/performanceModel';
import { projectRewards } from '../utils/rewardHistory';
import { CATALOG, catalogItem } from '../data/exerciseCatalog';
import { getExerciseInstructions } from '../data/exerciseInstructions';
import { readBackupPlan, appendRecoveredPlan } from '../utils/planRestore';

const chest = 'Supino Reto (Barra)';
const legs = 'Agachamento Livre';
const today = '2026-12-29';
const exercise = (weight = 40, reps = 10, name = chest) => ({
  name,
  loadMode: 'total',
  sets: [{ weight, reps, completed: true }],
});
const session = (dateKey, weight = 40, workoutName = 'A', duration = 2100) => ({
  dateKey,
  workoutName,
  duration,
  reportSnapshot: { scoringVersion: 5, totalSets: 1, completedSets: 1 },
  exercises: [exercise(weight, 10, workoutName === 'A' ? chest : legs)],
});
const plan = {
  A: { exercises: [{ name: chest, sets: '3x10' }] },
  B: { exercises: [{ name: legs, sets: '3x8' }] },
};

describe('Jornada do treino', () => {
  it('recupera ficha sem substituir a atual, recomenda, pontua e compara semanas equivalentes', () => {
    const restored = readBackupPlan(JSON.stringify({ version: 4, data: { workoutPlan: plan } }));
    const merged = appendRecoveredPlan({ A: plan.A }, restored);
    expect(merged.A).toBe(plan.A);
    expect(merged['A (2)']).toBeDefined();
    const past = [
      session('2026-12-28', 44),
      session('2026-12-23', 90),
      session('2026-12-21'),
      { ...session('2026-12-17', 40, 'B', 60), partial: true },
      session('2026-12-15', 40, 'B', 1800),
      session('2026-12-12', 40, 'B', 2400),
    ];
    const choice = todayPlan(restored, past, today, 'B');
    expect(choice).toMatchObject({ recommended: 'B', minutes: 35, samples: 2, sessions: 1 });
    expect(choice.note).toContain('12 dias');
    const rows = projectRewards([session(today, 50, 'B'), ...past]);
    expect(rows[0].earnedXp).toBeGreaterThan(0);
    const report = weeklyReport(rows, today, restored);
    expect(report.current.days).toBe(2);
    expect(report.previous.days).toBe(1);
    expect(report.gains[0].percent).toBe(10);
    expect(report.planned.PEITO).toBe(3);
  });
  it('não promove cargas absolutas e conta dias distintos', () => {
    const xp = (w) => projectRewards([session(today, w)])[0].earnedXp;
    expect(xp(10)).toBe(xp(100));
    const log = [session('2026-12-28'), session('2026-12-28'), session('2026-12-22')];
    expect(consistency(log, today)).toBe(1);
    expect(identities(log).find(([name]) => name === 'Guardião')[1]).toBe(2);
  });
  it('distingue intensidade, queda e platô', () => {
    const insight = (rows) => trainingInsight(rows, { name: chest, loadMode: 'total', sets: '1x8-10' });
    expect(insight([exercise(45, 6), exercise()]).comparison).toContain('intensidade');
    const down = insight([exercise(40, 6), exercise(40, 8), exercise()]);
    expect(down.goal).toBeNull();
    expect(down.hint).toContain('Queda');
    expect(insight(Array.from({ length: 4 }, () => exercise(40, 8))).hint).toContain('quatro');
  });
  it('ignora aquecimento, exclusões e séries puladas', () => {
    const row = session(today);
    row.exercises[0].sets[0].technique = 'warmup';
    row.exercises.push({ ...exercise(), skipped: true });
    const { current } = weeklyReport([row, { ...session(today), syncStatus: 'pending-delete' }], today, plan);
    expect(current.sets).toBe(0);
    expect(current.rows).toHaveLength(1);
  });
  it('mantém 300 identificadores distintos e guias para todas as entradas', () => {
    expect(new Set(CATALOG.map((item) => item.id)).size).toBeGreaterThanOrEqual(300);
    for (const item of CATALOG) {
      expect(catalogItem(item.name)?.id).toBe(item.id);
      expect(getExerciseInstructions(item.name).family).toBeTruthy();
    }
  });
});

describe('Atualização entre aparelhos', () => {
  const cached = [{ id: 1, report_snapshot: { revisionToken: 'a' } }, { id: 2 }];
  it('reutiliza revisão igual, remove linha ausente e busca só a nova', async () => {
    const load = vi.fn(async () => [{ id: 3, report_snapshot: { revisionToken: 'b' } }]);
    const rows = await reconcileRows(
      [
        { id: 3, revision: 'b' },
        { id: 1, revision: 'a' },
      ],
      cached,
      load,
    );
    expect(load).toHaveBeenCalledWith([3]);
    expect(rows.map((r) => r.id)).toEqual([3, 1]);
  });
  it('interrompe se outra alteração ocorre durante a leitura', async () => {
    await expect(reconcileRows([{ id: 1, revision: 'b' }], cached, async () => cached)).rejects.toThrow(
      /mudou/,
    );
  });
});

it('compartilha a prescrição sem notas ou observações pessoais', () => {
  const shared = sharedPlan({
    A: { note: 'privado', exercises: [{ name: chest, sets: '3x10', note: 'privado', history: ['privado'] }] },
  });
  expect(JSON.stringify(shared)).not.toContain('privado');
  expect(shared.A.exercises[0].sets).toBe('3x10');
});

it('compara o exercício realizado com o histórico legado pelo nome alternativo', () => {
  const prior = session('2026-12-21');
  const recent = session(today, 44);
  prior.exercises[0].name = 'barbell bench press';
  recent.exercises[0].exerciseId = 'supino_reto_barra';
  expect(weeklyReport([recent, prior], today, plan).gains[0]?.percent).toBe(10);
  recent.exercises[0].performedName = legs;
  expect(weeklyReport([recent, prior], today, plan).gains).toEqual([]);
});
