import { expect, test } from '@playwright/test';
import { showTable, tableSnapshot } from './fixtures/table.js';
import type { Command } from '../src/lib/protocol.js';
import { expectClearTableCards } from './table-layout.js';
import { classicTableState } from './fixtures/classic-table.js';

test.use({ storageState: classicTableState });

test('teammate signals are offered only in 2v2', async ({ page }) => {
  const snapshot = tableSnapshot(2, 0, false);
  const update = await showTable(page, snapshot);
  await expect(page.getByRole('button', { name: 'Hacer una seña', exact: true })).toHaveCount(0);
  await update(tableSnapshot(4, 0, false));
  await expect(page.getByRole('button', { name: 'Hacer una seña', exact: true })).toBeEnabled();
});

test('flor declarations require a valid ordinary flor and clear after it burns', async ({
  page,
}) => {
  const snapshot = tableSnapshot(4, 0, false);
  snapshot.state!.florValid = false;
  snapshot.state!.holding = { envido: 7, flor: 0, receta: false };
  snapshot.state!.legal = [{ type: 'play', card: 1 }];
  const sent: Command[] = [];
  const update = await showTable(page, snapshot, (command) => sent.push(command));
  await page.getByRole('button', { name: 'Decir…', exact: true }).click();
  for (const name of ['Flor', 'Presento flor', 'Flor flor', 'Con mi flor…', 'Con flor…'])
    await expect(page.getByRole('button', { name, exact: true })).toBeDisabled();
  await page.getByRole('button', { name: 'Sin declaración', exact: true }).click();
  const valid = structuredClone(snapshot);
  valid.state!.revision++;
  valid.state!.florValid = true;
  valid.state!.holding = { envido: 25, flor: 26, receta: false };
  valid.state!.hand.forEach((card, index) => (card.card = { suit: 'coins', number: index + 1 }));
  valid.state!.legal = [
    { type: 'play', card: 1 },
    { type: 'play', card: 1, declaration: 'flor' },
  ];
  await update(valid);
  await page.getByRole('button', { name: 'Decir…', exact: true }).click();
  await page.getByRole('button', { name: 'Flor', exact: true }).click();
  const burned = structuredClone(valid);
  burned.state!.revision++;
  burned.state!.florValid = false;
  burned.state!.legal = [{ type: 'play', card: 1 }];
  await update(burned);
  await expect(page.getByRole('button', { name: 'Decir…', exact: true })).toBeVisible();
  await page.locator('[data-hand-card="1"]').click();
  await expect.poll(() => sent).toEqual([{ type: 'play', card: 1, declaration: '' }]);
});

test('canto declarations follow server action contexts and clear a card declaration', async ({
  page,
}) => {
  const snapshot = tableSnapshot(4, 0, false);
  snapshot.state!.florValid = true;
  snapshot.state!.holding = { envido: 33, flor: 38, receta: false };
  snapshot.state!.legal = [{ type: 'play', card: 1, declaration: 'flor' }];
  const sent: Command[] = [];
  const update = await showTable(page, snapshot, (command) => sent.push(command));
  await page.getByRole('button', { name: 'Decir…', exact: true }).click();
  await page.getByRole('button', { name: 'Flor', exact: true }).click();
  const pending = structuredClone(snapshot);
  pending.state!.revision++;
  pending.state!.pending = { kind: 'truco', caller: 1, value: 3, previous: 1, terminal: false };
  pending.state!.legal = [
    { type: 'respond', kind: 'accept' },
    { type: 'respond', kind: 'accept', declaration: 'con_mi_flor' },
  ];
  await update(pending);
  await page.getByRole('button', { name: 'Decir…', exact: true }).click();
  for (const name of ['Flor', 'Presento flor', 'Flor flor', 'Con flor…'])
    await expect(page.getByRole('button', { name, exact: true })).toBeDisabled();
  await page.getByRole('button', { name: 'Con mi flor…', exact: true }).click();
  await page.getByRole('button', { name: 'Con mi flor, quiero', exact: true }).click();
  await expect
    .poll(() => sent)
    .toEqual([{ type: 'respond', kind: 'accept', declaration: 'con_mi_flor' }]);
});

test('card hover labels show suit and value without exposing backs or blocking plays', async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const snapshot = tableSnapshot(4, 0, false);
  snapshot.state!.legal = [{ type: 'play', card: 1 }];
  const sent: Command[] = [];
  const update = await showTable(page, snapshot, (command) => sent.push(command));
  const label = page.getByRole('tooltip');
  const usedCard = page.locator('[data-hand-card="0"] img');
  await usedCard.hover();
  await expect(label).toHaveText('1 de espadas');
  const cardBounds = (await usedCard.boundingBox())!;
  const labelBounds = (await label.boundingBox())!;
  expect(labelBounds.y).toBeGreaterThanOrEqual(cardBounds.y);
  expect(labelBounds.y).toBeLessThan(cardBounds.y + cardBounds.height);
  expect(labelBounds.x + labelBounds.width).toBeGreaterThan(cardBounds.x);
  expect(labelBounds.x).toBeLessThan(cardBounds.x + cardBounds.width);
  await page.mouse.click(cardBounds.x + cardBounds.width / 2, cardBounds.y + cardBounds.height / 2);
  expect(sent).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath('card-hover-label.png') });
  await page.locator('.vira img').hover();
  await expect(label).toHaveText('12 de copas');
  await page.locator('[data-deck] img').hover();
  await expect(label).toHaveCount(0);
  await page.locator('[data-hand-card="1"] img').hover();
  await expect(label).toHaveText('2 de espadas');
  await page.locator('[data-hand-card="1"]').click();
  await expect.poll(() => sent).toEqual([{ type: 'play', card: 1, declaration: '' }]);
  const otherTurn = structuredClone(snapshot);
  otherTurn.state!.revision++;
  otherTurn.state!.turn = 1;
  otherTurn.state!.legal = [];
  update(otherTurn);
  const unavailable = page.locator('[data-hand-card="2"]');
  await expect(unavailable).toBeDisabled();
  await unavailable.locator('img').hover();
  await expect(label).toHaveText('3 de espadas');
  const unavailableBounds = (await unavailable.boundingBox())!;
  await page.mouse.click(
    unavailableBounds.x + unavailableBounds.width / 2,
    unavailableBounds.y + unavailableBounds.height / 2,
  );
  expect(sent).toHaveLength(1);
});

