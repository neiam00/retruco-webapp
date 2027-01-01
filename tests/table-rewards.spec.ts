import { test, expect } from '@playwright/test';
import { showTable, tableSnapshot } from './fixtures/table.js';

declare global {
  interface Window {
    playedEffects: number[];
  }
}
for (const mode of ['classic', '3d']) {
  test(
    mode + ' announces an open vuelta and split payments once, then honors mute on match victory',
    async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.addInitScript((mode) => {
        localStorage.setItem('retruco.table.mode', mode);
        window.playedEffects = [];
        const start = AudioBufferSourceNode.prototype.start;
        AudioBufferSourceNode.prototype.start = function (...args) {
          window.playedEffects.push(args[0] ?? this.context.currentTime);
          start.apply(this, args);
        };
      }, mode);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      const before = tableSnapshot(4, 1, false);
      before.state!.round = 0;
      before.state!.seats[3].plays = [];
      before.state!.turn = 3;
      const update = await showTable(page, before);
      // Use the same WebGL startup budget as the 3D action suite. Tracing
      // can delay the first canvas paint on a cold browser.
      if (mode === '3d')
        await expect(page.getByRole('application')).toBeVisible({ timeout: 15_000 });
      await page.getByText('En línea', { exact: true }).click();
      const effects = () => page.evaluate(() => window.playedEffects.length);
      expect(await effects()).toBe(0);
      const next = structuredClone(before);
      next.sequence++;
      const g = next.state!;
      g.revision++;
      g.turn = 0;
      g.round = 1;
      g.legal = [{ type: 'play', card: 1 }];
      g.seats[3].plays.push({
        present: true,
        concealed: false,
        burned: false,
        card: { suit: 'clubs', number: 7 },
      });
      update(next);
      const win = page.getByRole('status').filter({ hasText: '¡Tuya!' });
      await expect(win).toContainText('1.ª vuelta');
      await expect(win.getByRole('img', { name: '1 de espadas' })).toBeVisible();
      await expect.poll(effects).toBe(2);
      const [contact, stones] = await page.evaluate(() => window.playedEffects);
      expect(stones - contact).toBeGreaterThanOrEqual(0.09);
      const end = structuredClone(next);
      end.sequence++;
      const state = end.state!;
      state.revision++;
      state.phase = 'hand_over';
      state.handWinner = 0;
      state.legal = [];
      state.scores = [9, 7];
      state.payouts = [
        { kind: 'envido', team: 1, points: 2 },
        { kind: 'flor', team: 0, points: 3 },
        { kind: 'truco', team: 0, points: 3 },
      ];
      update(end);
      await expect(win).toHaveCount(0);
      const result = page.getByRole('region', { name: 'Resultado de la mano' });
      await expect(result).toContainText('¡Mano nuestra!');
      await expect(result).toContainText('+6');
      await expect(result).toContainText('Ellos · envido');
      await expect.poll(effects).toBe(3);
      const resumed = structuredClone(end);
      resumed.sequence++;
      resumed.state!.revision++;
      resumed.state!.scores[0] = 10;
      await update.disconnect(resumed);
      await expect(page.getByLabel('Marcador', { exact: true })).toContainText('10');
      await expect(page.getByText('En línea', { exact: true })).toBeVisible();
      await expect(result).toBeVisible();
      expect(await effects()).toBe(3);
      await page.getByRole('button', { name: 'Silenciar cartas' }).click();
      const match = structuredClone(resumed);
      match.sequence++;
      match.state!.revision++;
      match.state!.winner = 0;
      match.state!.phase = 'match_over';
      match.state!.scores = [24, 7];
      update(match);
      await expect(page.getByRole('heading', { name: '¡Ganamos nosotros!' })).toBeVisible();
      const again = page.getByRole('button', { name: 'Revancha', exact: true });
      await again.click({ trial: true });
      expect(await effects()).toBe(3);
      expect(
        await page
          .getByRole('region', { name: 'Resultado de la partida' })
          .evaluate((e) => e.getAnimations({ subtree: true }).length),
      ).toBe(0);
    },
  );
}
