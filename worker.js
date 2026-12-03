// Cloudflare: the Worker serves the site's files, and one Durable Object holds every room (the same rooms.js as server.js).
// Deploy: wrangler deploy   Try it locally: wrangler dev
import { DurableObject } from 'cloudflare:workers';
import { openStream, postMessage } from './rooms.js';

export class Rooms extends DurableObject {
  async fetch(req) {
    const params = new URL(req.url).searchParams;
    if (req.method === 'GET') {
      const { readable, writable } = new TransformStream(), w = writable.getWriter(), enc = new TextEncoder();
      let close = null, ping = 0;
      const gone = () => { clearInterval(ping); close?.(); close = null; }; // the player left: their stream stops taking writes
      const client = { write: (t) => w.write(enc.encode(t)).catch(gone), end: () => w.close().catch(() => {}) };
      close = openStream(params, client, null);
      if (close) { ping = setInterval(() => client.write(': ping\n\n'), 25000); req.signal?.addEventListener('abort', gone); }
      return new Response(readable, { headers: { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' } });
    }
    if (req.method === 'POST') {
      const body = await req.text();
      return new Response(null, { status: body.length <= 4096 && postMessage(params, body) ? 204 : 400 });
    }
    return new Response(null, { status: 405 });
  }
}

export default {
  fetch(req, env) {
    if (new URL(req.url).pathname === '/room') return env.ROOMS.get(env.ROOMS.idFromName('all')).fetch(req);
    return env.ASSETS.fetch(req);
  },
};
