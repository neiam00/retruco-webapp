import { expect, it } from 'vitest';
import { progress, seasonTitle } from './league.js';

const divisions = [
  { name: 'Bronce', minimum: 0 },
  { name: 'Plata', minimum: 980 },
  { name: 'Oro', minimum: 1040 },
  { name: 'Diamante', minimum: 1120 },
  { name: 'Maestro', minimum: 1200 },
];

const player = { name: 'ana', rank: 1, division: 'Plata', rating: 1039, games: 5, wins: 3 };

it('counts placement games before using points, including at a promotion boundary', () => {
  expect(progress({ ...player, games: 2 }, divisions, 3).label).toBe('Una partida para clasificar');
  expect(progress(player, divisions, 3).label).toBe('1 punto para Oro');
  expect(progress({ ...player, rating: 1040 }, divisions, 3)).toEqual({
    label: '80 puntos para Diamante',
    percent: 0,
  });
  expect(progress({ ...player, rating: 1201 }, divisions, 3).percent).toBe(100);
  expect(progress({ ...player, rating: -10 }, divisions, 3)).toEqual({
    label: '990 puntos para Plata',
    percent: 0,
  });
});

it('labels a league season by its Caracas start month, including an archived January', () => {
  expect(seasonTitle('2027-01-01T00:00:00-04:00')).toMatch(/Enero.*2027/i);
  expect(seasonTitle('2026-12')).toMatch(/Diciembre.*2026/i);
});
