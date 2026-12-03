// A cartoon rooster built from simple shapes, facing +x. Used by the cockfight game and the dashboard's pop-up.
// Returns the group plus the parts that animate: head (bobs and crows), wings (flap), body (for the knock-down).
import * as THREE from 'three';

// plumage: body, neck hackles, wings, tail
export const PLUMES = [
  { name: 'Red', body: 0xa0401f, neck: 0xe0952e, wing: 0x7a2c14, tail: 0x1d2b22 },
  { name: 'White', body: 0xeeeae0, neck: 0xf6e7b8, wing: 0xd9d2c2, tail: 0x2a2a2a },
  { name: 'Black', body: 0x2b2b30, neck: 0xa86a2b, wing: 0x1c1c22, tail: 0x0f3d2a },
  { name: 'Gold', body: 0xc9772c, neck: 0xf3c04a, wing: 0x9a5520, tail: 0x3a1d12 },
  { name: 'Grey', body: 0x7d7f86, neck: 0xd9c08a, wing: 0x5d5f66, tail: 0x152a3a },
];

export function makeRooster(plume = PLUMES[0]) {
  const mat = (color, rough = 0.6) => new THREE.MeshStandardMaterial({ color, roughness: rough });
  const red = mat(0xd62828, 0.4), yellow = mat(0xf2b632, 0.5), ink = mat(0x111111, 0.2);
  const ball = (r, m, [x, y, z], [sx, sy, sz] = [1, 1, 1]) => { const o = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 14), m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); return o; };
  const g = new THREE.Group(), body = new THREE.Group();
  g.add(body);

  body.add(ball(0.42, mat(plume.body), [0, 0.85, 0], [1.25, 0.95, 0.85]));
  body.add(ball(0.3, mat(plume.body), [0.28, 0.8, 0], [1, 1.1, 0.9])); // the chest pushed forward
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.24, 0.5, 14), mat(plume.neck));
  neck.position.set(0.33, 1.15, 0); neck.rotation.z = -0.35;
  body.add(neck);

  // head: comb, wattle, beak and eyes
  const head = new THREE.Group();
  head.position.set(0.47, 1.43, 0);
  head.add(ball(0.17, mat(plume.neck), [0, 0, 0]));
  [[-0.08, 0.15, 0.06], [0, 0.2, 0.07], [0.08, 0.19, 0.065], [0.14, 0.13, 0.05]].forEach(([x, y, r]) => head.add(ball(r, red, [x, y, 0], [1, 1.3, 0.55])));
  head.add(ball(0.055, red, [0.13, -0.15, 0], [0.8, 1.6, 0.6]));
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.17, 10), yellow);
  beak.rotation.z = -Math.PI / 2; beak.position.set(0.21, -0.01, 0);
  head.add(beak);
  for (const z of [0.12, -0.12]) { head.add(ball(0.035, mat(0xffe9a8, 0.3), [0.08, 0.04, z])); head.add(ball(0.02, ink, [0.095, 0.045, z * 1.1])); }
  body.add(head);

  // wings hinge at the shoulder so they can flap
  const wings = [1, -1].map((side) => {
    const w = new THREE.Group();
    w.position.set(0.18, 1.0, side * 0.3);
    w.add(ball(0.3, mat(plume.wing), [-0.28, -0.12, side * 0.03], [1.25, 0.55, 0.22]));
    body.add(w);
    return w;
  });

  // a fountain of curved sickle feathers
  const tailMat = mat(plume.tail, 0.25);
  [[0.42, 0, 0.9], [0.36, 0.09, 0.7], [0.36, -0.09, 0.7], [0.3, 0.16, 0.5], [0.3, -0.16, 0.5]].forEach(([r, z, tilt]) => {
    const f = new THREE.Mesh(new THREE.TorusGeometry(r, 0.045, 6, 18, Math.PI * 0.95), tailMat);
    f.position.set(-0.4 - r * 0.6, 0.95, z); f.rotation.set(0, z * 1.5, tilt);
    f.scale.z = 0.5;
    body.add(f);
  });

  // legs with three toes and a spur
  for (const z of [0.12, -0.12]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.48, 8), yellow);
    leg.position.set(0.04, 0.26, z);
    body.add(leg);
    for (const a of [-0.5, 0, 0.5]) {
      const toe = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.025, 0.2, 6), yellow);
      toe.rotation.z = Math.PI / 2; toe.rotation.y = a; toe.position.set(0.1 + Math.cos(a) * 0.05, 0.02, z + Math.sin(-a) * 0.05);
      body.add(toe);
    }
    const spur = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.09, 6), yellow);
    spur.rotation.z = Math.PI / 2 + 0.4; spur.position.set(-0.04, 0.12, z);
    body.add(spur);
  }
  g.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
  return { group: g, body, head, wings };
}
