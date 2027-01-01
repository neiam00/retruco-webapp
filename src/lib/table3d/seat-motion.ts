import type { FanStyle } from './hand-fan.js';
import { damp } from './camera.js';

// Durations in seconds. The last listener settles before the caption expires.
export const trucoDuration = 1.55;

function ease(t: number) {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
}

function envelope(t: number, attack: number, hold: number, release: number) {
  return ease(t / attack) * (1 - ease((t - hold) / release));
}

// The cut of the shirt, face and posture follow the selected model, even if
// the player changes seats. Tilts are in radians and distances in metres.
const characters = [
  {
    lean: 0.06,
    twist: 0.09,
    slope: -0.03,
    chin: 0.025,
    tilt: -0.025,
    fan: { x: 0.02, height: 0.01, depth: 0, pitch: -0.4, cant: 0.08, spread: 1, singleHand: false },
  },
  // Hunched over a close, low fan. Peers over it and furrows his brows.
  {
    lean: 0.148,
    twist: -0.12,
    slope: 0.045,
    chin: 0.067,
    tilt: -0.038,
    fan: {
      x: 0.054,
      height: -0.05,
      depth: -0.042,
      pitch: -0.57,
      cant: -0.19,
      spread: 0.81,
      singleHand: false,
    },
  },
  // Sits back with the fan in her left hand, one shoulder raised.
  {
    lean: -0.032,
    twist: 0.11,
    slope: 0.054,
    chin: -0.02,
    tilt: 0.136,
    fan: {
      x: -0.112,
      height: 0.058,
      depth: 0.054,
      pitch: -0.32,
      cant: 0.33,
      spread: 0.56,
      singleHand: true,
    },
  },
  // Shifts his weight to the other hip and rocks a wide fan between hands.
  {
    lean: 0.089,
    twist: 0.17,
    slope: -0.065,
    chin: 0.009,
    tilt: -0.105,
    fan: {
      x: -0.046,
      height: -0.004,
      depth: -0.014,
      pitch: -0.405,
      cant: 0.29,
      spread: 1.16,
      singleHand: false,
    },
  },
];

export function character(base: number) {
  return characters[base] ?? characters[0];
}

// The weight shift starts before the hand moves and resolves after it.
// One phase per action keeps the accents independent of the frame rate.
export function bodyGesture(clip: string, phase: number) {
  const draw = envelope(phase, 0.13, 0.13, 0.2);
  const push = envelope(phase - 0.08, 0.26, 0.35, 0.57);
  const lead = envelope(phase - 0.12, 0.24, 0.36, 0.48);
  const follow = envelope(phase - 0.2, 0.27, 0.36, 0.44);
  switch (clip) {
    case 'win':
      return {
        lean: 0.06 * draw - 0.105 * push,
        twist: 0.07 * (lead - follow),
        shrug: 0.092 * push,
        left: 0.125 * follow,
        right: 0.186 * lead,
      };
    case 'lose':
      return {
        lean: 0.121 * follow,
        twist: -0.048 * push,
        shrug: -0.112 * follow,
        left: 0,
        right: 0,
      };
    case 'bid':
      return {
        lean: 0.05 * push - 0.025 * draw,
        twist: 0.088 * lead,
        shrug: 0.053 * push,
        left: 0,
        right: 0.11 * lead,
      };
    case 'decline':
      return {
        lean: -0.063 * push,
        twist: -0.074 * lead,
        shrug: 0.038 * lead,
        left: 0,
        right: 0.058 * follow,
      };
    case 'accept':
      return {
        lean: 0.044 * push,
        twist: 0.022 * lead,
        shrug: -0.036 * follow,
        left: 0,
        right: 0.034 * lead,
      };
  }
}

// A seat has its own rhythm. Only the presence of a fan and public calls
// influence it. Hand strength, the next CPU move and other seats' señas never do.
export class SeatMotion {
  private clock = 0;
  private sinceCall = Infinity;
  private callerYaw?: number;
  private sincePlay = Infinity;
  private playerYaw = 0;
  private tracking = 0;
  private follow = 0;
  private attention = 0;
  private readonly phase: number;
  private beat = 0;
  private breath = 0;
  private drawIn = 0;

