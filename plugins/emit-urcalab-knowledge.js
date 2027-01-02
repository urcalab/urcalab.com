/**
 * Emit dist/urcalab/proyectos/knowledge.md: the portfolio (projects/*.yml + modules.yml) as one
 * Markdown file, the knowledge source for the "Pregúntale a Urcalab" Vatio agent (plan 03 §4.5)
 * and a plain-text view of /proyectos/ for crawlers. Served at https://urcalab.com/proyectos/knowledge.md.
 * Links only to pages that exist (projects, como-trabajamos); modules are plain text.
 */

import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs"
import { join, resolve } from "node:path"
import yaml from "js-yaml"

const ORIGIN = "https://urcalab.com"

function load(path) {
  return yaml.load(readFileSync(path, "utf8"), { filename: path })
}

export function buildUrcalabKnowledge(siteDir) {
  const modules = load(join(siteDir, "modules.yml"))
  const moduleName = new Map(modules.map((m) => [m.slug, m.name]))
  const projects = readdirSync(join(siteDir, "projects"))
    .filter((file) => file.endsWith(".yml"))
    .map((file) => load(join(siteDir, "projects", file)))
    .sort((a, b) => (a.order ?? 999) - (b.order ?? 999))

  const lines = [
    "# Urcalab: proyectos y módulos",
    "",
    `Generado desde pages/urcalab/projects/*.yml y modules.yml. Contacto: WhatsApp https://wa.me/56964593572 · Cómo trabajamos: ${ORIGIN}/como-trabajamos/`,
    "",
    "## Proyectos",
    ""
  ]
  for (const p of projects) {
    lines.push(`### ${p.name} (${ORIGIN}/proyectos/${p.slug}/)`, "")
    if (p.tagline) lines.push(`- En una línea: ${p.tagline}`)
    lines.push(`- Cliente: ${p.client} · Rubro: ${p.vertical} · Producto: ${p.product} · Estado: ${p.status}`)
    if (p.platforms?.length) lines.push(`- Plataformas: ${p.platforms.join(", ")}`)
    lines.push(`- Módulos: ${(p.modules || []).map((slug) => moduleName.get(slug) || slug).join(", ")}`)
    if (p.keywords?.length) lines.push(`- Palabras clave: ${p.keywords.join(", ")}`)
    for (const key of ["problem", "solution", "result"]) {
      if (p.story?.[key]) lines.push(`- ${{ problem: "Problema", solution: "Solución", result: "Resultado" }[key]}: ${p.story[key].trim()}`)
    }
    lines.push("")
  }
  lines.push("## Módulos", "")
  for (const m of modules) {
    lines.push(`- **${m.name}**: ${m.blurb}${m.synonyms?.length ? ` Sinónimos: ${m.synonyms.join(", ")}.` : ""}`)
  }
  return lines.join("\n") + "\n"
}

export function emitUrcalabKnowledgePlugin() {
  let root = process.cwd()
  return {
    name: "emit-urcalab-knowledge",
    apply: "build",
    configResolved(config) {
      root = config.root
    },
    writeBundle(options) {
      const dest = join(options.dir || resolve(root, "dist"), "urcalab/proyectos/knowledge.md")
      mkdirSync(join(dest, ".."), { recursive: true })
      writeFileSync(dest, buildUrcalabKnowledge(resolve(root, "urcalab")))
    }
  }
}
