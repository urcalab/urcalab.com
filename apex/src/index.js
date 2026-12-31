/**
 * Per-domain apex landings Worker:
 * Serves selected static paths from Cloudflare Pages on one tenant apex host
 * (asset URLs absolutized, CSS inlined, internal /{slug}/… links rewritten to apex).
 *
 * One Cloudflare Worker script per apex domain so Workers Cache can key on path
 * without hostname collisions. The default entrypoint is an uncached gateway: it hands
 * the landing's own paths to the `Landing` entrypoint (cached; HTML uses Cache-Control +
 * Cache-Tag, purged via POST /__apex_cache_purge) and passes every other request to Rails.
 *
 * Config via env (set per Worker in wrangler):
 *   APEX_HOST, LANDING_SLUG, PAGES_PREFIXES, PAGES_ORIGIN, PAGES_PUBLIC_ORIGIN
 *   APEX_CACHE_PURGE_TOKEN (secret)
 *
 * The route is `<host>/*`: Cloudflare matches routes against the whole URL, so an exact
 * `<host>/` misses `/?utm_source=…` and `/?fbclid=…`, and those visits landed on Rails.
 */

import { WorkerEntrypoint } from "cloudflare:workers"

const PURGE_PATH = "/__apex_cache_purge"
const CACHE_TAG = "pages-apex"
// Short: Cloudflare Pages builds each push to main on its own and nothing purges this cache after it.
const HTML_CACHE_CONTROL = "public, max-age=300"

/** Apex root SEO files → basename under Pages /{slug}/ */
const APEX_SEO_FILES = {
  "/robots.txt": "robots.txt",
  "/sitemap.xml": "sitemap.xml"
}

/**
 * @typedef {{ slug: string, pagesPrefixes: string[], host: string }} HostLanding
 */

/**
 * @param {{ APEX_HOST?: string, LANDING_SLUG?: string, PAGES_PREFIXES?: string }} env
 * @returns {HostLanding | null}
 */
function landingFromEnv(env) {
  const host = (env.APEX_HOST || "").trim()
  const slug = (env.LANDING_SLUG || "").trim()
  if (!host || !slug) return null

  const pagesPrefixes = (env.PAGES_PREFIXES || "/")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)

  if (pagesPrefixes.length === 0) return null

  return { host, slug, pagesPrefixes }
}

/**
 * Map an apex request path to a Cloudflare Pages path under the tenant slug.
 * Returns null when this Worker should not serve the path (misconfigured route).
 *
 * @param {string} pathname
 * @param {HostLanding} landing
 * @returns {string | null}
 */
function pagesPathForApexPathname(pathname, landing) {
  const path = pathname === "" ? "/" : pathname

  if (path === "/favicon.ico" || path === PURGE_PATH) return null

  const seoFile = APEX_SEO_FILES[path]
  if (seoFile) return `/${landing.slug}/${seoFile}`

  if (path === "/" || path === "") {
    return landing.pagesPrefixes.includes("/") ? `/${landing.slug}/` : null
  }

  for (const prefix of landing.pagesPrefixes) {
    if (prefix === "/") continue
    if (path === prefix || path.startsWith(`${prefix}/`)) {
      const rest = path.slice(prefix.length) // "" or "/…"
      const pagesPath = `/${landing.slug}${prefix}${rest}`
      return pagesPath.endsWith("/") || pagesPath.includes(".") ? pagesPath : `${pagesPath}/`
    }
  }

  return null
}

/**
 * @param {string} pagesPath
 */
function isCacheableSeoPagesPath(pagesPath) {
  return pagesPath.endsWith("/robots.txt") || pagesPath.endsWith("/sitemap.xml")
}

/**
 * Keep Vite/Pages assets on the Pages origin; rewrite navigable /{slug}/… links to apex paths.
 *
 * @param {string} html
 * @param {string} publicOrigin
 * @param {string} slug
 */
