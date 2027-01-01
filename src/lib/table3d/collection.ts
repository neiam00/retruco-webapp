import {
  blendHand,
  bow,
  ease,
  mix,
  packSize,
  relative,
  shuffleStart,
  squaredGrip,
  type DeckGrip,
  type Handling,
  type MovingCard,
  type Packet,
  type Paper,
} from './deck-motion.js';
import { fanGrip, feltHeight, type HandGrips } from './hand-fan.js';
import { deckLayerSpacing as sheet, deckSlot, viraSlot } from './table-layout.js';

const flat = -Math.PI / 2;
const felt = feltHeight + 0.001;
const at = (x: number, z: number, angle = 0): Paper => ({ x, y: felt, z, pitch: flat, angle });
const oldPack = at(0.24, 0.453, -0.06);
const landing = at(-0.16, 0.426);
const centre = at(0.014, 0.454);
const across = at(0.014, 0.259, 0.045);
const right = at(0.18, 0.421, 0.094);
const uncovered = 1.351;
const viraReturned = 1.856;
const stockArrives = 2.531;
const squared = 2.952;
export const collectionDuration = 3.23;
export const collectionSounds = [
  { time: 0.34, sound: 'sweep' },
  { time: uncovered, sound: 'fan' },
  { time: viraReturned, sound: 'flip' },
  { time: stockArrives, sound: 'cut' },
  { time: squared, sound: 'cut' },
] as const;

// Keep each physical paper in the same array slot from the original
// hand or trick until all the backs meet at the new dealer's hands.
export interface Row {
  played: Paper[];
  held: MovingCard[];
  grips: HandGrips;
}
export interface Collection {
  rows: Row[];
  previous: number;
  dealer: number;
}

function size(row: Row) {
  return row.held.length + row.played.length;
}

function path(a: Paper, b: Paper, u: number, lift = 0): Paper {
  const angle = b.angle - Math.PI * Math.round((b.angle - a.angle) / Math.PI);
  return {
    x: mix(a.x, b.x, u),
    y: mix(a.y, b.y, u) + bow(u) * lift,
    z: mix(a.z, b.z, u),
    pitch: flat,
    angle: mix(a.angle, angle, u),
  };
}
function faceDown(p: Paper, seat: number, index: number): MovingCard {
  return { ...p, seat, pitch: -flat, y: p.y + index * sheet, roll: 0, scale: 1, bend: 0 };
}

// A palm drags the near edge of a row. The thumb is above the paper
// while the pads of the fingers touch the felt.
function press(p: Paper, side: -1 | 1, span = 0.032, near = 0.023): DeckGrip {
  return {
    x: p.x + side * span,
    y: p.y + (side === -1 ? 0.019 : 0.0245),
    z: p.z + near,
    pitch: flat,
    roll: -side * 0.48,
    pronation: 1.84,
    weight: 1,
    open: 0.19,
  };
}
function reachFor(a: DeckGrip, b: DeckGrip, u: number, lift = 0.065) {
  return blendHand(a, b, u, lift);
}

// A palm accelerates the pile over the first part of its path. Friction
// carries it the remaining distance after the fingertips peel away.
function send(a: Paper, b: Paper, t: number, start: number, end: number) {
  const u = Math.max(0, Math.min(1, (t - start) / (end - start)));
  const push = 0.22;
  const travel = u < push ? (u * u) / push : 1 - (1 - u) ** 2 / (1 - push);
  return path(a, b, travel);
}

function closeFan(held: MovingCard[], index: number, pile: Paper, t: number) {
  const count = held.length;
  const card = held[index];
  const spine = held[Math.floor(count / 2)];
  const shut = ease(t, 0, 0.205),
    down = ease(t, 0.118, 0.458);
  const offset = (index - (count - 1) / 2) * 0.003;
  const middle = shut * (1 - down);
  const pitch = mix(card.pitch, -flat, down);
  // Rotate the layer spacing with the closed fan. Its frontmost card
  // ends up underneath without passing through either of its neighbours.
  const layer = index * sheet * shut;
  return {
    ...card,
    x: mix(mix(card.x, pile.x + offset, shut), pile.x, down),
    y:
      mix(mix(card.y, spine.y, shut), pile.y + (count - 1) * sheet, down) +
      0.069 * bow(down) -
      layer * Math.sin(pitch),
    z: mix(mix(card.z, spine.z, shut), pile.z, down) - 0.035 * middle + layer * Math.cos(pitch),
    pitch,
    roll: card.roll * (1 - shut),
    scale: mix(card.scale, 1, down),
    bend: -0.37 * bow(down),
  };
}

