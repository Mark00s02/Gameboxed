// Runs the chess opponent off the main thread so the 3D view stays smooth while it thinks.
import { Chess } from 'https://unpkg.com/chess.js@1.4.0/dist/esm/chess.js';
import { bestMove } from './chess-ai.js';

onmessage = (e) => postMessage(bestMove(new Chess(e.data.fen), e.data.depth, e.data.noise));
