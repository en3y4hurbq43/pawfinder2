import examples from '../src/data/ejemplos.json' with { type: 'json' };

const MAX_BODY = 500_000;
const escapeHtml = value => String(value).replace(/[&<>"']/g, character =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
const json = (body, status = 200) => Response.json(body, {
  status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
});

async function boundedJson(request) {
  if (!request.body) throw new Error('Cuerpo vacío.');
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let size = 0;
  let body = '';
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BODY) {
      void reader.cancel().catch(() => {});
      throw new Error('El reporte excede el tamaño permitido.');
    }
    body += decoder.decode(value, { stream: true });
  }
  return JSON.parse(body + decoder.decode());
}

function validate(input) {
  if (!input || typeof input !== 'object') throw new Error('Reporte inválido.');
  function field(key, label, max, required = true) {
    const value = typeof input[key] === 'string' ? input[key].trim() : '';
    if ((required && !value) || value.length > max) throw new Error('Revisa el campo ' + label + '.');
    return value;
  }
  const name = field('name', 'nombre', 60);
  const zone = field('zone', 'zona', 100);
  const description = field('description', 'descripción', 500);
  const contact = field('contact', 'contacto', 100, false);
  const species = field('species', 'especie', 10);
  const status = field('status', 'estado', 12);
  if (!['Perro', 'Gato', 'Otra'].includes(species) || !['Perdida', 'Encontrada'].includes(status)) {
    throw new Error('El estado o la especie no son válidos.');
  }
  const photo = field('photo', 'foto', 380_000, false);
  if (photo && !/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(photo)) throw new Error('Formato de foto inválido.');
  let location;
  if (input.location !== undefined) {
    const { latitude, longitude } = input.location || {};
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) {
      throw new Error('Ubicación inválida.');
    }
    location = { latitude: Number(latitude.toFixed(3)), longitude: Number(longitude.toFixed(3)) };
  }
  const breed = field('breed', 'raza', 100, false);
  const color = field('color', 'color', 60, false);
  const size = field('size', 'tamaño', 30, false);
  return { name, zone, description, contact, species, status, photo, location, breed, color, size, id: crypto.randomUUID(), createdAt: new Date().toISOString() };
}

function serverPage(reports) {
  const rows = reports.map(item =>
    '<article><h2>' + escapeHtml(item.name) + '</h2><strong>' + escapeHtml(item.status) +
    '</strong> · ' + escapeHtml(item.species) + ' · ' + escapeHtml(item.zone) +
    '<p>' + escapeHtml(item.description) + '</p></article>').join('');
  return '<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Reportes | PawFinder</title><style>body{margin:0;background:#f8f7f2;color:#15392f;font:1rem system-ui}main{max-width:720px;padding:24px;margin:auto}article{border:1px solid #cbd9cc;border-radius:12px;padding:16px;margin:12px 0;background:#fffdf8;overflow-wrap:anywhere}h2{margin:0 0 8px}a{color:inherit}</style></head><body><main><a href="/">Volver a PawFinder</a><h1>Reportes recientes</h1>' + rows + '</main></body></html>';
}

export async function handleAppRequest(request, store, publicOrigin) {
  const { pathname, origin, searchParams } = new URL(request.url);
  if (pathname !== '/api/reportes' && pathname !== '/reportes') return null;
  if (request.method === 'GET') {
    const id = pathname === '/api/reportes' ? searchParams.get('id') : null;
    if (id !== null) {
      const example = examples.find(report => report.id === id);
      if (example) return json(example);
      if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)) {
        return json({ error: 'Reporte no encontrado.' }, 404);
      }
      const report = await store.find(id);
      return report ? json(report) : json({ error: 'Reporte no encontrado.' }, 404);
    }
    const reports = [...await store.list(), ...examples];
    return pathname === '/api/reportes' ? json(reports) : new Response(serverPage(reports), {
      headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
    });
  }
  if (pathname !== '/api/reportes' || request.method !== 'POST') return json({ error: 'Método no permitido.' }, 405);
  const sender = request.headers.get('origin');
  if (sender && sender !== origin && sender !== publicOrigin) return json({ error: 'Origen no permitido.' }, 403);
  if (request.headers.get('content-type')?.split(';')[0] !== 'application/json') return json({ error: 'Usa el formato JSON.' }, 415);
  let report;
  try { report = validate(await boundedJson(request)); }
  catch { return json({ error: 'Revisa los campos y el tamaño de la foto.' }, 400); }
  if (request.headers.has('authorization') && store.getOwner) {
    const owner = await store.getOwner(request);
    if (!owner) return json({ error: 'Vuelve a iniciar sesión para publicar.' }, 401);
    await store.add(report, owner);
  } else {
    await store.add(report);
  }
  return json(report, 201);
}
