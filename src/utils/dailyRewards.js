import { earnedSessionXp } from './achievementRules';
import { QUEST_RULES, questsForGoal } from './questSystem';

// Version 4. Only the increase in the day's best performance earns extra XP.
// The cumulative state is rebuilt chronologically, never trusted from storage.
export function scoreDay(score, entry, previous = {}) {
  const before = previous.sets || 0;
  const sets = Math.min(20, before + score.completed);
  let performance = Math.max(previous.performance || 0,
    earnedSessionXp(score) - Math.min(20, score.completed) * 5);
  if (entry.reportSnapshot?.scoringVersion === 5 && score.completed > 0) {
    const planned = Number(entry.reportSnapshot.totalSets);
    const completion = planned > 0 ? Math.min(1, score.completed / planned) : 0;
    const consistency = Math.min(3, entry.reportSnapshot.priorDays || 0) * 5;
    const quality = entry.note?.trim() ? 5 : 0;
    performance = Math.max(previous.performance || 0, 40 + consistency + quality +
      Math.round(40 * completion + 40 * score.relative + 60 * score.progress));
  }
  const claimed = previous.claimed || [];
  const goal = previous.goal || entry.reportSnapshot?.dailyGoal;
  const metrics = {
    hasNote: Boolean(entry.note?.trim()),
    prsBroken: score.records.length,
    totalSets: entry.reportSnapshot?.totalSets,
    completedSets: entry.partial ? 0 : entry.reportSnapshot?.completedSets,
  };
  const newlyCompleted = goal && entry.reportSnapshot?.dailyGoal && score.completed
    ? questsForGoal(goal).filter(q => !claimed.includes(q.type) && QUEST_RULES[q.type](metrics))
    : [];
  const bonusXp = newlyCompleted.reduce((sum, q) => sum + q.reward, 0);
  const claimedQuests = newlyCompleted.map(q => q.type);
  return {
    earnedXp: 5 * (sets - before) + performance - (previous.performance || 0) + bonusXp,
    bonusXp, newlyCompleted, claimedQuests,
    dailyState: { sets, performance, claimed: [...claimed, ...claimedQuests], goal },
  };
}
