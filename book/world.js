// The forest around the notebook: a mossy rock to rest it on, Quaternius Stylized Nature MegaKit trees and plants, a beam of light
// from above, and wildlife. By day bunnies hop and butterflies and bees fly; at night owls and fireflies take over.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { loadModel, fitModel, host, embed } from '../games/common.js';

const V3 = THREE.Vector3;
const rand = ((s) => () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32))(7); // seeded: the same forest every visit
const pick = (a) => a[Math.floor(rand() * a.length)];
const lerp = THREE.MathUtils.lerp;
const flat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, flatShading: true, ...extra });
const nz = (x, y, z) => Math.sin(x * 1.9 + y * 0.7) * Math.cos(z * 2.3 - x * 0.4) * 0.5 + Math.sin(y * 3.1 + z * 1.3 + x) * 0.25;

export function createWorld(S, { rockTop, half: [hx, hz], y = 0 }) {
  const { scene } = S;
  const root = new THREE.Group(); root.position.y = y; scene.add(root); // y lowers the whole forest, so a game's floor can be the rock's top
  const sx = hx / 7.4, sz = hz / 3.7; // spots around the rock were laid out for the notebook's rock: scale them to this one
  const night = { on: false };
  const inRock = (x, z, m = 0) => (x / (hx + m)) ** 2 + (z / (hz + m)) ** 2 < 1;

  // ---------- sky, light ----------
  const hemi = new THREE.HemisphereLight(0xcfe8ff, 0x3a5a2a, 0.6);
  root.add(hemi);
  const sun = scene.children.find((o) => o.isDirectionalLight);
  sun.shadow.camera.left = sun.shadow.camera.bottom = -22; sun.shadow.camera.right = sun.shadow.camera.top = 22;
  sun.shadow.camera.far = 60; sun.position.set(10, 22, 8); sun.shadow.camera.updateProjectionMatrix();
  scene.fog = new THREE.Fog(0, 22, 55);

  // ---------- the ground ----------
  const groundGeo = new THREE.PlaneGeometry(140, 140, 70, 70).rotateX(-Math.PI / 2);
  const gc = [], c = new THREE.Color();
  for (let i = 0, p = groundGeo.attributes.position; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    c.setHSL(0.23 + nz(x * 0.08, 0, z * 0.08) * 0.03, 0.55, 0.36 + nz(x * 0.2, 1, z * 0.2) * 0.06);
    gc.push(c.r, c.g, c.b);
  }
  groundGeo.setAttribute('color', new THREE.Float32BufferAttribute(gc, 3));
  const ground = new THREE.Mesh(groundGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }));
  ground.receiveShadow = true;
  root.add(ground);

  // ---------- the rock the book rests on: a lumpy boulder with a flat, mossy top ----------
  const rockGeo = new THREE.IcosahedronGeometry(1, 4), rp = rockGeo.attributes.position, v = new V3(), rc = [];
  const FLAT = 0.35, R = Math.sqrt(1 - FLAT * FLAT); // the top is cut flat at y = FLAT
  for (let i = 0; i < rp.count; i++) {
    v.fromBufferAttribute(rp, i);
    v.multiplyScalar(1 + nz(v.x * 2, v.y * 2, v.z * 2) * 0.16 + nz(v.x * 5, v.z * 5, v.y * 5) * 0.05);
    if (v.y > FLAT) v.y = FLAT + (v.y - FLAT) * 0.04;
    const moss = THREE.MathUtils.smoothstep(v.y, FLAT - 0.25, FLAT) * (0.6 + 0.4 * nz(v.x * 4, 0, v.z * 4)); // moss creeping over the top edge
    c.setHSL(lerp(0.1, 0.25, moss), lerp(0.04, 0.45, moss), lerp(0.42, 0.32, moss) + nz(v.x * 6, v.y * 6, v.z * 6) * 0.05);
    rc.push(c.r, c.g, c.b);
    rp.setXYZ(i, v.x * (hx / R), v.y * (rockTop / FLAT), v.z * (hz / R));
  }
  rockGeo.setAttribute('color', new THREE.Float32BufferAttribute(rc, 3));
  rockGeo.deleteAttribute('uv');
  const rock = new THREE.Mesh(mergeVertices(rockGeo.deleteAttribute('normal'), 1e-3), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 })); // smooth shading, like the kit's rocks
  rock.geometry.computeVertexNormals();
  rock.castShadow = rock.receiveShadow = true;
  root.add(rock);

  // ---------- Quaternius Stylized Nature MegaKit: trees, bushes, ferns, flowers, mushrooms, rocks ----------
  const place = (name, size, x, z, ry = rand() * 6.28, y = 0) => loadModel(new URL(`../assets/megakit/${name}.gltf`, import.meta.url).href).then((m) => {
    const o = fitModel(m, size, 'y'); o.position.set(x, y, z); o.rotation.y = ry; root.add(o); return o;
  });
  const TREES = [['CommonTree_1', 9], ['CommonTree_2', 9], ['CommonTree_3', 8], ['CommonTree_4', 9], ['CommonTree_5', 10], ['Pine_1', 11], ['Pine_2', 10],
    ['Pine_3', 12], ['Pine_4', 10], ['Pine_5', 11]]; // the twisted trees in the kit have red autumn leaves, so they're left out
  for (let k = 0; k < 75; k++) {
    const a = rand() * Math.PI * 2, r = 12 + rand() * 28, x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (z > 2 && Math.abs(x) < 12 && r < 22) continue; // keep the view from the camera to the book open
    const [name, h] = pick(TREES);
    place(name, h * (0.8 + rand() * 0.45), x, z);
  }
  const flowers = [], perchRocks = [];
  const SMALL = [['Bush_Common', 1.3], ['Bush_Common_Flowers', 1.3], ['Fern_1', 1.0], ['Fern_1', 0.8], ['Grass_Common_Tall', 0.7],
    ['Grass_Wispy_Tall', 0.8], ['Grass_Common_Short', 0.4], ['Grass_Common_Short', 0.4], ['Clover_1', 0.25], ['Flower_3_Group', 0.35], ['Flower_4_Group', 0.35],
    ['Mushroom_Common', 0.35], ['Mushroom_Laetiporus', 0.4], ['Pebble_Round_1', 0.25], ['Pebble_Round_2', 0.3], ['Rock_Medium_2', 0.8]];
  for (let k = 0; k < 230; k++) {
    const a = rand() * Math.PI * 2, r = 3.5 + rand() * 19, x = Math.cos(a) * r * 1.4, z = Math.sin(a) * r;
    if (inRock(x, z, 0.4)) continue;
    const [name, size] = pick(SMALL);
    place(name, size * (0.8 + rand() * 0.5), x, z);
    if (name.startsWith('Flower')) flowers.push(new V3(x, 0.5, z));
  }
  for (const [x, z] of [[-9.5, 2.5], [10, 1.5], [-5, 6.5], [7, -6.5], [-11, -4]]) { // boulders the owls like to sit on
    place(pick(['Rock_Medium_1', 'Rock_Medium_3']), 1.1, x, z);
    perchRocks.push(new V3(x, 1.05, z));
  }
  for (const [x, z, s] of [[-7.6, 2.4, 1.6], [8.1, -0.8, 1.9], [4.5, 4.1, 1.3], [-3.5, -4.0, 1.5], [6.0, -3.6, 1.4], [-8.2, -1.2, 1.2]]) { // boulders leaning on the big rock
    place(pick(['Rock_Medium_1', 'Rock_Medium_2', 'Rock_Medium_3']), s, x * sx, z * sz, undefined, -0.2);
  }
  for (const [x, z, n] of [[-7.4, 1.6, 'Mushroom_Laetiporus'], [7.5, -1.2, 'Mushroom_Common'], [6.9, 2.4, 'Fern_1'], [-7.2, -2.0, 'Grass_Wispy_Tall'], [0.5, 3.75, 'Clover_1']]) {
    place(n, 0.45, x * sx, z * sz, undefined, rockTop - 0.15); // growing on the rock's rim
  }

  // ---------- the beam of light from above ----------
  const BEAM_H = 16, ANGLE = 0.33, spot = new THREE.SpotLight(0xfff0c8, 10, 40, ANGLE, 0.7, 1);
  spot.position.set(0, rockTop + BEAM_H, 0.4); spot.target.position.set(0, rockTop, 0.4);
  spot.castShadow = true; spot.shadow.mapSize.set(1024, 1024); spot.shadow.bias = -0.0004;
  root.add(spot, spot.target);
  const beamGeo = new THREE.CylinderGeometry(0.3, Math.tan(ANGLE) * BEAM_H, BEAM_H, 48, 1, true);
  const beamMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { color: { value: new THREE.Color(0xffe9b0) }, strength: { value: 0.35 }, time: { value: 0 } },
    vertexShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vView;
      void main() { vUv = uv; vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.0); vView = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 color; uniform float strength; uniform float time; varying vec2 vUv; varying vec3 vN; varying vec3 vView;
      void main() {
        float edge = pow(abs(dot(normalize(vN), normalize(vView))), 1.6); // soft sides
        float fall = smoothstep(0.05, 0.6, vUv.y) * vUv.y;   // fades out before it reaches the book
        float rays = 0.75 + 0.25 * sin(vUv.x * 40.0 + time * 0.6) * sin(vUv.x * 17.0 - time * 0.4);
        gl_FragColor = vec4(color * strength * edge * fall * rays, 1.0);
      }`,
  });
  const beam = new THREE.Mesh(beamGeo, beamMat);
  beam.position.set(0, rockTop + BEAM_H / 2, 0.4);
  root.add(beam);

  const glowTex = (() => {
    const cv = document.createElement('canvas'); cv.width = cv.height = 64;
    const g = cv.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(cv);
  })();
  const sparkles = (n, size, color) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(n * 3), 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(n * 3), 3));
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({ map: glowTex, size, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color }));
    pts.frustumCulled = false;
    root.add(pts);
    return pts;
  };
  const motes = sparkles(90, 0.12, 0xfff2c0), moteSeed = [...Array(90)].map(() => [rand(), rand(), rand(), rand()]);

  // ---------- wildlife ----------
  const critters = { day: [], night: [] };
  const groundSpot = (rMin, rMax) => {
    for (;;) { const a = rand() * Math.PI * 2, r = rMin + rand() * (rMax - rMin), x = Math.cos(a) * r * 1.3, z = Math.sin(a) * r; if (!inRock(x, z, 1)) return new V3(x, 0, z); }
  };

  // bunnies: low-poly bodies that sit, look about, then hop somewhere new
  function bunny(fur) {
    const g = new THREE.Group(), m = flat(fur), white = flat(0xf4f1ea), dark = flat(0x1a1a1a), pink = flat(0xe89aa8);
    const body = new THREE.Mesh(new THREE.IcosahedronGeometry(0.32, 1), m); body.scale.set(0.9, 0.85, 1.2); body.position.y = 0.3;
    const head = new THREE.Group(); head.position.set(0, 0.55, 0.3);
    const skull = new THREE.Mesh(new THREE.IcosahedronGeometry(0.2, 1), m);
    for (const s of [1, -1]) {
      const ear = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.28, 3, 6), m); ear.position.set(s * 0.08, 0.25, -0.05); ear.rotation.set(-0.25, 0, s * -0.18);
      const inner = new THREE.Mesh(new THREE.CapsuleGeometry(0.03, 0.2, 3, 6), pink); inner.position.z = 0.03; ear.add(inner);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), dark); eye.position.set(s * 0.11, 0.04, 0.13);
      head.add(ear, eye);
    }
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 4), pink); nose.position.set(0, -0.02, 0.2);
    head.add(skull, nose);
    const tail = new THREE.Mesh(new THREE.IcosahedronGeometry(0.09, 1), white); tail.position.set(0, 0.32, -0.38);
    for (const s of [1, -1]) { const foot = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.18, 3, 6), m); foot.rotation.x = Math.PI / 2; foot.position.set(s * 0.15, 0.06, 0.05); g.add(foot); }
    g.add(body, head, tail);
    g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    g.position.copy(groundSpot(6, 14)); g.rotation.y = rand() * 6.28;
    root.add(g);
    const st = { wait: rand() * 3, hops: 0, from: new V3(), to: new V3(), t: 0, yaw: g.rotation.y };
    return {
      obj: g,
      update(dt, time) {
        if (st.hops > 0) { // mid-hop: an arc with a squash on landing
          st.t += dt / 0.42;
          const k = Math.min(1, st.t);
          g.position.lerpVectors(st.from, st.to, k); g.position.y = Math.sin(Math.PI * k) * 0.35;
          body.scale.y = 0.85 * (1 + Math.sin(Math.PI * k) * 0.15); body.rotation.x = Math.sin(Math.PI * k * 2) * -0.25;
          if (k === 1) {
            st.hops--; st.t = 0;
            if (st.hops) { st.from.copy(g.position); st.to.copy(st.from).add(new V3(Math.sin(st.yaw), 0, Math.cos(st.yaw)).multiplyScalar(0.55)); if (inRock(st.to.x, st.to.z, 1)) st.hops = 0; }
            if (!st.hops) st.wait = 1.5 + rand() * 4;
          }
          return;
        }
        head.rotation.y = Math.sin(time * 0.7 + g.id) * 0.5; head.rotation.x = Math.sin(time * 3 + g.id) * 0.05; // looking about, nose twitching
        if ((st.wait -= dt) > 0) return;
        const dest = groundSpot(6, 15);
        st.yaw = Math.atan2(dest.x - g.position.x, dest.z - g.position.z);
        g.rotation.y = st.yaw;
        st.hops = 2 + Math.floor(rand() * 5); st.t = 0;
        st.from.copy(g.position).setY(0); st.to.copy(st.from).add(new V3(Math.sin(st.yaw), 0, Math.cos(st.yaw)).multiplyScalar(0.55));
        if (inRock(st.to.x, st.to.z, 1)) st.hops = 0;
      },
    };
  }
  [0x9a7653, 0xb8b2a8, 0x7b5b3f, 0xd9cfc0, 0x8e8a82].forEach((f) => critters.day.push(bunny(f)));

  // butterflies and bees: wandering loops; wings beat
  const wingTex = (a, b) => {
    const cv = document.createElement('canvas'); cv.width = cv.height = 64; const g = cv.getContext('2d');
    g.fillStyle = a; g.beginPath(); g.ellipse(36, 22, 26, 18, -0.4, 0, Math.PI * 2); g.fill(); g.beginPath(); g.ellipse(26, 46, 16, 14, 0.5, 0, Math.PI * 2); g.fill();
    g.fillStyle = b; g.beginPath(); g.arc(42, 18, 6, 0, Math.PI * 2); g.fill();
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
  };
  function flyer({ size, wings, body, speed, beat, jitter, home, radius, height }) {
    const g = new THREE.Group(), L = new THREE.Group(), Rw = new THREE.Group();
    const wingGeo = new THREE.PlaneGeometry(size, size).translate(size / 2, 0, 0).rotateX(-Math.PI / 2);
    L.add(new THREE.Mesh(wingGeo, wings)); Rw.add(new THREE.Mesh(wingGeo, wings)); Rw.scale.x = -1;
    g.add(body, L, Rw);
    root.add(g);
    const ph = rand() * 100, f = [0.3 + rand() * 0.3, 0.2 + rand() * 0.3, 0.25 + rand() * 0.3], prev = new V3();
    return {
      obj: g,
      update(dt, time) {
        const t = time * speed + ph;
        prev.copy(g.position);
        g.position.set(home.x + Math.sin(t * f[0]) * radius + Math.sin(t * 2.3) * jitter, height + Math.sin(t * f[1] * 2) * 0.5 + Math.sin(t * 9) * jitter * 0.5, home.z + Math.cos(t * f[2]) * radius * 0.8 + Math.cos(t * 3.1) * jitter);
        g.lookAt(g.position.clone().multiplyScalar(2).sub(prev));
        const flap = Math.sin(time * beat + ph) * 0.9;
        L.rotation.z = flap; Rw.rotation.z = -flap;
      },
    };
  }
  for (let k = 0; k < 9; k++) {
    const [a, b] = pick([['#ff8a3d', '#2b1b0e'], ['#6ec6ff', '#1d3557'], ['#f6d743', '#3a2a10'], ['#f28dd0', '#ffffff'], ['#ffffff', '#ff9b42']]);
    const wings = new THREE.MeshStandardMaterial({ map: wingTex(a, b), side: THREE.DoubleSide, alphaTest: 0.5, roughness: 0.6 });
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.02, 0.14, 2, 5).rotateX(Math.PI / 2), flat(0x2a2016));
    critters.day.push(flyer({ size: 0.24, wings, body, speed: 1, beat: 14, jitter: 0.15, home: groundSpot(4, 12), radius: 2.5 + rand() * 3, height: 1 + rand() * 2.2 }));
  }
  const stripes = (() => { const cv = document.createElement('canvas'); cv.width = 8; cv.height = 64; const g = cv.getContext('2d'); for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#1c1408' : '#f5c518'; g.fillRect(0, i * 8, 8, 8); } const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const beeWing = new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, side: THREE.DoubleSide });
  for (let k = 0; k < 8; k++) {
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ map: stripes, roughness: 0.5 }));
    body.scale.set(0.8, 0.8, 1.3);
    const home = flowers.length ? pick(flowers) : groundSpot(4, 10);
    critters.day.push(flyer({ size: 0.11, wings: beeWing, body, speed: 1.6, beat: 70, jitter: 0.3, home, radius: 0.8 + rand(), height: 0.7 + rand() * 0.5 }));
  }

  // owls: perch on boulders and on the rock, turn their heads, blink, and fly from perch to perch
  const perches = [...perchRocks, new V3(-6.6 * sx, rockTop, 1.0 * sz), new V3(6.7 * sx, rockTop, 0.9 * sz), new V3(-6.5 * sx, rockTop, -1.5 * sz)];
  function owl(feather) {
    const g = new THREE.Group(), m = flat(feather), belly = flat(0xe8d9b8), dark = flat(0x161616), beakM = flat(0xd9a441);
    const irisM = new THREE.MeshStandardMaterial({ color: 0xffb627, emissive: 0xffa000, emissiveIntensity: 0.9, flatShading: true });
    const body = new THREE.Mesh(new THREE.IcosahedronGeometry(0.3, 1), m); body.scale.set(0.95, 1.2, 0.85); body.position.y = 0.36;
    const chest = new THREE.Mesh(new THREE.IcosahedronGeometry(0.22, 1), belly); chest.scale.set(0.9, 1.15, 0.6); chest.position.set(0, 0.32, 0.12);
    const head = new THREE.Group(); head.position.y = 0.78;
    const skull = new THREE.Mesh(new THREE.IcosahedronGeometry(0.24, 1), m); skull.scale.set(1.05, 0.9, 0.9);
    const lids = [];
    for (const s of [1, -1]) {
      const disc = new THREE.Mesh(new THREE.CircleGeometry(0.1, 10), belly); disc.position.set(s * 0.1, 0.01, 0.2); disc.rotation.y = s * 0.25;
      const iris = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), irisM); iris.position.set(s * 0.1, 0.01, 0.2);
      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 6), dark); pupil.position.z = 0.04; iris.add(pupil);
      const lid = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), m); lid.position.copy(iris.position); lid.rotation.x = 0.2; lid.scale.y = 0.01;
      const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.16, 4), m); tuft.position.set(s * 0.15, 0.2, 0); tuft.rotation.z = s * -0.4;
      head.add(disc, iris, lid, tuft); lids.push(lid);
    }
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.1, 4), beakM); beak.rotation.x = Math.PI / 2 + 0.6; beak.position.set(0, -0.06, 0.24);
    head.add(skull, beak);
    const wings = [1, -1].map((s) => {
      const pivot = new THREE.Group(); pivot.position.set(s * 0.25, 0.5, -0.02);
      const w = new THREE.Mesh(new THREE.IcosahedronGeometry(0.2, 1), m); w.scale.set(0.35, 1.1, 0.8); w.position.set(s * 0.02, -0.12, 0);
      pivot.add(w); g.add(pivot); return pivot;
    });
    for (const s of [1, -1]) { const claw = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.08, 4), beakM); claw.position.set(s * 0.09, 0.03, 0.12); claw.rotation.x = Math.PI / 2; g.add(claw); }
    g.add(body, chest, head);
    g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    root.add(g);
    let at = Math.floor(rand() * perches.length);
    g.position.copy(perches[at]);
    const st = { wait: 3 + rand() * 6, fly: null, blink: 2 };
    const cam = new V3();
    return {
      obj: g,
      update(dt, time) {
        if (st.fly) { // flying: an arc between perches, wings beating
          const f = st.fly; f.t = Math.min(1, f.t + dt / f.dur);
          const k = THREE.MathUtils.smoothstep(f.t, 0, 1);
          g.position.lerpVectors(f.from, f.to, k); g.position.y += Math.sin(Math.PI * k) * f.lift;
          wings.forEach((w, i) => (w.rotation.z = (i ? -1 : 1) * (0.4 + Math.sin(time * 16) * 1.0)));
          if (f.t === 1) { st.fly = null; st.wait = 5 + rand() * 8; wings.forEach((w) => (w.rotation.z = 0)); g.rotation.x = 0; }
          return;
        }
        // perched: the head turns to watch the camera (owls can turn a long way), and blinks
        cam.copy(S.camera.position);
        const want = Math.atan2(cam.x - g.position.x, cam.z - g.position.z) - g.rotation.y;
        head.rotation.y = lerp(head.rotation.y, THREE.MathUtils.clamp(Math.atan2(Math.sin(want), Math.cos(want)), -2.2, 2.2), dt * 2);
        st.blink -= dt;
        lids.forEach((l) => (l.scale.y = st.blink < 0.12 ? 1 : 0.01));
        if (st.blink < 0) st.blink = 2 + rand() * 4;
        if ((st.wait -= dt) > 0) return;
        let next; do next = Math.floor(rand() * perches.length); while (next === at);
        const from = g.position.clone(), to = perches[next].clone();
        at = next;
        g.rotation.y = Math.atan2(to.x - from.x, to.z - from.z); head.rotation.y = 0;
        st.fly = { from, to, t: 0, dur: Math.max(2, from.distanceTo(to) / 3.5), lift: 2 + from.distanceTo(to) * 0.2 };
      },
    };
  }
  [0x8a6a4a, 0x6b5a4c, 0x9c8a74].forEach((f) => critters.night.push(owl(f)));

  // fireflies
  const FF = 70, flies = sparkles(FF, 0.32, 0xd9ff6a), ffSeed = [...Array(FF)].map(() => [groundSpot(1.5, 16), rand() * 100, 0.6 + rand() * 2.6]);

  // ---------- per frame ----------
  let time = 0;
  S.onFrame((dt) => {
    time += dt;
    beamMat.uniforms.time.value = time;
    for (const c of night.on ? critters.night : critters.day) c.update(dt, time);
    const mp = motes.geometry.attributes.position, mc = motes.geometry.attributes.color, top = Math.tan(ANGLE);
    moteSeed.forEach(([a, r, h, p], i) => { // dust drifting up through the beam, twinkling
      const y = ((h * 9 + time * 0.25 * (0.5 + p)) % 9), rad = Math.sqrt(r) * top * (BEAM_H - y) * 0.85;
      mp.setXYZ(i, Math.cos(a * 6.28 + time * 0.1) * rad, rockTop + 0.4 + y, 0.4 + Math.sin(a * 6.28 + time * 0.1) * rad);
      const tw = (0.5 + 0.5 * Math.sin(time * 3 + p * 20)) * Math.min(1, y);
      mc.setXYZ(i, tw, tw, tw);
    });
    mp.needsUpdate = mc.needsUpdate = true;
    if (night.on) {
      const fp = flies.geometry.attributes.position, fc = flies.geometry.attributes.color;
      ffSeed.forEach(([h, p, y], i) => {
        const t = time * 0.4 + p;
        fp.setXYZ(i, h.x + Math.sin(t * 0.9) * 1.6 + Math.sin(t * 2.7) * 0.3, y + Math.sin(t * 1.3) * 0.5, h.z + Math.cos(t * 0.7) * 1.6);
        const b = Math.max(0, Math.sin(time * 1.8 + p * 7)) ** 3; // slow pulses with dark gaps
        fc.setXYZ(i, b, b, b);
      });
      fp.needsUpdate = fc.needsUpdate = true;
    }
  });

  function setNight(on) {
    night.on = on;
    const sky = new THREE.Color(on ? 0x0a1026 : 0xa9dcff);
    scene.background = sky; scene.fog.color.copy(on ? sky : new THREE.Color(0xbfe3c0));
    sun.color.set(on ? 0x8fa8ff : 0xfff1d6); sun.intensity = on ? 0.25 : 1.5;
    hemi.intensity = on ? 0.08 : 0.5;
    scene.environmentIntensity = on ? 0.06 : 0.45;
    spot.intensity = on ? 22 : 8;
    beamMat.uniforms.strength.value = on ? 0.3 : 0.08;
    beamMat.uniforms.color.value.set(on ? 0xbfd4ff : 0xffe9b0); spot.color.set(on ? 0xdfe8ff : 0xfff0c8);
    motes.material.color.set(on ? 0xcfe0ff : 0xfff2c0);
    critters.day.forEach((c) => (c.obj.visible = !on));
    critters.night.forEach((c) => (c.obj.visible = on));
    flies.visible = on;
  }
  // the rock grows or shrinks to fit whatever stands on it
  const rockAim = new V3(1, 1, 1);
  S.onFrame((dt) => rock.scale.lerp(rockAim, Math.min(1, dt * 4)));
  const setRock = ([x, z]) => rockAim.set(x / hx, 1, z / hz);
  return { setNight, root, setRock };
}

// A game's backdrop: the dashboard's forest, sunk so the rock's flat top is at y = floor, where the game stands.
// Day or night follows the dashboard's last setting.
export function forestBackdrop(S, half, { rockTop = 1.2, floor = 0 } = {}) {
  if (host) { embed(S); host.rock(half, floor); return { setNight() {} }; } // inside the dashboard: its forest is already there
  S.scene.remove(S.scene.children.find((o) => o.material?.isShadowMaterial)); // the forest floor catches the shadows
  const world = createWorld(S, { rockTop, half, y: floor - rockTop });
  const saved = localStorage.getItem('book-night');
  world.setNight(saved ? saved === '1' : matchMedia('(prefers-color-scheme: dark)').matches);
  return world;
}
