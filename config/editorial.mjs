// @ts-check

/**
 * @typedef {Object} HitlReviewer
 * @property {string} name Shown in the editorial badge.
 * @property {string} [url] The name links to it when present.
 */

/**
 * The human who signed off a page, as the editorial badge shows it, or null when no human did.
 *
 * Frontmatter `verified_hitl` takes two forms:
 * - text: the reviewer's name written in the page, linked with the page's `verified_hitl_url` when it has one.
 *   Nothing is taken from site.config.json, so pages written this way render as they always have.
 * - `true`: the name and the link come from site.config.json `editorial.hitl` (`name`, `url`); a
 *   `verified_hitl_url` in the page is ignored, so that the name and the link always name the same person.
 *
 * `false`, blank text or no field: nobody signed the page off, nothing is shown. The presence of a reviewer is
 * what tells readers that a human approved the page, so a doubtful value stops the build instead of guessing:
 * quoted `"true"` / `"false"` (a boolean written as text would show a reviewer named "true"), and `true` when
 * site.config.json has no `editorial.hitl.name`.
 *
 * @param {{ verified_hitl?: unknown, verified_hitl_url?: unknown }} data Page frontmatter.
 * @param {{ name?: unknown, url?: unknown } | undefined} editorialHitl site.config.json `editorial.hitl`.
 * @param {string} page The page, named in error messages (its entry id, e.g. `en/00-lexique/vllm`).
 * @returns {HitlReviewer | null}
 */
export function resolveHitl(data, editorialHitl, page) {
    const value = data.verified_hitl;

    if (value === true) {
        const name = editorialHitl?.name;
        if (typeof name !== 'string' || !name.trim()) {
            throw new Error(
                `${page}: verified_hitl: true takes the reviewer from site.config.json editorial.hitl.name, ` +
                    'which is missing or empty. Add it, or write the name in the page.',
            );
        }
        const url = editorialHitl?.url;
        return typeof url === 'string' && url.trim() ? { name, url } : { name };
    }

    if (typeof value !== 'string' || !value.trim()) return null;

    if (/^(true|false)$/i.test(value.trim())) {
        throw new Error(
            `${page}: verified_hitl: "${value}" is text, not a boolean. Write verified_hitl: ${value.trim().toLowerCase()} without quotes.`,
        );
    }

    const url = data.verified_hitl_url;
    return typeof url === 'string' && url ? { name: value, url } : { name: value };
}
