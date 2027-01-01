import { readFile } from 'node:fs/promises';
import { Mesh, SkinnedMesh, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { defaultAppearance } from '#lib/appearance.js';
import { createAvatar, disposeScene, type AvatarAsset } from './avatar.js';
import { dealAt, planDeal, shuffleAt, shuffleDuration } from './deck-motion.js';
import { collectionAt, collectionDuration } from './collection.js';
import { dealOrder } from './presentation.js';
import { seatDistance } from './camera.js';
import {
  letGo,
  paperAt,
  reachAt,
  returnHand,
  takeCard,
  touchFelt,
  type PlayPath,
} from './card-play.js';
import { playedSlot } from './table-layout.js';
import { cardHeight, cardWidth, fanGrip, fanOffset, fanSlot, handFan } from './hand-fan.js';

// Exercise the shipped skeleton. The app URL resolver is only used in the
// browser, while this suite reads the same GLB directly from the workspace.
vi.mock('$app/paths', () => ({ asset: (path: string) => path }));
let asset: AvatarAsset;
beforeAll(async () => {
  const bytes = await readFile(new URL('../../../static/table3d/player.glb', import.meta.url));
  asset = await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, '');
});
afterAll(() => disposeScene(asset.scene));

function player(seat: number) {
  const avatar = createAvatar(asset, defaultAppearance(seat), seat);
  const bone = (name: string) => avatar.object.getObjectByName(name)!;
  const facing = () => bone('Head').getWorldDirection(new Vector3());
  const nailCenter = (joint: string) => {
    const center = new Vector3();
    const point = new Vector3();
    let count = 0;
    bone('Arms').traverse((mesh) => {
      if (!(mesh instanceof SkinnedMesh) || mesh.material.name !== 'Nail') return;
      const { position, skinIndex } = mesh.geometry.attributes;
      for (let i = 0; i < position.count; i++) {
        if (mesh.skeleton.bones[skinIndex.getX(i)].name !== joint) continue;
        center.add(mesh.getVertexPosition(i, point).applyMatrix4(mesh.matrixWorld));
        count++;
      }
    });
    expect(count, joint).toBeGreaterThan(0);
    return center.divideScalar(count);
  };
  return { avatar, bone, facing, nailCenter };
}

it('blinks briefly with both eyes, keeping a deliberate wink distinct even during a blink', () => {
  const { avatar, bone } = player(1);
  let blink = false;
  for (let i = 0; i < 90; i++) {
    avatar.update(1 / 15);
    const left = bone('EyeL').scale.y;
    expect(bone('EyeR').scale.y).toBeCloseTo(left);
    if (left < 0.3) {
      blink = true;
      break;
    }
  }
  expect(blink).toBe(true);
  avatar.signal('perico');
  for (let i = 0; i < 8; i++) {
    avatar.update(1 / 15);
    expect(bone('EyeL').scale.y).toBe(1);
    expect(bone('EyeR').scale.y).toBeLessThan(0.2);
  }
  for (let i = 0; i < 4; i++) avatar.update(1 / 15);
  expect(bone('EyeR').scale.y).toBe(1);
  avatar.dispose();
});

it('looks down only at a held fan, with the hands staying on the card corners', () => {
  const holding = player(2);
  const empty = player(2);
  const fan = handFan(0, 0.86, 3);
  const grip = (index: number, side: -1 | 1) => ({
    ...fanGrip(fan, fanSlot(fan, fanOffset(fan, index, false)), side),
    amount: 1,
    pitch: fan.pitch,
    index,
  });
  const grips = { left: grip(0, -1), right: grip(2, 1) };
  let dip = 0;
  const point = new Vector3();
  for (let i = 0; i < 150; i++) {
    holding.avatar.update(1 / 15, undefined, 0, grips);
    empty.avatar.update(1 / 15);
    dip = Math.min(dip, holding.facing().y);
    expect(empty.facing().y).toBeGreaterThan(-0.12);
    const finger = holding.bone('GripL').getWorldPosition(point);
    expect(finger.x).toBeCloseTo(-grips.left.x, 3);
    expect(finger.y).toBeCloseTo(grips.left.y, 3);
  }
  expect(dip).toBeLessThan(-0.3);
  holding.avatar.dispose();
  empty.avatar.dispose();
});

