import { createGuest } from './fixtures/session.js';
import { expect, test } from '@playwright/test';
import type { Snapshot } from '../src/lib/protocol.js';
import { showTable, tableSnapshot } from './fixtures/table.js';
import { classicTableState } from './fixtures/classic-table.js';

test.use({ storageState: classicTableState });

declare global {
  interface Window {
    cardAudio: {
      contexts: AudioContext[];
      starts: number;
      peak: number;
      cues: { attack: number; tail: number; offset: number }[];
      level?: GainNode;
    };
  }
}

function measureEffects() {
  window.cardAudio = { contexts: [], starts: 0, peak: 0, cues: [] };
  const NativeContext = window.AudioContext;
  window.AudioContext = class extends NativeContext {
    private analyser: AnalyserNode;
    constructor(options?: AudioContextOptions) {
      super(options);
      window.cardAudio.contexts.push(this);
      this.analyser = this.createAnalyser();
      this.analyser.fftSize = 256;
      const samples = new Float32Array(256);
      const measure = () => {
        this.analyser.getFloatTimeDomainData(samples);
        for (const sample of samples)
          window.cardAudio.peak = Math.max(window.cardAudio.peak, Math.abs(sample));
        if (this.state !== 'closed') requestAnimationFrame(measure);
      };
      requestAnimationFrame(measure);
    }
    createGain() {
      const gain = super.createGain();
      window.cardAudio.level = gain;
      gain.connect(this.analyser);
      return gain;
    }
    createBufferSource() {
      const source = super.createBufferSource();
      const start = source.start.bind(source);
      source.start = (...args) => {
        window.cardAudio.starts++;
        const offset = args[1] ?? 0;
        const buffer = source.buffer!;
        const data = buffer.getChannelData(0);
        const peak = (start: number, end: number) =>
          data
            .subarray((offset + start) * buffer.sampleRate, (offset + end) * buffer.sampleRate)
            .reduce((out, value) => Math.max(out, Math.abs(value)), 0);
        window.cardAudio.cues.push({ offset, attack: peak(0, 0.1), tail: peak(0.11, 0.2) });
        start(...args);
      };
      return source;
    }
  };
}

