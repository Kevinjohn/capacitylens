// Rehype plugins that keep the site's published anchors, links and screenshot behaviour.
import { siteHref } from "./site.ts";

interface HastNode {
  type: string;
  tagName?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
  value?: string;
}

const elementsIn = (node: HastNode): HastNode[] =>
  (node.children ?? []).flatMap((child) => (child.type === "element" ? [child, ...elementsIn(child)] : []));

const textOf = (node: HastNode): string =>
  node.type === "text" ? (node.value ?? "") : (node.children ?? []).map(textOf).join("");

// The slug rules the site was first published with. Starlight's own differ ("what-s-next" becomes
// "whats-next"), which would break existing links into these pages.
const slugify = (text: string) =>
  text
    .normalize("NFKD")
    .replace(/[\u0300-\u036F]/g, "")
    .replace(/[\s~`!@#$%^&*()\-_+=[\]{}|\\;:"'“”‘’<>,.?/]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/^(\d)/, "_$1")
    .toLowerCase();

/** Gives each heading its published anchor, or the one authored as a trailing `{#custom-id}`. */
export function headingAnchors() {
  return (tree: HastNode): void => {
    const used = new Set<string>();
    for (const heading of elementsIn(tree).filter(({ tagName }) => /^h[1-6]$/.test(tagName ?? ""))) {
      const last = heading.children?.at(-1);
      const authored = last?.type === "text" ? last.value?.match(/\s*\{#([\w-]+)\}\s*$/) : undefined;
      if (last && authored) last.value = last.value?.slice(0, authored.index) ?? "";

      const slug = authored?.[1] ?? slugify(textOf(heading));
      let id = slug;
      for (let suffix = 1; used.has(id); suffix++) id = `${slug}-${suffix}`;
      used.add(id);
      heading.properties = { ...heading.properties, id };
    }
  };
}

/** Points root-relative and `.md` links at the served pages, and opens other sites in a new tab. */
export function siteLinks() {
  return (tree: HastNode): void => {
    for (const { tagName, properties } of elementsIn(tree)) {
      const href = properties?.href;
      if (tagName !== "a" || !properties || typeof href !== "string") continue;
      if (/^https?:/.test(href)) Object.assign(properties, { target: "_blank", rel: "noreferrer" });
      else if (href.startsWith("/")) properties.href = siteHref(href);
      else properties.href = href.replace(/\.md(?=#|$)/, ".html");
    }
  };
}

const element = (tagName: string, properties: Record<string, unknown>, children: HastNode[] = []): HastNode => ({
  type: "element",
  tagName,
  properties,
  children,
});

// The standalone build writes docs as static pages opened from file://. Its postbuild step removes
// ordinary scripts, while preserving explicitly marked data-cl-keep inline handlers. The lightbox
// markup and presentation must therefore work in CSS alone.
//
// A checkbox stores the open state without changing the URL or browser history. Adjacent
// checkbox, inline-image, and overlay siblings keep each screenshot bound to its own ID.
//
// The checkbox opens with Space but not Enter and cannot be deep-linked. Focus stays on it; Tab or
// clicking the overlay closes it. The overlay is not a modal dialog, so it never traps focus or hides the
// article from assistive technology. The retained inline handler adds Escape and Tab closing.
//
// Both image copies use the same src so the browser reuses the download. The overlay image is
// decorative because the inline image already announces its alt text.

/** Adds a CSS lightbox to Markdown images while leaving linked images inline. */
export function imageLightbox() {
  return (tree: HastNode): void => {
    let count = 0;
    const visit = (parent: HastNode): void => {
      if (!parent.children) return;
      parent.children = parent.children.flatMap((node) => {
        // Leave linked images unchanged because nesting an interactive label inside a link is invalid.
        if (node.tagName === "a") return [node];
        if (node.tagName !== "img") {
          visit(node);
          return [node];
        }

        const id = `cl-zoom-${++count}`;
        // Astro defers images by default, but the first is often the LCP element.
        if (count === 1) node.properties = { ...node.properties, loading: "eager" };
        return [
          element("input", {
            type: "checkbox",
            className: ["cl-toggle"],
            id,
            ariaLabel: "View this image full size",
          }),
          element("label", { className: ["cl-zoom"], htmlFor: id }, [node]),
          element("label", { className: ["cl-lightbox"], htmlFor: id }, [
            element("img", { src: node.properties?.src, alt: "" }),
          ]),
        ];
      });
    };
    visit(tree);
  };
}
