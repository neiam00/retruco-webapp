import { signals } from '#lib/signal-options.js';
import { eventLabel } from '#lib/game-events.js';
import type { Card, GameEvent, GameView, Snapshot } from '#lib/protocol.js';

export interface DealSlot {
  seat: number;
  index: number;
  previewer?: number;
}

export interface Placement {
  seat: number;
  round: number;
  heldIndex?: number;
  card?: Card;
  burned: boolean;
  concealed: boolean;
}

// Only public movement affects the sound. A face-down card must never
// disclose its rank or suit, and a pegado is a single, heavier landing.
export function playSound(cards: readonly Pick<Placement, 'burned'>[]) {
  if (cards.length > 1) return 'stack';
  return cards[0].burned ? 'burn' : 'play';
}

function cantoSound(event: GameEvent['event']) {
  if (event.kind === 'accept') return 'accept';
  if (event.kind === 'decline' || event.kind === 'flowers_no') return 'decline';
  if (event.kind === 'truco') return (event.amount ?? 3) > 3 ? 'raise' : 'knock';
  if (event.kind === 'raise' && event.canto === 'truco') return 'raise';
  if (event.kind === 'flor' || event.kind === 'present_flor' || event.text?.includes('flor'))
    return 'flor';
  return 'envido';
}

export type TableOutcome =
  | { type: 'trick'; round: number; seat: number; winner: number; card: Card }
  | { type: 'result'; winner: number };

export type TableAction =
  | TableOutcome
  | { type: 'collect'; dealer: number }
  | { type: 'shuffle'; seat: number }
  | { type: 'deal'; cutter: number; dealer: number; cut?: number; slots: DealSlot[] }
  | { type: 'play'; seat: number; cards: Placement[] }
  | { type: 'reveal'; cards: Placement[] }
  | {
      type: 'canto';
      seat: number;
      clip: 'bid' | 'accept' | 'decline';
      label: string;
      truco: boolean;
      sound: ReturnType<typeof cantoSound>;
    }
  | { type: 'signal'; seat: number; kind: string };

export interface TableCue {
  seat: number;
  name: string;
  label: string;
  tone: 'truco' | 'bid' | 'accept' | 'decline' | 'signal';
}

export const cueDuration = 1.6;

export function tableCue(
  action: Extract<TableAction, { type: 'canto' | 'signal' }>,
  snapshot: Snapshot,
): TableCue | undefined {
  const label =
    action.type === 'canto'
      ? action.label
      : signals.find(({ kind }) => kind === action.kind)?.label;
  if (!label) return;
  return {
    seat: action.seat,
    name: snapshot.seats[action.seat]?.name ?? '',
    label,
    tone: action.type === 'signal' ? 'signal' : action.truco ? 'truco' : action.clip,
  };
}

export function viewSeat(snapshot: Snapshot) {
  return snapshot.seat < 0 ? snapshot.perspective : snapshot.seat;
}

export function sceneIdentity(snapshot: Snapshot) {
  return `${snapshot.code}:${snapshot.gameNumber ?? 1}:${snapshot.seat}:${snapshot.perspective}`;
}

export function dealOrder(players: number, dealer: number) {
  const first = (dealer + players - 1) % players;
  const counts = Array<number>(players).fill(0);
  const slots: DealSlot[] = [];
  const next = (seat: number, previewer?: number) =>
    slots.push({ seat, index: counts[seat]++, ...(previewer === undefined ? {} : { previewer }) });
  if (players === 4) {
    next((first + 2) % 4, first);
    next((dealer + 2) % 4, dealer);
  }
  for (let seat = first; slots.length < players * 3; seat = (seat + 1) % players) {
    if (counts[seat] < 3) next(seat);
  }
  return slots;
}

export function peekFace(snapshot: Snapshot, slot: DealSlot) {
  if (slot.previewer === viewSeat(snapshot)) return snapshot.state?.preview;
}

export function dealtFace(snapshot: Snapshot, slot: DealSlot) {
  if (slot.seat === viewSeat(snapshot)) {
    return snapshot.state?.hand.find(({ index }) => index === slot.index)?.card;
  }
}

// The server gives the next lead to the winner of an open vuelta.
// An emparde forces pegado. Voluntary stacks can pass the lead before
// the bottom cards are compared, so neither transition proves a win.
export function tableOutcome(before: GameView, after: GameView): TableOutcome | undefined {
  if (before.handNumber !== after.handNumber) return;
  if (before.phase !== after.phase) {
    if (after.phase === 'match_over') return { type: 'result', winner: after.winner };
    if (after.phase === 'hand_over') return { type: 'result', winner: after.handWinner };
    return;
  }
  const round = before.round;
  if (
    after.phase !== 'playing' ||
    after.round !== round + 1 ||
    after.mandatoryStack ||
    after.pending ||
    after.seats.length !== after.config.players ||
    !before.seats.some((p) => !p.plays[round]?.present) ||
    after.seats.some(
      (p) => !p.plays[round]?.present || p.plays[round].concealed || p.plays[after.round]?.present,
    )
  )
    return;
  const leader = after.seats[after.turn];
  const play = leader?.plays[round];
  if (!play?.card || play.burned) return;
  return { type: 'trick', round, seat: leader.seat, winner: leader.team, card: play.card };
}

