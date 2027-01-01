import * as THREE from 'three';
import { asset } from '$app/paths';
import { seatYaw } from './camera.js';
import { packSize, type Packet } from './deck-motion.js';
import { deckLayerSpacing } from './table-layout.js';
import { pendantHeight } from './lighting.js';
import type { Card, Emblem } from '#lib/protocol.js';
import { artURL } from '#lib/season-art.js';
import { cardHeight, cardThickness, cardWidth, feltHeight } from './hand-fan.js';

const suits = ['coins', 'cups', 'spades', 'clubs'];
const numbers = [1, 2, 3, 4, 5, 6, 7, 10, 11, 12];
const backTile = 40;
const cornerRadius = 0.0063;
// Slightly different edge tones break up the white block of paper.
// Depth is measured from the top so the top print stays fixed on a draw.
const paperEdges = [0xffffff, 0xd8c9b6, 0xf2ebdd, 0xc9b8a7, 0xebe0d1].map(
  (tone) => new THREE.Color(tone),
);
const segmentsPerCorner = 3;

export interface TableCard {
  object: THREE.Mesh<THREE.BufferGeometry, THREE.MeshLambertMaterial>;
  face(card?: Card): void;
}

function tileUV(uv: number[], index: number, u: number, v: number) {
  uv.push(
    ((index % 8) + (4 + u * 248) / 256) / 8,
    (5 - Math.floor(index / 8) + (4 + v * 376) / 384) / 6,
  );
}

// Cut horizontal strips through the rounded outline. The rows let the
// ungripped end bow without separating the edge from either printed face.
const rightEdge: { x: number; y: number; nx: number; ny: number }[] = [];
for (let step = -segmentsPerCorner; step <= segmentsPerCorner; step++) {
  const angle = (step * Math.PI) / (2 * segmentsPerCorner);
  const nx = Math.cos(angle),
    ny = Math.sin(angle);
  const x = cardWidth / 2 - cornerRadius * (1 - nx);
  if (step === 0) {
    for (let i = -4; i <= 4; i++)
      rightEdge.push({ x, y: (i * (cardHeight / 2 - cornerRadius)) / 4, nx, ny });
  } else {
    const y = Math.sign(step) * (cardHeight / 2 - cornerRadius) + ny * cornerRadius;
    rightEdge.push({ x, y, nx, ny });
  }
}
const outline = [
  ...rightEdge,
  ...rightEdge
    .slice()
    .reverse()
    .map(({ x, y, nx, ny }) => ({ x: -x, y, nx: -nx, ny })),
];

