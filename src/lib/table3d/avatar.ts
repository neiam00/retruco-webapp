import * as THREE from 'three';
import { asset } from '$app/paths';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { finishPortrait } from './lighting.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import type { Appearance } from '#lib/appearance.js';
import { damp, seatDistance, type LookAngles } from './camera.js';
import type { Handling, DeckGrip } from './deck-motion.js';
import type { Reach } from './card-play.js';
import { bodyGesture, character, SeatMotion } from './seat-motion.js';
import {
  gripBindPitch,
  gripTransferDuration,
  type CardGrip,
  type FanStyle,
  type HandGrips,
} from './hand-fan.js';

export interface AvatarAsset {
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
}

export interface TableAvatar {
  object: THREE.Group;
  play(name: string, duration?: number): void;
  fanStyle(animate: boolean): FanStyle;
  update(
    dt: number,
    head?: LookAngles,
    mouth?: number,
    grips?: HandGrips,
    animate?: boolean,
    liveLook?: boolean,
    reach?: Reach,
    handling?: Handling,
  ): void;
  truco(yaw?: number): void;
  watchPlay(yaw: number): void;
  setAppearance(appearance: Appearance): void;
  firstPerson(enabled: boolean): void;
  resetGrip(): void;
  signal(kind: string): void;
  dispose(): void;
}

export const skinColors = [0xffcfad, 0xdca27f, 0xc08865, 0xab7152, 0x855139, 0x563125];
const nailHighlight = new THREE.Color(0xffd5c5);
const cheekTint = new THREE.Color(0xba7a6e);
const lipTint = new THREE.Color(0xc6a3a0);
const rouge = new THREE.Color(0xd78382);
const shirts = [0xe5c491, 0xac4131, 0x267670, 0x416083, 0xda8a29, 0x233552, 0x81536c, 0xc68d57];
const hairColors = [0x271d22, 0x29232b, 0x172032, 0x171928];
const partNames = {
  base: ['Head0', 'Head1', 'Head2', 'Head3'],
  body: ['Body0', 'Body1', 'Body2', 'Body3'],
  hair: ['', 'HairCrop', 'HairWave', 'HairPart', 'HairCurly'],
  hat: ['', 'HatCap', 'HatBeret', 'HatBrim'],
  glasses: ['', 'GlassesSun', 'GlassesRound'],
};

const xAxis = new THREE.Vector3(1, 0, 0);
const yAxis = new THREE.Vector3(0, 1, 0);
const paperEuler = new THREE.Euler(0, 0, 0, 'YXZ');
const bindPaper = new THREE.Quaternion().setFromAxisAngle(xAxis, -gripBindPitch);
const inverse = new THREE.Quaternion();
const adjustment = new THREE.Quaternion();
const shoulderRotation = new THREE.Quaternion();
const elbowRotation = new THREE.Quaternion();
const wristRotation = new THREE.Quaternion();
const paperRotation = new THREE.Quaternion();
const shoulder = new THREE.Vector3();
const elbow = new THREE.Vector3();
const wrist = new THREE.Vector3();
const wristDirection = new THREE.Vector3();
const wristTarget = new THREE.Vector3();
const elbowBend = new THREE.Vector3();
const bendPlane = new THREE.Vector3();
const lateralAxis = new THREE.Vector3();
const tableAxis = new THREE.Vector3();
const pinchPoint = new THREE.Vector3();
const palmAxis = new THREE.Vector3();
const forearmAxis = new THREE.Vector3();
const wristDelta = new THREE.Quaternion();
const neutral = new THREE.Quaternion();
// Angles in radians. The rail pose opens each knuckle from the card
// grip, fans the fingertips slightly and leaves a soft bend at each PIP.
const fingerPoses = {
  Index: { loose: 0.26, extend: { L: 0.37, R: 0.43 }, spread: 0.045, curl: 0.23, open: 0.28 },
  Middle: { loose: 0.4, extend: { L: 0.61, R: 0.62 }, spread: 0.01, curl: 0.305, open: 0.25 },
  Ring: { loose: 0.55, extend: { L: 0.74, R: 0.61 }, spread: -0.015, curl: 0.34, open: 0.21 },
  Little: { loose: 0.68, extend: { L: 0.66, R: 0.42 }, spread: -0.075, curl: 0.37, open: 0.16 },
};

