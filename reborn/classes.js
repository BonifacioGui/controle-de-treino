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
