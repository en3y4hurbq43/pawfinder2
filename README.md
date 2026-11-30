# PawFinder

Aplicación web progresiva para publicar y consultar reportes de mascotas perdidas y encontradas en Aguascalientes.

## Ejecutar

Requiere Node.js 22.13 o posterior con npm.

```sh
npm ci
npm run build
npm start
```

Abre [PawFinder](http://localhost:8080). La API y la vista HTML del servidor funcionan en el mismo puerto. El servidor guarda los reportes en `data/pawfinder.db`. Puedes configurar `PORT`, `HOST` y `PAWFINDER_DB`.

## Funcionalidad

- Publicación de reportes con nombre, especie, estado, zona y descripción. Se puede añadir contacto público, una foto y una ubicación aproximada.
- Tablón con búsqueda, filtros, detalle y listado HTML del servidor en `/reportes`.
- API propia con `GET /api/reportes` y `POST /api/reportes`. Los tres reportes incluidos inicialmente son ejemplos.
- El Service Worker guarda los archivos de la aplicación. El navegador conserva el último listado descargado. La consulta sin conexión requiere haber abierto antes la versión compilada. Para publicar en el servidor se necesita conexión.
- La instalación y las notificaciones dependen del navegador. La confirmación de publicación usa una notificación local cuando el usuario concede permiso. En un móvil compatible, el selector de imagen puede abrir la cámara.
- Para instalar o probar el Service Worker usa la compilación y el servidor de producción en localhost o HTTPS.

El ZIP de referencia aportó Expo SDK 57, Expo Router, React y TypeScript. PawFinder usa una API propia sobre SQLite local y un adaptador de Cloudflare D1 para Sites. El build de desarrollo de Expo puede mostrar el modo local cuando se ejecuta sin el servidor de API.

## Comprobaciones

```sh
npm run typecheck
npm run lint
npm run build
```
