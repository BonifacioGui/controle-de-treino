import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import ExerciseCard from './ExerciseCard';
import { createSessionExercise } from '../../utils/sessionModel';

const render = (loadMode, extra = {}) => renderToStaticMarkup(
  <ExerciseCard ex={{ name: 'Exercício', sets: '2x8', loadMode, ...extra }} id="a"
    index={0} exerciseCount={1} expanded history={[]} progress={{}} />,
);

describe('entrada compacta de séries', () => {
  it.each(['total', 'per_side', 'per_hand', 'machine'])('mostra uma carga e repetições por série em %s', mode => {
    const html = render(mode);
    expect(html).toContain('Carga (kg)');
    expect(html).toContain('Repetições');
    expect(html.match(/<input /g)).toHaveLength(4);
    expect(html).not.toContain('<select');
  });
  it('distingue a unidade de entrada sem expor uma seleção de equipamento', () => {
    expect(render('total', createSessionExercise('Supino Reto (Halter)'))).toContain('Peso de um halter');
    expect(render('per_side', { barWeight: '12,5' })).toContain('Por lado · barra de 12,5 kg');
    expect(render('assisted')).toContain('Assistência (kg)');
  });
  it.each(['bodyweight','reps_only','duration','distance'])('não pede kg em %s', mode => {
    const html = render(mode);
    expect(html).not.toContain('Carga (kg)');
    expect(html.match(/<input /g)).toHaveLength(2);
  });
});
