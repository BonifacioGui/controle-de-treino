import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { getWorkoutCardState, requestWorkoutSelection } from '../../utils/workoutSelectorModel';
import WorkoutSelector from './WorkoutSelector';

const workoutData = {
  A: { title: 'Treino A', focus: 'Peito / Tríceps' },
  B: { title: 'Treino B', focus: 'Costas / Bíceps' },
};

describe('WorkoutSelector', () => {
  it('permite selecionar outro treino quando não existe sessão ativa', () => {
    const state = getWorkoutCardState({ day: 'B', activeDay: 'A', sessionActive: false, status: {} });
    const onSelect = vi.fn();
    expect(state).toMatchObject({ isActive: false, locked: false });
    expect(requestWorkoutSelection({ day: 'B', status: {}, ...state, onSelect })).toBe(true);
    expect(onSelect).toHaveBeenCalledWith('B', {});
  });

  it.each([1, 2])('sinaliza recuperação antes do toque após %i dia(s) e permite confirmar', days => {
    const status = { recent: true, days };
    const html = renderToStaticMarkup(
      <WorkoutSelector workoutData={workoutData} activeDay="A" sessionActive={false} workoutStatuses={{ B: status }} />,
    );
    expect(html).toContain('data-workout-state="recovery"');
    expect(html).toContain('lucide-lock');
    expect(html).toContain(`realizado há ${days} ${days === 1 ? 'dia' : 'dias'}.`);
    expect(html).not.toContain('disabled=""');
    const onSelect = vi.fn();
    requestWorkoutSelection({ day: 'B', status, onSelect, ...getWorkoutCardState({ day: 'B', activeDay: 'A', sessionActive: false, status }) });
    expect(onSelect).toHaveBeenCalledWith('B', status);
  });

  it('não mostra cadeado após confirmar a abertura ou terminar o período de recuperação', () => {
    const html = renderToStaticMarkup(
      <WorkoutSelector workoutData={workoutData} activeDay="A" sessionActive={false}
        workoutStatuses={{ A: { recent: true, days: 1 }, B: { recent: false, days: 3 } }} />,
    );
    expect(html).not.toContain('lucide-lock');
  });

  it('bloqueia outros treinos durante a sessão e não chama onSelect', () => {
    const status = { completedOnDate: true };
    const state = getWorkoutCardState({ day: 'B', activeDay: 'A', sessionActive: true, status });
    const onSelect = vi.fn();
    expect(state).toMatchObject({ isActive: false, locked: true, stateLabel: 'Bloqueado' });
    expect(requestWorkoutSelection({ day: 'B', status, ...state, onSelect })).toBe(false);
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('mantém o treino atual selecionado e desbloqueado durante a sessão', () => {
    expect(getWorkoutCardState({ day: 'A', activeDay: 'A', sessionActive: true, status: {} }))
      .toEqual({ isActive: true, locked: false, stateLabel: 'Selecionado' });
  });

  it('renderiza cadeado, texto e descrição acessível com prioridade sobre Feito', () => {
    const html = renderToStaticMarkup(
      <WorkoutSelector
        workoutData={workoutData}
        activeDay="A"
        sessionActive
        workoutStatuses={{ B: { completedOnDate: true } }}
        onSelect={() => {}}
      />,
    );

    expect(html).toContain('data-workout-state="locked"');
    expect(html).toContain('disabled=""');
    expect(html).toContain('Treino B, bloqueado enquanto outro treino está em andamento');
    expect(html).toContain('lucide-lock');
    expect(html).toContain('Bloqueado');
    expect(html).not.toContain('Feito');
    expect(html).toContain('Selecionado');
  });

  it('preserva Feito quando não há bloqueio operacional', () => {
    const html = renderToStaticMarkup(
      <WorkoutSelector
        workoutData={workoutData}
        activeDay="A"
        sessionActive={false}
        workoutStatuses={{ B: { completedOnDate: true } }}
        onSelect={() => {}}
      />,
    );

    expect(html).toContain('data-workout-state="completed"');
    expect(html).toContain('Feito');
    expect(html).not.toContain('Bloqueado');
  });
});
