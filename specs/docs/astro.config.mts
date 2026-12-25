import { readFileSync } from "node:fs";
import { unified } from "@astrojs/markdown-remark";
import starlight from "@astrojs/starlight";
import { defineConfig, passthroughImageService } from "astro/config";
import { ports } from "../../packages/tooling/ports.mjs";
import { imageLightbox, siteLinks } from "./src/markdown.ts";
import { sidebar } from "./src/sidebar.ts";
import { BASE, SITE_URL } from "./src/site.ts";

// Inline, because pages opened from file:// cannot depend on a separate bundle.
// Click-to-close still works through CSS when JavaScript is unavailable.
const escapeClosesLightbox = readFileSync(new URL("../../scripts/docs/docs-lightbox.js", import.meta.url), "utf8").trimEnd();

// Astro would default to 4321 for every worktree and then drift to the next free port.
// Pin both servers to the documentation port lane instead (packages/tooling/ports.mjs).
const portLanePorts = ports();

/** Configures the standalone documentation site, preserving disk-openable links and deterministic build output. */
export default defineConfig({
  site: new URL(SITE_URL).origin,
  base: BASE,
  outDir: "../../docs",
  cacheDir: "../../node_modules/.astro",
  // Real .html files and links: the postbuild step (scripts/docs/docs-standalone.mjs) turns the
  // build into pages that open straight from disk, where extensionless URLs would need a server.
  build: { format: "file", assets: "assets" },
  prefetch: false,
  devToolbar: { enabled: false },
  server: ({ command }) => ({ port: command === "dev" ? portLanePorts.docsDev : portLanePorts.docsPreview }),
  vite: { server: { strictPort: true }, preview: { strictPort: true } },

  // Screenshots are published byte for byte as reviewed (STYLE.md), never resampled or re-encoded.
  image: { service: passthroughImageService() },
  markdown: {
    processor: unified({ smartypants: false, rehypePlugins: [siteLinks, imageLightbox] }),
  },

  integrations: [
    starlight({
      title: "CapacityLens",
      description:
        "Documentation for CapacityLens — a self-hosted helicopter view of who is busy, free, or overworked, week by week.",
      locales: { root: { label: "English", lang: "en-GB" } },
      head: [{ tag: "script", attrs: { "data-cl-inline": true }, content: escapeClosesLightbox }],
      social: [{ icon: "github", label: "GitHub", href: "https://github.com/Kevinjohn/capacitylens" }],
      sidebar,
      routeMiddleware: "./src/routeData.ts",
      customCss: ["./src/styles/custom.css"],
      components: {
        Footer: "./src/components/Footer.astro",
        // Its script shares a module with the desktop outline's, and file:// pages cannot load modules.
        MobileTableOfContents: "./src/components/Empty.astro",
      },
      // Apply Starlight's Markdown handling to specs/docs itself rather than src/content/docs.
      markdown: { processedDirs: ["."] },
      // Search fetches its index, which file:// pages cannot do.
      pagefind: false,
      // src/pages/404.astro is self-contained, because a hosted 404 is served at any depth.
      disable404Route: true,
    }),
  ],
});
