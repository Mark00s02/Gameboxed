// Shared by the board games: the 3D scene (same orbit view as the rest of the site), smooth tweens,
// and the match panel: 2 players on one screen, vs computer, or online through a room code on server.js.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export function createScene({ camera: camPos, target, minDistance = 6, maxDistance = 30 }) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  document.body.prepend(renderer.domElement);
  const canvas = renderer.domElement;

  const scene = new THREE.Scene();
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.6;
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.position.set(6, 14, 4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10 });
  sun.shadow.bias = -0.0005;
  scene.add(sun);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(30, 64), new THREE.ShadowMaterial({ opacity: 0.35 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 200);
  camera.position.set(...camPos);
  const controls = new OrbitControls(camera, canvas);
  Object.assign(controls, { enableDamping: true, dampingFactor: 0.08, enablePan: false, minDistance, maxDistance, maxPolarAngle: 1.45 });
  controls.target.set(...target);

  function resize() {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
  }
  addEventListener('resize', resize);
  resize();

  // tweens: one per object, a new one replaces the old so quick moves never fight
  const tweens = new Map();
  const tween = (key, dur, step, done) => tweens.set(key, { t: 0, dur, step, done });
  const frame = [];
  const clock = new THREE.Clock();
  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), 0.05);
    for (const [key, tw] of tweens) {
      tw.t = Math.min(1, tw.t + dt / tw.dur);
      tw.step(tw.t);
      if (tw.t === 1) { tweens.delete(key); tw.done?.(); }
    }
    for (const f of frame) f(dt);
    controls.update();
    renderer.render(scene, camera);
  });

  const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
  function pick(e, objects) {
    ptr.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    ray.setFromCamera(ptr, camera);
    return ray.intersectObjects(objects, true)[0] || null;
  }
  // a click is a press and release without dragging, so orbiting the view never places a piece
  function onClick(fn) {
    let down = null;
    canvas.addEventListener('pointerdown', (e) => (down = [e.clientX, e.clientY]));
    canvas.addEventListener('pointerup', (e) => { if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 6) fn(e); down = null; });
  }
  const onHover = (fn) => canvas.addEventListener('pointermove', fn);

  const S = { THREE, scene, camera, controls, renderer, canvas, tween, onFrame: (f) => frame.push(f), pick, onClick, onHover };
  embed(S);
  return S;
}

export const ease = {
  inOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2),
  out: (t) => 1 - (1 - t) ** 3,
  back: (t) => 1 + 2.70158 * (t - 1) ** 3 + 1.70158 * (t - 1) ** 2,
  bounce: (t) => {
    const n = 7.5625, d = 2.75;
    if (t < 1 / d) return n * t * t;
    if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75;
    if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375;
    return n * (t -= 2.625 / d) * t + 0.984375;
  },
};

