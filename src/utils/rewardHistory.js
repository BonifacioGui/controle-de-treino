import { consistency } from '../features/identity';
import { scoreDay } from './dailyRewards';
import { addBenchmarks, earnedSessionXp, evaluatePerformance } from './achievementRules';
import { applyRelativeDamage, getBossEvolutionStage } from './bossModel';

// Rebuild projections without rewriting historical cloud rows or reissuing missions.
export function projectRewards(history) {
  const references = new Map();
  const days = new Map();
  const preceding = [];
  const credits = new Map();
  const defeats = new Map();
  return [...history].reverse().map(entry => {
    const exercises = entry.exercises || [];
    let result = entry;
    const wins = defeats.get(entry.workoutName) || 0;
    let bossEncounter = entry.bossEncounter;
    const version = entry.reportSnapshot?.scoringVersion;
    if ([3,4,5].includes(version)) {
      const score = evaluatePerformance(exercises, [], references);
      const priorDays = version === 5 ? consistency(preceding,entry.dateKey) : null;
      const daily = version >= 4 ? scoreDay(score, version === 5
        ? {...entry,reportSnapshot:{...entry.reportSnapshot,priorDays}} : entry, days.get(entry.dateKey)) : null;
      if (daily) days.set(entry.dateKey, daily.dailyState);
      const earnedXp = daily?.earnedXp ?? earnedSessionXp(score, entry.bonusXp);
      const prsBroken = score.records.length;
      if (bossEncounter?.metricType === 'relative_v3') {
        const { stage, label } = getBossEvolutionStage(wins);
        const prior = credits.get(entry.workoutName);
        const sameDay = prior && prior.date === entry.dateKey;
        const credit = (sameDay ? prior.start : prior?.next) || 0;
        bossEncounter = applyRelativeDamage({
          ...bossEncounter, evolutionStage: stage, evolutionLabel: label,
          ...(version >= 4 && { consistencyCredit: credit }),
          maxHp: 6000 + (stage - 1) * 250,
        }, score);
        if (version >= 4) {
          const won = bossEncounter.defeated || (sameDay && prior.won);
          const next = won ? 0 : Math.max(sameDay ? prior.next : 0, bossEncounter.nextCredit);
          bossEncounter.nextCredit = next;
          credits.set(entry.workoutName, { date: entry.dateKey, start: credit, next, won });
        }
      }
      result = { ...entry, bonusXp: daily?.bonusXp ?? entry.bonusXp, earnedXp, prsBroken, bossEncounter, reportSnapshot: {
        ...entry.reportSnapshot, ...(version === 5 && {priorDays}), ...(daily && { dailyState: daily.dailyState, claimedQuests: daily.claimedQuests }),
        earnedXp, prsBroken, bossEncounter, records: score.records,
        recordNames: score.records.map(record => record.name),
      } };
    }
    if (bossEncounter?.defeated) defeats.set(entry.workoutName, wins + 1);
    if (preceding.at(-1)?.dateKey !== entry.dateKey) {
      preceding.push({dateKey: entry.dateKey});
      if (preceding.length > 6) preceding.shift();
    }
    addBenchmarks(references, exercises);
    return result;
  }).reverse();
}
