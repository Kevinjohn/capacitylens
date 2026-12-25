import { siteHref } from "./site.ts";

interface HastNode {
  type: string;
  tagName?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
}

const elementsIn = (node: HastNode): HastNode[] =>
  (node.children ?? []).flatMap((child) => (child.type === "element" ? [child, ...elementsIn(child)] : []));

/** Points root-relative and `.md` links at the served pages. */
export function siteLinks() {
  return (tree: HastNode): void => {
    for (const { tagName, properties } of elementsIn(tree)) {
      const href = properties?.href;
      if (tagName !== "a" || !properties || typeof href !== "string") continue;
      if (/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(href)) continue;
      if (href.startsWith("/")) properties.href = siteHref(href);
      else properties.href = href.replace(/\.md(?=#|$)/, ".html");
    }
  };
}
