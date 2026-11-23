/**
 * Emit static collection pages (YAML → Handlebars) for the landings in collections.config.js.
 *
 * Build: for each collection writes dist/<slug><urlPrefix>/<item-slug>/index.html from the
 *        collection's template, copies the images the presenter resolved into dist/assets/,
 *        and registers the item URLs for the sitemap (plugins/generated-urls.js → emit-apex-seo.js).
 * Entries: the Vite HTML entries listed in `pages` (e.g. urcalab/proyectos/index.html) get the
 *        same context (items, shared data, …) through transformIndexHtml, so they are fully
 *        server-rendered and work without JS.
 * Dev:   serves the item pages through middleware; YAML / template
 *        edits are picked up on the next request (the presenter module needs a restart).
 *
 * Templates (`template`) are NOT Vite entries — like products/show.html — so their CSS/JS
 * URLs come from the built first entry in `pages` (hashed /assets/… in build, /<slug>/… in dev).
 */

import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, extname, join, relative, resolve } from "node:path"
import { clearGeneratedPaths, registerGeneratedPaths } from "./generated-urls.js"
import { renderOgImage } from "./og-image.js"
import {
  DEV_BUFFER_PREFIX,
  collectionsConfigEntry,
  collectionsSlugs,
  createAssetResolver,
  itemPath,
  loadCollections,
  loadPresenter,
  renderCollectionTemplate
} from "./static-collections.js"

const BUFFER_MIME = { ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".svg": "image/svg+xml" }

/**
 * @typedef {{
 *   slug: string,
 *   entry: object,
 *   view: { shared: object, collections: Record<string, object[]> },
 *   assetFiles: Map<string, string>,
 *   pages: { collection: string, config: object, item: object, path: string }[],
 *   generatedPaths: string[]
 * }} Site
 */

/**
 * @param {string} slug
 * @param {{ root: string, command: string }} options
 * @returns {Promise<Site>}
 */
async function buildSite(slug, { root, command }) {
  const loaded = loadCollections(slug, { root })
  if (loaded.errors.length > 0) {
    throw new Error(
      `[collections] ${slug}: ${loaded.errors.length} data error(s)\n  - ${loaded.errors.join("\n  - ")}`
    )
  }

  const entry = loaded.entry
  const { assetUrl, assetUrlForBuffer, files, buffers } = createAssetResolver({ slug, root, command })
  const ogCacheDir = resolve(root, ".cache", "og")

  /** Render an OG card and register it as an asset; returns its public URL. */
  async function ogImage(name, spec) {
    const png = await renderOgImage(spec, { cacheDir: ogCacheDir })
    return assetUrlForBuffer(`og-${name}.png`, png)
  }

  const presenter = await loadPresenter(slug, root)
  const view = await presenter({
    collections: loaded.collections,
    base: `/${slug}`,
    origin: entry.origin || "",
    assetsOrigin: command === "build" ? entry.assetsOrigin || "" : "",
    assetUrl,
    assetUrlForBuffer,
    ogImage,
    sourcePath: (rel) => resolve(root, slug, rel),
    command
  })

  /** @type {Site["pages"]} */
  const pages = []
  for (const [name, config] of Object.entries(entry.collections)) {
    // A collection without `template` is data only (rendered inside other pages, no item pages).
    if (!config.template) continue
    const items = view.collections?.[name] || loaded.collections[name].items
    for (const item of items) {
      pages.push({ collection: name, config, item, path: itemPath(config, item.slug) })
    }
  }

  const generatedPaths = pages.map((page) => page.path)
  clearGeneratedPaths(slug)
  registerGeneratedPaths(slug, generatedPaths)

  return { slug, entry, view, assetFiles: files, assetBuffers: buffers, pages, generatedPaths }
}

function readTemplate(root, slug, template) {
  return readFileSync(resolve(root, slug, template), "utf8")
}

/** Context for a Vite entry page (index) of the landing. */
function pageContext(site, extra = {}) {
  return { ...site.view.shared, ...site.view.collections, ...extra }
}

/** Context for one generated item page. */
function itemContext(site, page, assets) {
  return {
    ...pageContext(site, assets),
    collection: page.collection,
    item: page.item,
    ...page.item
  }
}

function devAssetHrefs(slug, entry) {
  const assets = entry.assets || {}
  return {
    stylesheet_href: assets.stylesheet ? `/${slug}/${assets.stylesheet}` : "",
    script_href: assets.script ? `/${slug}/${assets.script}` : ""
  }
}

/** Hashed CSS / JS URLs from the built first entry page (same trick as emit-product-pages). */
function builtAssetHrefs(outDir, slug, entry) {
  const fallback = devAssetHrefs(slug, entry)
  const firstPage = (entry.pages || [])[0]
  if (!firstPage) return fallback
  const builtPath = join(outDir, slug, firstPage)
  if (!existsSync(builtPath)) return fallback
  const html = readFileSync(builtPath, "utf8")
  const css = html.match(/<link[^>]*rel="stylesheet"[^>]*href="([^"]+)"/i) || html.match(/href="([^"]+\.css)"/i)
  const js =
    html.match(/<script[^>]*type="module"[^>]*src="([^"]+)"/i) ||
    html.match(/<script[^>]*src="([^"]+)"[^>]*type="module"/i)
  return {
    stylesheet_href: css ? css[1] : fallback.stylesheet_href,
    script_href: js ? js[1] : fallback.script_href
  }
}

