import { useCallback, useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import type { User } from '@supabase/supabase-js';
import examples from '../data/ejemplos.json';
import { BreedCatalog } from './explore.web';
import { ReportMap } from './report-map.web';
import { AccountPanel, PlaceSearch } from './account.web';
import { ReportCommunity } from './report-community.web';
import { cloud } from '../lib/pawfinder-cloud';
import { reversePlace } from '../lib/original-apis';
import './home.css';

type Report = Omit<(typeof examples)[number], 'location'> & { location?: { latitude: number; longitude: number }; breed?: string; color?: string; size?: string; resolved?: boolean };
type InstallPrompt = Event & { prompt(): Promise<void> };
const sections = [['Mapa', '⌖'], ['Reportes', '▤'], ['Razas', '🐾'], ['Perfil', '◉']] as const;
type Section = (typeof sections)[number][0];
const noReports: Report[] = [];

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
  const [speciesFilter, setSpeciesFilter] = useState('');
  const [selected, setSelected] = useState<Report>();
  const [savedReports, setSavedReports] = useState<Report[]>([]);
  const [sharedId, setSharedId] = useState('');
  const [detailMessage, setDetailMessage] = useState('');
  const [shareLink, setShareLink] = useState('');
  const [mapReport, setMapReport] = useState<Report>();
  const [user, setUser] = useState<User>();
  const [zone, setZone] = useState('');
  const [showPlaceSearch, setShowPlaceSearch] = useState(false);
  const [showMapPicker, setShowMapPicker] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [location, setLocation] = useState<Report['location']>();
  const [message, setMessage] = useState('');
  const [formMessage, setFormMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [install, setInstall] = useState<InstallPrompt>();
  const [installed, setInstalled] = useState(false);
  const [section, setSection] = useState<Section>('Mapa');
  const page = useRef<HTMLDivElement>(null);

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
    const auth = cloud?.auth.onAuthStateChange((_event, session) => setUser(session?.user));
    setSavedReports(readLocal('pawfinder-saved'));
    const readSharedLink = () => setSharedId(new URLSearchParams(window.location.hash.slice(1)).get('aviso') || '');
    readSharedLink();
    window.addEventListener('hashchange', readSharedLink);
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
      auth?.data.subscription.unsubscribe();
      window.removeEventListener('hashchange', readSharedLink);
      window.removeEventListener('beforeinstallprompt', installEvent);
      window.removeEventListener('appinstalled', installedEvent);
      window.removeEventListener('online', reconnect);
      window.removeEventListener('offline', reconnect);
    };
  }, []);

  useEffect(() => {
    if (!sharedId) return;
    const knownReport = reports.find(report => report.id === sharedId) ?? savedReports.find(report => report.id === sharedId);
    if (knownReport) {
      setSelected(knownReport);
      return;
    }
    const controller = new AbortController();
    void fetch('/api/reportes?' + new URLSearchParams({ id: sharedId }), { signal: controller.signal })
      .then(async response => {
        if (response.status === 404) throw new Error('El reporte de este enlace ya no está disponible.');
        if (!response.ok) throw new Error('No se pudo abrir el reporte.');
        const report: Report = await response.json();
        if (!controller.signal.aborted) setSelected(report);
      }).catch(error => {
        if (!controller.signal.aborted) setMessage(error instanceof TypeError ? 'Conéctate a internet para abrir este reporte.' : error.message);
      });
    return () => controller.abort();
  }, [sharedId, reports, savedReports]);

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
      const report = Object.fromEntries(['name', 'species', 'status', 'zone', 'description', 'contact', 'breed', 'color', 'size'].map(key => [key, String(fields.get(key) || '').trim()]));
      if (!report.zone || !report.description) throw new Error('Completa la zona y la descripción.');
      if (!report.name) report.name = 'Mascota sin nombre';
      const photo = file instanceof File && file.size ? await resizePhoto(file) : '';
      if (mode === 'demo') {
        const saved = { ...report, photo, location, id: crypto.randomUUID(), createdAt: new Date().toISOString() } as Report;
        const local = [saved, ...readLocal('pawfinder-local')];
        localStorage.setItem('pawfinder-local', JSON.stringify(local));
        setReports(previous => [saved, ...previous]);
        setMessage('Reporte guardado en este dispositivo.');
      } else {
        if (mode === 'offline') throw new Error('Recupera la conexión para publicar el reporte.');
        const session = await cloud?.auth.getSession();
        const token = session?.data.session?.access_token;
        const headers = new Headers({ 'Content-Type': 'application/json' });
        if (token) headers.set('Authorization', 'Bearer ' + token);
        const response = await fetch('/api/reportes', {
          method: 'POST', headers,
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
      navigate('Reportes');
      setLocation(undefined);
      setFilter('Todos');
      setSpeciesFilter('');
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

  function navigate(next: Section) {
    setSection(next);
    page.current?.scrollTo({ top: 0 });
  }

  function openReportForm() {
    setFormMessage('');
    setZone('');
    setShowPlaceSearch(false);
    setShowMapPicker(false);
    setFormOpen(true);
  }

  const pickMapLocation = useCallback((point: { latitude: number; longitude: number }) => {
    setLocation({ latitude: Number(point.latitude.toFixed(3)), longitude: Number(point.longitude.toFixed(3)) });
    setFormMessage('Ubicación aproximada añadida al reporte.');
    setShowMapPicker(false);
  }, []);

  async function installApp() {
    if (install) { await install.prompt(); setInstall(undefined); }
    else setMessage('Abre el menú de tu navegador y elige Instalar o Añadir a la pantalla de inicio.');
  }

  const openDetail = useCallback((report: Report) => {
    setSelected(report);
    setDetailMessage('');
    setShareLink('');
  }, []);

  function closeDetail() {
    setSelected(undefined);
    setShareLink('');
    setDetailMessage('');
    if (sharedId) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
      setSharedId('');
    }
  }

  function toggleSaved(report: Report) {
    const isSaved = savedReports.some(item => item.id === report.id);
    const snapshot = { ...report, photo: report.photo.startsWith('data:') ? '' : report.photo };
    const next = isSaved ? savedReports.filter(item => item.id !== report.id) : [snapshot, ...savedReports];
    try {
      localStorage.setItem('pawfinder-saved', JSON.stringify(next));
      setSavedReports(next);
      setDetailMessage(isSaved ? 'Reporte eliminado de guardados.' : 'Reporte guardado en este dispositivo.');
    } catch {
      setDetailMessage('No se pudo guardar el reporte en este dispositivo.');
    }
  }

  async function shareReport(report: Report) {
    if (readLocal('pawfinder-local').some(item => item.id === report.id)) {
      setDetailMessage('Este reporte solo existe en este dispositivo.');
      return;
    }
    const url = new URL('/', window.location.origin);
    url.hash = new URLSearchParams({ aviso: report.id }).toString();
    setShareLink(url.href);
    try {
      await navigator.clipboard.writeText(url.href);
      setDetailMessage('Enlace copiado.');
    } catch {
      setDetailMessage('Selecciona el enlace para copiarlo.');
    }
  }

  const visible = reports.filter(report => {
    const matches = [report.name, report.zone, report.species, report.breed, report.color].join(' ').toLocaleLowerCase('es').includes(query.trim().toLocaleLowerCase('es'));
    return matches && (!speciesFilter || report.species === speciesFilter) && (filter === 'Todos' || report.status === filter);
  });

  return <div className="page" ref={page}>
    {splash && <div className="splash" aria-hidden="true"><img src="/icons/paw-192.png" alt="" /><strong>PawFinder</strong></div>}
    <header className="top"><div className="frame nav">
      <button className="brand" aria-label="PawFinder, inicio" onClick={() => navigate('Mapa')}><img src="/icons/paw-192.png" alt="" />PawFinder <span>· {section}</span></button>
      <nav className="appNav" aria-label="Navegación principal">
        {sections.map(([name, icon]) => <button key={name} aria-pressed={section === name} onClick={() => navigate(name)}>
          <span aria-hidden="true">{icon}</span>{name}
        </button>)}
      </nav>
      {(section === 'Mapa' || section === 'Reportes') && <button className="primary reportAction" onClick={openReportForm}>＋ Reportar</button>}
    </div></header>
    <main className="frame">
      <div className="status" aria-live="polite">
        <span><i data-online={mode === 'online'} />{mode === 'online' ? 'Conectado' : mode === 'offline' ? 'Sin conexión · reportes guardados' : 'Modo local · ejemplos y reportes de este dispositivo'}</span>
      </div>
      {message && <p className="notice" role="status">{message} <button className="quiet" onClick={() => setMessage('')}>Cerrar</button></p>}
      {section === 'Reportes' && <section id="reportes" aria-labelledby="reports-title">
        <div className="sectionHead">
          <h2 id="reports-title">Reportes recientes</h2>
          <label className="search"><span aria-hidden="true">⌕</span><input aria-label="Buscar reportes" value={query} onChange={e => setQuery(e.target.value)} placeholder="Nombre, zona, raza o color" /></label>
        </div>
        <div className="filters" aria-label="Estado de los reportes">
          {[['Todos', 'Todos'], ['Perdida', 'Perdidas'], ['Encontrada', 'Encontradas']].map(([value, label]) =>
            <button key={value} aria-pressed={filter === value} onClick={() => setFilter(value)}>{label}</button>)}
          <select aria-label="Filtrar por especie" value={speciesFilter} onChange={event => setSpeciesFilter(event.target.value)}>
            <option value="">Todas las especies</option><option>Perro</option><option>Gato</option><option>Otra</option>
          </select>
        </div>
        <div className="reportList">
          {visible.map(report => <button className="reportRow" key={report.id} onClick={() => openDetail(report)}>
            <div className={'reportThumb ' + (report.species === 'Gato' ? 'cat' : '')}>
              {report.photo ? <img src={report.photo} alt="" /> : <span aria-hidden="true">{report.species === 'Gato' ? '🐈' : report.species === 'Perro' ? '🐕' : '🐾'}</span>}
            </div>
            <div className="reportSummary">
              <span className={'badge ' + (report.status === 'Encontrada' || report.resolved ? 'found' : '')}>{report.resolved ? 'Resuelto' : report.status}</span>
              <h3>{report.name}</h3>
              <p>{report.species} · {report.zone}</p>
            </div>
            <span className="reportChevron" aria-hidden="true">›</span>
          </button>)}
        </div>
        {!visible.length && <p className="notice">No hay reportes que coincidan con la búsqueda.</p>}
      </section>}
      {section === 'Mapa' && <ReportMap reports={mapReport && !reports.some(report => report.id === mapReport.id) ? [mapReport, ...reports] : reports} initialReport={mapReport?.id} onOpen={openDetail} />}
      {section === 'Razas' && <BreedCatalog />}
      {section === 'Perfil' && <section className="appPanel" aria-labelledby="profile-title">
        <h1 id="profile-title">Perfil</h1>
        <AccountPanel user={user} />
        <div className="profileActions">
          <button className="quiet" onClick={enableNotifications}>Activar notificaciones</button>
          {!installed && <button className="quiet" onClick={installApp}>Instalar PawFinder</button>}
          {installed && <span>PawFinder está instalado.</span>}
        </div>
        <h2 className="savedTitle">Reportes guardados</h2>
        {savedReports.length ? <ul className="savedList">{savedReports.map(report => <li key={report.id}>
          <button onClick={() => openDetail(reports.find(item => item.id === report.id) ?? report)}>
            <strong>{report.name}</strong><span>{report.zone}</span>
          </button>
        </li>)}</ul> : <p>Abre un reporte y elige Guardar para encontrarlo aquí.</p>}
      </section>}
    </main>
    {section === 'Reportes' && <footer className="frame footer"><span>PawFinder · Aguascalientes</span><a href="/reportes">Listado del servidor</a></footer>}
    {formOpen && <div className="overlay"><section className="dialog" role="dialog" aria-modal="true" aria-labelledby="form-title">
      <div className="dialogHead"><h2 id="form-title">Publicar reporte</h2><button className="quiet" disabled={busy} onClick={() => { setFormOpen(false); setLocation(undefined); }}>Cerrar</button></div>
      <form onSubmit={publish}>
        <label>Nombre de la mascota (opcional)<input name="name" maxLength={60} autoFocus /></label>
        <div className="fields"><label>Especie<select name="species"><option>Perro</option><option>Gato</option><option>Otra</option></select></label>
        <label>Estado<select name="status"><option>Perdida</option><option>Encontrada</option></select></label></div>
        <div className="fields"><label>Raza<input name="breed" maxLength={100} /></label>
        <label>Color<input name="color" maxLength={60} /></label></div>
        <label>Tamaño<select name="size"><option value="">Sin especificar</option><option>Pequeño</option><option>Mediano</option><option>Grande</option></select></label>
        <label>Zona<input name="zone" required value={zone} onChange={event => setZone(event.target.value)} maxLength={100} placeholder="Colonia o punto de referencia" /></label>
        <button type="button" className="quiet location" onClick={useLocation}>⌖ Añadir ubicación aproximada</button>
        <button type="button" className="quiet location" onClick={() => setShowMapPicker(!showMapPicker)}>{showMapPicker ? 'Cerrar selector' : 'Elegir en el mapa'}</button>
        {showMapPicker && <ReportMap reports={noReports} onPick={pickMapLocation} />}
        {location && <button type="button" className="quiet location" onClick={async () => {
          setFormMessage('Buscando dirección aproximada…');
          try {
            const address = await reversePlace(location);
            setZone(address.slice(0, 100));
            setFormMessage('Dirección aproximada añadida al reporte.');
          } catch (error) { setFormMessage(error instanceof Error ? error.message : 'No se pudo obtener la dirección.'); }
        }}>Obtener dirección del punto</button>}
        <button type="button" className="quiet location" onClick={() => setShowPlaceSearch(!showPlaceSearch)}>{showPlaceSearch ? 'Cerrar búsqueda de lugares' : 'Buscar lugar'}</button>
        {showPlaceSearch && <PlaceSearch onSelect={place => {
          setZone(place.label.slice(0, 100));
          setLocation({ latitude: Number(place.latitude.toFixed(3)), longitude: Number(place.longitude.toFixed(3)) });
          setFormMessage('Ubicación aproximada añadida al reporte.');
          setShowPlaceSearch(false);
        }} />}
        <label>Descripción<textarea name="description" required maxLength={500} rows={3} /></label>
        <label>Contacto público (opcional)<input name="contact" maxLength={100} /></label>
        <label>Foto desde la cámara o galería (opcional)<input name="photo" type="file" accept="image/*" capture="environment" /></label>
        {formMessage && <p className="notice" role="status">{formMessage}</p>}
        <button type="submit" className="primary" disabled={busy}>{busy ? 'Guardando…' : mode === 'demo' ? 'Guardar en este dispositivo' : 'Publicar reporte'}</button>
      </form>
    </section></div>}
    {selected && <div className="overlay"><section className="dialog" role="dialog" aria-modal="true" aria-labelledby="detail-title">
      <div className="dialogHead"><h2 id="detail-title">{selected.name}</h2><button className="quiet" autoFocus onClick={closeDetail}>Cerrar</button></div>
      {selected.photo && <img className="detailPhoto" src={selected.photo} alt={selected.name} />}
      <p><strong>{selected.resolved ? 'Resuelto' : selected.status}</strong> · {selected.species} · {selected.zone}</p>
      {(selected.breed || selected.color || selected.size) && <p>{[selected.breed, selected.color, selected.size].filter(Boolean).join(' · ')}</p>}
      <p>{selected.description}</p>
      {selected.location && <p>Ubicación aproximada: {selected.location.latitude}, {selected.location.longitude}</p>}
      {selected.contact && <p>Contacto: {selected.contact}</p>}
      <p className="muted">{new Date(selected.createdAt).toLocaleDateString('es-MX')}</p>
      <div className="profileActions">
        <button className="quiet" onClick={() => toggleSaved(selected)}>{savedReports.some(report => report.id === selected.id) ? 'Quitar de guardados' : 'Guardar reporte'}</button>
        <button className="quiet" onClick={() => void shareReport(selected)}>Compartir enlace</button>
        {selected.location && <button className="quiet" onClick={() => { setMapReport(selected); closeDetail(); navigate('Mapa'); }}>Ver en mapa</button>}
      </div>
      {detailMessage && <p className="notice" role="status">{detailMessage}</p>}
      {shareLink && <label className="shareField">Enlace del reporte<input readOnly value={shareLink} onFocus={event => event.target.select()} /></label>}
      <ReportCommunity key={selected.id + (user?.id || '')} report={selected} reports={reports} userId={user?.id} onOpen={openDetail}
        resizePhoto={resizePhoto} onPhoto={photo => { setSelected({ ...selected, photo }); void refresh(); }} onResolved={() => {
        setSelected({ ...selected, resolved: true });
        void refresh();
      }} />
    </section></div>}
  </div>;
}
