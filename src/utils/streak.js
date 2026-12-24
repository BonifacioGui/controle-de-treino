import { daysBetweenLocalDates, getLocalDateKey } from './dateUtils';

export const calculateStreak = (history, referenceDateKey = getLocalDateKey()) => {
  if (!Array.isArray(history) || history.length === 0) return 0;

  const uniqueDates = [...new Set(history
    .map((entry) => entry?.dateKey)
    .filter((dateKey) => dateKey && (!referenceDateKey || dateKey <= referenceDateKey)))]
    .sort((left, right) => right.localeCompare(left));
  if (uniqueDates.length === 0) return 0;
  const toleranceDays = 3;
  if (referenceDateKey && daysBetweenLocalDates(uniqueDates[0], referenceDateKey) > toleranceDays) {
    return 0;
  }
  let currentStreak = 1;
  for (let i = 0; i < uniqueDates.length - 1; i++) {
    const diffInDays = daysBetweenLocalDates(uniqueDates[i + 1], uniqueDates[i]);
    if (diffInDays <= toleranceDays) {
      currentStreak++;
    } else {
      break;
    }
  }

  return currentStreak;
};