test('card effects play through Web Audio and mute independently of voice', async ({
  browser,
  baseURL,
}, testInfo) => {
  const contexts = await Promise.all(
    Array.from({ length: 2 }, () => browser.newContext({ ...testInfo.project.use, baseURL })),
  );
  const api = process.env.TEST_API_ORIGIN ?? 'http://127.0.0.1:8080';
  const headers = { Origin: baseURL! };
  try {
    for (const [index, context] of contexts.entries()) {
      await context.addInitScript(measureEffects);
      await createGuest(context.request, api, headers, `Sonidos ${index + 1}`);
    }
    const created = await contexts[0].request.post(`${api}/api/matches`, {
      headers,
      data: { private: true, config: { players: 2, target: 24, florRequired: false } },
    });
    expect(created.ok()).toBe(true);
    const { code } = await created.json();
    expect(
      (
        await contexts[1].request.post(`${api}/api/matches/${code}/join`, { headers, data: {} })
      ).ok(),
    ).toBe(true);
    const pages = await Promise.all(contexts.map((context) => context.newPage()));
    for (const page of pages) {
      await page.goto(`/mesa/${code}`);
      await expect(page.getByText('En línea', { exact: true })).toBeVisible();
      expect(await page.evaluate(() => window.cardAudio.contexts.length)).toBe(0);
      await page.getByText('En línea', { exact: true }).click();
      await expect
        .poll(() => page.evaluate(() => window.cardAudio.contexts[0]?.state))
        .toBe('running');
      expect(await page.evaluate(() => window.cardAudio.starts)).toBe(0);
    }
    for (const page of pages) {
      const cut = page.getByRole('button', { name: 'Partir el mazo', exact: true });
      if (await cut.isVisible()) {
        await cut.click();
        break;
      }
    }
    const dealt = 1 + 6 + 1; // The cut, six deliveries, then the vira.
    for (const page of pages) {
      await expect.poll(() => page.evaluate(() => window.cardAudio.starts)).toBe(dealt);
      await expect.poll(() => page.evaluate(() => window.cardAudio.peak)).toBeGreaterThan(0.005);
      await expect(page.locator('[data-card-flight]')).toHaveCount(0);
    }
    const observer = pages[0];
    await observer.getByRole('button', { name: 'Silenciar cartas', exact: true }).click();
    for (const page of pages) {
      const playable = page.locator('.hand-card:not(:disabled)');
      if (await playable.count()) {
        await playable.first().press('Enter');
        break;
      }
    }
    await expect(observer.locator('.played-card')).toHaveCount(1);
    expect(await observer.evaluate(() => window.cardAudio.starts)).toBe(dealt);
    await expect.poll(() => pages[1].evaluate(() => window.cardAudio.starts)).toBe(dealt + 1);
    const details = observer.getByRole('button', { name: 'Detalles de la partida', exact: true });
    if (await details.isVisible()) await details.click();
    await expect(
      observer.getByRole('button', { name: 'Entrar al audio', exact: true }),
    ).toBeVisible();
    const closeDetails = observer
      .locator('.match-details')
      .getByRole('button', { name: 'Cerrar detalles', exact: true });
    if (await closeDetails.isVisible()) await closeDetails.click();

    await observer.getByRole('button', { name: 'Activar sonidos de cartas', exact: true }).click();
    await observer.emulateMedia({ reducedMotion: 'reduce' });
    for (const page of pages) {
      const playable = page.locator('.hand-card:not(:disabled)');
      if (await playable.count()) {
        await playable.first().press('Enter');
        break;
      }
    }
    await expect(observer.locator('.played-card')).toHaveCount(2);
    // The second play also completes the first vuelta. Only its winner
    // hears scoring stones; an emparde leads to a mandatory stack.
    const after: Snapshot = await (
      await contexts[0].request.get(api + '/api/matches/' + code)
    ).json();
    const tookTrick = after.state!.turn === after.seat && !after.state!.mandatoryStack;
    await expect
      .poll(() => observer.evaluate(() => window.cardAudio.starts))
      .toBe(dealt + 1 + Number(tookTrick));
    await observer.getByRole('button', { name: 'Silenciar cartas', exact: true }).click();
    await observer.reload();
    await expect(
      observer.getByRole('button', { name: 'Activar sonidos de cartas', exact: true }),
    ).toHaveAttribute('aria-pressed', 'true');
    expect(await observer.evaluate(() => window.cardAudio.starts)).toBe(0);

    const settings = await contexts[0].newPage();
    await settings.goto('/configuracion');
    const enabled = settings.getByRole('checkbox', { name: /Sonidos al repartir y jugar/ });
    await expect(enabled).not.toBeChecked();
    const volume = settings.getByRole('slider', { name: /Volumen de efectos/ });
    const preview = settings.getByRole('button', { name: 'Probar sonido' });
    await expect(preview).toBeDisabled();
    await enabled.check();
    await volume.press('ArrowLeft');
    const quieter = await volume.inputValue();
    await preview.click();
    await expect.poll(() => settings.evaluate(() => window.cardAudio.peak)).toBeGreaterThan(0.005);
    await expect(
      observer.getByRole('button', { name: 'Silenciar cartas', exact: true }),
    ).toHaveAttribute('aria-pressed', 'false');
    await settings.reload();
    await expect(enabled).toBeChecked();
    await expect(volume).toHaveValue(quieter);
    await observer.bringToFront();
    await observer.getByText('En línea', { exact: true }).click();
    const gain = () => observer.evaluate(() => window.cardAudio.level!.gain.value);
    const previous = await gain();
    await volume.press('ArrowRight');
    await expect.poll(gain).toBeGreaterThan(previous);
    await observer.bringToFront();
    await observer.locator('a.brand').click();
    await expect
      .poll(() => observer.evaluate(() => window.cardAudio.contexts[0]?.state))
      .toBe('closed');
  } finally {
    await Promise.all(contexts.map((context) => context.close()));
  }
});

