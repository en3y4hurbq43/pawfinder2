const cache = new Map<string, { data: unknown; expires: number }>();

export async function GET(request: Request) {
  const input = new URL(request.url).searchParams;
  const q = input.get('q')?.trim() ?? '';
  const lat = input.get('lat');
  const lon = input.get('lon');
  const reverse = lat !== null && lon !== null;
  if (reverse ? !lat || !lon || !Number.isFinite(Number(lat)) || !Number.isFinite(Number(lon)) || Math.abs(Number(lat)) > 90 || Math.abs(Number(lon)) > 180 : q.length < 3 || q.length > 120) {
    return Response.json([], { status: 400 });
  }
  const norm = reverse ? 'reverse:' + Number(lat).toFixed(3) + ',' + Number(lon).toFixed(3) : 'search:' + q.toLocaleLowerCase('es');
  const cached = cache.get(norm);
  if (cached && cached.expires > Date.now()) return Response.json(cached.data);
  const url = process.env.PAWFINDER_SUPABASE_URL;
  const key = process.env.PAWFINDER_SUPABASE_SECRET_KEY;
  const endpoint = process.env.PAWFINDER_GEOCODER_URL || 'https://nominatim.openstreetmap.org';
  const publicOrigin = process.env.PAWFINDER_PUBLIC_ORIGIN || 'https://pawfinder.expo.app';
  if (!url || !key) return Response.json([], { status: 503 });
  try {
    const headers = new Headers({ apikey: key, 'Content-Type': 'application/json' });
    if (key.startsWith('eyJ')) headers.set('Authorization', 'Bearer ' + key);
    const slot = await fetch(new URL('/rest/v1/rpc/pawfinder_claim_geocode', url), {
      method: 'POST', headers, body: '{}', signal: AbortSignal.timeout(5000),
    });
    if (!slot.ok) return Response.json([], { status: 503 });
    if (await slot.json() !== true) return Response.json([], { status: 429 });
    const params = new URLSearchParams(reverse
      ? { lat: Number(lat).toFixed(3), lon: Number(lon).toFixed(3), zoom: '16', format: 'jsonv2', 'accept-language': 'es' }
      : { q: q + ', Aguascalientes, México', format: 'jsonv2', limit: '5', countrycodes: 'mx', 'accept-language': 'es' });
    const result = await fetch(endpoint.replace(/\/$/, '') + (reverse ? '/reverse?' : '/search?') + params, {
      headers: { 'User-Agent': 'PawFinder-PWA/1.0 (+' + publicOrigin + ')' },
      signal: AbortSignal.timeout(6500),
    });
    if (!result.ok) return Response.json([], { status: 503 });
    const data: unknown = await result.json();
    if (reverse ? !data || typeof data !== 'object' || !('display_name' in data) : !Array.isArray(data)) return Response.json([], { status: 503 });
    if (cache.size >= 100) cache.delete(cache.keys().next().value!);
    cache.set(norm, { data, expires: Date.now() + 24 * 60 * 60_000 });
    return Response.json(data);
  } catch { return Response.json([], { status: 503 }); }
}
