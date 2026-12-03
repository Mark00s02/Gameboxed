// Self-check for room seats and move relaying. Run: node server.check.js
import assert from 'node:assert/strict';
import { joinRoom, relay } from './server.js';

const q = (o) => new URLSearchParams(o);
assert.match(joinRoom(q({ code: 'ABCD', game: 'chess', id: 'player1' })).error, /No room/);
const a = joinRoom(q({ code: 'abcd', game: 'chess', id: 'player1', create: '1' }));
assert.equal(a.seat, 0);
assert.equal(joinRoom(q({ code: 'ABCD', game: 'ttt', id: 'player2' })).error, 'Room ABCD is playing chess, not ttt');
assert.equal(joinRoom(q({ code: 'ABCD', game: 'chess', id: 'player2' })).seat, 1);
assert.equal(joinRoom(q({ code: 'ABCD', game: 'chess', id: 'player3' })).seat, null); // third person watches
assert.equal(joinRoom(q({ code: 'ABCD', game: 'chess', id: 'player1' })).seat, 0); // reconnect keeps the seat
assert.match(joinRoom(q({ code: 'A/../', game: 'chess', id: 'player1' })).error, /Bad/);

const room = a.room;
assert.equal(relay(room, 'player1', { type: 'move', move: { from: 'e2', to: 'e4' } }), true);
assert.equal(relay(room, 'player3', { type: 'move', move: 1 }), false); // spectators can't play
assert.equal(relay(room, 'player1', { type: 'hack' }), false);
assert.deepEqual(room.log, [{ type: 'move', move: { from: 'e2', to: 'e4' }, seat: 0 }]);
assert.equal(room.started, false);
relay(room, 'player2', { type: 'reset' });
assert.deepEqual(room.log, []);
assert.equal(room.started, true);
joinRoom(q({ code: 'ABCD', game: 'chess', id: 'player2', name: ' <b>Sam</b> ' }));
assert.equal(room.names[1], 'bSam/b'); // no HTML gets through
const four = joinRoom(q({ code: 'FOUR', game: 'snakes', id: 'p1aaaa', create: '1', players: '4' }));
assert.equal(four.room.seats.length, 4);
assert.equal(joinRoom(q({ code: 'FOURB', game: 'chess', id: 'p1aaaa', create: '1', players: '4' })).room.seats.length, 2); // chess stays 2
for (const [k, who] of ['p2aaaa', 'p3aaaa', 'p4aaaa'].entries()) assert.equal(joinRoom(q({ code: 'FOUR', game: 'snakes', id: who })).seat, k + 1);
assert.equal(joinRoom(q({ code: 'FOUR', game: 'snakes', id: 'p5aaaa' })).seat, null);
// bingo: a lobby that grows a seat for everyone who joins
assert.equal(joinRoom(q({ code: 'BING', game: 'bingo', id: 'host01', create: '1' })).seat, 0);
for (let k = 1; k < 60; k++) assert.equal(joinRoom(q({ code: 'BING', game: 'bingo', id: 'guest' + String(k).padStart(2, '0') })).seat, k);
assert.equal(joinRoom(q({ code: 'BING', game: 'bingo', id: 'guest60' })).seat, null); // full at 60
assert.equal(joinRoom(q({ code: 'BING', game: 'bingo', id: 'guest07' })).seat, 7); // rejoin keeps the seat
console.log('server checks passed');
