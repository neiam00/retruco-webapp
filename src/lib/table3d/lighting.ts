import * as THREE from 'three';

// The repeat spans 19 cm of cloth in the unposed model. Sample the weave
// once for all shirts and let the mip chain resolve distant threads.
function linen() {
  const size = 128;
  const pixels = new Uint8Array(size * size * 4);
  let state = 383;
  function grain() {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 4294967296;
  }
  const warp = Array.from({ length: size }, () => grain() * 12);
  const weft = Array.from({ length: size }, () => grain() * 13);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const thread = ((x ^ y) & 1) * 12 + warp[x] + weft[y];
      const dye = Math.min(255, 200 + thread + grain() * 34);
      const i = (x + y * size) * 4;
      pixels[i] = pixels[i + 1] = pixels[i + 2] = dye;
      pixels[i + 3] = 255;
    }
  }
  const texture = new THREE.DataTexture(pixels, size, size);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

export function finishPortrait(root: THREE.Object3D) {
  const cloth = linen();
  root.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    const m = node.material;
    if (!(m instanceof THREE.MeshStandardMaterial)) return;
    switch (m.name) {
      case 'Shirt':
      case 'Piping':
        if (node.geometry.hasAttribute('uv')) {
          m.map = cloth;
          m.roughness = 0.94;
        }
        break;
      case 'Hair':
      case 'Chestnut':
        m.roughness = 0.57;
        break;
      case 'Skin':
        m.roughness = 0.73;
        break;
      case 'Lip':
      case 'Nail':
        m.roughness = 0.5;
        break;
      case 'Buttons':
        m.roughness = 0.32;
        m.metalness = 0.57;
        m.emissiveIntensity = 0.11;
        break;
      case 'Hazel':
      case 'Ink':
        m.roughness = 0.34;
        break;
    }
  });
}

export const pendantHeight = 1.89;

export function lightTableRoom(scene: THREE.Scene, renderer: THREE.WebGLRenderer, shadows = false) {
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.03;
  scene.background = new THREE.Color(0x292546);

  // A pool of warm light below the enamel shade. Soft sky fill from the
  // shutters keeps the unlit cheek and the shadow side of the shirt legible.
  const dusk = new THREE.HemisphereLight(0xd2e1ff, 0xb18275, 0.99);
  const sunset = new THREE.DirectionalLight(0xffc080, 1.62);
  sunset.position.set(0.88, 0.45, -1.45);
  const windowLight = new THREE.DirectionalLight(0x8ac8eb, 0.72);
  windowLight.position.set(-1.38, 0.42, -0.21);
  const pendant = new THREE.SpotLight(0xffe8d0, 5.65, 4.5, Math.PI * 0.444, 0.4);
  pendant.position.set(0, pendantHeight, 0);

  // Place the reflected light just under the baize so it only reaches
  // hands, faces and the underside of the cards.
  const bounce = new THREE.PointLight(0xffd8b7, 0.78, 2.6);
  bounce.position.set(0, 0.72, 0);

  if (shadows) {
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    pendant.castShadow = true;
    pendant.shadow.mapSize.set(1024, 1024);
    pendant.shadow.focus = 0.84;
    pendant.shadow.camera.near = 0.28;
    pendant.shadow.radius = 2.7;
    pendant.shadow.bias = -0.00055;
    pendant.shadow.normalBias = 0.005;
    pendant.shadow.intensity = 0.68;
  }
  scene.add(dusk, sunset, windowLight, pendant, bounce);
}
