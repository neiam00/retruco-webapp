import { DEAL_DURATION_MS, DEAL_INTERVAL_MS, PLAY_DURATION_MS } from './card-timing.js';
import applauseURL from './effects/aplausos.mp3?url';
import type { Snapshot } from './protocol.js';

export type WinSound = 'vuelta' | 'mano' | 'partida';
export type CardSound = WinSound | 'deal' | 'play' | 'riffle' | 'cut' | 'knock';

/** Local effects only; voice chat owns a separate audio connection. */
export class CardSounds {
  private context?: AudioContext;
  private buffers = new Map<CardSound, AudioBuffer>();
  private sources = new Set<AudioBufferSourceNode>();
  private muted = false;
  private closed = false;
  private dealEnds = 0;
  private applause?: AudioBuffer;
  private loading = false;

  /** Call directly from a pointer or keyboard gesture to respect autoplay rules. */
  unlock() {
    if (this.muted || this.closed) return;
    try {
      this.context ??= new AudioContext({ latencyHint: 'interactive' });
      if (!this.loading) {
        this.loading = true;
        const context = this.context;
        // Decode once after an actual gesture. A late download must never
        // start a cheer during a different hand or after a mute.
        void fetch(applauseURL)
          .then((response) => response.arrayBuffer())
          .then((bytes) => context.decodeAudioData(bytes))
          .then((buffer) => {
            if (!this.closed) this.applause = buffer;
          })
          .catch(() => {
            /* Local score stones still work offline. */
          });
      }
      if (this.context.state !== 'running') void this.context.resume().catch(() => {});
    } catch {
      // Unsupported or blocked audio must never interrupt the game.
    }
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (muted) this.stop();
  }

  stop() {
    for (const source of this.sources) {
      source.stop();
      source.disconnect();
    }
    this.sources.clear();
    this.dealEnds = 0;
  }

  close() {
    this.closed = true;
    this.stop();
    this.buffers.clear();
    this.applause = undefined;
    void this.context?.close().catch(() => {});
  }

  landed(kind: CardSound) {
    if (!this.closed && !this.muted && !document.hidden && this.context?.state === 'running') {
      this.play(kind, this.context.currentTime);
    }
  }

  update(previous: Snapshot | null, next: Snapshot) {
    const before = previous?.state;
    const after = next.state;
    if (
      !before ||
      !after ||
      before.handNumber !== after.handNumber ||
      previous?.seat !== next.seat ||
      previous?.perspective !== next.perspective ||
      after.phase === 'cutting' ||
      this.closed ||
      this.muted ||
      document.hidden ||
      this.context?.state !== 'running'
    ) {
      this.stop();
      return;
    }
    const now = this.context.currentTime;
    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (before.phase === 'cutting' && after.vira !== undefined) {
      this.stop();
      const cards = next.config.players * 3;
      for (let index = 0; index < cards; index++) {
        this.play('deal', now + (index * DEAL_INTERVAL_MS) / 1000);
      }
      this.dealEnds = now + ((cards - 1) * DEAL_INTERVAL_MS + DEAL_DURATION_MS) / 1000;
      return;
    }
    const finished = after.phase === 'hand_over' || after.phase === 'match_over';
    if (finished && before.phase !== after.phase) this.stop();
    for (const [seat, player] of after.seats.entries()) {
      const played = player.plays.filter(
        (play, round) => play.present && !before.seats[seat]?.plays[round]?.present,
      );
      if (played.length) {
        // Pegado lands as one pair, so avoid doubling the volume with two taps.
        const landing = reducedMotion
          ? now
          : Math.max(now, this.dealEnds) + PLAY_DURATION_MS / 1000;
        this.play('play', landing);
      }
    }
  }

  private play(kind: CardSound, when: number) {
    const context = this.context!;
    let buffer = this.buffers.get(kind);
    if (!buffer) {
      buffer = this.makeBuffer(context, kind);
      this.buffers.set(kind, buffer);
    }
    this.start(buffer, when);
    if (kind === 'partida' && this.applause) this.start(this.applause, when + 0.11);
  }

  private start(buffer: AudioBuffer, when: number) {
    const context = this.context!;
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = 0.96 + Math.random() * 0.08;
    source.connect(context.destination);
    source.onended = () => {
      source.disconnect();
      this.sources.delete(source);
    };
    this.sources.add(source);
    source.start(when);
  }

