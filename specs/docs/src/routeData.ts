import { defineRouteMiddleware } from "@astrojs/starlight/route-data";
import { linksIn, trailToCurrent } from "./sidebar.ts";
import { publicUrl, siteHref } from "./site.ts";

/** Narrows each page to its own guide's sidebar and previous/next links, and corrects its public addresses. */
export const onRequest = defineRouteMiddleware(({ locals }) => {
  const route = locals.starlightRoute;
  route.sidebar = route.sidebar.filter((group) => trailToCurrent([group]).length > 0);
  // The home page belongs to no guide.
  route.hasSidebar = route.sidebar.length > 0;

  const guideHrefs = linksIn(route.sidebar).map(({ href }) => href);
  for (const direction of ["prev", "next"] as const) {
    const link = route.pagination[direction];
    const authored = route.entry.data[direction];
    if (link && typeof authored === "object" && authored.link) link.href = siteHref(authored.link);
    else if (link && !guideHrefs.includes(link.href)) route.pagination[direction] = undefined;
  }

  const url = publicUrl(route.entry);
  route.head = route.head.filter(({ attrs }) => attrs?.rel !== "shortcut icon");
  for (const { attrs } of route.head) {
    if (attrs?.rel === "canonical") attrs.href = url;
    if (attrs?.property === "og:url") attrs.content = url;
    if (attrs?.rel === "sitemap") attrs.href = siteHref("/sitemap.xml");
  }
});
