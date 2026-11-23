/**
 * Wave Pages landing SSG — Handlebars at build/dev only.
 *
 * Tenant HTML uses native Handlebars: {{#each}}, {{else}}, {{> partial}}, {{name}}.
 * Disk partials live in pages/<slug>/partials/<name>.html.
 */

import { existsSync, readdirSync, readFileSync } from "node:fs"
import { join, resolve } from "node:path"
import Handlebars from "handlebars"
import landingsConfig from "../landings.config.js"
import { apexCanonicalUrl, apexPathFromPagesPath } from "./apex-urls.js"

export function formatClp(amount) {
  const n = Number(amount)
  if (!Number.isFinite(n)) return ""
  return new Intl.NumberFormat("es-CL", {
    style: "currency",
    currency: "CLP",
    maximumFractionDigits: 0
  }).format(n)
}

function authorInitials(name) {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return "?"
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

/** Enrich one API item for templates (price_formatted, rating_stars, …). */
export function enrichItem(item) {
  const ctx = { ...(item || {}) }
  for (const [key, value] of Object.entries(ctx)) {
    if (value == null) ctx[key] = ""
  }
  if (Object.prototype.hasOwnProperty.call(item || {}, "price")) {
    ctx.price_formatted = formatClp(item.price)
  }
  if (Object.prototype.hasOwnProperty.call(item || {}, "rating")) {
    const n = Math.min(5, Math.max(0, Math.round(Number(item.rating) || 0)))
    ctx.rating_stars = `${"★".repeat(n)}${"☆".repeat(5 - n)}`
  }
  if (ctx.author_name) {
    ctx.author_initials = authorInitials(String(ctx.author_name))
  }
  if (item?.author_age != null && item.author_age !== "") {
    ctx.author_age_label = `${item.author_age} años`
  } else {
    ctx.author_age_label = ""
  }
  if (!ctx.excerpt && ctx.description) {
    ctx.excerpt = ctx.description
  }
  return ctx
}

function mapCollection(items) {
  return (Array.isArray(items) ? items : []).map(enrichItem)
}

/**
 * Absolute apex canonical for a tenant path (pages path or apex-relative).
 *
 * @param {string | null | undefined} slug
 * @param {string | null | undefined} path
 */
export function canonicalUrlFor(slug, path) {
  if (!slug) return ""
  const entry = landingsConfigEntry(slug)
  if (!entry?.origin) return ""
  return apexCanonicalUrl(entry.origin, slug, path)
}

/** Context for landing / product index pages. */
export function landingContext(data, extra = {}) {
  const social = data.social || {}
  const address = data.address || {}
  const seo = data.seo || {}
  const ctx = { ...extra }
  for (const [key, value] of Object.entries(social)) {
    if (value != null) ctx[key] = value
  }
  for (const [key, value] of Object.entries(address)) {
    if (value != null) ctx[`address_${key}`] = value
  }
  ctx.seo_title = seo.title || ""
  ctx.seo_meta_description = seo.meta_description || ""
  ctx.seo_og_image_url = seo.og_image_url || ""
  ctx.products = mapCollection(data.products)
  ctx.services = mapCollection(data.services)
  ctx.testimonials = mapCollection(data.testimonials)
  if (ctx.canonical_url && !ctx.og_url) ctx.og_url = ctx.canonical_url
  return ctx
}

function enrichMediaList(items, productName) {
  return items.map((item, position) => {
    const labelN = position + 1
    return {
      ...enrichItem(item),
      index: item.index,
      label_n: labelN,
      alt: `${productName || "Producto"} ${labelN}`,
      hidden_class: position === 0 ? "" : "hidden",
      loading: position === 0 ? "eager" : "lazy",
      is_video: item.type === "video",
      is_image: item.type !== "video"
    }
  })
}

/** Context for a single product show page. */
export function showPageContext(product, data, {
  stylesheetHref,
  scriptHref,
  logoHref,
  faviconHref,
  slug
} = {}) {
  const productName = product.name || ""
  const raw = Array.isArray(product.media) ? product.media : []
  const withIndex = raw.map((item, index) => ({ ...item, index }))
  const images = withIndex.filter((item) => item.type === "image")
  const videos = withIndex.filter((item) => item.type === "video")
  const related = (data.products || [])
    .filter((p) => String(p.id) !== String(product.id))
    .slice(0, 4)

  const apexPath =
    (slug && apexPathFromPagesPath(product.path, slug)) ||
    (product.slug ? `/products/${product.slug}/` : product.id != null ? `/products/${product.id}/` : "/")
  const canonicalUrl = canonicalUrlFor(slug, apexPath)
  const enriched = enrichItem(product)
  const productJsonLd = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "Product",
    name: enriched.name || undefined,
    description: enriched.excerpt || enriched.description || undefined,
    sku: enriched.sku || undefined,
    image: enriched.image_url || undefined,
    url: canonicalUrl || undefined,
    offers: {
      "@type": "Offer",
      url: canonicalUrl || undefined,
      priceCurrency: enriched.currency || "CLP",
      price: Number.isFinite(Number(product.price)) ? Number(product.price) : undefined,
      availability: "https://schema.org/InStock"
    }
  })

  return landingContext(data, {
    ...enriched,
    stylesheet_href: stylesheetHref || "",
    script_href: scriptHref || "",
    logo_href: logoHref || "",
    favicon_href: faviconHref || "",
    media_count: withIndex.length,
    cover_images: enrichMediaList(images, productName),
    videos: enrichMediaList(videos, productName),
    media_slides: enrichMediaList(withIndex, productName),
    related_products: mapCollection(related),
    canonical_url: canonicalUrl,
    og_url: canonicalUrl,
    product_json_ld: productJsonLd
  })
}

