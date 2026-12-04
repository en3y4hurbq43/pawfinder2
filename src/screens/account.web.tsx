import { useState } from 'react';
import type { FormEvent } from 'react';
import type { User } from '@supabase/supabase-js';
import { cloud } from '../lib/pawfinder-cloud';
import { searchPlaces, type PlaceResult } from '../lib/original-apis';

export function AccountPanel({ user }: { user?: User }) {
  const [register, setRegister] = useState(false);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!cloud || busy) return;
    const fields = new FormData(event.currentTarget);
    const email = String(fields.get('email')).trim();
    const password = String(fields.get('password'));
    setBusy(true);
    try {
      const result = register
        ? await cloud.auth.signUp({ email, password, options: {
            emailRedirectTo: window.location.origin,
            data: { nombre: String(fields.get('name')).trim(), telefono: String(fields.get('phone') || '').trim(), acepto_aviso: true },
          } })
        : await cloud.auth.signInWithPassword({ email, password });
      if (result.error) { setMessage('No se pudo completar la solicitud. Revisa tus datos e intenta de nuevo.'); return; }
      setMessage(register && !result.data.session ? 'Revisa tu correo para confirmar tu cuenta.' : '');
    } catch { setMessage('El servicio de cuentas no está disponible.'); }
    finally { setBusy(false); }
  }

  if (user) return <div className="accountPanel">
    <p>{user.user_metadata.nombre || user.email}</p>
    {user.user_metadata.nombre && <p>{user.email}</p>}
    {user.user_metadata.telefono && <p>Teléfono: {user.user_metadata.telefono}</p>}
    <button className="quiet" onClick={async () => {
      const result = await cloud?.auth.signOut();
      if (result?.error) setMessage('No se pudo cerrar la sesión.');
    }}>Cerrar sesión</button>
    {message && <p role="status">{message}</p>}
  </div>;

  return <div className="accountPanel">
    <p>Estás usando PawFinder como invitado.</p>
    {cloud ? <form onSubmit={submit}>
      {register && <label>Nombre<input name="name" required maxLength={60} autoComplete="name" /></label>}
      {register && <label>Teléfono (opcional)<input name="phone" type="tel" maxLength={20} autoComplete="tel" /></label>}
      <label>Correo<input name="email" type="email" required autoComplete="email" /></label>
      <label>Contraseña<input name="password" type="password" required minLength={register ? 8 : undefined} autoComplete={register ? 'new-password' : 'current-password'} /></label>
      {register && <label className="privacyCheck"><input type="checkbox" required /> Acepto el aviso de privacidad</label>}
      {register && <details><summary>Aviso de privacidad</summary><p>Usamos tu nombre y correo para gestionar tu cuenta. Las fotos, ubicaciones aproximadas y datos de contacto que incluyas en tus avisos serán visibles para quienes consulten los reportes.</p></details>}
      <div className="profileActions">
        <button type="submit" className="primary" disabled={busy}>{register ? 'Registrarme' : 'Iniciar sesión'}</button>
        <button type="button" className="quiet" onClick={() => { setRegister(!register); setMessage(''); }}>{register ? 'Ya tengo cuenta' : 'Crear cuenta'}</button>
      </div>
    </form> : <p>El inicio de sesión requiere la configuración de Supabase.</p>}
    {message && <p role="status">{message}</p>}
  </div>;
}

export function PlaceSearch({ onSelect }: { onSelect: (place: PlaceResult) => void }) {
  const [query, setQuery] = useState('');
  const [places, setPlaces] = useState<PlaceResult[]>([]);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  return <div className="placeSearch">
    <label>Buscar lugar<input value={query} onChange={event => setQuery(event.target.value)} placeholder="Colonia, calle o lugar público" /></label>
    <button type="button" className="quiet" disabled={busy || query.trim().length < 3} onClick={async () => {
      setBusy(true);
      setMessage('');
      setPlaces([]);
      try { const result = await searchPlaces(query); setPlaces(result); if (!result.length) setMessage('No se encontraron lugares.'); }
      catch (error) { setMessage(error instanceof Error ? error.message : 'No se pudo buscar el lugar.'); }
      finally { setBusy(false); }
    }}>Buscar en el mapa</button>
    {message && <p role="status">{message}</p>}
    {places.length > 0 && <ul className="savedList">{places.map(place => <li key={place.label + place.latitude}>
      <button type="button" onClick={() => { onSelect(place); setPlaces([]); }}>{place.label}</button>
    </li>)}</ul>}
    <small>Datos de búsqueda © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a></small>
  </div>;
}