it('turns toward the speaker, respects live head input and clears the reaction on a reset', () => {
  const listener = player(2);
  const caller = player(1);
  const looking = player(3);
  listener.avatar.truco(0.78);
  caller.avatar.truco();
  looking.avatar.truco(0.78);
  let speaking = false;
  for (let i = 0; i < 15; i++) {
    listener.avatar.update(1 / 30);
    caller.avatar.update(1 / 30);
    looking.avatar.update(1 / 30, { yaw: -0.4, pitch: 0 }, 0, undefined, true, true);
    speaking ||= caller.bone('Jaw').scale.y > 1.5;
  }
  expect(speaking).toBe(true);
  expect(listener.facing().x).toBeGreaterThan(0.35);
  expect(looking.facing().x).toBeLessThan(-0.25);
  listener.avatar.resetGrip();
  listener.avatar.update(1 / 30);
  expect(Math.abs(listener.facing().x)).toBeLessThan(0.1);
  for (const { avatar } of [listener, caller, looking]) avatar.dispose();
});

it('tracks the hand and landing of a public play, leaving a live look undisturbed', () => {
  const watcher = player(3);
  const freeLook = player(3);
  const posing = player(3);
  watcher.avatar.watchPlay(-0.78);
  freeLook.avatar.watchPlay(-0.78);
  let hand = 0;
  let table = 0;
  for (let i = 0; i < 45; i++) {
    watcher.avatar.update(1 / 30);
    for (const { avatar } of [freeLook, posing]) {
      avatar.update(1 / 30, { yaw: 0.43, pitch: 0 }, 0, undefined, true, true);
    }
    expect(freeLook.facing().distanceTo(posing.facing())).toBeLessThan(0.001);
    if (i < 15) hand = Math.min(hand, watcher.facing().x);
    if (i >= 15) table = Math.min(table, watcher.facing().y);
  }
  expect(hand).toBeLessThan(-0.12);
  expect(table).toBeLessThan(-0.21);
  expect(watcher.facing().y).toBeGreaterThan(-0.12);
  for (const { avatar } of [watcher, freeLook, posing]) avatar.dispose();
});

it('keeps both rolled cuffs clear of the elbow bend when reaching and resting', () => {
  const { avatar, bone } = player(1);
  const piping: Mesh[] = [];
  bone('Arms').traverse((part) => {
    if (part instanceof Mesh && part.material.name === 'Piping') piping.push(part);
  });
  expect(piping.length).toBeGreaterThan(0);
  const point = new Vector3();
  for (const t of [0, letGo]) {
    const path: PlayPath = {
      from: { x: 0, y: 0.94, z: 0.61, pitch: -0.5, roll: 0, scale: 0.86 },
      to: playedSlot(4, 0, false, false),
      side: -1,
    };
    avatar.update(0, undefined, 0, undefined, true, false, t ? reachAt(path, t) : undefined);
    avatar.object.updateMatrixWorld();
    for (const side of ['L', 'R']) {
      const elbow = bone('Forearm' + side).getWorldPosition(new Vector3());
      const axis = bone('Arm' + side)
        .getWorldPosition(new Vector3())
        .sub(elbow)
        .normalize();
      let hem = Infinity;
      for (const cloth of piping) {
        for (let i = 0; i < cloth.geometry.attributes.position.count; i++) {
          cloth.getVertexPosition(i, point).applyMatrix4(cloth.matrixWorld).sub(elbow);
          if (point.length() < 0.2) hem = Math.min(hem, point.dot(axis));
        }
      }
      // Allow the full radius of the bent forearm plus the cloth thickness.
      expect(hem).toBeGreaterThan(0.045);
      expect(hem).toBeLessThan(0.2);
    }
  }
  avatar.dispose();
});

