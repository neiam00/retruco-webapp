import * as THREE from 'three';
import { cardWidth, cardHeight } from './hand-fan.js';

// One transparent decal on the felt. It follows the same perspective as
// the winning card without changing the card's mesh, shadows or hit area.
export function trickGlow() {
  const canvas = document.createElement('canvas');
  canvas.width = 232;
  canvas.height = 292;
  const c = canvas.getContext('2d');
  if (!c) return;
  c.translate(116, 146);
  c.strokeStyle = '#ffb235';
  c.shadowColor = '#ffae28';
  c.shadowBlur = 19;
  c.lineWidth = 9;
  c.beginPath();
  c.roundRect(-63, -93, 126, 186, 10);
  c.stroke();
  c.shadowBlur = 0;
  c.strokeStyle = '#fff8ac';
  c.lineWidth = 4;
  c.stroke();
  for (const sign of [1, -1]) {
    c.save();
    c.scale(sign, sign);
    for (let j = -1; j <= 1; j++) {
      c.fillStyle = j ? '#ffbd43' : '#fff6a2';
      c.beginPath();
      c.moveTo(74, j * 26 - 6);
      c.lineTo(j ? 94 : 109, j * 39);
      c.lineTo(74, j * 26 + 6);
      c.fill();
      c.beginPath();
      c.moveTo(j * 23 - 5, 104);
      c.lineTo(j * 35, j ? 125 : 138);
      c.lineTo(j * 23 + 5, 104);
      c.fill();
    }
    c.restore();
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const flash = new THREE.Mesh(
    new THREE.PlaneGeometry(cardWidth + 0.115, cardHeight + 0.115),
    new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false }),
  );
  return flash;
}
