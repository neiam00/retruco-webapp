import * as THREE from 'three';
import { asset } from '$app/paths';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { finishPortrait } from './lighting.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import type { Appearance } from '#lib/appearance.js';
import { damp, seatDistance, type LookAngles } from './camera.js';
import type { Handling, DeckGrip } from './deck-motion.js';
import type { Reach } from './card-play.js';
import { character, SeatMotion } from './seat-motion.js';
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
const paperUp = yAxis.clone().applyQuaternion(bindPaper);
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
const pinchPoint = new THREE.Vector3();
const palmAxis = new THREE.Vector3();
const forearmAxis = new THREE.Vector3();
const wristDelta = new THREE.Quaternion();
const neutral = new THREE.Quaternion();
// Angles in radians. The rail pose opens each knuckle from the card
// grip, fans the fingertips slightly and leaves a soft bend at each PIP.
const fingerPoses = {
  Index: { loose: 0.26, extend: { L: 0.335, R: 0.37 }, spread: 0, curl: 0.23 },
  Middle: { loose: 0.4, extend: { L: 0.565, R: 0.55 }, spread: 0.03, curl: 0.305 },
  Ring: { loose: 0.55, extend: { L: 0.71, R: 0.55 }, spread: 0.02, curl: 0.34 },
  Little: { loose: 0.68, extend: { L: 0.66, R: 0.49 }, spread: -0.06, curl: 0.37 },
};

function bindArm(model: THREE.Object3D, side: 'L' | 'R') {
  const joint = (name: string) =>
    model.getObjectByName(name + side) ?? model.getObjectByName(`${name}.${side}`);
  const upper = joint('Arm');
  const forearm = joint('Forearm');
  const hand = joint('Hand');
  const grip = joint('Grip');
  const thumb = joint('Thumb');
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
  // Swing the thumb out of opposition at its saddle. Convert each
  // model-space rotation vector to a local offset once at bind time.
  const thumbInverse = thumb?.getWorldQuaternion(new THREE.Quaternion()).invert();
  const thumbTurn =
    side === 'L' ? new THREE.Vector3(0.57, -1.01, -1.57) : new THREE.Vector3(0.703, 0.905, 1.275);
  const thumbAngle = thumbTurn.length();
  return {
    side,
    upper,
    forearm,
    hand,
    grip,
    curls,
    joints: [
      upper,
      forearm,
      hand,
      ...(thumb ? [thumb] : []),
      ...(fingers ? [fingers] : []),
      ...curls.flatMap(({ node, base }) => [node, base]),
    ].map((node) => ({ node, base: node.quaternion.clone() })),
    shoulderAxis: forearm.position.clone().normalize(),
    elbowAxis: hand.position.clone().normalize(),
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
    fingers,
    thumbBind: thumb?.quaternion.clone(),
    fingersBind: fingers?.quaternion.clone(),
    fingerAxis:
      fingers && xAxis.clone().applyQuaternion(fingers.getWorldQuaternion(inverse).invert()),
    thumbAxis: thumbInverse && paperUp.clone().applyQuaternion(thumbInverse),
    thumbRest:
      thumbInverse &&
      new THREE.Quaternion().setFromAxisAngle(
        thumbTurn.normalize().applyQuaternion(thumbInverse),
        thumbAngle,
      ),
    holding: 0,
    gesturing: 0,
    resting: 0,
    index: -1,
    transfer: 1,
    fromRail: false,
    gestureLift: 0,
    rolls,
    contact: new THREE.Vector3(),
    from: new THREE.Vector3(),
    orientation: new THREE.Quaternion(),
    fromOrientation: new THREE.Quaternion(),
  };
}

type Arm = NonNullable<ReturnType<typeof bindArm>>;

