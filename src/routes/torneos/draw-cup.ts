import { artwork, trophyCanvas } from '#lib/trophy-canvas.js';
import { avatarURL } from '#lib/components/PlayerAvatar.svelte';
import type { championCard } from './tournament.js';

export async function drawCup(card: NonNullable<ReturnType<typeof championCard>>) {
  const { ctx, box, text, drawPortrait, portrait, trophy, png, gold, cream, mint } =
    await trophyCanvas(card.name);
  text(
    'PRIMER LUGAR   ·   ' + card.size + (card.partner ? ' DUPLAS' : ' JUGADORES'),
    540,
    89,
    29,
    gold,
  );
  text(card.title, 540, 157, 64, cream, 900, 900);

  // Mirror the tournament banner's golden bracket around the portrait.
  for (const side of [1, -1]) {
    ctx.save();
    if (side === -1) {
      ctx.translate(1080, 0);
      ctx.scale(-1, 1);
    }
    ctx.lineWidth = 5;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#ffda8699';
    ctx.stroke(
      new Path2D('M120 258H212V334H120 M120 432H212V508H120 M212 296H296V470H212 M296 383H400'),
    );
    for (const y of [258, 334, 432, 508]) box(108, y - 12, 24, 24, 12, gold, 5);
    for (const y of [296, 470]) {
      ctx.save();
      ctx.translate(212, y);
      ctx.rotate(Math.PI / 4);
      box(-10, -10, 20, 20, 3, gold);
      ctx.restore();
    }
    box(282, 369, 28, 28, 14, gold);
    ctx.restore();
  }
  if (card.partner) {
    const partner = await artwork(avatarURL(card.partner, 400));
    for (const [x, image] of [
      [388, portrait],
      [692, partner],
    ] as const) {
      box(x - 146, 229, 292, 292, 146, '#09291f');
      box(x - 139, 236, 278, 278, 139, gold, 7);
      box(x - 129, 246, 258, 258, 129, cream);
      ctx.drawImage(image, x - 105, 260, 210, 210);
    }
    ctx.drawImage(trophy, 430, 455, 220, 137);
    text(card.name, 292, 653, 57, cream, 410, 950);
    text('y', 540, 653, 42, gold);
    text(card.partner, 788, 653, 57, cream, 410, 950);
  } else {
    drawPortrait();
    text(card.name, 540, 642, 78, cream, 894, 950);
  }
  text('Camino a la copa', 540, 768, 39, gold);
  for (const x of [82, 745]) box(x, 766, 253, 3, 1, '#ffda8677');
  const step = 384 / card.path.length;
  card.path.forEach(({ round, rival, rivalPartner, result }, i) => {
    const y = 820 + (i + 0.5) * step;
    const final = i === card.path.length - 1;
    box(78, y - step / 2 + 7, 924, step - 14, 22, final ? '#51482b' : '#061f19a6');
    if (final) box(78, y - step / 2 + 7, 924, step - 14, 22, gold, 3);
    text(round, 213, y, 28, final ? gold : mint, 212);
    if (rivalPartner) {
      text(rival, 526, y - 19, 30, cream, 393);
      text(rivalPartner, 526, y + 19, 30, cream, 393);
    } else text(rival || 'Sin rival', 526, y, 37, cream, 393);
    text(result, 858, y, result.length > 9 ? 30 : 45, gold, 235, 900);
  });
  text('retruco', 540, 1273, 34, cream, 300, 950);
  return png();
}
