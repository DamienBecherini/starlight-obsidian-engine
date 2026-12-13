import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { docsLoader } from '@astrojs/starlight/loaders';
import { docsSchema } from '@astrojs/starlight/schema';
import { z } from 'astro/zod';
import path from 'node:path';
import { projectRoot, resolveVaultPath, resolveVaultGitRoot, isDocsLinkedToVault } from '../config/vault.mjs';
import { vaultAwareDocsLoader } from '../config/loaders/vault-docs.mjs';
import { compositeLoader } from '../config/loaders/composite.mjs';
import { hasStagedSplashMdx } from '../config/stage-splash-mdx.mjs';

const vaultPath = resolveVaultPath();
const vaultRoot = resolveVaultGitRoot();

const vaultBase = path.relative(projectRoot, vaultPath).split(path.sep).join('/');

/**
 * Junction → full docsLoader (MDX + MD via Starlight).
 * Staged splash → compositeLoader (docsLoader for MDX + glob for vault MD).
 * No junction, no staged → glob only (no MDX splash).
 */
const innerDocsLoader = isDocsLinkedToVault(vaultPath)
	? docsLoader()
	: hasStagedSplashMdx()
		? compositeLoader(
				docsLoader(),
				glob({
					base: vaultBase,
					pattern: '**/[^_]*.md',
				}),
			)
		: glob({
				base: vaultBase,
				pattern: '**/[^_]*.{md,mdx}',
			});

const editorialSchema = z.object({
	last_modified: z.string().optional(),
	last_verified: z.string().optional(),
	verified_by: z.string().optional(),
	/** Human sign-off: the reviewer's name, or true for site.config.json editorial.hitl (config/editorial.mjs). */
	verified_hitl: z.union([z.string(), z.boolean()]).optional(),
	/** Link on a reviewer's name written in the page; ignored with verified_hitl: true. */
	verified_hitl_url: z.url().optional(),
	prices_valid_as_of: z.string().optional(),
	/** Vault paths (default-locale form, no extension) listed in the "before reading" box. */
	prerequisites: z.array(z.string()).optional(),
	/** true: keep this page out of search engines (overrides site.config.json seo.noindex); false: index it anyway. */
	noindex: z.boolean().optional(),
});

export const collections = {
	docs: defineCollection({
		loader: vaultAwareDocsLoader({
			inner: innerDocsLoader,
			vaultRoot,
			engineRoot: projectRoot,
		}),
		schema: docsSchema({ extend: editorialSchema }),
	}),
};
