// Rasterize the displayed badge, keeping transparent edges and leaving out
// invitation codes. The tag uses the same local font as the live preview.
export async function downloadCrest(id: string, tag: string) {
  const source = document.getElementById(id);
  if (!(source instanceof SVGSVGElement)) throw new Error('Missing crest');
  const svg = source.cloneNode(true) as SVGSVGElement;
  const size = 1024;
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.querySelector('text')?.remove();
  const image = new Image();
  image.src =
    'data:image/svg+xml;charset=utf-8,' +
    encodeURIComponent(new XMLSerializer().serializeToString(svg));
  const font = '1000 ' + (tag.length > 4 ? 16 : 18) + 'px "Nunito Variable"';
  await Promise.all([image.decode(), document.fonts.load(font)]);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');
  ctx.drawImage(image, 0, 0);
  ctx.scale(size / 112, size / 112);
  ctx.font = font + ', sans-serif';
  ctx.fillStyle = '#282418';
  ctx.textAlign = 'center';
  ctx.letterSpacing = '1px';
  ctx.fillText(tag, 56, 79.7, 77);
  const png = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('PNG unavailable'))),
      'image/png',
    ),
  );
  const link = document.createElement('a');
  const url = URL.createObjectURL(png);
  link.href = url;
  link.download = 'retruco-escudo-' + tag + '.png';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
