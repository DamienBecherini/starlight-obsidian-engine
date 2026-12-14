// @ts-check
import { defineConfig } from 'astro/config';
import { markdown } from './config/markdown.mjs';
import { integrations } from './config/integrations.mjs';
import { loadSiteConfig } from './config/site.mjs';
import { resolveAstroOutDir } from './config/vault.mjs';
import { linkGraphWatchPlugin } from './config/vite/link-graph-watch.mjs';

const { url: siteUrl } = loadSiteConfig();

// Opt-in bundle analysis: `ANALYZE=true npm run build` writes dist/stats.html, beside the vault's output
// folder and so never uploaded. Never loaded for normal builds, so it adds zero weight to the shipped site.
const analyze = process.env.ANALYZE === 'true';
const analyzePlugins = analyze
    ? [
          (await import('rollup-plugin-visualizer')).visualizer({
              filename: 'dist/stats.html',
              template: 'treemap',
              gzipSize: true,
              brotliSize: true,
          }),
      ]
    : [];

// https://astro.build/config
export default defineConfig({
    ...(siteUrl ? { site: siteUrl } : {}),
    // One output folder per vault (`dist/<vault>/`, or ASTRO_OUT_DIR): the folder `deploy` and `upload` send, so
    // that building one vault never overwrites, or publishes, the build of another.
    outDir: resolveAstroOutDir(),
    // Scoped component styles as `.x:where(.astro-…)`, which adds no specificity: what Starlight set up to 0.42.
    // Starlight 0.43 no longer sets it, and Astro's default (`[data-astro-cid-…]`) would make every scoped rule
    // of the engine's components win over the global styles that override it today.
    scopedStyleStrategy: 'where',
    markdown,
    integrations,
    vite: {
        plugins: [linkGraphWatchPlugin(), ...analyzePlugins],
        resolve: {
            preserveSymlinks: true,
        },
        server: {
            fs: {
                allow: ['..'],
            },
        },
    },
});