// rules: { apply(move) -> bool, reset(rejoin, players), turn() -> seat, result() -> null | { text }, ai() -> move | Promise<move>,
//          describe?() -> what is happening right now, info?() -> HTML for the menu's "Game status" }
// modes: which of 'local' | 'ai' | 'online' the game offers. players: [min, max] seats. help: rules as HTML.
// actions: buttons shown next to the status in the top bar. settings: extra menu controls. bottom: a bar along the bottom.
// levels: how good the computer can be (asked each time a vs Computer game starts; the game reads match.level()). null: no choice (pure luck).
export function createMatch({ game, title, names, rules, onSeat, modes = ['local', 'ai', 'online'], players: [minP, maxP] = [2, 2], help = '', actions = '', settings = '', bottom = '', levels = LEVELS, home = '../' }) { // home: where the back arrow goes (the adult games live in their own book)
  const LABELS = { local: 'Players here', ai: 'vs Computer', online: 'Online' };
  if (!modes.includes('ai')) levels = null; // no computer, nothing to ask
  const counts = [...Array(maxP - minP + 1)].map((_, k) => minP + k);
  document.body.insertAdjacentHTML('beforeend', `
    <header class="bar">
      <a class="back" href="${home}" aria-label="All games" title="All games">←</a>
      <h1>${title}</h1>
      <div class="now"><p id="status" role="status" aria-live="polite"></p><div class="actions">${actions}</div></div>
      <button id="menuBtn" aria-haspopup="dialog">☰ Menu</button>
    </header>
    ${bottom ? `<div class="bottom">${bottom}</div>` : ''}
    <dialog id="menu" aria-labelledby="menuTitle">
      <div class="menu-head"><h2 id="menuTitle">${title}</h2><button id="closeMenu" aria-label="Close menu">✕</button></div>
      <section><h3>Game status</h3><div id="info"></div></section>
      <section ${modes.length < 2 && counts.length < 2 ? 'hidden' : ''}><h3>Players</h3>
        <div class="seg" role="group" aria-label="Opponent" ${modes.length < 2 ? 'hidden' : ''}>
          ${modes.map((m, i) => `<button data-mode="${m}" aria-pressed="${!i}">${LABELS[m]}</button>`).join('')}
        </div>
        <div class="seg" role="group" aria-label="Number of players" ${counts.length < 2 ? 'hidden' : ''}>
          ${counts.map((n, i) => `<button data-players="${n}" aria-pressed="${!i}">${n} players</button>`).join('')}
        </div>
        <div id="online" hidden>
          <label class="field">Your nickname <input id="nick" maxlength="16" placeholder="e.g. Sam" autocomplete="nickname"></label>
          <form id="join"><label class="field">Room code <input id="code" maxlength="8" placeholder="Leave empty to create a room" autocomplete="off"></label></form>
          <p id="room"></p>
        </div>
      </section>
      ${settings ? `<section><h3>Settings</h3>${settings}</section>` : ''}
      ${help ? `<section><h3>How to play</h3><div class="help">${help}</div></section>` : ''}
      <button id="newGame" class="primary">Start game</button>
    </dialog>
    ${levels ? `<dialog id="levelPick" aria-labelledby="levelTitle">
      <h2 id="levelTitle">How good is the computer?</h2>
      <div class="levels">${Object.entries(levels || {}).map(([l, d]) => `<button data-level="${l}"><b>${l}</b><span>${d}</span></button>`).join('')}</div>
      <button class="cancel">Back to the menu</button>
    </dialog>` : ''}
    <div id="roomTag" role="status" hidden></div>
    <aside id="scores" class="scores" aria-label="Scoreboard"><div class="ribbon"><h3>Scoreboard</h3></div></aside>`);
  const $ = (id) => document.getElementById(id);
  // the game's score chips hang on a bookmark ribbon at the side instead of sitting in the top bar
  const chips = document.querySelector('.actions > .chips, .bottom > .chips');
  if (chips) { const from = chips.parentElement; $('scores').firstChild.append(chips); if (from.matches('.bottom') && !from.children.length) from.remove(); }

  let level = levels?.[localStorage.getItem(`${game}-level`)] ? localStorage.getItem(`${game}-level`) : 'Medium';
  let started = false, begun = false; // started: the host pressed Start in this online room. begun: the menu's first Start was pressed
  // online nicknames go after the seat's own name ("Red (Sam)"). The game's names array is updated in place, so the game's own text shows them too.
  const BASE = names.slice(), clean = (t) => String(t || '').replace(/[<>&"'`]/g, '').trim().slice(0, 16);
  const setNicks = (list = []) => BASE.forEach((b, k) => (names[k] = list[k] ? `${b} (${clean(list[k])})` : b));
  const isStarted = () => (rules.started ? rules.started() : started); // lobby games (Bingo) run their own start
  let mode = modes[0] || 'local', count = minP, seat = null, gen = 0, thinking = false, aiRunning = false, es = null, roomCode = null, present = [];
  const id = sessionStorage.getItem('playerId') || Math.random().toString(36).slice(2, 12);
  sessionStorage.setItem('playerId', id); // survives a reload, so you get your seat back

  // rules.open: no turns, any player may move at any time (Bingo); apply(move, seat) is told who moved
  const myTurn = () => (rules.open ? mode !== 'online' || seat !== null : mode === 'local') || (mode === 'ai' && rules.turn() === 0) || (mode === 'online' && seat === rules.turn());
  const canPlay = () => !rules.result() && !thinking && myTurn() && (mode !== 'online' || (!!roomCode && (started || rules.open)));

  function statusText() {
    const r = rules.result();
    if (r) return r.text;
    if (thinking) return `Computer (${names[rules.turn()]}${levels ? `, ${level}` : ''}) is thinking…`;
    if (mode === 'online' && !roomCode) return 'Open the menu to create or join a room';
    if (mode === 'online' && !isStarted() && !rules.open) return seat === 0 ? 'Share the room code, then press Start game' : 'Waiting for the host to start the game';
    let s = rules.describe?.() ?? `${names[rules.turn()]} to move`;
    if (you() !== null && (rules.places?.() ?? []).some(([p]) => p === you())) s = `You're finished, watching · ${s}`;
    if (mode === 'online') {
      const missing = present.filter((p) => !p).length;
      if (seat === null) s += ' · watching';
      else if (missing && !rules.open) s += ` · waiting for ${missing} more player${missing > 1 ? 's' : ''}`;
    }
    return s;
  }
  function info() {
    const you = mode === 'ai' ? 0 : mode === 'online' ? seat : null;
    const list = names.slice(0, count).map((n, k) => `<li>${n}${k === you ? ' <b>(you)</b>' : mode === 'ai' && k ? ' (computer)' : ''}${mode === 'online' && roomCode && !present[k] ? ' · not here yet' : ''}${k === rules.turn() && !rules.result() ? ' ← turn' : ''}</li>`).join('');
    return `<p class="now-text">${statusText()}</p>${mode === 'ai' && levels ? `<p>Computer: <b>${level}</b></p>` : ''}${rules.info?.() ?? `<ul class="who">${list}</ul>`}`; // games with their own table already list the players
  }
  // ---------- win / lose banners ----------
  // rules.result() may say who won ({ winners: [seats] }); games where players finish one by one also give
  // rules.places() = [[seat, place], ...] in the order it happened, so a finished player sees their result and watches the rest.
  const ORD = ['1st', '2nd', '3rd', '4th'];
  let announced = new Set(), endShown = false;
  const you = () => (mode === 'ai' ? 0 : mode === 'online' ? seat : null); // null: everyone shares this screen
  function announce() {
    const r = rules.result(), me = you(), places = rules.places?.() ?? [];
    for (const [s, place] of places) {
      if (announced.has(s)) continue;
      announced.add(s);
      const first = place === 1, last = place === count, more = !r ? 'You can watch the rest of the game.' : '';
      if (s === me) banner(first ? 'You win!' : last ? 'You lose' : `You finished ${ORD[place - 1]}`, first ? 'win' : last ? 'lose' : 'mid', first || !last ? more : '');
      else if (me === null && first) banner(`${names[s]} wins!`, 'win', more && 'The others play on for the places.');
      else toast(`${names[s]} ${first ? 'wins!' : last ? 'comes last' : `finishes ${ORD[place - 1]}`}`);
    }
    if (!r || endShown) return;
    endShown = true;
    if (places.length || !r.winners) { if (!places.length) banner(r.text, 'win'); return; }
    const w = r.winners;
    if (me === null) banner(r.text, w.length ? 'win' : 'mid');
    else if (w.includes(me)) banner(w.length > 1 ? "It's a tie!" : 'You win!', 'win', r.text);
    else banner(w.length ? 'You lose' : "It's a draw", w.length ? 'lose' : 'mid', r.text);
  }
  function status() {
    announce();
    const btn = $('newGame'), inRoom = mode === 'online' && !!roomCode;
    btn.hidden = inRoom && seat !== 0; // only the host starts a room's games; the others just wait
    btn.textContent = mode !== 'online' ? (begun ? 'New game' : 'Start game') : !roomCode ? ($('code').value.trim() ? 'Join room' : 'Create room') : isStarted() ? 'New game' : 'Start game';
    $('roomTag').hidden = !inRoom || isStarted();
    $('status').textContent = statusText();
    if ($('menu').open) $('info').innerHTML = info();
  }

  // The computer keeps playing until it's a human's turn again (a turn can be several moves, like roll then buy).
  async function computerTurn() {
    if (aiRunning) return;
    aiRunning = true;
    const g = gen;
    while (mode === 'ai' && g === gen && !rules.result() && rules.turn() !== 0) {
      thinking = true; status();
      await new Promise((r) => setTimeout(r, 2000 + Math.random() * 1000)); // 2-3 s, so you can follow what the computer does
      const move = await rules.ai();
      if (g !== gen) break; // a new game started while it was thinking
      if (!rules.apply(move)) break;
    }
    aiRunning = false;
    if (g === gen) { thinking = false; status(); }
  }

  // Called by the game when the player picks a move. Online moves are applied when the server echoes them,
  // so every screen applies the same moves in the same order.
  function submit(move) {
    if (!canPlay()) return false;
    if (mode === 'online') { post({ type: 'move', move }); return true; }
    if (!rules.apply(move, 0)) return false;
    status();
    computerTurn();
    return true;
  }

  function newGame(rejoin = false) {
    gen++; thinking = false; aiRunning = false; announced = new Set(); endShown = false; banner(null);
    rules.reset(rejoin, count); // rejoin: the room's moves are about to be replayed, so keep anything private (Sea Battle fleets)
    status();
    computerTurn();
  }
  const press = (attr, value) => { for (const b of document.querySelectorAll(`[${attr}]`)) b.setAttribute('aria-pressed', b.getAttribute(attr) === String(value)); };

  // ---------- online ----------
  const post = (msg) => fetch(`/room?code=${roomCode}&id=${id}`, { method: 'POST', body: JSON.stringify(msg) }).catch(() => ($('room').textContent = 'Lost the server. Is server.js still running?'));
  function leave() { es?.close(); es = null; roomCode = null; seat = null; }
  function connect(code, create) {
    leave();
    if (location.protocol === 'file:') { $('room').textContent = 'Online play needs the server: run "node server.js" and open the address it prints.'; return; }
    es = new EventSource(`/room?code=${code}&game=${game}&id=${id}&name=${encodeURIComponent(clean($('nick').value))}${create ? `&create=1&players=${count}` : ''}`);
    es.onmessage = (e) => {
      const msg = JSON.parse(e.data);
      if (msg.type === 'error') { leave(); $('room').textContent = msg.text; status(); return; }
      if (msg.type === 'hello') {
        roomCode = code; seat = msg.seat; count = msg.players || 2; started = !!msg.started;
        press('data-players', count);
        history.replaceState(null, '', `?room=${code}`);
        const local = /^(localhost|127\.|\[::1\])/.test(location.hostname) && msg.lan;
        $('room').innerHTML = `Room <b>${code}</b> (${count} players). Others join with this code, or open<br><span class="link">${local ? msg.lan + location.pathname + location.search : location.href}</span>`;
        $('roomTag').innerHTML = `<span>Room code</span><b>${code}</b><span>${seat === 0 ? 'Share it, then start when everyone is in' : 'Waiting for the host to start'}</span>${seat === 0 ? '<button class="go" id="tagStart">Start game</button>' : ''}`;
        menu.close(); // so the room code at the top is in view
        newGame(true);
        onSeat?.(seat); // before the replay, so a game can restore what it keeps private (like a hidden fleet)
        for (const m of msg.log) if (rules.open || m.seat === rules.turn()) rules.apply(m.move, m.seat);
      }
      if (msg.type === 'players') { present = msg.seats; setNicks(msg.names); if (rules.open) count = msg.seats.length; } // a lobby grows as people join
      if (msg.type === 'move' && (rules.open || msg.seat === rules.turn())) rules.apply(msg.move, msg.seat); // a move only counts from the player whose turn it is
      if (msg.type === 'reset') { started = true; newGame(); }
      status();
    };
    es.onerror = () => { if (es?.readyState === EventSource.CONNECTING) $('room').textContent = 'Reconnecting…'; };
  }

  function setMode(m) {
    mode = m;
    press('data-mode', m);
    $('online').hidden = m !== 'online';
    if (m !== 'online') { leave(); setNicks(); history.replaceState(null, '', location.pathname); }
    newGame();
    if (m !== 'online') onSeat?.(0);
  }
  for (const b of document.querySelectorAll('[data-mode]')) b.onclick = () => setMode(b.dataset.mode);
  for (const b of document.querySelectorAll('[data-players]')) b.onclick = () => {
    if (mode === 'online' && roomCode) { $('room').textContent = 'The number of players is set when the room is created.'; return; }
    count = +b.dataset.players; press('data-players', count); newGame();
  };
  // the menu's bottom button: Start / New game, or online: Create room (code box empty), Join room (code typed), then the host's Start
  function primary() {
    if (mode === 'ai' && levels) { menu.close(); $('levelPick').showModal(); return; } // ask how good the computer should be, then start
    if (mode !== 'online') { begun = true; newGame(); menu.close(); return; }
    if (!roomCode) {
      const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', typed = $('code').value.trim().toUpperCase(); // no 0/O or 1/I to mix up
      connect(typed || Array.from({ length: 4 }, () => abc[Math.floor(Math.random() * abc.length)]).join(''), !typed);
      return;
    }
    if (seat !== 0) return;
    if (!isStarted() && rules.start) rules.start(); else post({ type: 'reset' });
    menu.close();
  }
  const menu = $('menu');
  $('newGame').onclick = primary;
  if (levels) $('levelPick').onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    $('levelPick').close();
    if (!b.dataset.level) { $('info').innerHTML = info(); menu.showModal(); return; }
    level = b.dataset.level; localStorage.setItem(`${game}-level`, level);
    begun = true; newGame();
  };
  $('roomTag').onclick = (e) => e.target.id === 'tagStart' && primary();
  $('join').onsubmit = (e) => { e.preventDefault(); primary(); };
  $('code').oninput = status;
  $('nick').value = localStorage.getItem('nickname') || '';
  $('nick').oninput = () => localStorage.setItem('nickname', clean($('nick').value));

  // ---------- menu ----------
  $('menuBtn').onclick = () => { $('info').innerHTML = info(); menu.showModal(); };
  $('closeMenu').onclick = () => menu.close();
  menu.addEventListener('click', (e) => { if (e.target === menu) menu.close(); }); // click outside the box closes it
  setInterval(() => menu.open && ($('info').innerHTML = info()), 500);

  menu.addEventListener('close', () => { if (mode !== 'online') begun = true; status(); });
  // games with a choice of opponents ask first: the menu opens before anything is played. A room link fills in the code, you press Join.
  const fromLink = new URLSearchParams(location.search).get('room');
  if (fromLink) { setMode('online'); $('code').value = fromLink.toUpperCase(); }
  status();
  if (fromLink || modes.length > 1 || counts.length > 1) { $('info').innerHTML = info(); menu.showModal(); }

  return {
    submit, canPlay, status, newGame, present: () => present,
    restart: () => (mode !== 'online' ? newGame() : seat === 0 && roomCode && post({ type: 'reset' })), // a new round for everyone, without the menu
    mode: () => mode, level: () => level, players: () => count, seat: () => (mode === 'online' ? seat : 0), room: () => roomCode,
    isHuman: (s) => mode === 'local' || (mode === 'ai' ? s === 0 : s === seat),
    send: (move) => mode === 'online' && roomCode && post({ type: 'move', move }), // for replies outside your turn (Sea Battle hit/miss answers)
  };
}

const LEVELS = { Easy: 'Makes mistakes and misses things. Good for learning.', Medium: 'A fair game: plays well, but not perfectly.', Hard: 'Plays its very best move every time.' };

// ---------- helpers for the newer games ----------
const gltfCache = new Map();
// Loads a .glb once and hands out copies.
export function loadModel(url) {
  if (!gltfCache.has(url)) gltfCache.set(url, new GLTFLoader().loadAsync(url).then((g) => g.scene));
  return gltfCache.get(url).then((scene) => {
    const copy = scene.clone(true);
    copy.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
    return copy;
  });
}
// Wraps a model so its length along `axis` is `size`, centred on the origin and standing on y = 0.
export function fitModel(obj, size, axis = 'z') {
  const box = new THREE.Box3().setFromObject(obj), dim = box.getSize(new THREE.Vector3());
  const k = size / dim[axis];
  obj.scale.multiplyScalar(k);
  const p = obj.position, c = box.getCenter(new THREE.Vector3()).sub(p).multiplyScalar(k); // offsets from the object's own origin, which may not be 0
  obj.position.set(-c.x, -(box.min.y - p.y) * k, -c.z);
  const holder = new THREE.Group();
  holder.add(obj);
  return holder;
}

// ---------- dice ----------
const PIPS = { 1: [[1, 1]], 2: [[0, 0], [2, 2]], 3: [[0, 0], [1, 1], [2, 2]], 4: [[0, 0], [2, 0], [0, 2], [2, 2]], 5: [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2]], 6: [[0, 0], [2, 0], [0, 1], [2, 1], [0, 2], [2, 2]] };
const FACE_VALUE = [3, 4, 1, 6, 2, 5]; // box faces +x -x +y -y +z -z; opposite faces add up to 7
const FACE_NORMAL = { 3: [1, 0, 0], 4: [-1, 0, 0], 1: [0, 1, 0], 6: [0, -1, 0], 2: [0, 0, 1], 5: [0, 0, -1] };
let dieMats = null;
export function makeDie() {
  dieMats ??= FACE_VALUE.map((v) => new THREE.MeshPhysicalMaterial({
    roughness: 0.35, clearcoat: 0.6,
    map: textTexture((g) => {
      g.fillStyle = '#f7f4ee'; g.fillRect(0, 0, 128, 128);
      g.fillStyle = v === 1 ? '#c62828' : '#1b1b1f';
      for (const [x, y] of PIPS[v]) { g.beginPath(); g.arc(30 + x * 34, 30 + y * 34, v === 1 ? 16 : 11, 0, Math.PI * 2); g.fill(); }
    }, 128, 128),
  }));
  const die = new THREE.Mesh(new RoundedBoxGeometry(0.6, 0.6, 0.6, 4, 0.09), dieMats);
  die.castShadow = true;
  return die;
}
// Throws a die so it tumbles, bounces and settles with `value` on top at `at`. Resolves when it lands.
export function rollDie(S, die, value, at) {
  const up = new THREE.Vector3(0, 1, 0);
  const final = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(...FACE_NORMAL[value]), up)
    .premultiply(new THREE.Quaternion().setFromAxisAngle(up, Math.floor(Math.random() * 4) * Math.PI / 2));
  const axis = new THREE.Vector3(Math.random() - 0.5, 0.3, Math.random() - 0.5).normalize(), spin = new THREE.Quaternion();
  const from = at.clone().add(new THREE.Vector3((Math.random() - 0.5) * 3, 0, 2.5)), to = at.clone().setY(at.y + 0.3);
  if (!die.parent) S.scene.add(die);
  return new Promise((done) => S.tween(die, 1.1, (t) => {
    die.position.lerpVectors(from, to, ease.out(t));
    die.position.y = to.y + Math.abs(Math.sin(t * Math.PI * 2.5)) * 2.2 * (1 - t) ** 2; // bounces that die down
    die.quaternion.copy(final).multiply(spin.setFromAxisAngle(axis, (1 - ease.out(t)) * Math.PI * 6));
  }, done));
}