function foldGrip(card: MovingCard, grip: HandGrips['left'], pile: Paper, side: -1 | 1, t: number) {
  const follow = fanGrip(
    { scale: card.scale, upY: Math.cos(card.pitch), upZ: Math.sin(card.pitch) },
    card,
    side,
  );
  const close = ease(t, 0, 0.192);
  const finger: DeckGrip = {
    x: mix(grip.x, follow.x, close),
    y: mix(grip.y, follow.y, close),
    z: mix(grip.z, follow.z, close),
    pitch: mix(grip.pitch, -0.23, close),
    roll: mix(grip.roll, 0, close),
    open: 0,
    weight: grip.amount,
  };
  return blendHand(finger, press(pile, side), ease(t, 0.225, 0.445), 0.026);
}

// Draw the outside cards in before picking up the short edge. The
// middle card moves last. Turning the row reverses its stacking order.
function sweep(p: Paper, i: number, n: number, seat: number, pile: Paper, t: number): MovingCard {
  const gather = ease(t, n === 3 && i === 1 ? 0.073 : 0, 0.338);
  const flip = ease(t, 0.322, 0.675);
  const rise = Math.sin(flip * Math.PI);
  const ledge = at(pile.x, 0.277);
  const flatCard = path(p, ledge, gather, 0.0022 * bow(gather));
  return {
    ...flatCard,
    seat,
    x: mix(flatCard.x, pile.x, flip),
    // Keep a sheet's thickness along the moving normal, even upright.
    z: mix(flatCard.z, pile.z, flip) + i * sheet * rise,
    y:
      mix(flatCard.y, pile.y + (n - 1) * sheet, flip) +
      i * sheet * gather * Math.cos(Math.PI * flip) +
      0.106 * rise,
    angle: p.angle * (1 - gather),
    pitch: mix(flat, -flat, flip),
    roll: 0,
    scale: 1,
    bend: rise * 0.48,
  };
}

function sweepGrip(p: Paper, side: -1 | 1, pile: Paper, flip: number) {
  const contact = press(p, side, 0.024, 0.054);
  const take: DeckGrip = {
    x: p.x + side * 0.043,
    y: Math.max(felt + 0.037, p.y - 0.015 * Math.cos(p.pitch)),
    z: p.z - 0.015 * Math.sin(p.pitch),
    pitch: Math.min(-0.1, p.pitch + 0.1),
    roll: -side * 0.19,
    weight: 1,
    open: 0.08,
  };
  const lifted = blendHand(contact, take, ease(flip, 0, 0.35));
  const turn = ease(flip, 0.53, 0.968);
  // Clear the inlaid rail as the forearm rolls across the last card.
  return blendHand(lifted, press(pile, side), turn, 0.04);
}

type Gathering = Required<Handling>;

function collectRow(row: Row, seat: number, pile: Paper, t: number) {
  const { held, played } = row;
  const touch = held.length ? 0.653 : 0.34;
  const sweepTime = t - touch;
  const folded = held.map((_, i) => closeFan(held, i, pile, t));
  const top = { ...pile, y: pile.y + held.length * sheet };
  const swept = played.map((p, i) => sweep(p, i, played.length, seat, top, sweepTime));
  const reach = ease(t, touch - 0.322, touch);
  const lean = ease(t, touch - 0.385, touch - 0.055) * (1 - ease(sweepTime, 0.38, 0.747));
  const hand = (side: -1 | 1) => {
    const left = side === -1;
    const grip = left ? row.grips.left : row.grips.right;
    const base = press(pile, side);
    const initial =
      folded.length && grip.amount
        ? foldGrip(folded[left ? 0 : folded.length - 1], grip, pile, side, t)
        : { ...base, weight: 0 };
    if (!swept.length) return blendHand(initial, base, ease(t, 0.44, 0.71));
    const single = swept.length === 1;
    if (single && !left) return blendHand(initial, base, ease(t, 0.46, 0.8));
    const paper = swept[left ? 0 : swept.length - 1];
    const onCard = sweepGrip(paper, side, pile, ease(sweepTime, 0.322, 0.675));
    return reachFor(initial, onCard, reach, 0.055);
  };
  const hands: Gathering = {
    left: hand(-1),
    right: hand(1),
    lean: 0.76 * ease(t, 0, 0.32) + 0.24 * lean,
    reach: played.length ? lean : 0,
    turn: played.length ? -played[0].x * lean : 0,
  };
  return { cards: [...folded, ...swept], hands };
}

