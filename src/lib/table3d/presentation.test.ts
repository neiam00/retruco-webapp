import { tableSnapshot } from '../../../tests/fixtures/table.js';
import { expect, it } from 'vitest';
import type { Card, GameView, Snapshot } from '#lib/protocol.js';
import { dealOrder, dealtFace, peekFace, visualChanges } from './presentation.js';

it('stages the two partner passes before the regular deal and reveals each card only in its permitted view', () => {
  const preview: Card = { suit: 'cups', number: 7 };
  const handCard: Card = { suit: 'clubs', number: 10 };
  const config = { players: 4, target: 12, florRequired: true };
  const playing: GameView = {
    config,
    version: '2',
    revision: 2,
    phase: 'playing',
    handNumber: 1,
    dealer: 0,
    mano: 1,
    turn: 1,
    round: 0,
    vira: { suit: 'coins', number: 11 },
    scores: [0, 0],
    winner: -1,
    handWinner: -1,
    trucoValue: 1,
    mandatoryStack: false,
    seats: Array.from({ length: 4 }, (_, seat) => ({
      seat,
      team: seat % 2,
      remaining: 3,
      plays: [],
    })),
    hand: [{ index: 0, card: handCard, used: false }],
    preview,
    florValid: false,
    legal: [],
    payouts: [],
  };
  const after: Snapshot = {
    code: 'PREV-1234',
    private: true,
    config,
    seat: 0,
    perspective: 0,
    state: playing,
    seats: Array.from({ length: 4 }, (_, seat) => ({ id: String(seat), name: `Player ${seat}` })),
    sequence: 2,
    serverTime: '',
    deadline: '',
    chat: [],
    signals: [],
    events: [],
  };
  const before: Snapshot = {
    ...after,
    sequence: 1,
    state: {
      ...playing,
      revision: 1,
      phase: 'cutting',
      turn: 3,
      vira: undefined,
      hand: [],
      preview: undefined,
    },
  };
  const deal = visualChanges(before, after)[0];
  expect(deal).toMatchObject({ type: 'deal', cutter: 3, dealer: 0 });
  if (deal?.type !== 'deal') throw new Error('Missing deal action');
  expect(deal.slots).toEqual([
    { seat: 1, index: 0, previewer: 3 },
    { seat: 2, index: 0, previewer: 0 },
    { seat: 3, index: 0 },
    { seat: 0, index: 0 },
    { seat: 1, index: 1 },
    { seat: 2, index: 1 },
    { seat: 3, index: 1 },
    { seat: 0, index: 1 },
    { seat: 1, index: 2 },
    { seat: 2, index: 2 },
    { seat: 3, index: 2 },
    { seat: 0, index: 2 },
  ]);
  const first = deal.slots[0];
  const second = deal.slots[1];
  const cutter = { ...after, seat: 3, perspective: 3 };
  const dealer = { ...after, seat: 0, perspective: 0 };
  const recipient = { ...after, seat: 1, perspective: 1 };
  expect(visualChanges({ ...before, seat: 3, perspective: 3 }, cutter, 11)[0]).toMatchObject({
    type: 'deal',
    cut: 11,
  });
  expect(visualChanges(before, after, 11)[0]).toMatchObject({ type: 'deal', cut: undefined });
  expect(peekFace(cutter, first)).toEqual(preview);
  expect(peekFace(dealer, first)).toBeUndefined();
  expect(peekFace(dealer, second)).toEqual(preview);
  expect(peekFace(recipient, first)).toBeUndefined();
  expect(dealtFace(cutter, first)).toBeUndefined();
  expect(dealtFace(recipient, first)).toEqual(handCard);
  expect(dealOrder(2, 0)).toEqual([
    { seat: 1, index: 0 },
    { seat: 0, index: 0 },
    { seat: 1, index: 1 },
    { seat: 0, index: 1 },
    { seat: 1, index: 2 },
    { seat: 0, index: 2 },
  ]);
});