test('card hover labels can be disabled and the preference survives reload', async ({ page }) => {
  await showTable(page, tableSnapshot(4, 0, false));
  const setting = page.getByRole('checkbox', {
    name: 'Mostrar valor y palo al pasar el cursor',
    exact: true,
  });
  await page.getByRole('button', { name: 'Detalles de la partida', exact: true }).click();
  await expect(setting).toBeChecked();
  await setting.uncheck();
  await page
    .getByRole('complementary', { name: 'Detalles de la partida' })
    .getByRole('button', { name: 'Cerrar detalles', exact: true })
    .click();
  await page.locator('.vira img').hover();
  await expect(page.getByRole('tooltip')).toHaveCount(0);
  await page.reload();
  await page.getByRole('button', { name: 'Detalles de la partida', exact: true }).click();
  await expect(setting).not.toBeChecked();
  await setting.check();
  await page
    .getByRole('complementary', { name: 'Detalles de la partida' })
    .getByRole('button', { name: 'Cerrar detalles', exact: true })
    .click();
  await page.locator('.vira img').hover();
  await expect(page.getByRole('tooltip')).toHaveText('12 de copas');
});

for (const scenario of [
  { width: 1512, height: 775, players: 4, teams: 1, spectator: false },
  { width: 1512, height: 775, players: 4, teams: 2, spectator: false },
  { width: 1280, height: 650, players: 2, teams: 1, spectator: false },
  { width: 390, height: 664, players: 4, teams: 1, spectator: false },
  { width: 390, height: 664, players: 4, teams: 2, spectator: false },
  { width: 844, height: 390, players: 4, teams: 1, spectator: false },
  { width: 390, height: 664, players: 4, teams: 1, spectator: true },
  { width: 1512, height: 775, players: 2, teams: 2, spectator: true },
]) {
  test(`privo keeps table scale at ${scenario.width}px with ${scenario.players} seats and ${scenario.teams} teams as ${scenario.spectator ? 'spectator' : 'player'}`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize(scenario);
    const playing = tableSnapshot(scenario.players, 0, scenario.spectator);
    playing.events = [];
    const game = playing.state!;
    game.round = 0;
    game.scores = scenario.teams === 2 ? [23, 23] : [13, 23];
    game.privando = scenario.teams === 2 ? [true, true] : [false, true];
    game.privoEnvido =
      scenario.teams === 2
        ? [
            { team: 0, value: 30 },
            { team: 1, value: 27 },
          ]
        : [{ team: 1, value: 27 }];
    game.hand = tableSnapshot(scenario.players, 0, false).state!.hand.map((held) => ({
      ...held,
      used: false,
    }));
    game.seats.forEach((seat) => {
      seat.plays = [];
      seat.remaining = 3;
    });
    game.holding = { envido: 6, flor: 0, receta: false };
    if (scenario.teams === 1) {
      game.pending = { kind: 'privo', caller: 1, value: 2, previous: 1, terminal: true };
      game.legal = scenario.spectator
        ? []
        : [
            { type: 'respond', kind: 'accept' },
            { type: 'respond', kind: 'decline' },
          ];
    }
    const cutting = structuredClone(playing);
    cutting.state!.phase = 'cutting';
    cutting.state!.pending = undefined;
    cutting.state!.privando = [false, false];
    cutting.state!.privoEnvido = [];
    cutting.state!.hand = [];
    cutting.state!.holding = undefined;
    cutting.state!.vira = undefined;
    cutting.state!.legal = scenario.spectator ? [] : [{ type: 'cut', cut: 20 }];
    const sent: Command[] = [];
    const update = await showTable(page, cutting, (command) => sent.push(command));
    await expect(page.locator('.table-status')).toContainText('Antes de repartir');
    await expect(page.getByRole('region', { name: 'Equipos privando', exact: true })).toHaveCount(
      0,
    );
    await page.evaluate(() => document.fonts.ready);
    const measure = () =>
      page.evaluate(() => {
        const table = document.querySelector('.felt-table')!.getBoundingClientRect();
        const avatar = document.querySelector('.seat-top .avatar')!.getBoundingClientRect();
        return [table.width, table.height, table.top, avatar.width];
      });
    const original = await measure();
    const accepted = structuredClone(playing);
    accepted.state!.pending = undefined;
    accepted.state!.legal = scenario.spectator ? [] : [{ type: 'play', card: 1 }];
    const results = structuredClone(accepted);
    results.state!.phase = 'hand_over';
    results.state!.legal = [];
    for (const [index, phase] of [playing, accepted, results, cutting].entries()) {
      phase.state!.revision = game.revision + index + 1;
      update(phase);
      if (phase.state!.phase === 'playing') {
        await expect(
          page.getByRole('region', { name: 'Equipos privando', exact: true }),
        ).toBeVisible();
      } else {
        await expect(page.locator('.table-status')).toContainText(
          phase.state!.phase === 'cutting' ? 'Antes de repartir' : 'La próxima ya viene.',
        );
      }
      await expect
        .poll(async () => {
          const current = await measure();
          return Math.max(...current.map((value, item) => Math.abs(value - original[item])));
        })
        .toBeLessThan(1);
      if (phase.state!.phase === 'playing') {
        const summary = page.getByRole('region', { name: 'Equipos privando', exact: true });
        await expect(summary).toBeVisible();
        await expect(summary).toContainText('27 de envido');
        await expect(page.locator('[data-hand-card="2"] img')).toBeInViewport({ ratio: 0.999 });
        await expect(page.locator('[data-card-flight]')).toHaveCount(0);
        if (index === 0 && scenario.teams === 1 && !scenario.spectator) {
          await page.getByRole('button', { name: 'Privo y Truco', exact: true }).click();
          await expect.poll(() => sent).toEqual([{ type: 'respond', kind: 'accept' }]);
        }
        await page.screenshot({ path: testInfo.outputPath(`privo-${index}.png`) });
      }
      expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(
        scenario.height,
      );
    }
  });
}

