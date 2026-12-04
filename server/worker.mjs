import { handleAppRequest } from './app.mjs';

function staticResponse(request) {
  if (!['GET', 'HEAD'].includes(request.method)) return new Response(null, { status: 405 });
  const { pathname } = new URL(request.url);
  const path = pathname === '/' ? '/index.html' : pathname;
  const asset = Object.hasOwn(assets, path) ? assets[path] : undefined;
  if (!asset) return new Response('Página no encontrada.', { status: 404 });
  const [type, encoded] = asset;
  const body = request.method === 'HEAD' ? null : Uint8Array.from(atob(encoded), character => character.charCodeAt(0));
  return new Response(body, { headers: { 'Content-Type': type, 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' } });
}

export default {
  async fetch(request, env) {
    const store = {
      async find(id) {
        const row = await env.DB.prepare('SELECT payload FROM reports WHERE id = ?').bind(id).first();
        return row && JSON.parse(row.payload);
      },
      async list() {
        const { results } = await env.DB.prepare('SELECT payload FROM reports ORDER BY created_at DESC LIMIT 100').all();
        return results.map(row => JSON.parse(row.payload));
      },
      async add(report) {
        await env.DB.prepare('INSERT INTO reports VALUES (?, ?, ?)')
          .bind(report.id, report.createdAt, JSON.stringify(report)).run();
      },
    };
    try {
      return await handleAppRequest(request, store) || staticResponse(request);
    } catch (error) {
      console.error(error);
      return Response.json({ error: 'El servicio de reportes no está disponible.' }, { status: 503 });
    }
  },
};
