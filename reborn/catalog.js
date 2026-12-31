import { CATALOG, equipment, exerciseAliases, normalizeExerciseSearch } from '../src/data/exerciseCatalog';
import { EXERCISE_INSTRUCTIONS } from '../src/data/exerciseInstructions';

// Existing Reborn IDs are already stored in sessions, PRs and progression goals.
// The legacy 'pullover' is a straight-arm pull-down. Prefix every new catalog ID.
const existing = new Map(Object.entries({
  puxada_frontal_pulley: 'lat-pull', remada_curvada: 'bent-row', remada_baixa: 'cable-row',
  pull_down: 'pullover', rosca_direta_barra: 'bar-curl', rosca_martelo: 'hammer-curl',
  agachamento_livre: 'squat', leg_press_45: 'press45', cadeira_extensora: 'leg-extension',
  mesa_flexora: 'prone-curl', elevacao_pelvica: 'hip-thrust', panturrilha_em_pe: 'standing-calf',
  supino_reto_barra: 'bench', supino_inclinado_barra: 'incline-bench', crucifixo_halter: 'fly',
  triceps_pulley_barra: 'pushdown', triceps_frances: 'overhead-extension',
}));
const regions = {
  verticalPull: 'Costas', row: 'Costas', straightArmPulldown: 'Costas', bicepsCurl: 'Bíceps',
  squat: 'Quadríceps', legPress: 'Quadríceps', kneeExtension: 'Quadríceps', legCurl: 'Posteriores',
  hipThrust: 'Glúteos', calfRaise: 'Panturrilhas', benchPress: 'Peito', chestFly: 'Peito',
  tricepsPushdown: 'Tríceps', tricepsExtension: 'Tríceps',
};
const normalize = (s) => normalizeExerciseSearch(s).replace(/[^a-z0-9]+/g, ' ').trim();
function gearFor(item) {
  const name = normalize(item.name);
  if (name.startsWith('prancha ')) return 'Peso corporal';
  if (name.includes('anilha')) return 'Anilha';
  if (/^(levantamento terra|remada pendlay|agachamento livre)/.test(name)) return 'Barra';
  const gear = equipment(item);
  return gear === 'Ver preparação' ? 'Equipamento variável' : gear;
}
export const exercises = CATALOG.map((item) => {
  const id = existing.get(item.id) ?? 'catalog:' + item.id;
  const guide = EXERCISE_INSTRUCTIONS[item.name];
  const aliases = exerciseAliases(item.id);
  if (id === 'pullover') aliases.push('pulldown', 'pulldown braços estendidos');
  if (id === 'pushdown') aliases.push('tríceps na polia');
  const gear = gearFor(item);
  const region = regions[guide.family];
  const search = normalize([item.name, ...aliases, item.group, gear, region, ...guide.muscles].join(' '));
  return { ...item, id, gear, aliases, guide, region, search };
});
export const byExercise = new Map(exercises.map((item) => [item.id, item]));
const names = new Map();
for (const item of exercises) {
  for (const name of [item.name, ...item.aliases]) {
    const key = normalizeExerciseSearch(name);
    names.set(key, names.has(key) && names.get(key) !== item.id ? null : item.id);
  }
}
export const resolveCatalogName = (name) => names.get(normalizeExerciseSearch(name));
export function searchExercises(query, group = '', gear = '') {
  const terms = normalize(query).split(' ');
  return exercises.filter((x) => (!group || x.group === group) && (!gear || x.gear === gear) &&
    terms.every((word) => x.search.includes(word)));
}

const families = new Map();
for (const item of exercises) {
  const key = item.guide.family;
  if (!families.has(key)) families.set(key, []);
  families.get(key).push(item);
}
export function alternatives(id, excluded = []) {
  const current = byExercise.get(id);
  if (!current?.guide.family || current.group === 'Cardio') return [];
  return families.get(current.guide.family).filter((x) => x.id !== id && !excluded.includes(x.id) &&
    x.group === current.group && x.guide.family === current.guide.family &&
    x.region === current.region && !['assisted', 'duration'].includes(x.loadMode))
    .sort((a, b) => Number(b.gear === current.gear) - Number(a.gear === current.gear));
}