it.each([1, 2, 3])('keeps empty hands clear of the rail and felt at seat %i', (seat) => {
  const { avatar, bone } = player(seat);
  const empty = { x: 0, y: 0, z: 0, roll: 0, pitch: 0, index: -1, amount: 0 };
  avatar.update(1 / 30, undefined, 0, { left: empty, right: empty });
  avatar.object.updateMatrixWorld(true);
  const point = new Vector3();
  const clearance = [Infinity, Infinity];
  bone('Arms').traverse((part) => {
    if (!(part instanceof Mesh) || part.material.name !== 'Skin') return;
    for (let i = 0; i < part.geometry.attributes.position.count; i++) {
      part.getVertexPosition(i, point).applyMatrix4(part.matrixWorld);
      const z = seatDistance - point.z;
      if (z > 0.668) continue;
      const side = point.x < 0 ? 0 : 1;
      const surface = z >= 0.6 ? 0.774 : 0.76;
      clearance[side] = Math.min(clearance[side], point.y - surface);
    }
  });
  for (const gap of clearance) {
    expect(gap).toBeGreaterThan(-0.001);
    expect(gap).toBeLessThan(0.01);
  }
  avatar.dispose();
});

it.each([0, 1, 2, 3])('preserves wrist thickness and an open thumb at rest for seat %i', (seat) => {
  const { avatar, bone, nailCenter } = player(seat);
  avatar.firstPerson(seat === 0);
  avatar.update(1 / 60, undefined, 0, emptyHands);
  avatar.object.updateMatrixWorld(true);
  for (const side of ['L', 'R']) {
    const wrist = bone('Hand' + side).getWorldPosition(new Vector3());
    const axis = wrist
      .clone()
      .sub(bone('Forearm' + side).getWorldPosition(new Vector3()))
      .normalize();
    let radius = Infinity;
    const point = new Vector3();
    bone('Arms').traverse((mesh) => {
      if (!(mesh instanceof SkinnedMesh) || mesh.material.name !== 'Skin') return;
      const { position } = mesh.geometry.attributes;
      for (let i = 0; i < position.count; i++) {
        mesh.getVertexPosition(i, point).applyMatrix4(mesh.matrixWorld).sub(wrist);
        const along = point.dot(axis);
        if (Math.abs(along) < 0.012)
          radius = Math.min(radius, point.addScaledVector(axis, -along).length());
      }
    });
    // Sample the deformed skin around the joint. Even a well-aligned
    // skeleton can collapse the mesh when the palm turns down.
    expect.soft(radius, side).toBeGreaterThan(0.012);
    expect.soft(radius, side).toBeLessThan(0.025);
    const thumb = nailCenter('Thumb' + side);
    const index = nailCenter('IndexCurl' + side);
    // In a relaxed hand the thumb sits toward the centre of the table
    // edge and behind the index finger.
    const outward = side === 'L' ? 1 : -1;
    expect.soft(outward * (index.x - thumb.x), side).toBeGreaterThan(0.009);
    expect.soft(index.z - thumb.z, side).toBeGreaterThan(0.025);
  }
  avatar.dispose();
});

it('keeps the pinch on an already held card during the wind-up', () => {
  const { avatar, bone } = player(0);
  avatar.firstPerson(true);
  const fan = handFan(1, 0.76, 2);
  const grip = (index: number, side: -1 | 1) => ({
    ...fanGrip(fan, fanSlot(fan, fanOffset(fan, index, false)), side),
    index,
    pitch: fan.pitch,
    amount: 1,
  });
  const grips = { left: grip(0, -1), right: grip(1, 1) };
  const path: PlayPath = {
    from: { ...fanSlot(fan, fanOffset(fan, 0, false)), pitch: fan.pitch, scale: fan.scale },
    to: playedSlot(4, 1, false, false),
    side: -1,
  };
  avatar.update(1 / 60, undefined, 0, grips);
  const pinch = bone('GripL').getWorldPosition(new Vector3());
  for (let i = 0; i <= 8; i++) {
    avatar.update(
      takeCard / 8,
      undefined,
      0,
      grips,
      true,
      false,
      reachAt(path, (i * takeCard) / 8),
    );
    expect(bone('GripL').getWorldPosition(new Vector3()).distanceTo(pinch)).toBeLessThan(0.001);
  }
  avatar.dispose();
});

