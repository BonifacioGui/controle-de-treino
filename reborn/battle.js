// Affinities only add damage. Every plan can finish every encounter.
export const rivals = [
  {
    name: 'Vigia do Eclipse',
    focus: 'Pernas e glúteos',
    groups: ['Quadríceps', 'Posteriores', 'Glúteos', 'Panturrilhas'],
    frame: 'Eclipse',
    color: '#79d9fa',
  },
  {
    name: 'Vigia Carmesim',
    focus: 'Costas e bíceps',
    groups: ['Costas', 'Bíceps'],
    frame: 'Carmesim',
    color: '#ff6e80',
  },
  {
    name: 'Vigia do Vazio',
    focus: 'Peito e tríceps',
    groups: ['Peito', 'Tríceps'],
    frame: 'Vazio',
    color: '#9faefe',
  },
];
export function battle(damage, base = 500) {
  let wins = 0;
  while (damage >= base + 100 * Math.min(wins, 5)) {
    damage -= base + 100 * Math.min(wins, 5);
    wins++;
  }
  const max = base + 100 * Math.min(wins, 5);
  return {
    ...rivals[wins % rivals.length],
    wins,
    base,
    max,
    health: max - damage,
    phase: damage / max >= 0.7 ? 'Fúria' : damage / max >= 0.35 ? 'Desperto' : 'Vigília',
  };
}

// Estimate the opening fight from a completed month, never from the session being scored.
export function openingHP(samples = []) {
  if (samples.length < 6) return 500;
  const sorted = [...samples].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const median = (sorted[middle] + sorted[sorted.length - 1 - middle]) / 2;
  return Math.min(500, Math.max(300, Math.round((median * 5) / 10) * 10));
}
export function strike({ prior, base, remaining, count, complete, groups, version }) {
  const target = battle(prior, base);
  const normal = Math.min(18, count) * 4 + (complete ? 28 : 0);
  const affinity = version === 2 && complete && target.groups.some((group) => groups[group]?.length) ? 12 : 0;
  const damage = Math.min(remaining, normal + affinity);
  const bonusDamage = Math.max(0, damage - normal);
  const after = battle(prior + damage, base);
  const victory = after.wins > target.wins ? target.name : null;
  return {
    target,
    after,
    damage,
    bonusDamage,
    clipped: damage < normal + affinity,
    victory,
    carry: victory ? damage - target.health : 0,
  };
}
export function equippedFrame(data, game) {
  return data.rpg ? game.frames.find((f) => f.frame === data.frame) : undefined;
}
