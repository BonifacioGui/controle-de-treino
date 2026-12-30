import { fighterArt, stageOf, countByGroup } from './ascent';
import { progress, exerciseId } from './model';

export const order = ['Guardião', 'Estrategista', 'Titã', 'Caçador', 'Berserker', 'Monarca'];
export const equipped = (data, game) => (game.unlocked.includes(data.title) ? data.title : 'Atleta');

export function uniform(fighter, title) {
  const i = order.indexOf(title);
  if (i < 0) return fighterArt(fighter);
  return {
    backgroundImage: 'url(/classes-' + (fighter === 'female' ? 'female' : 'male') + '.webp)',
    backgroundSize: '300% 200%',
    backgroundPosition: (i % 3) * 50 + '% ' + Math.floor(i / 3) * 100 + '%',
  };
}
export function portrait(data, game) {
  const active = equipped(data, game);
  if (!data.rpg) return fighterArt(data.fighter);
  return active !== 'Atleta' && data.look !== 'level'
    ? uniform(data.fighter, active)
    : fighterArt(data.fighter, stageOf(game.level));
}

// The same week's completed work counts after a class change. No repeat rewards.
export function objective(title, game) {
  const entries = game.weekly;
  switch (title) {
    case 'Guardião':
      return ['Treinar em dias diferentes', game.weekDays, game.missions[0][2]];
    case 'Estrategista':
      return ['Completar uma ficha planejada', entries.filter((e) => progress(e).complete).length, 1];
    case 'Titã': {
      const repeated = new Map();
      for (const entry of entries) {
        const seen = new Set();
        for (const row of entry.rows.filter((r) => r.done)) {
          const id = exerciseId(row);
          if (seen.has(id)) repeated.set(id, true);
          seen.add(id);
        }
      }
      return ['Fazer duas séries em três exercícios', repeated.size, 3];
    }
    case 'Caçador':
      return ['Superar uma marca pessoal', entries.filter((e) => game.log.get(e)?.prs.length).length, 1];
    case 'Berserker':
      return ['Causar dano ao chefe', entries.reduce((n, e) => n + (game.log.get(e)?.damage || 0), 0), 80];
    case 'Monarca':
      return ['Trabalhar quatro grupos musculares', Object.keys(countByGroup(entries)).length, 4];
    default:
      return null;
  }
}

// Each rank is derived from the same activity as the original class goal.
export function mastery(title, game) {
  const paths = game.paths.slice(1, -1);
  const path = paths.find(([name]) => name === title);
  if (!path && title !== 'Monarca') return null;
  const tiers = [1, 2, 4];
  const count = (factor) => paths.filter(([, n, t]) => n >= t * factor).length;
  const rank = tiers.filter((factor) =>
    path ? path[1] >= path[2] * factor : count(factor) === paths.length,
  ).length;
  const factor = tiers[rank] ?? 4;
  const target = path ? path[2] * factor : paths.length;
  return {
    rank,
    target,
    value: path ? Math.min(path[1], target) : count(factor),
    label: path ? path[3] : 'classes no grau ' + (rank === 3 ? 3 : rank + 1),
  };
}
