export interface Match {
  id: number;
  round: number;
  players: [string, string];
  partners?: [string, string];
  checkedIn?: string[];
  ready: [boolean, boolean];
  winner?: string;
  reason?: 'score' | 'forfeit' | 'walkover' | 'void';
  scores?: [number, number];
  table?: string;
  deadline?: string;
  checkInBy?: string;
}

export type Action =
  | { action: 'join'; public?: true }
  | { action: 'pair' | 'unpair'; partner: string }
  | { action: 'leave' | 'cancel' | 'start' }
  | { action: 'ready' | 'claim' | 'forfeit'; match: number };

export interface Tournament {
  code: string;
  title: string;
  size: 4 | 8;
  teamSize?: 1 | 2;
  public?: boolean;
  pairs?: [string, string][];
  partnerRequest?: string;
  partnerOffers?: string[];
  host: string;
  players: string[];
  status: 'open' | 'playing' | 'completed' | 'cancelled';
  createdAt: string;
  serverNow: string;
  champion?: string;
  champions?: string[];
  matches: Match[];
}

export function playerLimit(tournament: Tournament) {
  return tournament.size * (tournament.teamSize ?? 1);
}

export function canDraw(tournament: Tournament) {
  return (
    tournament.status === 'open' &&
    tournament.players.length === playerLimit(tournament) &&
    (tournament.teamSize !== 2 || tournament.pairs?.length === tournament.size)
  );
}

export function winners(tournament: Tournament) {
  if (tournament.status !== 'completed' || !tournament.champion) return [];
  return tournament.champions?.length ? tournament.champions : [tournament.champion];
}

export function teamAt(match: Match, side: number) {
  const player = match.players[side];
  const partner = match.partners?.[side];
  return !player ? [] : partner ? [player, partner] : [player];
}

function sideOf(match: Match, name: string) {
  return match.players.includes(name)
    ? match.players.indexOf(name)
    : (match.partners?.indexOf(name) ?? -1);
}

export function confirmed(match: Match, name: string) {
  const side = sideOf(match, name);
  return side >= 0 && (match.ready[side] || !!match.checkedIn?.includes(name));
}

export const statusLabel = {
  open: 'Inscripciones',
  playing: 'En juego',
  completed: 'Finalizado',
  cancelled: 'Cancelado',
};

export function remaining(deadline: string, now: number) {
  const seconds = Math.max(0, Math.ceil((Date.parse(deadline) - now) / 1000));
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
}

export function inviteCode(input: string) {
  let value = input.trim();
  if (/^https?:\/\//i.test(value)) {
    try {
      const url = new URL(value);
      if (!url.pathname.endsWith('/torneos')) return '';
      value = url.searchParams.get('c') ?? '';
    } catch {
      return '';
    }
  }
  const code = value.replace(/[\s-]/g, '').toUpperCase();
  return /^[A-Z0-9]{8}$/.test(code) ? code : '';
}

export function roundName(size: Tournament['size'], round: number) {
  return ['Final', 'Semifinales', 'Cuartos de final'][Math.log2(size) - round];
}

// The renderer receives only the winner's public results, in their own
// scoring order, with no room links, invitation code or check-in data.
export function championCard(tournament: Tournament, name: string) {
  const champions = winners(tournament);
  if (!champions.includes(name)) return;
  const [winner, partner] = champions;
  const path = tournament.matches
    .filter((match) => match.winner === winner)
    .map((match) => {
      const side = match.players[0] === winner ? 0 : 1;
      const rival = match.players[1 - side];
      const rivalPartner = match.partners?.[1 - side];
      const result =
        match.reason === 'score' && match.scores
          ? match.scores[side] + ' – ' + match.scores[1 - side]
          : match.reason === 'forfeit'
            ? 'Por abandono'
            : rival
              ? 'Por ausencia'
              : 'Pase directo';
      return { round: roundName(tournament.size, match.round), rival, rivalPartner, result };
    });
  return { title: tournament.title, name: winner, partner, size: tournament.size, path };
}

export function myMatch(tournament: Tournament, name: string) {
  if (tournament.status !== 'playing') return;
  const match = tournament.matches.find((m) => !m.reason && !m.winner && sideOf(m, name) >= 0);
  if (!match) return;
  const side = sideOf(match, name);
  return {
    match,
    partner: teamAt(match, side).find((player) => player !== name),
    opponent: teamAt(match, 1 - side).join(' y '),
    ready: confirmed(match, name),
    teamReady: match.ready[side],
    opponentReady: match.ready[1 - side],
  };
}

// Only a fully checked-in side can claim a walkover. The server checks
// the clock again on submission, including when a rival arrives at the buzzer.
export function checkIn(match: Match, now: number, name: string) {
  if (match.reason || match.winner || match.table || !match.players.every(Boolean)) return;
  if (match.checkInBy && now >= Date.parse(match.checkInBy)) return;
  const side = sideOf(match, name);
  if (side === -1 || match.ready.every(Boolean)) return;
  const seconds = match.deadline
    ? Math.max(0, Math.ceil((Date.parse(match.deadline) - now) / 1000))
    : undefined;
  const action = !confirmed(match, name)
    ? 'ready'
    : match.ready[side] && seconds === 0
      ? 'claim'
      : undefined;
  return { seconds, action } as const;
}
