import type { Card, Standing } from '#lib/protocol.js';

function badge(name: string, card: Card, detail: string, count: number, goal: number) {
  return { name, card, detail, count, goal, earned: count >= goal };
}

// Recalculate from the selected cup and format so an archived card and a
// downloaded card have the same achievements as the weekly standings.
export function weeklyBadges(player: Standing) {
  return [
    badge('Siete de oros', { suit: 'coins', number: 7 }, '7 victorias', player.wins, 7),
    badge(
      'Mano caliente',
      { suit: 'clubs', number: 3 },
      '3 victorias seguidas',
      player.bestStreak ?? 0,
      3,
    ),
    badge(
      'As de espadas',
      { suit: 'spades', number: 1 },
      'Ganar dejando al rival en cero',
      player.shutouts ?? 0,
      1,
    ),
    badge('Ovación', { suit: 'cups', number: 1 }, '5 aplausos recibidos', player.applause, 5),
  ];
}
