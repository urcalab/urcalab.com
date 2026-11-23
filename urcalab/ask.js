/**
 * "Pregúntale a Urcalab" (plan 03 §4.5): the Vatio chat widget of workspace `urcalab`
 * (agents/urcalab), anonymous, on the home and /proyectos/ only. The key is a publishable one
 * (vatpub_, public by design) that Vatio accepts only from https://urcalab.com, so the widget
 * loads on the apex alone: the Pages mirror and localhost would be refused anyway.
 */

const WORKSPACE = "urcalab"
const PUBLISHABLE_KEY = "vatpub_115cf532fa9b2cc2646cdb94a70e9bbbfcc113fc0fa9bb03"
const PATHS = ["/", "/proyectos/"]

export function scheduleAsk() {
  if (location.hostname !== "urcalab.com" || !PATHS.includes(location.pathname)) return
  const run = () => loadAsk()
  if ("requestIdleCallback" in window) {
    window.requestIdleCallback(run, { timeout: 6000 })
  } else {
    window.addEventListener("load", () => setTimeout(run, 1500), { once: true })
  }
}

function loadAsk() {
  if (document.querySelector('script[data-workspace="' + WORKSPACE + '"]')) return
  const script = document.createElement("script")
  script.async = true
  script.src = "https://cdn.vatio.ai/v1/widget.js"
  Object.assign(script.dataset, {
    workspace: WORKSPACE,
    token: PUBLISHABLE_KEY,
    locale: "es",
    accent: "#0057FF",
    greeting: "Cuéntame tu negocio y te muestro proyectos parecidos que ya hicimos.",
    suggestions: "¿Han hecho algo para clínicas?|Tengo un estudio de pilates|¿Cómo trabajan?|Quiero una tienda con app"
  })
  document.body.appendChild(script)
}