function bindArm(model: THREE.Object3D, side: 'L' | 'R') {
  const joint = (name: string) =>
    model.getObjectByName(name + side) ?? model.getObjectByName(`${name}.${side}`);
  const upper = joint('Arm');
  const clavicle = joint('Clavicle');
  const forearm = joint('Forearm');
  const hand = joint('Hand');
  const grip = joint('Grip');
  const fingers = joint('Fingers');
  if (!upper || !forearm || !hand || !grip) return;
  const rolls = ['Roll1', 'Roll2', 'Roll3'].flatMap((name, i) => {
    const node = joint(name);
    return node ? [{ node, bind: node.quaternion.clone(), fraction: (i + 1) * 0.3 }] : [];
  });
  const forearmInverse = forearm.getWorldQuaternion(new THREE.Quaternion()).invert();
  const curls = Object.entries(fingerPoses).flatMap(([name, pose]) => {
    const node = joint(name + 'Curl');
    const base = joint(name + 'Base');
    return node && base ? [{ node, base, pose }] : [];
  });
  // The thumb rolls out of opposition at the saddle, then straightens
  // through the two phalanges. The nail turns with the distal pad.
  const left = side === 'L';
  const sign = left ? 1 : -1;
  const thumb = [
    { name: 'ThumbBase', x: left ? -0.17 : 0.08, y: -0.43, z: left ? 0.64 : 0.53, open: 0.14 },
    { name: 'ThumbCurl', x: left ? -0.1 : -0.16, y: -0.75, z: 0.18, open: 0.14 },
    { name: 'Thumb', x: left ? 0.16 : 0.08, y: -0.28, z: 0.045, open: 0.08 },
  ].flatMap(({ name, x, y, z, open }) => {
    const node = joint(name);
    if (!node) return [];
    const rest = new THREE.Quaternion().setFromEuler(new THREE.Euler(x, sign * y, sign * z, 'XZY'));
    return [{ node, rest, open }];
  });
  const releaseJoints = [...thumb.map(({ node }) => node), ...curls.map(({ base }) => base)];
  const shoulderAxis = forearm.position.clone().normalize();
  const elbowAxis = hand.position.clone().normalize();
  return {
    side,
    upper,
    clavicle,
    clavicleBind: clavicle?.quaternion.clone(),
    forearm,
    hand,
    grip,
    curls,
    joints: [upper, forearm, hand, ...releaseJoints, ...curls.map(({ node }) => node)].map(
      (node) => ({ node, base: node.quaternion.clone() }),
    ),
    shoulderAxis,
    elbowAxis,
    elbowBind: forearm.quaternion.clone(),
    hinge: new THREE.Vector3()
      .crossVectors(shoulderAxis, elbowAxis.clone().applyQuaternion(forearm.quaternion))
      .normalize(),
    bindWristInverse: hand.quaternion.clone().invert(),
    palmAxis: (fingers ?? grip).position.clone().normalize(),
    pinchAxis: grip.position.clone().normalize(),
    upperLength: forearm.position.length(),
    forearmLength: hand.position.length(),
    lowerAxis: xAxis.clone().applyQuaternion(forearmInverse),
    outwardAxis: yAxis.clone().applyQuaternion(forearmInverse),
    paperToHand: bindPaper
      .clone()
      .invert()
      .multiply(hand.getWorldQuaternion(new THREE.Quaternion())),
    thumb,
    releaseJoints: releaseJoints.map((node) => ({ node, bind: node.quaternion.clone() })),
    holding: 0,
    gesturing: 0,
    resting: 0,
    index: -1,
    transfer: 1,
    fromRail: false,
    gestureLift: 0,
    elbowLift: 0,
    rolls,
    contact: new THREE.Vector3(),
    from: new THREE.Vector3(),
    orientation: new THREE.Quaternion(),
    fromOrientation: new THREE.Quaternion(),
  };
}

type Arm = NonNullable<ReturnType<typeof bindArm>>;

// The two fixed arm lengths define a circle of possible elbow positions
// around the shoulder-to-wrist line. Start below that line and swivel
// outwards just enough to clear the shirt and, on long reaches, the rail.
function placeElbow(
  arm: Arm,
  distance: number,
  shoulderWidth: number,
  raised: number,
  lift: number,
) {
  const along = (arm.upperLength ** 2 - arm.forearmLength ** 2 + distance ** 2) / (2 * distance);
  const radius = Math.sqrt(Math.max(0, arm.upperLength ** 2 - along ** 2));
  const sideways = lateralAxis.dot(wristDirection);
  bendPlane.copy(lateralAxis).addScaledVector(wristDirection, -sideways);
  const span = radius * bendPlane.length();
  if (bendPlane.lengthSq() < 1e-8) bendPlane.crossVectors(wristDirection, yAxis);
  bendPlane.normalize();
  elbowBend.crossVectors(bendPlane, wristDirection).multiplyScalar(arm.side === 'L' ? 1 : -1);

  // Allow for the widest shirt and the thickness of the upper arm.
  const clear = (0.237 - shoulderWidth - along * sideways) / Math.max(span, 0.001);
  let angle = Math.asin(THREE.MathUtils.clamp(clear, 0.245 + 0.11 * raised, 0.91));
  if (lift) {
    const vertical = radius * Math.hypot(elbowBend.y, bendPlane.y);
    const centerY = shoulder.y + along * wristDirection.y;
    // 56 mm above the rail leaves room for the outside of the bent elbow.
    const limit =
      Math.acos(THREE.MathUtils.clamp((centerY - 0.83) / Math.max(vertical, 0.001), -1, 1)) -
      Math.atan2(bendPlane.y, -elbowBend.y);
    angle += lift * Math.max(0, Math.min(1.67, limit) - angle);
  }
  elbowBend.multiplyScalar(Math.cos(angle)).addScaledVector(bendPlane, Math.sin(angle));
  elbow.copy(shoulder).addScaledVector(wristDirection, along).addScaledVector(elbowBend, radius);
}

