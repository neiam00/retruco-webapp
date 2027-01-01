import { seatPoint, seatYaw } from './camera.js';
import { cardHeight, feltHeight, fanGrip, fanOffset, fanSlot, type HandFan } from './hand-fan.js';
import { deckLayerSpacing as sheet, deckSlot, viraSlot } from './table-layout.js';
import type { DealSlot } from './presentation.js';

// All distances are metres in the named seat's frame. The pack origin is
// the centre of its bottom sheet, never the centre of the whole block.
const flat = -Math.PI / 2;
const cloth = feltHeight + 0.001;
const half = cardHeight / 2;
export const packSize = 40;
export interface Paper {
  x: number;
  y: number;
  z: number;
  pitch: number;
  angle: number;
}
export interface Packet extends Paper {
  seat: number;
  count: number;
  bend?: number;
}
export interface DeckGrip {
  x: number;
  y: number;
  z: number;
  pitch: number;
  roll: number;
  open: number;
  weight: number;
  pronation?: number;
}
export interface Handling {
  left?: DeckGrip;
  right?: DeckGrip;
  lean: number;
  turn: number;
  reach?: number;
}
export interface MovingCard extends Paper {
  seat: number;
  roll: number;
  scale: number;
  bend: number;
}
export interface LooseCard extends MovingCard {
  face: 'back' | 'preview' | 'owner' | 'vira';
}
interface Frame {
  stock: Packet[];
  hands: (Handling | undefined)[];
  cards: LooseCard[];
}

const unit = (v: number) => Math.max(0, Math.min(1, v));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export function ease(t: number, from = 0, to = 1) {
  const u = unit((t - from) / (to - from));
  return u * u * (3 - 2 * u);
}
export const bow = (t: number) => 4 * t * (1 - t);
const slide = (t: number) => 1 - (1 - unit(t)) ** 2;
const table = (x: number, z: number, angle = 0): Paper => ({ x, y: cloth, z, pitch: flat, angle });
function between(a: Paper, b: Paper, t: number, lift = 0): Paper {
  return {
    x: mix(a.x, b.x, t),
    y: mix(a.y, b.y, t) + bow(t) * lift,
    z: mix(a.z, b.z, t),
    pitch: mix(a.pitch, b.pitch, t),
    angle: mix(a.angle, b.angle, t),
  };
}

// Locate a point on the paper, including its slope. Positive depth runs
// from the bottom of the pack toward the dealer's thumb on top.
function offset(p: Paper, right: number, up: number, depth: number) {
  const s = Math.sin(p.pitch),
    c = Math.cos(p.pitch);
  const x = right,
    z = up * s + depth * c;
  const sin = Math.sin(p.angle),
    cos = Math.cos(p.angle);
  return { x: p.x + x * cos + z * sin, y: p.y + up * c - depth * s, z: p.z + z * cos - x * sin };
}
function hold(p: Paper, side: -1 | 1, weight = 1, open = 0.7, span = 0.042): DeckGrip {
  const pos = offset(p, side * span, -0.017, 0.005);
  return {
    ...pos,
    // The right hand turns farther onto its little-finger edge.
    y: Math.max(pos.y, cloth + (side === 1 ? 0.047 : 0.043)),
    pitch: p.pitch + 0.095,
    roll: p.angle - side * 0.22,
    weight,
    open,
  };
}
export function blendHand(a: DeckGrip, b: DeckGrip, t: number, lift = 0): DeckGrip {
  return {
    x: mix(a.x, b.x, t),
    y: mix(a.y, b.y, t) + lift * bow(t),
    z: mix(a.z, b.z, t),
    pitch: mix(a.pitch, b.pitch, t),
    roll: mix(a.roll, b.roll, t),
    open: mix(a.open, b.open, t),
    weight: mix(a.weight, b.weight, t),
    pronation: mix(a.pronation ?? 0, b.pronation ?? 0, t),
  };
}
export function relative(p: Paper, from: number, to: number, players: number) {
  const d = from - to;
  const { x, y, z } = seatPoint(d, players, p.x, p.y, p.z);
  const angle = p.angle + seatYaw(d, players);
  return { x, y, z, pitch: p.pitch, angle: Math.atan2(Math.sin(angle), Math.cos(angle)) };
}
// Rotate a face-down packet by the shortest path. Both ends of the back
// have the same print, so a half-turn is already in registration.
function slideTo(a: Paper, b: Paper, t: number) {
  const angle = b.angle - Math.PI * Math.round((b.angle - a.angle) / Math.PI);
  return between(a, { ...b, angle }, slide(t));
}

