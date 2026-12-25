import { defineRouteMiddleware } from "@astrojs/starlight/route-data";
import { publicUrl, siteHref } from "./site.ts";

/** Corrects each page's authored previous/next links and its public addresses. */
export const onRequest = defineRouteMiddleware(({ locals }) => {
  const route = locals.starlightRoute;
  for (const direction of ["prev", "next"] as const) {
    const link = route.pagination[direction];
    const authored = route.entry.data[direction];
    if (link && typeof authored === "object" && authored.link) link.href = siteHref(authored.link);
  }

  const url = publicUrl(route.entry);
  route.head = route.head.filter(({ attrs }) => attrs?.rel !== "shortcut icon");
  for (const { attrs } of route.head) {
    if (attrs?.rel === "canonical") attrs.href = url;
    if (attrs?.property === "og:url") attrs.content = url;
    if (attrs?.rel === "sitemap") attrs.href = siteHref("/sitemap.xml");
  }
});
