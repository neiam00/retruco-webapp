import { describe, expect, it } from 'vitest';
import type { Replay, ReplayFrame } from '#lib/protocol.js';
import { replayTimeline, visibleCard } from './replay.js';

const open: ReplayFrame = {
  hand: 1,
  phase: 'cutting',
  mano: 0,
  turn: 1,
  round: 0,
  scores: [0, 0],
  winner: -1,
  handWinner: -1,
  plays: [],
  events: [],
  payouts: [],
  trucoValue: 1,
};

const match: Replay = {
  code: 'ABCD-4567',
  roomCode: 'DEFG-7890',
  gameNumber: 2,
  ranked: false,
  seat: 1,
  seats: [{ name: 'celia' }, { name: 'luis' }],
  config: { players: 2, target: 12, florRequired: true },
  updatedAt: '2027-01-01T12:00:00Z',
  frames: [open],
};

describe('replay timeline', () => {
  it('keeps the covered move private when a later frame reveals the same card', () => {
    const play = { seat: 0, round: 1, card: { suit: 'spades', number: 1 } as const };
    const covered: ReplayFrame = {
      ...open,
      phase: 'playing',
      plays: [{ ...play, concealed: true }],
      events: [{ type: 'stack', seat: 0 }],
    };
    const reveal: ReplayFrame = { ...covered, plays: [play], events: [{ type: 'play', seat: 1 }] };
    const timeline = replayTimeline({ ...match, frames: [open, covered, reveal] });
    expect(visibleCard(covered.plays[0])).toBeUndefined();
    expect(visibleCard({ ...play, burned: true })).toBeUndefined();
    expect(visibleCard(reveal.plays[0])).toEqual(play.card);
    expect(timeline.steps[1].caption).toContain('tapada');
    expect(timeline.steps[1].caption).not.toContain('espadas');
  });

  it('groups a hand from its cut through the last score, then starts a fresh ledger', () => {
    const trick: ReplayFrame = {
      ...open,
      phase: 'playing',
      events: [{ type: 'call', seat: 1, kind: 'truco', amount: 3 }],
    };
    const end: ReplayFrame = {
      ...open,
      phase: 'hand_over',
      handWinner: 1,
      scores: [0, 1],
      events: [{ type: 'respond', seat: 0, canto: 'truco', kind: 'decline', automatic: true }],
      payouts: [{ kind: 'truco', team: 1, points: 1 }],
    };
    const newHand: ReplayFrame = { ...open, scores: [0, 1], hand: 2, turn: 0 };
    const last: ReplayFrame = {
      ...newHand,
      phase: 'match_over',
      winner: 1,
      scores: [0, 12],
      events: [{ type: 'respond', seat: 0, canto: 'truco', kind: 'accept' }],
      payouts: [{ kind: 'truco', team: 1, points: 11 }],
    };
    const { hands, steps } = replayTimeline({
      ...match,
      frames: [open, trick, end, newHand, last],
    });
    expect(hands).toEqual([
      { number: 1, first: 0, last: 2 },
      { number: 2, first: 3, last: 4 },
    ]);
    expect(steps[1]).toMatchObject({ actor: 'luis', caption: 'Truco' });
    expect(steps[2]).toMatchObject({
      actor: 'Ellos',
      caption: 'Tiempo agotado: No quiero',
      payouts: ['Nosotros +1 · truco'],
    });
    expect(steps[3].payouts).toEqual([]);
    expect(steps[4]).toMatchObject({
      outcome: '¡Ganamos nosotros!',
      payouts: ['Nosotros +11 · truco'],
    });
  });
});
