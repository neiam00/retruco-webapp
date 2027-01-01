import { afterEach, expect, it, vi } from 'vitest';
import type { Leaderboard } from '#lib/protocol.js';
import { loadCup, resultShare } from './cup.js';

const pairs = { players: 4, label: '2 vs 2' } as const;
const board: Leaderboard = {
  start: '2026-12-28T00:00:00-04:00',
  end: '2027-01-04T00:00:00-04:00',
  total: 1,
  leaders: [],
  self: { name: 'ana', rank: 1, games: 2, wins: 1, losses: 1, winRate: 50, applause: 1 },
  duels: [{ name: 'rival', wins: 1, losses: 1 }],
};
afterEach(() => vi.unstubAllGlobals());

it('shares the selected result without exposing duels, then reopens its week after Monday', async () => {
  const share = resultShare(board, pairs, 'https://retruco.test/ranking')!;
  expect(share.text).toContain('ana · Puesto 1');
  expect(share.text).toContain('1 victoria en 2 partidas');
  expect(share.text).toContain('2 vs 2');
  expect(share.text).toMatch(/28.*dic.*2026.*3.*ene.*2027/);
  expect(share.text).not.toContain('rival');
  expect(share.url).toBe('https://retruco.test/ranking?start=2026-12-28&players=4');
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ start: board.end }))
    .mockResolvedValueOnce(Response.json(board));
  vi.stubGlobal('fetch', fetch);
  const reopened = await loadCup(pairs, false, new URL(share.url).searchParams.get('start'));
  expect(reopened).toEqual({ board, previous: true, expired: false });
  expect(fetch.mock.calls.map(([url]) => url)).toEqual([
    '/api/leaderboard?week=current&players=4',
    '/api/leaderboard?week=previous&players=4',
  ]);
});

it('flags an expired link and shows the current board without asking for arbitrary dates', async () => {
  const fetch = vi.fn().mockResolvedValue(Response.json(board));
  vi.stubGlobal('fetch', fetch);
  expect(await loadCup(pairs, false, '2026-12-14')).toEqual({
    board,
    previous: false,
    expired: true,
  });
  expect(fetch).toHaveBeenCalledTimes(1);
});