export function registerDiskPartials(slug, root = process.cwd()) {
  const dir = resolve(root, slug, "partials")
  if (!existsSync(dir)) return

  for (const file of readdirSync(dir)) {
    if (!file.endsWith(".html")) continue
    const name = file.slice(0, -".html".length)
    Handlebars.registerPartial(name, readFileSync(join(dir, file), "utf8"))
  }
}

/** Compile tenant HTML with Handlebars + disk partials. */
export function renderLandingHtml(source, context, { slug, root = process.cwd() } = {}) {
  if (slug) registerDiskPartials(slug, root)
  return Handlebars.compile(String(source))(context)
}

/**
 * Derive apex path from a Vite HTML path (index or products/index).
 *
 * @param {string} path
 * @param {string} slug
 */
export function apexPathFromVitePath(path, slug) {
  const normalized = String(path || "").replaceAll("\\", "/")
  if (normalized.includes(`/${slug}/products`)) return "/products/"
  return "/"
}

/** @deprecated alias — inject plugin entry */
export function injectLandingHtml(html, data, { slug, root, apexPath } = {}) {
  const path = apexPath || "/"
  const canonicalUrl = canonicalUrlFor(slug, path)
  return renderLandingHtml(
    html,
    landingContext(data, {
      canonical_url: canonicalUrl,
      og_url: canonicalUrl
    }),
    { slug, root }
  )
}

export function needsLandingInject(html) {
  return html.includes("{{")
}

export function resolveApiUrl(slug, command) {
  const envKey = `LANDING_API_URL_${slug.replaceAll("-", "_").toUpperCase()}`
  if (process.env[envKey]) return process.env[envKey]
  if (process.env.LANDING_API_URL) return process.env.LANDING_API_URL

  const entry = landingsConfig[slug]
  if (!entry?.apiUrl) return null

  return command === "serve" ? entry.apiUrl.development : entry.apiUrl.production
}

export function slugFromPath(path) {
  const normalized = path.replaceAll("\\", "/")
  const pagesMatch = normalized.match(/(?:^|\/)pages\/([^/]+)\//)
  if (pagesMatch) return pagesMatch[1]

  const relMatch = normalized.match(/(?:^|\/)([^/]+)\/(?:products\/)?index\.html$/)
  if (relMatch && landingsConfig[relMatch[1]]) return relMatch[1]

  const showMatch = normalized.match(/(?:^|\/)([^/]+)\/products\/show\.html$/)
  if (showMatch && landingsConfig[showMatch[1]]) return showMatch[1]

  return null
}

export async function fetchLanding(apiUrl) {
  const response = await fetch(apiUrl, {
    headers: { Accept: "application/json" }
  })
  if (!response.ok) {
    throw new Error(`landing_api_${response.status}`)
  }
  return response.json()
}

export function landingsConfigEntry(slug) {
  return landingsConfig[slug] || null
}
