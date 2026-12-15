// @ts-check
import { entryPathToVaultRelative } from '../../config/gitignore.mjs';
import { projectRoot, resolveVaultGitRoot } from '../../config/vault.mjs';
import { pageHref } from '../../config/wiki-link-permalink.mjs';

/**
 * Published address of a vault page (an `index` page is published at its folder).
 * @param {string} vaultSlug Posix path without extension.
 * @param {string | undefined} locale Starlight locale segment (undefined for root).
 * @returns {string}
 */
export function siteHrefFromVaultSlug(vaultSlug, locale) {
    const href = pageHref(vaultSlug);
    return locale ? `/${locale}${href}` : href;
}

/**
 * @param {{ filePath?: string, id?: string }} routeEntry
 * @returns {string | null}
 */
export function vaultSlugFromRouteEntry(routeEntry) {
    const vaultRoot = resolveVaultGitRoot();
    if (routeEntry.filePath) {
        const rel = entryPathToVaultRelative(routeEntry.filePath, projectRoot, vaultRoot);
        if (rel) return rel.replace(/\.mdx?$/i, '');
    }
    if (routeEntry.id) {
        return String(routeEntry.id).replace(/^\//, '').replace(/\/+$/g, '');
    }
    return null;
}
