import { describe, expect, it } from 'vitest';
import { buildBenchmarks, evaluatePerformance, liveRecordTypes } from './achievementRules';
import { getExercisePerformance, suggestRow, trainingInsight } from './performanceModel';

const plan = { name: 'Supino reto', sets: '2x8-10', loadMode: 'total' };
const set = (weight, reps = 10, technique) => ({ weight, reps, completed:true, technique });
const row = (...sets) => ({ ...plan, sets });
const session = (time, ...exercises) => ({ dateKey:'2026-12-29', reportSnapshot:{recordedAt:time}, exercises });

describe('Histórico e execução', () => {
  it('mantém a carga no primeiro cartão e o volume acumulado no segundo, sem duplicar XP', () => {
    const history = [session(1,row(set(50)))];
    const current = [row(set(60)),row(set(50,11))];
    const refs = buildBenchmarks(history);
    const live = liveRecordTypes(current,refs);
    expect(live.get(0)).toEqual(['Carga','1RM estimado']);
    expect(new Set(live.get(1))).toEqual(new Set(['Repetições','Volume']));
    expect(evaluatePerformance(current,history).records).toHaveLength(1);
    current[1].sets[0].completed = false;
    expect(liveRecordTypes(current,refs).get(0)).toContain('Volume');
  });
  it('usa a melhor série da sessão mais recente mesmo no mesmo dia', () => {
    const result = getExercisePerformance([session(10,row(set(80))),session(20,row(set(45)),row(set(55)))],plan.name,plan);
    expect(result.lastBestRecord.canonicalLoad).toBe(55);
    expect(result.prRecord.canonicalLoad).toBe(80);
    expect(trainingInsight(result.exercises,plan).comparison).toBe('-25 kg no total');
  });
  it('não desloca a sugestão por aquecimento ou drop set', () => {
    const last = row(set(20,12,'warmup'),set(50),set(30,8,'drop'),set(45));
    expect(suggestRow([],0,last,plan)).toEqual({weight:50,reps:10});
    expect(suggestRow([],1,last,plan)).toEqual({weight:45,reps:10});
    expect(suggestRow([{technique:'warmup'}],1,last,plan)).toEqual({weight:50,reps:10});
    expect(suggestRow([{weight:'42,5'}],0,last,plan)).toEqual({weight:'42,5'});
  });
  it('não sugere série inválida nem progressão com série pendente', () => {
    expect(suggestRow([],0,row(set(50,0)),plan)).toEqual({});
    const hit = row(set(50),set(50));
    expect(trainingInsight([hit,row(...hit.sets,{...set(50),completed:false})],plan).hint).toBe('');
    expect(trainingInsight([hit,{...hit,actualSets:3}],plan).hint).toBe('');
    expect(trainingInsight([hit,hit],{sets:'2x10-8'}).hint).toBe('');
    expect(trainingInsight([hit,hit],plan).hint).toContain('aumento');
  });
});