export function visualChanges(
  previous: Snapshot,
  next: Snapshot,
  localCut?: number,
): TableAction[] {
  const before = previous.state;
  const after = next.state;
  if (!before || !after || sceneIdentity(previous) !== sceneIdentity(next)) return [];
  if (before.handNumber !== after.handNumber) {
    return after.phase === 'cutting' ? [{ type: 'shuffle', seat: after.dealer }] : [];
  }

  const actions: TableAction[] = [];
  if (!before.vira && after.vira) {
    actions.push({
      type: 'deal',
      cutter: before.turn,
      // Only the player who submitted the cut knows its depth.
      cut: before.turn === next.seat ? localCut : undefined,
      dealer: after.dealer,
      slots: dealOrder(next.config.players, after.dealer),
    });
  }

  const due = after.seats.map((): Placement[] => []);
  const flips: Placement[] = [];
  const newlyUsed = after.hand.filter(
    (card) => card.used && !before.hand.some((old) => old.index === card.index && old.used),
  );
  for (const player of after.seats) {
    for (const [round, play] of player.plays.entries()) {
      if (!play.present) continue;
      const old = before.seats[player.seat]?.plays[round];
      const placement: Placement = { seat: player.seat, round, ...play };
      if (!old?.present) {
        if (player.seat === viewSeat(next)) {
          const matchesFace = newlyUsed.findIndex(({ card }) => sameCard(card, play.card));
          const index =
            matchesFace >= 0
              ? matchesFace
              : newlyUsed.findIndex(
                  ({ card }) => !player.plays.some(({ card: face }) => sameCard(card, face)),
                );
          if (index >= 0) placement.heldIndex = newlyUsed.splice(index, 1)[0].index;
        }
        due[player.seat].push(placement);
      } else if (
        old.burned !== play.burned ||
        old.concealed !== play.concealed ||
        !sameCard(old.card, play.card)
      ) {
        flips.push(placement);
      }
    }
  }
  const eventID = previous.events?.at(-1)?.id ?? -1;
  const signalID = previous.signals.at(-1)?.id ?? -1;
  const timeline = [
    ...(next.events ?? [])
      .filter(({ hand, id }) => hand === after.handNumber && id > eventID)
      .map(({ id, event }) => ({ id, event })),
    ...next.signals
      .filter(({ id }) => id > signalID)
      .map(({ id, seat, kind }) => ({ id, signal: { seat, kind } })),
  ].sort((a, b) => a.id - b.id);

  for (const item of timeline) {
    if ('signal' in item) {
      actions.push({ type: 'signal', ...item.signal });
      continue;
    }
    const event = item.event;
    if (event.seat < 0 || event.seat >= after.seats.length) continue;
    const label = eventLabel(event);
    if (label && !event.automatic) {
      const clip =
        event.type !== 'respond' || !['accept', 'decline'].includes(event.kind ?? '')
          ? 'bid'
          : event.kind === 'decline'
            ? 'decline'
            : 'accept';
      const sound = cantoSound(event);
      const truco = sound === 'knock' || sound === 'raise';
      actions.push({ type: 'canto', seat: event.seat, clip, label, truco, sound });
    }
    if (['play', 'burn', 'stack', 'timeout'].includes(event.type) && due[event.seat].length) {
      const pair = event.type === 'stack' || (before.mandatoryStack && event.type !== 'play');
      actions.push({
        type: 'play',
        seat: event.seat,
        cards: due[event.seat].splice(0, pair ? 2 : 1),
      });
    }
  }
  for (const [seat, cards] of due.entries()) {
    if (cards.length) actions.push({ type: 'play', seat, cards });
  }
  if (flips.length) actions.push({ type: 'reveal', cards: flips });
  const outcome = tableOutcome(before, after);
  if (outcome) actions.push(outcome);
  if (outcome?.type === 'result' && after.vira)
    actions.push({ type: 'collect', dealer: (after.dealer + 1) % next.config.players });
  return actions;
}

function sameCard(first?: Card, second?: Card) {
  return first?.suit === second?.suit && first?.number === second?.number;
}

export function lessonSnapshot(view: GameView, events: GameEvent[] = []): Snapshot {
  return {
    code: 'practice',
    private: true,
    config: view.config,
    seats: [
      { id: 'learner', name: 'Tú' },
      { id: 'practice-cpu', name: 'CPU de práctica', cpu: true },
    ],
    seat: 0,
    perspective: 0,
    state: view,
    deadline: '',
    serverTime: '',
    sequence: view.revision,
    chat: [],
    signals: [],
    events,
  };
}