it('reacts to new Truco calls and raises without treating replies or envido as challenges', () => {
  const before = tableSnapshot(4, 2, false);
  const next = structuredClone(before);
  next.events!.push(
    { id: 5, hand: 1, event: { type: 'call', kind: 'truco', seat: 1, amount: 3 } },
    { id: 6, hand: 1, event: { type: 'call', kind: 'envido', seat: 2, amount: 2 } },
    {
      id: 7,
      hand: 1,
      event: { type: 'respond', kind: 'raise', canto: 'truco', seat: 2, amount: 6 },
    },
    { id: 8, hand: 1, event: { type: 'respond', kind: 'accept', canto: 'truco', seat: 3 } },
  );
  expect(
    visualChanges(before, next).filter((action) => action.type === 'canto' && action.truco),
  ).toEqual([
    expect.objectContaining({ seat: 1, label: 'Truco' }),
    expect.objectContaining({ seat: 2, label: 'Quiero y retruco' }),
  ]);
  expect(visualChanges(next, structuredClone(next))).toEqual([]);
});

it('lets the last play and result finish before returning the cards once to the next dealer', () => {
  const before = tableSnapshot(4, 3, false);
  const result = structuredClone(before);
  const game = result.state!;
  game.seats[2].plays.push({
    card: { suit: 'cups', number: 3 },
    present: true,
    burned: false,
    concealed: false,
  });
  game.seats[2].remaining--;
  game.phase = 'hand_over';
  game.handWinner = 0;
  expect(visualChanges(before, result)).toMatchObject([
    { type: 'play', seat: 2 },
    { type: 'result', winner: 0 },
    { type: 'collect', dealer: 0 },
  ]);
  const update = structuredClone(result);
  update.state!.revision++;
  update.state!.scores[0]++;
  expect(visualChanges(result, update)).toEqual([]);
  const cut = structuredClone(update);
  Object.assign(cut.state!, { handNumber: 2, phase: 'cutting', dealer: 0, vira: undefined });
  expect(visualChanges(update, cut)).toEqual([{ type: 'shuffle', seat: 0 }]);
});

it('credits an open vuelta to the new leader, even when a different seat played last', () => {
  const after = tableSnapshot(4, 1, false);
  const before = structuredClone(after);
  before.state!.round = 0;
  before.state!.turn = 3;
  before.state!.seats[3].plays = [];
  const actions = visualChanges(before, after);
  expect(actions).toMatchObject([
    { type: 'play', seat: 3 },
    { type: 'trick', seat: 0, winner: 0, round: 0, card: { number: 1, suit: 'spades' } },
  ]);
  expect(visualChanges(after, structuredClone(after))).toEqual([]);
  after.state!.mandatoryStack = true;
  expect(visualChanges(before, after).map((a) => a.type)).toEqual(['play']);
});

it('does not credit the next third-vuelta player with a hidden pegado or leak the bottom card', () => {
  const before = tableSnapshot(2, 0, false);
  const after = structuredClone(before);
  after.state!.round = 2;
  after.state!.turn = 1;
  const card = { suit: 'cups' as const, number: 7 };
  const revealed = { card, present: true, concealed: false, burned: false };
  after.state!.seats[0].plays.push({ present: true, burned: false, concealed: true }, revealed);
  after.state!.seats[1].plays.push(revealed);
  expect(visualChanges(before, after).map((a) => a.type)).toEqual(['play', 'play']);
});

it('gives one final result to the match winner when envido beats the hand winner', () => {
  const before = tableSnapshot(2, 0, false);
  const after = structuredClone(before);
  Object.assign(after.state!, {
    phase: 'match_over',
    winner: 1,
    handWinner: 0,
    scores: [15, 24],
    payouts: [{ kind: 'envido', team: 1, points: 2 }],
  });
  expect(visualChanges(before, after)).toEqual([
    { type: 'result', winner: 1 },
    { type: 'collect', dealer: 1 },
  ]);
});
