/**
 * Vatio sales chat widget of workspace `urcalab`.
 * The publishable key (`vatpub_`) is accepted on https://urcalab.com, so auto-loading runs on the
 * apex host on main commercial pages. Clicking `[data-open-chat]` loads it immediately and opens
 * the launcher when available.
 */

const WORKSPACE = "urcalab"
const PUBLISHABLE_KEY = "vatpub_115cf532fa9b2cc2646cdb94a70e9bbbfcc113fc0fa9bb03"
const AUTO_PATHS = ["/", "/proyectos/", "/contacto/", "/como-trabajamos/"]

export function scheduleAsk() {
  if (location.hostname !== "urcalab.com" || !AUTO_PATHS.includes(location.pathname)) return
  const run = () => loadAsk()
  if ("requestIdleCallback" in window) {
    window.requestIdleCallback(run, { timeout: 5000 })
  } else {
    window.addEventListener("load", () => setTimeout(run, 1200), { once: true })
  }
}

export function loadAsk() {
  const existing = document.querySelector('script[data-workspace="' + WORKSPACE + '"]')
  if (existing) return Promise.resolve()
  return new Promise((resolve) => {
    const script = document.createElement("script")
    script.async = true
    script.src = "https://cdn.vatio.ai/v1/widget.js"
    Object.assign(script.dataset, {
      workspace: WORKSPACE,
      token: PUBLISHABLE_KEY,
      locale: "es",
      accent: "#0057FF",
      title: "Urcalab",
      greeting: "Hola. Cuéntame qué negocio tienes y te muestro casos parecidos o te ayudo a pedir tu demo.",
      suggestions: "Me quiero cambiar de Fitco o BoxMagic|Tengo un estudio de pilates o yoga|Tengo una barbería o salón|Quiero una demo con mi marca"
    })
    script.onload = () => resolve()
    script.onerror = () => resolve()
    document.head.appendChild(script)
  })
}

export async function openAsk() {
  await loadAsk()
  const tryOpen = () => {
    if (typeof window.VatioWidget?.open === "function") {
      window.VatioWidget.open()
      return true
    }
    if (typeof window.vatio?.open === "function") {
      window.vatio.open()
      return true
    }
    const launcher =
      document.querySelector('[data-vatio-launcher], button[aria-label*="chat" i], button[aria-label*="Urcalab" i]') ||
      [...document.querySelectorAll("iframe")].find((el) => /vatio/i.test(el.src || el.title || ""))
    if (launcher instanceof HTMLElement) {
      launcher.click()
      return true
    }
    return false
  }
  if (tryOpen()) return
  let attempts = 0
  const timer = setInterval(() => {
    attempts += 1
    if (tryOpen() || attempts >= 20) clearInterval(timer)
  }, 200)
}
