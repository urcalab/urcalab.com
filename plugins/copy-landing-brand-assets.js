/**
 * Copy stable (unhashed) brand files into dist/<slug>/ for apex favicon + OG crawlers.
 *
 * Convention (per pages/<slug>/brand/):
 *   favicon.ico | favicon-32.png  →  dist/<slug>/favicon.ico
 *   logo.webp | logo.png         →  dist/<slug>/<same name>
 *   og.jpg | og.png | og.webp     →  dist/<slug>/<same name>
 *
 * Hashed ./brand/* links in HTML remain for in-page icons; these copies are for
 * Worker redirect (`/${slug}/favicon.ico`), nav logos, and absolute og:image URLs.
 */

import { copyFileSync, createReadStream, existsSync, mkdirSync, readdirSync, statSync } from "node:fs"
import { extname, join, resolve } from "node:path"

const FAVICON_CANDIDATES = ["favicon.ico", "favicon-32.png"]
const OG_CANDIDATES = ["og.jpg", "og.png", "og.webp"]
const LOGO_CANDIDATES = ["logo.webp", "logo.png"]
const FOUNDER_CANDIDATES = ["founder.webp", "founder.jpg", "founder.png"]

const MIME = {
  ".ico": "image/x-icon",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp"
}

function tenantSlugs(root) {
  return readdirSync(root).filter((name) => {
    const dir = resolve(root, name)
    try {
      return (
        statSync(dir).isDirectory() &&
        existsSync(join(dir, "index.html")) &&
        existsSync(join(dir, "brand"))
      )
    } catch {
      return false
    }
  })
}

function firstExisting(dir, names) {
  for (const name of names) {
    const path = join(dir, name)
    if (existsSync(path)) return { path, name }
  }
  return null
}

function sendFile(res, filePath) {
  const type = MIME[extname(filePath).toLowerCase()] || "application/octet-stream"
  res.setHeader("Content-Type", type)
  res.setHeader("Cache-Control", "no-cache")
  createReadStream(filePath).pipe(res)
}

/**
 * @param {string} [root]
 */
export function copyLandingBrandAssetsPlugin(root = process.cwd()) {
  return {
    name: "copy-landing-brand-assets",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = req.url?.split("?")[0] || ""
        const match = url.match(/^\/([^/]+)\/(favicon\.ico|logo\.webp|logo\.png|founder\.webp|founder\.jpg|founder\.png)$/)
        if (!match) return next()

        const [, slug, file] = match
        const brandDir = resolve(root, slug, "brand")
        if (!existsSync(brandDir)) return next()

        if (file === "favicon.ico") {
          const favicon = firstExisting(brandDir, FAVICON_CANDIDATES)
          if (!favicon) return next()
          sendFile(res, favicon.path)
          return
        }

        const brandFile = join(brandDir, file)
        if (!existsSync(brandFile)) return next()
        sendFile(res, brandFile)
      })
    },
    writeBundle(options) {
      const outDir = options.dir || resolve(root, "dist")

      for (const slug of tenantSlugs(root)) {
        const brandDir = resolve(root, slug, "brand")
        const destDir = resolve(outDir, slug)
        mkdirSync(destDir, { recursive: true })

        const favicon = firstExisting(brandDir, FAVICON_CANDIDATES)
        if (favicon) {
          copyFileSync(favicon.path, join(destDir, "favicon.ico"))
        }

        const logo = firstExisting(brandDir, LOGO_CANDIDATES)
        if (logo) {
          copyFileSync(logo.path, join(destDir, logo.name))
        }

        const founder = firstExisting(brandDir, FOUNDER_CANDIDATES)
        if (founder) {
          copyFileSync(founder.path, join(destDir, founder.name))
        }

        const og = firstExisting(brandDir, OG_CANDIDATES)
        if (og) {
          copyFileSync(og.path, join(destDir, og.name))
        }
      }
    }
  }
}