function slugAndPageFromFilename(root, filename) {
  if (!filename) return null
  const rel = relative(root, filename).replaceAll("\\", "/")
  if (!rel || rel.startsWith("..")) return null
  const [slug, ...rest] = rel.split("/")
  return { slug, page: rest.join("/") }
}

/**
 * @param {string} [root]
 */
export function emitStaticCollectionsPlugin(root = process.cwd()) {
  let command = "build"
  /** @type {Map<string, Promise<Site>>} */
  const sites = new Map()

  function site(slug) {
    if (!sites.has(slug)) {
      const promise = buildSite(slug, { root, command })
      promise.catch(() => sites.delete(slug))
      sites.set(slug, promise)
    }
    return sites.get(slug)
  }

  return {
    name: "emit-static-collections",

    configResolved(config) {
      command = config.command
    },

    async buildStart() {
      sites.clear()
      for (const slug of collectionsSlugs()) {
        const built = await site(slug)
        const summary = Object.entries(built.view.collections || {})
          .map(([name, items]) => `${name}=${items.length}`)
          .join(" ")
        console.log(`[collections] ${slug}: ${summary}`)
      }
    },

    configureServer(server) {
      server.watcher.on("all", (_event, file) => {
        const info = slugAndPageFromFilename(root, file)
        if (!info || !collectionsConfigEntry(info.slug)) return
        if (/\.(ya?ml|html)$/.test(file)) sites.delete(info.slug)
      })

      server.middlewares.use(async (req, res, next) => {
        try {
          const url = new URL(req.url || "/", "http://vite.local")
          const pathname = url.pathname

          for (const slug of collectionsSlugs()) {
            const entry = collectionsConfigEntry(slug)

            if (pathname.startsWith(`/${slug}/${DEV_BUFFER_PREFIX}/`)) {
              const built = await site(slug)
              const buffer = built.assetBuffers.get(pathname)
              if (!buffer) {
                res.statusCode = 404
                res.end("generated asset not found")
                return
              }
              res.setHeader("Content-Type", BUFFER_MIME[extname(pathname)] || "application/octet-stream")
              res.setHeader("Cache-Control", "no-cache")
              res.end(buffer)
              return
            }

            for (const [name, config] of Object.entries(entry.collections)) {
              if (!config.template) continue
              const prefix = `/${slug}${String(config.urlPrefix).replace(/\/$/, "")}`
              const match = pathname.match(new RegExp(`^${prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}/([^/]+)/?$`))
              if (!match) continue

              const built = await site(slug)
              const page = built.pages.find((p) => p.collection === name && p.item.slug === match[1])
              if (!page) {
                res.statusCode = 404
                res.end(`${name}: "${match[1]}" not found`)
                return
              }

              const html = renderCollectionTemplate(
                readTemplate(root, slug, config.template),
                itemContext(built, page, devAssetHrefs(slug, entry)),
                { slug, root }
              )
              const transformed = await server.transformIndexHtml(pathname, html)
              res.setHeader("Content-Type", "text/html; charset=utf-8")
              res.end(transformed)
              return
            }
          }

          next()
        } catch (error) {
          next(error)
        }
      })
    },

    async transformIndexHtml(html, ctx) {
      const info = slugAndPageFromFilename(root, ctx.filename)
      if (!info) return html
      const entry = collectionsConfigEntry(info.slug)
      if (!entry || !(entry.pages || []).includes(info.page)) return html
      if (!html.includes("{{")) return html

      const built = await site(info.slug)
      return renderCollectionTemplate(
        html,
        pageContext(built, { current_page: info.page, ...devAssetHrefs(info.slug, entry) }),
        { slug: info.slug, root }
      )
    },

    async writeBundle(options) {
      const outDir = options.dir || resolve(root, "dist")

      for (const slug of collectionsSlugs()) {
        const built = await site(slug)
        const entry = built.entry
        const assets = builtAssetHrefs(outDir, slug, entry)
        const templates = new Map()
        let written = 0

        for (const page of built.pages) {
          if (!templates.has(page.config.template)) {
            templates.set(page.config.template, readTemplate(root, slug, page.config.template))
          }
          const html = renderCollectionTemplate(
            templates.get(page.config.template),
            itemContext(built, page, assets),
            { slug, root }
          )
          const dest = join(outDir, slug, page.path, "index.html")
          mkdirSync(dirname(dest), { recursive: true })
          writeFileSync(dest, html)
          written += 1
        }

        for (const [publicPath, source] of built.assetFiles) {
          const dest = join(outDir, publicPath.replace(/^\//, ""))
          mkdirSync(dirname(dest), { recursive: true })
          if (!existsSync(dest)) copyFileSync(source, dest)
        }

        for (const [publicPath, buffer] of built.assetBuffers) {
          const dest = join(outDir, publicPath.replace(/^\//, ""))
          mkdirSync(dirname(dest), { recursive: true })
          if (!existsSync(dest)) writeFileSync(dest, buffer)
        }

        console.log(
          `[collections] ${slug}: wrote ${written} page(s), ${built.assetFiles.size} asset(s), ` +
            `${built.assetBuffers.size} generated image(s)`
        )
      }
    }
  }
}
