/** The deployment prefix shared by Astro URL generation and standalone relative-path rewriting. */
export const BASE = "/capacitylens/";

/** The public address of the published documentation, used for canonical, sitemap and feedback links. */
export const SITE_URL = `https://kevinjohn.github.io${BASE}`;

/** Turns an authored site link such as `/using/faq#top` or `/using/faq.md` into its served URL, keeping `/using/` section links. */
export const siteHref = (link: string): string => {
  const [authored = "", hash] = link.split("#");
  const path = authored.replace(/\.md$/, "");
  const extension = /\/$|\.\w+$/.test(path) ? "" : ".html";
  return `${BASE}${path.slice(1)}${extension}${hash ? `#${hash}` : ""}`;
};

/** The public address of a page, built from its source path so section index pages keep their `/using/` form. */
export const publicUrl = ({ id, filePath }: { id: string; filePath?: string }): string => {
  // Starlight gives the home page an empty id.
  if (id === "") return SITE_URL;
  return `${SITE_URL}${id}${filePath?.endsWith("/index.md") ? "/" : ".html"}`;
};
