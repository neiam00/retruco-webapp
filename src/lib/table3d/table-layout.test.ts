import { Box3, Euler, Texture, Vector3 } from 'three';
import { expect, it, vi } from 'vitest';
import { TableCards } from './cards.js';
import { seatPoint, seatYaw } from './camera.js';
import { flexAt, letGo, paperAt, playDuration, takeCard, touchFelt } from './card-play.js';
import { cardHeight, cardWidth, feltHeight } from './hand-fan.js';
import { deckSlot, playedSlot, viraSlot } from './table-layout.js';

vi.mock('$app/paths', () => ({ asset: (path: string) => path }));

function footprint(players: number, seat: number, slot: { x: number; z: number; roll: number }) {
  const center = seatPoint(seat, players, slot.x, 0, slot.z);
  const angle = new Euler(-Math.PI / 2, seatYaw(seat, players), slot.roll, 'YXZ');
  const points = [-1, 1].flatMap((x) =>
    [-1, 1].map((y) =>
      new Vector3((x * cardWidth) / 2, (y * cardHeight) / 2, 0)
        .applyEuler(angle)
        .add(new Vector3(center.x, 0, center.z))
        .setY(0),
    ),
  );
  return new Box3().setFromPoints(points);
}

it.each([2, 4])(
  'gives each of %s seats a distinct played lane clear of the deck and vira',
  (players) => {
    const seats = Array.from({ length: players }, (_, seat) => seat);
    const lanes = seats.map((seat) =>
      [0, 1, 2].flatMap((round) =>
        [false, true].flatMap((stacked) =>
          [false, true].map((burned) =>
            footprint(players, seat, playedSlot(players, round, stacked, burned)),
          ),
        ),
      ),
    );
    for (const [seat, lane] of lanes.entries()) {
      const pockets = seats.flatMap((dealer) => [
        footprint(players, dealer, deckSlot),
        footprint(players, dealer, viraSlot),
      ]);
      for (const card of lane) {
        expect(pockets.some((pocket) => card.intersectsBox(pocket))).toBe(false);
        for (const other of lanes.slice(seat + 1)) {
          expect(other.some((neighbor) => card.intersectsBox(neighbor))).toBe(false);
        }
      }
    }
  },
);

it.each([2, 4])(
  'shows the face-up vira partly beneath each of %s possible dealers’ decks',
  (players) => {
    expect(viraSlot.y).toBeGreaterThan(feltHeight);
    expect(deckSlot.y - viraSlot.y).toBeGreaterThan(0.0005);
    expect(deckSlot.y - viraSlot.y).toBeLessThan(0.001);
    expect(viraSlot.z).toBeLessThan(deckSlot.z);
    for (let dealer = 0; dealer < players; dealer++) {
      const vira = footprint(players, dealer, viraSlot);
      const deck = footprint(players, dealer, deckSlot);
      const shared = vira.clone().intersect(deck);
      expect(shared.isEmpty()).toBe(false);
      const size = vira.getSize(new Vector3());
      const overlap = shared.getSize(new Vector3());
      const covered = (overlap.x * overlap.z) / (size.x * size.z);
      expect(covered).toBeGreaterThan(0.22);
      expect(covered).toBeLessThan(0.6);
    }
  },
);

it('keeps the edges above the felt, then slides flat to the correct layer of a pegado', () => {
  for (const round of [1, 2]) {
    const to = playedSlot(4, round, true, false);
    const path = {
      from: { x: 0.02, y: 1.011, z: 0.62, pitch: -0.33, roll: 0.38, scale: 0.86 },
      to,
      under: round === 2 ? playedSlot(4, 1, true, false) : undefined,
      side: 1 as const,
    };
    let previous = paperAt(path, letGo);
    for (let i = 1; i <= 50; i++) {
      const step = paperAt(path, letGo + ((touchFelt - letGo) * i) / 50);
      const edge =
        (Math.abs(Math.sin(step.roll)) * cardWidth + Math.abs(Math.cos(step.roll)) * cardHeight) /
        2;
      expect(step.y - edge * Math.cos(step.pitch)).toBeGreaterThan(feltHeight);
      expect(step.z).toBeLessThan(previous.z);
      expect(step.y).toBeLessThan(previous.y);
      previous = step;
    }
    const slide = paperAt(path, (touchFelt + playDuration) / 2);
    expect(slide.y).toBeCloseTo(to.y, 6);
    expect(slide.pitch).toBeCloseTo(-Math.PI / 2, 6);
    expect(slide.z).toBeGreaterThan(to.z);
    expect(slide.z - to.z).toBeLessThan(previous.z - slide.z);
    const final = paperAt(path, playDuration);
    for (const key of ['x', 'y', 'z', 'roll'] as const) expect(final[key]).toBeCloseTo(to[key], 6);
  }
});

it('lets the free end of a played card flex while its grip stays flat and its cut edge clears the felt', () => {
  const deck = new TableCards(new Texture(), false);
  const { object } = deck.make({ suit: 'clubs', number: 3 });
  const path = {
    from: { x: 0.054, y: 0.92, z: 0.6, pitch: -0.57, roll: -0.19, scale: 0.86 },
    to: playedSlot(4, 0, false, false),
    side: -1 as const,
  };
  const point = new Vector3();
  const rotation = new Euler();
  const stock = object.geometry.getAttribute('position');
  let peak = 0;
  try {
    for (let i = 0; i <= 60; i++) {
      const time = takeCard + ((touchFelt - takeCard) * i) / 60;
      const paper = paperAt(path, time);
      rotation.set(paper.pitch, 0, paper.roll, 'YXZ');
      object.morphTargetInfluences![0] = flexAt(time);
      for (let j = 0; j < stock.count; j++) {
        object.getVertexPosition(j, point);
        const deflection = Math.abs(point.z - stock.getZ(j));
        if (point.y < -0.18 * cardHeight || i === 60) {
          expect(deflection).toBeLessThan(0.0001);
        }
        peak = Math.max(peak, deflection);
        const height = point.applyEuler(rotation).y * paper.scale + paper.y;
        expect(height).toBeGreaterThan(feltHeight);
      }
    }
    expect(peak).toBeGreaterThan(0.002);
    expect(peak).toBeLessThan(0.009);
  } finally {
    deck.dispose();
  }
});