for (const mode of ['classic', '3d']) {
  test(`${mode} distinguishes fresh cantos without sounding history, signals or automatic replies`, async ({
    page,
  }) => {
    await page.addInitScript(measureEffects);
    await page.addInitScript((value) => localStorage.setItem('retruco.table.mode', value), mode);
    // Exercise both the local fallback and the actual decoded recording.
    if (mode === 'classic') await page.route('**/*.mp3', (route) => route.abort());
    const table = tableSnapshot(4, 2, false);
    const update = await showTable(page, table);
    if (mode === '3d')
      await expect(page.locator('[role="application"]:has(canvas)')).toHaveAttribute(
        'aria-hidden',
        'false',
        { timeout: 15000 },
      );
    else await expect(page.locator('.felt-table')).toBeVisible();
    await page.keyboard.press('k');
    await expect
      .poll(() => page.evaluate(() => window.cardAudio.contexts[0]?.state))
      .toBe('running');
    const sounds = () => page.evaluate(() => window.cardAudio.cues);
    expect(await sounds()).toEqual([]);
    const send = () => {
      table.sequence++;
      table.state!.revision++;
      update(structuredClone(table));
    };
    table.signals.push({ id: 5, seat: 2, kind: 'perico' });
    table.events!.push({
      id: 6,
      hand: 1,
      event: { type: 'respond', kind: 'decline', seat: 1, automatic: true },
    });
    send();
    const calls = [
      { type: 'call', kind: 'envido', seat: 1 },
      { type: 'respond', kind: 'decline', canto: 'envido', seat: 2 },
      { type: 'call', kind: 'flor', seat: 3 },
      { type: 'call', kind: 'truco', seat: 0, amount: 3 },
      { type: 'respond', kind: 'raise', canto: 'truco', seat: 1, amount: 6 },
      { type: 'respond', kind: 'accept', canto: 'truco', seat: 2 },
    ];
    for (const [i, event] of calls.entries()) {
      table.events!.push({ id: 7 + i, hand: 1, event });
      send();
      await expect.poll(sounds).toHaveLength(i + 1);
      send(); // The same history on a newer revision must stay silent.
    }
    const cues = await sounds();
    // Truco is a single knock. Retruco has a second, emphatic strike.
    const [, , , truco, retruco] = cues;
    expect(truco.attack).toBeGreaterThan(0.05);
    expect(truco.tail).toBeLessThan(truco.attack * 0.45);
    expect(retruco.tail).toBeGreaterThan(retruco.attack * 0.5);
    if (mode === '3d') expect(new Set(cues.map((cue) => cue.offset)).size).toBe(calls.length);
  });
}

test('only the player who can act hears the ten-second reminder, once', async ({ page }) => {
  await page.clock.install();
  await page.addInitScript(measureEffects);
  const table = tableSnapshot(2, 1, false);
  table.state!.legal = [{ type: 'play', card: 1 }];
  const update = await showTable(page, table);
  await page.getByText('En línea', { exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.cardAudio.contexts[0]?.state)).toBe('running');
  const sounds = () => page.evaluate(() => window.cardAudio.starts);
  for (const seat of [1, 0]) {
    table.sequence++;
    table.state!.revision++;
    table.state!.turn = seat;
    table.serverTime = new Date().toISOString();
    table.deadline = new Date(Date.now() + 11_500).toISOString();
    update(structuredClone(table));
    await expect(page.getByLabel('12 segundos restantes')).toBeVisible();
    await page.clock.runFor(3_000);
    expect(await sounds()).toBe(seat === 0 ? 1 : 0);
  }
});
