import { getLocalDateKey } from './dateUtils';
import { readUserStoredJSON, STORAGE_KEYS, writeUserStoredJSON } from './storage';
import { getExercisePerformance } from './performanceModel';
import { QUEST_RULES } from './questRules';

const focus = { id: 'focus', title: 'Plano cumprido', desc: 'Conclua o treino sem pular exercícios', reward: 60, type: 'perfect_focus' };
const note = { id: 'q3', title: 'Diário de treino', desc: 'Registre uma observação sobre o treino', reward: 40, type: 'note' };
const pr = { id: 'q1', title: 'Evolução pessoal', desc: 'Supere uma marca anterior em um exercício', reward: 60, type: 'pr' };

export function eligibleQuests(workout, history = []) {
  const hasReference = (workout?.exercises || []).some(ex =>
    getExercisePerformance(history, ex.name, ex).prRecord);
  return hasReference ? [focus, note, pr] : [focus, note];
}

// The second slot alternates only when there is a comparable record.
export function dailyGoals(date, workout, history = []) {
  const today = history.find(row => row.dateKey === date && row.reportSnapshot?.dailyGoal);
  if (today) return today.reportSnapshot.dailyGoal;
  if (Number(date.slice(-2)) % 2 === 0) return focus.type;
  const pool = eligibleQuests(workout, history.filter(row => row.dateKey < date));
  return pool.includes(pr) ? pr.type : focus.type;
}

export function questsForGoal(goal) {
  return [goal === pr.type ? pr : focus, note];
}

export const generateDailyQuests = (userId, workout, history = []) => {
  if (!userId) return [];
  const date = getLocalDateKey();
  const goal = dailyGoals(date, workout, history);
  const claimed = new Set(history.filter(row => row.dateKey === date)
    .flatMap(row => row.reportSnapshot?.claimedQuests || []));
  const quests = questsForGoal(goal).map(q => ({ ...q, completed: claimed.has(q.type) }));
  const saved = readUserStoredJSON(userId, STORAGE_KEYS.questData, {});
  if (saved.date !== date || JSON.stringify(saved.quests) !== JSON.stringify(quests)) {
    writeUserStoredJSON(userId, STORAGE_KEYS.quests, quests);
    writeUserStoredJSON(userId, STORAGE_KEYS.questData, { date, quests });
    window.dispatchEvent(new Event('quest_update'));
  }
  return quests;
};

export { QUEST_RULES };
