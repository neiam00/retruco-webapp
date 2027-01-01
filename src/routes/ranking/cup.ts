import { api } from '#lib/api.js';
import type { Leaderboard } from '#lib/protocol.js';

export const modes = [
  { players: 0, label: 'General' },
  { players: 2, label: '1 vs 1' },
  { players: 4, label: '2 vs 2' },
  { players: 4, label: 'Duplas' },
] as const;

export type Mode = (typeof modes)[number];

const dateOptions = {
  timeZone: 'America/Caracas',
  day: 'numeric',
  month: 'short',
} as const;
const dates = new Intl.DateTimeFormat('es-VE', { ...dateOptions, year: 'numeric' });
const shortDates = new Intl.DateTimeFormat('es-VE', dateOptions);

export function periodLabel(board: Leaderboard, compact = false) {
  // The API sends the exclusive Monday boundary. Display the final Sunday.
  const start = new Date(board.start);
  const sunday = new Date(Date.parse(board.end) - 1);
  // formatRange can add years across January, even for a day/month format.
  if (compact) return shortDates.format(start) + ' – ' + shortDates.format(sunday);
  return dates.formatRange(start, sunday);
}

export function resultShare(board: Leaderboard, mode: Mode, baseURL: string) {
  const player = board.self;
  if (!player?.rank || mode.label === 'Duplas') return;
  // The link identifies the competition, never the account or its rivals.
  const url = new URL(baseURL);
  url.searchParams.set('start', board.start.slice(0, 10));
  if (mode.players) url.searchParams.set('players', String(mode.players));
  const wins = player.wins === 1 ? '1 victoria' : player.wins + ' victorias';
  const games = player.games === 1 ? '1 partida' : player.games + ' partidas';
  const title = 'Copa semanal de Retruco';
  const text = `${player.name} · Puesto ${player.rank} en la ${title} (${mode.label}, ${periodLabel(board)}). ${wins} en ${games}. ¿Jugamos?`;
  return { title, text, url: url.href };
}

export async function loadCup(
  mode: Mode,
  previous: boolean,
  sharedStart: string | null,
  friendsOnly = false,
) {
  const format = mode.players ? '&players=' + mode.players : '';
  const scope = friendsOnly ? '&scope=friends' : '';
  const read = (week: string) => api<Leaderboard>('/leaderboard?week=' + week + format + scope);
  const board = await read(previous ? 'previous' : 'current');
  if (!sharedStart || board.start.startsWith(sharedStart + 'T')) {
    return { board, previous, expired: false };
  }
  // Resolve dated links against the server's week even across a New Year or
  // if the viewer's clock is incorrect. Older links fall back to this week.
  const lastMonday = new Date(Date.parse(board.start) - 7 * 86400000).toISOString().slice(0, 10);
  if (!previous && sharedStart === lastMonday) {
    return { board: await read('previous'), previous: true, expired: false };
  }
  return { board, previous, expired: true };
}
