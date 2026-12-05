import { facebookUrl, type Contact } from './contact';

export function LandingPage({ contact }: { contact: Contact }) {
  return (
    <div className="landing">
      <a href="#contenido" className="skip-link sr-only focus:not-sr-only">Ir al contenido</a>

      <header className="site-header">
        <div className="shell header-inner">
          <a href="#inicio" aria-label="VegyFresh, inicio" className="brand">
            <img src="/marca.png" alt="" width="40" height="40" />
            <span>VegyFresh</span>
          </a>
          <nav aria-label="Navegación principal">
            <a className="nav-link nav-home" href="#inicio">Inicio</a>
            <a className="nav-link nav-service" href="#servicio">Cómo empezar <span aria-hidden="true">↗</span></a>
          </nav>
        </div>
      </header>

      <main id="contenido">
        <section id="inicio" aria-labelledby="hero-title" className="hero">
          <div className="shell hero-inner">
            <h1 id="hero-title">
              Abastece tu cocina <span>sin salir a comprar</span>
            </h1>
            <p className="hero-description">
              Cada vuelta al mercado te quita tiempo para preparar el servicio. Dinos qué frutas y verduras necesita tu restaurante y te las llevamos directo a tu cocina.
            </p>

            <div className="contact-action">
              {contact.href ? (
                <a href={contact.href} rel="noreferrer" aria-label={`${contact.label} por WhatsApp`} className="button button-primary">
                  {contact.label} <span aria-hidden="true">↗</span>
                </a>
              ) : (
                <>
                  <button type="button" disabled aria-describedby="whatsapp-pending" className="button button-primary">
                    {contact.label} <span aria-hidden="true">↗</span>
                  </button>
                  <p id="whatsapp-pending" className="contact-note">Próximamente disponible.</p>
                </>
              )}
            </div>
          </div>

          <figure id="recorrido" data-reparto className="route-card">
            <div className="route-image">
              <img data-reparto-poster src="/productos.jpg" alt="" width="1440" height="960" />
              <canvas data-reparto-canvas aria-hidden="true" width="1440" height="540" hidden className="reparto-canvas"></canvas>
              <button data-reparto-toggle hidden type="button" className="route-toggle" aria-label="Reproducir animación" />
            </div>
            <figcaption className="sr-only">En una sola toma, un pedido sale del local de VegyFresh, pasa por el Palacio de Bellas Artes y el Ángel de la Independencia, y llega a un restaurante de Ciudad de México.</figcaption>
            <script type="module" src="/reparto.js"></script>
          </figure>
        </section>

        <section id="servicio" aria-labelledby="service-title" className="shell service">
          <h2 id="service-title">Empecemos por tu punto de entrega</h2>
          <div className="service-grid">
            <div className="service-card">
              <h3>Consulta la cobertura</h3>
              <p>Compártenos la colonia y el punto de entrega de tu negocio. Así confirmamos si podemos incluirte en nuestra ruta.</p>
              {contact.href && (
                <a href={contact.href} rel="noreferrer" aria-label={`${contact.label} por WhatsApp`} className="button button-primary">
                  {contact.label} <span aria-hidden="true">↗</span>
                </a>
              )}
            </div>
            <div className="service-card">
              <h3>Cuéntanos qué necesita tu cocina</h3>
              <p>Podemos platicar por llamada o coordinar una visita para conocer lo que necesita tu cocina.</p>
            </div>
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <div className="shell footer-inner">
          <a href="#inicio" className="brand">
            <img src="/marca.png" alt="" width="36" height="36" />
            <span>VegyFresh</span>
          </a>
          <a href={facebookUrl} rel="noreferrer" className="footer-link">VegyFresh en Facebook <span aria-hidden="true">↗</span></a>
        </div>
      </footer>
    </div>
  );
}
