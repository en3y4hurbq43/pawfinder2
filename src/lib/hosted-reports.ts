import { handleAppRequest } from '../../server/app.mjs';

type Payload = Record<string, unknown>;
function withPublicPhoto(payload: Payload) {
  const host = process.env.PAWFINDER_SUPABASE_URL;
  if (!host || typeof payload.photoPath !== 'string') return payload;
  const path = payload.photoPath.split('/').map(encodeURIComponent).join('/');
  return { ...payload, photo: new URL('/storage/v1/object/public/pawfinder-web-photos/' + path, host).href };
}

async function supabase(options: RequestInit = {}, query = '') {
  const url = process.env.PAWFINDER_SUPABASE_URL;
  const key = process.env.PAWFINDER_SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error('Almacenamiento remoto sin configurar.');

  const headers = new Headers(options.headers);
  headers.set('apikey', key);
  if (key.startsWith('eyJ')) headers.set('Authorization', 'Bearer ' + key);
  const response = await fetch(new URL('/rest/v1/pawfinder_reports' + query, url), {
    ...options,
    headers,
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error('Supabase respondió con código ' + response.status + '.');
  return response;
}

const store = {
  async getOwner(request: Request) {
    const url = process.env.PAWFINDER_SUPABASE_URL;
    const key = process.env.PAWFINDER_SUPABASE_AUTH_KEY || process.env.PAWFINDER_SUPABASE_SECRET_KEY;
    const authorization = request.headers.get('authorization');
    if (!url || !key || !authorization?.startsWith('Bearer ')) return;
    const response = await fetch(new URL('/auth/v1/user', url), {
      headers: { apikey: key, authorization },
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return;
    const user = await response.json() as { id?: string };
    return user.id;
  },
  async find(id: string) {
    const response = await supabase({}, '?select=payload&id=eq.' + encodeURIComponent(id));
    const rows = await response.json() as { payload: Payload }[];
    return rows[0] && withPublicPhoto(rows[0].payload);
  },
  async list() {
    const response = await supabase({}, '?select=payload&order=created_at.desc&limit=100');
    const rows = await response.json() as { payload: Payload }[];
    return rows.map(row => withPublicPhoto(row.payload));
  },
  async add(report: { id: string; createdAt: string }, owner?: string) {
    await supabase({
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify({ id: report.id, created_at: report.createdAt, payload: report, ...(owner ? { owner_id: owner } : {}) }),
    });
  },
};

export async function serveReports(request: Request) {
  try {
    return await handleAppRequest(request, store, process.env.PAWFINDER_PUBLIC_ORIGIN) ?? new Response(null, { status: 404 });
  } catch (error) {
    console.error(error instanceof Error ? error.message : 'Error de almacenamiento.');
    return Response.json({ error: 'El servicio de reportes no está disponible.' }, { status: 503 });
  }
}
