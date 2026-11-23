#!/usr/bin/env node
/**
 * Write generated wrangler JSONC files under pages/apex/.generated/
 */

import { mkdirSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { listApexes, wranglerConfigFor } from "./list-apexes.mjs"

const apexRoot = join(dirname(fileURLToPath(import.meta.url)), "..")
const pagesRoot = join(apexRoot, "..")
const outDir = join(apexRoot, ".generated")

const filterSlug = process.argv[2] || null

const landings = await listApexes(pagesRoot)
const selected = filterSlug ? landings.filter((l) => l.slug === filterSlug) : landings

if (filterSlug && selected.length === 0) {
  console.error(`[apex] no apex.config.js for slug "${filterSlug}"`)
  process.exit(1)
}

mkdirSync(outDir, { recursive: true })

/** @type {{ slug: string, configPath: string, landing: import("./list-apexes.mjs").ApexLanding }[]} */
const written = []

for (const landing of selected) {
  const configPath = join(outDir, `${landing.slug}.jsonc`)
  const config = wranglerConfigFor(landing)
  // main is relative to the wrangler config file location (pages/apex/.generated/)
  // Point at shared Worker source one level up.
  config.main = "../src/index.js"
  writeFileSync(configPath, `${JSON.stringify(config, null, 2)}\n`)
  written.push({ slug: landing.slug, configPath, landing })
  console.log(`[apex] wrote ${configPath} (${landing.workerName} → ${landing.host})`)
}

export { written, outDir, pagesRoot, apexRoot }
