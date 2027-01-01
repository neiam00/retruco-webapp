import type { Appearance } from './appearance.js';

export interface Card {
  suit: 'coins' | 'cups' | 'spades' | 'clubs';
  number: number;
}
export interface User {
  id: string;
  name: string;
  registered: boolean;
}
export interface Config {
  players: number;
  target: number;
  florRequired: boolean;
}
export interface Command {
  type: string;
  card?: number;
  top?: number;
  cut?: number;
  kind?: string;
  amount?: number;
  declaration?: string;
  mode?: string;
}
export interface Wager {
  kind: string;
  caller: number;
  value: number;
  previous: number;
  terminal: boolean;
  mode?: string;
  florOffered?: boolean;
}
export interface GameView {
  lastHand?: HandRecap;
  config: Config;
  version: string;
  revision: number;
  phase: string;
  handNumber: number;
  dealer: number;
  mano: number;
  turn: number;
  round: number;
  vira?: Card;
  scores: [number, number];
  winner: number;
  handWinner: number;
  pending?: Wager;
  suspended?: Wager;
  trucoValue: number;
  mandatoryStack: boolean;
  seats: {
    seat: number;
    team: number;
    remaining: number;
    florDeclared?: boolean;
    plays: { card?: Card; present: boolean; burned: boolean; concealed: boolean }[];
  }[];
  hand: { index: number; card: Card; used: boolean }[];
  preview?: Card;
  holding?: { envido: number; flor: number; receta: boolean };
  florValid: boolean;
  legal: Command[];
  payouts: { kind: string; team: number; points: number }[];
  envidoResults?: { seat: number; value: number; eligible: boolean }[];
  privando?: [boolean, boolean];
  privoEnvido?: { team: number; value: number }[];
}

export interface HandRecap {
  vira?: Card;
  handNumber: number;
  mano: number;
  winner: number;
  matchWinner: number;
  target: number;
  reason: string;
  scoresBefore: [number, number];
  scoresAfter: [number, number];
  tricks: {
    round: number;
    status: 'unplayed' | 'incomplete' | 'hidden' | 'tie' | 'won';
    winnerSeat: number;
    winnerTeam: number;
    plays: { seat: number; card?: Card; present: boolean; burned: boolean; concealed: boolean }[];
  }[];
  payouts: { kind: string; team: number; points: number }[];
  envidoResults: { seat: number; value: number; eligible: boolean }[];
}
export interface GameEvent {
  id: number;
  hand: number;
  event: {
    type: string;
    seat: number;
    text?: string;
    kind?: string;
    canto?: string;
    amount?: number;
    mode?: string;
    automatic?: boolean;
    team?: number;
  };
}
export interface Emblem {
  season: string;
  tier: number;
}
export interface Snapshot {
  replayCode?: string;
  tournament?: string;
  gameNumber?: number;
  rematchVotes?: number[];
  /** Present on scored human games. Each seat can applaud its opponents once. */
  applause?: number[];
  paused?: boolean;
  reconnectDeadline?: string;
  updating?: boolean;
  options?: { spectatorsCanSpeak: boolean; cpuSeats?: number[]; bestOf?: number; ranked?: boolean };
  series?: { bestOf: number; wins: [number, number] };
  awaitingDuel?: boolean;
  cpuController?: number;
  cpuPaused?: boolean;
  code: string;
  private: boolean;
  config: Config;
  seats: { id: string; name: string; cpu?: boolean; appearance?: Appearance; emblem?: Emblem }[];
  seat: number;
  perspective: number;
  state?: GameView;
  deadline: string;
  serverTime: string;
  sequence: number;
  chat: { id: number; name: string; text: string; spectator: boolean }[];
  signals: { id: number; seat: number; kind: string }[];
  events?: GameEvent[];
  cantoHistory?: GameEvent[];
}
export interface Listing {
  ranked?: boolean;
  cpuPlayers?: number;
  bestOf?: number;
  code: string;
  players: number;
  capacity: number;
  target: number;
  florRequired: boolean;
  started: boolean;
  host: string;
}