// Hops a piece through `points` one after another. Resolves at the end.
export async function walk(S, obj, points, { height = 0.6, step = 0.24, face = false } = {}) {
  for (const p of points) {
    const from = obj.position.clone();
    if (face && (Math.abs(p.x - from.x) + Math.abs(p.z - from.z)) > 1e-3) obj.rotation.y = Math.atan2(p.x - from.x, p.z - from.z);
    await new Promise((r) => S.tween(obj, step, (t) => {
      obj.position.lerpVectors(from, p, t);
      obj.position.y = from.y + (p.y - from.y) * t + Math.sin(Math.PI * t) * height;
    }, r));
  }
}

// A quick burst of little particles that fly out, fall and fade.
export function burst(S, at, { color = 0xffd54a, count = 40, speed = 4, size = 0.08, life = 1.1, gravity = 9 } = {}) {
  const geo = new THREE.BoxGeometry(size, size, size), mat = new THREE.MeshBasicMaterial({ color, transparent: true });
  const group = new THREE.Group();
  const parts = Array.from({ length: count }, () => {
    const m = new THREE.Mesh(geo, mat);
    m.position.copy(at);
    m.userData.v = new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.8 + 0.4, Math.random() - 0.5).normalize().multiplyScalar(speed * (0.5 + Math.random() * 0.7));
    group.add(m);
    return m;
  });
  S.scene.add(group);
  let last = 0;
  S.tween(group, life, (t) => {
    const dt = (t - last) * life; last = t;
    for (const m of parts) { m.userData.v.y -= gravity * dt; m.position.addScaledVector(m.userData.v, dt); m.rotation.x += dt * 8; m.rotation.y += dt * 6; }
    mat.opacity = 1 - t * t;
  }, () => { S.scene.remove(group); geo.dispose(); mat.dispose(); });
}