for (const viewport of [
  { width: 2048, height: 1048 },
  { width: 1280, height: 650 },
  { width: 390, height: 664 },
  { width: 844, height: 390 },
]) {
  for (const players of [2, 4]) {
    for (const spectator of [false, true]) {
      test(`phase changes keep the table size at ${viewport.width}px with ${players} seats as ${spectator ? 'spectator' : 'player'}`, async ({
        page,
      }, testInfo) => {
        await page.setViewportSize(viewport);
        const playing = tableSnapshot(players, 0, spectator);
        playing.state!.round = 0;
        playing.state!.hand = tableSnapshot(players, 0, false).state!.hand;
        playing.state!.holding = { envido: 6, flor: 0, receta: false };
        playing.state!.legal = spectator ? [] : [{ type: 'play', card: 1 }];
        const cutting = structuredClone(playing);
        cutting.state!.phase = 'cutting';
        cutting.state!.hand = [];
        cutting.state!.holding = undefined;
        cutting.state!.vira = undefined;
        cutting.state!.legal = spectator ? [] : [{ type: 'cut', cut: 20 }];
        const update = await showTable(page, cutting);
        await expect(page.locator('.table-status')).toContainText('Antes de repartir');
        await page.evaluate(() => document.fonts.ready);
        const measure = () =>
          page.evaluate(() => {
            const table = document.querySelector('.felt-table')!.getBoundingClientRect();
            const avatar = document.querySelector('.seat-top .avatar')!.getBoundingClientRect();
            return {
              width: table.width,
              height: table.height,
              top: table.top,
              avatar: avatar.width,
            };
          });
        const original = await measure();
        const results = structuredClone(playing);
        results.state!.phase = 'hand_over';
        const nextCut = structuredClone(cutting);
        nextCut.state!.handNumber++;
        for (const [index, phase] of [playing, results, nextCut].entries()) {
          phase.state!.revision = cutting.state!.revision + index + 1;
          update(phase);
          await expect(page.locator('.table-status')).toContainText(
            phase.state!.phase === 'playing'
              ? '1.ª vuelta'
              : phase.state!.phase === 'hand_over'
                ? 'La próxima ya viene.'
                : 'Antes de repartir',
          );
          await expect
            .poll(async () => {
              const current = await measure();
              return Math.max(
                ...Object.keys(original).map((key) =>
                  Math.abs(
                    current[key as keyof typeof current] - original[key as keyof typeof original],
                  ),
                ),
              );
            })
            .toBeLessThan(1);
          if (phase.state!.phase === 'playing') {
            await expect(page.locator('[data-hand-card="2"] img')).toBeVisible();
            const availableWidth = await page
              .locator('.table-viewport')
              .evaluate((element) => element.clientWidth);
            expect((await measure()).width).toBeGreaterThan(availableWidth * 0.95);
            await expectClearTableCards(page);
            if (viewport.width === 1280 && players === 2 && !spectator) {
              await page.setViewportSize({ width: 1280, height: 900 });
              await expect
                .poll(async () => (await measure()).avatar)
                .toBeGreaterThan(original.avatar + 0.5);
              await page.setViewportSize(viewport);
              await expect
                .poll(async () => Math.abs((await measure()).avatar - original.avatar))
                .toBeLessThan(0.5);
            }
            await page.screenshot({ path: testInfo.outputPath('playing-size.png') });
          }
          expect(
            await page.evaluate(() => document.documentElement.scrollHeight),
          ).toBeLessThanOrEqual(viewport.height);
        }
      });
    }
  }
}

