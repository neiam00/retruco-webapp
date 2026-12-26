import { expect, it } from 'vitest';
import { seatPoint } from './camera.js';
import { collectionAt, collectionDuration, type Row } from './collection.js';
import { beginSplit, shuffleAt } from './deck-motion.js';
import { fanGrip, fanOffset, fanSlot, handFan } from './hand-fan.js';
import { deckLayerSpacing, deckSlot, playedSlot, viraSlot } from './table-layout.js';

function cardsAtSeat(players: number, seat: number, played: number): Row {
  const fan = handFan(0, 0.86, 3 - played);
  const held = Array.from({ length: fan.count }, (_, i) => ({
    ...fanSlot(fan, fanOffset(fan, i, false)),
    seat,
    pitch: fan.pitch,
    scale: fan.scale,
    angle: 0,
    bend: 0,
  }));
  function grip(side: -1 | 1) {
    const index = side < 0 ? 0 : held.length - 1;
    if (!held[index] || (side > 0 && !index))
      return { x: 0, y: 0, z: 0, pitch: 0, roll: 0, amount: 0, index: -1 };
    return { ...fanGrip(fan, held[index], side), amount: 1, index, pitch: fan.pitch };
  }
  return {
    held,
    grips: { left: grip(-1), right: grip(1) },
    played: Array.from({ length: played }, (_, round) => {
      const p = playedSlot(players, round, seat === 1, round === 1);
      return { x: p.x, y: p.y, z: p.z, angle: p.roll, pitch: -Math.PI / 2 };
    }),
  };
}

it.each([
  { dealer: 1, counts: [0, 0] },
  { dealer: 0, counts: [3, 3] },
  { dealer: 2, counts: [1, 2, 2, 1] },
  { dealer: 0, counts: [3, 3, 3, 3] },
])(
  'returns every card from $counts plays to dealer $dealer for the next riffle',
  ({ dealer, counts }) => {
    const players = counts.length;
    const previous = (dealer + players - 1) % players;
    const rows = counts.map((count, seat) => cardsAtSeat(players, seat, count));
    const plan = { dealer, previous, rows };
    const start = collectionAt(plan, 0);
    const papers = rows.flatMap((r, seat) => [...r.held, ...r.played.map((p) => ({ ...p, seat }))]);
    for (const [i, p] of papers.entries()) {
      const card = start.cards[i];
      expect(card.seat).toBe(p.seat);
      for (const axis of ['x', 'y', 'z', 'pitch', 'angle'] as const)
        expect(card[axis]).toBeCloseTo(p[axis], 6);
    }
    expect(start.cards.at(-1)).toMatchObject({
      seat: previous,
      x: viraSlot.x,
      y: viraSlot.y,
      z: viraSlot.z,
    });
    expect(start.stock[0]).toMatchObject({
      seat: previous,
      x: deckSlot.x,
      y: deckSlot.y,
      z: deckSlot.z,
    });

    // A change of seat reference must never snap a pile across the table.
    const positions = (frame: typeof start) =>
      [...frame.cards, ...frame.stock].map((p) => seatPoint(p.seat, players, p.x, p.y, p.z));
    let prior = positions(start);
    let longest = 0;
    for (let step = 1; step < collectionDuration * 60; step++) {
      const frame = collectionAt(plan, step / 60);
      expect(frame.cards.length + frame.stock[0].count).toBe(40);
      const points = positions(frame);
      for (const [i, p] of points.entries()) {
        const old = prior[i];
        longest = Math.max(longest, Math.hypot(p.x - old.x, p.y - old.y, p.z - old.z));
      }
      prior = points;
    }
    expect(longest).toBeLessThan(0.07);

    const end = collectionAt(plan, collectionDuration);
    const shuffle = shuffleAt(players, dealer, previous, beginSplit);
    const bottom = shuffle.stock[0];
    const block = end.stock[0];
    const heights = Array.from({ length: block.count }, (_, i) => block.y + i * deckLayerSpacing);
    for (const card of end.cards) {
      expect(card.pitch).toBeCloseTo(Math.PI / 2);
      heights.push(card.y);
    }
    for (const packet of [block, ...end.cards]) {
      expect(packet.seat).toBe(dealer);
      expect(packet.x).toBeCloseTo(bottom.x, 5);
      expect(packet.z).toBeCloseTo(bottom.z, 5);
      expect(Math.cos(packet.angle - bottom.angle) ** 2).toBeCloseTo(1, 5);
    }
    // Every card occupies its own layer. The shuffle can start without a re-grip.
    expect(heights).toHaveLength(40);
    heights.sort((a, b) => a - b).forEach((y, i) => expect(y).toBeCloseTo(shuffle.stock[i].y, 6));
    for (const side of ['left', 'right'] as const) {
      const grip = end.hands[dealer][side];
      const next = shuffle.hands[dealer]![side]!;
      for (const axis of ['x', 'y', 'z', 'pitch', 'roll', 'open', 'weight'] as const)
        expect(grip[axis]).toBeCloseTo(next[axis], 5);
    }
  },
);
