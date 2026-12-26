import { expect, it } from 'vitest';
import { seatPoint } from './camera.js';
import { cutApart, dealAt, planDeal, shuffleAt, shuffleDuration } from './deck-motion.js';
import { feltHeight, handFan } from './hand-fan.js';
import { dealOrder } from './presentation.js';
import { deckSlot, viraSlot } from './table-layout.js';

const fan = () => handFan(0, 0.86, 3);

it.each([2, 4])(
  'offers the shuffled pack in the cutter’s reach and swaps the chosen packets at a %i-seat table',
  (players) => {
    const dealer = 0,
      cutter = players - 1;
    const offered = shuffleAt(players, dealer, cutter, shuffleDuration).stock[0];
    const point = seatPoint(dealer - cutter, players, offered.x, offered.y, offered.z);
    for (const cut of [1, 13, 39]) {
      const deal = planDeal(dealer, cutter, dealOrder(players, dealer), cut);
      const [lower, upper] = dealAt(deal, 0, fan).stock;
      expect(lower.x).toBeCloseTo(point.x);
      expect(lower.z).toBeCloseTo(point.z);
      expect(upper.y).toBeGreaterThan(lower.y);
      const [left, right] = dealAt(deal, cutApart, fan).stock;
      expect(right.x - left.x).toBeGreaterThan(0.117);
      expect(right.count).toBe(cut);
      expect(left.count).toBe(40 - cut);
      const [replaced, base] = dealAt(deal, 0.65, fan).stock;
      expect(replaced.count).toBe(left.count);
      expect(replaced.y).toBeGreaterThan(base.y);
    }
  },
);

it.each([2, 4])(
  'draws all %i-seat deliveries and the vira from below the remaining stock',
  (players) => {
    const deal = planDeal(0, players - 1, dealOrder(players, 0));
    const draws = [...deal.deliveries.map((d) => d.start), deal.vira];
    for (const [i, start] of draws.entries()) {
      const before = dealAt(deal, start - 0.001, fan);
      expect(before.cards).toHaveLength(i);
      const frame = dealAt(deal, start, fan);
      const bottom = frame.cards[i],
        pack = frame.stock[0];
      expect(bottom.seat).toBe(pack.seat);
      expect(bottom.y).toBeLessThan(pack.y);
      expect(Math.hypot(bottom.x - pack.x, bottom.z - pack.z)).toBeLessThan(0.001);
      const peeling = dealAt(deal, start + 0.043, fan);
      expect(peeling.cards[i].y).toBeLessThan(peeling.stock[0].y - 0.005);
      expect(peeling.cards[i].x).toBeGreaterThan(peeling.stock[0].x + 0.01);
    }
    for (let i = 0; i < deal.duration * 60; i++) {
      const time = i / 60;
      const frame = dealAt(deal, time, fan);
      expect(frame.stock.reduce((total, p) => total + p.count, frame.cards.length)).toBe(40);
      for (const [j, card] of frame.cards.entries()) {
        const delivery = deal.deliveries[j];
        if (!delivery) continue;
        if (time >= delivery.release && time < deal.gather[delivery.slot.seat])
          expect(card.face).toBe('back');
        if (time >= delivery.arrival && time < deal.gather[delivery.slot.seat]) {
          expect(card.y).toBeCloseTo(feltHeight, 2);
          expect(card.seat).toBe(delivery.slot.seat);
        }
      }
    }
    const result = dealAt(deal, deal.duration, fan);
    expect(result.cards.filter((c) => c.face === 'owner')).toHaveLength(players * 3);
    expect(result.cards.at(-1)).toMatchObject({
      face: 'vira',
      x: viraSlot.x,
      y: viraSlot.y,
      z: viraSlot.z,
    });
    expect(result.stock[0]).toMatchObject({
      count: 40 - 3 * players - 1,
      x: deckSlot.x,
      z: deckSlot.z,
    });
  },
);