for (const viewport of [
  { width: 393, height: 659 },
  { width: 1280, height: 800 },
  { width: 2498, height: 1524 },
]) {
  test(`canto replies and dialogs keep the table centered and stable at ${viewport.width}px`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize(viewport);
    const snapshot = tableSnapshot(4, 0, false);
    snapshot.state!.holding = { envido: 27, flor: 0, receta: false };
    snapshot.state!.privando = [true, false];
    snapshot.state!.privoEnvido = [{ team: 0, value: 27 }];
    snapshot.state!.legal = [
      { type: 'call', kind: 'truco', amount: 3 },
      { type: 'stack', card: 1, top: 2 },
      { type: 'burn', card: 1 },
    ];
    const update = await showTable(page, snapshot);
    await expect(page.getByRole('button', { name: 'Truco', exact: true })).toBeEnabled();
    const tableCard = page.locator('[data-play-seat="1"] img').first();
    const initial = (await tableCard.boundingBox())!;
    const geometry = () =>
      page.evaluate(() => {
        const table = document.querySelector('.felt-table')!.getBoundingClientRect();
        const hand = document.querySelector('.hand-area')!.getBoundingClientRect();
        const center = (box: DOMRect) => box.left + box.width / 2;
        return {
          tableCenter: center(table),
          handCenter: center(hand),
          width: table.width,
          height: table.height,
          top: table.top,
        };
      });
    const original = await geometry();
    expect(Math.abs(original.tableCenter - original.handCenter)).toBeLessThan(1);
    expect(Math.abs(original.tableCenter - viewport.width / 2)).toBeLessThan(1);
    const replying = structuredClone(snapshot);
    replying.state!.revision++;
    replying.state!.pending = { kind: 'truco', caller: 1, value: 3, previous: 1, terminal: false };
    replying.state!.legal = [
      { type: 'respond', kind: 'accept' },
      { type: 'respond', kind: 'decline' },
      { type: 'respond', kind: 'raise', amount: 6 },
    ];
    update(replying);
    await expect(page.getByRole('button', { name: 'Quiero', exact: true })).toBeEnabled();
    await expect
      .poll(async () => Math.abs((await tableCard.boundingBox())!.width - initial.width))
      .toBeLessThan(1);
    await page.getByRole('button', { name: 'Subir / otros', exact: true }).click();
    await expect(page.getByRole('dialog')).toBeInViewport({ ratio: 1 });
    await page.getByRole('button', { name: 'Cerrar', exact: true }).click();
    await expect
      .poll(async () => Math.abs((await tableCard.boundingBox())!.width - initial.width))
      .toBeLessThan(1);
    const viewportMetrics = await page.evaluate(() => ({
      width: innerWidth,
      documentWidth: document.documentElement.scrollWidth,
      scale: visualViewport?.scale ?? 1,
    }));
    expect(viewportMetrics.width).toBe(viewport.width);
    expect(viewportMetrics.documentWidth).toBeLessThanOrEqual(viewport.width);
    expect(viewportMetrics.scale).toBe(1);
    const tools = page.locator('.social-controls button');
    const boxes = await tools.evaluateAll((buttons) =>
      buttons.map((button) => {
        const box = button.getBoundingClientRect();
        return { x: box.x, y: box.y, width: box.width, height: box.height };
      }),
    );
    for (const [index, box] of boxes.entries()) {
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(Math.abs(box.x - boxes[0].x)).toBeLessThan(1);
      if (index) expect(box.y).toBeGreaterThanOrEqual(boxes[index - 1].y + boxes[index - 1].height);
    }
    await page.screenshot({ path: testInfo.outputPath('mobile-controls.png') });
    for (let dealer = 0; dealer < 4; dealer++) {
      const next = structuredClone(replying);
      next.state!.dealer = dealer;
      next.state!.revision += dealer + 1;
      next.events = [
        {
          id: 10 + dealer,
          hand: 1,
          event: { type: 'respond', seat: dealer, kind: 'raise', amount: 6, text: 'con_mi_flor' },
        },
      ];
      update(next);
      await expect(page.locator(`[data-seat="${dealer}"] .speech-bubble`)).toContainText(
        'Con mi flor',
      );
      await expect.poll(geometry).toEqual(original);
    }
    const finished = structuredClone(replying);
    finished.state!.phase = 'match_over';
    finished.state!.winner = 0;
    finished.state!.revision += 10;
    update(finished);
    await expect(page.locator('.table-status.results')).toBeVisible();
    await expect.poll(geometry).toEqual(original);
  });
}

test('Con mi flor blocks A ley until the declaration changes', async ({ page }) => {
  const snapshot = tableSnapshot(4, 0, false);
  snapshot.state!.round = 0;
  snapshot.state!.florValid = true;
  snapshot.state!.holding = { envido: 33, flor: 38, receta: false };
  snapshot.state!.legal = ['', 'con_mi_flor'].flatMap((declaration) => [
    { type: 'call', kind: 'truco', amount: 3, declaration },
    { type: 'call', kind: 'envido', declaration },
    { type: 'call', kind: 'ley_envido', declaration },
  ]);
  const sent: Command[] = [];
  await showTable(page, snapshot, (command) => sent.push(command));
  await page.getByRole('button', { name: 'Decir…', exact: true }).click();
  await page.getByRole('button', { name: 'Con mi flor…', exact: true }).click();
  await page.getByRole('button', { name: 'Más cantos', exact: true }).click();
  await expect(
    page.getByRole('button', { name: 'Con mi flor, a ley, envido', exact: true }),
  ).toBeDisabled();
  expect(sent).toEqual([]);
  await page.getByRole('button', { name: 'Cerrar', exact: true }).click();
  await page.getByRole('button', { name: 'Con mi flor…', exact: true }).click();
  await page.getByRole('button', { name: 'Sin declaración', exact: true }).click();
  await page.getByRole('button', { name: 'Más cantos', exact: true }).click();
  await page.getByRole('button', { name: 'A ley, envido', exact: true }).click();
  await expect.poll(() => sent).toEqual([{ type: 'call', kind: 'ley_envido', declaration: '' }]);
});

