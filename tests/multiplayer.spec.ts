import { expect, test } from '@playwright/test';
import { expectClearResults, expectClearTableCards } from './table-layout.js';
import { classicTableState } from './fixtures/classic-table.js';

test.use({ storageState: classicTableState });

test('four players surround the central cards and can choose a declaration', async ({
  browser,
  baseURL,
}, testInfo) => {
  const contexts = await Promise.all(
    Array.from({ length: 4 }, () =>
      browser.newContext({ viewport: testInfo.project.use.viewport }),
    ),
  );
  try {
    const api = process.env.TEST_API_ORIGIN ?? 'http://127.0.0.1:8080';
    const headers = { Origin: baseURL! };
    for (const [index, context] of contexts.entries()) {
      const response = await context.request.post(`${api}/api/guest`, {
        headers,
        data: { name: ['Ana', 'Beto', 'Carla', 'Diego'][index] },
      });
      await expect(response).toBeOK();
    }
    const created = await contexts[0].request.post(`${api}/api/matches`, {
      headers,
      data: { private: true, config: { players: 4, target: 24, florRequired: true } },
    });
    expect(created.ok()).toBe(true);
    const { code } = await created.json();
    for (const context of contexts.slice(1)) {
      const joined = await context.request.post(`${api}/api/matches/${code}/join`, {
        headers,
        data: {},
      });
      expect(joined.ok()).toBe(true);
    }
    const pages = await Promise.all(contexts.map((context) => context.newPage()));
    await Promise.all(pages.map((page) => page.goto(`/mesa/${code}`)));
    await Promise.all(
      pages.map((page) => expect(page.getByText('En línea', { exact: true })).toBeVisible()),
    );
    for (const page of pages) {
      const cut = page.getByRole('button', { name: 'Partir el mazo', exact: true });
      if (await cut.isVisible()) {
        await cut.click();
        break;
      }
    }
    await expect(pages[0].locator('.hand-card')).toHaveCount(3);
    for (let move = 0; move < 2; move++) {
      await expect
        .poll(async () => {
          for (const [index, page] of pages.entries()) {
            if (await page.locator('.hand-card:not(:disabled)').count()) return index;
          }
          return -1;
        })
        .not.toBe(-1);
      for (const page of pages) {
        const playable = page.locator('.hand-card:not(:disabled)');
        if (await playable.count()) {
          await playable.first().click();
          await expect(pages[0].locator('.played-card')).toHaveCount(move + 1);
          break;
        }
      }
    }
    for (const playerPage of pages) {
      await expectClearTableCards(playerPage);
    }
    const page = pages[0];
    for (const position of ['top', 'left', 'right']) {
      await expect(page.locator(`.seat-${position}`)).toBeVisible();
    }
    await page.getByRole('button', { name: 'Decir…', exact: true }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.getByRole('button', { name: 'Sin declaración', exact: true }).click();
    await expect(page.getByRole('dialog')).not.toBeVisible();
    await expect(page.getByRole('button', { name: 'Decir…', exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await expect
      .poll(() =>
        page
          .locator('.card-image')
          .evaluateAll((images) =>
            images.every(
              (image) =>
                image instanceof HTMLImageElement && image.complete && image.naturalWidth > 0,
            ),
          ),
      )
      .toBe(true);
    await page.screenshot({
      path: `output/playwright/four-player-${testInfo.project.name}.png`,
      fullPage: true,
    });
  } finally {
    await Promise.all(contexts.map((context) => context.close()));
  }
});

test('two guests can play, chat, reconnect and forfeit a private match', async ({
  browser,
}, testInfo) => {
  const firstContext = await browser.newContext({ viewport: testInfo.project.use.viewport });
  const secondContext = await browser.newContext({ viewport: testInfo.project.use.viewport });
  const spectatorContext = await browser.newContext({ viewport: testInfo.project.use.viewport });
  const first = await firstContext.newPage();
  const second = await secondContext.newPage();
  const spectator = await spectatorContext.newPage();

  try {
    await first.goto('/');
    await first.getByLabel('Tu nombre en la mesa').fill('Prueba Ana');
    await first.getByRole('button', { name: '1 vs 1', exact: true }).click();
    await first.getByRole('button', { name: '12', exact: true }).click();
    await first.getByText('Opciones de mesa', { exact: true }).click();
    await first.getByRole('button', { name: 'Cambiar', exact: true }).click();
    await first.getByRole('button', { name: 'Crear una mesa', exact: true }).click();
    await expect(first).toHaveURL(/\/mesa\/[A-Z]{4}-[0-9]{4}$/);
    await expect(first.getByText('Falta 1 para repartir.')).toBeVisible();

    const tableURL = first.url();
    await second.goto(tableURL);
    await second.getByLabel('Tu nombre', { exact: true }).fill('Prueba Beto');
    await second.getByRole('button', { name: 'Elegir mi puesto' }).click();
    await second.getByRole('button', { name: 'Elegir puesto 2, equipo 2' }).click();
    await expect(second.getByText('En línea', { exact: true })).toBeVisible();
    await expect(first.getByText('Mano 1', { exact: true })).toBeAttached();

    const cutButton = { name: 'Partir el mazo', exact: true };
    const cutter = (await first.getByRole('button', cutButton).isVisible()) ? first : second;
    await cutter.getByLabel('Punto de corte (1–39)').fill('19');
    await cutter.getByRole('button', cutButton).click();
    await expect(first.locator('.hand-card')).toHaveCount(3);
    await expect(first.locator('.scoreboard > div > span')).toHaveText(['Nosotros', 'Ellos']);
    await expect(second.locator('.scoreboard > div > span')).toHaveText(['Ellos', 'Nosotros']);
    await expect(first.locator('.seat-top .identity')).toContainText('Ellos');
    await expect(second.locator('.seat-bottom .identity')).toContainText('Nosotros');
    await spectator.goto(tableURL);
    await spectator.getByLabel('Tu nombre', { exact: true }).fill('Prueba Observador');
    await spectator.getByRole('button', { name: 'Entrar a mirar', exact: true }).click();
    await expect(spectator.locator('.scoreboard > div > span')).toHaveText([
      'Equipo 1',
      'Equipo 2',
    ]);
    await spectator
      .locator('.spectator-bar')
      .getByRole('button', { name: 'Prueba Beto', exact: true })
      .click();
    await expect(spectator.locator('.seat-top .identity')).toContainText('Equipo 1');
    await expect(spectator.locator('.scoreboard > div > span')).toHaveText([
      'Equipo 1',
      'Equipo 2',
    ]);
    const moreCalls = { name: 'Más cantos', exact: true };
    await expect
      .poll(
        async () =>
          (await first.getByRole('button', moreCalls).isVisible()) ||
          (await second.getByRole('button', moreCalls).isVisible()),
      )
      .toBe(true);
    const caller = (await first.getByRole('button', moreCalls).isVisible()) ? first : second;
    const responder = caller === first ? second : first;
    await caller.getByRole('button', moreCalls).click();
    await caller
      .getByRole('dialog')
      .getByRole('button', { name: 'A ley, envido', exact: true })
      .click();
    // The randomly dealt responder may hold an ordinary flor.
    const accept = responder.getByRole('button', { name: /^(Sin|Con) ley, quiero$/ });
    await expect(accept).toBeVisible();
    const reply = await accept.innerText();
    await accept.click();
    await expect(first.getByLabel('Valores de envido')).not.toBeVisible();
    await caller.getByRole('button', { name: 'Truco', exact: true }).click();
    const history = first.getByRole('region', {
      name: 'Historial de cantos',
      exact: true,
      includeHidden: true,
    });
    const firstHandHistory = history.getByRole('region', {
      name: 'Cantos de la mano 1',
      exact: true,
      includeHidden: true,
    });
    const callingTeam = caller === first ? 1 : 2;
    await expect(firstHandHistory.getByRole('listitem', { includeHidden: true }).nth(0)).toHaveText(
      `${callingTeam === 1 ? 'Nosotros' : 'Ellos'} A ley, envido`,
    );
    await expect(firstHandHistory.getByRole('listitem', { includeHidden: true }).nth(1)).toHaveText(
      `${callingTeam === 1 ? 'Ellos' : 'Nosotros'} ${reply}`,
    );
    await expect(firstHandHistory.getByRole('listitem', { includeHidden: true }).nth(2)).toHaveText(
      `${callingTeam === 1 ? 'Nosotros' : 'Ellos'} Truco`,
    );
    await expect(
      spectator
        .getByRole('region', { name: 'Cantos de la mano 1', exact: true, includeHidden: true })
        .getByRole('listitem', { includeHidden: true })
        .nth(2),
    ).toHaveText(`Equipo ${callingTeam} Truco`);
    await expect(responder.locator('.table-status')).toContainText('Responde: Nosotros');
    await expect(caller.locator('.table-status')).toContainText('Responde: Ellos');
    await expect(spectator.locator('.table-status')).toContainText(
      `Responde: Equipo ${3 - callingTeam}`,
    );
    await expect(responder.locator('.canto-actions button')).toHaveText([
      'Quiero',
      'No quiero',
      'Subir / otros',
    ]);
    await responder.getByRole('button', { name: 'Subir / otros', exact: true }).click();
    await expect(
      responder.getByRole('dialog').getByRole('button', { name: 'Quiero y vale 9', exact: true }),
    ).toHaveCount(0);
    for (const name of ['Quiero y retruco', 'Quiero y vale partida']) {
      await expect(
        responder.getByRole('dialog').getByRole('button', { name, exact: true }),
      ).toBeVisible();
    }
    await responder.keyboard.press('Escape');
    await responder.screenshot({
      path: `output/playwright/truco-replies-${testInfo.project.name}.png`,
      fullPage: true,
    });
    await responder.getByRole('button', { name: 'Subir / otros', exact: true }).click();
    await responder.getByRole('button', { name: 'Quiero y retruco', exact: true }).click();
    await caller.getByRole('button', { name: 'Subir / otros', exact: true }).click();
    await expect(
      caller.getByRole('button', { name: 'Quiero y vale 9', exact: true }),
    ).toBeVisible();
    await caller.keyboard.press('Escape');
    await caller.getByRole('button', { name: 'Quiero', exact: true }).click();
    expect(await first.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await expect(first.getByRole('button', { name: 'Abrir chat', exact: true })).toBeVisible();
    await expect
      .poll(() =>
        first
          .locator('.card-image')
          .evaluateAll((images) =>
            images.every(
              (image) =>
                image instanceof HTMLImageElement && image.complete && image.naturalWidth > 0,
            ),
          ),
      )
      .toBe(true);
    await first.screenshot({
      path: `output/playwright/table-${testInfo.project.name}.png`,
      fullPage: true,
    });

    for (let move = 0; move < 6; move++) {
      const handFinished = first.getByRole('heading', { name: 'La próxima ya viene.' });
      if (await handFinished.isVisible()) break;

      const turn = async () => {
        if (await handFinished.isVisible()) return 'finished';
        if (await first.locator('.hand-card:not(:disabled)').count()) return 'first';
        if (await second.locator('.hand-card:not(:disabled)').count()) return 'second';
        return 'waiting';
      };
      await expect.poll(turn).not.toBe('waiting');
      const player = await turn();
      if (player === 'finished') break;

      const active = player === 'first' ? first : second;
      const usedBefore = await active.locator('.hand-card.used').count();
      const available = active.locator('.hand-card:not(:disabled)');
      const playBoth = active.getByRole('button', { name: 'Jugar las dos', exact: true });

      if (await playBoth.isVisible()) {
        await available.nth(0).click();
        await available.nth(1).click();
        await playBoth.click();
      } else {
        if (move === 0) {
          await active.getByRole('button', { name: 'Decir…', exact: true }).click();
          await expect(
            active.getByRole('dialog').getByRole('button', { name: 'A ley', exact: true }),
          ).toBeEnabled();
          await active
            .getByRole('dialog')
            .getByRole('button', { name: 'A ley', exact: true })
            .click();
          await available.first().press('Enter');
          const other = active === first ? second : first;
          await expect(other.locator('.canto-history')).toContainText('A ley');
          await expect(other.locator('.seat-top .speech-bubble')).toHaveText('A ley');
        } else {
          await available.first().click();
        }
      }
      await expect
        .poll(() => active.locator('.hand-card.used').count())
        .toBeGreaterThan(usedBefore);
      await expectClearTableCards(first);
      await expectClearTableCards(second);
      if (move === 2) {
        await first.getByRole('button', { name: 'Decir…', exact: true }).click();
        await expect(
          first.getByRole('dialog').getByRole('button', { name: 'A ley', exact: true }),
        ).toBeDisabled();
        await first.keyboard.press('Escape');
        await first.screenshot({
          path: `output/playwright/played-cards-${testInfo.project.name}.png`,
          fullPage: true,
        });
        if (testInfo.project.name === 'mobile') {
          await first.setViewportSize({ width: 320, height: 568 });
          await expectClearTableCards(first);
          await first.screenshot({
            path: 'output/playwright/played-cards-small-mobile.png',
            fullPage: true,
          });
          await first.setViewportSize(testInfo.project.use.viewport!);
        }
      }
    }
    await expect(first.getByRole('heading', { name: 'La próxima ya viene.' })).toBeVisible();
    await expect(first.getByLabel('Valores de envido')).toContainText('Prueba Ana');
    await expect(first.getByLabel('Valores de envido')).toContainText('Prueba Beto');
    await expectClearResults(first);

    await first.getByRole('button', { name: 'Abrir chat', exact: true }).click();
    await second.getByRole('button', { name: 'Abrir chat', exact: true }).click();
    await first.getByLabel('Mensaje', { exact: true }).fill('¡Buenas manos!');
    await first.getByRole('button', { name: 'Enviar mensaje' }).click();
    await expect(second.getByText('¡Buenas manos!', { exact: true })).toBeVisible();

    await second.reload();
    await expect(second.getByText('En línea', { exact: true })).toBeVisible();
    await second.getByRole('button', { name: 'Abrir chat', exact: true }).click();
    await expect(second.getByText('¡Buenas manos!', { exact: true })).toBeVisible();

    await first.getByRole('button', { name: 'Cerrar chat', exact: true }).click();
    await second.getByRole('button', { name: 'Cerrar chat', exact: true }).click();
    await expect(first.locator('.table-meta')).toContainText('Mano 2', { timeout: 10000 });
    for (const page of [first, second]) {
      const cut = page.getByRole('button', { name: 'Partir el mazo', exact: true });
      if (await cut.isVisible()) {
        await cut.click();
        break;
      }
    }
    await expect(first.locator('.table-status')).toContainText('1.ª vuelta');
    const secondCaller = (await first
      .getByRole('button', { name: 'Truco', exact: true })
      .isVisible())
      ? first
      : second;
    await secondCaller.getByRole('button', { name: 'Truco', exact: true }).click();
    await expect(
      history.getByRole('region', {
        name: 'Cantos de la mano 2',
        exact: true,
        includeHidden: true,
      }),
    ).toContainText('Truco');
    await expect(firstHandHistory).toContainText(reply);
    await second.reload();
    await expect(
      second.getByRole('region', { name: 'Cantos de la mano 1', exact: true, includeHidden: true }),
    ).toContainText(reply);
    await expect(
      second.getByRole('region', { name: 'Cantos de la mano 2', exact: true, includeHidden: true }),
    ).toContainText('Truco');
    expect(await first.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await first.screenshot({
      path: `output/playwright/canto-history-${testInfo.project.name}.png`,
      fullPage: true,
    });
    await first.getByRole('button', { name: 'Salir de la mesa', exact: true }).click();
    await first
      .getByRole('dialog')
      .getByRole('button', { name: 'Salir de la mesa', exact: true })
      .click();
    await expect(second.getByRole('heading', { name: '¡Ganamos nosotros!' })).toBeVisible();
    await expect(spectator.getByRole('heading', { name: '¡Ganó el equipo 2!' })).toBeVisible();
    await expectClearResults(second);
    await second.screenshot({
      path: `output/playwright/match-over-${testInfo.project.name}.png`,
      fullPage: true,
    });
  } finally {
    await firstContext.close();
    await secondContext.close();
    await spectatorContext.close();
  }
});

test('lobby and rule book fit the viewport and the account dialog is accessible', async ({
  page,
}, testInfo) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Retruco', exact: true, level: 1 })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  await page.screenshot({
    path: `output/playwright/lobby-${testInfo.project.name}.png`,
    fullPage: true,
  });

  await page.getByRole('button', { name: 'Crea una cuenta', exact: true }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByLabel('Usuario', { exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).not.toBeVisible();

  await page.goto('/reglas');
  await expect(page.getByRole('heading', { name: 'Así se juega en esta mesa.' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
});