it('starts a play at the rail even when the preceding idle frame took a long time', () => {
  const { avatar, bone } = player(2);
  const fan = handFan(0, 0.86, 2, avatar.fanStyle(false));
  const from = {
    ...fanSlot(fan, fanOffset(fan, 1, false)),
    pitch: fan.pitch,
    scale: fan.scale,
  };
  const path: PlayPath = { from, to: playedSlot(4, 1, false, false), side: 1 };
  const hand = () => bone('GripR').getWorldPosition(new Vector3());
  avatar.update(1 / 60);
  const rail = hand();
  avatar.update(0.1, undefined, 0, undefined, true, false, reachAt(path, 0));
  expect(hand().distanceTo(rail)).toBeLessThan(0.002);
  avatar.update(takeCard, undefined, 0, undefined, true, false, reachAt(path, takeCard));
  expect(hand().distanceTo(rail)).toBeGreaterThan(0.12);
  avatar.dispose();
});

it.each([0, 1, 2, 3])(
  'model %i carries the paper at the pinch until release, then lets it go',
  (seat) => {
    const { avatar, bone } = player(seat);
    const own = seat === 0;
    avatar.firstPerson(own);
    const fan = handFan(
      own ? 1 : 0,
      own ? 0.76 : 0.86,
      3,
      own ? undefined : avatar.fanStyle(false),
    );
    for (const side of [-1, 1] as const) {
      const from = {
        ...fanSlot(fan, fanOffset(fan, side < 0 ? 0 : 2, false)),
        pitch: fan.pitch,
        scale: fan.scale,
      };
      const path = { from, side, to: playedSlot(4, 0, false, false) };
      const finger = bone(side < 0 ? 'GripL' : 'GripR');
      const separation = (time: number) => {
        avatar.update(1 / 60, undefined, 0, undefined, true, false, reachAt(path, time));
        const paper = paperAt(path, time);
        const pad = fanGrip(
          { scale: paper.scale, upY: Math.cos(paper.pitch), upZ: Math.sin(paper.pitch) },
          paper,
          side,
        );
        return finger
          .getWorldPosition(new Vector3())
          .distanceTo(new Vector3(-pad.x, pad.y, seatDistance - pad.z));
      };
      avatar.resetGrip();
      for (let t = 0; t < takeCard; t += 1 / 60) separation(t);
      for (let i = 0; i <= 18; i++)
        expect(separation(takeCard + ((letGo - takeCard) * i) / 18)).toBeLessThan(0.002);
      if (!own) {
        // The first play is left of centre in seat space (+X in the rig).
        // Turning either shoulder forward must not pull the gaze away.
        const face = bone('Head').getWorldDirection(new Vector3());
        expect(face.x).toBeGreaterThan(0);
        expect(face.y).toBeLessThan(-0.25);
      }
      expect(separation(touchFelt)).toBeGreaterThan(0.07);
    }
    avatar.dispose();
  },
);

it('keeps both hands on the split pack and the dealing pinch on the bottom card', () => {
  const { avatar, bone } = player(0);
  avatar.firstPerson(true);
  const deal = planDeal(0, 3, dealOrder(4, 0));
  const empty = { x: 0, y: 0, z: 0, roll: 0, pitch: 0, amount: 0, index: -1 };
  const fan = () => handFan(0, 0.76, 3);
  const point = new Vector3();
  const pinch = (side: string) => {
    bone('Grip' + side).getWorldPosition(point);
    return point.set(-point.x, point.y, seatDistance - point.z);
  };
  // Test against the shipped rig, not just the desired end-effector targets.
  for (const t of [0.34, 0.54, 0.76, 0.89, 1.15, 1.27]) {
    const frame = shuffleAt(4, 0, 3, t);
    avatar.update(
      1 / 60,
      undefined,
      0,
      { left: empty, right: empty },
      true,
      false,
      undefined,
      frame.hands[0],
    );
    for (const side of ['L', 'R']) {
      const hand = pinch(side);
      const packet = frame.stock[side === 'L' ? 0 : 20];
      expect(Math.abs(hand.x - packet.x)).toBeLessThan(0.09);
      expect(Math.abs(hand.z - packet.z)).toBeLessThan(0.06);
      expect(Math.abs(hand.y - packet.y)).toBeLessThan(0.055);
    }
  }
  for (const [i, delivery] of deal.deliveries.entries()) {
    if (delivery.by !== 0) continue;
    for (const fraction of [0, 0.29, 0.55, 0.83, 0.99]) {
      const time = delivery.start + fraction * (delivery.release - delivery.start);
      const frame = dealAt(deal, time, fan);
      avatar.update(
        1 / 60,
        undefined,
        0,
        { left: empty, right: empty },
        true,
        false,
        undefined,
        frame.hands[0],
      );
      const card = frame.cards[i];
      const contact = pinch('R').sub(new Vector3(card.x, card.y, card.z));
      contact.applyAxisAngle(new Vector3(0, 1, 0), -card.angle);
      contact.applyAxisAngle(new Vector3(1, 0, 0), -card.pitch);
      expect(Math.abs(contact.z)).toBeLessThan(0.002);
      expect(contact.x).toBeGreaterThan(0.022);
      expect(contact.x).toBeLessThan(0.0585);
      expect(Math.abs(contact.y)).toBeLessThan(0.05);
    }
  }
  avatar.dispose();
});

