const providers = {
  dog: { url: 'https://api.thedogapi.com/v1/breeds', key: () => process.env.PAWFINDER_DOG_API_KEY },
  cat: { url: 'https://api.thecatapi.com/v1/breeds', key: () => process.env.PAWFINDER_CAT_API_KEY },
};

export async function serveBreeds(request) {
  const name = new URL(request.url).searchParams.get('animal');
  if (name !== 'dog' && name !== 'cat') return Response.json([], { status: 400 });
  const provider = providers[name];
  const key = provider.key();
  if (!key) return Response.json([], { status: 503 });
  try {
    const upstream = await fetch(provider.url, { headers: { 'x-api-key': key }, signal: AbortSignal.timeout(6500), redirect: 'error' });
    if (!upstream.ok) return Response.json([], { status: 502 });
    const data = await upstream.json();
    if (!Array.isArray(data)) return Response.json([], { status: 502 });
    const rows = data.filter(row => typeof row?.name === 'string').map(row => ({
      name: row.name,
      description: typeof row.description === 'string' ? row.description : row.temperament,
      reference_image_id: row.reference_image_id,
    }));
    return Response.json(rows, { headers: { 'Cache-Control': 'public, max-age=86400' } });
  } catch { return Response.json([], { status: 503 }); }
}
