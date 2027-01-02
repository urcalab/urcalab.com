/**
 * Static collections per landing: YAML files → one Handlebars page per item at build.
 *
 * Read by plugins/emit-static-collections.js (pages, OG images, sitemap URLs)
 * and by scripts/validate-projects.mjs (schema + tenant cross-check, runs on `npm run build`).
 *
 * Per landing slug:
 *   origin        absolute origin for canonical URLs (the apex host)
 *   assetsOrigin  where /assets/… are served from in production (og:image needs absolute URLs)
 *   pages         Vite HTML entries under pages/<slug>/ that receive the collections context
 *   assets        stylesheet / script the generated item pages reuse (hashed URLs are read
 *                 from the built first entry in `pages`; dev serves /<slug>/<file>)
 *   present       module (relative to pages/<slug>/) whose default export enriches the raw
 *                 items for the templates and builds the OG images; see urcalab/present.js
 *   collections   name → { dir | file, template, urlPrefix, schema }
 *     dir         one YAML file per item (item.slug must equal the file name)
 *     file        one YAML list with every item (e.g. modules.yml)
 *     template    Handlebars file under pages/<slug>/, NOT a Vite entry; omit it for a data-only
 *                 collection (no item pages: the items still reach every template, schema still runs)
 *     urlPrefix   item pages land at dist/<slug><urlPrefix>/<item-slug>/index.html
 *     schema      small declarative check: required / types / enums / patterns / refs
 *                 (dot paths; `refs` says the values must be slugs of another collection)
 */
const VERTICALS = ["fitness", "salones", "salud", "comunidad", "comercio", "saas", "propio"]
const PRODUCTS = ["urcalab", "urcafit", "wave", "vatio", "custom", "own"]

export default {
  urcalab: {
    origin: "https://urcalab.com",
    assetsOrigin: "https://urcalab-com.pages.dev",
    pages: [
      "index.html",
      "proyectos/index.html",
      "contacto/index.html",
      "como-trabajamos/index.html",
      "teleprompter/index.html",
      "teleprompter/privacidad/index.html",
      "404.html"
    ],
    assets: { stylesheet: "main.css", script: "site.js" },
    present: "present.js",
    collections: {
      // Platform modules: data only since 2026-10-25 (no /modulos/ pages). Projects list them in
      // `modules`, validate-projects.mjs cross-checks them against the tenant flags, and their
      // names show as plain text on the project pages and in proyectos/knowledge.md.
      modulos: {
        file: "modules.yml",
        schema: {
          required: ["slug", "name", "blurb", "pack"],
          types: {
            slug: "string",
            name: "string",
            short: "string",
            blurb: "string",
            synonyms: "string[]",
            pack: "string"
          },
          enums: { pack: ["core", "fitness", "community", "commerce"] },
          patterns: { slug: "^[a-z0-9_]+$" }
        }
      },
      proyectos: {
        dir: "projects",
        template: "proyectos/show.html",
        urlPrefix: "/proyectos",
        schema: {
          required: [
            "slug",
            "name",
            "client",
            "vertical",
            "product",
            "status",
            "platforms",
            "modules",
            "story.problem",
            "story.solution"
          ],
          types: {
            slug: "string",
            name: "string",
            client: "string",
            tenant: "string",
            since: "string",
            platforms: "string[]",
            modules: "string[]",
            keywords: "string[]",
            highlights: "string[]",
            screens: "string[]",
            links: "object",
            brand: "object",
            "brand.logo": "string",
            "brand.icon": "string",
            story: "object",
            tagline: "string",
            testimonial: "object",
            flag_exceptions: "object",
            order: "number"
          },
          enums: {
            vertical: VERTICALS,
            product: PRODUCTS,
            status: ["live", "demo", "building"],
            platforms: ["ios", "android", "web", "whatsapp"]
          },
          patterns: {
            slug: "^[a-z0-9-]+$",
            since: "^\\d{4}-\\d{2}$"
          },
          refs: { modules: "modulos" }
        }
      }
    }
  }
}
