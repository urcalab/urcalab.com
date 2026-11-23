/**
 * Lead form (/contacto/): Turnstile loaded when the form scrolls into view, prefill from the
 * URL (?source=&vertical=&message=), extra fields folded into `message`, POST /leads
 * same-origin (the apex host selects the Wave tenant; Rails answers, not the Worker).
 *
 * `source` is whitelisted to urcalab_* so the operator's lead list stays clean:
 * urcalab_contacto (default), urcalab_proyecto_<slug> (CTA of a project page), urcalab_proyectos,
 * urcalab_404, urcalab_chat (the Vatio agent's link).
 */

import { track } from "./umami.js"

const turnstileSiteKey = import.meta.env.VITE_TURNSTILE_SITE_KEY
const SOURCE_RE = /^urcalab_[a-z0-9_]{1,40}$/
const MESSAGE_MAX = 4000

export function initLeadForm(form) {
  const feedback = form.querySelector("[data-feedback]")
  const submitButton = form.querySelector("[data-submit]")
  const widget = form.querySelector("[data-turnstile]")
  const sourceInput = form.querySelector("[data-lead-source]")
  const messageInput = form.querySelector("[data-lead-message]")
  const verticalSelect = form.querySelector("[data-lead-vertical]")
  const defaultSource = form.dataset.sourceDefault || "urcalab_contacto"

  let turnstileToken = null
  let turnstileWidgetId = null
  let turnstileScriptPromise = null

  prefillFromUrl()

  function showFeedback(message, isError = false) {
    if (!feedback) return
    feedback.textContent = message
    feedback.classList.remove("hidden", "text-green-700", "text-red-600")
    feedback.classList.add(isError ? "text-red-600" : "text-green-700")
  }

  function prefillFromUrl() {
    const params = new URLSearchParams(location.search)
    const source = (params.get("source") || "").trim()
    if (sourceInput) sourceInput.value = SOURCE_RE.test(source) ? source : defaultSource
    const vertical = params.get("vertical") || ""
    if (verticalSelect && vertical && [...verticalSelect.options].some((option) => option.value === vertical)) {
      verticalSelect.value = vertical
    }
    const message = (params.get("message") || "").slice(0, MESSAGE_MAX)
    if (messageInput && message && !messageInput.value) messageInput.value = message
  }

  function resetTurnstile() {
    if (turnstileWidgetId !== null && window.turnstile) window.turnstile.reset(turnstileWidgetId)
    turnstileToken = null
  }

  function loadTurnstileScript() {
    if (window.turnstile) return Promise.resolve()
    if (turnstileScriptPromise) return turnstileScriptPromise
    turnstileScriptPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script")
      script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
      script.async = true
      script.onload = () => resolve()
      script.onerror = () => reject(new Error("turnstile_load_failed"))
      document.head.appendChild(script)
    })
    return turnstileScriptPromise
  }

  async function initTurnstile() {
    if (!turnstileSiteKey || typeof turnstileSiteKey !== "string") {
      showFeedback("Falta configurar VITE_TURNSTILE_SITE_KEY.", true)
      if (submitButton) submitButton.disabled = true
      return
    }
    try {
      await loadTurnstileScript()
    } catch {
      showFeedback("No pudimos cargar la verificación de seguridad.", true)
      return
    }
    if (turnstileWidgetId !== null || !widget) return
    turnstileWidgetId = window.turnstile.render(widget, {
      sitekey: turnstileSiteKey,
      callback: (token) => {
        turnstileToken = token
      },
      "expired-callback": () => {
        turnstileToken = null
      },
      "error-callback": () => {
        turnstileToken = null
        showFeedback("No pudimos verificar el captcha. Intenta de nuevo.", true)
      }
    })
  }

  if (!("IntersectionObserver" in window)) {
    void initTurnstile()
  } else {
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          observer.disconnect()
          void initTurnstile()
        }
      },
      { rootMargin: "200px 0px" }
    )
    observer.observe(form)
  }

  /** Lead has no columns for business type / size / needs: they lead the message body. */
  function composeMessage(formData) {
    const lines = []
    const type = selectedLabel(form.querySelector('[name="business_type"]'))
    const size = selectedLabel(form.querySelector('[name="size"]'))
    const needs = [...form.querySelectorAll('input[name="needs"]:checked')]
      .map((input) => input.closest("label")?.querySelector("span")?.textContent?.trim() || input.value)
    if (type) lines.push(`Tipo de negocio: ${type}`)
    if (size) lines.push(`Tamaño: ${size}`)
    if (needs.length > 0) lines.push(`Necesita: ${needs.join(", ")}`)
    const text = (formData.get("message")?.toString() || "").trim()
    return [lines.join("\n"), text].filter(Boolean).join("\n\n").slice(0, MESSAGE_MAX) || null
  }

  function selectedLabel(select) {
    if (!select || !select.value) return ""
    return select.options[select.selectedIndex]?.textContent?.trim() || select.value
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault()
    if (!turnstileToken) {
      showFeedback("Completa la verificación de seguridad.", true)
      return
    }
    if (submitButton) submitButton.disabled = true
    feedback?.classList.add("hidden")

    const formData = new FormData(form)
    const source = SOURCE_RE.test(sourceInput?.value || "") ? sourceInput.value : defaultSource
    const payload = {
      lead: {
        name: formData.get("name")?.toString().trim(),
        email: formData.get("email")?.toString().trim(),
        phone: formData.get("phone")?.toString().trim() || null,
        company: formData.get("company")?.toString().trim() || null,
        message: composeMessage(formData),
        source
      },
      turnstile_token: turnstileToken
    }

    try {
      const response = await fetch("/leads", {
        method: "POST",
        headers: { Accept: "application/json", "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      })
      const data = await response.json().catch(() => ({}))
      if (response.ok) {
        form.reset()
        if (sourceInput) sourceInput.value = source
        resetTurnstile()
        showFeedback("¡Gracias! Recibimos tu mensaje y te contactaremos pronto.")
        track("lead_submit", { source })
      } else {
        showFeedback(data.error || "No pudimos enviar tu mensaje. Intenta de nuevo.", true)
        resetTurnstile()
      }
    } catch {
      showFeedback("Error de conexión. Intenta de nuevo en un momento.", true)
      resetTurnstile()
    } finally {
      if (submitButton) submitButton.disabled = false
    }
  })
}
