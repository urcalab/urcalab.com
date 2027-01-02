/**
 * Urcalab presenter for the static collections plugin: turns projects/*.yml (and modules.yml,
 * data only) into the context the templates render: labels, URLs, WhatsApp sales CTAs, pricing,
 * FAQ (+ FAQPage JSON-LD), portfolio cards, "otros proyectos", OG images and Organization JSON-LD.
 *
 * Runs in Node at build/dev only. Loaded by plugins/emit-static-collections.js through
 * collections.config.js (`present: "present.js"`); restart `vite` after editing it.
 */

const SITE_NAME = "Urcalab"
const BRAND = { color: "#0057FF", background: "#FFFFFF", ink: "#000000", plate: "#F4F4F5" }
const WHATSAPP_E164 = "56964593572"
const WHATSAPP_DISPLAY = "+56 9 6459 3572"

function whatsappUrl(text) {
  const query = text ? `?text=${encodeURIComponent(text)}` : ""
  return `https://wa.me/${WHATSAPP_E164}${query}`
}

export const LABELS = {
  vertical: {
    fitness: "Gimnasios y estudios",
    salones: "Salones y barberías",
    salud: "Salud y entrenamiento",
    comunidad: "Comunidades",
    comercio: "Comercio",
    saas: "SaaS",
    propio: "Producto propio"
  },
  product: {
    urcalab: "Urcalab",
    urcafit: "Urcalab",
    wave: "Urcalab",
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

/** Quick rubro selector chips that prefill the WhatsApp message to the sales agent. */
const WHATSAPP_RUBROS = [
  {
    value: "fitness",
    label: "Gimnasio, pilates o yoga",
    message: "Hola, tengo un gimnasio o estudio de pilates/yoga y quiero ver una demo de Urcalab con mi marca."
  },
  {
    value: "salud",
    label: "Kinesiología o entrenamiento",
    message: "Hola, tengo un centro de kinesiología o entrenamiento y quiero ver una demo de Urcalab."
  },
  {
    value: "salones",
    label: "Salón de belleza o barbería",
    message: "Hola, tengo una barbería o salón y quiero ver una demo de Urcalab con mi marca."
  },
  {
    value: "comunidad",
    label: "Comunidad o membresía",
    message: "Hola, tengo una comunidad con membresía y quiero ver una demo de Urcalab."
  },
  {
    value: "otro",
    label: "Otro negocio local",
    message: "Hola, tengo un negocio local y quiero saber si Urcalab calza para armar mi demo."
  }
]

/** The four steps of "Cómo trabajo" (home summary + /como-trabajamos/). */
const STEPS = [
  {
    n: 1,
    title: "Ves tu demo",
    time: "en horas",
    text: "Me mandas tu web o Instagram por WhatsApp. Cargo tus clases o servicios, horarios y precios en una demo real para que veas tu negocio andando antes de comprometerte."
  },
  {
    n: 2,
    title: "Migro tu negocio y pagos",
    time: "días",
    text: "Traigo tus clientes, planes vigentes, sesiones ya usadas y horarios desde Fitco, BoxMagic o planillas. Conecto tus propias cuentas de Mercado Pago, Flow o transferencia y tu web queda en línea."
  },
  {
    n: 3,
    title: "Publico tus apps",
    time: "≈ 30 días",
    text: "Publico tu app con tu marca, tu ícono y tus colores en App Store y Google Play. El plazo depende de la revisión de Apple y Google; mientras tanto tus clientes ya pueden reservar y pagar desde tu web."
  },
  {
    n: 4,
    title: "La opero contigo",
    time: "continuo",
    text: "Hosting, respaldos diarios, actualizaciones en tiendas y mejoras continuas incluidas. Conectas Claude o ChatGPT para operar y editar tu web cuando quieras, y si sumas el agente de WhatsApp, tu equipo lo prueba en ≈ 2 semanas."
  }
]

/** Real objections answered plainly (rendered on the home + emitted as FAQPage JSON-LD). */
const FAQ = [
  {
    slug: "es-mi-app",
    question: "¿La app lleva mi marca o la de Urcalab?",
    answer: "Es tu app: tu nombre, tu ícono, tus colores, tu ficha en App Store y Google Play y tu dominio web. Lleva una mención discreta \"Con tecnología de Urcalab\" en el acceso y pie de correos, y toda la experiencia es de tu marca."
  },
  {
    slug: "migracion",
    question: "¿Qué pasa con mis clientes y datos si hoy uso Fitco, BoxMagic o planillas?",
    answer: "Los migro yo: clientes, planes vigentes, sesiones usadas, horarios y reservas. Mientras configuramos todo, tu sistema actual sigue funcionando normal y hacemos el cambio el día que elijas, sin digitar nada de nuevo."
  },
  {
    slug: "dinero",
    question: "¿La plata de mis clientes pasa por Urcalab?",
    answer: "Nunca. Tus clientes te pagan directo a tus cuentas de Mercado Pago, Flow, transferencia o en el local. También puedes emitir boleta electrónica automática con facturacion.cl."
  },
  {
    slug: "permanencia",
    question: "¿Hay permanencia mínima? ¿Qué pasa si un día me quiero ir?",
    answer: "No hay permanencia. Te quedas porque te sirve. Si algún día decides dejar de trabajar conmigo, te entrego el respaldo de tu sitio web y toda tu información."
  },
  {
    slug: "asistente-ia",
    question: "¿Tengo que saber programar para usar Claude o ChatGPT con mi negocio?",
    answer: "No. Conectas tu cuenta de Claude o ChatGPT en un par de clics desde tu panel y le escribes en español: cambiar textos o portada de tu web, revisar quién está por vencer, crear un plan o armar el horario de la semana."
  },
  {
    slug: "agente-whatsapp",
    question: "¿Tengo que contratar el agente de WhatsApp desde el principio?",
    answer: "No. De hecho te recomiendo partir solo con tu app y tu web (desde $150.000 + IVA al mes). Cuando ya estés operando tranquilo, puedes prender el agente de IA por WhatsApp e Instagram por $100.000 + IVA adicionales al mes, sin costo de implementación."
  },
  {
    slug: "demora",
    question: "¿Cuánto demora partir?",
    answer: "En horas ves la demo de tu negocio con tu catálogo real. Tu web y panel quedan operativos en días, y la publicación de tu app en App Store y Google Play toma alrededor de 30 días por la revisión de las tiendas."
  }
]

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

  const moduleBySlug = new Map(rawModules.map((module) => [module.slug, module]))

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
    const verticalLabel = LABELS.vertical[project.vertical] || project.vertical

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
      whatsapp_url: whatsappUrl(`Hola, vi el caso de ${project.name} en urcalab.com y quiero ver una demo para mi negocio.`),
      contact_url: `${base}/contacto/?source=urcalab_proyecto_${project.slug.replaceAll("-", "_")}&rubro=${project.vertical}`,
      url,
      path: `/proyectos/${project.slug}/`,
      canonical_url: canonicalUrl,
      vertical_label: verticalLabel,
      product_label: LABELS.product[project.product] || project.product,
      status_label: LABELS.status[project.status] || project.status,
      kicker: verticalLabel,
      is_live: project.status === "live",
      is_demo: project.status === "demo",
      platform_labels: platforms.map((slug) => ({ slug, label: LABELS.platform[slug] || slug })),
      platforms_text: platforms.map((slug) => LABELS.platform[slug] || slug).join(", "),
      since_label: sinceLabel(project.since),
      initials: initials(project.name),
      brand: {
        logo: brand.logo || "",
        logo_url: assetUrl(brand.logo || ""),
        icon: brand.icon || "",
        icon_url: assetUrl(brand.icon || "")
      },
      links_list: linksList,
      modules_detail: modulesDetail,
      screens_urls: (project.screens || []).map((rel) => assetUrl(rel)).filter(Boolean),
      seo_title: `${project.name} — Casos de Urcalab`,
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

  function summary(project) {
    const { others: _others, json_ld: _jsonLd, ...rest } = project
    return rest
  }

  projects.forEach((project, index) => {
    const count = Math.min(OTHER_PROJECTS, projects.length - 1)
    project.others = Array.from({ length: count }, (_, step) => summary(projects[(index + step + 1) % projects.length]))
  })

  for (const project of projects) {
    const ogLogo = project.brand.icon || project.brand.logo
    project.og_image = await og(`project-${project.slug}`, {
      title: project.name,
      subtitle: `${project.vertical_label} · ${project.status_label}`,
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

  const whatsapp = {
    number: WHATSAPP_E164,
    display: WHATSAPP_DISPLAY,
    home: whatsappUrl("Hola, tengo un negocio y quiero ver una demo de Urcalab con mi marca."),
    pricing: whatsappUrl("Hola, vi los precios en urcalab.com y quiero pedir una demo para mi negocio."),
    process: whatsappUrl("Hola, quiero partir con una demo de mi negocio en Urcalab."),
    contact: whatsappUrl("Hola, quiero pedir una demo de Urcalab para mi negocio.")
  }

  const teleprompter = {
    icon: assetUrl("logos/open-teleprompter-icon.webp"),
    github_url: "https://github.com/urcalab/open-teleprompter",
    issues_url: "https://github.com/urcalab/open-teleprompter/issues",
    app_store_url: ""
  }

  const pageMeta = {}
  const staticPages = [
    {
      key: "home",
      path: "/",
      title: "Tu propia app y tu negocio conectado a IA",
      og_title: "Urcalab — Tu app propia y tu negocio conectado a IA",
      subtitle: "Apps iOS y Android, web editable con Claude y ChatGPT y operación para negocios locales"
    },
    {
      key: "proyectos",
      path: "/proyectos/",
      title: "Clientes en producción",
      og_title: "Clientes y proyectos — Urcalab",
      subtitle: "Gimnasios, estudios, centros de salud, salones y comunidades con su propia marca"
    },
    {
      key: "contacto",
      path: "/contacto/",
      title: "Pide tu demo por WhatsApp",
      og_title: "Pedir demo — Urcalab",
      subtitle: "En horas ves tu negocio cargado con tus horarios y precios reales"
    },
    {
      key: "como_trabajamos",
      path: "/como-trabajamos/",
      title: "Cómo trabajo",
      og_title: "Cómo trabajo — Urcalab",
      subtitle: "De tu demo en horas a tus apps en App Store y Google Play en ≈ 30 días"
    },
    {
      key: "teleprompter",
      path: "/teleprompter/",
      title: "Open Teleprompter",
      og_title: "Open Teleprompter — teleprompter gratis para iPhone",
      subtitle: "Graba como en la Cámara, con tu texto encima"
    },
    {
      key: "teleprompter_privacidad",
      path: "/teleprompter/privacidad/",
      title: "Privacidad de Open Teleprompter",
      og_title: "Privacidad — Open Teleprompter",
      subtitle: "Sin internet, sin cuentas, sin datos"
    }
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
    founder: {
      "@type": "Person",
      name: "Iván Wolf",
      url: "https://ivanwolf.dev/"
    },
    description: "App propia en App Store y Google Play, sitio web editable con Claude y ChatGPT y agentes de IA para negocios locales en Chile: gimnasios, estudios, centros de salud, salones y comunidades.",
    areaServed: "CL",
    sameAs: ["https://ivanwolf.dev/"]
  }

  const faqJsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: FAQ.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.answer
      }
    }))
  }

  return {
    shared: {
      site_name: SITE_NAME,
      base,
      origin,
      year: new Date().getFullYear(),
      logo_href: assetUrl("brand/logo.png"),
      favicon_href: assetUrl("brand/favicon-32.png"),
      ivan_portrait_href: assetUrl("brand/ivan.webp"),
      login_url: "https://app.urcalab.com/login",
      demo_app_url: "https://demo.urcafit.com",
      ivan_site_url: "https://ivanwolf.dev/?ref=urcalab.com",
      whatsapp,
      whatsapp_rubros: WHATSAPP_RUBROS,
      icons,
      stats,
      steps: STEPS,
      faq: FAQ,
      teleprompter,
      page_meta: pageMeta,
      organization_json_ld: organizationJsonLd,
      faq_json_ld: faqJsonLd,
      breadcrumbs_json_ld: {
        proyectos: breadcrumbs(origin, [["Inicio", "/"], ["Proyectos", "/proyectos/"]]),
        contacto: breadcrumbs(origin, [["Inicio", "/"], ["Pedir demo", "/contacto/"]]),
        como_trabajamos: breadcrumbs(origin, [["Inicio", "/"], ["Cómo trabajo", "/como-trabajamos/"]]),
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
