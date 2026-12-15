// @ts-check
/**
 * Starlight route middleware (`routeMiddleware` in config/starlight/index.mjs).
 * - Strips the leading emoji from `<title>` / `og:title` / `twitter:title` so search results keep
 *   their width for words. The page H1 and the sidebar label are untouched.
 * - Site title link: Starlight writes the home page of a locale without its final slash (`/en`), one
 *   redirect on every page of that locale.
 */
import { defineRouteMiddleware } from '@astrojs/starlight/route-data';
import { stripEmojiFromHeadTitles } from '../config/seo.mjs';
import { pageHref } from '../config/wiki-link-permalink.mjs';

export const onRequest = defineRouteMiddleware((context) => {
    const route = context.locals.starlightRoute;
    stripEmojiFromHeadTitles(route.head);
    route.siteTitleHref = pageHref(route.siteTitleHref);
});
