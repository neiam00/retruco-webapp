import type { Club } from './club.js';

export type WarTeam = Pick<Club, 'code' | 'name' | 'tag' | 'symbol' | 'color'> & {
  score: number;
  players: { name: string; wins: number; bonus: number; points: number }[];
};
export type War = {
  id: string;
  home: WarTeam;
  away: WarTeam;
  createdAt: string;
  startedAt?: string;
  expiresAt: string;
  winner?: 'home' | 'away' | 'tie';
};
export type WarBoard = {
  serverNow: string;
  active?: War;
  pending: War[];
  history: War[];
  trophies: number;
};

export function warClock(until: string, now: number) {
  const remaining = Math.max(0, Math.ceil((Date.parse(until) - now) / 1000));
  const hours = Math.floor(remaining / 3600);
  return [hours, Math.floor(remaining / 60) % 60, remaining % 60]
    .map((n) => String(n).padStart(2, '0'))
    .join(':');
}

// A club always appears first on its own scoreboard, no matter who sent the challenge.
export function matchup(war: War, code: string) {
  const away = war.away.code === code;
  const ours = away ? war.away : war.home;
  const rival = away ? war.home : war.away;
  const outcome = !war.winner
    ? ''
    : war.winner === 'tie'
      ? 'Empate'
      : war.winner === (away ? 'away' : 'home')
        ? 'Victoria'
        : 'Derrota';
  return { ours, rival, outcome };
}
