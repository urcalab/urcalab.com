/**
 * Static collections engine (shared by emit-static-collections.js and
 * scripts/validate-projects.mjs): load YAML items, validate them against the small
 * declarative schema in collections.config.js, resolve page URLs and image assets, and
 * render Handlebars templates with the landing's disk partials.
 */

import { createHash } from "node:crypto"
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs"
import { basename, extname, join, resolve } from "node:path"
import { pathToFileURL } from "node:url"
import Handlebars from "handlebars"
import yaml from "js-yaml"
import collectionsConfig from "../collections.config.js"
import { registerDiskPartials } from "./landing-api.js"

export function collectionsConfigEntry(slug) {
  return collectionsConfig[slug] || null
}

export function collectionsSlugs() {
  return Object.keys(collectionsConfig)
}

/* ------------------------------------------------------------------ loading */

function readYaml(path) {
  return yaml.load(readFileSync(path, "utf8"), { filename: path })
}

/**
 * Read every item of one collection.
 *
 * @param {string} slug
 * @param {string} name
 * @param {{ dir?: string, file?: string }} collection
 * @param {string} root
 * @returns {{ items: object[], errors: string[] }}
 */
function readCollection(slug, name, collection, root) {
  /** @type {object[]} */
  const items = []
  /** @type {string[]} */
  const errors = []
  const base = resolve(root, slug)

  if (collection.dir) {
    const dir = resolve(base, collection.dir)
    if (!existsSync(dir)) {
      errors.push(`${name}: directory ${collection.dir}/ does not exist`)
      return { items, errors }
    }
    const files = readdirSync(dir)
      .filter((file) => /\.ya?ml$/.test(file) && statSync(join(dir, file)).isFile())
      .sort()
    for (const file of files) {
      const path = join(dir, file)
      const fileSlug = file.replace(/\.ya?ml$/, "")
      let data
      try {
        data = readYaml(path)
      } catch (error) {
        errors.push(`${name}/${file}: invalid YAML (${error.message})`)
        continue
      }
      if (!data || typeof data !== "object" || Array.isArray(data)) {
        errors.push(`${name}/${file}: must be a YAML mapping`)
        continue
      }
      if (data.slug !== fileSlug) {
        errors.push(`${name}/${file}: slug "${data.slug}" must equal the file name "${fileSlug}"`)
      }
      items.push({ ...data, __file: `${collection.dir}/${file}` })
    }
    items.sort((a, b) => {
      const ao = typeof a.order === "number" ? a.order : 1000
      const bo = typeof b.order === "number" ? b.order : 1000
      if (ao !== bo) return ao - bo
      return String(a.name || a.slug).localeCompare(String(b.name || b.slug), "es")
    })
  } else if (collection.file) {
    const path = resolve(base, collection.file)
    if (!existsSync(path)) {
      errors.push(`${name}: file ${collection.file} does not exist`)
      return { items, errors }
    }
    let data
    try {
      data = readYaml(path)
    } catch (error) {
      errors.push(`${name}: invalid YAML in ${collection.file} (${error.message})`)
      return { items, errors }
    }
    const list = Array.isArray(data) ? data : Array.isArray(data?.items) ? data.items : null
    if (!list) {
      errors.push(`${name}: ${collection.file} must be a YAML list (or { items: [...] })`)
      return { items, errors }
    }
    list.forEach((item, index) => {
      if (!item || typeof item !== "object") {
        errors.push(`${name}: item #${index + 1} in ${collection.file} must be a mapping`)
        return
      }
      items.push({ ...item, __file: `${collection.file}#${index + 1}` })
    })
  } else {
    errors.push(`${name}: collection needs \`dir\` or \`file\``)
  }

  return { items, errors }
}

/* --------------------------------------------------------------- validation */

function getPath(object, path) {
  return String(path)
    .split(".")
    .reduce((current, key) => (current == null ? undefined : current[key]), object)
}

function typeOf(value) {
  if (Array.isArray(value)) {
    return value.every((item) => typeof item === "string") ? "string[]" : "array"
  }
  if (value === null) return "null"
  return typeof value
}

/**
 * Check one item against a declarative schema.
 *
 * @param {object} item
 * @param {object} schema { required, types, enums, patterns, refs }
 * @param {{ label: string, refs?: Record<string, Set<string>> }} options
 * @returns {string[]} errors
 */
