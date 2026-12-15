// @ts-check
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const engineRoot = path.resolve(__dirname, '..');
const fixtureVault = path.join(__dirname, 'fixtures', 'minimal-vault');
const cacheRoot = path.join(engineRoot, 'node_modules', '.cache');
fs.mkdirSync(cacheRoot, { recursive: true });
/** Same volume as the project — avoids EXDEV when Astro renames assets on Windows. */
const distDir = fs.mkdtempSync(path.join(cacheRoot, 'smoke-dist-'));

/** @param {string} dir @param {string} [prefix] @returns {string[]} */
function listRelativePaths(dir, prefix = '') {
    /** @type {string[]} */
    const out = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
        const abs = path.join(dir, entry.name);
        if (entry.isDirectory()) out.push(...listRelativePaths(abs, rel));
        else if (entry.isFile()) out.push(rel.replace(/\\/g, '/'));
    }
    return out;
}

try {
    console.log('Smoke build: astro build with fixture vault (no repo writes)…');
    console.log(`   VAULT_PATH=${fixtureVault}`);
    console.log(`   ASTRO_OUT_DIR=${distDir}`);

    // The Astro CLI run by the current Node binary: no shell, no npx lookup.
    const astroCli = path.join(engineRoot, 'node_modules', 'astro', 'bin', 'astro.mjs');
    const build = spawnSync(process.execPath, [astroCli, 'build'], {
        cwd: engineRoot,
        env: {
            ...process.env,
            VAULT_PATH: fixtureVault,
            FORCE_VAULT_PATH: '1',
            ASTRO_OUT_DIR: distDir,
        },
        stdio: 'inherit',
    });

    if (build.status !== 0) {
        console.error('❌ Smoke build failed.');
        process.exit(build.status ?? 1);
    }

    const indexHtml = path.join(distDir, '00-index', 'index.html');
    assert.ok(fs.existsSync(indexHtml), `Expected ${indexHtml} to exist`);
    const html = fs.readFileSync(indexHtml, 'utf8');
    assert.match(html, /class="starlight-aside starlight-aside--note"/);
    assert.match(html, /Objectif/);
    assert.match(html, /Smoke callout content\./);
    // SEO: one JSON-LD block, a single twitter:card, leading emoji stripped from <title> only.
    assert.equal(html.match(/<script type="application\/ld\+json">/g)?.length, 1, 'one JSON-LD block');
    assert.match(html, /"@type":"Article","headline":"Test Index"/);
    assert.equal(html.match(/name="twitter:card"/g)?.length ?? 0, 1, 'a single twitter:card');
    assert.match(html, /<title>Test Index \| Test Vault<\/title>/);
    assert.match(html, /<meta property="og:title" content="Test Index"/);
    assert.match(html, /<h1[^>]*>🧪 Test Index<\/h1>/);
    // Lexicon tooltip: definition on the link, hidden description it points to.
    assert.match(html, /<a[^>]*href="\/glossary\/term\/"[^>]*data-lexicon-def="Smoke term definition\."/);
    assert.match(html, /aria-describedby="lexicon-def-term"/);
    assert.match(html, /<span id="lexicon-def-term">Smoke term definition\.<\/span>/);
    // Prerequisites box: resolved title, unknown path skipped.
    assert.match(html, /class="reading-prerequisites[^"]*"[^>]*aria-label="Pour bien lire cette page"/);
    assert.match(html, /<a href="\/glossary\/term\/"[^>]*>Smoke Term<\/a>/);
    assert.doesNotMatch(html, /missing\/page/);
    // « Give my opinion » (site.config.json → feedback): the card, and the window with where an opinion can go
    assert.match(html, /<aside class="site-feedback[^"]*"[^>]*aria-label="Votre avis compte"/);
    assert.match(html, /<dialog class="site-feedback-dialog[^"]*"[^>]*data-email="feedback@example\.com"[^>]*data-repository="example\/test-vault"/);
    assert.match(html, /data-feedback-send="mail"/);
    // « Star on GitHub » (feedback.githubStar): in the card, one plain link to the page of the repository
    /** @param {string} label */
    const starLink = (label) =>
        new RegExp(
            '<aside class="site-feedback[^>]*>.*<div class="site-feedback__github[^"]*">.*' +
                '<a class="site-feedback__button[^"]*" href="https://github\\.com/example/test-vault" target="_blank" rel="noopener noreferrer">' +
                // the arrow stays with the label; the space before the hidden text is part of what is read
                `${label}&nbsp;<span[^>]*aria-hidden="true"[^>]*>&#x2197;&#xFE0E;</span> <span class="sr-only[^"]*">[^<]+</span></a></div></aside>`,
            's',
        );
    assert.match(html, starLink('Mettre une étoile sur GitHub'));
    assert.doesNotMatch(html, /api\.github\.com|buttons\.github\.io/, 'the page asks GitHub nothing by itself');
    const termHtml = fs.readFileSync(path.join(distDir, 'glossary', 'term', 'index.html'), 'utf8');
    assert.doesNotMatch(termHtml, /data-lexicon-def="/, 'no tooltip on the entry page itself');
    // Default-locale pages keep default-locale links.
    const frOnlyHtml = fs.readFileSync(path.join(distDir, '00-index', 'fr-only', 'index.html'), 'utf8');
    assert.match(frOnlyHtml, /<a[^>]*href="\/glossary\/term\/"[^>]*data-lexicon-def="Smoke term definition\."/);
    assert.doesNotMatch(frOnlyHtml, /href="\/en\//);
    // Localized links: EN mirror → /en/ page (EN tooltip, anchor kept), no mirror → FR page + hreflang.
    const enHtml = fs.readFileSync(path.join(distDir, 'en', '00-index', 'index.html'), 'utf8');
    assert.match(enHtml, /<a[^>]*href="\/en\/glossary\/term\/"[^>]*data-lexicon-def="Smoke term definition \(EN\)\."/);
    // The anchor of a wiki link comes after the final slash and is the id of the heading in the page.
    const headingId = fs
        .readFileSync(path.join(distDir, 'en', 'glossary', 'term', 'index.html'), 'utf8')
        .match(/<h2 id="([^"]+)"[^>]*>Usage/)?.[1];
    assert.ok(headingId, 'the heading has an id');
    assert.ok(enHtml.includes(`href="/en/glossary/term/#${headingId}"`), 'the link points to the heading id');
    // Published addresses only: no /index/ page, no locale home without its final slash.
    for (const page of listRelativePaths(distDir).filter((name) => name.endsWith('.html'))) {
        const pageHtml = fs.readFileSync(path.join(distDir, page), 'utf8');
        const badLinks = [...pageHtml.matchAll(/<a\b[^>]*\shref="(\/[^"]*)"/g)]
            .map((match) => match[1])
            .filter((href) => /\/index\/?(?:[?#]|$)/.test(href) || href === '/en' || /#.*\/$/.test(href));
        assert.deepEqual(badLinks, [], `links to a published address in ${page}`);
    }
    assert.match(enHtml, /<a[^>]*href="\/00-index\/fr-only\/"[^>]*hreflang="fr"/);
    assert.doesNotMatch(enHtml, /href="\/glossary\/term/);
    assert.match(enHtml, starLink('Star on GitHub'));

    // Editorial badge: verified_hitl: true takes the reviewer from site.config.json editorial.hitl and renders
    // exactly as the name and link written in the page; a check by an agent alone shows no reviewer.
    /** @param {string} page @returns {string | undefined} */
    const badgeOf = (page) =>
        fs
            .readFileSync(path.join(distDir, ...page.split('/'), 'index.html'), 'utf8')
            .match(/<aside class="verified-badge[\s\S]*?<\/aside>/)?.[0];
    const configBadge = badgeOf('00-index/hitl-config');
    assert.ok(configBadge, 'a badge on the page signed off with verified_hitl: true');
    assert.match(
        configBadge,
        /<a href="https:\/\/reviewer\.example\.com" rel="noopener noreferrer" target="_blank"[^>]*>Test Reviewer<\/a>/,
    );
    assert.equal(badgeOf('00-index/hitl-legacy'), configBadge, 'the same badge as with the name written in the page');
    const agentOnlyBadge = badgeOf('00-index/hitl-none');
    assert.ok(agentOnlyBadge, 'a badge on the page checked by an agent');
    assert.match(agentOnlyBadge, /<time datetime="2026-12-01"[^>]*>2026-12-01<\/time>/);
    assert.match(agentOnlyBadge, /Test Agent/);
    assert.doesNotMatch(agentOnlyBadge, /👤|HITL|Test Reviewer/, 'no reviewer without a human sign-off');
    const enConfigBadge = badgeOf('en/00-index/hitl-config');
    assert.ok(enConfigBadge, 'a badge on the English page signed off with verified_hitl: true');
    assert.match(enConfigBadge, /aria-label="Editorial metadata"/);
    assert.match(enConfigBadge, /<a href="https:\/\/reviewer\.example\.com"[^>]*>Test Reviewer<\/a>/);

    // Indexing: seo.noindex covers glossary/** in every locale, frontmatter noindex: false wins on the EN entry.
    const robotsNoindex = /<meta name="robots" content="noindex, follow"/;
    assert.match(termHtml, robotsNoindex, 'FR glossary entry is noindex (site.config.json pattern)');
    const enTermHtml = fs.readFileSync(path.join(distDir, 'en', 'glossary', 'term', 'index.html'), 'utf8');
    assert.doesNotMatch(enTermHtml, robotsNoindex, 'frontmatter noindex: false overrides the pattern');
    assert.doesNotMatch(html, robotsNoindex, 'ordinary pages stay indexable');
    // Sitemap: noindex page removed (alternates too), lastmod from frontmatter last_modified.
    const sitemapXml = fs
        .readdirSync(distDir)
        .filter((name) => /^sitemap-\d+\.xml$/.test(name))
        .map((name) => fs.readFileSync(path.join(distDir, name), 'utf8'))
        .join('');
    assert.ok(sitemapXml, 'a sitemap is written');
    assert.doesNotMatch(sitemapXml, /https:\/\/docs\.example\.com\/glossary\/term\//, 'noindex page out of the sitemap');
    assert.match(sitemapXml, /<loc>https:\/\/docs\.example\.com\/en\/glossary\/term\/<\/loc>/);
    assert.match(sitemapXml, /<loc>https:\/\/docs\.example\.com\/00-index\/<\/loc><lastmod>2026-11-01<\/lastmod>/);

    const robots = path.join(distDir, 'robots.txt');
    assert.ok(fs.existsSync(robots), `Expected ${robots} to exist`);
    assert.equal(
        fs.readFileSync(robots, 'utf8'),
        'User-agent: *\nAllow: /\n\nSitemap: https://docs.example.com/sitemap-index.xml\n',
    );

    // The excluded notes exist in the fixture (drafts/draft.md is tracked despite the vault's .gitignore that
    // names its folder): without them, the check below would prove nothing.
    for (const excluded of ['_private/secret.md', 'drafts/draft.md']) {
        assert.ok(fs.existsSync(path.join(fixtureVault, excluded)), `the fixture holds ${excluded}`);
    }
    const distPaths = listRelativePaths(distDir);
    const forbidden = distPaths.filter(
        (p) =>
            p.startsWith('_private/') ||
            p.includes('/_private/') ||
            p.startsWith('drafts/') ||
            p.includes('/drafts/'),
    );

    assert.equal(
        forbidden.length,
        0,
        `Excluded vault paths must not appear in dist/: ${forbidden.join(', ')}`,
    );

    console.log('✅ Smoke build passed.');
} finally {
    fs.rmSync(distDir, { recursive: true, force: true });
}