export const shuffleStart = table(0, 0.488, Math.PI / 2);
export const cutSpot = table(0.032, 0.465);
export const shuffleDuration = 1.74;
export const beginSplit = 0.205;

// A returned pack is already between the incoming dealer's thumbs.
export function squaredGrip(side: -1 | 1): DeckGrip {
  return {
    x: side * (half - 0.019),
    y: cloth + (side === 1 ? 0.046 : 0.041),
    z: 0.504,
    pitch: flat + 0.16,
    roll: -side * 0.26,
    open: 0.53,
    weight: 1,
  };
}
export const riffleStart = 0.762;
export const cutApart = 0.402;
export const cutTogether = 0.669;
export const viraLands = 0.512;

// A table riffle. The hands raise the inner corners, the thumbs release
// alternating leaves, then the heels push both halves flush and offer the pack.
export function shuffleAt(players: number, dealer: number, cutter: number, t: number): Frame {
  const hands: Handling[] = [];
  const stock: Packet[] = [];
  const reach = ease(t, 0, beginSplit);
  const split = ease(t, beginSplit, 0.525);
  const tension = ease(t, 0.5, 0.76);
  const square = ease(t, 1.045, 1.323);
  const down = ease(t, 1.27, 1.415);
  const offer = ease(t, 1.36, 1.495);
  const release = ease(t, 1.49, 1.65);
  const push = table(-0.079, 0.396, Math.PI / 2);
  const rest = relative(cutSpot, cutter, dealer, players);
  const motion: Handling = { lean: reach * (1 - ease(t, 1.5, 1.74)), turn: 0.12 * offer };
  hands[dealer] = motion;
  for (const side of [-1, 1] as const) {
    const top = side === 1;
    const gap = 0.098 * split - 0.018 * tension - 0.08 * square;
    const base =
      cloth +
      (top ? 20 * sheet * (1 - split) : 0) +
      (top ? 0.081 : 0.034) * bow(split) +
      0.029 * split * (1 - down);
    const pressure = tension * (1 - ease(t, 0.79, 1.055));
    const grip = squaredGrip(side);
    grip.x += side * (gap + (top ? 0.008 : 0.004) * split) - 0.079 * offer;
    grip.y = Math.max(grip.y, base + 0.009 + 0.011 * pressure);
    grip.z += side * 0.016 * bow(split) - 0.092 * offer;
    grip.pitch += pressure * 0.21;
    grip.roll -= side * 0.14 * pressure;
    grip.open += 0.19 * split + 0.42 * release;
    grip.weight = reach * (1 - release);
    if (top) motion.right = grip;
    else motion.left = grip;
    if (t >= 1.36) continue;
    for (let i = 0; i < 20; i++) {
      const layer = i * 2 + (top ? 1 : 0);
      const fall = ease(t, riffleStart + layer * 0.006, riffleStart + 0.066 + layer * 0.006);
      const tilt = 0.33 * tension * (1 - fall);
      const angle = side * (Math.PI / 2 - 0.075 * tension * (1 - square));
      // Pivot around the gripped outside edge. Each free tip curves
      // against the thumb before springing off into the interleave.
      const drop = 0.012 * tension * (1 - fall);
      stock.push({
        seat: dealer,
        count: 1,
        x: side * (gap + half * (1 - Math.cos(tilt))),
        z: 0.488 + side * 0.016 * bow(split) + 0.0019 * Math.sin(layer * 3.7) * fall * (1 - square),
        y: base + mix(i, layer, fall) * sheet + half * Math.sin(tilt) + drop,
        angle,
        pitch: flat + tilt,
        bend: -1.75 * tension * (1 - fall) + 0.48 * bow(fall),
      });
    }
  }
  if (t >= 1.36) {
    const pack =
      t <= 1.495 ? between(shuffleStart, push, offer) : slideTo(push, rest, (t - 1.495) / 0.245);
    stock.push({ ...pack, seat: dealer, count: packSize });
  }
  return { stock, hands, cards: [] };
}

interface Delivery {
  slot: DealSlot;
  by: number;
  start: number;
  release: number;
  ready: number;
  touch: number;
  arrival: number;
}
export interface Deal {
  dealer: number;
  cutter: number;
  cutPoint: number;
  players: number;
  deliveries: Delivery[];
  lift: number;
  gather: number[];
  vira: number;
  duration: number;
}

