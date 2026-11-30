import { ScrollViewStyleReset } from 'expo-router/html';
import type { PropsWithChildren } from 'react';

export default function Root({ children }: PropsWithChildren) {
  return <html lang="es">
    <head>
      <meta charSet="utf-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1" />
      <meta name="theme-color" content="#103c31" />
      <meta name="description" content="Reportes comunitarios de mascotas perdidas y encontradas." />
      <title>PawFinder | Mascotas perdidas y encontradas</title>
      <link rel="manifest" href="/manifest.webmanifest" />
      <link rel="apple-touch-icon" href="/icons/paw-192.png" />
      <ScrollViewStyleReset />
    </head>
    <body>{children}</body>
  </html>;
}
