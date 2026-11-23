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

## Cutover from Wave (not done yet)

The site still runs from `wave/pages/urcalab` through the Pages project `wave-pages` (`pages.urcalab.com`). **Do not delete it from Wave until this site is live**: a Pages deploy from Wave without `urcalab/` would take `urcalab.com` down.

1. Create the Pages project `urcalab-site` (Cloudflare → Workers & Pages, direct upload, production branch `main`). Git integration off. If you want another name or a custom domain (instead of `urcalab-site.pages.dev`), change `--project-name` in `deploy.yml`, `DEFAULT_PAGES_ORIGIN` / `DEFAULT_PAGES_PUBLIC_ORIGIN` in `apex/scripts/list-apexes.mjs`, `assetsOrigin` in `collections.config.js` and the `preconnect` links in `urcalab/**/*.html`.
2. Push this branch (`wave-landing`) to `github.com/urcalab/urcalab.com`, replacing `main` (the old site stays in history), add the secrets above, and run `Deploy urcalab.com`. Check `https://urcalab-site.pages.dev/urcalab/`.
3. Run `Deploy apex Worker (urcalab.com)` manually: it points `urcalab.com` at the new Pages project. Check `urcalab.com`, `/proyectos/`, `/contacto/` (the form posts to Rails `/leads`) and the chat.
4. In Wave: delete `pages/urcalab/`, `pages/plugins/emit-urcalab-knowledge.js`, its entries in `pages/vite.config.ts` and `pages/collections.config.js`, `deploy:apex:urcalab` in `pages/package.json`, and the Urcalab sections of `pages/README.md`, `pages/AGENTS.md` and `docs/`.
