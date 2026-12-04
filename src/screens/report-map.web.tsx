import { useEffect, useRef, useState } from 'react';
import type { Map as LeafletMap } from 'leaflet';
import examples from '../data/ejemplos.json';
import 'leaflet/dist/leaflet.css';

type LocatedReport = {
  id: string;
  name: string;
  zone: string;
  status: string;
  location?: { latitude: number; longitude: number };
};

const city: [number, number] = [21.8818, -102.2916];
const exampleIds = new Set(examples.map(report => report.id));

export function ReportMap<T extends LocatedReport>({ reports, initialReport, onOpen, onPick }: {
  reports: T[];
  initialReport?: string;
  onOpen?: (report: T) => void;
  onPick?: (position: { latitude: number; longitude: number }) => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const resetView = useRef<() => void>(undefined);
  const [ready, setReady] = useState(false);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let map: LeafletMap | undefined;
    setReady(false);
    setUnavailable(false);

    void import('leaflet').then(leaflet => {
      if (cancelled || !container.current) return;
      const instance = leaflet.map(container.current, { scrollWheelZoom: false });
      map = instance;
      instance.setView(city, 12);
      if (onPick) instance.on('click', event => onPick({ latitude: event.latlng.lat, longitude: event.latlng.lng }));
      leaflet.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      }).addTo(instance);

      const groups = new Map<string, { point: [number, number]; reports: T[] }>();
      for (const report of reports) {
        const position = report.location;
        if (!position || !Number.isFinite(position.latitude) || !Number.isFinite(position.longitude)) continue;
        const point: [number, number] = [position.latitude, position.longitude];
        const key = point.join(',');
        const group = groups.get(key);
        if (group) group.reports.push(report);
        else groups.set(key, { point, reports: [report] });
      }

      resetView.current = () => {
        const points = [...groups.values()].map(group => group.point);
        if (points.length > 0) instance.fitBounds(leaflet.latLngBounds(points), { padding: [36, 36], maxZoom: 15, animate: false });
        else instance.setView(city, 12, { animate: false });
      };
      resetView.current();

      for (const { point, reports: atPoint } of groups.values()) {
        const multiple = atPoint.length > 1;
        const found = atPoint.every(report => report.status === 'Encontrada');
        const title = multiple ? atPoint.length + ' reportes en esta ubicación' : atPoint[0].name + ' · ' + atPoint[0].status;
        const icon = document.createElement('span');
        icon.textContent = multiple ? String(atPoint.length) : found ? '✓' : '!';
        const marker = leaflet.marker(point, {
          title,
          alt: title,
          icon: leaflet.divIcon({
            className: 'reportPin ' + (multiple ? 'group' : found ? 'found' : 'lost'),
            html: icon,
            iconSize: [32, 32],
            iconAnchor: [16, 32],
            popupAnchor: [0, -26],
          }),
        }).addTo(instance);

        const popup = document.createElement('div');
        popup.className = 'mapPopup';
        for (const report of atPoint) {
          const button = document.createElement('button');
          button.type = 'button';
          button.textContent = report.name;
          button.onclick = () => onOpen?.(report);
          const meta = document.createElement('small');
          meta.textContent = (exampleIds.has(report.id) ? 'Ejemplo · ' : '') + report.status + ' · ' + report.zone;
          popup.append(button, meta);
        }
        marker.bindPopup(popup);
        if (initialReport && atPoint.some(report => report.id === initialReport)) {
          instance.setView(point, 15, { animate: false });
          marker.openPopup();
        }
      }
      setReady(true);
    }).catch(() => { if (!cancelled) setUnavailable(true); });

    return () => {
      cancelled = true;
      resetView.current = undefined;
      map?.remove();
    };
  }, [reports, initialReport, onOpen, onPick]);

  if (onPick) return <div>
    <p>Elige un punto aproximado para el reporte.</p>
    {unavailable && <p role="status">No se pudo abrir el mapa.</p>}
    <div ref={container} className="reportMap placePickerMap" aria-label="Selector de ubicación" />
  </div>;

  return <section className="appPanel" aria-labelledby="map-title">
    <div className="mapHeading">
      <div><h1 id="map-title">Mapa de reportes</h1><p>Selecciona un marcador para ver el aviso.</p></div>
      <button className="quiet" disabled={!ready} onClick={() => resetView.current?.()}>Ver todos</button>
    </div>
    <ul className="mapLegend" aria-label="Leyenda del mapa">
      <li><span className="legendDot lost">!</span> Perdida</li>
      <li><span className="legendDot found">✓</span> Encontrada</li>
      <li><span className="legendDot group">2</span> Varios avisos en un punto</li>
    </ul>
    {!reports.some(report => report.location) && <p className="notice">Todavía no hay reportes con ubicación. Puedes añadirla al publicar.</p>}
    {unavailable && <p className="notice" role="status">No se pudo abrir el mapa. Puedes consultar los avisos en Reportes.</p>}
    <div ref={container} className="reportMap" aria-label="Mapa de OpenStreetMap" />
  </section>;
}
