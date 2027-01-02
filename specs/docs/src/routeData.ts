import { defineRouteMiddleware } from "@astrojs/starlight/route-data";
import { publicUrl, siteHref } from "./site.ts";

/** Gives each page the public addresses the postbuild step publishes it at. */
export const onRequest = defineRouteMiddleware(({ locals }) => {
  const route = locals.starlightRoute;
  if (route.entry.id && !route.entry.data.banner) {
    route.entry.data.banner = {
      content:
        'These docs follow <code>main</code>. <a href="https://github.com/Kevinjohn/capacitylens/blob/main/ROADMAP.md#merged-ahead-of-plan">What’s new since 0.104.1-beta?</a>',
    };
  }
  const url = publicUrl(route.entry);
  for (const { attrs } of route.head) {
    if (attrs?.rel === "canonical") attrs.href = url;
    if (attrs?.property === "og:url") attrs.content = url;
    if (attrs?.rel === "sitemap") attrs.href = siteHref("/sitemap.xml");
  }
});
