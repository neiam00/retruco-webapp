import { cardName } from '#lib/cards.js';
import { eventLabel } from '#lib/game-events.js';
import { teamLabel, victoryLabel } from '#lib/team-labels.js';
import type { GameEvent, Replay, ReplayFrame } from '#lib/protocol.js';

type Play = ReplayFrame['plays'][number];
type Event = GameEvent['event'];

export function visibleCard(play: Play) {
  return play.burned || play.concealed ? undefined : play.card;
}

function playLabel(event: Event, frame: ReplayFrame, before?: ReplayFrame) {
  if (event.type === 'burn') return 'Quemó una carta';
  const fresh = frame.plays.filter(
    (play) =>
      play.seat === event.seat &&
      !before?.plays.some((old) => old.seat === play.seat && old.round === play.round),
  );
  const card = fresh.map(visibleCard).find(Boolean);
  const value = card
    ? cardName(card)
    : fresh.some((item) => item.burned)
      ? 'Carta quemada'
      : 'Carta tapada';
  if (event.type === 'stack') return 'Jugó pegado · ' + value;
  return value;
}

function describe(event: Event, frame: ReplayFrame, before?: ReplayFrame) {
  switch (event.type) {
    case 'cut':
      return 'Cortó el mazo' + (frame.vira ? ' · Vira ' + cardName(frame.vira) : '');
    case 'leave':
      return 'Abandonó la partida';
    case 'play':
    case 'stack':
    case 'burn':
    case 'timeout':
      return [eventLabel(event), playLabel(event, frame, before)].filter(Boolean).join(' · ');
    case 'call':
    case 'respond':
    case 'privo':
      return eventLabel(event);
    default:
      return '';
  }
}

function speaker(event: Event, replay: Replay) {
  if (event.team != null || (event.type === 'respond' && event.automatic)) {
    return teamLabel(event.team ?? event.seat % 2, replay.seat);
  }
  return replay.seats[event.seat]?.name ?? '';
}

// Derive each caption from the server's exact frame, never by applying moves
// on top of the previous screen. Seeking backward must also hide later reveals.
export function replayTimeline(replay: Replay) {
  const hands: { number: number; first: number; last: number }[] = [];
  const steps = replay.frames.map((frame, index) => {
    const last = hands.at(-1);
    if (last?.number !== frame.hand) hands.push({ number: frame.hand, first: index, last: index });
    else last.last = index;
    const before =
      replay.frames[index - 1]?.hand === frame.hand ? replay.frames[index - 1] : undefined;
    const [first, ...more] = frame.events;
    const actor = first
      ? speaker(first, replay)
      : frame.phase === 'cutting'
        ? replay.seats[frame.turn]?.name
        : '';
    const description = first
      ? describe(first, frame, before)
      : frame.phase === 'cutting'
        ? 'Le toca cortar'
        : '';
    const caption =
      [
        description,
        ...more.map((event) => speaker(event, replay) + ' · ' + describe(event, frame, before)),
      ]
        .filter(Boolean)
        .join(' · ') || 'Comienza la mano';
    const outcome =
      frame.phase === 'match_over' && frame.winner >= 0
        ? victoryLabel(frame.winner, replay.seat)
        : frame.phase === 'hand_over' && frame.handWinner >= 0
          ? frame.handWinner === replay.seat % 2
            ? 'Mano nuestra'
            : 'Mano de ellos'
          : '';
    const payouts = frame.payouts
      .slice(before?.payouts?.length ?? 0)
      .map(({ team, kind, points }) => teamLabel(team, replay.seat) + ' +' + points + ' · ' + kind);
    return {
      index,
      hand: hands.length - 1,
      actor,
      caption,
      outcome,
      payouts,
      speaking:
        first && !first.automatic ? first.seat : frame.phase === 'cutting' ? frame.turn : -1,
      canto: first?.type === 'call' || first?.type === 'respond',
    };
  });
  return { hands, steps };
}

export type Step = ReturnType<typeof replayTimeline>['steps'][number];
