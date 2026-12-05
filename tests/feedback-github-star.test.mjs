// @ts-check
// « Star on GitHub » (site.config.json → feedback.githubStar): a second row of the card of SiteFeedback.astro, a
// plain link to the page of the repository. The reader's browser asks GitHub nothing until the reader follows it.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const repoRoot = path.resolve(import.meta.dirname, '..');
const component = fs.readFileSync(path.join(repoRoot, 'src/components/SiteFeedback.astro'), 'utf8');
const start = component.indexOf('{feedback.githubStar && (');
const row = component.slice(start, component.indexOf('</aside>', start));

// That the option is off by default is a matter of parseFeedbackBlock (tests/feedback.test.mjs); that the row is
// built when it is on, of the smoke build (tests/smoke-build.mjs).
test('the row depends on feedback.githubStar, and is inside the card', () => {
    assert.ok(start > 0, 'the row depends on feedback.githubStar');
    // inside the card: hidden when the page is printed and left out of the search index, like the rest of it
    const card = component.slice(component.indexOf('<aside class="site-feedback print:hidden"'), component.indexOf('</aside>'));
    assert.match(card, /data-pagefind-ignore/);
    assert.ok(card.includes(row), 'the row is inside the card');
});

test('the row is one plain link to the repository, opened in a new tab', () => {
    assert.equal(row.match(/<a\b/g)?.length, 1, 'one link');
    assert.match(row, /href=\{feedbackRepositoryUrl\(feedback\.repository\)\}/);
    assert.match(row, /target="_blank"/);
    assert.match(row, /rel="noopener noreferrer"/);
    assert.doesNotMatch(row, /<(script|iframe|img|button)\b/, 'no script, no frame, no image, no button');
});

test('the link has a name of its own, and says that it opens a new tab', () => {
    assert.match(row, /\{L\.githubStar\}/);
    assert.match(row, /<span class="sr-only">\{L\.newTab\}<\/span>/);
    // the icon and the arrow are decoration
    assert.match(row, /<svg[^>]*aria-hidden="true"/);
    assert.match(row, /<span aria-hidden="true">&#x2197;&#xFE0E;<\/span>/);
});

test('nothing in the component asks GitHub anything by itself', () => {
    assert.doesNotMatch(component, /api\.github\.com|buttons\.github\.io|ghbtns|shields\.io/);
    assert.doesNotMatch(component, /<iframe\b|<script\s+[^>]*src=/);
    assert.doesNotMatch(component, /\bfetch\(/);
});

test('the row has its own class: `site-feedback__star` is a star of the note out of five', () => {
    assert.match(row, /class="site-feedback__github"/);
    assert.match(component, /\.site-feedback__github \{[^}]*flex: 1 1 100%/);
    assert.doesNotMatch(row, /site-feedback__star\b/);
});
