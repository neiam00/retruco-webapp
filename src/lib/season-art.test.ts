import { describe, expect, it } from 'vitest';
import { artURL, edition } from './season-art.js';

describe('league editions', () => {
  it('gives each month a distinct print and stamps the earned year', () => {
    const rewards = Array.from({ length: 12 }, (_, i) => ({
      season: `2026-${String(i + 1).padStart(2, '0')}`,
      tier: 3,
    }));
    expect(new Set(rewards.map((item) => edition(item).title)).size).toBe(12);
    expect(new Set(rewards.map((item) => artURL(item, true))).size).toBe(12);
    const december = rewards[11];
    expect(decodeURIComponent(artURL(december, true))).toContain('12 · 2026');
    expect(artURL(december, true)).not.toBe(artURL({ season: '2027-12', tier: 3 }, true));
  });

  it('keeps each tier and the champion crown distinct on both surfaces', () => {
    const tiers = Array.from({ length: 6 }, (_, i) => ({ season: '2026-04', tier: i + 1 }));
    for (const back of [false, true])
      expect(new Set(tiers.map((item) => artURL(item, back))).size).toBe(6);
    expect(edition(tiers[5]).grade).toBe('Corona de campeón');
    expect(artURL(tiers[0])).not.toBe(artURL(tiers[0], true));
  });
});
