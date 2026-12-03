// Serves this folder and relays game moves between players in the same room. No dependencies.
// Run: node server.js   (optional: PORT=8080 node server.js) then open the printed address on each PC.
// Rooms: GET /room?code&game&id&create  -> event stream (hello with your seat and the move log, then relayed messages)
//        POST /room?code&id  {type:'move', move} | {type:'reset'}  -> sent to everyone in the room (the first reset starts the game)
//        &name= on GET is your nickname, sent to everyone in the 'players' message
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 8080;
const MAX_PLAYERS = { chess: 2, connect4: 2, ttt: 2, battleship: 2, snakes: 4, property: 4, wordsmith: 4, colorclash: 4, wordfactory: 4, bingo: 60 };
const OPEN = new Set(['bingo']); // lobby games: everyone who joins gets a new seat, up to the maximum
const GAMES = new Set(Object.keys(MAX_PLAYERS));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.png': 'image/png', '.json': 'application/json' };
// shortcut: rooms live in memory and anyone on the network can join any room; fine for a LAN, add accounts before exposing it to the internet.
const LAN = Object.values(os.networkInterfaces()).flat().find((a) => a.family === 'IPv4' && !a.internal)?.address;
const rooms = new Map(); // code -> { game, seats: [id per seat], clients: Map(id -> res), log: [] }

const send = (res, msg) => res.write(`data: ${JSON.stringify(msg)}\n\n`);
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

function roomRequest(req, res, url) {
  if (req.method === 'GET') {
    const j = joinRoom(url.searchParams);
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
    if (j.error) { send(res, { type: 'error', text: j.error }); return res.end(); }
    const { room, code, id, seat } = j;
    room.clients.get(id)?.end(); // same player reconnecting: drop the old stream
    room.clients.set(id, res);
    send(res, { type: 'hello', seat, players: room.seats.length, started: room.started, log: room.log, lan: LAN && `http://${LAN}:${PORT}` }); // so a room link opened on localhost still works on other PCs
    players(room);
    const ping = setInterval(() => res.write(': ping\n\n'), 25000);
    req.on('close', () => {
      clearInterval(ping);
      if (room.clients.get(id) === res) room.clients.delete(id);
      players(room);
      if (!room.clients.size) setTimeout(() => { if (!room.clients.size) rooms.delete(code); }, 30 * 60 * 1000);
    });
    return;
  }
  if (req.method === 'POST') {
    const room = rooms.get(String(url.searchParams.get('code') || '').toUpperCase());
    let body = '';
    req.on('data', (c) => { body += c; if (body.length > 4096) req.destroy(); });
    req.on('end', () => {
      let msg; try { msg = JSON.parse(body); } catch { msg = null; }
      const ok = room && relay(room, url.searchParams.get('id'), msg);
      res.writeHead(ok ? 204 : 400).end();
    });
    return;
  }
  res.writeHead(405).end();
}

function serveFile(req, res, url) {
  let rel;
  try { rel = decodeURIComponent(url.pathname); } catch { return res.writeHead(400).end(); }
  if (rel.endsWith('/')) rel += 'index.html';
  const file = path.join(ROOT, rel);
  if (!file.startsWith(ROOT + path.sep)) return res.writeHead(403).end(); // no reading outside this folder
  fs.readFile(file, (err, data) => {
    if (err) return res.writeHead(404).end('Not found');
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' }).end(data); // so a reload always picks up edited games
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  http.createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname === '/room') return roomRequest(req, res, url);
    if (req.method !== 'GET') return res.writeHead(405).end();
    serveFile(req, res, url);
  }).listen(PORT, () => {
    console.log(`Games are running. Open one of these on any PC on the same network:`);
    console.log(`  http://localhost:${PORT}`);
    for (const list of Object.values(os.networkInterfaces())) for (const a of list) if (a.family === 'IPv4' && !a.internal) console.log(`  http://${a.address}:${PORT}`);
  });
}