export interface CPUFeatures {
  choicePolicy?: string;
  version: number;
  state: number[];
  actions: number[][];
}
export interface CPUMemoryPage {
  version: number;
  hand: number;
  start: number;
  end: number;
  total: number;
  complete: boolean;
  events: number[][];
}
export interface CPUMemoryRequest {
  seat: number;
  token: string;
  memoryHand: number;
  memoryCursor: number;
}
export interface CPUWork {
  memoryKey?: string;
  memory?: CPUMemoryPage;
  signalMask?: boolean[];
  kind?: 'game' | 'signal';
  token?: string;
  features?: CPUFeatures;
  version: number;
  controlled: boolean;
  seat: number;
  view?: GameView;
}
export interface CPURequest {
  memoryKey?: string;
  memory?: CPUMemoryPage;
  signalMask?: boolean[];
  kind?: 'game' | 'signal';
  token?: string;
  features?: CPUFeatures;
  version: number;
  seat: number;
  entropy: number;
  view: GameView;
}
export interface CPUResponse {
  memoryHand?: number;
  memoryCursor?: number;
  kind?: 'game' | 'signal';
  token?: string;
  signal?: string;
  version: number;
  revision: number;
  seat: number;
  command?: Command;
  error?: string;
}
export interface HistoryEntry {
  hasReplay?: boolean;
  ranked?: boolean;
  series?: Snapshot['series'];
  code: string;
  roomCode?: string;
  gameNumber?: number;
  config?: Config;
  hands?: number;
  hasCPU?: boolean;
  scores: [number, number];
  winner: number;
  finished: boolean;
  expired?: boolean;
  updatedAt: string;
  team: number;
  players: { name: string; seat: number; team: number; cpu: boolean }[];
}

export interface ReplayFrame {
  hand: number;
  phase: string;
  mano: number;
  turn: number;
  round: number;
  vira?: Card;
  scores: [number, number];
  winner: number;
  handWinner: number;
  plays: { seat: number; round: number; card?: Card; burned?: boolean; concealed?: boolean }[];
  events: GameEvent['event'][];
  payouts: GameView['payouts'];
  trucoValue: number;
}
export interface Replay {
  code: string;
  roomCode: string;
  gameNumber: number;
  config: Config;
  ranked: boolean;
  seat: number;
  seats: { name: string; cpu?: boolean; appearance?: Appearance; emblem?: Emblem }[];
  updatedAt: string;
  frames: ReplayFrame[];
}

export interface Performance {
  games: number;
  wins: number;
  losses: number;
  winRate: number;
}

export interface Standing extends Performance {
  name: string;
  rank: number;
  applause: number;
  streak?: number;
  bestStreak?: number;
  shutouts?: number;
  form?: string;
}

export interface Challenge {
  id: string;
  name: string;
  outgoing: boolean;
  bestOf: 3 | 5;
  status: 'pending' | 'accepted' | 'declined' | 'cancelled';
  expiresAt: string;
  serverNow: string;
  code?: string;
}

export interface Partnership {
  first: string;
  second: string;
  rank: number;
  wins: number;
  games: number;
  winRate: number;
}

export interface Leaderboard {
  start: string;
  end: string;
  total: number;
  leaders: Standing[];
  self?: Standing;
  duels: { name: string; wins: number; losses: number }[];
  pairs?: Partnership[];
  myPair?: Partnership;
  pairTotal?: number;
}

export interface Statistics {
  overall: Performance;
  human: Performance;
  cpu: Performance;
  partners: { id: string; name: string; human: Performance; cpu: Performance }[];
}

export interface ResumableMatch {
  ranked?: boolean;
  bestOf?: number;
  code: string;
  config: Config;
  names: string[];
  reconnectDeadline: string;
  lastActivity: string;
}
