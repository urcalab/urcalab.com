/**
 * Shared apex URL helpers for SEO (canonicals, sitemap) and Workers.
 */

/**
 * @param {string} origin
 * @param {string} path
 */
export function absoluteUrl(origin, path) {
  const base = String(origin || "").replace(/\/$/, "")
  if (!base) return ""
  if (!path || path === "/") return `${base}/`
  return `${base}${path.startsWith("/") ? path : `/${path}`}`
}

/**
 * Map a Pages path (/{slug}/…) or apex-relative path to an apex pathname.
 *
 * @param {string | null | undefined} path
 * @param {string} slug
 * @returns {string | null}
 */
export function apexPathFromPagesPath(path, slug) {
  if (!path) return null
  const prefix = `/${slug}`
  if (path === prefix || path === `${prefix}/`) return "/"
  if (path.startsWith(`${prefix}/`)) {
    const rest = path.slice(prefix.length)
    return rest.endsWith("/") || rest.includes(".") ? rest : `${rest}/`
  }
  return path.startsWith("/") ? path : `/${path}`
}

/**
 * Absolute apex URL for a pages path or apex-relative path.
 *
 * @param {string} origin
 * @param {string} slug
 * @param {string | null | undefined} path
 */
export function apexCanonicalUrl(origin, slug, path) {
  const apexPath = apexPathFromPagesPath(path, slug)
  if (!apexPath) return absoluteUrl(origin, "/")
  return absoluteUrl(origin, apexPath)
}
