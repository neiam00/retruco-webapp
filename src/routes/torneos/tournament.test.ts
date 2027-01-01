import { describe, expect, it } from 'vitest';
import {
  championCard,
  canDraw,
  playerLimit,
  checkIn,
  inviteCode,
  myMatch,
  type Match,
  type Tournament,
} from './tournament.js';

const semi: Match = {
  id: 1,
  round: 1,
  players: ['leo', 'ana'],
  ready: [true, true],
  winner: 'ana',
  scores: [4, 12],
  reason: 'score',
};

const final: Match = {
  id: 3,
  round: 2,
  players: ['ana', 'luis'],
  ready: [false, true],
  deadline: '2027-01-03T16:02:00Z',
  checkInBy: '2027-01-03T16:10:00Z',
};

const cup: Tournament = {
  title: 'Copa de enero',
  host: 'leo',
  size: 4,
  code: 'FBAD82E1',
  players: ['ana', 'leo', 'luis', 'jose'],
  status: 'playing',
  createdAt: '2027-01-03T15:02:00Z',
  serverNow: '2027-01-03T16:00:00Z',
  matches: [semi, final],
};

it('accepts a pasted invitation or code and never interprets a table link as a tournament', () => {
  expect(inviteCode(' https://retruco.test/torneos?c=fbad82e1 ')).toBe(cup.code);
  expect(inviteCode('fbad-82e1')).toBe(cup.code);
  expect(inviteCode('https://retruco.test/mesa/ABCD-1234?c=FBAD82E1')).toBe('');
  expect(inviteCode('FBAD82E1/extra')).toBe('');
});

it('exports only the champion’s path, with winner-first scores and an explicit walkover', () => {
  const complete: Tournament = {
    ...cup,
    status: 'completed',
    champion: 'ana',
    matches: [
      semi,
      { ...semi, id: 2, players: ['luis', 'jose'], winner: 'luis' },
      { ...final, winner: 'ana', reason: 'walkover' },
    ],
  };
  expect(championCard(cup, 'ana')).toBeUndefined();
  expect(championCard(complete, 'luis')).toBeUndefined();
  expect(championCard(complete, 'ana')).toEqual({
    title: 'Copa de enero',
    name: 'ana',
    size: 4,
    path: [
      { round: 'Semifinales', rival: 'leo', result: '12 – 4' },
      { round: 'Final', rival: 'luis', result: 'Por ausencia' },
    ],
  });
});

describe('advancing through a bracket', () => {
  it('directs the semifinal winner to the final and keeps eliminated players and spectators out', () => {
    expect(myMatch(cup, 'ana')).toMatchObject({
      match: { id: 3 },
      opponent: 'luis',
      ready: false,
      opponentReady: true,
    });
    expect(myMatch(cup, 'leo')).toBeUndefined();
    expect(myMatch(cup, 'visitor')).toBeUndefined();
    expect(myMatch({ ...cup, status: 'cancelled' }, 'ana')).toBeUndefined();
  });

  it('only offers a walkover to the waiting player once the server deadline passes', () => {
    const deadline = Date.parse(final.deadline!);
    expect(checkIn(final, deadline - 1, 'luis')).toEqual({ seconds: 1, action: undefined });
    expect(checkIn(final, deadline, 'luis')?.action).toBe('claim');
    expect(checkIn(final, deadline, 'ana')?.action).toBe('ready');
    expect(checkIn(final, Date.parse(final.checkInBy!), 'ana')).toBeUndefined();
    expect(checkIn(final, Date.parse(final.checkInBy!), 'luis')).toBeUndefined();
    expect(checkIn(final, deadline, 'leo')).toBeUndefined();
    expect(
      checkIn({ ...final, ready: [true, true], table: 'ABCD-1234' }, deadline, 'luis'),
    ).toBeUndefined();
  });

  it('keeps a finalist waiting for the other semifinal before offering check-in', () => {
    const pending: Match = {
      ...final,
      players: ['ana', ''],
      ready: [false, false],
      deadline: undefined,
    };
    expect(myMatch({ ...cup, matches: [semi, pending] }, 'ana')?.opponent).toBe('');
    expect(checkIn(pending, Date.parse(cup.serverNow), 'ana')).toBeUndefined();
  });
});

describe('partner tournaments', () => {
  const pairing: Match = {
    ...final,
    players: ['coco', 'dani'],
    partners: ['ana', 'luis'],
    checkedIn: ['coco', 'dani', 'luis'],
  };
  const duos: Tournament = {
    ...cup,
    teamSize: 2,
    players: ['coco', 'dani', 'ana', 'luis', 'cafe', 'jose', 'leo', 'vera'],
    pairs: [
      ['coco', 'ana'],
      ['dani', 'luis'],
      ['cafe', 'jose'],
      ['leo', 'vera'],
    ],
    matches: [pairing],
  };

  it('keeps each seat’s confirmation separate and only allows a complete team to claim', () => {
    const time = Date.parse(pairing.deadline!);
    expect(myMatch(duos, 'ana')).toMatchObject({
      partner: 'coco',
      opponent: 'dani y luis',
      ready: false,
      opponentReady: true,
    });
    expect(checkIn(pairing, time, 'coco')?.action).toBeUndefined();
    expect(checkIn(pairing, time, 'ana')?.action).toBe('ready');
    expect(checkIn(pairing, time, 'dani')?.action).toBe('claim');
    expect(checkIn(pairing, time, 'luis')?.action).toBe('claim');
    expect(checkIn(pairing, time, 'cafe')).toBeUndefined();
  });

  it('guides the organizer to finish the duos before starting an otherwise full bracket', () => {
    expect(playerLimit(duos)).toBe(8);
    expect(canDraw({ ...duos, status: 'open', pairs: duos.pairs?.slice(1) })).toBe(false);
    expect(canDraw({ ...duos, status: 'open' })).toBe(true);
    expect(canDraw(duos)).toBe(false);
    expect(canDraw({ ...cup, status: 'open' })).toBe(true);
  });

  it('lets either champion download the same winning path without exposing private metadata', () => {
    const complete: Tournament = {
      ...duos,
      status: 'completed',
      champion: 'dani',
      champions: ['dani', 'luis'],
      matches: [{ ...pairing, reason: 'score', scores: [9, 12], winner: 'dani' }],
    };
    expect(championCard(complete, 'dani')).toEqual(championCard(complete, 'luis'));
    expect(championCard(complete, 'luis')).toEqual({
      name: 'dani',
      partner: 'luis',
      title: cup.title,
      size: 4,
      path: [{ round: 'Final', rival: 'coco', rivalPartner: 'ana', result: '12 – 9' }],
    });
    expect(championCard(complete, 'ana')).toBeUndefined();
  });
});
