import type { Emblem } from '#lib/protocol.js';

export interface Player {
  emblem?: Emblem;
  name: string;
  rank: number;
  rating: number;
  division: string;
  games: number;
  wins: number;
}

export interface Division {
  name: string;
  minimum: number;
}

export interface League {
  start: string;
  end: string;
  players: 2 | 4;
  placements: number;
  total: number;
  divisions: Division[];
  leaders: Player[];
  self?: Player;
  recent: {
    replayCode?: string;
    date: string;
    rivals: string[];
    delta: number;
    rating: number;
    forfeit: boolean;
  }[];
}

export interface Honor {
  kind: 'tournament' | 'season';
  title: string;
  date: string;
  names: string[];
  players: number;
  size: number;
  wins: number;
  rating?: number;
}
export interface Hall {
  honors: Honor[];
  more: boolean;
}

const month = new Intl.DateTimeFormat('es-VE', {
  timeZone: 'America/Caracas',
  month: 'long',
  year: 'numeric',
});
const stamp = new Intl.DateTimeFormat('es-VE', {
  timeZone: 'America/Caracas',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});
export function seasonTitle(start: string) {
  const label = month.format(new Date(start.slice(0, 7) + '-01T12:00:00Z'));
  return label[0].toUpperCase() + label.slice(1);
}
export function dayLabel(value: string) {
  return stamp.format(new Date(value));
}

export function progress(player: Player, divisions: Division[], placements: number) {
  if (player.games < placements) {
    const missing = placements - player.games;
    return {
      label: missing === 1 ? 'Una partida para clasificar' : missing + ' partidas para clasificar',
      percent: (player.games / placements) * 100,
    };
  }
  const next = divisions.findIndex((d, i) => i > 0 && d.minimum > player.rating);
  if (next === -1) return { label: 'Alcanzaste la división más alta', percent: 100 };
  const goal = divisions[next];
  // Bronze has no lower boundary. Show the last 100 points up to Silver.
  const floor = next === 1 ? goal.minimum - 100 : divisions[next - 1].minimum;
  const gap = goal.minimum - player.rating;
  return {
    label: gap + (gap === 1 ? ' punto para ' : ' puntos para ') + goal.name,
    percent: Math.max(0, ((player.rating - floor) * 100) / (goal.minimum - floor)),
  };
}

export const colors: Record<string, string> = {
  Bronce: '#e8a477',
  Plata: '#c6dce7',
  Oro: '#ffd06d',
  Diamante: '#73e5df',
  Maestro: '#d3aeff',
};