for (const variant of [
  { name: 'older server', declarations: ['', 'con_mi_flor'] },
  {
    name: 'current server',
    declarations: [''],
  },
]) {
  test(`Con mi flor keeps one A las flores no reply available from the ${variant.name}`, async ({
    page,
  }) => {
    const snapshot = tableSnapshot(4, 0, false);
    snapshot.state!.round = 0;
    snapshot.state!.florValid = true;
    snapshot.state!.holding = { envido: 33, flor: 38, receta: false };
    snapshot.state!.pending = { kind: 'envido', caller: 1, value: 2, previous: 1, terminal: false };
    snapshot.state!.legal = variant.declarations.map((declaration) => ({
      type: 'respond',
      kind: 'flowers_no',
      declaration,
    }));
    snapshot.state!.legal.push({ type: 'respond', kind: 'accept', declaration: 'con_mi_flor' });
    const sent: Command[] = [];
    await showTable(page, snapshot, (command) => sent.push(command));
    await page.getByRole('button', { name: 'Decir…', exact: true }).click();
    await page.getByRole('button', { name: 'Con mi flor…', exact: true }).click();
    const reply = page.getByRole('button', { name: 'A las flores no', exact: true });
    await expect(reply).toHaveCount(1);
    await expect(reply).toBeEnabled();
    await reply.click();
    await expect
      .poll(() => sent)
      .toEqual([{ type: 'respond', kind: 'flowers_no', declaration: '' }]);
  });
}

test('an incompatible update stops reconnecting and offers a working reload', async ({ page }) => {
  await page.clock.install();
  const snapshot = tableSnapshot(4, 0, false);
  snapshot.state!.version = 'future-version';
  let connections = 0;
  page.on('websocket', () => connections++);
  await showTable(page, snapshot);
  await expect(page.getByRole('alert')).toContainText('Actualiza la página');
  const reload = page.getByRole('button', { name: 'Actualizar juego', exact: true });
  await expect(reload).toBeVisible();
  await page.clock.fastForward(6500);
  expect(connections).toBe(1);
  snapshot.state!.version = '1';
  await reload.click();
  await expect(page.locator('.felt-table')).toBeVisible();
  await expect(reload).toHaveCount(0);
});

test('deployment notice survives downtime and clears after automatic reconnection', async ({
  page,
}, testInfo) => {
  await page.clock.install();
  const initial = tableSnapshot(4, 0, false);
  initial.state!.legal = [
    { type: 'play', card: 1 },
    { type: 'call', kind: 'truco', amount: 3 },
  ];
  const update = await showTable(page, initial);
  const card = page.locator('[data-hand-card="1"]');
  await expect(card).toBeEnabled();
  const paused = structuredClone(initial);
  paused.updating = true;
  paused.state!.legal = [];
  update(paused);
  const notice = page.getByRole('status').filter({ hasText: 'Estamos actualizando el juego.' });
  await expect(notice).toContainText('Te reconectaremos automáticamente');
  await expect(notice).toBeInViewport({ ratio: 1 });
  await expect(card).toBeDisabled();
  await expect(page.getByRole('status').filter({ hasText: 'Partida en pausa' })).toBeVisible();
  await expect(page.getByLabel(/segundos restantes/)).toHaveCount(0);
  await page.screenshot({ path: testInfo.outputPath('deployment-notice.png') });
  let unavailable = true;
  let attempts = 0;
  await page.routeWebSocket(
    (url) =>
      url.pathname.endsWith(`/api/matches/${initial.code}/ws`) &&
      url.searchParams.get('transport') === '2',
    async (socket) => {
      attempts++;
      if (unavailable) {
        socket.send(
          JSON.stringify({ type: 'error', status: 503, error: 'Deployment maintenance' }),
        );
        await socket.close();
      } else socket.send(JSON.stringify({ type: 'snapshot', data: paused }));
    },
  );
  await update.disconnect();
  await page.clock.fastForward(2500);
  await expect.poll(() => attempts).toBeGreaterThan(0);
  await expect(notice).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
  unavailable = false;
  paused.updating = false;
  paused.state!.legal = initial.state!.legal;
  await page.clock.fastForward(2500);
  await expect(notice).toHaveCount(0);
  await expect(card).toBeEnabled();
  await expect(page.locator('.felt-table')).toBeVisible();
});

test('card hover keeps its hit area still, even after repeated pointer sweeps', async ({
  page,
}, testInfo) => {
  test.skip(!!testInfo.project.use.isMobile, 'Touch devices do not have pointer hover.');
  await showTable(page, tableSnapshot(2, 0, false));
  const card = page.locator('[data-hand-card="1"]');
  await expect(card).toBeEnabled();
  await card.scrollIntoViewIfNeeded();
  const original = (await card.boundingBox())!;
  for (let sweep = 0; sweep < 12; sweep++) {
    await page.mouse.move(original.x + original.width / 2, original.y + original.height - 6);
    await page.mouse.move(original.x + original.width + 60, original.y + original.height + 12);
  }
  await page.mouse.move(original.x + original.width / 2, original.y + original.height - 6);
  await expect.poll(() => card.evaluate((element) => element.matches(':hover'))).toBe(true);
  await page.waitForTimeout(250);
  const hovered = (await card.boundingBox())!;
  expect(Math.abs(hovered.y - original.y)).toBeLessThan(1);
  expect(Math.abs(hovered.height - original.height)).toBeLessThan(1);
  await page.mouse.move(0, 0);
  await page.waitForTimeout(120);
  expect(await card.evaluate((element) => element.getAnimations({ subtree: true }).length)).toBe(0);

  const button = page.getByRole('button', { name: 'Decir…', exact: true });
  await button.hover();
  await page.mouse.move(0, 0);
  await page.waitForTimeout(120);
  expect(await button.evaluate((element) => element.getAnimations().length)).toBe(0);
});

