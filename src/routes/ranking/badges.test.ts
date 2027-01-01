import { expect, it } from 'vitest';
import { weeklyBadges } from './badges.js';

it('keeps the streak badge after a defeat and counts each achievement independently', () => {
  const player = {
    name: 'ana',
    rank: 2,
    games: 10,
    wins: 6,
    losses: 4,
    winRate: 60,
    applause: 5,
    streak: 0,
    bestStreak: 3,
    shutouts: 0,
  };
  const earned = weeklyBadges(player).filter((badge) => badge.earned);
  expect(earned.map((badge) => badge.name)).toEqual(['Mano caliente', 'Ovación']);
  const afterWin = weeklyBadges({ ...player, games: 11, wins: 7, streak: 1, shutouts: 1 });
  expect(afterWin.filter((badge) => badge.earned)).toHaveLength(4);
});
