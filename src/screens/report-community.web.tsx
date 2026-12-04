import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { cloud } from '../lib/pawfinder-cloud';

type Matchable = {
  id: string; name: string; zone: string; species: string; status: string;
  breed?: string; color?: string; resolved?: boolean; photo?: string;
  location?: { latitude: number; longitude: number };
};
type Sighting = { id: string; message: string; zone: string; created_at: string };

function nearby(first: Matchable, second: Matchable) {
  if (!first.location || !second.location) return Infinity;
  const radians = Math.PI / 180;
  const a = first.location;
  const b = second.location;
  const arc = Math.sin((b.latitude - a.latitude) * radians / 2) ** 2
    + Math.cos(a.latitude * radians) * Math.cos(b.latitude * radians)
    * Math.sin((b.longitude - a.longitude) * radians / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(Math.min(1, arc)));
}

export function ReportCommunity<T extends Matchable>({ report, reports, userId, onOpen, onResolved, onPhoto, resizePhoto }: {
  report: T; reports: T[]; userId?: string; onOpen(report: T): void; onResolved(): void;
  onPhoto(url: string): void; resizePhoto(file: File): Promise<string>;
}) {
  const [sightings, setSightings] = useState<Sighting[]>([]);
  const [owner, setOwner] = useState(false);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const remote = Boolean(cloud && userId && /^[a-f0-9-]{36}$/i.test(report.id));
  const matches = reports
    .filter(item => item.id !== report.id && item.species === report.species && item.status !== report.status && !item.resolved)
    .map(item => ({ item, distance: nearby(report, item) }))
    .filter(result => !report.resolved && result.distance <= 3)
    .sort((a, b) => a.distance - b.distance)
    .slice(0, 10);

  useEffect(() => {
    if (!cloud || !remote) return;
    const controller = new AbortController();
    const read = cloud.from('pawfinder_sightings').select('id,message,zone,created_at').eq('report_id', report.id)
      .order('created_at', { ascending: false }).limit(30).abortSignal(controller.signal);
    const owns = cloud.rpc('pawfinder_owns_report', { report: report.id }).abortSignal(controller.signal);
    void Promise.all([read, owns]).then(([rows, ownership]) => {
      if (controller.signal.aborted) return;
      if (rows.error) setMessage('No se pudieron cargar los avistamientos.');
      else setSightings(rows.data);
      setOwner(ownership.data === true);
    });
    return () => controller.abort();
  }, [report.id, remote, userId]);

  async function publish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!cloud || !remote || busy) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    const text = String(fields.get('message')).trim();
    const zone = String(fields.get('zone') || '').trim();
    if (text.length < 3) { setMessage('Escribe al menos tres caracteres.'); return; }
    setBusy(true);
    try {
      const { data, error } = await cloud.from('pawfinder_sightings')
        .insert({ report_id: report.id, message: text, zone }).select('id,message,zone,created_at').single();
      if (error) setMessage('No se pudo enviar el avistamiento.');
      else { setSightings(previous => [data, ...previous]); form.reset(); setMessage('Avistamiento enviado.'); }
    } finally { setBusy(false); }
  }

  async function addPhoto(file?: File) {
    if (!cloud || !userId || !file || busy) return;
    if (file.size > 20_000_000) { setMessage('La foto debe pesar menos de 20 MB.'); return; }
    setBusy(true);
    try {
      const blob = await (await fetch(await resizePhoto(file))).blob();
      const path = userId + '/' + report.id + '/' + crypto.randomUUID() + '.jpg';
      const bucket = cloud.storage.from('pawfinder-web-photos');
      const { error } = await bucket.upload(path, blob, { contentType: 'image/jpeg' });
      if (error) throw error;
      const result = await cloud.rpc('pawfinder_set_photo', { report: report.id, object_path: path });
      if (result.error) throw result.error;
      if (!result.data) { await bucket.remove([path]); throw new Error(); }
      onPhoto(bucket.getPublicUrl(path).data.publicUrl);
      setMessage('Foto añadida.');
    } catch { setMessage('No se pudo añadir la foto al reporte.'); }
    finally { setBusy(false); }
  }

  return <div className="communityPanel">
    <h3>Posibles coincidencias</h3>
    {matches.length ? <ul className="savedList">{matches.map(({item, distance}) => <li key={item.id}>
      <button onClick={() => onOpen(item)}>{item.name} · {item.zone} · {distance.toFixed(1)} km</button>
    </li>)}</ul> : <p>Sin coincidencias cercanas entre los reportes cargados.</p>}
    <h3>Avistamientos</h3>
    {!remote && <p>{userId ? 'Los avistamientos están disponibles en los reportes publicados con cuenta.' : 'Inicia sesión en Perfil para consultar o enviar avistamientos.'}</p>}
    {remote && <ul className="savedList">{sightings.map(item => <li key={item.id}>
      <strong>{item.zone || 'Ubicación sin especificar'}</strong> · {new Date(item.created_at).toLocaleDateString('es-MX')}<p>{item.message}</p>
    </li>)}</ul>}
    {remote && !report.resolved && <form onSubmit={publish}>
      <label>¿La viste?<textarea name="message" required maxLength={300} minLength={3} rows={2} /></label>
      <label>Zona o calle (opcional)<input name="zone" maxLength={100} /></label>
      <button className="quiet" disabled={busy}>Enviar avistamiento</button>
    </form>}
    {remote && owner && !report.resolved && <button className="quiet resolveAction" disabled={busy} onClick={async () => {
      setBusy(true);
      try {
        const result = await cloud?.rpc('pawfinder_resolve', { report: report.id });
        if (result?.data === true) { onResolved(); setMessage('Reporte marcado como resuelto.'); }
        else setMessage('No se pudo resolver el reporte.');
      } finally { setBusy(false); }
    }}>Ya apareció: marcar como resuelto</button>}
    {remote && owner && !report.resolved && !report.photo && <label className="resolveAction">Añadir una foto
      <input type="file" accept="image/*" disabled={busy} onChange={event => { void addPhoto(event.target.files?.[0]); }} />
    </label>}
    {message && <p role="status">{message}</p>}
  </div>;
}