test('a played card lands at the scaled tabletop card size and position', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 664 });
  const snapshot = tableSnapshot(4, 0, false);
  const update = await showTable(page, snapshot);
  await expect(page.locator('[data-hand-card="1"]')).toBeEnabled();
  const next = structuredClone(snapshot);
  const state = next.state!;
  state.revision++;
  state.turn = 1;
  state.hand[1].used = true;
  state.seats[0].remaining--;
  state.seats[0].plays.push({
    card: state.hand[1].card,
    present: true,
    burned: false,
    concealed: false,
  });
  next.events!.push({ id: 5, hand: 1, event: { type: 'play', seat: 0 } });
  update(next);
  const flight = page.locator('[data-card-flight="play"]');
  await expect(flight).toHaveCount(1);
  const difference = await flight.evaluate(async (card) => {
    const animation = card.getAnimations()[0];
    animation.pause();
    animation.currentTime = Number(animation.effect!.getTiming().duration) - 1;
    const targetCard = document.querySelector('[data-play-seat="0"][data-play-round="1"] img')!;
    await Promise.all(targetCard.getAnimations().map((flip) => flip.finished));
    const bounds = card.getBoundingClientRect();
    const target = targetCard.getBoundingClientRect();
    const difference = Math.max(
      Math.abs(bounds.width - target.width),
      Math.abs(bounds.height - target.height),
      Math.abs(bounds.left - target.left),
      Math.abs(bounds.top - target.top),
    );
    animation.finish();
    return difference;
  });
  expect(difference).toBeLessThan(2);
});

test('a qualified envido shows who said A ley, including after reconnect', async ({ page }) => {
  const snapshot = tableSnapshot(4, 0, false);
  snapshot.events = [{ id: 1, hand: 1, event: { type: 'play', seat: 3, text: 'a_ley' } }];
  snapshot.cantoHistory = structuredClone(snapshot.events);
  const update = await showTable(page, snapshot);
  await expect(page.locator('[data-seat="3"] .speech-bubble')).toHaveText('A ley');

  const wager = structuredClone(snapshot);
  wager.sequence++;
  wager.state!.revision++;
  wager.state!.pending = { kind: 'ley_envido', caller: 0, value: 2, previous: 1, terminal: false };
  const call = {
    id: 2,
    hand: 1,
    event: { type: 'call', seat: 2, kind: 'ley_envido', mode: 'con_ley' },
  };
  wager.events!.push(call);
  wager.cantoHistory!.push(call);
  update(wager);
  const origin = page.getByText('CPU 3 dijo «A ley»', { exact: false });
  await expect(origin).toBeVisible();
  await expect(page.locator('.turn-message strong')).toHaveText('Con ley, envido');

  wager.events = [call];
  update(wager);
  await update.disconnect();
  await page.reload();
  await expect(origin).toBeVisible();

  const resolved = structuredClone(wager);
  resolved.sequence++;
  resolved.state!.revision++;
  resolved.state!.pending = undefined;
  update(resolved);
  await expect(origin).toHaveCount(0);
});

for (const type of ['play', 'stack', 'burn']) {
  test(`${type} clears only that player's canto bubble and preserves history`, async ({ page }) => {
    const snapshot = tableSnapshot(4, 0, false);
    snapshot.cantoHistory = structuredClone(snapshot.events);
    const update = await showTable(page, snapshot);
    const bubble = page.locator('[data-seat="1"] .speech-bubble');
    await expect(bubble).toHaveText('No quiero');
    const next = structuredClone(snapshot);
    next.state!.revision++;
    next.sequence++;
    next.events!.push({ id: 5, hand: 1, event: { type, seat: 1 } });
    update(next);
    await expect(bubble).toHaveCount(0);
    await expect(page.locator('[data-seat="2"] .speech-bubble')).toHaveText('No quiero');
    await expect(page.locator('.canto-history')).toContainText('No quiero');
  });
}

test('the last legal envido raise stays reachable after clearing the amount', async ({ page }) => {
  const snapshot = tableSnapshot(2, 0, false);
  snapshot.config.target = 12;
  snapshot.state!.pending = { kind: 'envido', caller: 1, value: 11, previous: 9, terminal: false };
  const raise = { type: 'respond', kind: 'raise', amount: 1 };
  snapshot.state!.legal = [
    { type: 'respond', kind: 'accept' },
    { type: 'respond', kind: 'decline' },
    raise,
  ];
  const sent: Command[] = [];
  await showTable(page, snapshot, (command) => sent.push(command));
  const open = page.getByRole('button', { name: 'Subir / otros', exact: true });
  await expect(open).toBeVisible();
  await open.click();
  const amount = page.getByLabel('Piedras para subir');
  await expect(amount).toHaveValue('1');
  await expect(amount).toHaveAttribute('max', '1');
  await amount.fill('');
  await page.keyboard.press('Escape');
  await open.click();
  await page.getByRole('button', { name: 'Quiero y 1 piedra más', exact: true }).click();
  await expect.poll(() => sent).toEqual([raise]);
});

test('a canto prefix cannot be played as a card declaration', async ({ page }) => {
  const snapshot = tableSnapshot(4, 0, false);
  snapshot.state!.florValid = true;
  snapshot.state!.legal = [
    { type: 'play', card: 1 },
    { type: 'call', kind: 'truco', declaration: 'con_mi_flor' },
  ];
  const sent: Command[] = [];
  await showTable(page, snapshot, (command) => sent.push(command));
  await page.getByRole('button', { name: 'Decir…', exact: true }).click();
  await page.getByRole('button', { name: 'Con mi flor…', exact: true }).click();
  await page.locator('[data-hand-card="1"]').click();
  await expect(page.getByRole('alert')).toContainText('declaración');
  expect(sent).toEqual([]);
});

