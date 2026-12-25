import { defineMiddleware } from "astro:middleware";

/** Serves every page in the light theme; Starlight renders `dark` and expects a script to correct it. */
export const onRequest = defineMiddleware(async (_context, next) => {
  const response = await next();
  if (!response.headers.get("content-type")?.startsWith("text/html")) return response;
  const html = await response.text();
  return new Response(html.replace('data-theme="dark"', 'data-theme="light"'), response);
});