// Canvas drawing as a texture, for labels on boards and tiles.
export function textTexture(draw, w = 256, h = 256) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  return tex;
}

// ---------- helpers for the card and word games ----------
// A seeded random number generator (mulberry32). Online, every screen gets the same seed as the first move,
// so they all shuffle the same deck and deal the same hands without the server knowing anything about the game.
export function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}
export function shuffle(list, rnd) {
  for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
  return list;
}
// The ENABLE word list (public domain, 172,000 words), loaded once.
let words = null;
export function loadWords() {
  words ??= fetch(new URL('../assets/words.txt', import.meta.url)).then((r) => r.text()).then((t) => new Set(t.split('\n').map((w) => w.trim().toUpperCase()).filter(Boolean)));
  return words;
}
// "Pass the screen" cover for hot-seat games with hidden hands. Resolves when the named player clicks.
export function curtain(text) {
  let el = document.getElementById('curtain');
  if (!el) {
    document.body.insertAdjacentHTML('beforeend', '<div id="curtain" hidden><div><p></p><button class="primary">I\'m ready</button></div></div>');
    el = document.getElementById('curtain');
  }
  el.querySelector('p').textContent = text;
  el.hidden = false;
  el.querySelector('button').focus();
  return new Promise((r) => (el.querySelector('button').onclick = () => { el.hidden = true; r(); }));
}

