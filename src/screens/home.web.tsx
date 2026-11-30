import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import examples from '../data/ejemplos.json';
import './home.css';

type Report = (typeof examples)[number] & { location?: { latitude: number; longitude: number } };
type InstallPrompt = Event & { prompt(): Promise<void> };

function readLocal(key: string): Report[] {
  try { return JSON.parse(localStorage.getItem(key) || '[]'); } catch { return []; }
}

function saveLocal(key: string, reports: Report[]) {
  try { localStorage.setItem(key, JSON.stringify(reports)); } catch { /* El listado sigue disponible en memoria. */ }
}

function resizePhoto(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const picture = new Image();
    picture.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Elige una foto válida.')); };
    picture.onload = () => {
      URL.revokeObjectURL(url);
      const scale = Math.min(1, 720 / Math.max(picture.width, picture.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(picture.width * scale));
      canvas.height = Math.max(1, Math.round(picture.height * scale));
      const context = canvas.getContext('2d');
      if (!context) { reject(new Error('No se pudo procesar la foto.')); return; }
      context.drawImage(picture, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL('image/jpeg', 0.68));
    };
    picture.src = url;
  });
}

export default function Home() {
  const [splash, setSplash] = useState(false);
  const [reports, setReports] = useState<Report[]>(examples);
  const [mode, setMode] = useState('demo');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('Todos');
  const [selected, setSelected] = useState<Report>();
  const [formOpen, setFormOpen] = useState(false);
  const [location, setLocation] = useState<Report['location']>();
  const [message, setMessage] = useState('');
  const [formMessage, setFormMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [install, setInstall] = useState<InstallPrompt>();
  const [installed, setInstalled] = useState(false);

  const refreshVersion = useRef(0);

  async function refresh() {
    const version = ++refreshVersion.current;
    try {
      const response = await fetch('/api/reportes', { signal: AbortSignal.timeout(5000) });
      if (!response.ok) throw new Error();
      const list: Report[] = await response.json();
      if (version !== refreshVersion.current) return;
      setReports(list);
      saveLocal('pawfinder-catalog', list);
      setMode('online');
    } catch {
      if (version !== refreshVersion.current) return;
      const cached = readLocal('pawfinder-catalog');
      const local = readLocal('pawfinder-local');
      setReports([...local, ...(cached.length ? cached : examples)]);
      setMode(cached.length || !navigator.onLine ? 'offline' : 'demo');
    }
  }

  useEffect(() => {
    if (!sessionStorage.getItem('pawfinder-welcome')) {
      setSplash(true);
      sessionStorage.setItem('pawfinder-welcome', '1');
    }
    const timer = setTimeout(() => setSplash(false), 480);
    setInstalled(matchMedia('(display-mode: standalone)').matches);
    const installEvent = (event: Event) => { event.preventDefault(); setInstall(event as InstallPrompt); };
    const installedEvent = () => { setInstalled(true); setInstall(undefined); };
    const reconnect = () => { void refresh(); };
    window.addEventListener('beforeinstallprompt', installEvent);
    window.addEventListener('appinstalled', installedEvent);
    window.addEventListener('online', reconnect);
    window.addEventListener('offline', reconnect);
    if ('serviceWorker' in navigator && !__DEV__) void navigator.serviceWorker.register('/sw.js').catch(() => {});
    void refresh();
    return () => {
      clearTimeout(timer);
      window.removeEventListener('beforeinstallprompt', installEvent);
      window.removeEventListener('appinstalled', installedEvent);
      window.removeEventListener('online', reconnect);
      window.removeEventListener('offline', reconnect);
    };
  }, []);

  function useLocation() {
    if (!navigator.geolocation) { setFormMessage('La ubicación no está disponible en este navegador.'); return; }
    setFormMessage('Solicitando ubicación…');
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      setLocation({ latitude: Number(coords.latitude.toFixed(3)), longitude: Number(coords.longitude.toFixed(3)) });
      setFormMessage('Ubicación aproximada añadida al reporte.');
    }, () => setFormMessage('No se obtuvo la ubicación. Puedes indicar la zona manualmente.'), { timeout: 8000 });
  }

  async function publish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setFormMessage('');
    try {
      const fields = new FormData(event.currentTarget);
      const file = fields.get('photo');
      if (file instanceof File && file.size > 20_000_000) throw new Error('La foto debe pesar menos de 20 MB.');
      const report = Object.fromEntries(['name', 'species', 'status', 'zone', 'description', 'contact'].map(key => [key, String(fields.get(key) || '').trim()]));
      if (!report.name || !report.zone || !report.description) throw new Error('Completa el nombre, la zona y la descripción.');
      const photo = file instanceof File && file.size ? await resizePhoto(file) : '';
      if (mode === 'demo') {
        const saved = { ...report, photo, location, id: crypto.randomUUID(), createdAt: new Date().toISOString() } as Report;
        const local = [saved, ...readLocal('pawfinder-local')];
        localStorage.setItem('pawfinder-local', JSON.stringify(local));
        setReports(previous => [saved, ...previous]);
        setMessage('Reporte guardado en este dispositivo.');
      } else {
        if (mode === 'offline') throw new Error('Recupera la conexión para publicar el reporte.');
        const response = await fetch('/api/reportes', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...report, photo, location }), signal: AbortSignal.timeout(12000),
        });
        if (!response.ok) {
          const error = await response.json().catch(() => ({}));
          throw new Error(error.error || 'No se pudo publicar el reporte. Intenta nuevamente.');
        }
        await refresh();
        setMessage('Reporte publicado.');
      }
      setFormOpen(false);
      setLocation(undefined);
      setFilter('Todos');
      setQuery('');
      if ('Notification' in window && Notification.permission === 'granted' && navigator.serviceWorker.controller) {
        void navigator.serviceWorker.ready.then(worker => worker.showNotification('PawFinder', { body: 'Tu reporte de ' + report.name + ' se guardó correctamente.', icon: '/icons/paw-192.png' })).catch(() => {});
      }
    } catch (error) {
      setFormMessage(error instanceof Error ? error.message : 'No se pudo guardar el reporte.');
    } finally { setBusy(false); }
  }

  async function enableNotifications() {
    if (!('Notification' in window) || !('serviceWorker' in navigator)) {
      setMessage('Este navegador no ofrece notificaciones para la aplicación.');
      return;
    }
    try {
      const permission = await Notification.requestPermission();
      setMessage(permission === 'granted' ? 'Recibirás una notificación cuando guardes un reporte.' : 'Las notificaciones siguen desactivadas.');
    } catch { setMessage('No se pudieron activar las notificaciones.'); }
  }

  const visible = reports.filter(report => {
    const matches = [report.name, report.zone, report.species].join(' ').toLocaleLowerCase('es').includes(query.trim().toLocaleLowerCase('es'));
    return matches && (filter === 'Todos' || report.status === filter);
  });

  return <div className="page">
    {splash && <div className="splash" aria-hidden="true"><img src="/icons/paw-192.png" alt="" /><strong>PawFinder</strong></div>}
    <header className="top"><div className="frame nav">
      <a className="brand" href="/" aria-label="PawFinder, inicio"><img src="/icons/paw-192.png" alt="" />PawFinder</a>
      <nav aria-label="Navegación principal">
        <a href="#reportes">Ver reportes</a>
        {!installed && <button className="quiet" onClick={async () => {
          if (install) { await install.prompt(); setInstall(undefined); }
          else setMessage('Abre el menú de tu navegador y elige Instalar o Añadir a la pantalla de inicio.');
        }}>Instalar</button>}
      </nav>
    </div></header>
    <main className="frame">
      <section className="hero">
        <div className="heroCopy">
          <p className="eyebrow"><span /> RED COMUNITARIA DE MASCOTAS</p>
          <h1>Más cerca<br />de volver a <em>casa.</em></h1>
          <p>Publica un aviso si tu mascota se perdió o si encontraste una. Comparte el reporte con tu comunidad.</p>
          <button className="primary" onClick={() => { setFormMessage(''); setFormOpen(true); }}>＋ Publicar reporte</button>
        </div>
        <img className="heroPhoto" src="/images/luna.jpg" alt="Perro golden retriever con collar rojo en un parque" />
      </section>
      <div className="status" aria-live="polite">
        <span><i data-online={mode === 'online'} />{mode === 'online' ? 'Conectado' : mode === 'offline' ? 'Sin conexión · reportes guardados' : 'Modo local · ejemplos y reportes de este dispositivo'}</span>
        <button className="quiet" onClick={enableNotifications}>Activar notificaciones</button>
      </div>
      {message && <p className="notice" role="status">{message} <button className="quiet" onClick={() => setMessage('')}>Cerrar</button></p>}
      <section id="reportes" aria-labelledby="reports-title">
        <div className="sectionHead">
          <div><p className="eyebrow">TABLÓN COMUNITARIO</p><h2 id="reports-title">Reportes recientes</h2></div>
          <label className="search"><span aria-hidden="true">⌕</span><input aria-label="Buscar reportes" value={query} onChange={e => setQuery(e.target.value)} placeholder="Buscar por nombre o zona" /></label>
        </div>
        <div className="filters" aria-label="Estado de los reportes">
          {[['Todos', 'Todos'], ['Perdida', 'Perdidas'], ['Encontrada', 'Encontradas']].map(([value, label]) =>
            <button key={value} aria-pressed={filter === value} onClick={() => setFilter(value)}>{label}</button>)}
        </div>
        <div className="cards">
          {visible.map(report => <button className="card" key={report.id} onClick={() => setSelected(report)}>
            <div className={'cardPhoto ' + (report.species === 'Gato' ? 'cat' : '')}>
              {report.photo ? <img src={report.photo} alt="" /> : <span aria-hidden="true">{report.species === 'Gato' ? '🐈' : report.species === 'Perro' ? '🐕' : '🐾'}</span>}
              <span className={'badge ' + (report.status === 'Encontrada' ? 'found' : '')}>{report.status}</span>
            </div>
            <div className="cardCopy"><h3>{report.name}</h3><p>{report.species} · {report.zone}</p><span>Ver reporte ↗</span></div>
          </button>)}
        </div>
        {!visible.length && <p className="notice">No hay reportes que coincidan con la búsqueda.</p>}
      </section>
    </main>
    <footer className="frame footer"><span>PawFinder · Aguascalientes</span><a href="/reportes">Listado del servidor ↗</a></footer>
    {formOpen && <div className="overlay"><section className="dialog" role="dialog" aria-modal="true" aria-labelledby="form-title">
      <div className="dialogHead"><h2 id="form-title">Publicar reporte</h2><button className="quiet" disabled={busy} onClick={() => { setFormOpen(false); setLocation(undefined); }}>Cerrar</button></div>
      <form onSubmit={publish}>
        <label>Nombre de la mascota<input name="name" required maxLength={60} placeholder="Escribe Desconocido si no sabes su nombre" autoFocus /></label>
        <div className="fields"><label>Especie<select name="species"><option>Perro</option><option>Gato</option><option>Otra</option></select></label>
        <label>Estado<select name="status"><option>Perdida</option><option>Encontrada</option></select></label></div>
        <label>Zona<input name="zone" required maxLength={100} placeholder="Colonia o punto de referencia" /></label>
        <button type="button" className="quiet location" onClick={useLocation}>⌖ Añadir ubicación aproximada</button>
        <label>Descripción<textarea name="description" required maxLength={500} rows={3} /></label>
        <label>Contacto público (opcional)<input name="contact" maxLength={100} /></label>
        <label>Foto desde la cámara o galería (opcional)<input name="photo" type="file" accept="image/*" capture="environment" /></label>
        {formMessage && <p className="notice" role="status">{formMessage}</p>}
        <button type="submit" className="primary" disabled={busy}>{busy ? 'Guardando…' : mode === 'demo' ? 'Guardar en este dispositivo' : 'Publicar reporte'}</button>
      </form>
    </section></div>}
    {selected && <div className="overlay"><section className="dialog" role="dialog" aria-modal="true" aria-labelledby="detail-title">
      <div className="dialogHead"><h2 id="detail-title">{selected.name}</h2><button className="quiet" autoFocus onClick={() => setSelected(undefined)}>Cerrar</button></div>
      {selected.photo && <img className="detailPhoto" src={selected.photo} alt={selected.name} />}
      <p><strong>{selected.status}</strong> · {selected.species} · {selected.zone}</p>
      <p>{selected.description}</p>
      {selected.location && <p>Ubicación aproximada: {selected.location.latitude}, {selected.location.longitude}</p>}
      {selected.contact && <p>Contacto: {selected.contact}</p>}
      <p className="muted">{new Date(selected.createdAt).toLocaleDateString('es-MX')}</p>
    </section></div>}
  </div>;
}
