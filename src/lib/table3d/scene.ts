import * as THREE from 'three';
import { loadRoom } from './room.js';
import { defaultAppearance } from '#lib/appearance.js';
import type { CardSound } from '#lib/card-sounds.js';
import { cardName } from '#lib/cards.js';
import type { Card, Emblem, Snapshot } from '#lib/protocol.js';
import type { MouthLevel } from '#lib/voice-levels.js';
import {
  createAvatar,
  disposeScene,
  loadAvatar,
  type AvatarAsset,
  type TableAvatar,
} from './avatar.js';
import {
  clampLook,
  cameraFieldOfView,
  centeredTableLook,
  damp,
  eyeDistance,
  eyeHeight,
  handLook,
  headPose,
  liftForPitch,
  lookAtSeat,
  neutralLook,
  seatDistance,
  seatPoint,
  seatYaw,
  type HeadPose,
  type LookAngles,
} from './camera.js';
import { trickGlow } from './trick-glow.js';
import { loadCardTexture, TableCards, type TableCard } from './cards.js';
import {
  flexAt,
  paperAt,
  playDuration,
  reachAt,
  returnHand,
  takeCard,
  touchFelt,
  type PlayPath,
} from './card-play.js';
import { FramePacer } from './frame-pacer.js';
import { trucoDuration } from './seat-motion.js';
import { lightTableRoom } from './lighting.js';
import {
  fanGrip,
  fanOffset,
  fanScale,
  fanSlot,
  handFan,
  type FanOffset,
  type FanSlot,
  type HandFan,
  type HandGrips,
} from './hand-fan.js';
import {
  cueDuration,
  playSound,
  tableCue,
  type TableCue,
  dealtFace,
  peekFace,
  sceneIdentity,
  viewSeat,
  visualChanges,
  type Placement,
  type TableAction,
} from './presentation.js';
import type { Quality } from './preferences.js';
import {
  beginSplit,
  cutApart,
  cutTogether,
  cutSpot,
  riffleStart,
  viraLands,
  dealAt,
  packSize,
  planDeal,
  shuffleAt,
  shuffleDuration,
  shuffleStart,
  type Deal,
  type Handling,
  type MovingCard,
} from './deck-motion.js';
import {
  collectionAt,
  collectionDuration,
  collectionSounds,
  type Collection,
  type Row,
} from './collection.js';
import { deckLayerSpacing, deckSlot, playedSlot, viraSlot } from './table-layout.js';

export interface PointerLabel {
  text: string;
  x: number;
  y: number;
}

interface Callbacks {
  ready(): void;
  failure(): void;
  dealing(value: boolean): void;
  pose(value: HeadPose): void;
  hover(value: PointerLabel | null): void;
  cue(value: TableCue | null): void;
  landed(kind: CardSound, seat?: number): void;
  outcome(snapshot: Snapshot): void;
}

interface SceneProps {
  canSelectCard: boolean;
  selectedBottom: number | null;
  selectedTop: number | null;
  cardLabels: boolean;
  reducedMotion: boolean;
  autoFocusCantos: boolean;
  poses: ReadonlyMap<number, HeadPose>;
}

interface VisibleCard extends TableCard {
  card?: Card;
  selectable?: number;
}

interface HeldCard extends VisibleCard {
  offset: FanOffset;
  slot: FanSlot;
}

interface Transform {
  position: THREE.Vector3;
  rotation: THREE.Quaternion;
  scale?: number;
}

interface DeckSequence {
  snapshot: Snapshot;
  deal?: Deal;
  collection?: Collection;
  speed: number;
  elapsed: number;
  landed: number;
  cameraGeneration: number;
}

interface PlacementFlight {
  seat: number;
  path: PlayPath;
}

type Flight = {
  card: VisibleCard;
  started: number;
  duration: number;
  sound?: ReturnType<typeof playSound>;
} & (
  | PlacementFlight
  | {
      from: Transform;
      to: () => Transform;
      lift: number;
    }
);

const profile = {
  desktop: { dpr: 1.75, pixels: 2_650_000, shadows: true },
  mobile: { dpr: 1, pixels: 990_000, shadows: false },
  'mobile-low': { dpr: 1, pixels: 520_000, shadows: false },
};
const tableEuler = new THREE.Euler();
const cantoFocusDuration = 0.74;
const emptyGrip = { x: 0, y: 0, z: 0, roll: 0, pitch: 0, index: -1, amount: 0 };
const noMouth = new Map<number, MouthLevel>();
const initialProps: SceneProps = {
  canSelectCard: false,
  selectedBottom: null,
  selectedTop: null,
  cardLabels: true,
  reducedMotion: false,
  autoFocusCantos: true,
  poses: new Map(),
};