test('secondary raises remain reachable and send the selected command', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const snapshot = tableSnapshot(4, 0, false);
  snapshot.state!.pending = { kind: 'truco', caller: 1, value: 3, previous: 1, terminal: false };
  snapshot.state!.legal = [
    { type: 'respond', kind: 'accept' },
    { type: 'respond', kind: 'decline' },
    { type: 'respond', kind: 'raise', amount: 6 },
  ];
  const sent: Command[] = [];
  await showTable(page, snapshot, (command) => sent.push(command));
  await page.getByRole('button', { name: 'Subir / otros', exact: true }).click();
  await page.getByRole('button', { name: 'Quiero y retruco', exact: true }).click();
  await expect.poll(() => sent).toEqual([{ type: 'respond', kind: 'raise', amount: 6 }]);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button', { name: 'Detalles de la partida', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Historial de cantos' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('region', { name: 'Historial de cantos' })).toHaveCount(0);
});

for (const [mode, spoken] of [
  ['con_ley', 'Con ley'],
  ['sin_ley', 'Sin ley'],
]) {
  test(`ley replies show only the responder's eligible wording: ${spoken}`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    const snapshot = tableSnapshot(4, 0, false);
    snapshot.state!.pending = {
      kind: 'ley_envido',
      caller: 1,
      value: 2,
      previous: 1,
      terminal: false,
    };
    snapshot.state!.legal = [
      { type: 'respond', kind: 'accept', mode },
      { type: 'respond', kind: 'decline', mode },
    ];
    await showTable(page, snapshot);
    for (const reply of ['quiero', 'no quiero']) {
      await expect(
        page.getByRole('button', { name: `${spoken}, ${reply}`, exact: true }),
      ).toBeInViewport({ ratio: 1 });
    }
    const other = mode === 'sin_ley' ? 'Con ley' : 'Sin ley';
    await expect(page.getByRole('button', { name: `${other}, quiero`, exact: true })).toHaveCount(
      0,
    );
  });
}

for (const viewport of [
  { width: 320, height: 568 },
  { width: 390, height: 664 },
  { width: 568, height: 320 },
  { width: 844, height: 390 },
  { width: 768, height: 1024 },
  { width: 1024, height: 768 },
  { width: 1194, height: 400 },
  { width: 1280, height: 650 },
  { width: 1440, height: 900 },
]) {
  test(`table, hand and replies fit within ${viewport.width}×${viewport.height}`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize(viewport);
    const snapshot = tableSnapshot(4, 0, false);
    snapshot.state!.pending = { kind: 'truco', caller: 1, value: 3, previous: 1, terminal: false };
    snapshot.state!.legal = [
      { type: 'respond', kind: 'accept' },
      { type: 'respond', kind: 'decline' },
      ...[6, 100].map((amount) => ({ type: 'respond', kind: 'raise', amount })),
      { type: 'call', kind: 'envido' },
      { type: 'call', kind: 'ley_envido' },
    ];
    const update = await showTable(page, snapshot);
    await expect(page.getByRole('button', { name: 'Quiero', exact: true })).toBeVisible();
    await expect
      .poll(() =>
        page.evaluate(() => {
          const selectors = ['.table-area', '.hand-cards', '.canto-actions', '.social-controls'];
          return selectors.filter((selector) => {
            const box = document.querySelector(selector)!.getBoundingClientRect();
            return (
              box.top < 0 ||
              box.left < 0 ||
              box.right > innerWidth + 1 ||
              box.bottom > innerHeight + 1
            );
          });
        }),
      )
      .toEqual([]);
    await expect(page.getByRole('button', { name: 'Quiero', exact: true })).toBeInViewport({
      ratio: 1,
    });
    await expect(page.getByRole('button', { name: 'No quiero', exact: true })).toBeInViewport({
      ratio: 1,
    });
    await expectClearTableCards(page);
    expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(
      viewport.height,
    );
    await page.screenshot({ path: testInfo.outputPath('viewport.png') });
    const playing = structuredClone(snapshot);
    playing.state!.pending = undefined;
    playing.state!.revision++;
    playing.state!.legal = [
      { type: 'call', kind: 'truco', amount: 3 },
      { type: 'stack', card: 1, top: 2 },
      { type: 'burn', card: 1 },
    ];
    update(playing);
    await page.getByRole('button', { name: 'Jugar pegado', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Jugar las dos', exact: true })).toBeInViewport({
      ratio: 1,
    });
    await expect(page.getByRole('button', { name: 'Truco', exact: true })).toBeInViewport({
      ratio: 1,
    });
    await expectClearTableCards(page);
  });
}

for (const viewport of [
  { width: 568, height: 320 },
  { width: 844, height: 390 },
  { width: 1194, height: 400 },
]) {
  test(`chat and details stay reachable at ${viewport.width}×${viewport.height}`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await showTable(page, tableSnapshot(4, 0, false));
    await page.getByRole('button', { name: 'Abrir chat', exact: true }).click();
    await expect(page.locator('.chat-panel')).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole('button', { name: 'Enviar mensaje', exact: true })).toBeInViewport({
      ratio: 1,
    });
    await page.getByRole('button', { name: 'Detalles de la partida', exact: true }).click();
    await expect(page.locator('.match-details')).toBeInViewport({ ratio: 1 });
    expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(
      viewport.height,
    );
  });
}

