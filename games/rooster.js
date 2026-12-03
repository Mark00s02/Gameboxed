// The rooster: a rigged, textured model (OpenGameArt "rooster animated" by Čestmír Dammer, CC0) with its own animations:
// Idle1, Walking, Pecking.001, Screaming (a crow) and Dying. Used by the cockfight game and the dashboard's pop-up.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

// a light tint over the photo texture, so two birds in the pit don't look like twins
export const PLUMES = [
  { name: 'Natural', tint: 0xffffff },
  { name: 'Dark', tint: 0x8a8a96 },
  { name: 'Gold', tint: 0xffd9a0 },
  { name: 'Pale', tint: 0xfff4ea },
  { name: 'Russet', tint: 0xffb7a0 },
];

let source = null;
const url = new URL('../assets/rooster/rooster.glb', import.meta.url).href;

// Resolves to { group, play(name, { loop, fade }), update(dt) }. group stands on y = 0, faces +x and is `height` tall.
export async function makeRooster(plume = PLUMES[0], height = 1.5) {
  source ??= new GLTFLoader().loadAsync(url);
  const gltf = await source;
  const model = SkeletonUtils.clone(gltf.scene); // a skinned model needs its own skeleton per copy
  model.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = o.receiveShadow = true;
    o.frustumCulled = false; // skinned meshes move outside their resting bounds
    o.material = o.material.clone();
    if (o.material.map) o.material.color.setHex(plume.tint);
  });
  const box = new THREE.Box3().setFromObject(model), size = box.getSize(new THREE.Vector3());
  model.scale.multiplyScalar(height / size.y);
  const c = box.getCenter(new THREE.Vector3()).multiplyScalar(height / size.y);
  model.position.set(-c.x, -box.min.y * (height / size.y), -c.z);
  const turn = new THREE.Group(); // the model looks down +z; turn it to face +x like the rest of the game expects
  turn.rotation.y = Math.PI / 2;
  turn.add(model);
  const group = new THREE.Group();
  group.add(turn);

  const mixer = new THREE.AnimationMixer(model), actions = {};
  for (const clip of gltf.animations) actions[clip.name] = mixer.clipAction(clip);
  let current = null;
  const play = (name, { loop = true, fade = 0.25, speed = 1 } = {}) => {
    const a = actions[name];
    if (!a || current === a) return;
    a.reset(); a.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity); a.clampWhenFinished = !loop; a.timeScale = speed;
    a.play();
    if (current) current.crossFadeTo(a, fade, false);
    current = a;
  };
  play('Idle1');
  return { group, play, update: (dt) => mixer.update(dt) };
}