it('keeps the wrist in line with the forearm when gripping each packet, drawing and turning the vira', () => {
  const deal = planDeal(0, 3, dealOrder(4, 0));
  const fan = () => handFan(0, 0.76, 3);
  const empty = { x: 0, y: 0, z: 0, roll: 0, pitch: 0, amount: 0, index: -1 };
  for (const seat of [0, 3]) {
    const { avatar, bone } = player(seat);
    avatar.firstPerson(seat === 0);
    let bend = 0;
    for (let step = -104; step <= deal.duration * 60; step++) {
      const t = step / 60;
      const frame = t < 0 ? shuffleAt(4, 0, 3, t + shuffleDuration) : dealAt(deal, t, fan);
      const move = frame.hands[seat];
      avatar.update(
        1 / 60,
        undefined,
        0,
        { left: empty, right: empty },
        true,
        false,
        undefined,
        move,
      );
      for (const arm of ['L', 'R']) {
        const target = arm === 'L' ? move?.left : move?.right;
        if (!target || target.weight < 0.99) continue;
        const wrist = bone('Hand' + arm).getWorldPosition(new Vector3());
        const forearm = wrist.clone().sub(bone('Forearm' + arm).getWorldPosition(new Vector3()));
        const palm = bone('Fingers' + arm)
          .getWorldPosition(new Vector3())
          .sub(wrist);
        bend = Math.max(bend, palm.angleTo(forearm));
      }
    }
    expect(bend).toBeLessThan(Math.PI / 4);
    avatar.dispose();
  }
});

it('drags both outside cards with the fingertips and clears the rail through the pickup', () => {
  const empty = { x: 0, y: 0, z: 0, roll: 0, pitch: 0, amount: 0, index: -1 };
  const grips = { left: empty, right: empty };
  const played = [0, 1, 2].map((round) => {
    const p = playedSlot(4, round, false, false);
    return { ...p, pitch: -Math.PI / 2, angle: p.roll };
  });
  const plan = {
    dealer: 0,
    previous: 3,
    rows: Array.from({ length: 4 }, () => ({ held: [], played, grips })),
  };
  const point = new Vector3();
  for (const seat of [0, 1, 2, 3]) {
    const { avatar, bone } = player(seat);
    avatar.firstPerson(seat === 0);
    const skin: Mesh[] = [];
    bone('Arms').traverse((part) => {
      if (part instanceof Mesh && part.material.name === 'Skin') skin.push(part);
    });
    let clearance = Infinity;
    let bend = 0;
    for (let step = 0; step < collectionDuration * 30; step++) {
      const t = step / 30;
      const frame = collectionAt(plan, t);
      avatar.update(1 / 30, undefined, 0, grips, true, false, undefined, frame.hands[seat]);
      avatar.object.updateMatrixWorld(true);
      for (const side of ['L', 'R']) {
        const wrist = bone('Hand' + side).getWorldPosition(new Vector3());
        const forearm = wrist.clone().sub(bone('Forearm' + side).getWorldPosition(new Vector3()));
        const palm = bone('Fingers' + side)
          .getWorldPosition(new Vector3())
          .sub(wrist);
        bend = Math.max(bend, palm.angleTo(forearm));
      }
      // Test the deformed mesh, including the pads, against the two moving
      // outer sheets while they are still flat on the felt.
      // Partners start their sweeps a little later than the two dealers.
      const sweep = t - (seat === 1 ? 0.37 : seat === 2 ? 0.19 : 0);
      const dragging = sweep >= 0.4 && sweep <= 0.6;
      const corners = [frame.cards[3 * seat], frame.cards[3 * seat + 2]];
      const contact = [Infinity, Infinity];
      for (const part of skin) {
        for (let j = 0; j < part.geometry.attributes.position.count; j++) {
          part.getVertexPosition(j, point).applyMatrix4(part.matrixWorld);
          const z = seatDistance - point.z;
          if (z > 0.668) continue;
          clearance = Math.min(clearance, point.y - (z >= 0.6 ? 0.774 : 0.76));
          if (!dragging) continue;
          for (const [i, p] of corners.entries()) {
            if (Math.abs(-point.x - p.x) < cardWidth / 2 && Math.abs(z - p.z) < cardHeight / 2)
              contact[i] = Math.min(contact[i], Math.abs(point.y - p.y));
          }
        }
      }
      if (dragging) expect(Math.max(...contact)).toBeLessThan(0.006);
    }
    expect(clearance).toBeGreaterThan(-0.001);
    expect(bend).toBeLessThan(Math.PI / 4);
    avatar.dispose();
  }
});

