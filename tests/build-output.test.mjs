// @ts-check
// One output folder per vault, the same for `build`, `deploy` and `upload`; and one way only for the files of the
// vault's `public/` folder to reach it: the build integration, which applies the publish filter.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const repoRoot = path.resolve(import.meta.dirname, '..');
const read = (/** @type {string} */ rel) => fs.readFileSync(path.join(repoRoot, rel), 'utf8');

test('a plain build writes where deploy and upload read: resolveAstroOutDir()', () => {
    assert.match(read('astro.config.mjs'), /outDir:\s*resolveAstroOutDir\(\)/);
    const deploy = read('scripts/lib/deploy.mjs');
    // the build started by deploy gets the same folder, and upload reads it
    assert.match(deploy, /ASTRO_OUT_DIR:\s*outDir/);
    assert.match(deploy, /const distDir = resolveDistDir\(\);/);
});

test('deploy copies nothing into the engine public folder: the build publishes the vault public files, filtered', () => {
    const deploy = read('scripts/lib/deploy.mjs');
    assert.doesNotMatch(deploy, /copyVaultPublic\b/);
    assert.doesNotMatch(deploy, /path\.join\(projectRoot,\s*'public'\)/);
    assert.match(read('config/integrations.mjs'), /vaultPublicIntegration\(\)/);
    assert.match(read('config/vault-public.mjs'), /loadVaultPublishFilter\(vaultRoot\)/);
});