  fan(base: number): FanStyle {
    const rest = character(base).fan;
    return {
      ...rest,
      // Tuck the fan in while watching a card cross the table. The local
      // player's selectable fan never passes through this motion.
      depth: rest.depth + 0.012 * this.drawIn,
      pitch: rest.pitch + 0.02 * this.breath - this.beat * [0.037, 0.065, 0.023, -0.032][base],
      height:
        rest.height +
        0.003 * this.breath +
        [0.009, 0.021, 0.012, -0.005][base] * this.beat -
        0.014 * this.drawIn,
      cant: rest.cant + [0.04, 0.055, -0.16, 0.103][base] * this.beat,
      spread: rest.spread - (base === 3 ? 0.22 : 0.045) * this.beat,
    };
  }

  constructor(private readonly seat: number) {
    this.phase = seat * 2.4;
  }

  // The speaker has no target. A listener directly opposite has a yaw of zero.
  truco(yaw?: number) {
    this.sinceCall = 0;
    this.callerYaw = yaw;
  }

  watchPlay(yaw: number) {
    this.playerYaw = yaw;
    this.sincePlay = 0;
  }

  reset() {
    this.sinceCall = this.sincePlay = Infinity;
    this.drawIn = this.tracking = this.follow = 0;
    this.attention = this.beat = this.breath = 0;
  }

