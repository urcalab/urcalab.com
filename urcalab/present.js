/**
 * Urcalab presenter for the static collections plugin: turns projects/*.yml (and modules.yml,
 * data only) into the context the templates render: labels, URLs, the portfolio cards, "otros
 * proyectos" on each project page, the access list, the contact form options, OG images and
 * JSON-LD.
 *
 * Runs in Node at build/dev only. Loaded by plugins/emit-static-collections.js through
 * collections.config.js (`present: "present.js"`); restart `vite` after editing it.
 */

const SITE_NAME = "Urcalab"
// `plate` mirrors --color-plate in main.css: the light tile every project logo sits on.
const BRAND = { color: "#0057FF", background: "#FFFFFF", ink: "#000000", plate: "#F4F4F5" }

export const LABELS = {
  vertical: {
    fitness: "Fitness",
    comunidad: "Comunidad",
    salud: "Salud y bienestar",
    comercio: "Comercio",
    saas: "SaaS",
    propio: "Producto propio"
  },
  product: {
    urcafit: "Urcafit",
    wave: "Wave",
    vatio: "Vatio",
    custom: "A medida",
    own: "Producto propio"
  },
  status: {
    live: "En producción",
    demo: "Demo",
    building: "En desarrollo"
  },
  platform: {
    ios: "iOS",
    android: "Android",
    web: "Web",
    whatsapp: "WhatsApp"
  },
  link: {
    web: "Sitio web",
    app_store: "App Store",
    play: "Google Play",
    instagram: "Instagram",
    demo: "Demo"
  }
}

/** Business types offered by the contact form (`?vertical=` prefills it; value = project vertical). */
export const BUSINESS_TYPES = [
  { value: "fitness", label: "Gimnasio o estudio" },
  { value: "comunidad", label: "Comunidad o membresía" },
  { value: "salud", label: "Centro de salud o bienestar" },
  { value: "comercio", label: "Tienda o marca" },
  { value: "otro", label: "Otro rubro" }
]

const BUSINESS_SIZES = [
  { value: "hasta_50", label: "Hasta 50 clientes o socias" },
  { value: "50_200", label: "Entre 50 y 200" },
  { value: "200_1000", label: "Entre 200 y 1.000" },
  { value: "mas_1000", label: "Más de 1.000" }
]

const CONTACT_NEEDS = [
  { value: "agente", label: "Agente de IA para WhatsApp, Instagram o la web" },
  { value: "app", label: "App en App Store y Google Play" },
  { value: "agenda", label: "Agenda y reservas" },
  { value: "planes", label: "Planes, membresías o suscripciones" },
  { value: "tienda", label: "Tienda o catálogo" },
  { value: "otro", label: "Otra cosa (cuéntanos en el mensaje)" }
]

/** The four steps of "Cómo trabajamos" (home summary + /como-trabajamos/). */
const STEPS = [
  {
    n: 1,
    title: "Diagnóstico",
    time: "1 semana",
    text: "Revisamos cómo atiendes hoy: qué te preguntan, cuánto tardas en responder, qué queda sin respuesta y qué sistema usas. Sales con un alcance claro: qué haría el agente, qué ya existe y qué sería nuevo."
  },
  {
    n: 2,
    title: "Conectamos tu negocio",
    time: "días",
    text: "El agente aprende tus precios, horarios y reglas, y se conecta a tu sistema. Si no tienes uno, le damos el nuestro: productos, pedidos, agenda y cobros."
  },
  {
    n: 3,
    title: "Lo prueba tu equipo",
    time: "≈ 2 semanas desde el inicio",
    text: "Tu equipo le escribe desde su propio WhatsApp y reporta lo que contesta mal; cada reporte queda como prueba. Sale a tus clientes, en tu número, cuando las pasa todas."
  },
  {
    n: 4,
    title: "Operamos contigo",
    time: "continuo",
    text: "Miramos las conversaciones, corregimos lo que falla y lo llevamos a Instagram, tu web o tu app. Un cambio que rompe algo que ya funcionaba no llega a tus clientes."
  }
]

