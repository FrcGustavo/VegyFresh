import { createRootRoute, HeadContent, Outlet } from '@tanstack/react-router';
import styles from '../styles.css?url';

const siteUrl = 'https://vegyfresh.mx/';
const title = 'VegyFresh | Entrega de frutas y verduras para restaurantes';
const description = 'Ahorra la vuelta al mercado. Recibe las frutas y verduras que necesita tu cocina en la Roma, la Condesa y colonias cercanas de Ciudad de México.';

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { name: 'description', content: description },
      { name: 'referrer', content: 'no-referrer' },
      { title },
      { property: 'og:type', content: 'website' },
      { property: 'og:locale', content: 'es_MX' },
      { property: 'og:title', content: title },
      { property: 'og:description', content: description },
      { property: 'og:url', content: siteUrl },
      { property: 'og:image', content: new URL('productos.jpg', siteUrl).href },
      { property: 'og:image:alt', content: 'Una caja de frutas y verduras frescas' },
    ],
    links: [
      { rel: 'canonical', href: siteUrl },
      { rel: 'icon', type: 'image/png', href: '/marca.png' },
      { rel: 'stylesheet', href: styles },
    ],
  }),
  component: Root,
});

function Root() {
  return (
    <html lang="es-MX">
      <head><HeadContent /></head>
      <body><Outlet /></body>
    </html>
  );
}
