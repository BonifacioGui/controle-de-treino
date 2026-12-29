import { describe, expect, it } from 'vitest';
import { buildSessionExercises, calculateCompletedVolume, createHistoryEdit } from './sessionModel';
import { previousHistory, validateSession } from './sessionRules';
import { getVisibleHistory, mergeCloudAndLocalHistory } from './historySync';
import { calculateStreak } from './streak';
import { projectRewards } from './rewardHistory';

const session = (id, dateKey, weight = 30) => ({
  dateKey, workoutName: 'A', sessionId: id, localId: id,
  reportSnapshot: { scoringVersion: 3 },
  exercises: [{ name: 'Supino reto', loadMode: 'total', sets: [{ completed: true, weight, reps: 8 }] }],
});

describe('perfis e continuidade do histórico', () => {
  it('usa o primeiro treino como referência e rejeita uma sessão vazia', () => {
    expect(() => validateSession([])).toThrow();
    expect(projectRewards([session('a', '2026-01-01')])[0].prsBroken).toBe(0);
  });

  it('mantém duas sessões iguais offline e reconhece só a que já chegou ao servidor', () => {
    const first = session('a', '2026-01-05');
    const second = session('b', first.dateKey);
    const merged = getVisibleHistory(mergeCloudAndLocalHistory([{ ...first, id: 1 }], [second, first]));
    expect(merged.map(item => item.sessionId).sort()).toEqual(['a', 'b']);
    expect(merged.find(item => item.sessionId === 'b').syncStatus).toBe('pending-create');
    expect(calculateStreak(merged, first.dateKey)).toBe(1);
  });

  it('mantém a troca, a carga por halter e o contexto anterior ao corrigir repetições', () => {
    const entry = session('a', '2026-01-01', 15);
    Object.assign(entry.exercises[0], {
      plannedName: 'Supino reto', name: 'Supino com halteres', loadMode: 'per_hand',
    });
    const draft = JSON.parse(JSON.stringify(createHistoryEdit(entry, 'B', '2026-12-29')));
    expect(draft.editTarget).toMatchObject({ previousWorkoutName: 'B', previousDate: '2026-12-29' });
    draft.progress['2026-01-01-A-0'].sets[0].reps = 10;
    const [exercise] = buildSessionExercises(draft.workoutSnapshot, draft.progress, draft.dateKey, draft.workoutName);
    expect(exercise).toMatchObject({ plannedName: 'Supino reto', performedName: 'Supino com halteres' });
    expect(calculateCompletedVolume(exercise.sets, exercise)).toBe(300);
  });

  it('ignora sessões futuras ao consultar a recuperação em uma data anterior', () => {
    const history = [session('b', '2026-12-29'), session('a', '2026-12-26')];
    expect(previousHistory(history, '2026-12-27')).toEqual([history[1]]);
  });

  it('reinicia a sequência após meses sem apagar a referência para PR', () => {
    const old = session('a', '2026-01-01');
    const recent = session('b', '2026-12-29', 40);
    expect(calculateStreak([old], recent.dateKey)).toBe(0);
    expect(calculateStreak([recent, old], recent.dateKey)).toBe(1);
    expect(projectRewards([recent, old])[0].prsBroken).toBe(1);
  });
});
