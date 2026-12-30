import type { CardSound, WinSound } from '../card-sounds.js';

// Short local substitutes for a slow or blocked MP3. Keep the same
// number of strikes and spacing as the recorded table cues.
const taps: Partial<Record<CardSound, [number, number][]>> = {
  knock: [[0, 176]],
  raise: [
    [0, 210],
    [0.112, 154],
  ],
  envido: [
    [0, 308],
    [0.078, 420],
  ],
  flor: [
    [0, 560],
    [0.049, 640],
    [0.142, 289],
  ],
  accept: [[0, 354]],
  decline: [[0, 128]],
  clock: [
    [0, 886],
    [0.162, 614],
  ],
};

export function fallbackSound(context: AudioContext, kind: CardSound): AudioBuffer {
  if (kind === 'vuelta' || kind === 'mano' || kind === 'partida') return stoneSound(context, kind);
  const strikes = taps[kind];
  const duration = strikes
    ? strikes.at(-1)![0] + 0.16
    : kind === 'riffle'
      ? 0.29
      : kind === 'deal'
        ? 0.09
        : 0.14;
  const buffer = context.createBuffer(
    1,
    Math.ceil(context.sampleRate * duration),
    context.sampleRate,
  );
  const samples = buffer.getChannelData(0);
  if (strikes) {
    for (const [at, frequency] of strikes) {
      const start = Math.round(context.sampleRate * at);
      const gain = kind === 'clock' ? 0.046 : frequency > 260 ? 0.095 : 0.16;
      for (let i = start; i < samples.length; i++) {
        const t = (i - start) / context.sampleRate;
        const impact = (Math.random() - 0.5) * Math.exp(-290 * t);
        const phase = 2 * Math.PI * frequency * t;
        const wood =
          Math.sin(phase) * Math.exp(-49 * t) + 0.48 * Math.sin(phase * 2.4) * Math.exp(-76 * t);
        samples[i] += gain * Math.min(1, t / 0.0015) * (wood + impact);
      }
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
        : kind === 'play' || kind === 'stack'
          ? Math.sin(2 * Math.PI * 150 * time) * Math.exp(-time * 65) * 0.3
          : 0;
    samples[index] =
      (swish + tap) *
      attack *
      fade *
      (kind === 'deal' || kind === 'select' || kind === 'fan' ? 0.14 : 0.36);
  }
  return buffer;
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
