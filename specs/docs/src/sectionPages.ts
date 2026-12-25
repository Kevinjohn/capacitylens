import { existsSync, globSync, mkdirSync, renameSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { AstroIntegration } from "astro";

const sources = fileURLToPath(new URL("../", import.meta.url));

/**
 * Publishes each section's index page inside its folder, as its `/admin/` address requires; Astro writes `admin.html`.
 * List it before Starlight, whose search index records the address of every file it finds.
 */
export const sectionPages = (): AstroIntegration => ({
  name: "section-pages",
  hooks: {
    "astro:build:done": ({ dir }) => {
      const site = fileURLToPath(dir);
      for (const source of globSync("**/index.md", { cwd: sources })) {
        const section = dirname(source);
        if (section === "." || !existsSync(join(site, `${section}.html`))) continue;
        mkdirSync(join(site, section), { recursive: true });
        renameSync(join(site, `${section}.html`), join(site, section, "index.html"));
      }
    },
  },
});
