// src/utils/workoutUtils.js
import { CATALOG, catalogItem, normalizeExerciseSearch } from '../data/exerciseCatalog';
import { getCanonicalName } from './exerciseParser';
import { normalizeLocalDateKey, parseLocalDateKey } from './dateUtils';
import { parseDecimalInput } from './numberUtils';
// --- FORMATADORES DE TEXTO E NÚMEROS ---

export const cleanString = (str) => {
  if (!str) return "";
  return str.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, ""); 
};

export const safeParseFloat = (val) => {
  return parseDecimalInput(val) ?? 0;
};

// --- CALCULADORAS DE PERFORMANCE ---

export const calculate1RM = (weight, reps) => {
  const w = safeParseFloat(weight);
  const r = safeParseFloat(reps);
  if (w <= 0 || !Number.isInteger(r) || r < 1 || r > 10) return null;
  return r === 1 ? w : Math.round(w * (1 + r / 30));
};

export const getSmartSuggestion = (exerciseName, lastWeight) => {
  if (!lastWeight || lastWeight === 0) return null;
  const name = cleanString(exerciseName);
  const isCompound = /agachamento|leg|supino|terra|remada|desenvolvimento/i.test(name);
  const increment = isCompound ? 5 : 2;
  return Math.round(lastWeight + increment);
};

// --- CÉREBRO DO HISTÓRICO (Otimização de Busca) ---

// A shortened label is safe only if it resolves back to the same movement.
const shortNames = new Map();
const catalogById = new Map(CATALOG.map(item => [item.id, item]));
for (const item of CATALOG) {
  const label = getCanonicalName(item.name);
  shortNames.set(label, shortNames.has(label) ? null : item);
}
for (const id of ['rosca_direta_barra', 'supino_reto_barra', 'supino_inclinado_barra', 'supino_reto_halter', 'supino_inclinado_halter']) {
  const item = catalogById.get(id);
  shortNames.set(getCanonicalName(item.name), item);
}

function resolveMovement(name) {
  const exact = catalogItem(name);
  if (exact) return exact;
  if (/\bsmith\b/i.test(name)) {
    const normalized = normalizeExerciseSearch(name).replace(/\s+(?:no |na )?smith$/, '');
    return catalogItem(normalized + ' no Smith');
  }
  const label = getCanonicalName(name);
  return catalogItem(label) || shortNames.get(label);
}

export function movementKey(name) {
  return resolveMovement(name)?.id || (/smith/i.test(name) ? normalizeExerciseSearch(name) : getCanonicalName(name));
}

const labels = new Map(CATALOG.map(item => {
  const label = getCanonicalName(item.name);
  return [item.id, resolveMovement(label)?.id === item.id ? label : item.name];
}));

export function movementLabel(name) {
  return labels.get(movementKey(name)) || (/smith/i.test(name) ? name : getCanonicalName(name));
}

export const isSameExercise = (currentName, historyName) => Boolean(
  currentName && historyName && movementKey(currentName) === movementKey(historyName)
);

// --- UTILITÁRIOS GERAIS DE TEMPO E DATA (Para o WorkoutView não quebrar) ---

export const formatTime = (totalSeconds) => {
  if (!totalSeconds || isNaN(totalSeconds)) return "00:00";
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  
  if (h > 0) {
    return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  }
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
};

export const parseDateTimestamp = (dateString) => {
  const date = parseLocalDateKey(normalizeLocalDateKey(dateString));
  return date?.getTime() ?? 0;
};

// Calcula o 1RM Ajustado pelo RPE (Reps in Reserve)
export const calculateTrue1RM = (weight, reps, rpe) => {
  const w = parseFloat(weight);
  const r = parseInt(reps);
  const effort = parseFloat(rpe);

  if (!w || !r || w <= 0 || r <= 0) return null;

  // Se não tem RPE preenchido, usa a fórmula padrão (Epley)
  if (!effort || effort < 1 || effort > 10) {
    return Math.round(w * (1 + r / 30));
  }

  // Se tem RPE, calculamos quantas repetições sobraram no tanque (RIR)
  // RPE 10 = 0 sobrando. RPE 8 = 2 sobrando.
  const rir = 10 - effort;
  
  // As repetições "teóricas" que você faria se fosse até a falha
  const theoreticalReps = r + rir;

  // Calcula o 1RM com o potencial máximo daquela série
  return Math.round(w * (1 + theoreticalReps / 30));
};

// Adicione isso ao seu workoutUtils.js
export const parseBrazilianDate = (dateStr) => {
  return parseDateTimestamp(dateStr);
};
