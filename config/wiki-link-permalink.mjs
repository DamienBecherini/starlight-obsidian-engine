// @ts-check
import { slug as githubSlug } from 'github-slugger';

/**
 * Anchor of a heading, from the same slugger as Astro's `rehypeHeadingIds`.
 * A nested target (`Chapter#Section`) points to its last heading, as in Obsidian. A block reference
 * (`^id`) has no anchor in the published page: the link then goes to the page itself.
 * @param {string} heading Text after the first `#` of the wiki link.
 * @returns {string} Empty when there is nothing to point to.
 */
function headingAnchor(heading) {
    const last = heading.split('#').pop()?.trim() ?? '';
    return last.startsWith('^') ? '' : githubSlug(last);
}

/**
 * Turns the target of a wiki link into its permalink: the page path, then `#anchor` when the link
 * points to a heading (`[[page#Heading]]`, `[[#Heading]]` on the same page).
 * Inside a Markdown table, the alias separator is written `\|`, so the parser leaves the backslash
 * at the end of the target: `[[page\|label]]` gives `page\`.
 * @param {string} target
 * @returns {string}
 */
export function wikiLinkPermalink(target) {
    const clean = target.trim().replace(/\\+$/, '').trimEnd();
    const hash = clean.indexOf('#');
    const page = (hash === -1 ? clean : clean.slice(0, hash)).trim().replace(/ /g, '-').toLowerCase();
    const anchor = hash === -1 ? '' : headingAnchor(clean.slice(hash + 1));
    return anchor ? `${page}#${anchor}` : page;
}

/**
 * Address of a page from its vault path: final slash, and the folder for an `index` page. This is the
 * address the page is published at, the one of its canonical link: any other form costs a redirect or a 404.
 * @param {string} pagePath Vault path without extension (`02-x/index`, `index`, `` for home).
 * @returns {string} e.g. `/02-x/`
 */
export function pageHref(pagePath) {
    const clean = pagePath.replace(/^\/+|\/+$/g, '').replace(/(^|\/)index$/i, '');
    return clean ? `/${clean}/` : '/';
}

/**
 * Link address from a permalink of `wikiLinkPermalink`. The anchor comes after the final slash of the page.
 * @param {string} permalink
 * @returns {string} e.g. `/02-x/page/#heading`, or `#heading` on the same page
 */
export function wikiLinkHref(permalink) {
    const hash = permalink.indexOf('#');
    if (hash === -1) return pageHref(permalink);
    const anchor = permalink.slice(hash);
    return hash === 0 ? anchor : `${pageHref(permalink.slice(0, hash))}${anchor}`;
}
