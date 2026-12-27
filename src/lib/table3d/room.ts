import { asset } from '$app/paths';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

async function loadModel(signal?: AbortSignal) {
  const url = asset('table3d/room.glb');
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error('Room asset unavailable');
  return new GLTFLoader().parseAsync(
    await response.arrayBuffer(),
    THREE.LoaderUtils.extractUrlBase(url),
  );
}

// The same room is used by the table and the wardrobe. The bake is optional
// so an interrupted texture request still leaves a playable, live-lit room.
export async function loadRoom(small: boolean, signal?: AbortSignal) {
  const path = small ? asset('table3d/room-light-small.webp') : asset('table3d/room-light.webp');
  const [room, bake] = await Promise.allSettled([
    loadModel(signal),
    new THREE.TextureLoader().loadAsync(path),
  ]);
  if (room.status === 'rejected') {
    if (bake.status === 'fulfilled') bake.value.dispose();
    throw room.reason;
  }
  if (bake.status === 'rejected') return room.value;

  const lightMap = bake.value;
  lightMap.colorSpace = THREE.SRGBColorSpace;
  lightMap.channel = 1;
  lightMap.flipY = false;
  let used = false;
  for (const name of ['Plaster', 'Club']) {
    room.value.scene.getObjectByName(name)?.traverse((part) => {
      if (!(part instanceof THREE.Mesh) || !part.geometry.hasAttribute('uv1')) return;
      const paint = part.material;
      // Keep self-lit details such as the radio dial independent of the bake.
      if (!(paint instanceof THREE.MeshStandardMaterial) || paint.emissive.getHex() !== 0) return;
      // Cycles supplies both direct and bounced diffuse light. Keep the ink
      // on UV0 and avoid lighting it a second time with the player's lights.
      part.material = new THREE.MeshBasicMaterial({
        name: paint.name,
        color: paint.color,
        map: paint.map,
        side: paint.side,
        lightMap,
        // The atlas stores half the diffuse response. Three divides the
        // incoming irradiance by pi for a Lambertian surface.
        lightMapIntensity: 2 * Math.PI,
      });
      paint.dispose();
      used = true;
    });
  }
  if (!used) lightMap.dispose();
  return room.value;
}
