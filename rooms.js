// Room seats and move relaying, shared by server.js (your PC) and worker.js (Cloudflare). No dependencies.
// A client is anything with write(text) and end(): a Node response, or a stream writer on Cloudflare.
const MAX_PLAYERS = { chess: 2, connect4: 2, ttt: 2, battleship: 2, snakes: 4, property: 4, wordsmith: 4, colorclash: 4, wordfactory: 4, bingo: 60, cockfight: 60 };
const OPEN = new Set(['bingo', 'cockfight']); // lobby games: everyone who joins gets a new seat, up to the maximum
const GAMES = new Set(Object.keys(MAX_PLAYERS));
// shortcut: rooms live in memory and anyone with a room code can join it; fine for game nights, add accounts if it ever needs to be private.
const rooms = new Map(); // code -> { game, seats: [id per seat], clients: Map(id -> res), log: [] }

export const send = (res, msg) => res.write(`data: ${JSON.stringify(msg)}\n\n`);
const broadcast = (room, msg) => { for (const res of room.clients.values()) send(res, msg); };
const players = (room) => broadcast(room, { type: 'players', seats: room.seats.map((id) => !!id && room.clients.has(id)), names: room.seats.map((_, k) => room.names[k] || '') });
export const nickname = (s) => String(s || '').replace(/[<>&"'`]/g, '').trim().slice(0, 16); // shown in other players' pages, so no HTML

export function joinRoom(params) {
  const code = String(params.get('code') || '').toUpperCase(), game = params.get('game'), id = params.get('id') || '';
  if (!/^[A-Z0-9]{4,8}$/.test(code) || !GAMES.has(game) || !/^[a-z0-9]{6,24}$/.test(id)) return { error: 'Bad room request' };
  let room = rooms.get(code);
  if (!room) {
    if (params.get('create') !== '1') return { error: `No room with code ${code}` };
    if (rooms.size >= 500) return { error: 'Too many rooms on this server' };
    const n = OPEN.has(game) ? 0 : Math.min(MAX_PLAYERS[game], Math.max(2, parseInt(params.get('players'), 10) || 2));
    rooms.set(code, (room = { game, seats: Array(n).fill(null), names: [], started: false, clients: new Map(), log: [] }));
  }
  if (room.game !== game) return { error: `Room ${code} is playing ${room.game}, not ${game}` };
  let seat = room.seats.indexOf(id);
  if (seat < 0) { seat = room.seats.indexOf(null); if (seat >= 0) room.seats[seat] = id; }
  if (seat < 0 && OPEN.has(game) && room.seats.length < MAX_PLAYERS[game]) seat = room.seats.push(id) - 1;
  if (seat >= 0) room.names[seat] = nickname(params.get('name'));
  return { room, code, id, seat: seat < 0 ? null : seat };
}

export function relay(room, id, msg) {
  if (msg?.type !== 'move' && msg?.type !== 'reset') return false;
  const seat = room.seats.indexOf(id);
  if (seat < 0) return false; // spectators can watch but not play
  const out = msg.type === 'move' ? { type: 'move', move: msg.move, seat } : { type: 'reset', seat };
  if (out.type === 'reset') { room.log = []; room.started = true; } else room.log.push(out); // the first reset is the host pressing Start
  broadcast(room, out);
  return true;
}


// A player opens the event stream. Returns the function to call when they disconnect, or null if they were turned away.
export function openStream(params, client, lan) {
  const j = joinRoom(params);
  if (j.error) { send(client, { type: 'error', text: j.error }); client.end(); return null; }
  const { room, code, id, seat } = j;
  room.clients.get(id)?.end(); // same player reconnecting: drop the old stream
  room.clients.set(id, client);
  send(client, { type: 'hello', seat, players: room.seats.length, started: room.started, log: room.log, lan }); // lan: so a room link opened on localhost still works on other PCs
  players(room);
  return () => {
    if (room.clients.get(id) === client) room.clients.delete(id);
    players(room);
    if (!room.clients.size) setTimeout(() => { if (!room.clients.size) rooms.delete(code); }, 30 * 60 * 1000);
  };
}
// A player sends a move or reset (the POST body). True if it was relayed.
export function postMessage(params, body) {
  const room = rooms.get(String(params.get('code') || '').toUpperCase());
  let msg; try { msg = JSON.parse(body); } catch { msg = null; }
  return !!room && relay(room, params.get('id'), msg);
}
