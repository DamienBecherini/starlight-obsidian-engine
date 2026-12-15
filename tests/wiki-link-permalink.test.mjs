// @ts-check
import assert from 'node:assert/strict';
import test from 'node:test';
import { rehypeHeadingIds } from '@astrojs/markdown-remark';
import { pageHref, wikiLinkHref, wikiLinkPermalink } from '../config/wiki-link-permalink.mjs';

/** @param {string} target */
const hrefOf = (target) => wikiLinkHref(wikiLinkPermalink(target));

/**
 * Id Astro gives a heading in the published page.
 * @param {string} text
 * @returns {string}
 */
function astroHeadingId(text) {
    /** @type {any} */
    const heading = { type: 'element', tagName: 'h2', properties: {}, children: [{ type: 'text', value: text }] };
    /** @type {any} */
    const plugin = rehypeHeadingIds;
    plugin()({ type: 'root', children: [heading] }, { data: {}, history: ['page.md'] });
    return heading.properties.id;
}

test('wikiLinkPermalink drops the backslash of an alias escaped for a table', () => {
    assert.equal(wikiLinkPermalink('04-blueprints/scenario-a-dev-lab\\'), '04-blueprints/scenario-a-dev-lab');
    assert.equal(wikiLinkPermalink('04-blueprints/scenario-a-dev-lab#Coût\\'), '04-blueprints/scenario-a-dev-lab#coût');
});

test('wikiLinkPermalink lowercases and replaces spaces', () => {
    assert.equal(wikiLinkPermalink(' Mon Dossier/Ma Page '), 'mon-dossier/ma-page');
});

test('a link to a heading has its final slash before the anchor', () => {
    assert.equal(hrefOf('06-x/security#Où ranger les jetons'), '/06-x/security/#où-ranger-les-jetons');
});

test('the anchor of a link is the id Astro gives the heading', () => {
    for (const heading of [
        'Où ranger les jetons',
        "Maîtrise de l'IA (article 4) : l'obligation du premier jour",
        '🚀 Dépasser la borne : le décodage spéculatif',
        'Le résultat ?',
        'Vitesse 🚀',
        'GPT-OSS 20B / 120B',
    ]) {
        assert.equal(hrefOf(`01-x/page#${heading}`), `/01-x/page/#${astroHeadingId(heading)}`, heading);
    }
});

test('a link to a heading: nested headings, same page, block reference, index page', () => {
    assert.equal(hrefOf('01-x/page#Chapitre#Section'), '/01-x/page/#section');
    assert.equal(hrefOf('#Section'), '#section');
    assert.equal(hrefOf('01-x/page#^bloc-1'), '/01-x/page/');
    assert.equal(hrefOf('01-x/page#'), '/01-x/page/');
    assert.equal(hrefOf('02-x/index#Section'), '/02-x/#section');
});

test('pageHref gives the published address: final slash, folder for an index page', () => {
    assert.equal(pageHref('02-x/page'), '/02-x/page/');
    assert.equal(pageHref('/02-x/page/'), '/02-x/page/');
    assert.equal(pageHref('02-x/index'), '/02-x/');
    assert.equal(pageHref('index'), '/');
    assert.equal(pageHref(''), '/');
    // Only a whole segment named index.
    assert.equal(pageHref('00-index'), '/00-index/');
    assert.equal(pageHref('00-lexique/lexicon-index'), '/00-lexique/lexicon-index/');
});
