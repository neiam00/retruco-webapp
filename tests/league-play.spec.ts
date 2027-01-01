import { expect, test } from '@playwright/test';
import type { Replay, ReplayFrame } from '../src/lib/protocol.js';

const start: ReplayFrame = {
  hand: 1,
  phase: 'cutting',
  mano: 0,
  turn: 1,
  round: 0,
  scores: [0, 0],
  winner: -1,
  handWinner: -1,
  plays: [],
  events: [],
  payouts: [],
  trucoValue: 1,
};
const replay: Replay = {
  code: 'VIRA-9876',
  roomCode: 'CASA-4321',
  gameNumber: 2,
  config: { players: 2, target: 12, florRequired: true },
  ranked: true,
  seat: 0,
  seats: [{ name: 'ana' }, { name: 'pablo' }],
  updatedAt: '2026-10-04T15:00:00Z',
  frames: [
    start,
    {
      ...start,
      phase: 'hand_over',
      handWinner: 1,
      scores: [0, 1],
      plays: [{ seat: 1, round: 0, burned: true }],
      events: [{ type: 'burn', seat: 1 }],
      payouts: [{ kind: 'truco', team: 1, points: 1 }],
    },
    { ...start, hand: 2, scores: [0, 1] },
    {
      ...start,
      hand: 2,
      scores: [12, 1],
      phase: 'match_over',
      winner: 0,
      events: [{ type: 'respond', seat: 1, kind: 'decline', canto: 'truco' }],
      payouts: [{ kind: 'truco', team: 0, points: 12 }],
    },
  ],
};

test('a rematch replay navigates hands, scrubs and stops on the actual final score', async ({
  page,
}) => {
  await page.route('**/api/replays/VIRA-9876', (r) => r.fulfill({ json: replay }));
  await page.goto('/repeticiones?c=VIRA-9876');
  await expect(page.getByRole('heading', { name: /CASA-4321/ })).toBeVisible();
  const player = page.getByRole('region', { name: 'Reproductor de la partida' });
  await player.getByRole('button', { name: 'Jugada siguiente' }).click();
  await expect(player.getByRole('img', { name: 'Quemada', exact: true })).toBeVisible();
  await player.getByRole('button', { name: 'Mano siguiente' }).click();
  await expect(player.getByText('Jugada 3 / 4')).toBeVisible();
  await player.getByRole('button', { name: 'Reproducir', exact: true }).click();
  await expect(player.getByText('¡Ganamos nosotros!')).toBeVisible();
  await expect(player.getByRole('button', { name: 'Volver a reproducir' })).toBeVisible();
  const slider = player.getByRole('slider');
  await slider.press('Home');
  await expect(slider).toHaveValue('0');
  await expect(player.getByText('Jugada 1 / 4')).toBeVisible();
  await expect(player.getByRole('button', { name: 'Jugada anterior' })).toBeDisabled();
});

test('only the selected seasonal edition is claimed, worn and removed', async ({ page }) => {
  const commands: unknown[] = [];
  let equipped = false;
  await page.route('**/api/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === '/api/rewards') {
      if (request.method() === 'POST') {
        const action = request.postDataJSON();
        commands.push(action);
        equipped = action.action === 'equip';
      }
      return route.fulfill({
        json: {
          current: '2026-12',
          placements: 3,
          progress: [
            { players: 2, games: 2, scoredWins: 1 },
            { players: 4, games: 3, scoredWins: 0 },
          ],
          seasons: [
            { season: '2026-12', tier: 0, claimedTier: 0, equipped: false },
            { season: '2026-11', tier: 6, claimedTier: commands.length ? 6 : 0, equipped },
          ],
        },
      });
    }
    if (path === '/api/session')
      return route.fulfill({ json: { id: 'me', name: 'ana', registered: true } });
    return route.fulfill({ status: 503, json: {} });
  });
  await page.goto('/liga?premios=1');
  await expect(page.getByText('Por desbloquear')).toBeVisible();
  const champion = page.getByRole('article').filter({ hasText: 'Corona de campeón' });
  await champion.getByRole('button', { name: 'Reclamar y usar' }).click();
  await expect(champion.getByText(/En uso/)).toBeVisible();
  await page.reload();
  await champion.getByRole('button', { name: 'Quitar conjunto' }).click();
  await expect(champion.getByRole('button', { name: 'Equipar' })).toBeVisible();
  expect(commands).toEqual([
    { action: 'equip', season: '2026-11' },
    { action: 'unequip', season: '2026-11' },
  ]);
});

test('league search keeps the selected doubles format and cancels only its own ticket', async ({
  page,
}) => {
  const calls: unknown[] = [];
  let search = false;
  await page.route('**/api/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === '/api/league')
      return route.fulfill({
        json: {
          players: 4,
          start: '2026-12-01T04:00:00Z',
          end: '2027-01-01T04:00:00Z',
          placements: 3,
          total: 0,
          divisions: [
            { name: 'Bronce', minimum: 0 },
            { name: 'Plata', minimum: 980 },
          ],
          self: { name: 'pablo', games: 0, rating: 1000, rank: 0, wins: 0, division: '' },
          leaders: [],
          recent: [],
        },
      });
    if (path === '/api/matchmaking') {
      if (request.method() === 'POST') {
        const command = request.postDataJSON();
        calls.push(command);
        search = command.action === 'join';
      }
      const serverNow = new Date().toISOString();
      return route.fulfill({
        json: {
          status: search ? 'searching' : 'idle',
          players: 4,
          serverNow,
          ...(search ? { ticket: 'own-queue', since: serverNow } : {}),
          waiting: search ? 1 : 0,
          radius: 80,
        },
      });
    }
    return route.fulfill({ status: 503, json: {} });
  });
  await page.goto('/liga?players=4');
  await page.getByRole('button', { name: 'Buscar partida', exact: true }).click();
  await expect(page.getByText('Buscando · 2 vs 2')).toBeVisible();
  await page.getByRole('button', { name: 'Salir de la cola' }).click();
  await expect(page.getByRole('button', { name: 'Buscar partida', exact: true })).toBeEnabled();
  expect(calls).toEqual([
    { action: 'join', players: 4 },
    { action: 'cancel', players: 4, ticket: 'own-queue' },
  ]);
});