function trackHands(actor: ReturnType<typeof player>) {
  const { bone, avatar } = actor;
  const arms = ['L', 'R'].map((side) => ({
    grip: bone('Grip' + side),
    hand: bone('Hand' + side),
    forearm: bone('Forearm' + side),
  }));
  const sample = () =>
    arms.map((a) => ({
      pad: a.grip.getWorldPosition(new Vector3()),
      hand: a.hand.getWorldQuaternion(a.hand.quaternion.clone()),
      forearm: a.forearm.getWorldQuaternion(a.forearm.quaternion.clone()),
    }));
  let previous = sample();
  let jump = 0,
    rotation = 0,
    clearance = Infinity;
  const point = new Vector3();
  const skin: Mesh[] = [];
  bone('Arms').traverse((part) => {
    if (part instanceof Mesh && part.material.name === 'Skin') skin.push(part);
  });
  return {
    step(checkSurface = false) {
      const next = sample();
      for (const [i, now] of next.entries()) {
        const last = previous[i];
        jump = Math.max(jump, now.pad.distanceTo(last.pad));
        rotation = Math.max(
          rotation,
          now.hand.angleTo(last.hand),
          now.forearm.angleTo(last.forearm),
        );
      }
      previous = next;
      if (!checkSurface) return;
      avatar.object.updateMatrixWorld(true);
      for (const mesh of skin)
        for (let i = 0; i < mesh.geometry.attributes.position.count; i++) {
          mesh.getVertexPosition(i, point).applyMatrix4(mesh.matrixWorld);
          const z = seatDistance - point.z;
          if (z <= 0.668) clearance = Math.min(clearance, point.y - (z >= 0.6 ? 0.774 : 0.76));
        }
    },
    values() {
      return { jump, rotation, clearance };
    },
  };
}

const noCard = { x: 0, y: 0, z: 0, pitch: 0, roll: 0, amount: 0, index: -1 };
const emptyHands = { left: noCard, right: noCard };

it('keeps the fingers aligned across the card backs without sideways kinks', () => {
  const { avatar, bone, nailCenter } = player(0);
  avatar.firstPerson(true);
  const fan = handFan(1, 0.76, 3);
  const grip = (index: number, side: -1 | 1) => ({
    ...fanGrip(fan, fanSlot(fan, fanOffset(fan, index, false)), side),
    index,
    pitch: fan.pitch,
    amount: 1,
  });
  avatar.update(0, undefined, 0, { left: grip(0, -1), right: grip(2, 1) });
  avatar.object.updateMatrixWorld(true);
  // Project onto the paper so a curl towards it doesn't count as a lateral bend.
  const normal = new Vector3(0, Math.sin(fan.pitch), Math.cos(fan.pitch));
  for (const side of ['L', 'R']) {
    for (const finger of ['Index', 'Middle', 'Ring', 'Little']) {
      const joint = finger + 'Curl' + side;
      const base = bone(finger + 'Base' + side).getWorldPosition(new Vector3());
      const middle = bone(joint).getWorldPosition(new Vector3());
      const distal = nailCenter(joint).sub(middle).projectOnPlane(normal);
      const proximal = middle.sub(base).projectOnPlane(normal);
      expect.soft(proximal.angleTo(distal), joint).toBeLessThan(Math.PI / 9);
    }
  }
  avatar.dispose();
});