export function planDeal(dealer: number, cutter: number, slots: DealSlot[], point?: number): Deal {
  const cutPoint =
    point && Number.isInteger(point) && point > 0 && point < packSize ? point : packSize / 2;
  const players = slots.length / 3;
  const lift = players === 4 ? 1.19 : 1.01;
  let next = lift + 0.194;
  const gather = Array<number>(players).fill(0);
  const deliveries = slots.map((slot, i) => {
    const by = slot.previewer ?? dealer;
    const start = by === cutter && slot.previewer !== undefined ? 0.741 : next;
    const release = start + (slot.previewer !== undefined ? 0.415 : 0.136);
    const touch = release + (by === slot.seat ? 0.14 : 0.183);
    const arrival = touch + 0.107;
    // Let the throwing wrist recover before gripping the next bottom
    // corner. The cutter can take longer after the first private pass.
    const ready = release + (by === dealer ? 0.139 + 0.005 * Math.sin(i * 3.5) : 0.245);
    if (by === dealer) next = ready;
    gather[slot.seat] = arrival;
    return { by, slot, start, release, ready, touch, arrival };
  });
  // The dealer needs both hands free to turn the vira and park the pack.
  gather[dealer] = next + 0.56;
  return {
    players,
    dealer,
    cutter,
    cutPoint,
    deliveries,
    lift,
    gather,
    vira: next,
    duration: gather[dealer] + 0.82,
  };
}

const pickup = table(-0.052, 0.472);
const joined = table(0.06, 0.468, -0.044);
const passed = table(0.092, 0.417, -0.115);

function cut(frame: Frame, deal: Deal, t: number) {
  const { cutter, dealer, players, lift, cutPoint } = deal;
  const reach = ease(t, 0, 0.192);
  const apart = ease(t, 0.164, cutApart);
  const replace = ease(t, 0.395, cutTogether);
  const ready = ease(t, cutTogether, 0.792);
  const pass = ease(t, 0.818, 0.924);
  const shift = players === 4 ? 0.924 : 0.792;
  const upper = between(cutSpot, table(0.137, 0.465, 0.076), apart, 0.074);
  upper.y += sheet * (packSize - cutPoint) * (1 - apart);
  const lower = between(cutSpot, table(-0.064, 0.478, -0.09), apart, 0.008);
  const bottom = between(upper, joined, replace);
  const top = between(lower, joined, replace, 0.082);
  top.y += sheet * cutPoint * replace;
  const liftTo = { ...joined, y: 0.88, pitch: -1.33 };
  const together =
    players === 4
      ? between(between(joined, liftTo, ready), passed, pass)
      : between(joined, passed, ready);
  if (t < cutTogether) {
    frame.stock.push(
      { ...top, seat: cutter, count: packSize - cutPoint },
      { ...bottom, seat: cutter, count: cutPoint },
    );
  } else if (t < shift) {
    frame.stock.push({ ...together, seat: cutter, count: packSize });
  } else if (t < lift) {
    const destination = relative(pickup, dealer, cutter, players);
    frame.stock.push({
      ...slideTo(passed, destination, (t - shift) / (lift - shift)),
      seat: cutter,
      count: packSize,
    });
  }
  const weight = 1 - ease(t, shift, shift + 0.2);
  const fromLeft = hold(top, -1, reach, 0.72, 0.051),
    fromRight = hold(bottom, 1, reach, 0.72, 0.052);
  frame.hands[cutter] = {
    lean: reach * (1 - ease(t, lift, lift + 0.21)),
    turn: -0.14 * apart + 0.22 * replace,
    left: blendHand(fromLeft, hold(together, -1, weight, 1, 0.056), ease(t, 0.617, 0.712)),
    right: blendHand(fromRight, hold(together, 1, weight, 0.72, 0.047), ease(t, 0.617, 0.712)),
  };
}

// Rock the pack a few degrees as the left thumb restrains the top. A new
// bottom sheet occupies the previous sheet's space as the fingers relax.
function inPalm(deal: Deal, t: number): Paper {
  const raise = ease(t, deal.lift, deal.lift + 0.19);
  const beat = deal.deliveries.find((d) => d.by === deal.dealer && t >= d.start && t < d.release);
  const pressure = beat ? bow(unit((t - beat.start) / 0.115)) : 0;
  const palm = {
    x: -0.064 - 0.009 * pressure,
    y: 0.921 + pressure * 0.008,
    z: 0.497 + pressure * 0.007,
    pitch: -1.35 + 0.045 * pressure,
    angle: -0.19 - 0.04 * pressure,
  };
  const square = ease(t, deal.vira, deal.vira + 0.29);
  const take = ease(t, deal.vira + 0.29, deal.vira + 0.453);
  const set = between({ ...palm, x: 0.067, pitch: -1.48, angle: 0 }, table(0.2, 0.417, 0.05), take);
  return between(between(pickup, palm, raise), set, square);
}

