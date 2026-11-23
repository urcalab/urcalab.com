/**
 * Local multi-host gateway.
 *
 * Wrangler owns the public development port, serves configured apex landing
 * paths from Pages/Vite, and forwards every other request to Rails.
 */

const VITE_INTERNAL_PREFIXES = ["/@vite/", "/@id/", "/@fs/", "/node_modules/", "/__pages_hmr"]
const PAGE_ASSET_PATTERN = /\.(?:avif|css|gif|ico|jpe?g|js|json|map|mp4|png|svg|webm|webp|woff2?)$/

function localLandings(env) {
  try {
    const parsed = JSON.parse(env.LOCAL_APEXES || "[]")
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function landingForHostname(hostname, env) {
  const slug = hostname.endsWith(".lvh.me") ? hostname.slice(0, -".lvh.me".length) : null
  if (!slug) return null

  return localLandings(env).find((landing) => landing.slug === slug) || null
}

function pagesPathFor(pathname, landing) {
  if (pathname === "/") return landing.pagesPrefixes.includes("/") ? `/${landing.slug}/` : null
  if (pathname === "/favicon.ico") return `/${landing.slug}/favicon.ico`
  if (pathname === "/robots.txt" || pathname === "/sitemap.xml") {
    return `/${landing.slug}${pathname}`
  }

  for (const prefix of landing.pagesPrefixes) {
    if (prefix === "/") continue
    if (pathname === prefix || pathname.startsWith(`${prefix}/`)) {
      const suffix = pathname.slice(prefix.length)
      const pagesPath = `/${landing.slug}${prefix}${suffix}`
      return pagesPath.endsWith("/") || pagesPath.includes(".") ? pagesPath : `${pagesPath}/`
    }
  }

  return null
}

function viteAssetPath(pathname, landing) {
  if (pathname.startsWith("/__pages/")) return pathname.slice("/__pages".length)
  if (VITE_INTERNAL_PREFIXES.some((prefix) => pathname.startsWith(prefix))) return pathname
  if (pathname.startsWith(`/${landing.slug}/`)) return pathname

  return null
}

function rewriteLandingHtml(html, slug) {
  const slugPath = `/${slug}`

  return html.replace(/\b(href|src)=(["'])([^"']+)\2/g, (match, attribute, quote, value) => {
    const pathname = value.split(/[?#]/, 1)[0]
    let rewritten = value

    if (value.startsWith("/@vite/")) {
      rewritten = `/__pages${value}`
    } else if (value.startsWith("./") && PAGE_ASSET_PATTERN.test(pathname)) {
      rewritten = `/__pages/${slug}/${value.slice(2)}`
    } else if (value.startsWith(`${slugPath}/`) && PAGE_ASSET_PATTERN.test(pathname)) {
      rewritten = `/__pages${value}`
    } else if (value === slugPath || value === `${slugPath}/`) {
      rewritten = "/"
    } else if (value.startsWith(`${slugPath}/`)) {
      rewritten = value.slice(slugPath.length)
    }

    return `${attribute}=${quote}${rewritten}${quote}`
  })
}

async function proxyToPages(request, env, landing, pagesPath) {
  const upstream = new URL(request.url)
  const pagesOrigin = new URL(env.PAGES_ORIGIN || "http://localhost:5173")
  upstream.protocol = pagesOrigin.protocol
  upstream.hostname = pagesOrigin.hostname
  upstream.port = pagesOrigin.port
  upstream.pathname = pagesPath

  const response = await fetch(new Request(upstream, request), { redirect: "manual" })
  const contentType = response.headers.get("Content-Type") || ""

  if (!contentType.includes("text/html")) {
    const headers = new Headers(response.headers)
    headers.set("Cache-Control", "no-store")
    headers.set("X-Apex-Slug", landing.slug)
    headers.set("X-Apex-Pages-Path", pagesPath)
    return new Response(response.body, { status: response.status, headers })
  }

  const headers = new Headers(response.headers)
  headers.delete("Content-Length")
  headers.delete("Content-Encoding")
  headers.set("Cache-Control", "no-store")
  headers.set("X-Apex-Slug", landing.slug)
  headers.set("X-Apex-Pages-Path", pagesPath)

  return new Response(rewriteLandingHtml(await response.text(), landing.slug), {
    status: response.status,
    headers
  })
}

async function proxyToRails(request, env) {
  const incoming = new URL(request.url)
  const railsOrigin = new URL(`http://127.0.0.1:${env.RAILS_PORT || "3001"}`)
  const upstream = new URL(request.url)
  upstream.protocol = railsOrigin.protocol
  upstream.hostname = railsOrigin.hostname
  upstream.port = railsOrigin.port

  const headers = new Headers(request.headers)
  // Keep the public Host so Rails tenant resolution and URL helpers see
  // tunnel.urcalab.com (or *.lvh.me), not 127.0.0.1. Fetching the public
  // hostname on :3001 would loop through Cloudflare when using the device tunnel.
  headers.set("Host", incoming.host)
  headers.set("X-Forwarded-Host", incoming.host)
  headers.set("X-Forwarded-Port", incoming.port || (incoming.protocol === "https:" ? "443" : "80"))
  headers.set("X-Forwarded-Proto", incoming.protocol.replace(":", ""))

  const response = await fetch(new Request(upstream, {
    method: request.method,
    headers,
    body: request.method === "GET" || request.method === "HEAD" ? undefined : request.body,
    redirect: "manual"
  }))

  if (response.status === 101) return response

  const responseHeaders = new Headers(response.headers)
  const location = responseHeaders.get("Location")
  if (location) {
    try {
      const redirect = new URL(location)
      if (redirect.hostname === upstream.hostname && redirect.port === upstream.port) {
        redirect.protocol = incoming.protocol
        redirect.host = incoming.host
        responseHeaders.set("Location", redirect.toString())
      }
    } catch {
      // Relative redirects already preserve the public gateway origin.
    }
  }

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers: responseHeaders
  })
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    const landing = landingForHostname(url.hostname, env)

    if (landing && (request.method === "GET" || request.method === "HEAD")) {
      const pagesPath = pagesPathFor(url.pathname, landing) || viteAssetPath(url.pathname, landing)
      if (pagesPath) return proxyToPages(request, env, landing, pagesPath)
    }

    return proxyToRails(request, env)
  }
}
