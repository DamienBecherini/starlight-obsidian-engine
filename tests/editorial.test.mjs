// @ts-check
import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveHitl } from '../config/editorial.mjs';

const editorialHitl = { name: 'Site Reviewer', url: 'https://reviewer.example.com' };
const page = 'en/01-fondations/page';

test('resolveHitl keeps a name written in the page, with its own link and nothing from site.config.json', () => {
    assert.deepEqual(
        resolveHitl({ verified_hitl: 'Page Reviewer', verified_hitl_url: 'https://page.example.com' }, editorialHitl, page),
        { name: 'Page Reviewer', url: 'https://page.example.com' },
    );
    assert.deepEqual(resolveHitl({ verified_hitl: 'Page Reviewer' }, editorialHitl, page), { name: 'Page Reviewer' });
    assert.deepEqual(resolveHitl({ verified_hitl: 'Page Reviewer' }, undefined, page), { name: 'Page Reviewer' });
});

test('resolveHitl takes the name and the link from site.config.json for verified_hitl: true', () => {
    assert.deepEqual(resolveHitl({ verified_hitl: true }, editorialHitl, page), {
        name: 'Site Reviewer',
        url: 'https://reviewer.example.com',
    });
    // A link left in the page cannot point the configured name at somebody else.
    assert.deepEqual(
        resolveHitl({ verified_hitl: true, verified_hitl_url: 'https://other.example.com' }, editorialHitl, page),
        { name: 'Site Reviewer', url: 'https://reviewer.example.com' },
    );
    assert.deepEqual(resolveHitl({ verified_hitl: true }, { name: 'Site Reviewer' }, page), { name: 'Site Reviewer' });
    assert.deepEqual(resolveHitl({ verified_hitl: true }, { name: 'Site Reviewer', url: ' ' }, page), {
        name: 'Site Reviewer',
    });
});

test('resolveHitl shows nobody when no human signed the page off', () => {
    for (const data of [
        {},
        { verified_hitl: false },
        { verified_hitl: undefined },
        { verified_hitl: null },
        { verified_hitl: '' },
        { verified_hitl: '   ' },
        { verified_hitl_url: 'https://page.example.com' },
    ]) {
        assert.equal(resolveHitl(data, editorialHitl, page), null, JSON.stringify(data));
    }
});

test('resolveHitl stops the build when verified_hitl: true has no reviewer in site.config.json', () => {
    for (const config of [undefined, {}, { name: '' }, { name: '  ' }, { name: 42 }, { url: 'https://reviewer.example.com' }]) {
        assert.throws(
            () => resolveHitl({ verified_hitl: true }, config, page),
            (error) =>
                error instanceof Error &&
                error.message.startsWith(`${page}: verified_hitl: true`) &&
                error.message.includes('editorial.hitl.name'),
            JSON.stringify(config),
        );
    }
});

test('resolveHitl stops the build on a boolean written as text', () => {
    for (const [value, fix] of [
        ['true', 'verified_hitl: true without quotes'],
        ['False', 'verified_hitl: false without quotes'],
        [' TRUE ', 'verified_hitl: true without quotes'],
    ]) {
        assert.throws(
            () => resolveHitl({ verified_hitl: value }, editorialHitl, page),
            (error) => error instanceof Error && error.message.startsWith(`${page}: `) && error.message.includes(fix),
            value,
        );
    }
    // A name that only contains the word is a name.
    assert.deepEqual(resolveHitl({ verified_hitl: 'True Reviewer' }, editorialHitl, page), { name: 'True Reviewer' });
});
