/**
 * Umami loader for the Urcalab site (site.js boots it on every page; lead-form.js calls track()).
 * Click events use `data-umami-event` attributes in the HTML; `track()` is for events without a
 * click (lead_submit). The script loads lazily so it never competes with first paint.
 */

export const UMAMI_WEBSITE_ID = "34af0e45-7277-456a-852c-aa7273464703"

export function loadUmami() {
  if (document.querySelector('script[data-website-id="' + UMAMI_WEBSITE_ID + '"]')) return
  const script = document.createElement("script")
  script.src = "https://umami.urcalab.com/script.js"
  script.defer = true
  script.dataset.websiteId = UMAMI_WEBSITE_ID
  // Count the apex only: the Pages mirror (*.pages.dev) and localhost stay out.
  script.dataset.domains = "urcalab.com"
  document.head.appendChild(script)
}

export function scheduleUmami() {
  const run = () => loadUmami()
  if ("requestIdleCallback" in window) {
    window.requestIdleCallback(run, { timeout: 4000 })
  } else {
    window.addEventListener("load", () => setTimeout(run, 1), { once: true })
  }
}

/** Send a custom event when Umami is loaded; a no-op before that or when blocked. */
export function track(name, data) {
  try {
    window.umami?.track?.(name, data)
  } catch {
    /* analytics must never break the page */
  }
}
