import { avatarURL } from '#lib/components/PlayerAvatar.svelte';
import cup from '#lib/effects/copa.svg?url';

export async function artwork(url: string) {
  const image = new Image();
  image.crossOrigin = 'anonymous';
  image.src = url;
  await image.decode();
  return image;
}

// Shared felt, gold border and portrait for local 4:5 trophy exports.
export async function trophyCanvas(name: string) {
  const [portrait, trophy] = await Promise.all([
    artwork(avatarURL(name, 400)),
    artwork(cup),
    document.fonts.load('800 42px "Nunito Variable"'),
  ]);
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1350;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');
  const gold = '#ffda86',
    cream = '#fff5da',
    mint = '#bfe5c7';
  function box(x: number, y: number, w: number, h: number, r: number, color: string, line = 0) {
    if (!ctx) return;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    if (line) {
      ctx.lineWidth = line;
      ctx.strokeStyle = color;
      ctx.stroke();
    } else {
      ctx.fillStyle = color;
      ctx.fill();
    }
  }
  function text(
    value: string,
    x: number,
    y: number,
    size: number,
    color: string,
    max = 860,
    weight = 800,
  ) {
    if (!ctx) return;
    ctx.font = weight + ' ' + size + 'px "Nunito Variable", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    while (ctx.measureText(value).width > max && size > 24) {
      ctx.font = weight + ' ' + --size + 'px "Nunito Variable", sans-serif';
    }
    ctx.fillStyle = color;
    ctx.fillText(value, x, y, max);
  }
  const felt = ctx.createRadialGradient(540, 372, 20, 540, 372, 960);
  felt.addColorStop(0, '#366c4e');
  felt.addColorStop(0.6, '#103e31');
  felt.addColorStop(1, '#082620');
  ctx.fillStyle = felt;
  ctx.fillRect(0, 0, 1080, 1350);
  ctx.save();
  ctx.translate(540, 360);
  const rays = ctx.createRadialGradient(0, 0, 100, 0, 0, 460);
  rays.addColorStop(0, '#ffda8650');
  rays.addColorStop(1, '#ffda8600');
  ctx.fillStyle = rays;
  for (let i = 0; i < 32; i++) {
    ctx.rotate(Math.PI / 16);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-20, -460);
    ctx.lineTo(20, -460);
    ctx.fill();
  }
  ctx.restore();
  box(26, 26, 1028, 1298, 46, gold, 5);
  box(40, 40, 1000, 1270, 33, '#e6d69988', 2);
  for (const x of [75, 1005]) {
    for (const y of [75, 1275]) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.PI / 4);
      box(-9, -9, 18, 18, 2, gold);
      ctx.restore();
    }
  }

  function drawPortrait() {
    if (!ctx) return;
    box(375, 218, 330, 330, 165, '#09291f');
    box(382, 225, 316, 316, 158, gold, 8);
    box(393, 236, 294, 294, 147, cream);
    ctx.drawImage(portrait, 420, 250, 240, 240);
    ctx.drawImage(trophy, 445, 464, 190, 118);
  }
  function png(): Promise<Blob> {
    return new Promise((resolve, reject) =>
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error('PNG unavailable'))),
        'image/png',
      ),
    );
  }
  return { ctx, box, text, drawPortrait, portrait, trophy, png, gold, cream, mint };
}