function poseArm(
  arm: Arm,
  object: THREE.Object3D,
  target: CardGrip | undefined,
  gesture: boolean,
  dt: number,
  snap: boolean,
  reach?: Reach,
  tap = 0,
  work?: DeckGrip,
  shrug = 0,
) {
  const outward = arm.side === 'L' ? 1 : -1;
  const raised = THREE.MathUtils.smoothstep(arm.gestureLift, 0.01, 0.12);
  const opening = work ? work.open * work.weight : (reach?.open ?? 0);
  const { upper, forearm, hand } = arm;
  const returning = reach?.back ?? 0;
  const amount = reach ? 1 - returning * (1 - (target?.amount ?? 0)) : (target?.amount ?? 0);
  const immediate = snap || !!work;
  arm.gesturing =
    immediate || reach ? Number(gesture) : damp(arm.gesturing, Number(gesture), dt, 30);
  if (Math.abs(arm.gesturing - Number(gesture)) < 0.002) arm.gesturing = Number(gesture);
  const holding = amount * (1 - arm.gesturing);
  arm.holding =
    immediate || (reach && (returning > 0 || arm.holding > 0.97))
      ? holding
      : damp(arm.holding, holding, dt, 36);
  if (Math.abs(arm.holding - holding) < 0.002) arm.holding = holding;

  // At release the card continues independently. The same wrist then
  // recovers to a surviving card, the rail or the relaxed animation.
  const rest = target;
  if (reach) target = reach.grip;
  if (target && amount > 0) {
    if (immediate || arm.index === -1) arm.transfer = 1;
    else if (!returning && arm.index !== target.index) {
      arm.fromRail = arm.index === -2;
      arm.from.copy(arm.contact);
      arm.fromOrientation.copy(arm.orientation);
      arm.transfer = 0;
    }
    arm.index = target.index;
    // The first frame may follow a long idle interval. Only elapsed time
    // since the play began counts toward the hand crossing to the fan.
    const acrossRail = arm.fromRail || target.index === -2;
    if (reach && arm.transfer < 1) arm.transfer = reach.take;
    else arm.transfer = Math.min(1, arm.transfer + dt / (acrossRail ? 0.23 : gripTransferDuration));
    const ease = arm.transfer * arm.transfer * (3 - 2 * arm.transfer);
    // Open out of the pinch on the same curve as the wrist. A second
    // damping pass leaves the tips curled after the palm has landed.
    arm.resting = target.index === -2 ? ease : arm.fromRail ? 1 - ease : 0;
    // The rig faces +Z. Scene slots use +Z toward the seated player.
    arm.contact.set(-target.x, target.y, seatDistance - target.z).lerp(arm.from, 1 - ease);
    // Arc above the rim when taking a card or setting a free hand down.
    if (acrossRail && arm.transfer < 1)
      arm.contact.y += (reach ? 0.019 : 0.046) * Math.sin(ease * Math.PI);
    arm.orientation
      .setFromEuler(paperEuler.set(-target.pitch, 0, -target.roll))
      .multiply(arm.paperToHand)
      .slerp(arm.fromOrientation, 1 - ease);
    if (work) {
      // Roll the whole grip around its line of contact, then take the
      // shortest turn from the resting palm to that finished orientation.
      paperRotation
        .setFromEuler(paperEuler.set(-work.pitch, 0, -work.roll))
        .multiply(arm.paperToHand);
      if (work.pronation)
        paperRotation.multiply(
          adjustment.setFromAxisAngle(arm.pinchAxis, outward * work.pronation),
        );
      arm.orientation.slerp(paperRotation, work.weight);
      arm.resting *= 1 - work.weight;
    }
    if (returning && rest?.amount) {
      arm.contact.lerp(wristTarget.set(-rest.x, rest.y, seatDistance - rest.z), returning);
      paperRotation
        .setFromEuler(paperEuler.set(-rest.pitch, 0, -rest.roll))
        .multiply(arm.paperToHand);
      arm.orientation.slerp(paperRotation, returning);
      arm.resting = rest.index === -2 ? returning : 0;
      arm.index = rest.index;
    }
  }

  const relaxed = (1 - arm.holding) * (1 - arm.gesturing);
  const resting = arm.resting * arm.holding;
  // Let the collarbone carry the shoulder forward with the working hand.
  // The other shoulder stays low when bracing on the table edge.
  if (arm.clavicle && arm.clavicleBind) {
    const extend = THREE.MathUtils.smoothstep(arm.contact.z, 0.42, 0.7) * arm.holding;
    const forward = 0.044 + 0.19 * extend + 0.09 * (reach?.lean ?? 0) + 0.065 * raised;
    const lift = shrug + 0.064 * raised + 0.05 * extend - 0.045 * resting;
    arm.clavicle.quaternion
      .setFromEuler(paperEuler.set(0, -outward * forward, outward * lift))
      .multiply(arm.clavicleBind);
  }
  forearm.quaternion.multiply(
    adjustment.setFromAxisAngle(arm.outwardAxis, 0.42 * outward * relaxed),
  );
  forearm.quaternion.multiply(adjustment.setFromAxisAngle(arm.lowerAxis, 0.12 * relaxed));
  forearm.quaternion.multiply(adjustment.setFromAxisAngle(yAxis, 1.14 * outward * relaxed));
  hand.quaternion.multiply(adjustment.setFromAxisAngle(yAxis, 0.55 * outward * relaxed));
  // Leave room for the fingertip curl in an empty, unsupported hand.
  const spread = opening + 0.5 * relaxed;
  const opposition = resting * (1 - 0.32 * raised) + 0.44 * relaxed;
  for (const { node, rest, open } of arm.thumb) {
    if (spread) node.rotateX(open * spread);
    if (opposition)
      node.quaternion.multiply(adjustment.slerpQuaternions(neutral, rest, opposition));
  }
  for (const [finger, { node, base, pose }] of arm.curls.entries()) {
    // Release from each knuckle. A shared pivot drives the little
    // finger through the card while the index is lifting away.
    if (spread) base.rotateX(-pose.open * spread);
    // Keep a loose spread on the rail and turn the fingertips up
    // together as the player lifts the open palm to make a call.
    if (resting) {
      base.rotateX(-pose.extend[arm.side] * resting);
      base.rotateZ(outward * (pose.spread + 0.32 * raised) * resting);
    }
    // The index can tap independently of the heel of the hand.
    const curl =
      pose.loose * relaxed +
      pose.curl * resting * (1 - raised) -
      (finger === 0 ? tap * resting * 0.38 : 0);
    if (curl) node.rotateX(curl);
  }
  if (!arm.holding) {
    arm.elbowLift = 0;
    for (const { node, bind } of arm.rolls) node.quaternion.copy(bind);
    if (amount === 0) arm.index = -1;
    return;
  }

  upper.getWorldPosition(shoulder);
  upper.getWorldQuaternion(shoulderRotation);
  elbow.copy(forearm.position).applyQuaternion(shoulderRotation).add(shoulder);
  elbowRotation.copy(shoulderRotation).multiply(forearm.quaternion);
  wrist.copy(hand.position).applyQuaternion(elbowRotation).add(elbow);
  wristRotation.copy(elbowRotation).multiply(hand.quaternion);
  object.getWorldQuaternion(paperRotation);
  tableAxis.set(0, 0, 1).applyQuaternion(paperRotation);
  paperRotation.multiply(arm.orientation);
  object.localToWorld(pinchPoint.copy(arm.contact));
  wristTarget
    .copy(pinchPoint)
    .sub(wristDirection.copy(arm.grip.position).applyQuaternion(paperRotation));
  wrist.lerp(wristTarget, arm.holding);
  wristRotation.slerp(paperRotation, arm.holding);

  // The world matrices above include both the player's seat rotation and
  // this frame's shoulder movement. Measure clearance from the rib cage.
  const torso = arm.clavicle?.parent ?? upper.parent!;
  lateralAxis.setFromMatrixColumn(torso.matrixWorld, 0).normalize().multiplyScalar(outward);
  const shoulderWidth = elbowBend
    .copy(shoulder)
    .sub(wristTarget.setFromMatrixPosition(torso.matrixWorld))
    .dot(lateralAxis);
  const origin = tableAxis.dot(wristTarget.setFromMatrixPosition(object.matrixWorld));
  const ready = work?.weight ?? (reach ? reach.take * (1 - reach.back) : 0);
  let lift: number;
  for (let pass = 0; ; pass++) {
    wristDirection.copy(wrist).sub(shoulder);
    const distance = THREE.MathUtils.clamp(
      wristDirection.length(),
      Math.abs(arm.upperLength - arm.forearmLength) + 0.001,
      arm.upperLength + arm.forearmLength - 0.001,
    );
    wristDirection.normalize();
    // Clear the rail immediately on the way out. On the way back let
    // the elbow settle behind the wrist. Only advance once per frame.
    const depth = tableAxis.dot(wrist) - origin;
    const across = Math.max(0.84 * ready, THREE.MathUtils.smoothstep(depth, 0.326, 0.465));
    lift = snap || arm.elbowLift <= across ? across : damp(arm.elbowLift, across, dt, 14);
    placeElbow(arm, distance, shoulderWidth, raised, lift);
    wrist.copy(shoulder).addScaledVector(wristDirection, distance);

    // At a flat pack the card plane would force a hooked wrist. Rotate
    // about the pinch, not the wrist, then solve the elbow again.
    // Keep the wrist supported all the way back to the rail, even
    // after the fingers have released the last card.
    if (pass === 2 || (!work && (!resting || arm.holding < 0.999))) break;
    // As a packet turns flat the forearm follows the palm down. Reserve
    // extra flexion for the pinch on the edge of an upright packet.
    const limit = work
      ? THREE.MathUtils.lerp(0.3, 0.57, work.weight * Math.max(0, Math.cos(work.pronation ?? 0)))
      : THREE.MathUtils.lerp(1.05, 0.47, resting);
    forearmAxis.copy(wrist).sub(elbow).normalize();
    palmAxis.copy(arm.palmAxis).applyQuaternion(wristRotation);
    const flex = palmAxis.angleTo(forearmAxis);
    if (flex < limit) break;
    wristDelta.setFromUnitVectors(palmAxis, forearmAxis);
    adjustment.copy(neutral).slerp(wristDelta, (1 - limit / flex) * 0.82);
    wristRotation.premultiply(adjustment);
    wrist
      .copy(pinchPoint)
      .sub(wristDirection.copy(arm.grip.position).applyQuaternion(wristRotation));
  }

  arm.elbowLift = lift;
  inverse.copy(shoulderRotation).invert();
  elbowBend.copy(elbow).sub(shoulder).normalize().applyQuaternion(inverse);
  adjustment.setFromUnitVectors(arm.shoulderAxis, elbowBend);
  upper.quaternion.multiply(adjustment);
  shoulderRotation.multiply(adjustment);
  // Turn the upper arm into the plane of the bend. The elbow hinges in
  // that plane and the forearm carries the remaining turn of the hand.
  inverse.copy(shoulderRotation).invert();
  wristDirection.copy(wrist).sub(elbow).normalize().applyQuaternion(inverse);
  bendPlane.crossVectors(arm.shoulderAxis, wristDirection).normalize();
  adjustment.setFromUnitVectors(arm.hinge, bendPlane).slerp(neutral, 1 - arm.holding);
  upper.quaternion.multiply(adjustment);
  shoulderRotation.multiply(adjustment);
  forearm.quaternion.slerp(arm.elbowBind, arm.holding);
  elbowRotation.copy(shoulderRotation).multiply(forearm.quaternion);
  inverse.copy(elbowRotation).invert();
  wristDirection.copy(wrist).sub(elbow).normalize().applyQuaternion(inverse);
  adjustment.setFromUnitVectors(arm.elbowAxis, wristDirection);
  forearm.quaternion.multiply(adjustment);
  elbowRotation.multiply(adjustment);
  // Decompose the solved wrist into swing and axial roll. The three
  // skinning bones turn progressively about the elbow-to-wrist line,
  // without rotating the elbow, moving the grip or delaying a release.
  wristDelta.copy(elbowRotation).invert().multiply(wristRotation).multiply(arm.bindWristInverse);
  const along = arm.elbowAxis.dot(forearmAxis.set(wristDelta.x, wristDelta.y, wristDelta.z));
  const twist = 2 * Math.atan2(along * Math.sign(wristDelta.w), Math.abs(wristDelta.w));
  for (const { node, bind, fraction } of arm.rolls) {
    node.quaternion.copy(bind).multiply(adjustment.setFromAxisAngle(yAxis, twist * fraction));
  }
  hand.quaternion.copy(elbowRotation.invert()).multiply(wristRotation);
}

