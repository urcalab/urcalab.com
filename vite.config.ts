import { resolve } from "path"
import { defineConfig } from "vite"
import tailwindcss from "@tailwindcss/vite"
import { copyLandingBrandAssetsPlugin } from "./plugins/copy-landing-brand-assets.js"
import { emitApexSeoPlugin } from "./plugins/emit-apex-seo.js"
import { emitStaticCollectionsPlugin } from "./plugins/emit-static-collections.js"
import { emitUrcalabKnowledgePlugin } from "./plugins/emit-urcalab-knowledge.js"

export default defineConfig({
  plugins: [
    tailwindcss(),
    copyLandingBrandAssetsPlugin(),
    // Before emit-apex-seo: registers the generated /proyectos/<slug>/ URLs for the sitemap.
    emitStaticCollectionsPlugin(),
    // dist/urcalab/proyectos/knowledge.md for the Vatio agent (plan 03 §4.5).
    emitUrcalabKnowledgePlugin(),
    emitApexSeoPlugin()
  ],
  build: {
    rollupOptions: {
      input: {
        // 404.html files: Cloudflare Pages serves the nearest one with status 404; the top-level
        // one also turns off Pages' SPA fallback (root index.html with 200 for any missing path).
        notFound: resolve(__dirname, "404.html"),
        urcalab: resolve(__dirname, "urcalab/index.html"),
        urcalabNotFound: resolve(__dirname, "urcalab/404.html"),
        // urcalab/proyectos/show.html is a template for emit-static-collections (not an entry),
        // (a template, not a Vite entry).
        urcalabProyectos: resolve(__dirname, "urcalab/proyectos/index.html"),
        urcalabContacto: resolve(__dirname, "urcalab/contacto/index.html"),
        urcalabComoTrabajamos: resolve(__dirname, "urcalab/como-trabajamos/index.html"),
        urcalabTeleprompter: resolve(__dirname, "urcalab/teleprompter/index.html"),
        urcalabTeleprompterPrivacidad: resolve(__dirname, "urcalab/teleprompter/privacidad/index.html")
      }
    }
  },
  server: {
    port: 5173,
    hmr: {
      path: "/__pages_hmr",
      clientPort: Number(process.env.GATEWAY_PORT || 3000)
    },
    proxy: {
      "/leads": {
        target: "http://urcalab.lvh.me:3000",
        changeOrigin: true
      }
    }
  }
})
