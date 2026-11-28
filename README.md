# urcalab.com

The static Urcalab site: landing, portfolio (`/proyectos/<slug>/`, one page per project), "Cómo trabajamos", contact form, Open Teleprompter. Vite + Handlebars, built to static HTML, served from Cloudflare Pages behind the `urcalab-apex` Worker (`urcalab.com/…`). Everything else on `urcalab.com` (`/leads`, `/login`, `/operator`, `/api`, `/assets`) stays on Wave's Rails.

Moved here from `wave/pages/urcalab` (2026-11-23). The build output was checked against the one Wave produced: same pages, same `knowledge.md`, same redirects.

## Work on it

```bash
npm ci
npm run dev          # http://localhost:5173/urcalab/
npm run validate     # project YAMLs: schema, and tenant flags if ../wave/backend exists
npm run build        # dist/ (runs validate first)
```

- `urcalab/index.html`, `proyectos/`, `contacto/`, `como-trabajamos/`, `teleprompter/`: pages. `urcalab/present.js`: presenter for the collections (labels, cards, OG images, JSON-LD). `urcalab/modules.yml` and `urcalab/projects/<slug>.yml`: the data. `collections.config.js`: schema.
- `urcalab/site.js` is the only JS entry (Umami, the "Pregúntale a Urcalab" chat, contact form).
- The project close-out checklists live in the second brain (`~/urcalab/brain/playbooks/cerrar-proyecto.md`, `agregar-proyecto-al-portafolio.md`).
- Tenant cross-check: `scripts/validate-projects.mjs` reads `~/urcalab/wave/backend/config/tenants` (or `WAVE_BACKEND_DIR`) to warn when a project lists a module whose flag is off for its tenant. In CI there is no Wave checkout, so only the schema runs.
- Screenshots (`urcalab/screens/`) are captured from a local Wave with `wave/pages/scripts/capture-screens.mjs`; copy the results here.
- The Vatio agent's knowledge entry `proyectos` comes from `dist/urcalab/proyectos/knowledge.md` (copy it to `wave/agents/urcalab/kb/proyectos.md`).

## Deploy (GitHub Actions)

| Workflow | When | What |
|----------|------|------|
| `.github/workflows/deploy.yml` | push to `main` | `npm run build`, `wrangler pages deploy dist --project-name=urcalab-site`, purge the apex cache |
| `.github/workflows/deploy-apex.yml` | manual | deploy the `urcalab-apex` Worker (routes, prefixes, redirects in `urcalab/apex.config.js`) and purge |

Needs the repo secrets `OP_SERVICE_ACCOUNT_TOKEN` (reads Cloudflare's token from 1Password, item Urcalab › Cloudflare), `VITE_TURNSTILE_SITE_KEY` and `APEX_CACHE_PURGE_TOKEN`; the Mailgun ones are optional (`continue-on-error`).

## Moved from Wave (2026-11-27)

The site used to be `wave/pages/urcalab`, served from the Pages project `wave-pages`. Since 2026-11-27 it is this repo, deployed to the Pages project `urcalab-site`, and the apex Worker `urcalab-apex` points `urcalab.com` at it (previous Worker version: `fe8bb951`). The cache purge token is in 1Password (Urcalab › Cloudflare › `APEX_CACHE_PURGE_TOKEN`) and in this repo's secrets.
