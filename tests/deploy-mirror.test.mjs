// @ts-check
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mirrorRemoteFtps, mirrorRemoteSftp } from '../scripts/lib/deploy.mjs';

const dir = (/** @type {string} */ name) => ({ name, isDirectory: true, isFile: false });
const file = (/** @type {string} */ name) => ({ name, isDirectory: false, isFile: true });

/**
 * A server with one obsolete file in one folder. The listing that decides whether
 * the emptied folder can be removed fails with `failure`.
 * @param {Error} failure
 */
function serverFailingDuringPrune(failure) {
    let removed = false;
    let emptiedListings = 0;
    const client = {
        removed: /** @type {string[]} */ ([]),
        /** @param {string} path */
        async list(path) {
            if (path === '/') return [dir('a')];
            if (!removed) return [file('old.txt')];
            emptiedListings += 1;
            if (emptiedListings === 2) throw failure;
            return [];
        },
        /** @param {string} path */
        async remove(path) {
            removed = true;
            client.removed.push(path);
        },
        async removeDir() {
            throw new Error('the folder must not be removed in this scenario');
        },
    };
    return client;
}

/** @param {ReturnType<typeof serverFailingDuringPrune>} client */
const mirror = (client) =>
    mirrorRemoteFtps(/** @type {any} */ (client), '/', new Set(), new Set());

test('mirrorRemoteFtps survives a connection lost while pruning empty folders', async () => {
    const failure = Object.assign(new Error('Client is closed. Closing reason: read ECONNRESET'), { code: 'ECONNRESET' });
    const client = serverFailingDuringPrune(failure);
    await mirror(client);
    assert.deepEqual(client.removed, ['/a/old.txt']);
});

test('mirrorRemoteFtps still reports other errors while pruning', async () => {
    const client = serverFailingDuringPrune(new Error('550 Permission denied'));
    await assert.rejects(mirror(client), /Permission denied/);
});

/**
 * An SFTP server as a map of folders: what `list` returns, what `delete` and `rmdir` take away.
 * @param {Record<string, { name: string, type: 'd' | '-' }[]>} tree
 */
function sftpServer(tree) {
    const parent = (/** @type {string} */ p) => p.slice(0, p.lastIndexOf('/'));
    const name = (/** @type {string} */ p) => p.slice(p.lastIndexOf('/') + 1);
    const take = (/** @type {string} */ p) => {
        tree[parent(p)] = tree[parent(p)].filter((entry) => entry.name !== name(p));
    };
    const server = {
        deleted: /** @type {string[]} */ ([]),
        removedDirs: /** @type {string[]} */ ([]),
        /** @param {string} p */
        async list(p) {
            return [...(tree[p] ?? [])];
        },
        /** @param {string} p */
        async delete(p) {
            take(p);
            server.deleted.push(p);
        },
        /** @param {string} p */
        async rmdir(p) {
            take(p);
            server.removedDirs.push(p);
        },
    };
    return server;
}

test('mirrorRemoteSftp leaves dotfiles and the protected top-level entries alone', async () => {
    const server = sftpServer({
        '/site': [
            { name: 'cgi-bin', type: 'd' },
            { name: '.htaccess', type: '-' },
            { name: 'keep.html', type: '-' },
            { name: 'old.html', type: '-' },
            { name: 'stale', type: 'd' },
            { name: 'docs', type: 'd' },
        ],
        '/site/cgi-bin': [{ name: 'script.cgi', type: '-' }],
        '/site/stale': [{ name: 'gone.html', type: '-' }],
        // protected at the top level only: a folder of the same name deeper is part of the site
        '/site/docs': [{ name: 'cgi-bin', type: 'd' }],
        '/site/docs/cgi-bin': [{ name: 'old.html', type: '-' }],
    });
    await mirrorRemoteSftp(/** @type {any} */ (server), '/site', new Set(['keep.html']), new Set(['cgi-bin']));
    assert.deepEqual(server.deleted.sort(), ['/site/docs/cgi-bin/old.html', '/site/old.html', '/site/stale/gone.html']);
    assert.deepEqual(server.removedDirs.sort(), ['/site/docs', '/site/docs/cgi-bin', '/site/stale']);
});

test('mirrorRemoteSftp without protected entries deletes what the build no longer holds', async () => {
    const server = sftpServer({
        '/site': [{ name: 'cgi-bin', type: 'd' }, { name: '.well-known', type: 'd' }],
        '/site/cgi-bin': [{ name: 'script.cgi', type: '-' }],
        '/site/.well-known': [{ name: 'acme', type: '-' }],
    });
    await mirrorRemoteSftp(/** @type {any} */ (server), '/site', new Set(), new Set());
    assert.deepEqual(server.deleted, ['/site/cgi-bin/script.cgi']);
    assert.deepEqual(server.removedDirs, ['/site/cgi-bin']);
});
