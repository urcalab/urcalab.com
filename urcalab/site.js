/**
 * Single entry for every page of the Urcalab site (home, /proyectos/ and the generated project
 * pages, contacto, como-trabajamos, 404). The pages are static HTML and read fully
 * without JS; this only adds:
 *   - Umami (lazy, apex host only)
 *   - "Pregúntale a Urcalab", the Vatio chat widget (lazy, apex home and /proyectos/ only)
 *   - legacy anchors on the home: #clientes → /proyectos/, #contacto → /contacto/
 *   - the lead form ([data-lead-form]) with Turnstile and URL prefill
 */

import { scheduleAsk } from "./ask.js"
import { initLeadForm } from "./lead-form.js"
import { scheduleUmami } from "./umami.js"

scheduleUmami()
scheduleAsk()
redirectLegacyAnchors()

const leadForm = document.querySelector("[data-lead-form]")
if (leadForm) initLeadForm(leadForm)

/** Links published before the site had inner pages pointed at anchors of the home. */
function redirectLegacyAnchors() {
  const body = document.body
  if (!body || body.dataset.page !== "home") return
  const targets = {
    "#clientes": body.dataset.redirectClientes,
    "#contacto": body.dataset.redirectContacto
  }
  const target = targets[location.hash]
  if (target) location.replace(target)
}