// A big pop-up result ("You win!"). kind: 'win' | 'lose' | 'mid'. banner(null) hides it.
export function banner(title, kind = 'win', sub = '') {
  let el = document.getElementById('banner');
  if (!el) {
    document.body.insertAdjacentHTML('beforeend', '<div id="banner" role="alert" hidden><div class="card"><h2></h2><p></p><button>OK</button></div></div>');
    el = document.getElementById('banner');
    el.querySelector('button').onclick = () => (el.hidden = true);
  }
  clearTimeout(banner.t);
  if (!title) { el.hidden = true; return; }
  el.className = kind;
  el.querySelector('h2').textContent = title;
  el.querySelector('p').textContent = sub;
  el.hidden = false;
  el.querySelector('.card').style.animation = 'none'; void el.offsetWidth; el.querySelector('.card').style.animation = ''; // replay the pop
  banner.t = setTimeout(() => (el.hidden = true), 6000);
}
// A small notice under the top bar.
export function toast(text) {
  const el = document.createElement('div');
  el.className = 'toast'; el.textContent = text; el.setAttribute('role', 'status');
  document.body.append(el);
  setTimeout(() => el.remove(), 3500);
}

// ---------- inside the dashboard ----------
// index.html opens a game in a see-through frame over its own forest. The game drops onto the rock where the notebook was,
// the dashboard's camera follows this page's camera so the two look like one scene, and going back makes the game rise away.
export const host = (() => { try { return window.parent !== window && window.parent.gameHost; } catch { return null; } })() || null;
export function embed(S) {
  if (!host || S.scene.userData.stage) return;
  document.documentElement.classList.add('embed');
  const { scene } = S, stage = new THREE.Group(), remove = scene.remove.bind(scene);
  scene.add(stage);
  scene.userData.stage = stage;
  scene.add = (...o) => (stage.add(...o), scene); // everything the game adds from now on rides on the stage
  scene.remove = (...o) => (stage.remove(...o), remove(...o));
  stage.visible = false; stage.position.y = 9;
  if (host.night()) { // the dashboard is at night: dim the game's lights to match
    scene.children.forEach((o) => o.isDirectionalLight && (o.intensity *= 0.3));
    scene.environmentIntensity *= 0.35;
  }
  let anim = null;
  const fall = (x) => (x < 0.7 ? (x / 0.7) ** 2 : 1 - Math.sin(((x - 0.7) / 0.3) * Math.PI) * 0.08); // falls, then a little bounce
  S.onFrame((dt) => {
    if (!anim) return;
    anim.t = Math.min(1, anim.t + dt / anim.dur);
    const k = anim.down ? fall(anim.t) : ease.inOut(anim.t);
    stage.position.y = anim.from + (anim.to - anim.from) * k;
    stage.rotation.y = (anim.down ? 1 - anim.t : anim.t) * 0.6;
    if (anim.t === 1) { const done = anim.done; anim = null; done?.(); }
  });
  // the game's own "All games" links go back through the dashboard
  addEventListener('click', (e) => {
    const a = e.target.closest?.('a[href]');
    if (a && new URL(a.href).pathname.replace(/index\.html$/, '') === new URL('./', parent.location.href).pathname) { e.preventDefault(); host.back(); }
  }, true);
  window.gameEmbed = {
    camera: S.camera,
    drop: () => { stage.visible = true; anim = { from: 9, to: 0, t: 0, dur: 1.1, down: true }; },
    rise: (done) => { anim = { from: stage.position.y, to: 9, t: 0, dur: 0.8, done }; },
  };
  host.ready(window);
}
