export default {
  workerName: "urcalab-apex",
  host: "urcalab.com",
  zone: "urcalab.com",
  // Static site paths served from Pages (emit-static-collections + Vite entries); none of them
  // exists in Rails routes. Adding a prefix needs `npm run deploy:apex` (README) so the Worker
  // knows it; everything else (/leads, /login, /operator, /api, /assets) stays on Rails.
  // /modulos and /soluciones have no pages since 2026-10-25, nor /acceso since 2026-10-28 ("Acceso
  // clientes" goes straight to /login), nor /contacto since 2027-01-02 (every call to action opens
  // WhatsApp), but they stay routed to Pages, so the `redirects` below
  // (Pages _redirects, followed by the Worker) answer their published URLs.
  // /telemprompter (misspelled) only exists for its redirect to /teleprompter/.
  pagesPrefixes: ["/", "/proyectos", "/modulos", "/soluciones", "/como-trabajamos", "/contacto", "/acceso", "/teleprompter", "/telemprompter"],
  // Generated item URLs (/proyectos/<slug>/) join the sitemap from the plugin; these are the
  // hand-written entries.
  staticPaths: ["/", "/proyectos/", "/como-trabajamos/", "/teleprompter/", "/teleprompter/privacidad/"],
  // 301s for retired URLs (apex paths; "/x/*" covers /x, /x/ and everything below it). Written
  // into dist/_redirects under /urcalab/ by emit-apex-seo; the apex Worker passes the Pages
  // redirect on with its Location rewritten to the apex host.
  redirects: {
    "/soluciones/*": "/",
    "/modulos/*": "/proyectos/",
    "/acceso/*": "/login",
    "/contacto/*": "/#empezar",
    "/telemprompter/*": "/teleprompter/",
    "/proyectos/chao600/*": "/proyectos/",
    "/proyectos/centrodelduelobosques/*": "/proyectos/",
    "/proyectos/vatio/*": "/proyectos/",
    "/proyectos/wave-platform/*": "/proyectos/"
  },
  includeProducts: false
}