function rewriteHtmlForApex(html, publicOrigin, slug) {
  const origin = publicOrigin.replace(/\/$/, "")
  const slugPath = `/${slug}`

  let out = html.replace(/(["'(])\/assets\//g, `$1${origin}/assets/`)

  // Absolute Pages URLs for this slug → apex-relative (except /assets, already handled above)
  out = out.split(`${origin}${slugPath}/`).join("/")
  out = out.split(`${origin}${slugPath}"`).join(`/"`)
  out = out.split(`${origin}${slugPath}'`).join(`/'`)

  // Root-relative /{slug}/… → /…
  out = out.replace(new RegExp(`(["'])${slugPath.replace(/\//g, "\\/")}/`, "g"), "$1/")

  return out
}

/**
 * Inline the landing stylesheet so first paint does not wait on the Pages origin CSS.
 * Fonts/images keep absolute the Pages origin URLs (Rails owns apex /assets/*).
 *
 * @param {string} html
 * @param {string} publicOrigin
 */
async function inlineStylesheets(html, publicOrigin) {
  const origin = publicOrigin.replace(/\/$/, "")
  const linkRe =
    /<link\b[^>]*\brel=["']stylesheet["'][^>]*\bhref=["']([^"']+)["'][^>]*>|<link\b[^>]*\bhref=["']([^"']+)["'][^>]*\brel=["']stylesheet["'][^>]*>/gi

  const matches = [...html.matchAll(linkRe)]
  if (matches.length === 0) return html

  let result = html
  for (const match of matches) {
    const href = match[1] || match[2]
    if (!href) continue

    let cssUrl
    try {
      cssUrl = new URL(href, `${origin}/`)
    } catch {
      continue
    }

    if (cssUrl.origin !== new URL(origin).origin) continue
    if (!cssUrl.pathname.endsWith(".css")) continue

    const cssResponse = await fetch(cssUrl.toString())
    if (!cssResponse.ok) continue

    let cssText = await cssResponse.text()
    cssText = cssText.replace(/url\(\s*(['"]?)(\/assets\/[^)'"]+)\1\s*\)/g, (_m, quote, path) => {
      const q = quote || ""
      return `url(${q}${origin}${path}${q})`
    })

    result = result.replace(match[0], `<style>${cssText}</style>`)
  }

  return result
}

/**
 * @param {string} html
 * @param {string} publicOrigin
 * @param {string} slug
 */
async function rewritePagesHtml(html, publicOrigin, slug) {
  const withApexLinks = rewriteHtmlForApex(html, publicOrigin, slug)
  return inlineStylesheets(withApexLinks, publicOrigin)
}

/**
 * Rewrite a Pages absolute/relative Location so the browser stays on the apex host.
 * Returns an absolute https://{apexHost}/… URL.
 *
 * @param {string} location
 * @param {string} pagesPublicOrigin
 * @param {string} slug
 * @param {string} apexHost
 */
function apexLocationFromPagesLocation(location, pagesPublicOrigin, slug, apexHost) {
  const publicOrigin = pagesPublicOrigin.replace(/\/$/, "")
  const slugPrefix = `/${slug}`

  try {
    const url = new URL(location, `${publicOrigin}/`)
    let path = url.pathname

    if (path === slugPrefix || path === `${slugPrefix}/`) {
      path = "/"
    } else if (path.startsWith(`${slugPrefix}/`)) {
      path = path.slice(slugPrefix.length) || "/"
      if (!path.endsWith("/") && !path.includes(".")) path = `${path}/`
    } else if (!path.endsWith("/") && !path.includes(".")) {
      path = `${path}/`
    }

    return `https://${apexHost}${path}${url.search}${url.hash}`
  } catch {
    return location
  }
}

/**
 * @param {string} pagesPath
 * @param {string} slug
 */
function isNumericProductPagesPath(pagesPath, slug) {
  return new RegExp(`^/${slug}/products/\\d+/\$`).test(pagesPath)
}

/**
 * @param {string} html
 * @returns {string | null}
 */
function canonicalHrefFromHtml(html) {
  const match = html.match(/<link\b[^>]*\brel=["']canonical["'][^>]*\bhref=["']([^"']+)["'][^>]*>|<link\b[^>]*\bhref=["']([^"']+)["'][^>]*\brel=["']canonical["'][^>]*>/i)
  return match ? match[1] || match[2] || null : null
}

/**
 * @param {string} status
 * @param {string} location
 * @param {HostLanding} landing
 * @param {string} pagesPath
 * @param {boolean} cacheable
 */
function redirectResponse(status, location, landing, pagesPath, cacheable) {
  const headers = new Headers({
    Location: location,
    "X-Apex-Slug": landing.slug,
    "X-Apex-Pages-Path": pagesPath
  })
  if (cacheable) {
    headers.set("Cache-Control", HTML_CACHE_CONTROL)
    headers.set("Cache-Tag", CACHE_TAG)
  } else {
    headers.set("Cache-Control", "no-store")
  }
  return new Response(null, { status, headers })
}

/**
 * @param {Request} request
 * @param {{ PAGES_ORIGIN: string, PAGES_PUBLIC_ORIGIN: string }} env
 * @param {HostLanding} landing
 * @param {string} pagesPath
 */
async function servePagesPath(request, env, landing, pagesPath) {
  const fetchOrigin = env.PAGES_ORIGIN.replace(/\/$/, "")
  const publicOrigin = (env.PAGES_PUBLIC_ORIGIN || env.PAGES_ORIGIN).replace(/\/$/, "")
  const numericProduct = isNumericProductPagesPath(pagesPath, landing.slug)
  const upstream = new URL(pagesPath, `${fetchOrigin}/`)
  const response = await fetch(upstream.toString(), {
    redirect: "manual",
    headers: {
      Accept: request.headers.get("Accept") || "text/html",
      "User-Agent": request.headers.get("User-Agent") || "wave-apex",
      "Cache-Control": "no-cache"
    },
    cf: { cacheTtl: 0, cacheEverything: false }
  })

  if ([301, 302, 303, 307, 308].includes(response.status)) {
    const location = response.headers.get("Location")
    if (!location) {
      return new Response("Bad Gateway", {
        status: 502,
        headers: { "Cache-Control": "no-store" }
      })
    }

    return redirectResponse(
      response.status,
      apexLocationFromPagesLocation(location, publicOrigin, landing.slug, landing.host),
      landing,
      pagesPath,
      !numericProduct
    )
  }

  if (response.status === 404) {
    // Pages answers a missing path with the nearest <dir>/404.html and status 404 (the top-level
    // pages/404.html turns off its SPA fallback). Keep the status, serve that page on the apex.
    const notFoundType = response.headers.get("Content-Type") || ""
    if (!notFoundType.includes("text/html")) {
      return new Response("Not Found", {
        status: 404,
        headers: { "Cache-Control": "no-store" }
      })
    }
    const html = await rewritePagesHtml(await response.text(), publicOrigin, landing.slug)
    return new Response(html, {
      status: 404,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Apex-Slug": landing.slug,
        "X-Apex-Pages-Path": pagesPath
      }
    })
  }

  if (!response.ok) {
    return new Response("Landing unavailable", {
      status: 502,
      headers: { "Cache-Control": "no-store" }
    })
  }

  const contentType = response.headers.get("Content-Type") || ""
  if (!contentType.includes("text/html")) {
    const headers = new Headers(response.headers)
    if (isCacheableSeoPagesPath(pagesPath)) {
      headers.set("Cache-Control", HTML_CACHE_CONTROL)
      headers.set("Cache-Tag", CACHE_TAG)
      if (pagesPath.endsWith("robots.txt")) {
        headers.set("Content-Type", "text/plain; charset=utf-8")
      } else if (pagesPath.endsWith("sitemap.xml")) {
        headers.set("Content-Type", "application/xml; charset=utf-8")
      }
    } else {
      headers.set("Cache-Control", "no-store")
    }
    headers.set("X-Apex-Slug", landing.slug)
    headers.set("X-Apex-Pages-Path", pagesPath)
    return new Response(response.body, { status: response.status, headers })
  }

  const rawHtml = await response.text()

  // Legacy /products/<id>/ must 301 to the slug canonical (Pages _redirects are not
  // always visible to Worker subrequests / cached 200s).
  if (numericProduct) {
    const canonical = canonicalHrefFromHtml(rawHtml)
    if (canonical) {
      const target = apexLocationFromPagesLocation(canonical, publicOrigin, landing.slug, landing.host)
      const currentPath = pagesPath.slice(`/${landing.slug}`.length) || "/"
      let targetPath = "/"
      try {
        targetPath = new URL(target).pathname
      } catch {
        /* ignore */
      }
      if (targetPath !== currentPath) {
        return redirectResponse(301, target, landing, pagesPath, true)
      }
    }
  }

  const html = await rewritePagesHtml(rawHtml, publicOrigin, landing.slug)
  const headers = new Headers()
  headers.set("Content-Type", "text/html; charset=utf-8")
  headers.set("Cache-Control", numericProduct ? "no-store" : HTML_CACHE_CONTROL)
  if (!numericProduct) headers.set("Cache-Tag", CACHE_TAG)
  headers.set("X-Apex-Slug", landing.slug)
  headers.set("X-Apex-Pages-Path", pagesPath)

  return new Response(html, {
    status: response.status,
    headers
  })
}

/**
 * Apex /favicon.ico → stable unhashed file at the Pages origin/<slug>/favicon.ico
 * (copied from pages/<slug>/brand/ at Vite build).
 *
 * @param {{ PAGES_PUBLIC_ORIGIN: string, PAGES_ORIGIN: string }} env
 * @param {HostLanding} landing
 */
function redirectFavicon(env, landing) {
  const origin = (env.PAGES_PUBLIC_ORIGIN || env.PAGES_ORIGIN).replace(/\/$/, "")
  const headers = new Headers({ Location: `${origin}/${landing.slug}/favicon.ico` })
  headers.set("Cache-Control", HTML_CACHE_CONTROL)
  headers.set("Cache-Tag", CACHE_TAG)
  return new Response(null, { status: 302, headers })
}

/**
 * @param {Request} request
 * @param {{ APEX_CACHE_PURGE_TOKEN?: string }} env
 * @param {ExecutionContext} ctx
 */
async function handlePurge(request, env, ctx) {
  if (request.method !== "POST") {
    return new Response("Method Not Allowed", {
      status: 405,
      headers: { "Cache-Control": "no-store", Allow: "POST" }
    })
  }

  const token = (env.APEX_CACHE_PURGE_TOKEN || "").trim()
  if (!token) {
    return new Response("Purge token not configured", {
      status: 503,
      headers: { "Cache-Control": "no-store" }
    })
  }

  const auth = request.headers.get("Authorization") || ""
  const expected = `Bearer ${token}`
  if (auth !== expected) {
    return new Response("Unauthorized", {
      status: 401,
      headers: { "Cache-Control": "no-store" }
    })
  }

  await ctx.cache.purge({ tags: [CACHE_TAG] })

  return new Response("Purged", {
    status: 200,
    headers: { "Cache-Control": "no-store", "Content-Type": "text/plain; charset=utf-8" }
  })
}

/**
 * @param {URL} url
 * @param {HostLanding} landing
 */
function belongsToLanding(url, landing) {
  if (url.host !== landing.host) return false
  if (url.pathname === PURGE_PATH || url.pathname === "/favicon.ico") return true

  return pagesPathForApexPathname(url.pathname, landing) !== null
}

/**
 * The same request without its query string, which the static pages never read (the browser keeps
 * it in the address bar for Umami), so every campaign link shares one cached page.
 *
 * @param {Request} request
 * @param {URL} url
 */
function landingRequest(request, url) {
  const target = new URL(url.pathname, url.origin)
  const headers = new Headers(request.headers)
  if (url.pathname !== PURGE_PATH) headers.delete("Authorization")

  return new Request(target, { method: request.method, headers, redirect: "manual" })
}

/**
 * @param {Request} request
 * @param {{ PAGES_ORIGIN: string, PAGES_PUBLIC_ORIGIN: string, APEX_CACHE_PURGE_TOKEN?: string }} env
 * @param {ExecutionContext} ctx
 * @param {HostLanding} landing
 */
async function serveLanding(request, env, ctx, landing) {
  const { pathname } = new URL(request.url)

  if (pathname === PURGE_PATH) return handlePurge(request, env, ctx)
  if (pathname === "/favicon.ico") return redirectFavicon(env, landing)

  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Method Not Allowed", {
      status: 405,
      headers: { "Cache-Control": "no-store" }
    })
  }

  const pagesPath = pagesPathForApexPathname(pathname, landing)
  if (!pagesPath) {
    return new Response("Not Found", {
      status: 404,
      headers: { "Cache-Control": "no-store" }
    })
  }

  const response = await servePagesPath(request, env, landing, pagesPath)
  if (request.method === "HEAD") {
    return new Response(null, { status: response.status, headers: response.headers })
  }

  return response
}

export class Landing extends WorkerEntrypoint {
  /** @param {Request} request */
  async fetch(request) {
    try {
      return await serveLanding(request, this.env, this.ctx, landingFromEnv(this.env))
    } catch (error) {
      console.error("apex landings error", error instanceof Error ? error.message : String(error))
      return new Response("Bad Gateway", {
        status: 502,
        headers: { "Cache-Control": "no-store" }
      })
    }
  }
}

export default {
  /**
   * @param {Request} request
   * @param {{ APEX_HOST?: string, LANDING_SLUG?: string, PAGES_PREFIXES?: string }} env
   * @param {ExecutionContext} ctx
   */
  async fetch(request, env, ctx) {
    ctx.passThroughOnException()

    const url = new URL(request.url)
    const landing = landingFromEnv(env)
    if (!landing || !belongsToLanding(url, landing)) return fetch(request)

    return ctx.exports.Landing.fetch(landingRequest(request, url))
  }
}
