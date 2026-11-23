#!/usr/bin/env node
/**
 * POST /__apex_cache_purge on every configured apex host.
 *
 * An apex whose DNS does not resolve yet (a landing merged before its domain
 * points at Cloudflare, like urcafit.com on 2026-10-20) is reported and
 * skipped: there is no cache to purge there. A host that answers with an
 * error still fails the run, since that means a wrong token or Worker.
 */

import { listApexes } from "./list-apexes.mjs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const pagesRoot = join(dirname(fileURLToPath(import.meta.url)), "..", "..")
const token = (process.env.APEX_CACHE_PURGE_TOKEN || "").trim()

if (!token) {
  console.log("[apex] APEX_CACHE_PURGE_TOKEN not set; skipping purge")
  process.exit(0)
}

const landings = await listApexes(pagesRoot)
if (landings.length === 0) {
  console.log("[apex] no apex configs; skipping purge")
  process.exit(0)
}

let purged = 0
let failed = 0

for (const landing of landings) {
  console.log(`[apex] purging ${landing.purgeUrl}`)
  let response
  try {
    response = await fetch(landing.purgeUrl, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` }
    })
  } catch (error) {
    const cause = error?.cause?.code || error?.code || error?.message
    console.warn(`[apex] ${landing.host} unreachable (${cause}); skipping — point its DNS at Cloudflare and redeploy to purge`)
    continue
  }

  if (!response.ok) {
    const body = await response.text().catch(() => "")
    console.error(`[apex] purge failed for ${landing.host}: ${response.status} ${body}`)
    failed += 1
    continue
  }

  purged += 1
}

if (failed > 0) {
  process.exit(1)
}

console.log(`[apex] purged ${purged} of ${landings.length} host(s)`)