function handOff(frame: Frame, d: Deal, t: number) {
  const { dealer, lift, vira } = d;
  const reach = ease(t, lift - 0.19, lift);
  const finish = ease(t, vira + 0.28, vira + 0.56);
  const p = inPalm(d, t);
  const park = slideTo(
    p,
    { ...deckSlot, angle: deckSlot.roll, pitch: flat },
    (t - vira - 0.453) / 0.177,
  );
  const pack = t < vira + 0.453 ? p : park;
  if (t >= lift) frame.stock.push({ ...pack, seat: dealer, count: packSize });
  // As bottom cards leave, the left thumb closes against the thinning pack.
  const dealt = d.deliveries.reduce(
    (count, draw) => count + ease(t, draw.start, draw.start + 0.1),
    0,
  );
  const left = hold(p, -1, reach, 1.14 - dealt * 0.024, 0.057);
  left.y += 0.006 - dealt * 0.00035;
  const right = blendHand(
    hold(p, 1, reach, 0.88),
    pinch(p),
    ease(t, lift + 0.1, lift + 0.19) * (1 - ease(t, vira + 0.04, vira + 0.28)),
  );
  // The left hand goes straight to the dealer’s own pile. Let the
  // right palm finish pushing the pack, then swing over to meet it.
  const crossing = ease(t, vira + 0.453, vira + 0.713);
  const waitingLeft = hold(pocket(d, { seat: dealer, index: 0 }), -1, 1, 0.52, 0.034);
  const waitingRight = hold(pocket(d, { seat: dealer, index: 2 }), 1, 1, 0.52, 0.034);
  frame.hands[dealer] = {
    left: blendHand(left, waitingLeft, finish, 0.038),
    right: blendHand(right, waitingRight, crossing, 0.092),
    lean: reach * (0.85 + 0.09 * finish),
    turn: mix(-0.07 - 0.14 * ease(t, vira, vira + 0.4), 0.1, finish),
  };
}

function pocket(d: Deal, slot: DealSlot): Paper {
  const side = slot.index - 1;
  return {
    ...table(
      (slot.seat === d.dealer ? -0.205 : 0) + side * 0.023,
      0.456 + side * 0.006,
      -side * 0.09,
    ),
    y: cloth + slot.index * sheet,
  };
}

function loose(seat: number, p: Paper, face: LooseCard['face'] = 'back', bend = 0): LooseCard {
  return { ...p, seat, scale: 1, roll: 0, bend, face };
}

// The fingertips catch the exposed lower corner. Pull it sideways and
// down so even a throw to the left passes UNDER the packet in the palm.
function under(p: Paper, t: number): Paper {
  const q = offset(p, 0.122 * t, 0.012 * t, -0.044 * t);
  return { ...q, pitch: mix(p.pitch, -1.54, t), angle: mix(p.angle, -0.035, t) };
}
function pinch(p: Paper): DeckGrip {
  return {
    ...offset(p, 0.044, -0.018, 0),
    pitch: p.pitch + 0.08,
    roll: p.angle - 0.21,
    weight: 1,
    open: 0.58 * ease(-p.pitch, 0.5, 1.38),
  };
}

