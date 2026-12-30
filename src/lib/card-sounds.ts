import { DEAL_DURATION_MS, DEAL_INTERVAL_MS, PLAY_DURATION_MS } from './card-timing.js';
import applauseURL from './effects/aplausos.mp3?url';
import tableURL from './effects/mesa.mp3?url';
import { takes } from './effects/mesa.js';
import { fallbackSound } from './effects/fallback.js';
import type { Snapshot } from './protocol.js';
import { DEFAULT_CARD_VOLUME } from './sound-settings.js';
import { dealOrder, playSound, sceneIdentity, viewSeat } from './table3d/presentation.js';

export type WinSound = 'vuelta' | 'mano' | 'partida';
export type CardSound = keyof typeof takes;

// Never queue an event behind a download. During the first gesture or if
// the connection fails, use the small local effects for the same action.
async function decode(context: AudioContext, url: string) {
  try {
    const response = await fetch(url);
    if (response.ok) return await context.decodeAudioData(await response.arrayBuffer());
  } catch {
    // Effects are optional, including on browsers without an MP3 decoder.
  }
}

/** Local effects only. Voice chat owns a separate audio connection. */
export class CardSounds {
  private context?: AudioContext;
  private output?: GainNode;
  private left?: StereoPannerNode;
  private right?: StereoPannerNode;
  private volume = DEFAULT_CARD_VOLUME;
  private buffers = new Map<CardSound, AudioBuffer>();
  private sources = new Set<AudioBufferSourceNode>();
  private lastTake = new Map<CardSound, number>();
  private muted = false;
  private closed = false;
  private dealEnds = 0;
  private scoreAfter = 0;
  private applause?: AudioBuffer;
  private table?: AudioBuffer;
  private loading?: Promise<void>;
  private generation = 0;

  /** Call directly from a pointer or keyboard gesture to respect autoplay rules. */
  unlock() {
    if (this.muted || this.closed) return;
    try {
      if (!this.context) {
        const context = new AudioContext({ latencyHint: 'interactive' });
        const output = context.createGain();
        output.gain.value = this.gain;
        output.connect(context.destination);
        this.context = context;
        this.output = output;
        this.loading = decode(context, tableURL).then((buffer) => {
          if (!this.closed) this.table = buffer;
          if (buffer) this.buffers.clear();
        });
        void decode(context, applauseURL).then((buffer) => {
          if (!this.closed) this.applause = buffer;
        });
      }
      if (this.context.state !== 'running') return this.context.resume().catch(() => {});
    } catch {
      // Unsupported or blocked audio must never interrupt the game.
    }
  }

  private get gain() {
    return (this.volume / DEFAULT_CARD_VOLUME) ** 1.5;
  }

  setVolume(volume: number) {
    this.volume = volume;
    if (this.output)
      this.output.gain.setTargetAtTime(this.gain, this.output.context.currentTime, 0.012);
  }

  // Only a deliberate settings preview can wait for the real recordings.
  async preview() {
    this.stop();
    const generation = this.generation;
    await this.unlock();
    await this.loading;
    if (generation !== this.generation || !this.audible()) return;
    const now = this.context!.currentTime;
    this.play('riffle', now);
    this.play('play', now + 0.51);
    this.play('knock', now + 0.91);
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (muted) this.stop();
  }

  stop() {
    this.generation++;
    for (const source of this.sources) {
      source.stop();
      source.disconnect();
    }
    this.sources.clear();
    this.dealEnds = 0;
    this.scoreAfter = 0;
  }

  close() {
    this.closed = true;
    this.stop();
    this.buffers.clear();
    this.table = this.applause = undefined;
    void this.context?.close().catch(() => {});
  }

  private audible() {
    return !this.closed && !this.muted && !document.hidden && this.context?.state === 'running';
  }

  landed(kind: CardSound, frame?: Snapshot | null, seat?: number) {
    if (this.audible()) this.play(kind, this.context!.currentTime, frame, seat);
  }

