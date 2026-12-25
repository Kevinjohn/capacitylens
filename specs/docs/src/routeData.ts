import { defineRouteMiddleware } from "@astrojs/starlight/route-data";
import { publicUrl, siteHref } from "./site.ts";

/** Gives each page the public addresses the postbuild step publishes it at. */
export const onRequest = defineRouteMiddleware(({ locals }) => {
  const route = locals.starlightRoute;
  const url = publicUrl(route.entry);
  for (const { attrs } of route.head) {
    if (attrs?.rel === "canonical") attrs.href = url;
    if (attrs?.property === "og:url") attrs.content = url;
    if (attrs?.rel === "sitemap") attrs.href = siteHref("/sitemap.xml");
  }
});