export class TableScene {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly world = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(58, 1, 0.04, 24);
  private readonly ray = new THREE.Raycaster();
  private readonly pointer = new THREE.Vector2();
  private readonly avatars: TableAvatar[] = [];
  private readonly remoteLook: LookAngles[] = [];
  private readonly held = new Map<number, Map<number, HeldCard>>();
  private readonly loose: VisibleCard[] = [];
  private readonly played = new Map<string, VisibleCard>();
  private sequence?: DeckSequence;
  private openingCut?: { snapshot: Snapshot; point?: number };
  private lastDeckFrame?: number;
  private fastCut = false;
  private handling: (Handling | undefined)[] = [];
  private readonly packetLook = { pitch: 0, yaw: 0, lean: 0 };
  private readonly flights = new Map<VisibleCard, Flight>();
  private readonly reaches = new Map<number, { path: PlayPath; started: number }>();
  private readonly contacts = new THREE.Group();
  private readonly labels = new Map<number, HTMLElement>();
  private readonly labelView = new THREE.Matrix4();
  private readonly labelProjection = new THREE.Matrix4();
  private labelsDirty = true;
  private labelCeiling = 1;
  private readonly seatFans: (HandFan & { lift: number; time: number })[] = [];
  private readonly grips: HandGrips[] = [];
  private readonly targetOffset = { x: 0, rise: 0, layer: 0, roll: 0 };
  private readonly heldTransform: Transform = {
    position: new THREE.Vector3(),
    rotation: new THREE.Quaternion(),
  };
  private readonly projection = new THREE.Vector3();
  private readonly observer: ResizeObserver;
  private readonly quality: (typeof profile)[Quality];
  private readonly lowQuality: boolean;
  private cardSet?: TableCards;
  private room?: THREE.Object3D;
  private cableway?: THREE.AnimationMixer;
  private asset?: AvatarAsset;
  private vira?: VisibleCard;
  private hovered?: VisibleCard;
  private snapshot?: Snapshot;
  private resetKey?: number;
  private props = initialProps;
  private look = { ...neutralLook };
  private focus?: LookAngles;
  private manualView = false;
  private handFramed = false;
  private cantoCamera?: { returnTo: LookAngles; returnAt?: number };
  private cameraGeneration = 0;
  private dragging = false;
  private mouthLevels: ReadonlyMap<number, MouthLevel> = noMouth;
  private readonly framePacer = new FramePacer();
  private frame = 0;
  private idleTimer?: ReturnType<typeof setTimeout>;
  private time = 0;
  private canceled = false;
  private drawing = false;
  private ready = false;
  private schedule: { snapshot: Snapshot; action: TableAction; cameraGeneration: number }[] = [];
  private finishAt = 0;
  private cueUntil = 0;
  private glow?: ReturnType<typeof trickGlow>;
  private glowStart = 0;
  private poseTime = 0;
  private poseTimer?: ReturnType<typeof setInterval>;
  private poseSent?: HeadPose;
  private isDealing = false;
  private currentDeckSeat = 0;
  private collected?: { hand: number; cameraGeneration: number };
  private cardsDirty = false;
  private resizePending = true;
  private ownFanScale = fanScale(1, 720);
  private ownLook = 0;
  private motionUntil = 0;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    quality: Quality,
    private readonly callbacks: Callbacks,
    emblem?: Emblem,
  ) {
    this.quality = profile[quality];
    this.lowQuality = quality === 'mobile-low';
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: false,
      antialias: quality === 'desktop',
      powerPreference: quality === 'desktop' ? 'high-performance' : 'low-power',
    });
    lightTableRoom(this.world, this.renderer, this.quality.shadows);
    this.canvas.addEventListener('webglcontextlost', this.contextLost);
    this.observer = new ResizeObserver(() => {
      this.resizePending = true;
      this.invalidate();
    });
    this.observer.observe(this.canvas);
    void this.load(emblem).catch(() => this.fail());
  }

  private readonly contextLost = (event: Event) => {
    event.preventDefault();
    this.fail();
  };

  private async load(emblem?: Emblem) {
    const [room, avatar, texture] = await Promise.allSettled([
      loadRoom(this.lowQuality),
      loadAvatar(),
      loadCardTexture(emblem),
    ]);
    if (
      this.canceled ||
      room.status !== 'fulfilled' ||
      avatar.status !== 'fulfilled' ||
      texture.status !== 'fulfilled'
    ) {
      if (room.status === 'fulfilled') disposeScene(room.value.scene);
      if (avatar.status === 'fulfilled') disposeScene(avatar.value.scene);
      if (texture.status === 'fulfilled') texture.value.dispose();
      if (!this.canceled) this.fail();
      return;
    }
    this.room = room.value.scene;
    this.asset = avatar.value;
    this.world.add(this.room, this.contacts);
    this.room.updateWorldMatrix(true, true);
    this.room.traverse((node) => {
      node.matrixAutoUpdate = false;
      node.matrixWorldAutoUpdate = false;
      if (node instanceof THREE.Mesh) {
        node.receiveShadow = true;
        node.castShadow = node.name.includes('Table') || node.name.includes('Rail');
      }
    });
    // The plaster and skyline stay static. Only the two cabins and their
    // child meshes need to follow the cable paths authored in Blender.
    this.cableway = new THREE.AnimationMixer(this.room);
    for (const clip of room.value.animations) {
      if (!clip.name.startsWith('Teleferico')) continue;
      this.cableway.clipAction(clip).play();
    }
    this.room.traverse((node) => {
      if (!node.name.startsWith('Teleferico')) return;
      node.matrixAutoUpdate = true;
      node.traverse((part) => (part.matrixWorldAutoUpdate = true));
    });
    this.cableway.setTime(19);
    this.cardSet = new TableCards(texture.value, this.lowQuality);
    this.world.add(this.cardSet.shadows, this.cardSet.stock);
    this.drawing = true;
    if (this.snapshot) {
      const current = this.snapshot;
      const opening = this.openingCut;
      this.openingCut = undefined;
      this.snapshot = opening?.snapshot ?? current;
      this.baseline(this.snapshot);
      this.openingShuffle(this.snapshot);
      if (opening) this.receive(current, this.resetKey!, opening.point);
    }
    this.visibility(document.hidden);
  }

  private fail() {
    if (!this.canceled) {
      this.dispose();
      this.callbacks.failure();
    }
  }

  updateOptions(props: SceneProps) {
    const changedMotion = this.props.reducedMotion !== props.reducedMotion;
    if (this.props.autoFocusCantos !== props.autoFocusCantos) this.stopCantoCamera();
    const changedPick =
      this.props.selectedBottom !== props.selectedBottom ||
      this.props.selectedTop !== props.selectedTop;
    const changedPose =
      this.props.poses.size !== props.poses.size ||
      [...props.poses].some(([seat, pose]) => {
        const previous = this.props.poses.get(seat);
        return !previous || previous.yaw !== pose.yaw || previous.pitch !== pose.pitch;
      });
    this.props = props;
    if (changedMotion && this.snapshot) {
      if (props.reducedMotion) this.baseline(this.snapshot);
      else this.invalidate();
    }
    if (changedPick || changedPose) this.animateFor(0.38);
    if (!props.cardLabels && this.hovered) this.endHover();
  }

  setMouthLevels(levels: ReadonlyMap<number, MouthLevel>) {
    this.mouthLevels = levels;
    this.animateFor(0.22);
  }

  attachLabel(seat: number, label: HTMLElement) {
    this.labels.set(seat, label);
    this.labelsDirty = true;
    this.invalidate();
    return () => this.labels.delete(seat);
  }

  receive(snapshot: Snapshot, resetKey: number, localCut?: number) {
    const before = this.snapshot;
    if (before === snapshot && resetKey === this.resetKey) return;
    const reset =
      !before || this.resetKey !== resetKey || sceneIdentity(before) !== sceneIdentity(snapshot);
    this.snapshot = snapshot;
    this.resetKey = resetKey;
    if (!this.drawing) {
      // A CPU can finish the cut while the GLBs load. Retain only a
      // contiguous transition seen here, never replay a joined hand.
      if (
        reset ||
        document.hidden ||
        snapshot.state?.phase !== 'playing' ||
        snapshot.state.seats.some((player) => player.plays.some((play) => play.present)) ||
        before.state?.handNumber !== snapshot.state.handNumber
      )
        this.openingCut = undefined;
      else if (before.state.phase === 'cutting' && snapshot.state.vira)
        this.openingCut = { snapshot: before, point: localCut };
      return;
    }
    if (!snapshot.state) return;
    if (reset || document.hidden) {
      this.baseline(snapshot, reset);
      if (!before?.state) this.openingShuffle(snapshot);
    } else {
      this.updateOccupancy(snapshot);
      const actions = visualChanges(before, snapshot, localCut);
      const previous = before.state;
      const current = snapshot.state;
      if (
        previous?.handNumber !== current.handNumber ||
        (previous.pending &&
          (!current.pending || (previous.suspended && !current.suspended)) &&
          !actions.some(({ type }) => type === 'canto'))
      ) {
        this.finishCantoFocus();
      }
      if (this.props.reducedMotion) {
        this.baseline(snapshot);
        for (const action of actions) {
          if (action.type === 'canto' || action.type === 'signal') this.showCue(action, snapshot);
          if (action.type === 'trick' || action.type === 'result') this.callbacks.outcome(snapshot);
        }
      } else {
        this.schedule.push(
          ...actions.map((action) => ({
            action,
            snapshot,
            cameraGeneration: this.cameraGeneration,
          })),
        );
        this.cardsDirty ||= before.state?.revision !== snapshot.state.revision;
        if (this.schedule.length > 24) this.baseline(snapshot);
        else if (actions.some(({ type }) => type === 'deal')) this.setDealing(true);
        // A hand can finish between plays. With no flight in front of the
        // result, publish it at once, even if the table was sleeping.
        else if (this.schedule[0]?.action.type === 'result' && !this.sequence && !this.flights.size)
          this.advanceTimeline(0);
      }
    }
    this.invalidate();
  }

  visibility(hidden: boolean) {
    cancelAnimationFrame(this.frame);
    clearTimeout(this.idleTimer);
    this.frame = 0;
    this.framePacer.reset();
    clearInterval(this.poseTimer);
    if (hidden) {
      if (this.snapshot && this.drawing) this.baseline(this.snapshot);
      this.endHover();
    } else if (this.drawing && !this.canceled) {
      this.poseTimer = setInterval(() => this.publishPose(performance.now(), true), 420);
      this.invalidate();
    }
  }

  private invalidate() {
    if (!this.frame && this.drawing && !this.canceled && !document.hidden) {
      clearTimeout(this.idleTimer);
      this.frame = requestAnimationFrame(this.tick);
    }
  }

  private animateFor(seconds: number) {
    this.motionUntil = Math.max(this.motionUntil, this.time + seconds);
    this.invalidate();
  }

  private takeCameraControl() {
    this.manualView = true;
    this.handFramed = false;
    this.stopCantoCamera();
    this.endHover();
  }

  setDragging(dragging: boolean) {
    this.dragging = dragging;
    if (dragging) this.takeCameraControl();
  }

  lookBy(yaw: number, pitch: number) {
    this.takeCameraControl();
    this.look = clampLook(this.look.yaw + yaw, this.look.pitch + pitch);
    this.animateFor(0.35);
  }

  lookTo(hand = false) {
    this.takeCameraControl();
    this.look = hand ? handLook(this.camera.aspect, this.canvas.clientHeight) : { ...neutralLook };
    this.animateFor(0.35);
  }

  private get perspective() {
    return this.snapshot ? viewSeat(this.snapshot) : 0;
  }

  private get players() {
    return this.snapshot?.config.players ?? 2;
  }

  private transform(
    seat: number,
    x: number,
    y: number,
    z: number,
    pitch: number,
    roll = 0,
    output: Transform = { position: new THREE.Vector3(), rotation: new THREE.Quaternion() },
    angle = 0,
  ): Transform {
    const yaw = seatYaw(seat, this.players);
    const sine = Math.sin(yaw);
    const cosine = Math.cos(yaw);
    output.position.set(x * cosine + z * sine, y, z * cosine - x * sine);
    output.rotation.setFromEuler(tableEuler.set(pitch, yaw + angle, roll, 'YXZ'));
    return output;
  }

  private positionHeld(seat: number, index: number) {
    const fan = this.fan(seat);
    const slot = this.held.get(seat)?.get(index)?.slot;
    // Held placement and flight interpolation copy these values immediately.
    const result = this.transform(
      seat,
      slot?.x ?? 0,
      slot?.y ?? fan.y,
      slot?.z ?? fan.z,
      fan.pitch,
      slot?.roll ?? 0,
      this.heldTransform,
    );
    result.scale = fan.scale;
    return result;
  }

  private fan(seat: number, count = this.held.get(seat)?.size ?? 0) {
    const own = seat === this.perspective;
    const lift = own
      ? this.ownLook
      : Math.max(0, Math.min(1, ((this.remoteLook[seat]?.pitch ?? 0) - 0.14) / 0.28));
    const scale = own ? this.ownFanScale : 0.86;
    const cached = this.seatFans[seat];
    if (
      cached?.lift === lift &&
      cached.scale === scale &&
      cached.count === count &&
      (own || cached.time === this.time)
    )
      return cached;
    const style = own ? undefined : this.avatars[seat].fanStyle(!this.props.reducedMotion);
    return (this.seatFans[seat] = { ...handFan(lift, scale, count, style), lift, time: this.time });
  }

  private positionPlay(seat: number, round: number, stacked: boolean, burned = false) {
    const { x, y, z, roll } = playedSlot(this.players, round, stacked, burned);
    return this.transform(seat, x, y, z, -Math.PI / 2, roll);
  }

  private positionVira(seat: number) {
    const { x, y, z, roll } = viraSlot;
    return this.transform(seat, x, y, z, -Math.PI / 2, roll);
  }

  private make(card?: Card, selectable?: number): VisibleCard {
    const visual: VisibleCard = { ...this.cardSet!.make(card), card, selectable };
    this.world.add(visual.object);
    return visual;
  }

  private setPlace(card: VisibleCard, transform: Transform) {
    card.object.position.copy(transform.position);
    card.object.quaternion.copy(transform.rotation);
    card.object.scale.setScalar(transform.scale ?? 1);
  }

  private syncFace(visual: VisibleCard, card?: Card) {
    visual.card = card;
    visual.face(card);
  }

  private updateOccupancy(snapshot: Snapshot) {
    if (!this.asset) return;
    while (this.avatars.length > snapshot.config.players) this.avatars.pop()?.dispose();
    if (this.contacts.children.length !== snapshot.config.players + 1)
      this.buildGrounding(snapshot.config.players);
    for (const [seat, player] of snapshot.seats.entries()) {
      const appearance = player.appearance ?? defaultAppearance(seat);
      let avatar = this.avatars[seat];
      if (!avatar) {
        avatar = createAvatar(this.asset, appearance, seat);
        this.avatars.push(avatar);
        this.world.add(avatar.object);
        this.remoteLook[seat] = { yaw: 0, pitch: 0 };
        this.grips[seat] = { left: { ...emptyGrip }, right: { ...emptyGrip } };
      } else avatar.setAppearance(appearance);
      const point = seatPoint(seat, this.players, 0, 0, seatDistance);
      avatar.object.position.set(point.x, point.y, point.z);
      avatar.object.rotation.y = seatYaw(seat, this.players) + Math.PI;
      avatar.firstPerson(seat === this.perspective);
      avatar.object.visible = !!player.id;
      this.contacts.children[seat].visible = !!player.id;
    }
  }

  private baseline(snapshot: Snapshot, resetLook = false) {
    this.schedule = [];
    this.reaches.clear();
    this.finishAt = 0;
    this.sequence = undefined;
    this.fastCut = false;
    this.lastDeckFrame = undefined;
    this.handling = [];
    this.packetLook.pitch = this.packetLook.yaw = this.packetLook.lean = 0;
    this.cueUntil = 0;
    if (this.glow) this.glow.visible = false;
    this.callbacks.cue(null);
    this.setDealing(false);
    this.stopCantoCamera();
    this.cardsDirty = false;
    this.motionUntil = this.time;
    this.endHover();
    if (resetLook) {
      this.handFramed = false;
      this.manualView = false;
      this.look = { ...neutralLook };
      this.poseSent = undefined;
      for (const pose of this.remoteLook) Object.assign(pose, { yaw: 0, pitch: 0 });
    }
    this.updateOccupancy(snapshot);
    for (const avatar of this.avatars) avatar.resetGrip();
    this.displayCards(snapshot);
    this.invalidate();
  }

  private clearCards() {
    for (const card of this.allCards()) card.object.removeFromParent();
    for (const { card } of this.flights.values()) card.object.removeFromParent();
    this.flights.clear();
    this.held.clear();
    this.loose.length = 0;
    this.played.clear();
    this.vira = undefined;
  }

  private allCards() {
    return [
      ...Array.from(this.held.values()).flatMap((cards) => [...cards.values()]),
      ...this.loose,
      ...this.played.values(),
      ...(this.vira ? [this.vira] : []),
    ];
  }

  private displayCards(snapshot: Snapshot) {
    this.clearCards();
    const game = snapshot.state;
    if (!game || !this.cardSet) return;
    this.collected = undefined;
    this.currentDeckSeat = game.dealer;
    if (!game.vira) {
      this.cardSet.setStock([{ ...cutSpot, seat: game.turn, count: packSize }], this.players);
      return;
    }
    this.cardSet.setStock(
      [
        {
          ...deckSlot,
          seat: game.dealer,
          count: packSize - 3 * this.players - 1,
          pitch: -Math.PI / 2,
          angle: deckSlot.roll,
        },
      ],
      this.players,
    );
    this.vira = this.make(game.vira);
    this.setPlace(this.vira, this.positionVira(game.dealer));
    for (const player of game.seats) {
      const own = player.seat === this.perspective;
      if (own) {
        for (const card of game.hand) {
          if (!card.used) this.makeHeld(player.seat, card.index, card.card);
        }
      } else {
        for (let i = 3 - player.remaining; i < 3; i++) this.makeHeld(player.seat, i);
      }
      const bottom = player.plays[1];
      const top = player.plays[2];
      const stacked =
        !!top?.present &&
        !!(bottom?.concealed || (game.mandatoryStack && bottom?.burned && top.burned));
      for (const [round, play] of player.plays.entries()) {
        if (!play.present) continue;
        const visual = this.make(play.burned || play.concealed ? undefined : play.card);
        this.played.set(`${player.seat}:${round}`, visual);
        this.setPlace(visual, this.positionPlay(player.seat, round, stacked, play.burned));
      }
    }
    for (const seat of this.held.keys()) this.fitHeldCards(seat, 1);
  }

  private makeHeld(seat: number, index: number, face?: Card) {
    this.putInHand(seat, index, this.make(face));
  }

  private putInHand(seat: number, index: number, visual: VisibleCard) {
    visual.selectable = seat === this.perspective ? index : undefined;
    let rack = this.held.get(seat);
    if (!rack) {
      rack = new Map();
      this.held.set(seat, rack);
    }
    const card: HeldCard = Object.assign(visual, {
      offset: { x: 0, rise: 0, layer: 0, roll: 0 },
      slot: { x: 0, y: 0, z: 0, roll: 0 },
    });
    rack.set(index, card);
    const fan = this.fan(seat);
    fanOffset(fan, this.handOrdinal(rack, index), this.isSelected(seat, index), card.offset);
    fanSlot(fan, card.offset, card.slot);
  }

  private handOrdinal(rack: ReadonlyMap<number, HeldCard>, index: number) {
    let ordinal = 0;
    for (const other of rack.keys()) if (other < index) ordinal++;
    return ordinal;
  }

  private isSelected(seat: number, index: number) {
    return (
      seat === this.perspective &&
      (index === this.props.selectedTop || index === this.props.selectedBottom)
    );
  }

  private fitHeldCards(seat: number, blend: number) {
    const fan = this.fan(seat);
    const rack = this.held.get(seat);
    const { left, right } = this.grips[seat];
    left.amount = right.amount = 0;
    if (!rack?.size) return;

    let holding = 0;
    let first = Infinity;
    let last = -Infinity;
    const placing = this.reaches.get(seat);
    if (placing && this.time - placing.started < takeCard) blend = 0;
    for (const [index, card] of rack) {
      const target = fanOffset(
        fan,
        this.handOrdinal(rack, index),
        this.isSelected(seat, index),
        this.targetOffset,
      );
      card.offset.x = THREE.MathUtils.lerp(card.offset.x, target.x, blend);
      card.offset.rise = THREE.MathUtils.lerp(card.offset.rise, target.rise, blend);
      card.offset.layer = THREE.MathUtils.lerp(card.offset.layer, target.layer, blend);
      card.offset.roll = THREE.MathUtils.lerp(card.offset.roll, target.roll, blend);
      fanSlot(fan, card.offset, card.slot);

      const flight = this.flights.get(card);
      const amount = flight
        ? THREE.MathUtils.clamp(1 - (flight.started + flight.duration - this.time) / 0.06, 0, 1)
        : 1;
      if (!amount) continue;
      holding++;
      if (index < first) {
        first = left.index = index;
        left.amount = amount;
        left.pitch = fan.pitch;
        fanGrip(fan, card.slot, -1, left);
      }
      if (index > last) {
        last = right.index = index;
        right.amount = amount;
        right.pitch = fan.pitch;
        fanGrip(fan, card.slot, 1, right);
      }
    }
    if (fan.singleHand && holding > 1) {
      // The cards meet at the heel of this fan. Bring the thumb in across
      // their overlapping corners so the other hand can rest on the rail.
      left.x = (left.x + right.x) / 2;
      left.y = (left.y + right.y) / 2;
      left.z = (left.z + right.z) / 2;
      left.roll = fan.cant;
    }
    if (holding < 2 || fan.singleHand) {
      // When the left hand is playing, the right keeps the last card
      // supported until the left can take it back.
      right.amount = placing?.path.side === -1 && holding ? 1 : 0;
    }
  }

  private fly(card: VisibleCard, to: () => Transform, start: number, duration: number, lift = 0.1) {
    this.flights.set(card, {
      card,
      to,
      duration,
      lift,
      started: start,
      from: {
        position: card.object.position.clone(),
        rotation: card.object.quaternion.clone(),
        scale: card.object.scale.x,
      },
    });
  }

  private setDealing(value: boolean) {
    if (this.isDealing === value) return;
    this.isDealing = value;
    this.callbacks.dealing(value);
  }

  private showCue(action: Extract<TableAction, { type: 'canto' | 'signal' }>, snapshot: Snapshot) {
    const cue = tableCue(action, snapshot);
    if (!cue) return;
    this.callbacks.cue(cue);
    if (action.type === 'canto') this.callbacks.landed(action.sound, action.seat);
    this.cueUntil = this.time + cueDuration;
  }

  private animatePlayer(seat: number, clip: string, duration: number) {
    this.avatars[seat]?.play(clip, duration);
    this.animateFor(duration + 0.16);
  }

  private openingShuffle(snapshot: Snapshot) {
    const game = snapshot.state;
    if (
      game?.phase !== 'cutting' ||
      this.props.reducedMotion ||
      snapshot.paused ||
      snapshot.cpuPaused ||
      document.hidden
    )
      return;
    this.schedule.push({
      action: { type: 'shuffle', seat: game.dealer },
      snapshot,
      cameraGeneration: this.cameraGeneration,
    });
  }

  private startCollection(dealer: number, snapshot: Snapshot, cameraGeneration: number) {
    this.endHover();
    // Freeze the actual fan and played positions. A pegado, a short hand
    // or a camera turn can all leave the papers in different places.
    const rows: Row[] = [];
    for (let seat = 0; seat < this.players; seat++) {
      const { left, right } = this.grips[seat];
      const row: Row = { held: [], played: [], grips: { left: { ...left }, right: { ...right } } };
      const fan = this.fan(seat);
      const rack = this.held.get(seat);
      if (rack)
        for (const [, card] of [...rack.entries()].sort(([a], [b]) => a - b)) {
          row.held.push({
            ...card.slot,
            pitch: fan.pitch,
            scale: card.object.scale.x,
            angle: 0,
            seat,
            bend: 0,
          });
          card.selectable = undefined;
          this.loose.push(card);
        }
      for (let round = 0; round < 3; round++) {
        const card = this.played.get(seat + ':' + round);
        if (!card) continue;
        const { position, quaternion } = card.object;
        const pos = seatPoint(-seat, this.players, position.x, position.y, position.z);
        const edge = new THREE.Vector3(1, 0, 0).applyQuaternion(quaternion);
        const yaw = Math.atan2(-edge.z, edge.x) - seatYaw(seat, this.players);
        row.played.push({
          ...pos,
          pitch: -Math.PI / 2,
          angle: Math.atan2(Math.sin(yaw), Math.cos(yaw)),
        });
        this.loose.push(card);
      }
      rows.push(row);
    }
    this.loose.push(this.vira!);
    this.held.clear();
    this.played.clear();
    this.flights.clear();
    this.reaches.clear();
    this.vira = undefined;
    this.sequence = {
      snapshot,
      elapsed: 0,
      speed: 1,
      landed: 0,
      cameraGeneration,
      collection: { rows, dealer, previous: this.currentDeckSeat },
    };
  }

  private placeMoving(card: VisibleCard, p: MovingCard) {
    const pose = this.transform(
      p.seat,
      p.x,
      p.y,
      p.z,
      p.pitch,
      p.roll,
      this.heldTransform,
      p.angle,
    );
    pose.scale = p.scale;
    this.setPlace(card, pose);
    if (card.object.morphTargetInfluences) card.object.morphTargetInfluences[0] = p.bend;
  }

  private startDeck(
    action: Extract<TableAction, { type: 'shuffle' | 'deal' }>,
    snapshot: Snapshot,
    cameraGeneration: number,
  ) {
    this.endHover();
    const deal =
      action.type === 'deal'
        ? planDeal(action.dealer, action.cutter, action.slots, action.cut)
        : undefined;
    if (action.type === 'shuffle' && this.vira) {
      // A client that joined during the score pause has a visible table
      // but never received the preceding hand's result event.
      this.schedule.unshift({ action, snapshot, cameraGeneration });
      this.startCollection(action.seat, snapshot, cameraGeneration);
      return;
    }
    this.clearCards();
    const elapsed = !deal && this.collected ? beginSplit : 0;
    this.collected = undefined;
    this.sequence = {
      snapshot,
      deal,
      elapsed,
      speed: deal ? 1.25 : 1,
      landed: 0,
      cameraGeneration,
    };
    if (deal) this.setDealing(true);
  }

  private advanceDeck(dt: number) {
    const sequence = this.sequence!;
    const { snapshot, deal, collection } = sequence;
    const game = snapshot.state!;
    // If the cut arrives early, gain time during the riffle. Let the
    // wrists take their normal arcs when reaching and letting go.
    if (!deal && !collection && this.isDealing && sequence.elapsed < shuffleDuration - 0.3)
      this.fastCut = true;
    const previous = sequence.elapsed;
    let pace = 1;
    if (collection) pace = this.isDealing ? 1.96 : this.schedule.length ? 1.45 : 1;
    else if (deal) {
      // An immediate cut already has a live turn clock. Budget about
      // three seconds for the cut and deal even with both partner passes.
      const catchingUp = this.fastCut || this.schedule.length > 0;
      pace = catchingUp ? Math.max(1.68, deal.duration / 3) : 1.25;
    } else if (this.isDealing) {
      const riffle =
        THREE.MathUtils.smoothstep(previous, 0.15, 0.48) *
        (1 - THREE.MathUtils.smoothstep(previous, 1.24, 1.49));
      pace = 1.78 + 1.66 * riffle;
    }
    sequence.speed = damp(sequence.speed, pace, dt, 14);
    sequence.elapsed += dt * sequence.speed;
    const t = sequence.elapsed;
    const crossed = (time: number) => previous < time && t >= time;
    if (collection) {
      const frame = collectionAt(collection, t);
      this.handling = frame.hands;
      this.cardSet!.setStock(frame.stock, this.players);
      frame.cards.forEach((p, i) => this.placeMoving(this.loose[i], p));
      for (const { time, sound } of collectionSounds) {
        if (crossed(time)) this.callbacks.landed(sound);
      }
      if (t < collectionDuration) return;
      this.clearCards();
      this.cardSet!.setStock(
        [{ ...shuffleStart, seat: collection.dealer, count: packSize }],
        this.players,
      );
      this.currentDeckSeat = collection.dealer;
      this.collected = { hand: game.handNumber, cameraGeneration: sequence.cameraGeneration };
      // Do not rebuild the previous trick while the result is still up.
      // Keep the pack and the dealer's grip in place for the riffle.
      if (game.phase === 'match_over') this.handling = [];
      this.sequence = undefined;
      this.animateFor(0.4);
      return;
    }
    if (!deal && crossed(riffleStart) && !this.fastCut)
      this.callbacks.landed('riffle', game.dealer);
    if (deal) {
      if (crossed(cutTogether)) this.callbacks.landed('cut', deal.cutter);
      else if (crossed(cutApart)) this.callbacks.landed('fan', deal.cutter);
      if (crossed(deal.vira + viraLands)) this.callbacks.landed('vira', game.dealer);
    }
    const frame = deal
      ? dealAt(deal, t, (seat) => this.fan(seat, 3))
      : shuffleAt(this.players, game.dealer, game.turn, t);
    this.handling = frame.hands;
    this.cardSet!.setStock(frame.stock, this.players);
    if (deal) {
      for (const [i, p] of frame.cards.entries()) {
        const card = (this.loose[i] ??= this.make());
        const slot = deal.deliveries[i]?.slot;
        const face =
          p.face === 'vira'
            ? game.vira
            : p.face === 'preview'
              ? peekFace(snapshot, slot)
              : p.face === 'owner'
                ? dealtFace(snapshot, slot)
                : undefined;
        if (card.card !== face) this.syncFace(card, face);
        this.placeMoving(card, p);
      }
      // A slow frame may span several contacts. Play only the latest
      // instead of stacking several identical transients at full volume.
      const prior = sequence.landed;
      while (
        sequence.landed < deal.deliveries.length &&
        t >= deal.deliveries[sequence.landed].touch
      )
        sequence.landed++;
      if (sequence.landed > prior)
        this.callbacks.landed('deal', deal.deliveries[sequence.landed - 1].slot.seat);
    }
    if (t < (deal?.duration ?? shuffleDuration)) return;
    this.sequence = undefined;
    this.handling = [];
    if (deal) {
      this.fastCut = false;
      this.setDealing(this.schedule.some(({ action }) => action.type === 'deal'));
      // Preserve the same papers for an immediately queued play, even if
      // the server snapshot already contains that play.
      for (const [i, { slot }] of deal.deliveries.entries()) {
        this.putInHand(slot.seat, slot.index, this.loose[i]);
      }
      this.vira = this.loose.at(-1);
      this.loose.length = 0;
      this.currentDeckSeat = deal.dealer;
    } else this.displayCards(snapshot);
    this.animateFor(0.36);
  }

  private playAction(action: TableAction, snapshot: Snapshot, cameraGeneration: number) {
    const game = snapshot.state!;
    switch (action.type) {
      case 'collect':
        if (this.vira) {
          this.startCollection(action.dealer, snapshot, cameraGeneration);
          this.advanceDeck(0);
        }
        return 0;
      case 'shuffle':
      case 'deal':
        this.startDeck(action, snapshot, cameraGeneration);
        this.advanceDeck(0);
        return 0;
      case 'play': {
        const paired =
          action.cards.length > 1 &&
          (action.cards.some(({ concealed }) => concealed) ||
            (game.mandatoryStack && action.cards.every(({ burned }) => burned)));
        this.playCards(action.seat, action.cards, paired);
        return playDuration;
      }
      case 'reveal':
        if (action.cards.some((card) => card.card && !card.burned && !card.concealed))
          this.callbacks.landed('flip');
        for (const placement of action.cards) {
          this.flipCard(placement, game.seats[placement.seat].plays[2]?.burned);
        }
        return 0.35;
      case 'canto': {
        this.animatePlayer(action.seat, action.clip, 0.68);
        if (action.truco) {
          for (const [seat, avatar] of this.avatars.entries()) {
            if (seat === this.perspective || !avatar.object.visible) continue;
            avatar.truco(
              seat === action.seat ? undefined : lookAtSeat(seat, action.seat, this.players).yaw,
            );
          }
          this.animateFor(trucoDuration);
        }
        this.showCue(action, snapshot);
        if (cameraGeneration === this.cameraGeneration) this.focusCanto(action.seat, snapshot);
        return 0.42;
      }
      case 'signal':
        this.showCue(action, snapshot);
        this.avatars[action.seat]?.signal(action.kind);
        this.animateFor(0.7);
        return 0.18;
      case 'trick': {
        if (
          this.snapshot?.state?.phase !== 'playing' ||
          this.snapshot.state.handNumber !== game.handNumber ||
          this.snapshot.state.round !== game.round ||
          this.snapshot.state.pending
        )
          return 0;
        const card = this.played.get(action.seat + ':' + action.round);
        if (card?.card) {
          this.glow ??= trickGlow();
          if (this.glow) {
            const flash = this.glow;
            if (!flash.parent) this.world.add(flash);
            flash.position.copy(card.object.position);
            flash.position.y -= 0.0004;
            flash.quaternion.copy(card.object.quaternion);
            flash.visible = true;
            this.glowStart = this.time;
            this.animateFor(1.15);
          }
        }
        this.animatePlayer(action.seat, 'accept', 0.62);
        this.callbacks.outcome(snapshot);
        return 0;
      }
      case 'result':
        if (this.handFramed && !this.manualView && !this.dragging) {
          this.stopCantoCamera();
          this.handFramed = false;
          this.focus = { ...neutralLook };
        }
        if (this.glow) this.glow.visible = false;
        this.callbacks.outcome(snapshot);
        if (action.winner >= 0) {
          for (const [seat] of this.avatars.entries())
            this.animatePlayer(seat, seat % 2 === action.winner ? 'win' : 'lose', 1.1);
        }
        // Let the result gesture finish while the final trick is still readable.
        return 1.29;
    }
  }

  private playCards(seat: number, cards: Placement[], stacked: boolean) {
    const rack = this.held.get(seat);
    const fan = this.fan(seat);
    const started = this.time;
    for (const [viewer, avatar] of this.avatars.entries()) {
      if (viewer === seat || viewer === this.perspective || !avatar.object.visible) continue;
      avatar.watchPlay(lookAtSeat(viewer, seat, this.players).yaw);
    }
    const available = [...(rack?.keys() ?? [])].sort((a, b) => a - b);
    // Unknown opposing cards have no identity. Take the outside card on
    // the free side of a one-handed fan. Local plays use the selected index.
    const rightmost = available.at(-1);
    const first = cards[0].heldIndex ?? (fan.singleHand ? rightmost : available[0]);
    const side = fan.count > 1 && (cards.length > 1 || first !== available[0]) ? 1 : -1;
    for (const [i, placement] of cards.entries()) {
      const { round, heldIndex, card, burned, concealed } = placement;
      const source = heldIndex ?? (i === 0 ? first : rack?.keys().next().value);
      const held = source === undefined ? undefined : rack?.get(source);
      const visual = held ?? this.make();
      if (source !== undefined) rack?.delete(source);
      if (this.hovered === visual) this.endHover();
      visual.selectable = undefined;
      this.syncFace(visual, burned || concealed ? undefined : card);
      this.played.set(`${seat}:${round}`, visual);
      const from = {
        ...(held?.slot ?? { x: fan.x, y: fan.y, z: fan.z, roll: fan.cant }),
        pitch: fan.pitch,
        scale: fan.scale,
      };
      const path: PlayPath = { from, to: playedSlot(this.players, round, stacked, burned), side };
      if (cards.length > 1) {
        // Square up both cards for a pegado, preserving their layer order.
        if (stacked && i > 0) {
          const bottom = cards[0];
          path.under = playedSlot(this.players, bottom.round, true, bottom.burned);
        }
        const offset = stacked ? 0 : i * deckLayerSpacing;
        path.gather = {
          ...from,
          x: fan.x,
          y: fan.y - offset * fan.upZ,
          z: fan.z + offset * fan.upY,
          roll: fan.cant,
        };
      }
      if (i === 0) this.reaches.set(seat, { path, started });
      this.flights.set(visual, {
        card: visual,
        started,
        duration: playDuration,
        path,
        seat,
        sound: i === 0 ? playSound(cards) : undefined,
      });
    }
    this.animateFor(returnHand + 0.12);
  }

  private flipCard({ seat, round, card, burned, concealed }: Placement, topBurned?: boolean) {
    const visual = this.played.get(`${seat}:${round}`);
    if (!visual) return;
    visual.object.rotateY(Math.PI);
    this.syncFace(visual, burned || concealed ? undefined : card);
    this.fly(
      visual,
      () => this.positionPlay(seat, round, concealed, burned),
      this.time,
      0.35,
      0.09,
    );
    if (round === 1 && !concealed) {
      const top = this.played.get(`${seat}:2`);
      if (top)
        this.fly(top, () => this.positionPlay(seat, 2, false, topBurned), this.time, 0.35, 0.055);
    }
  }

  private buildGrounding(players: number) {
    disposeScene(this.contacts);
    this.contacts.clear();
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 64;
    const context = canvas.getContext('2d');
    if (!context) return;
    const gradient = context.createRadialGradient(32, 32, 4, 32, 32, 30);
    gradient.addColorStop(0, 'rgba(29, 22, 14, 0.44)');
    gradient.addColorStop(1, 'rgba(29, 22, 14, 0)');
    context.fillStyle = gradient;
    context.fillRect(0, 0, 64, 64);
    const texture = new THREE.CanvasTexture(canvas);
    const geometry = new THREE.PlaneGeometry(1, 1);
    const material = new THREE.MeshBasicMaterial({
      map: texture,
      transparent: true,
      depthWrite: false,
    });
    for (let seat = 0; seat <= players; seat++) {
      const shadow = new THREE.Mesh(geometry, material);
      const point = seatPoint(seat, players, 0, 0.007, seat === players ? 0 : seatDistance);
      shadow.position.set(point.x, point.y, point.z);
      shadow.rotation.x = -Math.PI / 2;
      shadow.scale.setScalar(seat === players ? 1.8 : 0.78);
      this.contacts.add(shadow);
    }
  }

  private stopCantoCamera() {
    this.focus = undefined;
    this.cantoCamera = undefined;
    // Keep queued gestures and captions while discarding their automatic turns.
    this.cameraGeneration++;
  }

  private finishCantoFocus() {
    if (!this.cantoCamera || this.cantoCamera.returnAt === undefined) return;
    this.cantoCamera.returnAt = undefined;
    this.focus = this.cantoCamera.returnTo;
    this.endHover();
  }

  private focusCanto(seat: number, snapshot: Snapshot) {
    if (
      !this.props.autoFocusCantos ||
      this.props.reducedMotion ||
      this.dragging ||
      snapshot.state?.handNumber !== this.snapshot?.state?.handNumber
    )
      return;
    if (seat === this.perspective) {
      this.finishCantoFocus();
      return;
    }
    const returnTo =
      this.cantoCamera?.returnTo ??
      (this.handFramed
        ? this.playableLook()
        : {
            ...centeredTableLook,
            pitch:
              Math.abs(this.look.yaw) < 0.04
                ? Math.min(this.look.pitch, centeredTableLook.pitch)
                : centeredTableLook.pitch,
          });
    this.cantoCamera = { returnTo, returnAt: this.time + cantoFocusDuration };
    this.endHover();
    this.focus = lookAtSeat(this.perspective, seat, this.players);
    this.animateFor(cantoFocusDuration);
  }

  private playableLook() {
    const height = this.canvas.clientHeight;
    const target = handLook(this.camera.aspect, height);
    // Tall phones have enough room above the controls to keep the player
    // opposite in view. The explicit inspection button still looks closer.
    const room = Math.min(1, Math.max(0, (height - 712) / 132));
    const portrait = Math.min(1, Math.max(0, (0.61 - this.camera.aspect) / 0.12));
    target.pitch += ((5 * Math.PI) / 180) * room * portrait;
    return target;
  }

  private framePlayableHand() {
    const snapshot = this.snapshot;
    const game = snapshot?.state;
    // Let the last card land first. A look button, drag or keyboard turn
    // keeps control for the rest of this view, including later snapshots.
    if (
      this.manualView ||
      this.props.reducedMotion ||
      this.dragging ||
      this.cantoCamera ||
      this.sequence ||
      this.schedule.length ||
      this.flights.size ||
      this.time < this.finishAt ||
      !snapshot ||
      snapshot.seat < 0 ||
      snapshot.paused ||
      snapshot.cpuPaused ||
      snapshot.updating ||
      !game ||
      game.pending
    )
      return;
    const playable =
      game.phase === 'playing' &&
      game.turn === snapshot.seat &&
      game.legal.some(({ type }) => type === 'play' || type === 'stack' || type === 'burn');
    if (this.handFramed === playable) return;
    this.handFramed = playable;
    this.focus = playable ? this.playableLook() : { ...neutralLook };
    this.endHover();
    this.animateFor(0.65);
  }

  private updateLook(dt: number) {
    if (this.cantoCamera?.returnAt !== undefined && this.time >= this.cantoCamera.returnAt)
      this.finishCantoFocus();
    this.framePlayableHand();
    if (this.focus) {
      this.look = {
        yaw: damp(this.look.yaw, this.focus.yaw, dt, 9),
        pitch: damp(this.look.pitch, this.focus.pitch, dt, 9),
      };
      if (
        Math.abs(this.look.yaw - this.focus.yaw) + Math.abs(this.look.pitch - this.focus.pitch) <
        0.004
      ) {
        this.look = this.focus;
        this.focus = undefined;
        if (this.cantoCamera?.returnAt === undefined) this.cantoCamera = undefined;
      }
    }
    // Keep a local bottom draw above the action dock without changing
    // the player's look, fan height or published head pose. A manual turn
    // cancels this framing for the rest of the sequence.
    const seq = this.sequence;
    let settle = 1;
    let reach = 0;
    let dip = 0,
      pan = 0;
    if (
      seq &&
      seq.cameraGeneration === this.cameraGeneration &&
      !this.dragging &&
      !this.focus &&
      Math.abs(this.look.yaw) < 0.12
    ) {
      const game = seq.snapshot.state!;
      const active = seq.collection
        ? seq.collection.dealer
        : seq.deal && seq.elapsed < seq.deal.lift - 0.14
          ? seq.deal.cutter
          : game.dealer;
      const gathering = seq.deal && seq.elapsed >= seq.deal.gather[this.perspective] - 0.17;
      const own = active === this.perspective || gathering;
      const side = own ? 0 : seatPoint(active - this.perspective, this.players, 0, 0, 0.48).x;
      const narrow = THREE.MathUtils.smoothstep(1.4 - this.camera.aspect, 0, 0.9);
      if (seq.deal)
        settle =
          1 -
          THREE.MathUtils.smoothstep(
            seq.elapsed,
            seq.deal.duration - 0.37,
            seq.deal.duration - 0.05,
          );
      dip = Math.min(0, (own ? -0.815 : -0.407) - this.look.pitch);
      pan = -side * narrow * 0.9;
      if (seq.collection) {
        // Follow the initial reach, then keep the view steady while the piles slide.
        reach =
          (this.handling[this.perspective]?.reach ?? 0) *
          (1 - THREE.MathUtils.smoothstep(seq.elapsed, 1.06, 1.51));
        const passing = THREE.MathUtils.smoothstep(seq.elapsed, 1.69, 2.57);
        const angle = THREE.MathUtils.lerp(-0.685, own ? -0.815 : -0.407, passing);
        dip = Math.min(0, angle - this.look.pitch);
        const oldDealer = seq.collection.previous === this.perspective;
        const vira = oldDealer
          ? -0.405 * narrow * THREE.MathUtils.smoothstep(seq.elapsed, 0.74, 1.27)
          : 0;
        pan = THREE.MathUtils.lerp(vira, pan, passing);
      }
    }
    if (
      !seq &&
      this.collected?.cameraGeneration === this.cameraGeneration &&
      this.snapshot?.state?.phase === 'hand_over'
    ) {
      dip = this.packetLook.pitch;
      pan = this.packetLook.yaw;
    }
    this.packetLook.pitch = damp(this.packetLook.pitch, dip, dt, 10);
    this.packetLook.yaw = damp(this.packetLook.yaw, pan, dt, 9);
    if (Math.abs(this.packetLook.pitch - dip) < 0.001) this.packetLook.pitch = dip;
    if (Math.abs(this.packetLook.yaw - pan) < 0.001) this.packetLook.yaw = pan;
    if (!settle) this.packetLook.pitch = this.packetLook.yaw = 0;
    // Turn about the neck. The small lateral travel separates the sill,
    // wires and skyline at a side glance while keeping the fan centred.
    const turn = this.look.yaw;
    const travel = 0.113 * THREE.MathUtils.smoothstep(Math.abs(turn), 0.21, 0.85);
    this.packetLook.lean = damp(this.packetLook.lean, reach, dt, 10);
    const leaning = this.packetLook.lean;
    const eye = seatPoint(
      this.perspective,
      this.players,
      -travel * Math.sin(turn),
      eyeHeight,
      eyeDistance + travel * (1 - Math.cos(turn)) - 0.089 * leaning,
    );
    this.camera.position.set(eye.x, eye.y, eye.z);
    this.camera.rotation.set(
      this.look.pitch + this.packetLook.pitch * settle - 0.076 * leaning,
      seatYaw(this.perspective, this.players) + this.look.yaw + this.packetLook.yaw * settle,
      0,
      'YXZ',
    );
    const target = liftForPitch(this.look.pitch);
    this.ownLook =
      this.props.reducedMotion || Math.abs(target - this.ownLook) < 0.0001
        ? target
        : damp(this.ownLook, target, dt, 15);
  }

  private publishPose(time: number, keepalive = false) {
    if (
      !this.ready ||
      document.hidden ||
      this.snapshot?.seat === undefined ||
      this.snapshot.seat < 0
    )
      return;
    const pose = headPose(this.look);
    if (
      time - this.poseTime >= 100 &&
      (keepalive || pose.yaw !== this.poseSent?.yaw || pose.pitch !== this.poseSent?.pitch)
    ) {
      this.callbacks.pose(pose);
      this.poseTime = time;
      this.poseSent = pose;
    }
  }

  private updateAvatars(dt: number) {
    const blend = this.props.reducedMotion ? 1 : 1 - Math.exp(-dt * 21);
    for (const [seat, avatar] of this.avatars.entries()) {
      const pose = this.props.poses.get(seat);
      const look = this.remoteLook[seat];
      const own = seat === this.perspective;
      look.yaw = damp(look.yaw, (pose?.yaw ?? 0) * 0.0086, dt, 15);
      look.pitch = damp(look.pitch, -(pose?.pitch ?? 0) * 0.0048, dt, 15);
      const play = this.reaches.get(seat);
      const elapsed = play ? this.time - play.started : 0;
      if (elapsed >= returnHand) this.reaches.delete(seat);
      const reach = play && elapsed < returnHand ? reachAt(play.path, elapsed) : undefined;
      this.fitHeldCards(seat, blend);
      if (!avatar.object.visible) continue;
      const reading = this.mouthLevels.get(seat);
      const mouth = reading?.userID === this.snapshot?.seats[seat]?.id ? reading?.level : 0;
      const liveLook = !!pose && (Math.abs(pose.yaw) > 5 || Math.abs(pose.pitch) > 40);
      avatar.update(
        dt,
        own ? undefined : look,
        mouth,
        this.grips[seat],
        !this.props.reducedMotion,
        liveLook,
        reach,
        this.handling[seat],
      );
    }
  }

  private updateLabels() {
    if (!this.labels.size) return;
    // Render has already updated the camera matrices. Labels only depend on
    // that view and the projection, even when the cards or avatars animate.
    if (
      !this.labelsDirty &&
      this.labelView.equals(this.camera.matrixWorld) &&
      this.labelProjection.equals(this.camera.projectionMatrix)
    )
      return;
    this.labelsDirty = false;
    this.labelView.copy(this.camera.matrixWorld);
    this.labelProjection.copy(this.camera.projectionMatrix);
    for (const [seat, label] of this.labels) {
      const point = seatPoint(seat, this.players, 0, 1.485, seatDistance - 0.13);
      this.projection.set(point.x, point.y, point.z).project(this.camera);
      const { x, y, z } = this.projection;
      const visible = z > 0 && z < 1 && x > -1 && x < 1 && y > -1 && y < this.labelCeiling;
      label.hidden = !visible;
      if (visible) {
        label.style.left = `${(x + 1) * 50}%`;
        label.style.top = `${(1 - y) * 50}%`;
      }
    }
  }

  private advanceTimeline(dt: number) {
    if (this.sequence) this.advanceDeck(dt);
    if (this.cueUntil && this.time >= this.cueUntil) {
      this.cueUntil = 0;
      this.callbacks.cue(null);
    }
    if (!this.sequence && this.time >= this.finishAt && this.schedule.length) {
      const next = this.schedule.shift()!;
      this.finishAt =
        this.time + this.playAction(next.action, next.snapshot, next.cameraGeneration);
    }
    if (
      this.snapshot &&
      this.cardsDirty &&
      !this.flights.size &&
      !this.schedule.length &&
      !this.sequence &&
      this.time >= this.finishAt
    ) {
      this.cardsDirty = false;
      if (this.collected?.hand !== this.snapshot.state?.handNumber)
        this.displayCards(this.snapshot);
    }
  }

  private advanceFlights() {
    for (const [card, flight] of this.flights) {
      if (flight.started > this.time) continue;
      const elapsed = this.time - flight.started;
      if ('path' in flight) {
        const { x, y, z, pitch, roll, scale } = paperAt(flight.path, elapsed);
        const pose = this.transform(flight.seat, x, y, z, pitch, roll, this.heldTransform);
        pose.scale = scale;
        this.setPlace(card, pose);
        if (card.object.morphTargetInfluences)
          card.object.morphTargetInfluences[0] = flexAt(elapsed);
        if (flight.sound && elapsed >= touchFelt) {
          this.callbacks.landed(flight.sound, flight.seat);
          flight.sound = undefined;
        }
        if (elapsed >= flight.duration) this.flights.delete(card);
        continue;
      }
      const progress = Math.min(1, elapsed / flight.duration);
      const eased = 1 - (1 - progress) ** 2;
      const to = flight.to();
      card.object.position.lerpVectors(flight.from.position, to.position, eased);
      card.object.position.y += flight.lift * Math.sin(Math.PI * progress);
      card.object.quaternion.slerpQuaternions(flight.from.rotation, to.rotation, eased);
      card.object.scale.setScalar(
        THREE.MathUtils.lerp(flight.from.scale ?? 1, to.scale ?? 1, eased),
      );
      if (progress === 1) {
        this.flights.delete(card);
      }
    }
  }

  private resize() {
    const { clientWidth: width, clientHeight: height } = this.canvas;
    if (!width || !height) return;
    const dpr = Math.min(
      devicePixelRatio || 1,
      this.quality.dpr,
      Math.sqrt(this.quality.pixels / (width * height)),
    );
    this.renderer.setSize(
      Math.max(1, Math.round(width * dpr)),
      Math.max(1, Math.round(height * dpr)),
      false,
    );
    this.camera.aspect = width / height;
    // The compact scoreboard and vira share the full top strip on phones.
    this.labelCeiling = width < 560 ? 1 - (2 * 120) / height : 1;
    this.labelsDirty = true;
    this.ownFanScale = fanScale(this.camera.aspect, height);
    if (this.handFramed) {
      const target = this.playableLook();
      if (this.cantoCamera) this.cantoCamera.returnTo = target;
      else this.focus = target;
    }
    this.camera.fov = cameraFieldOfView(this.camera.aspect);
    this.camera.updateProjectionMatrix();
    this.resizePending = false;
  }

  private readonly tick = (ms: number) => {
    this.frame = 0;
    if (this.canceled) return;
    const dt = this.framePacer.drawTime(ms);
    if (dt === undefined) {
      this.invalidate();
      return;
    }
    this.time += dt;
    try {
      if (this.resizePending) this.resize();
      // Sample a deck action against real time, even if a frame was lost
      // to shader compilation. The skeletal mixer keeps its bounded step.
      const step = this.lastDeckFrame === undefined ? dt : (ms - this.lastDeckFrame) / 1000;
      this.advanceTimeline(step);
      this.lastDeckFrame = this.sequence ? ms : undefined;
      this.updateLook(dt);
      this.updateAvatars(dt);
      if (!this.props.reducedMotion) this.cableway?.update(dt);
      this.advanceFlights();
      if (this.glow?.visible) {
        const elapsed = this.time - this.glowStart;
        this.glow.visible = elapsed < 1.1;
        this.glow.material.opacity = 1 - THREE.MathUtils.smoothstep(elapsed, 0.54, 1.1);
        this.glow.scale.setScalar(1 + 0.065 * Math.sin(Math.min(1, elapsed / 0.42) * Math.PI));
      }
      for (const [seat, cards] of this.held) {
        for (const [index, card] of cards) {
          if (!this.flights.has(card)) this.setPlace(card, this.positionHeld(seat, index));
        }
      }
      this.cardSet?.updateShadows(this.played.values(), this.loose, this.vira);
      this.renderer.render(this.world, this.camera);
      this.updateLabels();
      if (!this.ready && !this.resizePending) {
        this.ready = true;
        this.callbacks.ready();
      }
      this.publishPose(ms);
      if (
        this.focus ||
        (!this.collected && (this.packetLook.pitch || this.packetLook.yaw)) ||
        this.flights.size ||
        this.schedule.length ||
        this.sequence ||
        this.cueUntil ||
        this.cardsDirty ||
        this.motionUntil > this.time ||
        this.finishAt > this.time
      )
        this.invalidate();
      else if (
        !this.props.reducedMotion &&
        this.snapshot?.state?.phase === 'playing' &&
        !this.snapshot.paused &&
        !this.snapshot.cpuPaused &&
        this.avatars.some((avatar, seat) => seat !== this.perspective && avatar.object.visible)
      ) {
        // Let input and server events preempt the low-rate idle pass. Keep
        // the pacer's last timestamp so a blink still takes real seconds.
        this.idleTimer = setTimeout(() => this.invalidate(), this.quality.shadows ? 50 : 75);
      } else this.framePacer.reset();
    } catch {
      this.fail();
    }
  };

  private pick(clientX: number, clientY: number, includeFlights = false) {
    if (!this.ready || this.sequence) return;
    const rect = this.canvas.getBoundingClientRect();
    this.pointer.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      1 - ((clientY - rect.top) / rect.height) * 2,
    );
    this.ray.setFromCamera(this.pointer, this.camera);
    const cards = includeFlights
      ? [...new Set([...this.allCards(), ...this.flights.keys()])]
      : this.allCards().filter((card) => !this.flights.has(card));
    const [hit] = this.ray.intersectObjects(
      cards.map((card) => card.object),
      false,
    );
    if (!hit) return;
    // Only the tucked vira can sit beneath the stock. Avoid testing all
    // forty leaves for every pointer move over bare felt.
    if (hit.object === this.vira?.object) {
      const [cover] = this.ray.intersectObject(this.cardSet!.stock, false);
      if (cover && cover.distance < hit.distance) return;
    }
    const visual = cards.find((card) => card.object === hit.object);
    if (visual) return { visual, front: (hit.face?.normal.z ?? 0) > 0.99, distance: hit.distance };
  }

  hover(clientX: number, clientY: number) {
    if (!this.props.cardLabels || this.dragging) return;
    const hit = this.pick(clientX, clientY);
    if (!hit?.front || !hit.visual.card) {
      this.endHover();
      return;
    }
    this.hovered = hit.visual;
    this.callbacks.hover({ text: cardName(hit.visual.card), x: clientX, y: clientY });
  }

  exposedTableCardAt(clientX: number, clientY: number): Card | undefined {
    const hit = this.pick(clientX, clientY, true);
    if (!hit?.front || !hit.visual.card || this.flights.has(hit.visual)) return;
    const card = this.currentTableFace(hit.visual);
    if (card?.suit !== hit.visual.card.suit || card.number !== hit.visual.card.number) return;
    if (!this.cardObstructed(hit.distance)) return card;
  }

  private currentTableFace(visual: VisibleCard) {
    const game = this.snapshot?.state;
    if (!game) return;
    if (visual === this.vira) return game.vira;
    for (const { seat, plays } of game.seats) {
      for (const [round, play] of plays.entries()) {
        if (this.played.get(`${seat}:${round}`) === visual) {
          if (play.present && !play.concealed && !play.burned) return play.card;
          return;
        }
      }
    }
  }

  private cardObstructed(distance: number) {
    const obstacles: THREE.Mesh[] = [];
    const collect = (object: THREE.Object3D) => {
      if (object instanceof THREE.Mesh) obstacles.push(object);
    };
    this.room?.traverseVisible(collect);
    for (const avatar of this.avatars) avatar.object.traverseVisible(collect);
    this.ray.far = distance - 0.0001;
    try {
      return this.ray.intersectObjects(obstacles, false).length > 0;
    } finally {
      this.ray.far = Infinity;
    }
  }

  endHover() {
    if (this.hovered) this.callbacks.hover(null);
    this.hovered = undefined;
  }

  selectableCardAt(clientX: number, clientY: number) {
    if (!this.props.canSelectCard) return;
    const card = this.pick(clientX, clientY)?.visual;
    return card?.selectable === undefined ? undefined : card.object.id;
  }

  select(clientX: number, clientY: number, expectedTarget?: number) {
    if (!this.props.canSelectCard) return;
    const card = this.pick(clientX, clientY)?.visual;
    if (
      card?.selectable === undefined ||
      (expectedTarget !== undefined && card.object.id !== expectedTarget)
    )
      return;
    if (!this.props.reducedMotion) {
      this.animatePlayer(this.perspective, 'select', 0.36);
    }
    return card.selectable;
  }

  dispose() {
    if (this.canceled) return;
    this.canceled = true;
    this.drawing = false;
    cancelAnimationFrame(this.frame);
    clearTimeout(this.idleTimer);
    clearInterval(this.poseTimer);
    this.observer.disconnect();
    this.canvas.removeEventListener('webglcontextlost', this.contextLost);
    this.setDealing(false);
    this.clearCards();
    for (const avatar of this.avatars) avatar.dispose();
    if (this.asset) disposeScene(this.asset.scene);
    this.cableway?.stopAllAction();
    if (this.room) disposeScene(this.room);
    this.labels.clear();
    disposeScene(this.contacts);
    if (this.glow) disposeScene(this.glow);
    this.cardSet?.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}