// The previous dealer uncovers the vira, turns it onto the stock, then
// pushes their own three cards over it before passing the whole block.
function returnPack(plan: Collection, local: Paper, hands: Gathering, t: number, count: number) {
  const { previous, dealer, rows } = plan;
  const stockStart = { ...deckSlot, angle: deckSlot.roll, pitch: flat };
  const viraStart = { ...viraSlot, angle: viraSlot.roll, pitch: flat };
  const free = ease(t, 1.108, uncovered);
  const pull = path(stockStart, oldPack, free, 0.004);
  const flip = ease(t, 1.548, viraReturned);
  const cover = ease(t, 1.783, 2.051);
  const turn = path(viraStart, oldPack, flip);
  const destination = relative(landing, dealer, previous, rows.length);
  const pack = send(pull, destination, t, 2.05, stockArrives);
  const vira: MovingCard = {
    ...turn,
    seat: previous,
    pitch: mix(flat, -flat, flip),
    roll: 0,
    scale: 1,
    bend: 0.5 * bow(flip),
    y: mix(viraStart.y, oldPack.y + count * sheet, flip) + 0.105 * Math.sin(Math.PI * flip),
  };
  if (flip === 1) Object.assign(vira, faceDown(pack, previous, count));
  const packet = path(local, { ...pack, y: pack.y + (count + 1) * sheet }, cover, 0.044);
  const after = ease(t, 2.145, 2.456);
  const onPack = press({ ...pull, y: pull.y + count * sheet }, 1, 0.025, 0.043);
  const onVira = sweepGrip(vira, 1, { ...oldPack, y: oldPack.y + (count + 1) * sheet }, flip);
  const hand = reachFor(hands.right, onPack, ease(t, 0.875, 1.108));
  const tracing = reachFor(hand, onVira, ease(t, uncovered, 1.548), 0.047);
  // The left hand places the pile, then stays on this side of the body
  // as the right palm pushes. Ease out of the push as the stock coasts.
  const coast = Math.min(0.072, Math.max(0, t - 2.11));
  const followTime = Math.min(t, 2.11) + coast * (1 - (0.5 * coast) / 0.072);
  const leave = send(oldPack, destination, followTime, 2.05, stockArrives);
  leave.y += (count + 1 + size(rows[previous])) * sheet;
  const follow = press(leave, 1, 0.016, 0.039);
  const releaseLeft = ease(t, 2.037, 2.405);
  const placed = { ...oldPack, y: oldPack.y + (count + 1) * sheet };
  hands.left = blendHand(hands.left, press(t < 2.05 ? packet : placed, -1), ease(t, 1.454, 1.71));
  hands.right = blendHand(tracing, follow, ease(t, 1.82, 2.013));
  hands.left.weight *= 1 - releaseLeft;
  hands.left.open += 0.48 * releaseLeft;
  hands.right.weight *= 1 - after;
  hands.right.open += 0.48 * after;
  // Stay over the rail through the pickup and pass. Sitting upright
  // in between would whip the near elbow across the torso.
  const stretch = ease(t, 0.79, 1.112) * (1 - ease(t, 1.986, 2.456));
  hands.lean = Math.max(hands.lean * (1 - after), stretch);
  hands.reach = Math.max(hands.reach, stretch);
  hands.turn -= stretch * mix(0.26, 0.125, ease(t, 1.675, 2.15));
  return { stock: { ...pack, seat: previous, count }, vira, packet };
}

const farPass = { start: 1.44, end: 1.963, target: across };
const sidePass = { start: 1.558, end: 2.057, target: right };

function deliverPile(plan: Collection, seat: number, local: Paper, hands: Gathering, t: number) {
  const opposite = (seat + 2) % 4 === plan.dealer;
  const { start, end: arrive, target: destination } = opposite ? farPass : sidePass;
  const target = relative(destination, plan.dealer, seat, 4);
  const pile = send(local, target, t, start, arrive);
  const sendUntil = start + 0.119;
  const follow = send(local, target, Math.min(t, sendUntil), start, arrive);
  const withdraw = ease(t, sendUntil, sendUntil + 0.277);
  // The arm lets the pile go first. Unwind the torso over a longer arc
  // without applying the wrist's withdrawal curve to it a second time.
  const recover = ease(t, sendUntil + 0.025, sendUntil + 0.47);
  const forward = ease(t, start - 0.21, sendUntil) * (1 - recover);
  const hand = opposite ? hands.right : hands.left;
  Object.assign(
    hand,
    blendHand(
      hand,
      press(follow, opposite ? 1 : -1, 0.02, 0.049),
      ease(t, start - 0.09, start + 0.037),
    ),
  );
  hand.open += 0.47 * withdraw;
  hand.weight *= 1 - withdraw;
  (opposite ? hands.left : hands.right).weight *= 1 - ease(t, start - 0.07, sendUntil + 0.065);
  hands.lean = Math.max(hands.lean * (1 - recover), forward);
  hands.reach = Math.max(hands.reach, forward);
  hands.turn += forward * (opposite ? -0.075 : 0.14);
  return { pile, opposite, start, arrive };
}

