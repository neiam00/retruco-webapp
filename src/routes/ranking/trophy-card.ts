import { artwork, trophyCanvas } from '#lib/trophy-canvas.js';
import { cardURL } from '#lib/cards.js';
import type { Leaderboard, Standing } from '#lib/protocol.js';
import { weeklyBadges } from './badges.js';
import { periodLabel } from './cup.js';

// Render the public score and achievements locally at print resolution. The
// caller's duel list, invitation codes and account identifiers stay off-card.
export async function trophyCard(
  player: Standing,
  board: Leaderboard,
  mode: string,
): Promise<Blob> {
  const badges = weeklyBadges(player);
  const [{ ctx, box, text, drawPortrait, png, gold, cream, mint }, cards] = await Promise.all([
    trophyCanvas(player.name),
    Promise.all(
      badges.map(async ({ card }) => {
        const src = cardURL(card);
        // The local deck is also shipped when a CDN can't grant canvas access.
        return artwork(src).catch(() => artwork(new URL(src, location.href).pathname));
      }),
    ),
  ]);
  text('Copa semanal', 540, 113, 62, cream);
  text(periodLabel(board) + '  ·  ' + mode, 540, 172, 31, mint, 890, 650);
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(540 + side * 170, 405);
    ctx.rotate(side * 0.32);
    const print = cards[side === -1 ? 2 : 0];
    ctx.beginPath();
    ctx.roundRect(-86, -133, 172, 266, 12);
    ctx.clip();
    ctx.drawImage(print, -86, -133, 172, 266);
    ctx.restore();
  }
  drawPortrait();
  text(player.name, 540, 632, 74, cream, 880, 950);
  text(
    player.rank ? 'Puesto ' + player.rank + ' de ' + board.total : 'Sin clasificar',
    540,
    706,
    40,
    gold,
  );
  box(78, 760, 924, 158, 22, '#061f19a6');
  const stats = [
    [player.wins, 'Victorias'],
    [player.winRate + '%', 'Efectividad'],
    [player.bestStreak ?? 0, 'Mejor racha'],
    [player.applause, 'Aplausos'],
  ] as const;
  stats.forEach(([n, label], i) => {
    const x = 194 + i * 231;
    if (i) box(x - 116, 800, 2, 78, 1, '#aacbb45e');
    text(String(n), x, 820, 60, cream, 200, 900);
    text(label, x, 877, 27, mint, 210, 700);
  });
  text('Insignias de la semana', 540, 973, 34, cream);
  badges.forEach(({ name, earned }, i) => {
    const x = 194 + i * 231;
    ctx.save();
    if (!earned) ctx.globalAlpha = 0.28;
    box(x - 54, 1016, 108, 164, 8, '#ffffff');
    ctx.drawImage(cards[i], x - 52, 1018, 104, 160);
    ctx.restore();
    text(name, x, 1215, 26, earned ? gold : '#9cb9ac', 220, 750);
  });
  text('retruco', 540, 1273, 34, cream, 300, 950);
  return png();
}