  advance(
    dt: number,
    holding: boolean,
    liveLook: boolean,
    signal: boolean,
    base: number,
    placing: boolean,
  ) {
    const t = (this.clock += dt);
    const p = this.phase;
    const cycle = t * (1.5 + 0.08 * this.seat) + p + 0.23 * Math.sin(t * 0.65 + base);
    const breath = Math.sin(cycle) + 0.13 * Math.sin(2 * cycle);
    const shift = Math.sin(t * 0.83 + p) * Math.sin(t * 0.49 + p);
    const blinkCycle = 3.55 + 0.31 * this.seat;
    const blinkTime = (t + this.seat * 1.41 + 0.23 * Math.sin(t * 0.79 + p)) % blinkCycle;
    // A short bilateral blink, well clear of the sustained private signals.
    const blink = signal ? 0 : envelope(blinkTime - 1.02, 0.07, 0.11, 0.115);
    const glanceTime =
      (t + this.seat * 2.17 + 0.38 * Math.sin(t * 0.43 + p)) % (7.5 + this.seat * 0.37);
    const glance = envelope(glanceTime - 0.8, 0.34, 1.07 + 0.28 * Math.cos(t * 0.36 + p), 0.51);

    this.sinceCall += dt;
    const speaker = this.callerYaw === undefined;
    const beat = this.sinceCall - (speaker ? 0 : 0.095 + this.seat * 0.043);
    const turn = envelope(beat, 0.21, speaker ? 0.48 : 0.83, 0.42);
    const accent = envelope(beat, 0.12, 0.22, 0.31);
    const listening = speaker ? 0 : turn;
    const eyesFirst = envelope(beat + 0.055, 0.095, 0.74, 0.36);
    const freeLook = !signal && !liveLook && !placing;
    const follow = freeLook ? turn : 0;
    // A bystander finds the playing hand first. As it releases the paper
    // their focus drops to the felt. Damping keeps a second, rapid play
    // from teleporting the head to the opposite side of the table.
    this.sincePlay += dt;
    const flight = this.sincePlay - (0.075 + 0.032 * this.seat + 0.009 * base);
    const available = freeLook ? 1 - turn : 0;
    const followHand = available * envelope(flight, 0.105, 0.24, 0.38);
    const followCard = available * envelope(flight, 0.28, 0.63, 0.37);
    this.tracking = damp(this.tracking, this.playerYaw * followHand, dt, 12);
    this.follow = damp(this.follow, followCard, dt, 14);
    this.drawIn = damp(this.drawIn, holding ? followCard : 0, dt, 9);
    const reading = holding ? glance * available * (1 - followCard) : 0;
    this.attention = damp(this.attention, reading, dt, 14);
    const down = this.attention * (1 - turn);
    const toward = this.callerYaw ?? 0;
    const fanX = character(base).fan.x;
    // One small habit at a time. Let calls, deliberate looks and signals
    // interrupt a habit, and let the eyes lead a change of focus.
    const interval = 5.7 + base * 0.63;
    const local = (t + this.seat * 1.79 + 0.56 * Math.sin(t * 0.31 + p)) % interval;
    const free = available * (1 - down) * (1 - followCard);
    const habit = free * envelope(local - 1.84, 0.27, 0.82, 0.53);
    const dart = free * envelope(local - 1.72, 0.065, 0.88, 0.16);
    this.beat = damp(this.beat, holding ? habit : 0, dt, 19);
    this.breath = breath;
    const nod = base === 0 ? habit * Math.sin((local - 1.86) * 6.2) : 0;
    // Small refixations interrupt the sustained stare between actions.
    const fixation = (t + 0.81 * this.seat + 0.19 * Math.sin(t * 0.64)) % 3.91;
    const glanceAcross =
      free * (1 - dart) * envelope(fixation - 0.53, 0.076, 0.69, 0.19) * Math.sin(t * 0.79 + p);
    const peer = base === 1 ? habit : 0;
    const incline = base === 2 ? habit : 0;
    const aside = base === 3 ? habit : 0;
    return {
      lift: 0.002 * breath,
      shoulder: 0.02 * Math.sin(cycle - 0.38) + 0.035 * this.beat,
      sway: 0.014 * shift + 0.022 * aside - 0.016 * incline,
      lean:
        0.014 * breath +
        0.044 * peer -
        0.025 * incline +
        (speaker ? 0.093 * turn : -0.06 * accent + [0.012, 0.044, -0.021, 0.025][base] * listening),
      twist: shift * 0.036 - 0.048 * aside + toward * follow * 0.13 + 0.055 * this.tracking,
      pitch:
        0.013 * breath +
        0.076 * nod -
        0.062 * peer +
        [0.47, 0.52, 0.48, 0.49][base] * down +
        this.follow * [0.29, 0.255, 0.343, 0.286][base] -
        (speaker ? 0.16 : 0.075) * accent,
      yaw:
        0.026 * shift -
        0.143 * aside +
        0.088 * incline +
        toward * follow * 0.63 +
        this.tracking * 0.34 -
        1.6 * fanX * down,
      roll:
        0.026 * Math.sin(t * 0.96 + p) -
        0.103 * incline +
        0.054 * aside +
        (this.seat % 2 ? 1 : -1) * (down * 0.06 + turn * 0.055),
      gazeX:
        [0.001, -0.002, 0.004, -0.005][base] * dart +
        (0.003 * Math.sin(3.7 * t + p) - fanX * 0.038) * reading +
        (freeLook ? 0.009 * toward * eyesFirst : 0) +
        this.playerYaw * followHand * 0.006 +
        0.0037 * glanceAcross,
      gazeY: -0.0018 * reading + 0.001 * accent - 0.0016 * followCard,
      reading: Math.max(reading, followCard * 0.57),
      brow: -0.003 * peer + (speaker ? -0.005 * accent : 0.011 * accent + 0.004 * turn),
      arch:
        0.006 * incline -
        0.004 * aside +
        0.002 * nod +
        [0.001, -0.003, 0.004, -0.002][base] * listening,
      squint: 0.27 * peer + 0.13 * aside + (base === 1 ? 0.17 * listening : 0),
      tap:
        base === 2
          ? available *
            (envelope(local - 3.29, 0.09, 0.12, 0.081) +
              envelope(local - 3.57, 0.083, 0.118, 0.095))
          : 0,
      blink,
      speech: speaker
        ? 0.85 * envelope(beat, 0.07, 0.14, 0.12) + 0.59 * envelope(beat - 0.25, 0.08, 0.17, 0.13)
        : 0,
    };
  }
}