// The incoming dealer receives the two light piles first and draws
// them onto their own. The whole stack finishes at the riffle position.
function square(plan: Collection, hands: Gathering, t: number, stockCount: number) {
  const { rows, dealer, previous } = plan;
  const block = stockCount + 1 + size(rows[previous]);
  const own = size(rows[dealer]);
  const opposite = rows.length === 4 ? size(rows[(dealer + 2) % 4]) : 0;
  const scoop = ease(t, 1.966, 2.191);
  const side = ease(t, 2.392, 2.606);
  const stack = ease(t, 2.604, squared);
  const spread = bow(stack);
  const target = { ...shuffleStart, y: shuffleStart.y + block * sheet };
  const centrePile = path(centre, target, stack, 0.052);
  const thick = path(landing, shuffleStart, stack);
  const far = path(across, { ...centrePile, y: centrePile.y + own * sheet }, scoop, 0.006);
  const near = path(
    right,
    { ...centrePile, y: centrePile.y + (own + opposite) * sheet },
    side,
    0.009,
  );
  const receive = ease(t, 2.158, 2.46);
  const left = reachFor(
    hands.left,
    press({ ...thick, y: thick.y + block * sheet }, -1),
    receive,
    0.039,
  );
  let grip = hands.right;
  if (rows.length === 4) {
    const ontoFar = reachFor(grip, press(far, 1, 0.019, 0.06), ease(t, 1.532, 1.948));
    grip = reachFor(ontoFar, press(near, 1), ease(t, 2.18, 2.393), 0.048);
    const stretch = ease(t, 1.576, 1.905) * (1 - ease(t, 2.001, 2.274));
    hands.lean = Math.max(hands.lean, stretch);
    hands.reach = Math.max(hands.reach, stretch);
  }
  const ready = ease(t, 2.934, collectionDuration);
  const rotate = (base: DeckGrip, side: -1 | 1) => {
    const p = press(shuffleStart, side, 0.066, 0.016);
    p.y += (packSize - 1) * sheet;
    return blendHand(blendHand(base, p, stack), squaredGrip(side), ready, 0.017);
  };
  hands.left = rotate(left, -1);
  hands.right = rotate(grip, 1);
  hands.right.y += 0.019 * spread;
  hands.lean = mix(hands.lean, 1, ready);
  hands.turn *= 1 - ready;
  return { centrePile, thick, far, near };
}

export function collectionAt(plan: Collection, t: number) {
  const { rows, previous, dealer } = plan;
  const count = packSize - 1 - rows.reduce((sum, r) => sum + size(r), 0);
  const hands: Gathering[] = [];
  const cards: MovingCard[] = [];
  const ready = collectRow(rows[dealer], dealer, centre, t);
  const finish = square(plan, ready.hands, t, count);
  let vira: MovingCard | undefined;
  let stock: Packet | undefined;
  for (const [seat, row] of rows.entries()) {
    const local = seat === dealer ? centre : seat === previous ? at(-0.041, 0.455) : at(0, 0.446);
    const delay =
      (row.held.length ? 0.21 : 1) *
      (seat === previous ? 0.055 : seat === (dealer + 1) % rows.length ? 0.371 : 0.189);
    const collected = seat === dealer ? ready : collectRow(row, seat, local, t - delay);
    hands[seat] = collected.hands;
    let pile: Paper | undefined;
    let layer = 0;
    let owner = seat;
    if (seat === previous) {
      const pack = returnPack(plan, local, collected.hands, t, count);
      stock = pack.stock;
      vira = pack.vira;
      if (t >= stockArrives) {
        owner = dealer;
        stock = { ...finish.thick, seat: dealer, count };
        vira = faceDown(finish.thick, dealer, count);
        pile = finish.thick;
        layer = count + 1;
      } else if (t >= 1.46) pile = pack.packet;
    } else if (seat === dealer) {
      if (t >= 1.42) pile = finish.centrePile;
    } else {
      const incoming = deliverPile(plan, seat, local, collected.hands, t);
      if (t >= incoming.arrive) {
        owner = dealer;
        pile = incoming.opposite ? finish.far : finish.near;
      } else if (t >= incoming.start) pile = incoming.pile;
    }
    for (const [i, card] of collected.cards.entries()) {
      const depth =
        i < row.held.length
          ? row.held.length - 1 - i
          : row.held.length + collected.cards.length - 1 - i;
      cards.push(pile ? faceDown(pile, owner, depth + layer) : card);
    }
  }
  cards.push(vira!);
  return { cards, stock: [stock!], hands };
}