function tileGeometry(index: number) {
  const positions: number[] = [];
  const normals: number[] = [];
  const uv: number[] = [];
  const indices: number[] = [];
  const bend: number[] = [];
  const slope: number[] = [];
  function vertex(x: number, y: number, z: number, nx: number, ny: number, nz: number) {
    positions.push(x, y, z);
    normals.push(nx, ny, nz);
    // Relative shape key, pinned behind the pinch. At full load the free
    // tip deflects six millimetres, with the normals following the curve.
    const t = Math.max(0, y / cardHeight + 0.18) / 0.68;
    bend.push(0, 0, 0.006 * t * t);
    slope.push(0, (-nz * 0.012 * t) / (cardHeight * 0.68), 0);
  }
  for (const direction of [1, -1]) {
    for (const [i, row] of rightEdge.entries()) {
      const here = positions.length / 3;
      for (const side of [-1, 1]) {
        const x = row.x * side;
        vertex(x, row.y, direction === 1 ? 0 : -cardThickness, 0, 0, direction);
        tileUV(
          uv,
          direction === 1 ? index : backTile,
          0.5 + (direction * x) / cardWidth,
          0.5 + row.y / cardHeight,
        );
      }
      if (i === 0) continue;
      if (direction === 1) indices.push(here - 2, here - 1, here + 1, here - 2, here + 1, here);
      else indices.push(here - 2, here + 1, here - 1, here - 2, here, here + 1);
    }
  }
  const edgeStart = positions.length / 3;
  for (const [i, { x, y, nx, ny }] of outline.entries()) {
    vertex(x, y, 0, nx, ny, 0);
    vertex(x, y, -cardThickness, nx, ny, 0);
    // The last atlas tile contains unprinted paper for the cut edge.
    tileUV(uv, 47, 0.5, 0.5);
    tileUV(uv, 47, 0.5, 0.5);
    const current = edgeStart + i * 2;
    const next = edgeStart + ((i + 1) % outline.length) * 2;
    indices.push(current, current + 1, next + 1, current, next + 1, next);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.morphTargetsRelative = true;
  geometry.morphAttributes.position = [new THREE.Float32BufferAttribute(bend, 3)];
  geometry.morphAttributes.normal = [new THREE.Float32BufferAttribute(slope, 3)];
  geometry.setIndex(indices);
  return geometry;
}

export async function loadCardTexture(emblem?: Emblem) {
  const atlas: THREE.Texture = await new THREE.TextureLoader().loadAsync(
    asset('table3d/cards.webp'),
  );
  if (!emblem || !(atlas.image instanceof HTMLImageElement)) return atlas;
  // Personalize only the shared back tile, before generating mipmaps. All
  // forty cards must remain indistinguishable while face down.
  try {
    const back = new Image();
    back.src = artURL(emblem, true);
    await back.decode();
    const sheet = document.createElement('canvas');
    sheet.width = atlas.image.width;
    sheet.height = atlas.image.height;
    const ctx = sheet.getContext('2d');
    if (!ctx) return atlas;
    ctx.drawImage(atlas.image, 0, 0);
    const x = (backTile % 8) * 256;
    const y = Math.floor(backTile / 8) * 384;
    ctx.fillStyle = '#ffefd2';
    ctx.fillRect(x, y, 256, 384);
    ctx.drawImage(back, x + 4, y + 4, 248, 376);
    atlas.image = sheet;
  } catch {
    // A missing cosmetic never prevents a player from joining their table.
  }
  return atlas;
}

// Project each paper from the pendant onto the felt. A rounded distance
// field softens and fades the shadow as the card rises, even without
// hardware shadow maps. One instanced draw covers every played card.
function cardShadows() {
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
    uniforms: {
      lamp: { value: pendantHeight },
      felt: { value: feltHeight },
      halfSize: { value: new THREE.Vector2(cardWidth / 2, cardHeight / 2) },
      radius: { value: cornerRadius },
    },
    vertexShader: `
      uniform float lamp, felt;
      varying vec2 paper, cloth;
      varying float gap;
      void main() {
        vec3 card = (instanceMatrix * vec4(position, 1.0)).xyz;
        gap = max(0.0, card.y - felt);
        paper = position.xy;
        cloth = card.xz * (lamp - felt) / max(0.3, lamp - card.y) + vec2(0.0015, 0.002);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(cloth.x, felt + 0.00014, cloth.y, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec2 halfSize;
      uniform float radius;
      varying vec2 paper, cloth;
      varying float gap;
      void main() {
        if (max(abs(cloth.x), abs(cloth.y)) > 0.60) discard;
        vec2 q = abs(paper) - halfSize + radius;
        float d = length(max(q, 0.0)) + min(max(q.x,q.y), 0.0) - radius;
        float soft = min(0.034, 0.0048 + gap * 0.27);
        float broad = 1.0 - smoothstep(-soft, soft, d);
        float contact = 1.0 - smoothstep(-0.002, 0.002, d);
        float alpha = 0.32 * broad * exp(-gap*9.0) + 0.34 * contact * exp(-gap*180.0);
        gl_FragColor = vec4(0.048, 0.042, 0.083, alpha);
      }
    `,
  });
  const shadows = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(cardWidth + 0.072, cardHeight + 0.072),
    material,
    4 * 3 + 3,
  );
  shadows.frustumCulled = false;
  return shadows;
}

// Average the printed colours in the same sRGB space used to rasterise
// the SVGs. Linear-light downsampling lets bare paper wash out narrow
// black rules and coloured blades at the far edge of the table.
function preparePrints(atlas: THREE.Texture, low: boolean) {
  if (
    typeof HTMLImageElement === 'undefined' ||
    !(atlas.image instanceof HTMLImageElement || atlas.image instanceof HTMLCanvasElement)
  )
    return;
  const levels: HTMLCanvasElement[] = [];
  let source: HTMLImageElement | HTMLCanvasElement = atlas.image;
  // The largest level already exists as an image. Both image and canvas
  // are regular WebGL texture sources.
  for (let level = 1; level <= 4; level++) {
    const paper = document.createElement('canvas');
    paper.width = source.width / 2;
    paper.height = source.height / 2;
    const context = paper.getContext('2d');
    if (!context) return;
    context.drawImage(source, 0, 0, paper.width, paper.height);
    if (level === 2) {
      // Give narrow strokes a second light pass at the 62px print size.
      // White stock stays white and the ink never changes registration.
      context.globalCompositeOperation = 'multiply';
      context.globalAlpha = 0.53;
      context.drawImage(source, 0, 0, paper.width, paper.height);
    }
    levels.push(paper);
    source = paper;
  }
  if (low) atlas.image = levels[0];
  // Three's type lists only canvases, but WebGL accepts both image
  // sources. Reuse the full image instead of copying another 18 MiB.
  atlas.mipmaps = (low ? levels : [atlas.image, ...levels]) as THREE.Texture['mipmaps'];
  atlas.generateMipmaps = false;
}

