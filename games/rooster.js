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

// Resolves to { group, play(name, { loop, fade }), update(dt), setWings(open, lift) }. group stands on y = 0, faces +x and is `height` tall.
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

  // The rig has no wing bones (the folded wings are painted on), so a pair of feathered wings rides on the spine.
  // Folded, they shrink away inside the body; open, they swing out sideways and flap. Sizes are in units of the bird's height.
  const h = height / 1.5, wingMats = [0x7a2e16, 0x5a2412, 0x1c1712].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.75, side: THREE.DoubleSide }));
  const feather = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(-0.5, 0, 0); // a flat blade pointing -x from its root
  const wings = [1, -1].map((side) => {
    const yaw = new THREE.Group(), flap = new THREE.Group();
    yaw.position.set(0.12 * h, 1.02 * h, side * 0.17 * h); // the shoulder
    yaw.add(flap);
    const n = 9;
    for (let i = 0; i < n; i++) { // primaries at the tip (long, dark), secondaries along the trailing edge (shorter, russet)
      const k = i / (n - 1), along = 0.36 * h * (1 - k), len = (0.5 - 0.22 * k) * h, ang = -side * k * 1.25;
      const f = new THREE.Mesh(feather, wingMats[k < 0.45 ? 2 : 1]);
      f.scale.set(len, 1, (0.085 - 0.02 * k) * h);
      f.position.set(-along, -0.004 * i, 0); f.rotation.y = ang;
      flap.add(f);
    }
    const covert = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), wingMats[0]); // the shoulder coverts over the feather roots
    covert.scale.set(0.24 * h, 0.035 * h, 0.12 * h); covert.position.set(-0.2 * h, 0.012, -side * 0.06 * h);
    flap.add(covert);
    flap.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    return { side, yaw, flap, holder: new THREE.Group() };
  });
  group.updateMatrixWorld(true);
  const spine = model.getObjectByName('Backbone001') ?? model.getObjectByName('Backbone');
  for (const w of wings) { w.holder.add(w.yaw); turnless(w.holder); (spine ?? group).attach(w.holder); } // the holder keeps the bird's frame, so yaw and flap stay simple
  function turnless(o) { group.add(o); o.updateMatrixWorld(true); }
  const setWings = (open, lift = 0) => {
    for (const w of wings) {
      const o = Math.max(0, Math.min(1, open));
      w.yaw.visible = o > 0.03;
      w.yaw.scale.setScalar(0.1 + 0.9 * o);
      w.yaw.rotation.y = w.side * o * 1.35; // swing the span out from along the back to straight out
      w.flap.rotation.z = -lift * o; // tip up (+) or down (-)
    }
  };
  setWings(0);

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
  return { group, play, update: (dt) => mixer.update(dt), setWings };
}
