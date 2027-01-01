import { describe, it, expect } from 'vitest';
import { warClock, matchup, type War, type WarTeam } from './war.js';

describe('club wars', () => {
  it('presents the result and score from the selected club’s side, including a draw', () => {
    const team: WarTeam = {
      code: 'ABCD1234',
      score: 7,
      tag: 'AV',
      name: 'Ávila',
      color: 'jade',
      symbol: 'sun',
      players: [],
    };
    const war: War = {
      id: 'war',
      home: team,
      away: { ...team, code: 'WXYZ4567', tag: 'SU', name: 'Sur', score: 8 },
      createdAt: '',
      expiresAt: '',
      winner: 'away',
    };
    const away = matchup(war, 'WXYZ4567');
    expect(away.outcome).toBe('Victoria');
    expect(away.ours.score).toBe(8);
    expect(away.rival.tag).toBe('AV');
    expect(matchup(war, 'ABCD1234').outcome).toBe('Derrota');
    expect(matchup({ ...war, winner: 'tie' }, 'WXYZ4567').outcome).toBe('Empate');
  });
  it('keeps full 24-hour timers and handles the exact expiry without negative time', () => {
    const now = Date.parse('2027-01-02T00:00:00Z');
    const end = '2027-01-03T00:00:00Z';
    expect(warClock(end, now)).toBe('24:00:00');
    expect(warClock(end, now + 86399999)).toBe('00:00:01');
    expect(warClock(end, now + 86400001)).toBe('00:00:00');
  });
});
