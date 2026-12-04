export type Species = 'Perros' | 'Gatos';
export type Breed = { name: string; description: string; image?: string };
export type PlaceResult = { latitude: number; longitude: number; label: string };

export async function loadBreeds(species: Species, signal: AbortSignal): Promise<Breed[]> {
  const animal = species === 'Perros' ? 'dog' : 'cat';
  const response = await fetch('/api/razas?' + new URLSearchParams({ animal }), { signal });
  if (!response.ok) throw new Error('Catálogo temporalmente no disponible.');
  const rows = await response.json() as {
    name: string; temperament?: string; description?: string; reference_image_id?: string;
  }[];
  if (!Array.isArray(rows)) throw new Error('Respuesta del catálogo inválida.');
  return rows.filter(row => typeof row.name === 'string').map(row => ({
    name: row.name,
    description: row.description || row.temperament || '',
    image: row.reference_image_id && 'https://cdn2.the' + animal + 'api.com/images/' + encodeURIComponent(row.reference_image_id) + '.jpg',
  }));
}

export async function translateBreed(text: string) {
  const q = text.slice(0, 150);
  const response = await fetch('https://api.mymemory.translated.net/get?' + new URLSearchParams({ q, langpair: 'en|es' }), { signal: AbortSignal.timeout(7000) });
  if (response.status === 429) throw new Error('MyMemory agotó su cuota de traducciones. Intenta más tarde.');
  const result = await response.json() as { responseStatus: number; responseData?: { translatedText?: string } };
  if (!response.ok || result.responseStatus !== 200 || !result.responseData?.translatedText) throw new Error('Traducción no disponible.');
  return result.responseData.translatedText;
}

const placeCache = new Map<string, PlaceResult[]>();
let lastSearchAt = 0;

export async function reversePlace(point: { latitude: number; longitude: number }) {
  const params = new URLSearchParams({ lat: String(point.latitude), lon: String(point.longitude) });
  const response = await fetch('/api/lugares?' + params, { signal: AbortSignal.timeout(12000) });
  if (response.status === 429) throw new Error('Espera un momento antes de buscar de nuevo.');
  const place = await response.json() as { display_name?: string };
  if (!response.ok || !place.display_name) throw new Error('No se pudo obtener una dirección aproximada.');
  return place.display_name;
}

export async function searchPlaces(query: string): Promise<PlaceResult[]> {
  const q = query.trim();
  const cached = placeCache.get(q);
  if (cached) return cached;
  if (Date.now() - lastSearchAt < 1100) throw new Error('Espera un momento antes de buscar de nuevo.');
  lastSearchAt = Date.now();
  const response = await fetch('/api/lugares?' + new URLSearchParams({ q }), { signal: AbortSignal.timeout(12000) });
  if (response.status === 429) throw new Error('Espera un momento antes de buscar de nuevo.');
  if (!response.ok) throw new Error('La búsqueda de lugares no está disponible.');
  const rows = await response.json() as { lat: string; lon: string; display_name: string }[];
  const result = rows.map(row => ({ latitude: Number(row.lat), longitude: Number(row.lon), label: row.display_name }))
    .filter(row => Number.isFinite(row.latitude) && Number.isFinite(row.longitude));
  if (placeCache.size >= 50) placeCache.clear();
  placeCache.set(q, result);
  return result;
}
