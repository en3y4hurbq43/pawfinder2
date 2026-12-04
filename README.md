# PawFinder

Aplicación web progresiva para publicar y consultar reportes de mascotas perdidas y encontradas en Aguascalientes.

## Ejecutar

Requiere Node.js 22.13 o posterior con npm.

```sh
npm ci
npm run build
npm start
```

Abre la URL que imprime `npm start`. El puerto inicial es 8080. Si está ocupado, el servidor prueba los siguientes hasta el 8090. La API y la vista HTML del servidor funcionan en el mismo puerto. El servidor guarda los reportes en `data/pawfinder.db`.

Puedes configurar `PORT`, `HOST` y `PAWFINDER_DB`. Si defines `PORT`, el servidor usa ese puerto. Por ejemplo, en PowerShell ejecuta `$env:PORT = '8092'` y luego `npm start`.

Para habilitar el catálogo remoto en local, configura `PAWFINDER_DOG_API_KEY` y `PAWFINDER_CAT_API_KEY` en `data/breeds.env`. El servidor lee ese archivo al iniciar. Git ignora el directorio `data/`.

## Funcionalidad

- Publicación de reportes con nombre, especie, estado, zona y descripción. Se puede añadir contacto público, una foto y una ubicación aproximada.
- Tablón con búsqueda, filtros, detalle y listado HTML del servidor en `/reportes`.
- API propia con `GET /api/reportes` y `POST /api/reportes`. Los tres reportes incluidos inicialmente son ejemplos.
- El Service Worker guarda los archivos de la aplicación. El navegador conserva el último listado descargado. La consulta sin conexión requiere haber abierto antes la versión compilada. Para publicar en el servidor se necesita conexión.
- La instalación y las notificaciones dependen del navegador. La confirmación de publicación usa una notificación local cuando el usuario concede permiso. En un móvil compatible, el selector de imagen puede abrir la cámara.
- Para instalar o probar el Service Worker usa la compilación y el servidor de producción en localhost o HTTPS.

El ZIP de referencia aportó Expo SDK 57, Expo Router, React y TypeScript. PawFinder usa SQLite en el servidor local y Supabase en Expo Hosting. Cuando el servidor de API no está disponible, el navegador puede mostrar un catálogo local.

## Expo Hosting

El proyecto de Expo está vinculado a `@axel616s/pawfinder`. Para preparar un despliegue que permita publicar reportes:

1. Aplica [el esquema de PawFinder](supabase/001_pawfinder_reports.sql) desde el editor SQL del proyecto de Supabase.
2. Configura `PAWFINDER_SUPABASE_URL` y `PAWFINDER_SUPABASE_SECRET_KEY` en el entorno `production` del proyecto de Expo. Guarda la clave con visibilidad `Sensitive` y úsala únicamente en el servidor. Configura `PAWFINDER_PUBLIC_ORIGIN` con el dominio de producción, sin la barra final.
3. Genera la versión web y publícala.

```sh
npm run build:hosting
npx eas-cli@latest deploy --export-dir dist-expo --environment production --prod
```

La compilación de hosting empaqueta el frontend, el Service Worker y las rutas `/api/reportes` y `/reportes`. Usa la URL de producción que devuelve Expo.

### Cuentas y APIs de PawFinder

Aplica también `supabase/002_pawfinder_cuentas.sql` y `supabase/003_pawfinder_fotos.sql`. Para compilar el cliente con cuentas, define `EXPO_PUBLIC_PAWFINDER_SUPABASE_URL` y `EXPO_PUBLIC_PAWFINDER_SUPABASE_KEY` en `.env.local`. La segunda variable admite únicamente la clave publicable. Configura en Supabase la URL de la app como destino permitido para confirmar cuentas por correo.

Para probar las funciones de Supabase y la ruta `/api/lugares` en local, ejecuta `npm run build:hosting` y `npx expo serve dist-expo` con las variables privadas del servidor. El comando `npm start` ejecuta la variante con SQLite.

Razas consulta The Dog API y The Cat API, con un catálogo local si el proveedor falla. Configura `PAWFINDER_DOG_API_KEY` y `PAWFINDER_CAT_API_KEY` como variables privadas del servidor para habilitar el catálogo remoto. MyMemory traduce un extracto del texto al solicitarlo. El mapa usa OpenStreetMap. La búsqueda de lugares consulta Nominatim al pulsar el botón y comparte un límite de una solicitud cada 1,1 segundos entre las instancias que usan la misma base. `PAWFINDER_GEOCODER_URL` permite configurar otro servidor Nominatim.

## Comprobaciones

```sh
npm run typecheck
npm run lint
npm run build
```
