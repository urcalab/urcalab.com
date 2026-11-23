#!/usr/bin/env node
/**
 * Deploy all (or one) apex Workers from pages/<slug>/apex.config.js
 *
 * Usage:
 *   node apex/scripts/deploy.mjs
 *   node apex/scripts/deploy.mjs urcalab
 *   SYNC_SECRETS=1 node apex/scripts/deploy.mjs
 */

import { spawnSync } from "node:child_process"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { listApexes, wranglerConfigFor } from "./list-apexes.mjs"
import { mkdirSync, writeFileSync } from "node:fs"

const apexRoot = join(dirname(fileURLToPath(import.meta.url)), "..")
const pagesRoot = join(apexRoot, "..")
const outDir = join(apexRoot, ".generated")
const filterSlug = process.argv[2] || null
const syncSecrets = process.env.SYNC_SECRETS === "1" || process.env.SYNC_SECRETS === "true"
const purgeToken = (process.env.APEX_CACHE_PURGE_TOKEN || "").trim()

const landings = await listApexes(pagesRoot)
const selected = filterSlug ? landings.filter((l) => l.slug === filterSlug) : landings

if (filterSlug && selected.length === 0) {
  console.error(`[apex] no apex.config.js for slug "${filterSlug}"`)
  process.exit(1)
}

if (selected.length === 0) {
  console.log("[apex] no apex configs found; nothing to deploy")
  process.exit(0)
}

mkdirSync(outDir, { recursive: true })

function run(command, args, opts = {}) {
  const result = spawnSync(command, args, {
    stdio: opts.input != null ? ["pipe", "inherit", "inherit"] : "inherit",
    cwd: opts.cwd || apexRoot,
    env: process.env,
    input: opts.input,
    encoding: opts.input != null ? "utf8" : undefined
  })
  if (result.status !== 0) {
    process.exit(result.status ?? 1)
  }
}

for (const landing of selected) {
  const configPath = join(outDir, `${landing.slug}.jsonc`)
  const config = wranglerConfigFor(landing)
  config.main = "../src/index.js"
  writeFileSync(configPath, `${JSON.stringify(config, null, 2)}\n`)
  console.log(`[apex] deploying ${landing.workerName} (${landing.host})`)
  run("npx", ["wrangler", "deploy", "-c", configPath])

  if (syncSecrets) {
    if (!purgeToken) {
      console.log(`[apex] SYNC_SECRETS set but APEX_CACHE_PURGE_TOKEN empty; skip secret for ${landing.slug}`)
    } else {
      console.log(`[apex] syncing APEX_CACHE_PURGE_TOKEN on ${landing.workerName}`)
      run("npx", ["wrangler", "secret", "put", "APEX_CACHE_PURGE_TOKEN", "-c", configPath], {
        input: purgeToken
      })
    }
  }
}

console.log(`[apex] deployed ${selected.length} Worker(s)`)
