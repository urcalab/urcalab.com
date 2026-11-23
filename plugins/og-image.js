/**
 * Open Graph images rendered at build with sharp: a 1200×630 PNG with the page title, a
 * subtitle, an optional logo tile and a footer, on a brand color. Text is an SVG layer, so
 * the fonts come from the build machine's fontconfig (DejaVu on Ubuntu runners); the woff2
 * files the site ships are not used here.
 *
 * Results are cached under pages/.cache/og/ (gitignored) by a hash of the inputs.
 */

import { createHash } from "node:crypto"
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import sharp from "sharp"

export const OG_WIDTH = 1200
export const OG_HEIGHT = 630
const CACHE_VERSION = 1
const PADDING = 80
const TITLE_FONT = "'DejaVu Sans Mono', 'Courier New', 'FreeMono', monospace"
const BODY_FONT = "'DejaVu Sans', 'Work Sans', Arial, sans-serif"
const LOGO_TILE = 150

function escapeXml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
}

/** Greedy word wrap for a monospace face (0.62em per glyph). */
function wrapTitle(text, fontSize, maxWidth) {
  const maxChars = Math.max(8, Math.floor(maxWidth / (fontSize * 0.62)))
  const words = String(text).trim().split(/\s+/)
  const lines = []
  let line = ""
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word
    if (candidate.length <= maxChars || !line) {
      line = candidate
    } else {
      lines.push(line)
      line = word
    }
  }
  if (line) lines.push(line)
  return lines
}

function fitTitle(text, maxWidth, maxLines = 3) {
  for (const size of [68, 60, 52, 46, 40]) {
    const lines = wrapTitle(text, size, maxWidth)
    if (lines.length <= maxLines) return { size, lines }
  }
  const lines = wrapTitle(text, 36, maxWidth).slice(0, maxLines)
  lines[maxLines - 1] = `${lines[maxLines - 1].slice(0, -1)}…`
  return { size: 36, lines }
}

/**
 * @param {{
 *   title: string,
 *   subtitle?: string,
 *   footer?: string,
 *   background?: string,
 *   color?: string,
 *   accent?: string,
 *   logo?: string | null,
 *   logoBackground?: string
 * }} spec
 * @param {{ cacheDir?: string }} [options]
 * @returns {Promise<Buffer>}
 */
export async function renderOgImage(spec, { cacheDir } = {}) {
  const {
    title,
    subtitle = "",
    footer = "urcalab.com",
    background = "#0057FF",
    color = "#FFFFFF",
    accent = "",
    logo = null,
    logoBackground = ""
  } = spec

  const logoBuffer = logo && existsSync(logo) ? readFileSync(logo) : null
  const key = createHash("sha1")
    .update(JSON.stringify({ v: CACHE_VERSION, title, subtitle, footer, background, color, accent, logoBackground }))
    .update(logoBuffer || "")
    .digest("hex")
  const cachePath = cacheDir ? join(cacheDir, `${key}.png`) : null
  if (cachePath && existsSync(cachePath)) return readFileSync(cachePath)

  const hasLogo = Boolean(logoBuffer)
  const textTop = hasLogo ? PADDING + LOGO_TILE + 48 : PADDING + 40
  const maxWidth = OG_WIDTH - PADDING * 2
  const { size, lines } = fitTitle(title, maxWidth, hasLogo ? 2 : 3)
  const lineHeight = Math.round(size * 1.18)
  const titleSvg = lines
    .map(
      (line, index) =>
        `<text x="${PADDING}" y="${textTop + size + index * lineHeight}" font-family="${TITLE_FONT}" font-weight="700" font-size="${size}" fill="${escapeXml(color)}">${escapeXml(line)}</text>`
    )
    .join("")
  const subtitleY = textTop + size + (lines.length - 1) * lineHeight + 56
  const subtitleSvg = subtitle
    ? `<text x="${PADDING}" y="${subtitleY}" font-family="${BODY_FONT}" font-size="30" fill="${escapeXml(color)}" fill-opacity="0.85">${escapeXml(subtitle)}</text>`
    : ""
  const bar = accent
    ? `<rect x="0" y="${OG_HEIGHT - 14}" width="${OG_WIDTH}" height="14" fill="${escapeXml(accent)}"/>`
    : `<rect x="${PADDING}" y="${OG_HEIGHT - PADDING - 2}" width="120" height="4" fill="${escapeXml(color)}" fill-opacity="0.6"/>`
  const footerSvg = `<text x="${OG_WIDTH - PADDING}" y="${OG_HEIGHT - PADDING + 8}" text-anchor="end" font-family="${TITLE_FONT}" font-size="26" fill="${escapeXml(color)}" fill-opacity="0.8">${escapeXml(footer)}</text>`
  const tileSvg = hasLogo
    ? `<rect x="${PADDING}" y="${PADDING}" width="${LOGO_TILE}" height="${LOGO_TILE}" rx="28" fill="${escapeXml(logoBackground || "#FFFFFF")}"/>`
    : ""

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${OG_WIDTH}" height="${OG_HEIGHT}">
<rect width="${OG_WIDTH}" height="${OG_HEIGHT}" fill="${escapeXml(background)}"/>
${tileSvg}${titleSvg}${subtitleSvg}${bar}${footerSvg}
</svg>`

  let image = sharp(Buffer.from(svg))
  if (hasLogo) {
    const inner = Math.round(LOGO_TILE * 0.72)
    const logoPng = await sharp(logoBuffer)
      .resize({ width: inner, height: inner, fit: "inside", withoutEnlargement: false })
      .png()
      .toBuffer()
    const meta = await sharp(logoPng).metadata()
    image = image.composite([
      {
        input: logoPng,
        left: PADDING + Math.round((LOGO_TILE - (meta.width || inner)) / 2),
        top: PADDING + Math.round((LOGO_TILE - (meta.height || inner)) / 2)
      }
    ])
  }

  const png = await image.png({ compressionLevel: 9, palette: true }).toBuffer()
  if (cachePath) {
    mkdirSync(cacheDir, { recursive: true })
    writeFileSync(cachePath, png)
  }
  return png
}
