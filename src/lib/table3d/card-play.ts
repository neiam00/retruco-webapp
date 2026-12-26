import { fanGrip, type CardGrip, type FanSlot } from './hand-fan.js';

export interface Paper extends FanSlot {
  scale: number;
  pitch: number;
}

export interface PlayPath {
  from: Paper;
  gather?: Paper;
  under?: FanSlot;
  to: FanSlot;
  side: -1 | 1;
}

export interface Reach {
  side: -1 | 1;
  grip: CardGrip;
  take: number;
  lean: number;
  open: number;
  back: number;
}

// A short draw, a sweep from the elbow, a free drop and a slowing slide.
// Seconds, metres and radians in the seat's coordinate system.
export const takeCard = 0.166;
export const letGo = takeCard + 0.29;
export const touchFelt = letGo + 0.1;
export const playDuration = touchFelt + 0.115;
export const returnHand = letGo + 0.39;
// The wrist is still turning as the card slips free. Match the angular
// velocity either side of that frame, then let the leading edge level out.
const releasePitch = -0.99;
const rotationSpeed = -4.5;

function unit(x: number) {
  return Math.max(0, Math.min(1, x));
}

function smooth(x: number) {
  const t = unit(x);
  return t * t * (3 - 2 * t);
}

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t;
}

// Leave the hand at the same speed as the first airborne frame, then
// conserve horizontal speed until the paper meets the cloth.
export function paperAt(path: PlayPath, time: number): Paper {
  const { from: initial, gather, under, to, side } = path;
  if (under && time >= takeCard) {
    // Keep a pegado together in the fingers. The top paper travels a
    // little further as the lower card slows against the baize.
    const base = paperAt({ from: gather ?? initial, to: under, side }, time);
    const slide = smooth((time - touchFelt) / (playDuration - touchFelt));
    const layer = to.y - under.y;
    base.x += (to.x - under.x) * slide;
    base.y -= Math.sin(base.pitch) * layer;
    base.z += Math.cos(base.pitch) * layer + (to.z - under.z) * slide;
    base.roll += (to.roll - under.roll) * slide;
    return base;
  }
  if (gather && time < takeCard) {
    const close = smooth(time / takeCard);
    const layer = under ? to.y - under.y : 0;
    return {
      ...initial,
      x: lerp(initial.x, gather.x, close),
      y: lerp(initial.y, gather.y - Math.sin(gather.pitch) * layer, close),
      z: lerp(initial.z, gather.z + Math.cos(gather.pitch) * layer, close),
      roll: lerp(initial.roll, gather.roll, close),
    };
  }
  const from = gather ?? initial;
  const fall = touchFelt - letGo;
  const slide = playDuration - touchFelt;
  const sweep = letGo - takeCard;
  const down = 0.3;
  const height = down * fall + 0.5 * 9.81 * fall ** 2;
  const remaining = fall + slide / 2;
  const vx = ((to.x - from.x) * 0.26 - side * 0.026) / remaining;
  const vz = -0.183 / remaining;
  const spin = (-side * 0.102) / remaining;
  if (time < letGo) {
    const t = unit((time - takeCard) / sweep);
    const mix = smooth(t);
    const tangent = t * t * (t - 1) * sweep;
    const arc = 16 * t * t * (1 - t) ** 2;
    // Peel out to the side before turning the palm down over the rail.
    return {
      x: lerp(from.x, to.x - vx * remaining, mix) + vx * tangent + side * 0.043 * arc,
      y: lerp(from.y, to.y + height, mix) - down * tangent + 0.049 * arc,
      z: lerp(from.z, to.z - vz * remaining, mix) + vz * tangent,
      roll: lerp(from.roll, to.roll - spin * remaining, mix) + spin * tangent + side * 0.095 * arc,
      pitch: lerp(from.pitch, releasePitch, mix) + rotationSpeed * tangent,
      scale: lerp(from.scale, 1, mix),
    };
  }
  const air = Math.min(time - letGo, fall);
  const skid = unit((time - touchFelt) / slide);
  const left = fall - air + 0.5 * slide * (1 - skid) ** 2;
  return {
    x: to.x - vx * left,
    y: to.y + Math.max(0, height - down * air - 0.5 * 9.81 * air ** 2),
    z: to.z - vz * left,
    roll: to.roll - spin * left,
    pitch:
      lerp(releasePitch, -Math.PI / 2, smooth(air / fall)) +
      rotationSpeed * air * (1 - air / fall) ** 2,
    scale: 1,
  };
}

// As the wrist turns, the top edge trails the grip, springs through the
// plane at release and relaxes before either edge touches the cloth.
export function flexAt(time: number) {
  const sweep = unit((time - takeCard) / (letGo - takeCard));
  const fall = unit((time - letGo) / (touchFelt - letGo));
  return -0.9 * Math.sin(Math.PI * sweep) ** 2 + Math.sin(Math.PI * fall) ** 2 * 0.42;
}

export function reachAt(path: PlayPath, elapsed: number): Reach {
  const paper = paperAt(path, Math.min(letGo, elapsed));
  const { pitch, scale } = paper;
  const grip = fanGrip({ scale, upY: Math.cos(pitch), upZ: Math.sin(pitch) }, paper, path.side);
  const after = elapsed - letGo;
  const open = smooth(after / 0.078);
  const back = smooth((elapsed - touchFelt) / (returnHand - touchFelt));
  // Turn the fingers along the paper as it tips down. The thumb stays
  // in its pinch plane while the wrist lines up with the forearm.
  grip.roll -= path.side * 0.26 * smooth((elapsed - takeCard) / (letGo - takeCard));
  // Follow through briefly, then lift the fingers clear.
  const coast = unit(after / (touchFelt - letGo));
  grip.z -= 0.039 * (1 - (1 - coast) ** 3);
  grip.y += 0.018 * open - 0.019 * coast * (1 - coast) ** 2 + 0.06 * Math.sin(Math.PI * back);
  return {
    side: path.side,
    grip: {
      ...grip,
      pitch: pitch + 0.115 * open + rotationSpeed * 0.1 * coast * (1 - coast) ** 2,
      index: -3,
      amount: 1,
    },
    take: unit(elapsed / takeCard),
    lean: smooth(elapsed / letGo) * (1 - back),
    open: open * (1 - back),
    back,
  };
}
