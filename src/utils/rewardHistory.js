import { addBenchmarks, earnedSessionXp, evaluatePerformance } from './achievementRules';
import { applyRelativeDamage, getBossEvolutionStage } from './bossModel';

// Rebuild projections without rewriting historical cloud rows or reissuing missions.
export function projectRewards(history) {
  const references = new Map();
  const defeats = new Map();
  return [...history].reverse().map(entry => {
    const exercises = entry.exercises || [];
    let result = entry;
    const wins = defeats.get(entry.workoutName) || 0;
    let bossEncounter = entry.bossEncounter;
    if (entry.reportSnapshot?.scoringVersion === 3) {
      const score = evaluatePerformance(exercises, [], references);
      const earnedXp = earnedSessionXp(score, entry.bonusXp);
      const prsBroken = score.records.length;
      if (bossEncounter?.metricType === 'relative_v3') {
        const { stage, label } = getBossEvolutionStage(wins);
        bossEncounter = applyRelativeDamage({
          ...bossEncounter, evolutionStage: stage, evolutionLabel: label,
          maxHp: 6000 + (stage - 1) * 250,
        }, score);
      }
      result = { ...entry, earnedXp, prsBroken, bossEncounter, reportSnapshot: {
        ...entry.reportSnapshot, earnedXp, prsBroken, bossEncounter, records: score.records,
        recordNames: score.records.map(record => record.name),
      } };
    }
    if (bossEncounter?.defeated) defeats.set(entry.workoutName, wins + 1);
    addBenchmarks(references, exercises);
    return result;
  }).reverse();
}
