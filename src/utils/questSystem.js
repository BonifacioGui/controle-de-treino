// src/utils/questSystem.js
import { getSetLoadMode, isCanonicalLoadMode } from './loadModel';
import { QUEST_RULES } from './questRules'; // Importa para usar aqui dentro
import { getLocalDateKey } from './dateUtils';
import { readUserStoredJSON, STORAGE_KEYS, writeUserStoredJSON } from './storage';

const QUEST_POOL = [
  { id: 'q1', title: 'Sobrecarga Crítica', desc: 'Bata 1 Novo PR no treino de hoje', reward: 150, type: 'pr', completed: false },
  { id: 'q2', title: 'Resistência Biológica', desc: 'Treine por mais de 45 minutos', reward: 80, type: 'time_45', completed: false },
  { id: 'q3', title: 'Relatório Tático', desc: 'Escreva uma anotação no final do treino', reward: 40, type: 'note', completed: false },
  { id: 'q4', title: 'Adaptação', desc: 'Use o botão de trocar exercício', reward: 30, type: 'swap', completed: false },
  { id: 'q5', title: 'Força Bruta', desc: 'Levante mais de 2.000kg totais', reward: 100, type: 'volume_2000', completed: false }
];

export function eligibleQuests(workout, history = []) {
  const exercises = workout?.exercises || [];
  const weighted = exercises.some(ex => isCanonicalLoadMode(getSetLoadMode({}, ex)));
  const hasReference = exercises.some(ex => history.some(session =>
    session.exercises?.some(previous => previous.name === ex.name &&
      previous.sets?.some(set => set.completed && getSetLoadMode(set, previous) === getSetLoadMode({}, ex)))));
  return QUEST_POOL.filter(quest => {
    if (quest.type === 'pr') return hasReference;
    if (quest.type === 'volume_2000') return weighted;
    if (quest.type === 'swap') return exercises.some(ex => ex.alternatives?.length);
    return true;
  });
}

export const generateDailyQuests = (userId, workout, history) => {
  if (!userId) return [];
  const today = getLocalDateKey();
  const savedData = readUserStoredJSON(userId, STORAGE_KEYS.questData, {});

  if (savedData.date !== today) {
    const shuffled = eligibleQuests(workout, history);
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    const dailyQuests = shuffled.slice(0, 2);

    const newData = {
      date: today,
      quests: dailyQuests
    };

    writeUserStoredJSON(userId, STORAGE_KEYS.questData, newData);
    writeUserStoredJSON(userId, STORAGE_KEYS.quests, dailyQuests);
    window.dispatchEvent(new Event('quest_update'));
    return dailyQuests;
  }
  return savedData.quests || [];
};

export const validateWorkoutQuests = (sessionData, userId) => {
  if (!userId) return [];
  const dailyQuests = readUserStoredJSON(userId, STORAGE_KEYS.quests, []);
  let questsUpdated = false;

  const updatedQuests = dailyQuests.map(quest => {
    if (quest.completed) return quest;

    const checkRule = QUEST_RULES[quest.type];
    
    if (checkRule && checkRule(sessionData) === true) {
      questsUpdated = true;
      return { ...quest, completed: true };
    }
    return quest;
  });

  if (questsUpdated) {
    writeUserStoredJSON(userId, STORAGE_KEYS.quests, updatedQuests);
    window.dispatchEvent(new Event('quest_update'));
  }
  return updatedQuests;
};

export { QUEST_RULES };