  private makeBuffer(context: AudioContext, kind: CardSound): AudioBuffer {
    if (kind === 'vuelta' || kind === 'mano' || kind === 'partida')
      return stoneSound(context, kind);
    const duration = kind === 'riffle' ? 0.29 : kind === 'deal' ? 0.09 : 0.14;
    const buffer = context.createBuffer(
      1,
      Math.ceil(context.sampleRate * duration),
      context.sampleRate,
    );
    const samples = buffer.getChannelData(0);
    // A knuckle on the wooden rail punctuates a new Truco or raise.
    // A short, quiet decay leaves space for voice chat.
    if (kind === 'knock') {
      for (let i = 0; i < samples.length; i++) {
        const t = i / context.sampleRate;
        const impact = (Math.random() - 0.5) * Math.exp(-290 * t);
        const wood =
          Math.sin(2 * Math.PI * 176 * t) * Math.exp(-49 * t) +
          0.48 * Math.sin(2 * Math.PI * 423 * t) * Math.exp(-76 * t);
        samples[i] = 0.16 * Math.min(1, t / 0.0015) * (wood + impact);
      }
      return buffer;
    }
    // The two thumbs release little clusters of paper in quick succession.
    // One short buffer keeps the flutter even at a low render frame rate.
    if (kind === 'riffle') {
      let previous = 0;
      for (let leaf = 0; leaf < 40; leaf++) {
        const start = Math.floor((leaf + Math.random() * 0.72) * 0.006 * context.sampleRate);
        const gain = 0.1 + 0.12 * Math.random();
        for (let j = 0; j < 0.024 * context.sampleRate; j++) {
          const time = j / context.sampleRate;
          const noise = Math.random() - 0.5;
          samples[start + j] +=
            gain *
            Math.min(1, time / 0.0012) *
            Math.exp(-time * 220) *
            (noise - previous * 0.77 + 0.34 * Math.sin(2 * Math.PI * (640 + leaf * 4) * time));
          previous = noise;
        }
      }
      return buffer;
    }
    let paper = 0;
    let low = 0;
    for (let index = 0; index < samples.length; index++) {
      const time = index / context.sampleRate;
      // Filtered noise gives the paper swish; a quiet low tap adds the landing.
      paper = 0.65 * paper + 0.35 * (Math.random() * 2 - 1);
      low = 0.95 * low + 0.05 * paper;
      const attack = Math.min(1, time / 0.003);
      const fade = Math.max(0, 1 - time / duration);
      const swish = (paper - low) * Math.exp(-time * 35);
      const tap =
        kind === 'cut'
          ? Math.sin(2 * Math.PI * 108 * time) * Math.exp(-time * 53) * 0.37
          : kind === 'play'
            ? Math.sin(2 * Math.PI * 150 * time) * Math.exp(-time * 65) * 0.3
            : 0;
      samples[index] = (swish + tap) * attack * fade * (kind === 'deal' ? 0.28 : 0.4);
    }
    return buffer;
  }
}

// A scoring stone landing on wood, then the brighter clink of the next
// stone touching it. The largest pile rattles for just under a second.
function stoneSound(context: AudioContext, kind: WinSound) {
  const strikes =
    kind === 'vuelta'
      ? [0, 0.064]
      : kind === 'mano'
        ? [0, 0.074, 0.146, 0.265]
        : [0, 0.051, 0.095, 0.152, 0.204, 0.296, 0.44];
  const rate = context.sampleRate;
  const buffer = context.createBuffer(1, Math.ceil(rate * (strikes.at(-1)! + 0.46)), rate);
  const samples = buffer.getChannelData(0);
  strikes.forEach((start, index) => {
    const offset = Math.round(start * rate);
    const last = index === strikes.length - 1;
    const ring = last ? 1396 : 860 + Math.random() * 300;
    const intensity = index === 0 || last ? 1 : 0.64;
    for (let i = 0; i + offset < samples.length; i++) {
      const t = i / rate;
      const phase = t * 2 * Math.PI;
      const click = (Math.random() * 2 - 1) * Math.exp(-350 * t);
      const wood = Math.sin(phase * (184 - index * 8)) * Math.exp(-51 * t);
      const stone =
        (Math.sin(phase * ring) + 0.34 * Math.sin(phase * ring * 2.39)) *
        Math.exp(-(last ? 21 : 69) * t);
      samples[i + offset] +=
        intensity * Math.min(1, t / 0.0008) * (0.14 * click + 0.11 * wood + 0.065 * stone);
    }
  });
  return buffer;
}