it('keeps the skin from pulling into spikes as the hands open on the rail', () => {
  const { avatar, bone } = player(0);
  avatar.firstPerson(true);
  avatar.update(0, undefined, 0, emptyHands);
  avatar.object.updateMatrixWorld(true);
  let stretch = 0;
  bone('Arms').traverse((mesh) => {
    if (!(mesh instanceof SkinnedMesh) || mesh.material.name !== 'Skin') return;
    const index = mesh.geometry.index!;
    const position = mesh.geometry.attributes.position;
    const bind = Array.from({ length: position.count }, (_, i) =>
      new Vector3().fromBufferAttribute(position, i),
    );
    const posed = bind.map((_, i) => mesh.getVertexPosition(i, new Vector3()));
    // Compare adjacent skin vertices, even when the joints and nails are
    // correctly placed. Ignore sub-millimetre detail in the length ratio.
    for (let i = 0; i < index.count; i++) {
      const a = index.getX(i);
      const b = index.getX(i % 3 === 2 ? i - 2 : i + 1);
      const length = Math.max(0.001, bind[a].distanceTo(bind[b]));
      stretch = Math.max(stretch, posed[a].distanceTo(posed[b]) / length);
    }
  });
  expect(stretch).toBeGreaterThan(0);
  expect(stretch).toBeLessThan(3);
  avatar.dispose();
});

it('keeps the shirt hem seated when a player leans forward to call', () => {
  const { avatar, bone } = player(1);
  avatar.update(0, undefined, 0, emptyHands);
  avatar.object.updateMatrixWorld(true);
  const shoulder = bone('ArmR').getWorldPosition(new Vector3());
  const hem: { mesh: SkinnedMesh; i: number; start: Vector3 }[] = [];
  bone('Body1').traverse((mesh) => {
    if (!(mesh instanceof SkinnedMesh) || mesh.material.name !== 'Shirt') return;
    for (let i = 0; i < mesh.geometry.attributes.position.count; i++) {
      const start = mesh.getVertexPosition(i, new Vector3()).applyMatrix4(mesh.matrixWorld);
      if (start.y < 0.61) hem.push({ mesh, i, start });
    }
  });
  expect(hem.length).toBeGreaterThan(0);
  avatar.play('bid', 0.68);
  avatar.truco();
  let lean = 0;
  let slip = 0;
  const point = new Vector3();
  for (let frame = 0; frame < 60; frame++) {
    avatar.update(1 / 60, undefined, 0, emptyHands);
    avatar.object.updateMatrixWorld(true);
    lean = Math.max(lean, bone('ArmR').getWorldPosition(point).z - shoulder.z);
    for (const { mesh, i, start } of hem) {
      mesh.getVertexPosition(i, point).applyMatrix4(mesh.matrixWorld);
      slip = Math.max(slip, point.distanceTo(start));
    }
  }
  expect.soft(lean).toBeGreaterThan(0.03);
  expect.soft(slip).toBeLessThan(0.01);
  avatar.dispose();
});