for (const viewport of [
  { width: 1132, height: 786 },
  { width: 390, height: 664 },
  { width: 568, height: 320 },
]) {
  for (const players of [2, 4]) {
    test(`cutting controls stay inside their panel at ${viewport.width}px with ${players} seats`, async ({
      page,
    }, testInfo) => {
      await page.setViewportSize(viewport);
      const snapshot = tableSnapshot(players, 0, false);
      snapshot.state!.phase = 'cutting';
      snapshot.state!.hand = [];
      snapshot.state!.vira = undefined;
      snapshot.state!.seats.forEach((seat) => (seat.plays = []));
      snapshot.state!.legal = Array.from({ length: 39 }, (_, index) => ({
        type: 'cut',
        cut: index + 1,
      }));
      const sent: Command[] = [];
      await showTable(page, snapshot, (command) => sent.push(command));
      const panel = page.locator('.table-status');
      const input = page.getByRole('spinbutton', { name: 'Punto de corte (1–39)' });
      const submit = page.getByRole('button', { name: 'Partir el mazo', exact: true });
      await expect(submit).toBeEnabled();
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({ path: testInfo.outputPath('cutting-panel.png') });
      await expect(panel).toBeInViewport({ ratio: 1 });
      const bounds = (await panel.boundingBox())!;
      for (const control of [input, submit]) {
        // WebKit rounds native number-input intersections by a fraction of a pixel.
        await expect(control).toBeInViewport({ ratio: 0.999 });
        const box = (await control.boundingBox())!;
        expect(box.x).toBeGreaterThanOrEqual(bounds.x);
        expect(box.y).toBeGreaterThanOrEqual(bounds.y);
        expect(box.x + box.width).toBeLessThanOrEqual(bounds.x + bounds.width);
        expect(box.y + box.height).toBeLessThanOrEqual(bounds.y + bounds.height);
      }
      const description = (await panel
        .getByText('Elige dónde cortar las 40 cartas.')
        .boundingBox())!;
      expect((await input.boundingBox())!.y).toBeGreaterThan(description.y + description.height);
      expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(
        viewport.height,
      );
      await input.fill('13');
      await submit.click();
      await expect.poll(() => sent).toEqual([{ type: 'cut', cut: 13 }]);
    });
  }
}

test('landscape cutting and spectator controls fit without page scrolling', async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 568, height: 320 });
  const snapshot = tableSnapshot(4, 0, false);
  snapshot.state!.phase = 'cutting';
  snapshot.state!.legal = [{ type: 'cut', cut: 20 }];
  const update = await showTable(page, snapshot);
  await expect(page.getByRole('button', { name: 'Partir el mazo', exact: true })).toBeInViewport({
    ratio: 1,
  });
  const spectator = tableSnapshot(4, 0, true);
  spectator.state!.revision++;
  update(spectator);
  await expect(page.locator('.spectator-bar')).toBeInViewport({ ratio: 1 });
  await expect(page.locator('.table-viewport')).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(320);
  await page.screenshot({ path: testInfo.outputPath('spectator-landscape.png') });
});

test('a fresh canto identifies its caller once and leaves the raised wager and reply controls visible', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const table = tableSnapshot(4, 0, false);
  const sent: Command[] = [];
  const update = await showTable(page, table, (c) => sent.push(c));
  const call = page.getByRole('status').filter({ hasText: 'CPU 1 Quiero y retruco' });
  await expect(page.getByLabel('Marcador', { exact: true })).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: 'No quiero' })).toHaveCount(0);

  const raised = structuredClone(table);
  raised.state!.revision++;
  raised.sequence++;
  raised.state!.pending = { kind: 'truco', caller: 1, value: 6, previous: 3, terminal: false };
  raised.state!.legal = [
    { type: 'respond', kind: 'accept' },
    { type: 'respond', kind: 'decline' },
    { type: 'respond', kind: 'raise', amount: 9 },
  ];
  raised.events!.push({
    id: 5,
    hand: 1,
    event: { type: 'respond', seat: 1, canto: 'truco', kind: 'raise', amount: 6 },
  });
  update(raised);
  await expect(call).toBeVisible();
  const badge = (await call.boundingBox())!;
  const scoreBox = (await page.getByLabel('Marcador', { exact: true }).boundingBox())!;
  const wager = (await page.getByText('Retruco', { exact: true }).first().boundingBox())!;
  expect(scoreBox.y + scoreBox.height).toBeLessThan(badge.y);
  expect(badge.y + badge.height).toBeLessThan(wager.y);
  const yes = page.getByRole('button', { name: 'Quiero', exact: true });
  await yes.click({ trial: true });
  await expect(call).toHaveCount(0);

  const score = structuredClone(raised);
  score.state!.revision++;
  score.sequence++;
  score.state!.scores[0] = 7;
  update(score);
  await expect(page.getByLabel('Marcador', { exact: true })).toContainText('7');
  await expect(call).toHaveCount(0);
  await expect(page.getByLabel('Mesa de truco', { exact: true })).toContainText(
    /Retruco\s*6 piedras/,
  );
  await yes.click();
  await expect.poll(() => sent).toEqual([{ type: 'respond', kind: 'accept' }]);
});

test('card selection instructions leave the declaration control inside the hand on a small phone', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const table = tableSnapshot(4, 0, false);
  table.state!.holding = { envido: 32, flor: 0, receta: false };
  table.state!.legal = [
    { type: 'stack', card: 1, top: 2 },
    { type: 'burn', card: 1 },
  ];
  await showTable(page, table);
  const hand = page.getByRole('region', { name: 'Tu mano', exact: true });
  const say = hand.getByRole('button', { name: 'Decir…', exact: true });
  for (const mode of ['Jugar pegado', 'Quemar carta']) {
    await hand.getByRole('button', { name: mode, exact: true }).click();
    const help = (await hand.getByRole('status').boundingBox())!;
    const control = (await say.boundingBox())!;
    const panel = (await hand.boundingBox())!;
    expect(help.x + help.width).toBeLessThanOrEqual(control.x);
    expect(control.x + control.width).toBeLessThanOrEqual(panel.x + panel.width);
    await say.click();
    await expect(page.getByRole('dialog', { name: '¿Qué vas a decir?' })).toBeVisible();
    await page.keyboard.press('Escape');
  }
});