function pitchCard(frame: Frame, deal: Deal, d: Delivery, t: number) {
  const { by, slot, start, release, ready, touch, arrival } = d;
  const pass = slot.previewer !== undefined;
  const pile = pocket(deal, slot);
  const end = relative(pile, slot.seat, by, deal.players);
  const direction = by === slot.seat ? -0.85 : end.x * 1.18;
  const wrist = {
    x: 0.063 + 0.051 * direction,
    y: 0.864,
    z: 0.432 + 0.058 * Math.abs(direction),
    pitch: -1.55,
    angle: -direction * 0.32,
  };
  const spin = 0.09 * Math.cos(slot.index * 3 + slot.seat);
  const distance = touch - release + (arrival - touch) / 2;
  const vx = (end.x - wrist.x) / distance,
    vz = (end.z - wrist.z) / distance;
  const grip = frame.hands[by];
  if (t < release) {
    const pull = ease(t, start, start + (pass ? 0.103 : 0.094));
    const packet = by === deal.dealer ? inPalm(deal, t) : frame.stock.at(-1)!;
    // Once the cutter has drawn the preview, the left hand slides
    // the stock away independently of the right hand's pass.
    const peeled = under(
      by === deal.cutter && t > start + 0.06 ? { ...joined, y: 0.88, pitch: -1.33 } : packet,
      pull,
    );
    const study = { x: 0.091, y: 1.027, z: 0.534, pitch: -0.42, angle: -0.12 };
    const peek = pass
      ? ease(t, start + 0.055, start + 0.18) * (1 - ease(t, start + 0.282, release))
      : 0;
    const out = between(peeled, study, pass ? ease(t, start + 0.055, start + 0.18) : 0);
    const span = pass ? 0.141 : 0.074;
    const f = unit(1 + (t - release) / span);
    const p = between(out, wrist, ease(f), 0.009);
    // Hermite endpoint tangent matches the free card's horizontal speed.
    const tangent = f * f * (f - 1) * span;
    p.x += vx * tangent;
    p.z += vz * tangent;
    const hand = pinch(p);
    if (pass) {
      // Roll the actual paper from face down to the private view and
      // back. Keep the pinch near the short axis as the card turns.
      p.pitch += Math.PI * (1 - peek);
      const contact = offset(p, 0.044, -0.018 * (2 * peek - 1), 0);
      Object.assign(hand, contact);
    }
    if (grip) {
      grip.right = hand;
      grip.turn -= direction * 0.14 * f;
    }
    return loose(by, p, peek > 0 ? 'preview' : 'back', -0.62 * bow(pull) + 0.31 * bow(f));
  }

  const after = t - release;
  if (grip && t < ready) {
    const follow = pinch(wrist);
    const drift = slide(after / 0.042);
    follow.x += vx * 0.013 * drift;
    follow.z += vz * 0.013 * drift;
    follow.open = mix(follow.open, 1, ease(after, 0, 0.04));
    const returnTo = by === deal.dealer ? pinch(inPalm(deal, t)) : hold(passed, 1, 0);
    const back = ease(t, release, ready);
    grip.right = blendHand(follow, returnTo, back, 0.023);
    grip.turn -= direction * 0.14 * (1 - back);
  }
  if (t >= arrival) return loose(slot.seat, pile);
  // Ballistic flight followed by a friction-limited slide. During the
  // skid all four corners lie flat, including on the second and third cards.
  const remaining = Math.max(0, touch - t);
  const skid = unit((t - touch) / (arrival - touch));
  const left = remaining + 0.5 * (arrival - touch) * (1 - skid) ** 2;
  const air = remaining / (touch - release);
  const p = slideTo(wrist, end, 1 - Math.sqrt(left / distance));
  p.y = mix(pile.y, wrist.y, air) + 4.905 * remaining * (touch - release - remaining);
  p.pitch = mix(flat, wrist.pitch, air);
  p.angle += spin * bow(air);
  return loose(by, p, 'back', 0.38 * bow(air));
}

