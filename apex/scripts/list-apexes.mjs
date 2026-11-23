/**
 * Discover and normalize per-landing apex configs from pages/<slug>/apex.config.js
 */

import { existsSync, readdirSync, statSync } from "node:fs"
import { join, resolve } from "node:path"
import { pathToFileURL } from "node:url"

const DEFAULT_PAGES_ORIGIN = "https://urcalab-site.pages.dev"
const DEFAULT_PAGES_PUBLIC_ORIGIN = "https://urcalab-site.pages.dev"
const FIXED_ROUTE_SUFFIXES = ["/favicon.ico", "/robots.txt", "/sitemap.xml", "/__apex_cache_purge"]

/**
 * @typedef {{
 *   workerName: string,
 *   host: string,
 *   zone: string,
 *   pagesPrefixes: string[],
 *   staticPaths?: string[],
 *   redirects?: Record<string, string>,
 *   includeProducts?: boolean
 * }} ApexConfigInput
 */

/**
 * @typedef {ApexConfigInput & {
 *   slug: string,
 *   origin: string,
 *   purgeUrl: string,
 *   pagesOrigin: string,
 *   pagesPublicOrigin: string,
 *   configPath: string
 * }} ApexLanding
 */

/**
 * @param {string} [pagesRoot]
 * @returns {Promise<ApexLanding[]>}
 */
export async function listApexes(pagesRoot = process.cwd()) {
  const root = resolve(pagesRoot)
  const slugs = readdirSync(root).filter((name) => {
    if (name === "apex" || name.startsWith(".")) return false
    const dir = join(root, name)
    try {
      return statSync(dir).isDirectory() && existsSync(join(dir, "apex.config.js"))
    } catch {
      return false
    }
  })

  slugs.sort()

  /** @type {ApexLanding[]} */
  const landings = []
  for (const slug of slugs) {
    const configPath = join(root, slug, "apex.config.js")
    const mod = await import(pathToFileURL(configPath).href)
    const raw = mod.default
    if (!raw || typeof raw !== "object") {
      throw new Error(`[apex] ${slug}/apex.config.js must default-export an object`)
    }

    const workerName = String(raw.workerName || "").trim()
    const host = String(raw.host || "").trim()
    const zone = String(raw.zone || host).trim()
    const pagesPrefixes = normalizeStringList(raw.pagesPrefixes, ["/"])
    const staticPaths = normalizeStringList(raw.staticPaths, ["/"])
    const redirects = normalizeRedirects(slug, raw.redirects)

    if (!workerName) throw new Error(`[apex] ${slug}: workerName is required`)
    if (!host) throw new Error(`[apex] ${slug}: host is required`)
    if (pagesPrefixes.length === 0) throw new Error(`[apex] ${slug}: pagesPrefixes cannot be empty`)

    landings.push({
      slug,
      workerName,
      host,
      zone,
      pagesPrefixes,
      staticPaths,
      redirects,
      includeProducts: Boolean(raw.includeProducts),
      origin: `https://${host}`,
      purgeUrl: `https://${host}/__apex_cache_purge`,
      pagesOrigin: DEFAULT_PAGES_ORIGIN,
      pagesPublicOrigin: DEFAULT_PAGES_PUBLIC_ORIGIN,
      configPath
    })
  }

  return landings
}

/**
 * @param {unknown} value
 * @param {string[]} fallback
 */
function normalizeStringList(value, fallback) {
  if (!Array.isArray(value) || value.length === 0) return [...fallback]
  return value.map((item) => String(item).trim()).filter(Boolean)
}

/**
 * `redirects: { "/old/*": "/new/" }` → validated apex-relative pairs.
 *
 * @param {string} slug
 * @param {unknown} value
 * @returns {Record<string, string>}
 */
function normalizeRedirects(slug, value) {
  if (value == null) return {}
  if (typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`[apex] ${slug}: redirects must be an object { "/from": "/to" }`)
  }
  /** @type {Record<string, string>} */
  const result = {}
  for (const [from, to] of Object.entries(value)) {
    if (!from.startsWith("/") || typeof to !== "string" || !to.startsWith("/")) {
      throw new Error(`[apex] ${slug}: redirect "${from}" → "${to}" must use apex paths starting with /`)
    }
    result[from] = to
  }
  return result
}

/**
 * @param {ApexLanding} landing
 */
export function wranglerRoutesFor(landing) {
  const routes = [{ pattern: `${landing.host}/`, zone_name: landing.zone }]

  for (const suffix of FIXED_ROUTE_SUFFIXES) {
    routes.push({ pattern: `${landing.host}${suffix}`, zone_name: landing.zone })
  }

  for (const prefix of landing.pagesPrefixes) {
    if (prefix === "/") continue
    routes.push({ pattern: `${landing.host}${prefix}*`, zone_name: landing.zone })
  }

  return routes
}

/**
 * @param {ApexLanding} landing
 */
export function wranglerConfigFor(landing) {
  return {
    name: landing.workerName,
    main: "src/index.js",
    compatibility_date: "2026-07-29",
    observability: {
      enabled: true,
      head_sampling_rate: 1
    },
    cache: {
      enabled: true
    },
    vars: {
      APEX_HOST: landing.host,
      LANDING_SLUG: landing.slug,
      PAGES_PREFIXES: landing.pagesPrefixes.join(","),
      PAGES_ORIGIN: landing.pagesOrigin,
      PAGES_PUBLIC_ORIGIN: landing.pagesPublicOrigin
    },
    routes: wranglerRoutesFor(landing)
  }
}