it('keeps elbows outside the chest and hands above the rail during calls, results and the last throw', () => {
  for (const [seat, clip] of [
    [1, 'bid'],
    [1, 'lose'],
    [3, 'win'],
    [0, 'play'],
  ] as const) {
    const actor = player(seat);
    const { avatar } = actor;
    avatar.firstPerson(seat === 0);
    const fan = handFan(0, 0.76, 1);
    const from = { ...fanSlot(fan, fanOffset(fan, 0, false)), pitch: fan.pitch, scale: fan.scale };
    const path: PlayPath = { from, to: playedSlot(4, 2, false, false), side: -1 };
    const playing = clip === 'play';
    const left = playing
      ? { ...fanGrip(fan, from, -1), index: 0, pitch: fan.pitch, amount: 1 }
      : noCard;
    avatar.update(1 / 60, undefined, 0, { left, right: noCard });
    const motion = trackHands(actor);
    if (!playing) avatar.play(clip, clip === 'bid' ? 0.68 : 1.1);
    if (clip === 'bid') avatar.truco();
    const chest = actor.bone('Chest');
    const elbow = new Vector3();
    let clearanceFromCenter = Infinity;
    for (let i = 0; i <= 83; i++) {
      const reach = playing && i / 60 < returnHand ? reachAt(path, i / 60) : undefined;
      avatar.update(1 / 60, undefined, 0, emptyHands, true, false, reach);
      motion.step(i % 3 === 0);
      for (const side of ['L', 'R']) {
        actor.bone('Forearm' + side).getWorldPosition(elbow);
        chest.worldToLocal(elbow);
        clearanceFromCenter = Math.min(clearanceFromCenter, side === 'L' ? elbow.x : -elbow.x);
      }
    }
    // Allow room for the shirt and the inside of the elbow as the torso turns.
    expect.soft(clearanceFromCenter, clip).toBeGreaterThan(0.2);
    const { jump, clearance, rotation } = motion.values();
    expect.soft(clearance, clip).toBeGreaterThan(-0.001);
    expect.soft(jump, clip).toBeLessThan(0.045);
    expect.soft(rotation, clip).toBeLessThan(Math.PI / 6);
    avatar.dispose();
  }
});

it('keeps the wrists continuous from the rail through shuffle, cut, bottom deals and opening the fan', () => {
  const deal = planDeal(0, 3, dealOrder(4, 0));
  for (const seat of [0, 2, 3]) {
    const actor = player(seat);
    const { avatar } = actor;
    avatar.firstPerson(seat === 0);
    const fan = (s: number) =>
      handFan(0, s === 0 ? 0.76 : 0.86, 3, s === 0 ? undefined : avatar.fanStyle(true));
    avatar.update(1 / 60, undefined, 0, emptyHands);
    const motion = trackHands(actor);
    for (let i = 0; i / 60 < shuffleDuration + 0.25; i++) {
      const work = i / 60 < shuffleDuration ? shuffleAt(4, 0, 3, i / 60).hands[seat] : undefined;
      avatar.update(1 / 60, undefined, 0, emptyHands, true, false, undefined, work);
      motion.step();
    }
    for (let i = 0; (i * 1.25) / 60 < deal.duration; i++) {
      const work = dealAt(deal, (i * 1.25) / 60, fan).hands[seat];
      avatar.update(1 / 60, undefined, 0, emptyHands, true, false, undefined, work);
      motion.step();
    }
    const { jump, rotation } = motion.values();
    // At 60 Hz one frame should cover less than half a card's width.
    expect.soft(jump, 'seat ' + seat).toBeLessThan(cardWidth / 2);
    expect.soft(rotation, 'seat ' + seat).toBeLessThan(Math.PI / 6);
    avatar.dispose();
  }
});

it('keeps the fingers around unplayed cards during an early win', () => {
  const { avatar, bone } = player(1);
  const fan = handFan(0, 0.86, 2, avatar.fanStyle(false));
  const grip = (index: number, side: -1 | 1) => ({
    ...fanGrip(fan, fanSlot(fan, fanOffset(fan, index, false)), side),
    index,
    pitch: fan.pitch,
    amount: 1,
  });
  const grips = { left: grip(0, -1), right: grip(1, 1) };
  const index = bone('IndexCurlR');
  avatar.update(1 / 60, undefined, 0, grips);
  const before = index.getWorldPosition(new Vector3());
  avatar.play('win', 1.1);
  let travel = 0;
  for (let i = 0; i < 72; i++) {
    avatar.update(1 / 60, undefined, 0, grips);
    travel = Math.max(travel, index.getWorldPosition(new Vector3()).distanceTo(before));
  }
  expect(travel).toBeLessThan(0.002);
  avatar.dispose();
});
