#!/usr/bin/env node

import { mkdirSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { spawn } from "node:child_process"
import { listApexes } from "./list-apexes.mjs"

const apexRoot = join(dirname(fileURLToPath(import.meta.url)), "..")
const pagesRoot = join(apexRoot, "..")
const outDir = join(apexRoot, ".generated")
const configPath = join(outDir, "dev.jsonc")
const gatewayPort = process.env.GATEWAY_PORT || "3000"
const railsPort = process.env.RAILS_PORT || "3001"
const pagesPort = process.env.PAGES_PORT || "5173"
const landings = await listApexes(pagesRoot)

mkdirSync(outDir, { recursive: true })
writeFileSync(
  configPath,
  `${JSON.stringify({
    name: "wave-apex-dev",
    main: "../src/dev.js",
    compatibility_date: "2026-07-29",
    vars: {
      LOCAL_APEXES: JSON.stringify(landings.map(({slug, pagesPrefixes}) => ({slug, pagesPrefixes}))),
      PAGES_ORIGIN: `http://localhost:${pagesPort}`,
      RAILS_PORT: railsPort
    }
  }, null, 2)}\n`
)

console.log(`[apex:dev] gateway http://*.lvh.me:${gatewayPort}`)
console.log(`[apex:dev] Rails :${railsPort}; Pages/Vite :${pagesPort}`)
console.log(`[apex:dev] static landings: ${landings.map(({slug}) => slug).join(", ") || "none"}`)

const child = spawn(
  "npx",
  ["wrangler", "dev", "-c", configPath, "--port", gatewayPort, "--ip", "0.0.0.0"],
  {
    cwd: pagesRoot,
    env: process.env,
    stdio: "inherit"
  }
)

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => child.kill(signal))
}

child.on("exit", (code, signal) => {
  if (signal) process.kill(process.pid, signal)
  process.exit(code ?? 1)
})
