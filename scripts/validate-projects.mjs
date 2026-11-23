#!/usr/bin/env node
/**
 * Validate the static collections of every landing in collections.config.js and cross-check
 * each project that names a Wave tenant against backend/config/tenants/<tenant>/config.yml
 * merged like TenantConfig::Store does (default → template → tenant).
 *
 * Runs before `npm run build` (package.json "prebuild"). Schema errors (missing keys, bad
 * enums, unknown module slugs, slug ≠ file name) fail with exit 1. A project that lists a
 * module whose feature flag is off for its tenant only prints a warning, unless the project
 * accepts it in `flag_exceptions: { <module>: <why> }`.
 *
 *   node scripts/validate-projects.mjs            # all landings
 *   node scripts/validate-projects.mjs urcalab    # one landing
 */

import { existsSync, readFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import yaml from "js-yaml"
import { collectionsSlugs, loadCollections } from "../plugins/static-collections.js"

const pagesRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..")
// The tenant cross-check reads the Wave checkout next to this repo (~/urcalab/wave/backend), or
// WAVE_BACKEND_DIR. Without it (CI) the check is skipped and only the schema runs.
const backendRoot = process.env.WAVE_BACKEND_DIR || resolve(pagesRoot, "..", "wave", "backend")
const tenantsDir = join(backendRoot, "config", "tenants")
const templatesDir = join(backendRoot, "config", "tenant_templates")
const FLAG_SECTIONS = ["feature_set", "system_configuration"]

const only = process.argv.slice(2).filter((arg) => !arg.startsWith("-"))
const slugs = only.length > 0 ? only : collectionsSlugs()

let errors = 0
let warnings = 0

const log = {
  error: (message) => {
    errors += 1
    console.error(`  ✗ ${message}`)
  },
  warn: (message) => {
    warnings += 1
    console.warn(`  ! ${message}`)
  },
  info: (message) => console.log(`  · ${message}`),
  ok: (message) => console.log(`  ✓ ${message}`)
}

/* ---------------------------------------------------------------- tenant yaml */

function readYamlFile(path) {
  return yaml.load(readFileSync(path, "utf8"), { filename: path }) || {}
}

/** Same semantics as TenantConfig::Store.deep_merge (hashes merge, anything else overrides). */
function deepMerge(base, override) {
  if (!base || typeof base !== "object" || Array.isArray(base)) return override
  if (!override || typeof override !== "object" || Array.isArray(override)) return override ?? base
  const result = { ...base }
  for (const [key, value] of Object.entries(override)) {
    result[key] =
      value && typeof value === "object" && !Array.isArray(value) && base[key] && typeof base[key] === "object"
        ? deepMerge(base[key], value)
        : value
  }
  return result
}

const tenantCache = new Map()

/** Merged config of a tenant, or null when the YAML is not around (pages built alone). */
function tenantConfig(slug) {
  if (tenantCache.has(slug)) return tenantCache.get(slug)
  const defaultPath = join(tenantsDir, "default", "config.yml")
  const tenantPath = join(tenantsDir, slug, "config.yml")
  let result = null
  if (existsSync(defaultPath) && existsSync(tenantPath)) {
    const defaults = readYamlFile(defaultPath)
    const tenant = readYamlFile(tenantPath)
    const templateName = typeof tenant.template === "string" ? tenant.template.trim() : ""
    let template = {}
    if (templateName) {
      const templatePath = join(templatesDir, `${templateName}.yml`)
      if (existsSync(templatePath)) template = readYamlFile(templatePath)
      else log.warn(`tenant ${slug}: template "${templateName}" not found in config/tenant_templates/`)
    }
    result = { merged: deepMerge(deepMerge(defaults, template), tenant), defaults, template: templateName }
  }
  tenantCache.set(slug, result)
  return result
}

function flagState(config, key) {
  for (const section of FLAG_SECTIONS) {
    const value = config.merged?.[section]?.[key]
    if (value !== undefined) return { known: true, enabled: value === true }
    if (config.defaults?.[section] && key in config.defaults[section]) return { known: true, enabled: false }
  }
  return { known: false, enabled: false }
}

/* --------------------------------------------------------------------- main */

console.log(`[validate] collections: ${slugs.join(", ")}`)
if (!existsSync(tenantsDir)) {
  console.log(`[validate] ${tenantsDir} not found; tenant cross-check skipped`)
}

for (const slug of slugs) {
  console.log(`\n${slug}/`)
  let loaded
  try {
    loaded = loadCollections(slug, { root: pagesRoot })
  } catch (error) {
    log.error(error.message)
    continue
  }

  for (const message of loaded.errors) log.error(message)

  const counts = Object.entries(loaded.collections).map(([name, { items }]) => `${items.length} ${name}`)
  if (loaded.errors.length === 0) log.ok(`schema: ${counts.join(", ")}`)

  const modules = loaded.collections.modulos?.items || []
  const projects = loaded.collections.proyectos?.items || []
  if (modules.length === 0 || projects.length === 0) continue

  const moduleBySlug = new Map(modules.map((module) => [module.slug, module]))
  const modulesByFlag = new Map()
  for (const module of modules) {
    const flags = module.feature_flag == null ? [] : [module.feature_flag].flat()
    for (const flag of flags) {
      if (!modulesByFlag.has(flag)) modulesByFlag.set(flag, [])
      modulesByFlag.get(flag).push(module.slug)
    }
  }

  for (const project of projects) {
    const label = `proyectos/${project.slug}`
    if (!project.tenant) {
      log.info(`${label}: no tenant, cross-check skipped`)
      continue
    }
    const config = tenantConfig(project.tenant)
    if (!config) {
      log.info(`${label}: config/tenants/${project.tenant}/config.yml not found, cross-check skipped`)
      continue
    }

    const exceptions = project.flag_exceptions && typeof project.flag_exceptions === "object" ? project.flag_exceptions : {}
    let mismatches = 0
    const listed = new Set(project.modules || [])

    for (const moduleSlug of listed) {
      const module = moduleBySlug.get(moduleSlug)
      if (!module || module.feature_flag == null) continue
      const flags = [module.feature_flag].flat()
      const states = flags.map((flag) => ({ flag, ...flagState(config, flag) }))
      for (const { flag, known } of states) {
        if (!known) log.warn(`${label}: module "${moduleSlug}" maps to unknown flag "${flag}" (not in default config.yml)`)
      }
      if (states.some((state) => state.enabled)) continue
      const why = exceptions[moduleSlug]
      const flagsText = flags.join(" / ")
      if (why) {
        log.info(`${label}: "${moduleSlug}" accepted without ${flagsText} on tenant ${project.tenant} (${why})`)
      } else {
        mismatches += 1
        log.warn(`${label}: lists "${moduleSlug}" but tenant ${project.tenant} has ${flagsText} off`)
      }
    }

    for (const moduleSlug of Object.keys(exceptions)) {
      if (!listed.has(moduleSlug)) log.warn(`${label}: flag_exceptions names "${moduleSlug}", which is not in modules`)
    }

    // Enabled flags whose module the project does not list: a hint, not a problem.
    const missing = []
    for (const [flag, moduleSlugs] of modulesByFlag) {
      if (!flagState(config, flag).enabled) continue
      for (const moduleSlug of moduleSlugs) if (!listed.has(moduleSlug)) missing.push(moduleSlug)
    }
    if (missing.length > 0) {
      log.info(`${label}: tenant ${project.tenant} also has on: ${[...new Set(missing)].join(", ")} (not listed)`)
    }

    const template = config.template ? ` (template ${config.template})` : ""
    if (mismatches === 0) log.ok(`${label}: ${listed.size} modules match tenant ${project.tenant}${template}`)
  }
}

console.log(`\n[validate] ${errors} error(s), ${warnings} warning(s)`)
if (errors > 0) {
  console.error("[validate] fix the data errors above; the build does not continue.")
  process.exit(1)
}