  // Classic and reduced motion share a clock. Animated 3D sends actual
  // contacts through landed() instead, including when a deal speeds up.
  update(previous: Snapshot | null, next: Snapshot) {
    const before = previous?.state;
    const after = next.state;
    if (
      !previous ||
      !before ||
      !after ||
      sceneIdentity(previous) !== sceneIdentity(next) ||
      next.paused ||
      next.cpuPaused ||
      next.updating ||
      !this.audible()
    ) {
      this.stop();
      return;
    }
    const now = this.context!.currentTime;
    if (before.handNumber !== after.handNumber) {
      this.stop();
      if (after.phase === 'cutting' && after.handNumber === before.handNumber + 1) {
        if (before.vira) this.play('sweep', now);
        this.play('riffle', now + (before.vira ? 0.43 : 0), next, after.dealer);
      }
      return;
    }
    if (after.phase === 'cutting') return;
    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (before.phase === 'cutting' && after.vira !== undefined) {
      this.stop();
      const order = dealOrder(next.config.players, after.dealer);
      this.play('cut', now, next, before.turn);
      for (const [index, slot] of order.entries()) {
        this.play('deal', now + 0.12 + (index * DEAL_INTERVAL_MS) / 1000, next, slot.seat);
      }
      this.dealEnds = now + ((order.length - 1) * DEAL_INTERVAL_MS + DEAL_DURATION_MS) / 1000;
      this.play('vira', this.dealEnds - 0.06, next, after.dealer);
      return;
    }
    const finished = after.phase === 'hand_over' || after.phase === 'match_over';
    if (finished && before.phase !== after.phase) this.stop();
    const landing = reducedMotion ? now : Math.max(now, this.dealEnds) + PLAY_DURATION_MS / 1000;
    let reveal = false;
    let flight = false;
    for (const player of after.seats) {
      const old = before.seats[player.seat]?.plays;
      const played = player.plays.filter((play, round) => play.present && !old?.[round]?.present);
      if (played.length) {
        // Pegado lands as one pair, including when both cards are covered.
        this.play(playSound(played), landing, next, player.seat);
        flight = true;
      }
      reveal ||= player.plays.some(
        (play, round) =>
          old?.[round]?.concealed && play.present && !play.concealed && !play.burned && !!play.card,
      );
    }
    if (reveal) this.play('flip', flight ? landing + 0.09 : now);
  }

  // Keep the stereo image narrow. The player and the opposite seat are
  // centered, and a spectator hears the table from their chosen seat.
  private channel(frame?: Snapshot | null, seat?: number): AudioNode {
    const output = this.output!;
    const context = this.context!;
    if (!frame || seat === undefined || frame.config.players !== 4 || !context.createStereoPanner)
      return output;
    const relative = (seat - viewSeat(frame) + 4) % 4;
    if (relative !== 1 && relative !== 3) return output;
    const side = relative === 1 ? 'right' : 'left';
    if (!this[side]) {
      const pan = context.createStereoPanner();
      pan.pan.value = relative === 1 ? 0.29 : -0.29;
      pan.connect(output);
      this[side] = pan;
    }
    return this[side];
  }

  private play(kind: CardSound, when: number, frame?: Snapshot | null, seat?: number) {
    // With no flight animation a win can arrive on the very same tick
    // as the last card or reply. Let that attack clear before the stones.
    if (kind === 'vuelta' || kind === 'mano' || kind === 'partida') {
      when = Math.max(when, this.scoreAfter);
    } else if (['play', 'burn', 'stack', 'flip', 'accept', 'decline'].includes(kind)) {
      this.scoreAfter = when + 0.1;
    }
    const destination = this.channel(frame, seat);
    if (this.table) {
      const variants = takes[kind];
      const last = this.lastTake.get(kind);
      // Choose a different recorded take on successive landings.
      const index =
        last === undefined
          ? Math.floor(Math.random() * variants.length)
          : (last + 1 + Math.floor(Math.random() * (variants.length - 1))) % variants.length;
      this.lastTake.set(kind, index);
      const [offset, duration] = variants[index];
      this.start(this.table, when, destination, offset / 1000, duration / 1000);
    } else {
      let buffer = this.buffers.get(kind);
      if (!buffer) {
        buffer = fallbackSound(this.context!, kind);
        this.buffers.set(kind, buffer);
      }
      this.start(buffer, when, destination);
    }
    if (kind === 'partida' && this.applause) this.start(this.applause, when + 0.11, destination);
  }

  private start(
    buffer: AudioBuffer,
    when: number,
    destination: AudioNode,
    offset = 0,
    duration = buffer.duration,
  ) {
    const source = this.context!.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = 0.968 + Math.random() * 0.064;
    source.connect(destination);
    source.onended = () => {
      source.disconnect();
      this.sources.delete(source);
    };
    this.sources.add(source);
    source.start(when, offset, duration);
  }
}
