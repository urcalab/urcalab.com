/**
 * Single entry for every page of the Urcalab site (home, /proyectos/, project pages,
 * /contacto/, /como-trabajamos/, 404). Every page works fully without JS; this adds:
 *   - Umami analytics (lazy, apex host only)
 *   - Vatio sales chat widget (lazy on commercial pages, or on demand via [data-open-chat])
 *   - Interactive rubro chips ([data-wa-picker]) that tailor the WhatsApp prefilled message
 *   - Legacy anchors on the home: #clientes → /proyectos/, #contacto → /contacto/
 */

import { openAsk, scheduleAsk } from "./ask.js"
import { scheduleUmami, track } from "./umami.js"

scheduleUmami()
scheduleAsk()
redirectLegacyAnchors()
initWhatsappPickers()
initChatTriggers()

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

function initWhatsappPickers() {
  const params = new URLSearchParams(location.search)
  const initialRubro = (params.get("rubro") || params.get("vertical") || "").trim()

  for (const picker of document.querySelectorAll("[data-wa-picker]")) {
    const number = picker.dataset.waNumber || "56964593572"
    const defaultMsg = picker.dataset.waDefault || "Hola, quiero pedir una demo de Urcalab para mi negocio."
    const link = picker.querySelector("[data-wa-link]")
    const chips = [...picker.querySelectorAll("[data-wa-rubro]")]
    if (!link || chips.length === 0) continue

    const selectChip = (chip) => {
      const isAlreadySelected = chip.getAttribute("aria-pressed") === "true"
      for (const item of chips) item.setAttribute("aria-pressed", "false")
      if (isAlreadySelected) {
        link.href = `https://wa.me/${number}?text=${encodeURIComponent(defaultMsg)}`
        return
      }
      chip.setAttribute("aria-pressed", "true")
      const msg = chip.dataset.waMessage || defaultMsg
      link.href = `https://wa.me/${number}?text=${encodeURIComponent(msg)}`
      track("wa_rubro_select", { rubro: chip.dataset.waRubro })
    }

    for (const chip of chips) {
      chip.addEventListener("click", () => selectChip(chip))
    }

    if (initialRubro) {
      const match = chips.find((chip) => chip.dataset.waRubro === initialRubro)
      if (match) selectChip(match)
    }
  }
}

function initChatTriggers() {
  for (const button of document.querySelectorAll("[data-open-chat]")) {
    button.addEventListener("click", () => {
      track("open_chat_click")
      void openAsk()
    })
  }
}