export class TableCards {
  private readonly geometry = new Map<number, THREE.BufferGeometry>();
  private readonly material: THREE.MeshLambertMaterial;
  readonly shadows = cardShadows();
  readonly stock: THREE.InstancedMesh;
  private readonly sheet: THREE.Mesh;
  private readonly stockShadows = [new THREE.Matrix4(), new THREE.Matrix4()];
  private shadowCount = 0;

  constructor(
    private readonly atlas: THREE.Texture,
    low: boolean,
  ) {
    preparePrints(atlas, low);
    atlas.colorSpace = THREE.SRGBColorSpace;
    atlas.anisotropy = low ? 4 : 8;
    atlas.minFilter = THREE.LinearMipmapLinearFilter;
    // Bounced room light brightens the stock and ink together, especially on
    // the hand-facing side where the pendant contributes very little.
    this.material = new THREE.MeshLambertMaterial({
      map: atlas,
      color: new THREE.Color().setScalar(0.37),
      emissiveMap: atlas,
      emissive: 0xfff9ee,
      emissiveIntensity: 0.56,
    });
    this.sheet = new THREE.Mesh(this.tile(backTile), this.material);
    this.stock = new THREE.InstancedMesh(this.sheet.geometry, this.material, packSize);
    this.stock.frustumCulled = false;
    this.stock.receiveShadow = true;
    // Allocate the full set of bend weights before reducing the live count.
    this.stock.setMorphAt(0, this.sheet);
    this.stock.count = 0;
  }

  // All forty backs share one draw call. A cut only changes the two
  // packet transforms. During the riffle each leaf springs off separately.
  setStock(packets: Packet[], players: number) {
    const { stock, sheet } = this;
    let index = 0;
    this.shadowCount = 0;
    for (const [i, p] of packets.entries()) {
      const yaw = seatYaw(p.seat, players);
      const c = Math.cos(yaw),
        s = Math.sin(yaw);
      sheet.position.set(p.x * c + p.z * s, p.y, p.z * c - p.x * s);
      sheet.rotation.set(p.pitch, yaw + p.angle, 0, 'YXZ');
      sheet.morphTargetInfluences![0] = p.bend ?? 0;
      for (let j = 0; j < p.count; j++) {
        if (j) sheet.translateZ(deckLayerSpacing);
        sheet.updateMatrix();
        stock.setColorAt(index, paperEdges[(p.count - 1 - j) % paperEdges.length]);
        stock.setMatrixAt(index, sheet.matrix);
        stock.setMorphAt(index, sheet);
        if (j === 0 && (i === 0 || i === packets.length / 2)) {
          this.stockShadows[this.shadowCount++].copy(sheet.matrix);
        }
        index++;
      }
    }
    stock.count = index;
    stock.boundingSphere = null;
    stock.instanceMatrix.needsUpdate = true;
    stock.morphTexture!.needsUpdate = true;
    if (stock.instanceColor) stock.instanceColor.needsUpdate = true;
  }

  private tile(index: number) {
    let geometry = this.geometry.get(index);
    if (!geometry) {
      geometry = tileGeometry(index);
      this.geometry.set(index, geometry);
    }
    return geometry;
  }

  make(card?: Card): TableCard {
    const object = new THREE.Mesh(this.tile(backTile), this.material);
    object.receiveShadow = true;
    const setFace = (card?: Card) => {
      const suit = card ? suits.indexOf(card.suit) : -1;
      const rank = card ? numbers.indexOf(card.number) : -1;
      object.geometry = this.tile(suit >= 0 && rank >= 0 ? suit * numbers.length + rank : backTile);
    };
    setFace(card);
    return { object, face: setFace };
  }

  updateShadows(played: Iterable<TableCard>, loose: Iterable<TableCard>, vira?: TableCard) {
    const { shadows } = this;
    shadows.count = 0;
    const stamp = ({ object }: TableCard) => {
      if (object.position.y > feltHeight + 0.31) return;
      object.updateMatrix();
      shadows.setMatrixAt(shadows.count++, object.matrix);
    };
    for (let i = 0; i < this.shadowCount; i++)
      shadows.setMatrixAt(shadows.count++, this.stockShadows[i]);
    for (const card of loose) stamp(card);
    if (vira) stamp(vira);
    for (const card of played) stamp(card);
    shadows.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    this.stock.removeFromParent();
    this.stock.dispose();
    this.shadows.removeFromParent();
    this.shadows.dispose();
    this.shadows.geometry.dispose();
    this.shadows.material.dispose();
    this.atlas.dispose();
    this.material.dispose();
    for (const geometry of this.geometry.values()) geometry.dispose();
  }
}