export async function loadAvatar(): Promise<AvatarAsset> {
  const avatar = await new GLTFLoader().loadAsync(asset('table3d/player.glb'));
  finishPortrait(avatar.scene);
  return avatar;
}

export function createAvatar(asset: AvatarAsset, appearance: Appearance, seat = 0): TableAvatar {
  const object = new THREE.Group();
  const model = clone(asset.scene);
  object.add(model);
  const materials = new Map<THREE.Material, THREE.Material>();
  const skeletons = new Set<THREE.Skeleton>();
  const meshes: THREE.Mesh[] = [];
  const ownMaterial = (material: THREE.Material) => {
    let copy = materials.get(material);
    if (!copy) {
      copy = material.clone();
      materials.set(material, copy);
    }
    return copy;
  };
  model.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    meshes.push(node);
    node.material = Array.isArray(node.material)
      ? node.material.map(ownMaterial)
      : ownMaterial(node.material);
    node.receiveShadow = true;
    node.castShadow = true;
    if (node instanceof THREE.SkinnedMesh) {
      node.frustumCulled = false;
      skeletons.add(node.skeleton);
    }
  });
  const variants = Object.fromEntries(
    Object.entries(partNames).map(([key, names]) => [
      key,
      names.map((name) => model.getObjectByName(name)),
    ]),
  ) as Record<keyof typeof partNames, (THREE.Object3D | undefined)[]>;
  const fringe = model.getObjectByName('Fringe');
  function fitHair(hat: number) {
    if (hat) fringe?.scale.set(0.85, 0.5, 0.85);
    else fringe?.scale.setScalar(1);
  }
  let firstPerson = false;
  let currentAppearance = appearance;
  const applyAppearance = (next: Appearance) => {
    fitHair(next.hat);
    for (const mesh of meshes) {
      mesh.visible = !firstPerson || mesh.name === 'Arms' || mesh.parent?.name === 'Arms';
    }
    for (const [part, nodes] of Object.entries(variants) as [
      keyof typeof partNames,
      typeof variants.base,
    ][]) {
      for (const [index, node] of nodes.entries()) {
        if (node)
          node.visible = !firstPerson && (part === 'body' ? next.base : next[part]) === index;
      }
    }
    const skin = skinColors[next.skin] ?? skinColors[1];
    const shirt = shirts[next.shirt] ?? shirts[0];
    for (const material of materials.values()) {
      if (!(material instanceof THREE.MeshStandardMaterial)) continue;
      if (material.name === 'Skin') material.color.setHex(skin);
      if (material.name === 'Lip')
        material.color.setHex(skin).multiply(next.base === 2 ? rouge : lipTint);
      if (material.name === 'Cheek') material.color.setHex(skin).multiply(cheekTint);
      if (material.name === 'Nail') material.color.setHex(skin).lerp(nailHighlight, 0.24);
      if (material.name === 'Shirt') material.color.setHex(shirt);
      if (material.name === 'Piping') material.color.setHex(shirt).multiplyScalar(0.33);
      if (material.name === 'Hair') material.color.setHex(hairColors[next.base] ?? hairColors[0]);
    }
  };
  applyAppearance(appearance);

  const head = model.getObjectByName('Head');
  const spine = model.getObjectByName('Spine');
  const chest = model.getObjectByName('Chest');
  const chestBase = chest?.quaternion.clone();
  const chestY = chest?.position.y ?? 0;
  let trunkPitch = 0;
  let trunkYaw = 0;
  const motion = new SeatMotion(seat);
  const jaw = model.getObjectByName('Jaw');
  const eyes = ['L', 'R'].map((side) => {
    const joint = (name: string) =>
      model.getObjectByName(name + side) ?? model.getObjectByName(`${name}.${side}`);
    const eye = joint('Eye');
    const iris = joint('Pupil');
    const brow = joint('Brow');
    return {
      eye,
      iris,
      brow,
      eyeY: eye?.position.y ?? 0,
      wink: side === 'L' ? 'perica' : 'perico',
      pupilOrigin: iris?.position.clone(),
      browY: brow?.position.y ?? 0,
    };
  });
  const lowerLip = model.getObjectByName('LowerLip');
  const lipY = lowerLip?.position.y ?? 0;
  const tongue = model.getObjectByName('Tongue');
  const arms = [bindArm(model, 'L'), bindArm(model, 'R')].filter((arm) => arm !== undefined);
  const tongueBase = tongue?.position.x ?? 0;
  if (tongue) tongue.scale.setScalar(0);
  const headBase = head?.quaternion.clone();
  const jawBase = jaw?.quaternion.clone();
  const look = new THREE.Euler(0, 0, 0, 'YXZ');
  const rotation = new THREE.Quaternion();
  const mixer = new THREE.AnimationMixer(model);
  const clips = new Map(asset.animations.map((clip) => [clip.name.toLowerCase(), clip]));
  const idleClip = clips.get('idle');
  const idle = idleClip && mixer.clipAction(idleClip).play();
  const idleRate = 0.76 + seat * 0.09;
  idle?.setEffectiveTimeScale(idleRate);
  let action: THREE.AnimationAction | undefined;
  let clipName = '';
  let actionTime = 0;
  let actionDuration = 0;
  let signalTime = 0;
  let expression = '';
  let openness = 0;
  let snapGrip = true;
  let sharedSupport = 0;
  const restingHand: CardGrip = {
    x: 0.124,
    y: 0.79,
    z: 0.57,
    roll: 1.62,
    pitch: 0.65,
    index: -2,
    amount: 1,
  };
  const workingGrip: CardGrip = { ...restingHand, index: -1 };
  const sharedGrip: CardGrip = { x: 0, y: 0, z: 0, roll: 0, pitch: 0, index: -1, amount: 0 };

  function play(name: string, duration?: number) {
    const clip = clips.get(name);
    if (!clip || name === 'idle') return;
    const next = mixer.clipAction(clip);
    if (action && next !== action) action.fadeOut(0.12);
    idle?.fadeOut(0.12);
    next.reset().setEffectiveWeight(1).setLoop(THREE.LoopOnce, 1);
    next.clampWhenFinished = true;
    if (duration) next.setDuration(duration);
    else next.setEffectiveTimeScale(1);
    next.fadeIn(0.12).play();
    action = next;
    clipName = name;
    actionTime = actionDuration = duration ?? clip.duration;
  }

  return {
    object,
    setAppearance(next) {
      const previous = currentAppearance;
      if (
        next.base === previous.base &&
        next.hair === previous.hair &&
        next.hat === previous.hat &&
        next.glasses === previous.glasses &&
        next.skin === previous.skin &&
        next.shirt === previous.shirt
      )
        return;
      currentAppearance = next;
      applyAppearance(next);
    },
    play,
    fanStyle(animate) {
      return animate ? motion.fan(currentAppearance.base) : character(currentAppearance.base).fan;
    },
    truco(yaw) {
      motion.truco(yaw);
    },
    watchPlay(yaw) {
      motion.watchPlay(yaw);
    },
    firstPerson(enabled) {
      if (firstPerson === enabled) return;
      firstPerson = enabled;
      // A moving elbow shifts the skin at the wrist even with a fixed
      // pinch. Keep the selectable hand still between deliberate actions.
      idle?.setEffectiveTimeScale(enabled ? 0 : idleRate);
      applyAppearance(currentAppearance);
    },
    resetGrip() {
      mixer.stopAllAction();
      idle?.reset().setEffectiveWeight(1).play();
      action = undefined;
      clipName = '';
      signalTime = 0;
      sharedSupport = 0;
      for (const arm of arms) arm.gestureLift = 0;
      motion.reset();
      openness = 0;
      snapGrip = true;
    },
    update(dt, pose, mouth = 0, grips, animate = true, liveLook = false, reach, handling) {
      // Restore the tracks' base before the mixer so procedural deltas never accumulate.
      if (head && headBase) head.quaternion.copy(headBase);
      if (chest && chestBase) chest.quaternion.copy(chestBase);
      if (jaw && jawBase) jaw.quaternion.copy(jawBase);
      for (const { joints } of arms)
        for (const { node, base } of joints) node.quaternion.copy(base);
      if (action && (actionTime -= dt) <= 0) {
        action.fadeOut(0.16);
        idle?.reset().fadeIn(0.16).play();
        action = undefined;
        clipName = '';
      }
      mixer.update(animate ? dt : 0);
      // Every exported clip includes rest scales. Fit the fringe afterwards.
      fitHair(currentAppearance.hat);
      signalTime = Math.max(0, signalTime - dt);
      const style = character(currentAppearance.base);
      const acting =
        animate && !firstPerson
          ? motion.advance(
              dt,
              !!(grips?.left.amount || grips?.right.amount) && !clipName && !reach,
              liveLook,
              signalTime > 0,
              currentAppearance.base,
              !!reach || !!handling,
            )
          : undefined;
      // Pose the torso first. The arm solver then keeps both thumbs at the
      // card corners even as the shoulders rise or the player leans in.
      const lean = handling?.lean ?? reach?.lean ?? 0;
      const phase = actionDuration ? 1 - actionTime / actionDuration : 1;
      const reaction = animate && clipName ? bodyGesture(clipName, phase) : undefined;
      // Hinge at the waist to reach a played card without lengthening
      // the bones or forcing the far wrist through the table.
      const overTable = handling?.reach ?? 0;
      const bend = 0.245 + 0.33 * overTable;
      const turn = handling?.turn ?? (reach?.side ?? 0) * 0.17;
      const watching = liveLook || signalTime > 0 ? 0 : lean;
      const forward = firstPerson ? 0 : style.lean + (acting?.lean ?? 0) + (reaction?.lean ?? 0);
      const shoulderTurn = firstPerson
        ? 0
        : style.twist + (acting?.twist ?? 0) + (reaction?.twist ?? 0);
      if (chest && chestBase) {
        chestBase.copy(chest.quaternion);
        chest.position.y = chestY + (acting?.lift ?? 0);
        const pitch = THREE.MathUtils.lerp(forward, bend, lean);
        const yaw = THREE.MathUtils.lerp(shoulderTurn, turn, lean);
        // A rapid bottom deal changes the hand target several times per
        // second. Keep the weight of the torso behind the faster wrist.
        trunkPitch = snapGrip || !animate ? pitch : damp(trunkPitch, pitch, dt, 22);
        trunkYaw = snapGrip || !animate ? yaw : damp(trunkYaw, yaw, dt, 16);
        const roll = firstPerson ? 0 : (style.slope + (acting?.sway ?? 0)) * (1 - lean);
        chest.quaternion.multiply(rotation.setFromEuler(look.set(trunkPitch, trunkYaw, roll)));
        // Keep the seat planted. The lumbar spine carries most of a reach
        // while the upper back contributes more of a turn or a shrug.
        if (spine) {
          spine.quaternion.setFromEuler(
            look.set(0.71 * trunkPitch - 0.032 * (1 - lean), trunkYaw * 0.39, roll * 0.58),
          );
          chest.quaternion.premultiply(inverse.copy(spine.quaternion).invert());
        }
      }
      const releasing = clipName === 'fold' || clipName === 'deal';
      const brace = releasing
        ? 1
        : reach
          ? THREE.MathUtils.smoothstep(reach.take, 0, 0.68) * (1 - reach.back)
          : 0;
      const snap = snapGrip || !animate;
      sharedSupport = snap ? brace : damp(sharedSupport, brace, dt, 30);
      let leftGrip = grips?.left;
      let rightGrip = grips?.right;
      if (
        leftGrip?.amount &&
        rightGrip?.amount &&
        leftGrip.index !== rightGrip.index &&
        sharedSupport > 0.002
      ) {
        // Before a hand leaves, bring the other thumb across the shared
        // lower corners so neither of the two remaining cards floats free.
        const support = reach?.side === -1 ? rightGrip : leftGrip;
        const y = (leftGrip.y + rightGrip.y) / 2 - 0.006 * Math.cos(support.pitch);
        const z = (leftGrip.z + rightGrip.z) / 2 - 0.006 * Math.sin(support.pitch);
        sharedGrip.x = THREE.MathUtils.lerp(
          support.x,
          (leftGrip.x + rightGrip.x) / 2,
          sharedSupport,
        );
        sharedGrip.y = THREE.MathUtils.lerp(support.y, y, sharedSupport);
        sharedGrip.z = THREE.MathUtils.lerp(support.z, z, sharedSupport);
        sharedGrip.roll = THREE.MathUtils.lerp(
          support.roll,
          (leftGrip.roll + rightGrip.roll) / 2,
          sharedSupport,
        );
        sharedGrip.pitch = support.pitch;
        sharedGrip.index = support.index;
        sharedGrip.amount = support.amount;
        if (support === leftGrip) leftGrip = sharedGrip;
        else rightGrip = sharedGrip;
      }
      // Keep free hands under the same constraints as the card hand. The
      // shoulder track leads a call or celebration, with a softer wrist accent.
      for (const arm of arms) {
        for (const { node, base } of arm.joints) base.copy(node.quaternion);
        const left = arm.side === 'L';
        const gesture = !!clipName && clipName !== 'fan' && clipName !== 'draw';
        let grip = left ? leftGrip : rightGrip;
        // Keep free hands braced on the rim as the fan empties. The same
        // target guides the playing hand back from its last release.
        const atRail = grips !== undefined || (!left && style.fan.singleHand);
        // A baked celebration opens the fingers. At the table the actual
        // grip decides whether they can open, even on an early win.
        if (atRail) for (const { node, bind } of arm.releaseJoints) node.quaternion.copy(bind);
        const free = atRail && !grip?.amount && !handling && !reach;
        const lift = free && reaction ? (left ? reaction.left : reaction.right) : 0;
        arm.gestureLift = snap || grip?.amount ? 0 : damp(arm.gestureLift, lift, dt, 23);
        if (atRail && !grip?.amount) {
          const tap = left ? 0 : (acting?.tap ?? 0);
          const h = arm.gestureLift;
          const side = left ? -1 : 1;
          restingHand.x = (left ? -0.183 : 0.154) + style.fan.x * 0.16 + side * 0.31 * h;
          // While the other arm reaches across the table, the shoulder
          // tips forward. Let the trailing fingertips skim the raised rim.
          restingHand.y = (left ? 0.759 : 0.764) + 0.003 * tap + 0.005 * overTable + h;
          restingHand.z = (left ? 0.569 : 0.566) - 0.19 * h + 1.8 * h * h;
          restingHand.roll = side * ((left ? 1.97 : 1.64) - 1.76 * Math.sin(8 * h));
          restingHand.pitch = (left ? 0.39 : 0.31) + 0.055 * tap - 3.15 * h;
          grip = restingHand;
        }
        // Deck work is already timed to the papers. Interpolating a second
        // time in the grip transfer would leave the thumb a frame behind.
        const work = left ? handling?.left : handling?.right;
        if (work) {
          const w = work.weight;
          const home = grip?.amount ? grip : work;
          workingGrip.x = THREE.MathUtils.lerp(home.x, work.x, w);
          workingGrip.y = THREE.MathUtils.lerp(home.y, work.y, w) + 0.041 * 4 * w * (1 - w);
          workingGrip.z = THREE.MathUtils.lerp(home.z, work.z, w);
          workingGrip.roll = home.roll;
          workingGrip.pitch = home.pitch;
          workingGrip.index = grip?.index ?? -1;
          workingGrip.amount = grip?.amount ? 1 : w;
          grip = workingGrip;
        }
        const placing = reach?.side === (left ? -1 : 1) ? reach : undefined;
        poseArm(
          arm,
          object,
          grip,
          !atRail && !work && !placing && gesture && !grip?.amount,
          dt,
          snap,
          placing,
          acting?.tap,
          work,
          (acting?.shoulder ?? 0) + (reaction?.shrug ?? 0),
        );
      }
      snapGrip = false;
      if (head && headBase) {
        headBase.copy(head.quaternion);
        // Counter the shoulder turn. The eyes follow the hand on its way
        // out, then settle back when the player brings the wrist home.
        const aim = handling?.right ?? handling?.left ?? reach?.grip;
        const toward = aim ? Math.atan2(-aim.x, seatDistance - aim.z) : 0;
        const pitch =
          (pose?.pitch ?? 0) +
          (acting?.pitch ?? 0) +
          THREE.MathUtils.lerp(style.chin - style.lean, -bend, lean) +
          watching * (0.456 + 0.12 * overTable);
        const yaw =
          (pose?.yaw ?? 0) +
          (acting?.yaw ?? 0) -
          THREE.MathUtils.lerp(style.twist * 0.85, turn, lean) +
          toward * watching;
        const tilt = (style.tilt - style.slope) * (1 - lean) + (acting?.roll ?? 0);
        head.quaternion.multiply(rotation.setFromEuler(look.set(pitch, yaw, tilt)));
      }
      if (jaw && jawBase) {
        jawBase.copy(jaw.quaternion);
        openness = animate ? damp(openness, Math.max(mouth, acting?.speech ?? 0), dt, 24) : 0;
        jaw.scale.y = 1 + openness * 1.96;
        if (lowerLip) lowerLip.position.y = lipY - openness * 0.009;
        jaw.quaternion.multiply(rotation.setFromEuler(look.set(openness * 0.05, 0, 0)));
      }
      for (const { eye, iris, brow, wink, pupilOrigin, browY, eyeY } of eyes) {
        const closed = signalTime > 0 && (expression === wink || expression === 'receta');
        if (eye) {
          const reading = Math.max(acting?.reading ?? 0, watching * 0.6);
          eye.position.y = eyeY - 0.0027 * reading;
          eye.scale.y = closed
            ? 0.09
            : (1 - 0.94 * (acting?.blink ?? 0)) * (1 - 0.29 * reading - (acting?.squint ?? 0));
        }
        if (iris && pupilOrigin) {
          iris.position.x = pupilOrigin.x + (acting?.gazeX ?? 0);
          iris.position.y = pupilOrigin.y + (acting?.gazeY ?? 0) - 0.0016 * watching;
        }
        if (brow)
          brow.position.y =
            browY + (acting?.brow ?? 0) + (wink === 'perico' ? -1 : 1) * (acting?.arch ?? 0);
      }
      if (tongue) {
        const showing = signalTime > 0 && ['seven_spades', 'seven_coins'].includes(expression);
        tongue.scale.setScalar(showing ? 1 : 0);
        tongue.position.x = tongueBase + (expression === 'seven_spades' ? -0.035 : 0.035);
      }
    },
    signal(kind) {
      expression = kind;
      signalTime = 0.65;
    },
    dispose() {
      mixer.stopAllAction();
      mixer.uncacheRoot(model);
      for (const material of materials.values()) material.dispose();
      for (const skeleton of skeletons) skeleton.dispose();
      object.removeFromParent();
    },
  };
}

export function disposeScene(root: THREE.Object3D) {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();
  const skeletons = new Set<THREE.Skeleton>();
  root.traverse((node) => {
    if (node instanceof THREE.Mesh) {
      geometries.add(node.geometry);
      for (const material of Array.isArray(node.material) ? node.material : [node.material]) {
        materials.add(material);
        for (const property of Object.values(material)) {
          if (property instanceof THREE.Texture) textures.add(property);
        }
      }
    }
    if (node instanceof THREE.SkinnedMesh) skeletons.add(node.skeleton);
  });
  for (const geometry of geometries) geometry.dispose();
  for (const material of materials) material.dispose();
  for (const texture of textures) texture.dispose();
  for (const skeleton of skeletons) skeleton.dispose();
}