export function validateItem(item, schema = {}, { label, refs = {} }) {
  /** @type {string[]} */
  const errors = []
  const at = (path) => `${label}: ${path}`

  for (const path of schema.required || []) {
    const value = getPath(item, path)
    const empty =
      value === undefined || value === null || value === "" || (Array.isArray(value) && value.length === 0)
    if (empty) errors.push(`${at(path)} is required`)
  }

  for (const [path, type] of Object.entries(schema.types || {})) {
    const value = getPath(item, path)
    if (value === undefined || value === null) continue
    const actual = typeOf(value)
    const ok =
      type === "string[]"
        ? actual === "string[]" || (Array.isArray(value) && value.length === 0)
        : actual === type
    if (!ok) errors.push(`${at(path)} must be ${type} (got ${actual})`)
  }

  for (const [path, allowed] of Object.entries(schema.enums || {})) {
    const value = getPath(item, path)
    if (value === undefined || value === null) continue
    for (const entry of Array.isArray(value) ? value : [value]) {
      if (!allowed.includes(entry)) {
        errors.push(`${at(path)}: "${entry}" is not one of ${allowed.join(" | ")}`)
      }
    }
  }

  for (const [path, pattern] of Object.entries(schema.patterns || {})) {
    const value = getPath(item, path)
    if (value === undefined || value === null) continue
    const re = new RegExp(pattern)
    for (const entry of Array.isArray(value) ? value : [value]) {
      if (!re.test(String(entry))) errors.push(`${at(path)}: "${entry}" does not match ${pattern}`)
    }
  }

  for (const [path, collection] of Object.entries(schema.refs || {})) {
    const known = refs[collection]
    if (!known) {
      errors.push(`${at(path)}: refs point to unknown collection "${collection}"`)
      continue
    }
    const value = getPath(item, path)
    if (value === undefined || value === null) continue
    for (const entry of Array.isArray(value) ? value : [value]) {
      if (!known.has(entry)) errors.push(`${at(path)}: "${entry}" is not a slug in ${collection}`)
    }
  }

  return errors
}

/**
 * Load and validate every collection of a landing.
 *
 * @param {string} slug
 * @param {{ root?: string }} [options]
 * @returns {{ slug, entry, collections: Record<string, { config, items: object[] }>, errors: string[] }}
 */
export function loadCollections(slug, { root = process.cwd() } = {}) {
  const entry = collectionsConfigEntry(slug)
  if (!entry) throw new Error(`[collections] no entry for slug "${slug}" in collections.config.js`)

  /** @type {Record<string, { config: object, items: object[] }>} */
  const collections = {}
  /** @type {string[]} */
  const errors = []

  for (const [name, config] of Object.entries(entry.collections || {})) {
    const read = readCollection(slug, name, config, root)
    errors.push(...read.errors)
    collections[name] = { config, items: read.items }
  }

  /** @type {Record<string, Set<string>>} */
  const refs = {}
  for (const [name, { items }] of Object.entries(collections)) {
    refs[name] = new Set(items.map((item) => item.slug).filter(Boolean))
  }

  for (const [name, { config, items }] of Object.entries(collections)) {
    const seen = new Set()
    for (const item of items) {
      const label = `${name} ${item.__file || item.slug || "?"}`
      if (typeof item.slug !== "string" || !item.slug) {
        errors.push(`${label}: slug is required`)
      } else if (seen.has(item.slug)) {
        errors.push(`${label}: duplicate slug "${item.slug}"`)
      } else {
        seen.add(item.slug)
      }
      errors.push(...validateItem(item, config.schema, { label, refs }))
    }
  }

  return { slug, entry, collections, errors }
}

/* ------------------------------------------------------------------- assets */

/**
 * Resolve image paths relative to pages/<slug>/ to public URLs.
 * Build: /assets/<name>-<hash8><ext> (written by the plugin into dist/assets/ so the apex
 * Worker absolutizes them like Vite's own assets). Dev: /<slug>/<path> (Vite static).
 *
 * Generated images (OG cards) go through assetUrlForBuffer(name, buffer): build writes them
 * next to the copied files, dev serves them from memory at /<slug>/__assets/<name>.
 *
 * @param {{ slug: string, root: string, command: "build" | "serve" }} options
 */
export const DEV_BUFFER_PREFIX = "__assets"

