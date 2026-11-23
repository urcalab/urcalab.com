/**
 * Registry of apex paths generated at build by SSG plugins (static collections, …),
 * so emit-apex-seo.js can list them in the sitemap next to apex.config.js `staticPaths`.
 *
 * Paths are apex-relative ("/proyectos/girlslab/"), never prefixed with the slug.
 */

/** @type {Map<string, Set<string>>} */
const registry = new Map()

/**
 * @param {string} slug landing slug
 * @param {string[]} paths apex-relative paths
 */
export function registerGeneratedPaths(slug, paths) {
  if (!registry.has(slug)) registry.set(slug, new Set())
  const set = registry.get(slug)
  for (const path of paths) {
    if (typeof path === "string" && path.startsWith("/")) set.add(path)
  }
}

/**
 * @param {string} slug
 * @returns {string[]}
 */
export function generatedPathsFor(slug) {
  return [...(registry.get(slug) || [])]
}

/** Forget everything registered for a slug (dev reloads, repeated builds). */
export function clearGeneratedPaths(slug) {
  registry.delete(slug)
}