// Peak lift above the rail in metres. Let the right hand lead the
// conversation and give the two hands different arcs on a win.
function gestureHeight(clip: string, left: boolean) {
  if (clip === 'win') return left ? 0.128 : 0.194;
  if (left) return 0;
  if (clip === 'bid') return 0.108;
  if (clip === 'decline') return 0.058;
  if (clip === 'accept') return 0.034;
  return 0;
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
  overTable = 0,
) {
  const outward = arm.side === 'L' ? 1 : -1;
  const raised = THREE.MathUtils.smoothstep(arm.gestureLift, 0.01, 0.12);
  const opening = work ? work.open * work.weight : (reach?.open ?? 0);
  const { upper, forearm, hand } = arm;
  const returning = reach?.back ?? 0;
  const amount = reach ? 1 - returning * (1 - (target?.amount ?? 0)) : (target?.amount ?? 0);
  arm.gesturing = snap || reach ? Number(gesture) : damp(arm.gesturing, Number(gesture), dt, 30);
  if (Math.abs(arm.gesturing - Number(gesture)) < 0.002) arm.gesturing = Number(gesture);
  const holding = amount * (1 - arm.gesturing);
  arm.holding =
    snap || (reach && (returning > 0 || arm.holding > 0.97))
      ? holding
      : damp(arm.holding, holding, dt, 36);
  if (Math.abs(arm.holding - holding) < 0.002) arm.holding = holding;

  // At release the card continues independently. The same wrist then
  // recovers to a surviving card, the rail or the relaxed animation.
  const rest = target;
  if (reach) target = reach.grip;
  if (target && amount > 0) {
    if (snap || arm.index === -1) arm.transfer = 1;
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
  forearm.quaternion.multiply(
    adjustment.setFromAxisAngle(arm.outwardAxis, 0.42 * outward * relaxed),
  );
  forearm.quaternion.multiply(adjustment.setFromAxisAngle(arm.lowerAxis, 0.12 * relaxed));
  forearm.quaternion.multiply(adjustment.setFromAxisAngle(yAxis, 1.14 * outward * relaxed));
  hand.quaternion.multiply(adjustment.setFromAxisAngle(yAxis, 0.55 * outward * relaxed));
  const knuckles = 0.32 * opening;
  if (knuckles && arm.fingers && arm.fingerAxis)
    arm.fingers.quaternion.multiply(adjustment.setFromAxisAngle(arm.fingerAxis, knuckles));
  if (arm.thumb && arm.thumbAxis)
    arm.thumb.quaternion.multiply(
      adjustment.setFromAxisAngle(arm.thumbAxis, outward * (0.17 * relaxed - 0.27 * opening)),
    );
  if (arm.thumb && arm.thumbRest && resting)
    arm.thumb.quaternion.multiply(
      adjustment.slerpQuaternions(neutral, arm.thumbRest, resting * (1 - 0.44 * raised)),
    );
  for (const [finger, { node, base, pose }] of arm.curls.entries()) {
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
  object.getWorldQuaternion(paperRotation).multiply(arm.orientation);
  object.localToWorld(pinchPoint.copy(arm.contact));
  wristTarget
    .copy(pinchPoint)
    .sub(wristDirection.copy(arm.grip.position).applyQuaternion(paperRotation));
  wrist.lerp(wristTarget, arm.holding);
  wristRotation.slerp(paperRotation, arm.holding);

  // Solve the two bone chain at its original lengths. The elbow pole comes
  // from the animated shoulder and stays fixed during the wrist correction.
  bendPlane.copy(elbow).sub(shoulder);
  if (overTable) {
    // Spread the elbows as the chest comes over the rail. A vertical
    // elbow pole would drive the forearms down through the wooden rim.
    object.getWorldQuaternion(adjustment);
    elbowBend.set(outward * 0.225, -0.034, 0).applyQuaternion(adjustment);
    bendPlane.lerp(elbowBend, overTable);
  }
  for (let pass = 0; ; pass++) {
    wristDirection.copy(wrist).sub(shoulder);
    const distance = THREE.MathUtils.clamp(
      wristDirection.length(),
      Math.abs(arm.upperLength - arm.forearmLength) + 0.001,
      arm.upperLength + arm.forearmLength - 0.001,
    );
    wristDirection.normalize();
    elbowBend
      .copy(bendPlane)
      .addScaledVector(wristDirection, -bendPlane.dot(wristDirection))
      .normalize();
    const along = (arm.upperLength ** 2 - arm.forearmLength ** 2 + distance ** 2) / (2 * distance);
    const away = Math.sqrt(Math.max(0, arm.upperLength ** 2 - along ** 2));
    elbow.copy(shoulder).addScaledVector(wristDirection, along).addScaledVector(elbowBend, away);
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
      : THREE.MathUtils.lerp(1.05, 0.3, resting);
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

  inverse.copy(shoulderRotation).invert();
  elbowBend.copy(elbow).sub(shoulder).normalize().applyQuaternion(inverse);
  adjustment.setFromUnitVectors(arm.shoulderAxis, elbowBend);
  upper.quaternion.multiply(adjustment);
  shoulderRotation.multiply(adjustment);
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
  const chest = model.getObjectByName('Chest');
  const chestBase = chest?.quaternion.clone();
  const chestY = chest?.position.y ?? 0;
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
      // Hinge at the waist to reach a played card without lengthening
      // the bones or forcing the far wrist through the table.
      const overTable = handling?.reach ?? 0;
      const bend = 0.245 + 0.46 * overTable;
      const turn = handling?.turn ?? (reach?.side ?? 0) * 0.17;
      const watching = liveLook || signalTime > 0 ? 0 : lean;
      const forward = firstPerson ? 0 : style.lean + (acting?.lean ?? 0);
      const shoulderTurn = firstPerson ? 0 : style.twist + (acting?.twist ?? 0);
      if (chest && chestBase) {
        chestBase.copy(chest.quaternion);
        chest.position.y = chestY + (acting?.lift ?? 0);
        chest.quaternion.multiply(
          rotation.setFromEuler(
            look.set(
              THREE.MathUtils.lerp(forward, bend, lean),
              THREE.MathUtils.lerp(shoulderTurn, turn, lean),
              firstPerson ? 0 : style.slope * (1 - lean),
            ),
          ),
        );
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
      const phase = actionDuration ? 1 - actionTime / actionDuration : 1;
      const accent =
        THREE.MathUtils.smoothstep(phase, 0, 0.38) *
        (1 - THREE.MathUtils.smoothstep(phase, 0.53, 1));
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
        if (atRail) {
          if (arm.thumb && arm.thumbBind) arm.thumb.quaternion.copy(arm.thumbBind);
          if (arm.fingers && arm.fingersBind) arm.fingers.quaternion.copy(arm.fingersBind);
        }
        const free = atRail && !grip?.amount && !handling && !reach;
        const lift = free ? gestureHeight(clipName, left) * accent : 0;
        arm.gestureLift = snap || grip?.amount ? 0 : damp(arm.gestureLift, lift, dt, 23);
        if (atRail && !grip?.amount) {
          const tap = left ? 0 : (acting?.tap ?? 0);
          const h = arm.gestureLift;
          const side = left ? -1 : 1;
          restingHand.x = (left ? -0.183 : 0.154) + style.fan.x * 0.16 + side * 0.16 * h;
          // While the other arm reaches across the table, the shoulder
          // tips forward. Let the trailing fingertips skim the raised rim.
          restingHand.y = (left ? 0.755 : 0.76) + 0.003 * tap + 0.005 * overTable + h;
          restingHand.z = (left ? 0.569 : 0.566) - 0.31 * h;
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
          snap || !!work,
          placing,
          acting?.tap,
          work,
          overTable,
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