export function createAssetResolver({ slug, root, command }) {
  /** @type {Map<string, string>} publicPath → absolute source path */
  const files = new Map()
  /** @type {Map<string, Buffer>} publicPath → generated content */
  const buffers = new Map()
  /** @type {Map<string, string>} rel → publicPath */
  const cache = new Map()

  function assetUrl(rel) {
    if (!rel || typeof rel !== "string") return ""
    if (/^(?:https?:)?\/\//i.test(rel) || rel.startsWith("/") || rel.startsWith("data:")) return rel
    if (cache.has(rel)) return cache.get(rel)

    const source = resolve(root, slug, rel)
    if (!existsSync(source)) {
      console.warn(`[collections] ${slug}: asset not found: ${rel}`)
      cache.set(rel, "")
      return ""
    }

    let url
    if (command !== "build") {
      url = `/${slug}/${rel.replace(/^\.?\//, "")}`
    } else {
      const hash = createHash("sha256").update(readFileSync(source)).digest("hex").slice(0, 8)
      const ext = extname(rel)
      url = `/assets/${basename(rel, ext)}-${hash}${ext}`
      files.set(url, source)
    }
    cache.set(rel, url)
    return url
  }

  function assetUrlForBuffer(name, buffer) {
    const ext = extname(name) || ".png"
    const stem = basename(name, ext).replace(/[^a-z0-9_-]+/gi, "-")
    let url
    if (command !== "build") {
      url = `/${slug}/${DEV_BUFFER_PREFIX}/${stem}${ext}`
    } else {
      const hash = createHash("sha256").update(buffer).digest("hex").slice(0, 8)
      url = `/assets/${stem}-${hash}${ext}`
    }
    buffers.set(url, buffer)
    return url
  }

  return { assetUrl, assetUrlForBuffer, files, buffers }
}

/* ---------------------------------------------------------------- rendering */

let helpersRegistered = false

export function registerCollectionHelpers() {
  if (helpersRegistered) return
  helpersRegistered = true
  Handlebars.registerHelper("eq", (a, b) => a === b)
  Handlebars.registerHelper("not", (value) => !value)
  Handlebars.registerHelper("gt", (a, b) => Number(a) > Number(b))
  Handlebars.registerHelper("or", (...args) => args.slice(0, -1).some(Boolean))
  Handlebars.registerHelper("and", (...args) => args.slice(0, -1).every(Boolean))
  Handlebars.registerHelper("includes", (list, value) => Array.isArray(list) && list.includes(value))
  Handlebars.registerHelper("join", (list, separator) =>
    Array.isArray(list) ? list.join(typeof separator === "string" ? separator : ", ") : ""
  )
  Handlebars.registerHelper(
    "json",
    (value) => new Handlebars.SafeString(JSON.stringify(value ?? null).replaceAll("<", "\\u003c"))
  )
}

/**
 * @param {string} source Handlebars template
 * @param {object} context
 * @param {{ slug: string, root?: string }} options
 */
export function renderCollectionTemplate(source, context, { slug, root = process.cwd() }) {
  registerCollectionHelpers()
  registerDiskPartials(slug, root)
  return Handlebars.compile(String(source))(context)
}

/* ---------------------------------------------------------------- presenter */

/**
 * Import the landing's presenter (default export: ({ collections, … }) => view).
 * Returns an identity presenter when the entry has none.
 *
 * @param {string} slug
 * @param {string} root
 */
export async function loadPresenter(slug, root = process.cwd()) {
  const entry = collectionsConfigEntry(slug)
  if (!entry?.present) {
    return ({ collections }) => ({
      shared: {},
      collections: Object.fromEntries(Object.entries(collections).map(([name, c]) => [name, c.items]))
    })
  }
  const path = resolve(root, slug, entry.present)
  const mod = await import(pathToFileURL(path).href)
  if (typeof mod.default !== "function") {
    throw new Error(`[collections] ${slug}/${entry.present} must default-export a function`)
  }
  return mod.default
}

/**
 * Apex-relative page path of an item: "/proyectos/girlslab/".
 *
 * @param {{ urlPrefix: string }} collection
 * @param {string} itemSlug
 */
export function itemPath(collection, itemSlug) {
  const prefix = String(collection.urlPrefix || "").replace(/\/$/, "")
  return `${prefix}/${itemSlug}/`
}
