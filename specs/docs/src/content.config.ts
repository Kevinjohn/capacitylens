import { docsSchema } from "@astrojs/starlight/schema";
import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";

/** The documentation pages, which live beside this project rather than in Astro's default content folder. */
export const collections = {
  docs: defineCollection({
    // STYLE.md, README.md and decisions/ are internal records, not part of the site.
    loader: glob({
      base: ".",
      pattern: ["**/*.md", "!STYLE.md", "!README.md", "!decisions/**", "!src/**", "!public/**", "!node_modules/**"],
    }),
    schema: docsSchema(),
  }),
};
