import { api, ApiError } from './api.js';

export type Friend = { name: string; online: boolean };

type Invitation = {
  id: string;
  code: string;
  name: string;
  outgoing: boolean;
  expiresAt: string;
};

export type Invite = Invitation &
  (
    | { tournament: true; title: string }
    | {
        tournament?: false;
        ranked?: boolean;
        players: 2 | 4;
        target: 12 | 24;
        private: boolean;
        bestOf: 0 | 3 | 5;
        seats: number[];
        inviterSeat: number;
      }
  );

export interface Network {
  self: string;
  hidden: boolean;
  serverNow: string;
  friends: Friend[];
  incoming: string[];
  outgoing: string[];
  invites: Invite[];
}

export function seatChoices(invite: Extract<Invite, { players: number }>) {
  // Opposite seats are partners. Preserve the actual seat index even when
  // one of the other seats becomes occupied between polls.
  return invite.seats
    .map((seat) => ({
      seat,
      partner: seat % 2 === invite.inviterSeat % 2,
    }))
    .sort((a, b) => Number(b.partner) - Number(a.partner) || a.seat - b.seat);
}

export function visibleFriends(friends: Friend[], query: string) {
  const filter = query.trim().toLowerCase().replace(/^@/, '');
  return friends
    .filter((friend) => friend.name.toLowerCase().includes(filter))
    .sort((a, b) => Number(b.online) - Number(a.online) || a.name.localeCompare(b.name, 'es'));
}

// One reader per signed-in page. A request begun before a write must never
// restore a removed friend or an accepted invitation.
export class SocialFeed {
  private version = 0;
  private stopped = false;
  private pending = false;
  private timer?: ReturnType<typeof setTimeout>;

  constructor(
    private readonly name: string,
    private readonly publish: (data: Network | null, failed: boolean) => void,
    private readonly interval: () => number,
  ) {}

  async refresh(force = false) {
    if (this.stopped || (this.pending && !force)) return;
    clearTimeout(this.timer);
    if (document.hidden) return;
    const request = ++this.version;
    this.pending = true;
    let poll = true;
    try {
      const data = await api<Network>('/social');
      if (request !== this.version) return;
      if (data?.self !== this.name) {
        poll = false;
        this.publish(null, true);
        return;
      }
      this.publish(data, false);
    } catch (cause) {
      if (request !== this.version) return;
      this.publish(null, true);
      if (cause instanceof ApiError && [401, 403].includes(cause.status)) poll = false;
    } finally {
      if (request === this.version) {
        this.pending = false;
        if (poll) this.timer = setTimeout(() => void this.refresh(), this.interval());
      }
    }
  }

  stop() {
    this.stopped = true;
    this.version++;
    clearTimeout(this.timer);
  }
}