function gather(frame: Frame, deal: Deal, slot: DealSlot, t: number, fan: HandFan): LooseCard {
  const { index, seat } = slot;
  const reach = seat === deal.dealer ? 1 : ease(t, 0, 0.211);
  const draw = ease(t, 0.208, 0.379);
  const turn = ease(t, 0.302, 0.645);
  const spread = ease(t, 0.365, 0.645);
  const p = pocket(deal, slot);
  // Keep the papers in contact with the felt until the three corners
  // meet. Turn toward the owner while opening the fan between both thumbs.
  const start = between(p, table(fan.x * 0.46 + (index - 1) * 0.01, 0.501), draw);
  start.y = p.y;
  const target = fanSlot(fan, fanOffset(fan, index, false));
  const pitch = mix(Math.PI / 2, fan.pitch, turn);
  const card = loose(
    seat,
    {
      x: mix(start.x, target.x, spread),
      y: mix(start.y, target.y, turn) + 0.106 * bow(turn),
      z: mix(start.z, target.z, turn),
      pitch,
      angle: start.angle * (1 - turn),
    },
    turn > 0.17 ? 'owner' : 'back',
    -0.36 * bow(turn),
  );
  card.scale = mix(1, fan.scale, turn);
  card.roll = target.roll * spread;
  if (index !== 1) {
    const side = index === 0 ? -1 : 1;
    const hands = (frame.hands[seat] ??= { lean: 0, turn: 0 });
    hands.lean = reach * (1 - turn) * 0.94;
    hands.turn = -p.x * 0.5;
    const waiting = hold(start, side, reach, 0.52, 0.034);
    const resting =
      seat === deal.dealer && side === 1
        ? blendHand(hands.right!, waiting, ease(t, 0.112, 0.181))
        : waiting;
    const take = fanGrip(
      { scale: card.scale, upY: Math.cos(pitch), upZ: Math.sin(pitch) },
      card,
      side,
    );
    const close: DeckGrip = {
      ...take,
      open: 0,
      weight: 1,
      pitch: Math.min(0, pitch),
      roll: card.roll,
    };
    const hand = blendHand(resting, close, ease(turn, 0.065, 0.49), 0.009);
    // Begin uncurling the wrist as the fingertips slide underneath.
    const rotate = ease(t, 0.266, 0.537);
    hand.pitch = mix(resting.pitch, close.pitch, rotate);
    hand.y += 0.016 * bow(rotate);
    if (side === -1) hands.left = hand;
    else hands.right = hand;
    if (fan.singleHand) {
      if (side === -1) {
        // The left thumb moves to the shared corners before the right
        // hand lets go and drops back to the rail in a separate beat.
        const support = fanGrip(fan, fanSlot(fan, fanOffset(fan, 2, false)), 1);
        const cover = ease(turn, 0.48, 1);
        hand.x = mix(hand.x, support.x, cover * 0.5);
        hand.y = mix(hand.y, support.y, cover * 0.5);
        hand.z = mix(hand.z, support.z, cover * 0.5);
        hand.roll = mix(hand.roll, fan.cant, cover);
      } else hand.weight *= 1 - ease(t, 0.514, 0.806);
    }
  }
  return card;
}

// The dealer turns the next bottom card in the right fingers, skims it
// along the felt and sets the remaining stock over its near edge.
function turnVira(frame: Frame, d: Deal, t: number) {
  const age = t - d.vira;
  const pull = ease(age, 0, 0.111);
  const flip = ease(age, 0.074, 0.334);
  const release = ease(age, 0.247, 0.332);
  const end = { ...viraSlot, angle: viraSlot.roll, pitch: flat };
  const raised = under(inPalm(d, t), pull);
  const p = between(raised, { ...table(0.294, 0.355), y: 0.855 }, flip, 0.081);
  const card = between(p, end, slide((age - 0.334) / (viraLands - 0.334)));
  card.pitch = mix(raised.pitch + Math.PI, flat, flip);
  if (age < 0.453) {
    const dealer = frame.hands[d.dealer]!;
    const grip = pinch({ ...p, pitch: mix(raised.pitch, flat, flip) });
    grip.x -= release * 0.047;
    grip.z += release * 0.055;
    grip.open = mix(grip.open, 1, release);
    dealer.right = blendHand(grip, dealer.right!, ease(age, 0.334, 0.453), 0.03);
  }
  return loose(d.dealer, card, 'vira', 0.5 * bow(flip));
}

export function dealAt(deal: Deal, t: number, fanFor: (seat: number) => HandFan): Frame {
  const frame: Frame = { stock: [], hands: [], cards: [] };
  if (t < deal.lift + 0.24) cut(frame, deal, t);
  if (t >= deal.lift - 0.19) handOff(frame, deal, t);
  for (const d of deal.deliveries) {
    if (d.start > t) break;
    const gatherTime = t - deal.gather[d.slot.seat];
    frame.cards.push(
      gatherTime >= 0
        ? gather(frame, deal, d.slot, gatherTime, fanFor(d.slot.seat))
        : pitchCard(frame, deal, d, t),
    );
  }
  if (t >= deal.vira) frame.cards.push(turnVira(frame, deal, t));
  // The two cut packets merge before the first card leaves. Keep exactly
  // forty physical sheets in the scene, including previews and the vira.
  const stock = frame.stock.at(-1)!;
  stock.count -= frame.cards.length;
  const peel = t >= deal.vira ? deal.vira : deal.deliveries[frame.cards.length - 1]?.start;
  if (peel !== undefined && t - peel < 0.09) {
    // Separate the drawn leaf from the next bottom face, then let the
    // pack settle back into the palm once the corner is clear.
    Object.assign(stock, offset(stock, 0, 0, sheet * (1 - ease(t - peel, 0, 0.09))));
  }
  return frame;
}
