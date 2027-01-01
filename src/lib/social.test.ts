import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { api } from './api.js';
import { seatChoices, SocialFeed, visibleFriends, type Network } from './social.js';

vi.mock('./api.js', async (original) => ({
  ...(await original<typeof import('./api.js')>()),
  api: vi.fn(),
}));

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('document', { hidden: false });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

const network: Network = {
  self: 'ana',
  hidden: false,
  serverNow: '2026-01-16T16:00:00Z',
  friends: [{ name: 'luis', online: true }],
  incoming: [],
  outgoing: [],
  invites: [],
};

test('an older response cannot restore a friendship removed during refresh', async () => {
  const delayed = Promise.withResolvers<Network>();
  const publish = vi.fn();
  vi.mocked(api)
    .mockReturnValueOnce(delayed.promise)
    .mockResolvedValueOnce({ ...network, friends: [] });
  const feed = new SocialFeed('ana', publish, () => 5000);
  const old = feed.refresh();
  await feed.refresh(true);
  delayed.resolve(network);
  await old;
  expect(publish).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ friends: [] }), false);
  feed.stop();
});

test('background tabs stop advertising online status and changed accounts never see the old inbox', async () => {
  const publish = vi.fn();
  const feed = new SocialFeed('ana', publish, () => 5000);
  vi.mocked(api)
    .mockResolvedValueOnce(network)
    .mockResolvedValueOnce({ ...network, self: 'luis', incoming: ['ana'] });
  await feed.refresh();
  vi.stubGlobal('document', { hidden: true });
  await vi.advanceTimersByTimeAsync(20000);
  expect(api).toHaveBeenCalledTimes(1);
  vi.stubGlobal('document', { hidden: false });
  await feed.refresh();
  expect(publish).toHaveBeenLastCalledWith(null, true);
  feed.stop();
  await vi.advanceTimersByTimeAsync(10000);
  expect(api).toHaveBeenCalledTimes(2);
});

test('a partner is the opposite seat even when the inviter took an odd seat and another seat filled up', () => {
  const invite = {
    id: 'x',
    name: 'ana',
    outgoing: false,
    code: '',
    expiresAt: '2026-01-16T16:00:00Z',
    players: 4,
    target: 12,
    private: true,
    bestOf: 0,
    inviterSeat: 1,
  } as const;
  expect(seatChoices({ ...invite, seats: [0, 3] })).toEqual([
    { seat: 3, partner: true },
    { seat: 0, partner: false },
  ]);
  expect(seatChoices({ ...invite, seats: [0, 2] })).toEqual([
    { seat: 0, partner: false },
    { seat: 2, partner: false },
  ]);
});

test('a pasted username filters case-insensitively and available friends come first', () => {
  expect(
    visibleFriends(
      [
        { name: 'ana', online: false },
        { name: 'panas', online: true },
        { name: 'luis', online: true },
      ],
      ' @ANA ',
    ).map((f) => f.name),
  ).toEqual(['panas', 'ana']);
});
