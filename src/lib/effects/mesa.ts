// [offset, duration] in milliseconds in mesa.mp3. Silent tails separate
// adjacent takes and absorb the MP3 decoder's padding across browsers.
export const takes = {
  deal: [
    [0, 285],
    [285, 284],
    [569, 299],
  ],
  play: [
    [868, 290],
    [1158, 291],
    [1449, 303],
  ],
  stack: [[1752, 343]],
  burn: [[2095, 402]],
  select: [[2497, 215]],
  flip: [[2712, 339]],
  vira: [[3051, 340]],
  fan: [[3391, 300]],
  riffle: [
    [3691, 543],
    [4234, 531],
  ],
  sweep: [[4765, 617]],
  cut: [[5382, 315]],
  knock: [[5697, 316]],
  raise: [[6013, 492]],
  envido: [[6505, 395]],
  flor: [[6900, 484]],
  accept: [[7384, 287]],
  decline: [[7671, 431]],
  clock: [[8102, 418]],
  vuelta: [[8520, 659]],
  mano: [[9179, 824]],
  partida: [[10003, 1442]],
} as const;
