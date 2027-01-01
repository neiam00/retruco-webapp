import { describe, expect, it } from 'vitest';
import { clubCode, weekLabel } from './club.js';

describe('club invitations', () => {
  it('extracts only club codes from shared links or a typed code', () => {
    expect(clubCode(' qrst-1234 ')).toBe('QRST1234');
    expect(clubCode('https://retruco.test/clubes?c=qrst1234&invite=1')).toBe('QRST1234');
    expect(clubCode('https://retruco.test/torneos?c=QRST1234')).toBe('');
    expect(clubCode('https://[')).toBe('');
    expect(clubCode('abcd123')).toBe('');
    expect(clubCode('ABCD12345')).toBe('');
  });
  it('shows the inclusive last day in Caracas across the year boundary', () => {
    const label = weekLabel('2026-12-28T04:00:00Z', '2027-01-04T04:00:00Z');
    expect(label).toMatch(/^28\D+3\D+$/);
  });
});