/** How many other projects a project page lists under "Otros proyectos". */
const OTHER_PROJECTS = 3

function initials(name) {
  const words = String(name).trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return "?"
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase()
  return `${words[0][0]}${words[1][0]}`.toUpperCase()
}

function sinceLabel(since) {
  if (!since) return ""
  const [year, month] = String(since).split("-")
  const months = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"]
  const name = months[Number(month) - 1]
  return name ? `${name} ${year}` : year
}

function truncate(text, max = 155) {
  const clean = String(text || "").replace(/\s+/g, " ").trim()
  if (clean.length <= max) return clean
  return `${clean.slice(0, max - 1).replace(/\s+\S*$/, "")}…`
}

function breadcrumbs(origin, items) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map(([name, path], index) => ({
      "@type": "ListItem",
      position: index + 1,
      name,
      item: `${origin}${path}`
    }))
  }
}

/**
 * @param {{
 *   collections: Record<string, { config: object, items: object[] }>,
 *   base: string,
 *   origin: string,
 *   assetsOrigin?: string,
 *   assetUrl: (rel: string) => string,
 *   ogImage?: (name: string, spec: object) => Promise<string>,
 *   sourcePath?: (rel: string) => string,
 *   command: string
 * }} env
 */
export default async function present({ collections, base, origin, assetsOrigin = "", assetUrl, ogImage, sourcePath }) {
  const rawModules = collections.modulos.items
  const rawProjects = collections.proyectos.items

  const abs = (url) => (url && assetsOrigin && url.startsWith("/") ? `${assetsOrigin}${url}` : url || "")
  const logoPath = sourcePath ? sourcePath("brand/logo.png") : null
  const og = async (name, spec) => (ogImage ? abs(await ogImage(name, spec)) : "")
  const siteOg = (name, title, subtitle) =>
    og(name, {
      title,
      subtitle,
      background: BRAND.background,
      color: BRAND.ink,
      accent: BRAND.color,
      logo: logoPath,
      logoBackground: "#FFFFFF"
    })

  const icons = {
    web: assetUrl("icons/web.svg"),
    apple: assetUrl("icons/apple.svg"),
    android: assetUrl("icons/android.svg")
  }

  /* modules (data only: names on the project pages) ------------------------ */

  const moduleBySlug = new Map(rawModules.map((module) => [module.slug, module]))

  /* projects --------------------------------------------------------------- */

  const projects = rawProjects.map((project) => {
    const platforms = project.platforms || []
    const moduleSlugs = (project.modules || []).filter((slug) => moduleBySlug.has(slug))
    const modulesDetail = rawModules
      .filter((module) => moduleSlugs.includes(module.slug))
      .map(({ slug, name }) => ({ slug, name }))
    const links = project.links || {}
    const linksList = Object.entries(links)
      .filter(([, href]) => typeof href === "string" && href)
      .map(([kind, href]) => ({
        kind,
        href,
        label: LABELS.link[kind] || kind,
        icon: kind === "app_store" ? icons.apple : kind === "play" ? icons.android : kind === "web" || kind === "demo" ? icons.web : "",
        is_instagram: kind === "instagram",
        handle: kind === "instagram" ? `@${href.replace(/\/$/, "").split("/").pop()}` : ""
      }))
    const brand = project.brand || {}
    const story = project.story || {}
    const url = `${base}/proyectos/${project.slug}/`
    const canonicalUrl = `${origin}/proyectos/${project.slug}/`
    const tagline = project.tagline || truncate(story.solution || story.problem || "", 120)

    return {
      ...project,
      platforms,
      modules: moduleSlugs,
      keywords: project.keywords || [],
      highlights: project.highlights || [],
      screens: project.screens || [],
      story,
      links,
      tagline,
      contact_url: `${base}/contacto/?source=urcalab_proyecto_${project.slug.replaceAll("-", "_")}`,
      url,
      path: `/proyectos/${project.slug}/`,
      canonical_url: canonicalUrl,
      vertical_label: LABELS.vertical[project.vertical] || project.vertical,
      product_label: LABELS.product[project.product] || project.product,
      status_label: LABELS.status[project.status] || project.status,
      // "Producto propio · Producto propio" reads as a typo: say it once.
      kicker: [...new Set([LABELS.vertical[project.vertical] || project.vertical, LABELS.product[project.product] || project.product])].join(" · "),
      is_live: project.status === "live",
      is_demo: project.status === "demo",
      platform_labels: platforms.map((slug) => ({ slug, label: LABELS.platform[slug] || slug })),
      platforms_text: platforms.map((slug) => LABELS.platform[slug] || slug).join(", "),
      since_label: sinceLabel(project.since),
      initials: initials(project.name),
      // Only the marks: the site keeps its own palette, so a project's colors never paint a background.
      brand: {
        logo: brand.logo || "",
        logo_url: assetUrl(brand.logo || ""),
        // Isotype for the square OG tile; falls back to the logo.
        icon: brand.icon || "",
        icon_url: assetUrl(brand.icon || "")
      },
      links_list: linksList,
      modules_detail: modulesDetail,
      screens_urls: (project.screens || []).map((rel) => assetUrl(rel)).filter(Boolean),
      seo_title: `${project.name} — Proyectos de Urcalab`,
      seo_description: project.tagline ? truncate(project.tagline) : truncate(`${project.name}: ${story.solution || story.problem || ""}`),
      og_type: "article",
      og_image: "",
      others: [],
      json_ld: {
        "@context": "https://schema.org",
        "@graph": [
          {
            "@type": "CreativeWork",
            name: project.name,
            description: truncate(story.solution || story.problem || "", 300),
            url: canonicalUrl,
            creator: { "@type": "Organization", name: SITE_NAME, url: `${origin}/` },
            keywords: (project.keywords || []).join(", ") || undefined,
            sameAs: Object.values(links).filter((href) => typeof href === "string" && href)
          },
          breadcrumbs(origin, [
            ["Inicio", "/"],
            ["Proyectos", "/proyectos/"],
            [project.name, `/proyectos/${project.slug}/`]
          ])
        ]
      }
    }
  })

  /** Lightweight copy for lists that must not recurse ("otros proyectos"). */
  function summary(project) {
    const { others: _others, json_ld: _jsonLd, ...rest } = project
    return rest
  }

  // "Otros proyectos": the next ones in portfolio order (wrapping around), so every project
  // shows up on some other page and the list does not depend on any module matching.
  projects.forEach((project, index) => {
    const count = Math.min(OTHER_PROJECTS, projects.length - 1)
    project.others = Array.from({ length: count }, (_, step) => summary(projects[(index + step + 1) % projects.length]))
  })

  for (const project of projects) {
    // Same card as the site's own pages; the OG tile is square, so the isotype reads better than a wide logo.
    const ogLogo = project.brand.icon || project.brand.logo
    project.og_image = await og(`project-${project.slug}`, {
      title: project.name,
      subtitle: `${project.kicker} · ${project.status_label}`,
      background: BRAND.background,
      color: BRAND.ink,
      accent: BRAND.color,
      logo: ogLogo && sourcePath ? sourcePath(ogLogo) : null,
      logoBackground: BRAND.plate
    })
  }

  const stats = {
    projects: projects.length,
    live: projects.filter((project) => project.is_live).length,
    modules: rawModules.length
  }

  /* products (footer) ------------------------------------------------------ */

  const products = [
    { name: "Urcafit", kicker: "Gimnasios y estudios", url: "https://urcafit.com", external: true },
    { name: "Vatio", kicker: "Plataforma de agentes", url: "https://vatio.ai", external: true },
    { name: "Wave", kicker: "La plataforma", url: `${base}/proyectos/wave-platform/`, external: false },
    { name: "Open Teleprompter", kicker: "Teleprompter gratis para iPhone", url: `${base}/teleprompter/`, external: false }
  ]

  // /teleprompter/: Open Teleprompter, our free open-source iPhone app (repo urcalab/open-teleprompter).
  const teleprompter = {
    icon: assetUrl("logos/open-teleprompter-icon.webp"),
    github_url: "https://github.com/urcalab/open-teleprompter",
    issues_url: "https://github.com/urcalab/open-teleprompter/issues",
    // Empty until the App Store listing is live; the page shows "Muy pronto" meanwhile.
    app_store_url: ""
  }

  /* static pages: SEO + OG ------------------------------------------------- */

  const pageMeta = {}
  const staticPages = [
    { key: "home", path: "/", title: "Tu negocio, atendido por IA", og_title: "Urcalab — tu negocio, atendido por IA", subtitle: "Agentes de IA que venden, agendan y cobran por WhatsApp" },
    { key: "proyectos", path: "/proyectos/", title: "Proyectos", og_title: "Proyectos — Urcalab", subtitle: "Agentes y apps que construimos y operamos" },
    { key: "contacto", path: "/contacto/", title: "Cuéntanos tu proyecto", og_title: "Contacto — Urcalab", subtitle: "Te decimos qué haría el agente y cuánto tarda" },
    { key: "como_trabajamos", path: "/como-trabajamos/", title: "Cómo trabajamos", og_title: "Cómo trabajamos — Urcalab", subtitle: "Del diagnóstico a tu WhatsApp en unas dos semanas" },
    { key: "teleprompter", path: "/teleprompter/", title: "Open Teleprompter", og_title: "Open Teleprompter — teleprompter gratis para iPhone", subtitle: "Graba como en la Cámara, con tu texto encima" },
    { key: "teleprompter_privacidad", path: "/teleprompter/privacidad/", title: "Privacidad de Open Teleprompter", og_title: "Privacidad — Open Teleprompter", subtitle: "Sin internet, sin cuentas, sin datos" }
  ]
  for (const page of staticPages) {
    pageMeta[page.key] = {
      title: page.title,
      og_title: page.og_title,
      canonical_url: `${origin}${page.path}`,
      og_image: await siteOg(`page-${page.key}`, page.title, page.subtitle)
    }
  }

  const organizationJsonLd = {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: SITE_NAME,
    url: `${origin}/`,
    logo: abs(assetUrl("brand/icon.png")),
    description: "Estudio de software en Chile: agentes de IA que atienden por WhatsApp, Instagram, la web y apps, y apps con marca propia para gimnasios, comunidades, centros de salud y tiendas.",
    areaServed: "CL",
    sameAs: ["https://vatio.ai", "https://chao600.com"]
  }

  return {
    shared: {
      site_name: SITE_NAME,
      base,
      origin,
      year: new Date().getFullYear(),
      logo_href: assetUrl("brand/logo.png"),
      favicon_href: assetUrl("brand/favicon-32.png"),
      icons,
      stats,
      steps: STEPS,
      products,
      teleprompter,
      contact: { business_types: BUSINESS_TYPES, sizes: BUSINESS_SIZES, needs: CONTACT_NEEDS },
      page_meta: pageMeta,
      organization_json_ld: organizationJsonLd,
      breadcrumbs_json_ld: {
        proyectos: breadcrumbs(origin, [["Inicio", "/"], ["Proyectos", "/proyectos/"]]),
        contacto: breadcrumbs(origin, [["Inicio", "/"], ["Contacto", "/contacto/"]]),
        como_trabajamos: breadcrumbs(origin, [["Inicio", "/"], ["Cómo trabajamos", "/como-trabajamos/"]]),
        teleprompter: breadcrumbs(origin, [["Inicio", "/"], ["Open Teleprompter", "/teleprompter/"]]),
        teleprompter_privacidad: breadcrumbs(origin, [
          ["Inicio", "/"],
          ["Open Teleprompter", "/teleprompter/"],
          ["Privacidad", "/teleprompter/privacidad/"]
        ])
      },
      teleprompter_json_ld: {
        "@context": "https://schema.org",
        "@type": "SoftwareApplication",
        name: "Open Teleprompter",
        operatingSystem: "iOS 17 o posterior",
        applicationCategory: "MultimediaApplication",
        url: `${origin}/teleprompter/`,
        offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
        publisher: { "@type": "Organization", name: SITE_NAME, url: `${origin}/` }
      }
    },
    collections: { proyectos: projects, modulos: rawModules }
  }
}
