// Serves this folder and relays game moves between players in the same room (the room logic is in rooms.js). No dependencies.
// Run: node server.js   (optional: PORT=8080 node server.js) then open the printed address on each PC.
// Rooms: GET /room?code&game&id&create  -> event stream (hello with your seat and the move log, then relayed messages)
//        POST /room?code&id  {type:'move', move} | {type:'reset'}  -> sent to everyone in the room (the first reset starts the game)
//        &name= on GET is your nickname, sent to everyone in the 'players' message
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openStream, postMessage } from './rooms.js';
export { joinRoom, relay } from './rooms.js'; // for server.check.js

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 8080;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.png': 'image/png', '.gif': 'image/gif', '.json': 'application/json' };
const LAN = Object.values(os.networkInterfaces()).flat().find((a) => a.family === 'IPv4' && !a.internal)?.address;

function roomRequest(req, res, url) {
  if (req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
    const close = openStream(url.searchParams, res, LAN && `http://${LAN}:${PORT}`);
    if (!close) return;
    const ping = setInterval(() => res.write(': ping\n\n'), 25000);
    req.on('close', () => { clearInterval(ping); close(); });
    return;
  }
  if (req.method === 'POST') {
    let body = '';
    req.on('data', (c) => { body += c; if (body.length > 4096) req.destroy(); });
    req.on('end', () => res.writeHead(postMessage(url.searchParams, body) ? 204 : 400).end());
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
