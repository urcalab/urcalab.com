# urcalab.com

The static Urcalab site: landing, portfolio (`/proyectos/<slug>/`, one page per project), "Cómo trabajamos", Open Teleprompter. Every call to action opens WhatsApp; there is no contact page (`/contacto` redirects to the home's WhatsApp section). Vite + Handlebars, built to static HTML, served from Cloudflare Pages behind the `urcalab-apex` Worker (`urcalab.com/…`). Urcalab's app lives on `app.urcalab.com` (Wave's Rails). `urcalab.com` passes to it only what is not the site's: `/leads`, payment webhooks and `/api` answer there, and the app's old page links redirect to `app.urcalab.com`.

Moved here from `wave/pages/urcalab` (2026-11-23). The build output was checked against the one Wave produced: same pages, same `knowledge.md`, same redirects.

## Work on it

```bash
npm ci
npm run dev          # http://localhost:5173/urcalab/
npm run validate     # project YAMLs: schema, and tenant flags if ../wave/backend exists
npm run build        # dist/ (runs validate first)
```

- `urcalab/index.html`, `proyectos/`, `como-trabajamos/`, `teleprompter/`: pages. `urcalab/present.js`: presenter for the collections (labels, cards, OG images, JSON-LD). `urcalab/modules.yml` and `urcalab/projects/<slug>.yml`: the data. `collections.config.js`: schema.
- `urcalab/site.js` is the only JS entry (Umami, the "Pregúntale a Urcalab" chat, WhatsApp buttons).
- The project close-out checklists live in the second brain (`~/urcalab/brain/playbooks/cerrar-proyecto.md`, `agregar-proyecto-al-portafolio.md`).
- Tenant cross-check: `scripts/validate-projects.mjs` reads `~/urcalab/wave/backend/config/tenants` (or `WAVE_BACKEND_DIR`) to warn when a project lists a module whose flag is off for its tenant. In Cloudflare's build there is no Wave checkout, so only the schema runs.
- Screenshots (`urcalab/screens/`) are captured from a local Wave with `scripts/capture-screens.mjs` of the `urcafit.com` repo; copy the results here.
- The Vatio agent's knowledge entry `proyectos` comes from `dist/urcalab/proyectos/knowledge.md` (copy it to `wave/agents/urcalab/kb/proyectos.md`).

## Deploy (Cloudflare Pages, connected to this repo)

| Piece | What it does |
|-------|--------------|
| Pages project `urcalab-com` | Connected to this repo through the Cloudflare GitHub app: every push to `main` runs `npm run build` and publishes `dist/` at `urcalab-com.pages.dev/urcalab/…`. Other branches get preview URLs. No GitHub Actions, no repo secrets. `VITE_TURNSTILE_SITE_KEY` (public) is a variable of the Pages project. |
| Worker `urcalab-apex` | Runs on `urcalab.com/*`: serves `/` and the prefixes in `urcalab/apex.config.js` from the Pages project, with or without a query string (`?utm_source=…`, `?fbclid=…`), and passes everything else to Rails. HTML is cached 5 minutes, so a deploy shows up within that. |

The Worker is deployed by hand, only when its code or config changes (a new prefix or redirect in `apex.config.js`):

```bash
export CLOUDFLARE_API_TOKEN=… CLOUDFLARE_ACCOUNT_ID=…   # 1Password › Urcalab › Cloudflare
npm run deploy:apex
```

`npm run apex:purge` (with `APEX_CACHE_PURGE_TOKEN` from the same item) drops the cached HTML at once instead of waiting the 5 minutes.

## Moved from Wave (2026-11-27)

The site used to be `wave/pages/urcalab`, served from the Pages project `wave-pages`. Since 2026-11-27 it is this repo; since 2026-11-30 Cloudflare builds it (Pages project `urcalab-com`, which replaced the direct-upload project `urcalab-site` and its GitHub Actions deploy).
