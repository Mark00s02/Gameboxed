// Small chess opponent: alpha-beta search over chess.js moves, scored by how much each move gains
// (material, promotion, centralisation) so the search never has to scan the whole board.
const VALUE = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
const center = (sq) => 3.5 - Math.max(Math.abs(sq.charCodeAt(0) - 100.5), Math.abs(+sq[1] - 4.5)); // 0 at the edge .. 3 in the middle

function gain(m) {
  let d = 0;
  if (m.captured) d += VALUE[m.captured];
  if (m.promotion) d += VALUE[m.promotion] - VALUE.p;
  if (m.piece !== 'k') d += (center(m.to) - center(m.from)) * (m.piece === 'p' ? 4 : 8);
  if (m.piece === 'p') d += 3;
  return d;
}

const play = (game, m) => game.move({ from: m.from, to: m.to, promotion: m.promotion });

// Score for the side to move, relative to now. Captures keep being searched past depth 0 so it sees recaptures.
function search(game, depth, alpha, beta, ply) {
  let moves = game.moves({ verbose: true });
  if (!moves.length) return game.inCheck() ? -100000 + ply : 0;
  if (depth <= 0) {
    moves = moves.filter((m) => m.captured || m.promotion);
    if (!moves.length || depth < -3) return 0;
    if (0 >= beta) return 0; // standing pat: not capturing is allowed
    alpha = Math.max(alpha, 0);
  }
  moves.sort((a, b) => gain(b) - gain(a));
  let best = depth <= 0 ? 0 : -Infinity;
  for (const m of moves) {
    const d = gain(m);
    play(game, m);
    const v = d - search(game, depth - 1, d - beta, d - alpha, ply + 1);
    game.undo();
    if (v > best) best = v;
    if (v > alpha) alpha = v;
    if (alpha >= beta) break;
  }
  return best;
}

export function bestMove(game, depth = 3, noise = 6) { // noise in centipawns: big noise means it misjudges moves
  let best = null, bestV = -Infinity;
  for (const m of game.moves({ verbose: true })) {
    const d = gain(m);
    play(game, m);
    const v = d - search(game, depth - 1, -Infinity, d - bestV + noise, 1) + Math.random() * noise; // a little noise so games differ
    game.undo();
    if (v > bestV) { bestV = v; best = m; }
  }
  return best && { from: best.from, to: best.to, promotion: best.promotion };
}
