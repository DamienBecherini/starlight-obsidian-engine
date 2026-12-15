<div align="center">

# Starlight Obsidian Engine

**English** · [Français](README.fr.md) · [Security](SECURITY.md)

**Publish an Obsidian vault as a fast, multilingual static site — content and engine fully decoupled.**

[![Astro](https://img.shields.io/badge/Astro-7.x-BC52EE?logo=astro&logoColor=white)](https://astro.build)
[![Starlight](https://img.shields.io/badge/Starlight-0.43-FFC107?logo=astro&logoColor=black)](https://starlight.astro.build)
[![Mermaid](https://img.shields.io/badge/Mermaid-pan%2Fzoom-FF3670?logo=mermaid&logoColor=white)](https://mermaid.js.org)
[![i18n](https://img.shields.io/badge/i18n-ready-0A7EA4)](https://starlight.astro.build/guides/i18n/)
[![License: MIT](https://img.shields.io/badge/License-MIT-brightgreen.svg)](./LICENSE)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-success.svg)](#contributing)
[![CI](https://github.com/DamienBecherini/starlight-obsidian-engine/actions/workflows/ci.yml/badge.svg)](https://github.com/DamienBecherini/starlight-obsidian-engine/actions/workflows/ci.yml)

**[See it live → ia-on-prem.damien.becherini.fr](https://ia-on-prem.damien.becherini.fr)**

</div>

---

A **generic Astro + Starlight engine** that turns one or more **Obsidian** vaults into fast, multilingual
static documentation sites. The engine (this repo) and the content (your vaults) live in **separate
repositories**: edit your notes in Obsidian, let the engine publish them.

![A page of the guide Zero to Hero: On-Premise AI, published by this engine: sidebar, callouts, table of contents and incoming links](docs/images/ia-on-prem-page.png)

**In production:** this engine publishes the guide
[Zero to Hero: On-Premise AI](https://ia-on-prem.damien.becherini.fr)
([vault repository](https://github.com/DamienBecherini/ia-on-prem-vault)), about 280 notes in French and English.
More than 250 unit tests (`node --test`) plus a smoke build run on every push and pull request; a weekly workflow builds the
real public vault to catch loader regressions; deploys are incremental over FTPS or SFTP.

## Why?

- **Full decoupling** — the engine holds no notes. Each vault is resolved at build time via the
  `VAULT_<name>` registry or the `--vault=<name>` flag; `VAULT_PATH` is the single-vault fallback.
  A junction (`src/content/docs`) is optional and only needed for IDE path resolution.
- **Obsidian first** — author with wiki links `[[...]]`, templates and Mermaid diagrams; the web render follows.
- **Interactive Mermaid** — wheel/button zoom, pan and fullscreen via a custom `MermaidEnhancer` built on `svg-pan-zoom`.
- **Multilingual** — i18n routing out of the box (locales driven by the vault config).
- **Content-side config** — title, public URL, locales, sidebar and social links live in `site.config.json` at the
  vault root, not in the engine.

## Architecture

```
Webdev/
├─ starlight-obsidian-engine/   ← this repo (engine, shared)
├─ ia-on-prem-vault/            ← vault A (content, public)
│   ├─ site.config.json         (title, url, locales, sidebar, social)
│   ├─ index.mdx
│   └─ 01-fondations/…
└─ software-craft-vault/        ← vault B (content, private)
    ├─ site.config.json
    └─ …
```

The engine resolves vault content at build time from the `VAULT_<name>` registry in `.env` or the
`--vault=<name>` flag. `VAULT_PATH` is the single-vault fallback (retrocompat). No file is mutated at
runtime — the vault path is resolved **in memory only**.

A junction (`src/content/docs → vault`) is **optional**: create one with `npm run link:vault` if you
want IDE path resolution (Vite `preserveSymlinks`) for `.mdx` imports inside the vault. It is never
required for `dev`, `build`, or `publish`.

**Requires Node.js 24+** (the version CI runs). Uses `node:test` (built-in test runner).

## Quick start

```bash
# 1. Clone the engine and place your Obsidian vault(s) next to it
git clone https://github.com/DamienBecherini/starlight-obsidian-engine.git
cd starlight-obsidian-engine

# 2. Register your vault(s)
cp .env.example .env
# Single vault: set VAULT_PATH=../your-obsidian-vault
# Multi-vault:  add VAULT_<name>=<path> entries (see .env.example)

# 3. Install
npm install

# 4. Run
npm run dev                     # uses VAULT_PATH (single-vault fallback)
npm run dev:ia-on-prem          # uses VAULT_ia-on-prem (multi-vault)
```

> **Junction optional.** `npm run link:vault` creates `src/content/docs → VAULT_PATH` for IDE path
> resolution. It is **not required** for `dev`, `build`, or `publish`.

## Site configuration (`site.config.json`, in the vault)

```jsonc
{
  "title": "My Site",
  "url": "https://docs.example.com",
  "defaultLocale": "root",
  "locales": {
    "root": { "label": "English", "lang": "en" },
    "fr": { "label": "Français", "lang": "fr" }
  },
  "social": [{ "icon": "github", "label": "GitHub", "href": "https://github.com/..." }],
  "sidebar": [ /* Starlight sidebar format */ ]
}
```

The engine reads `url` at build time and sets Astro's `site` option (sitemap, canonical URLs). Omit `url`
if the site is local-only during development.

### Editorial badge (`editorial.hitl` in `site.config.json`, frontmatter)

The badge at the bottom of each page shows the frontmatter fields `last_modified`, `last_verified`, `verified_by`
(the agent that checked the page), `verified_hitl` (the human who signed it off) and `prices_valid_as_of`. A page
with none of them has no badge.

```jsonc
{
  "editorial": {
    "hitl": { "name": "Jane Doe", "url": "https://jane.example.com" }
  }
}
```

`verified_hitl` takes two forms, which render the same badge:

```yaml
# The reviewer of site.config.json editorial.hitl: its name, linked to its url when there is one.
verified_hitl: true

# A reviewer written in the page, for someone other than editorial.hitl (verified_hitl_url is optional).
verified_hitl: "Jane Doe"
verified_hitl_url: "https://jane.example.com"
```

With no `verified_hitl`, with `verified_hitl: false` or with blank text, the badge names no reviewer, even when the
page has `last_verified`: a check by an agent is not a human sign-off. With `true`, a `verified_hitl_url` in the
page is ignored, so the name and the link always point to the same person. The build stops, naming the page, when a
page has `verified_hitl: true` and `editorial.hitl.name` is missing, and when it has `"true"` or `"false"` in quotes
(text, not a boolean).

`editorial.hitl` is also the page author in the `<head>` (`author`, `article:author`, JSON-LD): see [SEO](#seo).

### Optional footer note (`site.config.json`)

A short site-wide note under every page (how the content is written, licence…), translated per locale:

```jsonc
"footer": {
  "text": "Contenu rédigé avec l'assistance d'une IA, sous direction humaine.",
  "links": [{ "label": "Licence", "href": "https://github.com/.../LICENSE" }],
  "translations": { "en": { "text": "Written with AI assistance, under human direction.", "links": [] } }
}
```

The default-locale note is used when a locale has no translation. Omit `footer` to render nothing.

### Optional readers' feedback (`site.config.json`)

A button « Give my opinion » in the header (at the bottom of the menu on a phone) and a card under every page open
a window where a reader gives a note out of five, says what the opinion is about (the whole site or this page; the writing, outdated content, a mistake, the structure, the
look, the subject) and writes a message. Everything is optional.

![The window « Give my opinion » on the IA on-prem guide: a note out of five, what the opinion is about, a message, then the three ways to send it](docs/images/feedback-window.png)

```jsonc
"feedback": {
  "email": "feedback@example.com",        // a mail, from the reader's own mail program: private, no account
  "repository": "owner/my-vault",         // an issue of this GitHub repository: public, a GitHub account
  "rating": true,                         // ask for a note out of five (default: true)
  "topics": true,                         // ask what the opinion is about (default: true)
  "githubStar": true                      // « Star on GitHub », a link to the repository in the card (default: false)
}
```

Give `email`, `repository` or both; with neither, or without the block, nothing is rendered. The site sends
nothing and stores nothing: the reader sees the text first, then sends it with their own mail program or their own
GitHub account, or copies it. The mail and the issue hold what the reader chose, and the title and address of the
page only when the opinion is about that page. Labels are built in for French and English (other languages get
English). The address is written in the pages of the site: use one made for this.

With `"githubStar": true`, the card under every page gets a second row, « Was this site useful? A star on GitHub
helps other readers find it. », and a link « Star on GitHub » that opens the page of `repository` in a new tab.
The star is given on GitHub, with the reader's own account. It is a plain link: no script, no frame, no star count,
and the reader's browser asks GitHub nothing until the reader follows it. Off by default (only `true` turns it
on), and without effect without a valid `repository`.

### Optional Apache site rules (`site.config.json`)

On an Apache host (o2switch, cPanel…), the engine can generate `.htaccess` site rules:

```jsonc
"apache": {
  "forceHttps": true,          // 301 http:// → https:// (X-Forwarded-Proto guard against proxy loops)
  "notFoundPage": "/404.html", // ErrorDocument 404: serve the site's own 404 page
  "notFoundPages": { "/en/": "/en/404/" }, // per-prefix 404 page (overrides notFoundPage under /en/)
  "hsts": true,                // Strict-Transport-Security, HTTPS responses only; true = 1 year, or seconds
  "directoryListing": false,   // Options -Indexes: folders without an index page are not listed
  "mergeSlashes": true,        // 301 /a//b/ → /a/b/: one URL per page
  "redirects": { "/01-fondations/index/": "/01-fondations/" } // exact-path 301s for moved pages
}
```

The engine builds a localized 404 page at `/<locale>/404/` for every non-root locale (Starlight only builds
the root `404.html`); point `notFoundPages` at them. They stay out of the sitemap and of search.
HSTS is host-only (no `includeSubDomains`, no `preload`): browsers that saw it keep using https:// for this host
until `max-age` expires, so enable it only once https works everywhere.

Omit the block (or leave every option off) and nothing is generated — existing behaviour. Deploy never
uploads dotfiles, so the rules reach the server through a dedicated command:

| Site | Command | `.htaccess` content |
|------|---------|---------------------|
| Public | `npm run htaccess:install` | site rules only (refuses to run when `AUTH_USER` / `AUTH_PASSWORD` / `AUTH_SERVER_ROOT` is set) |
| Private | `npm run auth:install` | site rules, then Basic Auth (see [Private site](#private-site-basic-auth)) |
| Going public | `npm run auth:remove` | replaced by the site rules alone instead of being deleted |

Run them again after changing the `apache` block. Vaults call engine scripts through their own
`scripts/delegate.mjs`: add `htaccess-install` to its allowed commands and a
`"htaccess:install": "node scripts/delegate.mjs htaccess-install"` npm script to use it from the vault.

### Static files (`public/` in the vault)

Files in the vault's `public/` folder are served at the site root: `public/shot.png` becomes `/shot.png`, in
`dev` and in the build. A vault file replaces an engine file of the same name. Dotfiles, symbolic links and paths
excluded by `publish.exclude` or the vault `.gitignore` are not published. `npm run audit:links` accepts links to
these files. Restart `npm run dev` after adding one.

## SEO

- **`robots.txt`** — generated at build time (`src/pages/robots.txt.ts`): `User-agent: *` / `Allow: /`, plus
  `Sitemap: <url>/sitemap-index.xml` when `url` is set. Do not ship a `robots.txt` in the vault `public/`.
- **JSON-LD** — every page carries one `<script type="application/ld+json">`: a `WebSite` on the splash/home
  page, an `Article` elsewhere (headline, description, `inLanguage`, canonical `url`, `dateModified` from
  frontmatter `last_modified`, `author` from `editorial.hitl`, `isPartOf` the site). `<` is escaped as `\u003c`.
- **Titles** — a leading emoji in a page title is kept in the H1 and the sidebar but stripped from `<title>`,
  `og:title` and `twitter:title` (Starlight route middleware `src/starlight-route-data.mjs`), so search results
  spend their width on words.
- **Social tags** — Starlight already emits `twitter:card`; `Head.astro` only adds what is missing
  (`og:image` / `twitter:image` from `ogImage`, `author`, `article:*`).

### Search engine indexing (`seo` in `site.config.json`, `noindex` in frontmatter)

Keep pages out of search engines while they stay published (links, lexicon tooltips, on-site search):

```jsonc
"seo": {
  "noindex": ["00-lexique/**", "!00-lexique/ai-glossary", "!00-lexique/index-lexique"]
}
```

- Patterns use `.gitignore` syntax on the page path without extension, written once in default-locale form: they
  also cover every locale mirror (`en/00-lexique/...`). `!` brings a page back.
- A page's frontmatter wins over the patterns: `noindex: true` keeps it out, `noindex: false` indexes it anyway.
- A noindex page gets `<meta name="robots" content="noindex, follow">` (its links are still followed) and is removed
  from the sitemap, alternate links included.
- Every remaining sitemap entry gets a `<lastmod>` from the page's frontmatter `last_modified`.

### Optional lexicon (`site.config.json`)

Vaults may declare a `lexicon` block in `site.config.json` to enable automatic index generation:

| Field | Role |
|-------|------|
| `enabled` | `true` activates lexicon tooling (default: off if block absent) |
| `directory` | Folder of term pages (e.g. `glossary/` or `00-lexique/`) |
| `entryTag` | Frontmatter tag marking lexicon entries (default: `lexique`) |
| `hubPage` | Curated hub markdown file (excluded from the generated index) |
| `indexPage` | Generated alphabetical index filename |
| `sortLocale` | `localeCompare` locale for sorting titles (e.g. `fr`, `en`) |
| `tooltips` | Definition tooltips on links to entries (default: `true`; `false` disables them) |
| `index.title`, `index.description`, `index.intro` | Frontmatter and intro for the generated index |
| `index.hubLink` | `{ "path", "label" }` of the hub; added under the intro only when the intro does not link it |
| `index.translations.<locale>` | `title`, `description`, `intro` (and optional `hubLink`) of a localized index |

`predev` and `prebuild` run the index generator only when `lexicon.enabled` is true and the directory
exists. Each entry needs `title`, `description`, and the configured `entryTag` in frontmatter. Respect
vault `.gitignore` (ignored files are skipped). The table header follows the `sortLocale` language
(« Terme | Définition » for `fr*`, « Term | Definition » otherwise).

For every locale with an `index.translations` entry and a mirror folder (`<locale>/<directory>/`), the
generator also writes `<locale>/<directory>/<indexPage>`: entries are taken from the mirror (localized title
and description, links to `/<locale>/<directory>/<slug>/`, header in the locale language, sorted with the
locale `lang`). A default-locale entry without a mirror is still listed, from the default-locale entry,
linked to the default-locale page and marked with the default language code (e.g. `(FR)`).

```bash
npm run lexicon:index          # strict: errors if disabled or misconfigured
npm run lexicon:voir-aussi     # format ## Voir aussi wiki links in lexicon entries
```

Commit the generated index pages with the vault when you add or change lexicon entries. Sidebar links
for the hub and index are defined in `site.config.json` (not generated by the engine).

#### Lexicon tooltips

With the lexicon enabled (and `tooltips` not set to `false`), every link in rendered content that points
to an entry (`/<directory>/<slug>/` or `/<locale>/<directory>/<slug>/`, wiki links included) carries the
entry's frontmatter `description`, so a reader landing on any page can see what a term means without
leaving it:

- **Build time** (`config/rehype/lexicon-tooltips.mjs`): the link gets `data-lexicon-def`, the
  `lexicon-term` class and `aria-describedby` pointing to a hidden element holding the description
  (screen readers announce it; Pagefind ignores it). The description is taken in the page's locale
  (`en/<directory>/<slug>.md` for an `en/` page) with a fallback to the default-locale entry. Links
  without a description, links on the generated `indexPage` and an entry's links to itself are left as is.
- **Client** (`src/components/LexiconTooltips.astro`, no library): one fixed-position popover, shown on
  hover and keyboard focus; on touch, the first tap shows the definition (with a link to the entry) and a
  second tap follows the link. Mouse clicks are never intercepted; Escape or a tap outside closes it. It
  uses Starlight theme variables, stays inside the viewport and is hidden in print.

Descriptions are read when the Markdown processor starts: restart `npm run dev` after editing them.

### Localized internal links

Mirrors under a locale folder keep vault paths in default-locale form (`[[00-lexique/mla|MLA]]` in
`en/01-x/page.md`). At render time (`config/rehype/localized-links.mjs`), every root-relative internal link of
a page under `<locale>/` (wiki links and Markdown links `](/path/)`) points to `/<locale>/<path>` when that
published localized page exists; otherwise it keeps the default-locale URL and gets `hreflang` set to the
default locale `lang`. The href shape is kept (trailing slash, `.md`, query, `#anchor`); links already under a
locale folder, external links, assets and unknown paths are left alone. Default-locale pages are not
touched. The published page list is read when the Markdown processor starts (restart `npm run dev` after
adding a mirror). Sources are not rewritten, so the link graph and `npm run audit:links` see the vault paths.

### Reading prerequisites (`prerequisites` frontmatter)

A page can list what to read first. Paths are vault paths without extension, written once in
default-locale form:

```yaml
prerequisites: ["01-fondations/memory-bandwidth", "00-lexique/vram"]
```

A box (« 📚 Pour bien lire cette page » / « 📚 Before reading this page ») is rendered at the top of the
page content (`MarkdownContent` override), listing the pages by title. Links resolve in the page locale
(`en/` page → `/en/...` and the English title), falling back to the default-locale page when no mirror
exists. A localized mirror without its own `prerequisites` inherits the list of its default-locale page.
Unknown paths are skipped with a build warning; the build never fails on them. Labels are built in: French
for `fr*` pages, English for every other language. The box stays visible in print.

### Backlinks (incoming references)

At `predev` / `prebuild`, the engine builds `src/generated/link-graph.json` (gitignored) from explicit
wiki-links and internal markdown links `](/path/)` in **published** vault pages. The right sidebar shows
**Incoming links** on every page; lexicon entries (the pages under `lexicon.directory`) use **Pages that mention this term**
with grouping by top-level folder. Hub and generated index pages from `site.config.json` → `lexicon` are
excluded from the panel.

Only **explicit links** count (not plain-text mentions). Compare with Obsidian’s backlinks panel when
spot-checking.

```bash
npm run link-graph:build
```

## Scripts

The development server stops by itself after an hour without a request or a change of a file it watches, so a
preview forgotten after a work session does not keep its port and its watcher on the vault. Writing in the vault
with the preview beside counts as use; a page left open that asks for nothing does not. `DEV_IDLE_EXIT_MINUTES` in
the engine `.env` sets the delay in minutes; `0` keeps the server running.

| Command | Purpose |
|---------|---------|
| `npm run dev` | Development server (uses `VAULT_PATH` fallback) |
| `npm run dev:<name>` | Dev server for a registered vault (e.g. `dev:ia-on-prem`, `dev:craft`) |
| `npx astro dev stop` | Stops a development server left running |
| `npm run build` | Static build, into the vault's own folder (`dist/<vault>/`) |
| `npm run preview` | Preview the build |
| `npm run link:vault` | (Re)create the junction `src/content/docs` → `VAULT_PATH` (optional, IDE nav only) |
| `npm run lexicon:index` | Regenerate the vault lexicon index (`lexicon.indexPage`) from entry frontmatter |
| `npm run lexicon:voir-aussi` | Upgrade `## Voir aussi` wiki links in lexicon entry pages |
| `npm run link-graph:build` | Regenerate `src/generated/link-graph.json` from vault link graph |
| `npm run audit:links` | Report unresolved wiki/MD links; exits 1 only on unexpected failures (allowlist: vault's `.agents/vault-maintenance/link-audit-allowlist.md`); add `--strict` to fail on any unresolved link, `--warn-only` to always exit 0 |
| `npm run publish` | Git sync (optional) → build → remote upload (uses `VAULT_PATH` fallback) |
| `npm run publish:<name>` | Full publish for a registered vault (e.g. `publish:ia-on-prem`, `publish:craft`) |
| `npm run deploy` | Build + remote upload, no git (uses `VAULT_PATH` fallback) |
| `npm run deploy:<name>` | Build + deploy for a registered vault (e.g. `deploy:ia-on-prem`, `deploy:craft`) |
| `npm run upload` | Remote upload only (existing `dist/<vault>/`, no git, no build) |
| `npm run auth:install` | Protect the live site with Apache Basic Auth (see [Private site](#private-site-basic-auth)) |
| `npm run auth:remove` | Remove Basic Auth (make the site public again; keeps the `apache` site rules) |
| `npm run htaccess:install` | Upload the `apache` site rules as `.htaccess` (public site; see [Apache site rules](#optional-apache-site-rules-siteconfigjson)) |
| `npm test` | Unit tests (deploy manifest, gitignore, link-graph, lexicon, auth, CLI flags) |
| `npm run test:build` | Smoke build using `tests/fixtures/minimal-vault/` |
| `npm run test:build:local` | The same smoke build without the Pagefind search index (for a machine that blocks its binary) |
| `npm run lint` | ESLint |
| `npm run typecheck` | Type check (`astro check`) |
| `npm run duplication` | Copy-paste detection (jscpd) |

Each vault builds into its own folder, `dist/<vault>/`: the name of the vault in the registry, or the name of
its folder without `-vault` (`ASTRO_OUT_DIR` overrides it). `build`, `deploy` and `upload` all use that folder,
so building one vault never overwrites, or publishes, the build of another.

All `publish`, `deploy`, and `upload` commands also accept a `--vault=<name>` flag directly:

```bash
npm run publish -- --vault=craft
npm run deploy  -- --vault=ia-on-prem
```

## Tests

Run the unit test suite (Node built-in test runner, no extra dependencies):

```bash
npm test
```

Smoke-build the Astro site against a minimal in-repo vault fixture (excludes `_private/` and
`.gitignore` paths). Uses `FORCE_VAULT_PATH=1` so the fixture wins over the `src/content/docs`
junction, and writes output to a disposable directory under `node_modules/.cache/` (never
`dist/`, never the vault link):

```bash
npm run test:build
```

**Covered:** incremental deploy manifest diff, vault gitignore / `_private` filtering, vault docs
loader exclusion, vault path override (`FORCE_VAULT_PATH`), deploy CLI flags, deploy config
parsing (success paths), Apache `apr1` / htpasswd generation, `.htaccess` site rules and `apache` block
parsing, robots.txt, JSON-LD and title emoji stripping, noindex patterns and sitemap rewriting, `.htaccess` redirects, upload progress formatting, running npm without a shell, SFTP host key check, unsafe manifest paths, FTPS certificate chain completion from AIA (against a local TLS server and a minimal local FTPS server), certificate error messages and the human reviewer of the editorial badge. The smoke build also
checks `robots.txt`, the JSON-LD block, a single `twitter:card`, the emoji-free `<title>` and the editorial badge
(`verified_hitl: true` renders as the reviewer written in the page, no reviewer without a human sign-off).

**Not covered (by design):** real FTPS/SFTP transfers, interactive `publish.mjs` git prompts,
browser-side Mermaid enhancer. CI runs the lint, the type check, `npm test`, `npm run test:build` and a duplication check on push/PR
(`.github/workflows/ci.yml`).

## Publishing

Back up on GitHub and/or deploy the built site over **FTPS** (FTP over TLS) or **SFTP** (SSH).
**Deploy credentials live in the vault `.env`** — each vault can target a different host. The engine
`.env` only needs `VAULT_PATH`.

### Workflow summary

```
npm run publish
  ├─ validate deploy config (fail-fast, before git/build)
  ├─ Vault git  (cancel / commit / skip / push if ahead)
  ├─ Engine git (same)
  ├─ npm run build
  └─ incremental FTPS/SFTP upload (local + remote `.deploy-manifest.json`)

npm run deploy  →  validate config → build → incremental upload (synced manifest)
npm run upload  →  validate config → incremental upload (dist/<vault>/ must already exist; run build first)
npm run audit:links  →  unresolved links (exit 1 only on unexpected; use --strict for zero tolerance)
```

### Setup

**Engine** (`starlight-obsidian-engine/.env`):

```env
# Single vault (fallback)
VAULT_PATH=../your-obsidian-vault

# Multi-vault registry — register each vault with VAULT_<name>=<path>
# Used by: --vault=<name> flag, npm run dev:<name>, npm run publish:<name>, etc.
# VAULT_ia-on-prem=../ia-on-prem-vault
# VAULT_craft=../software-craft-vault
```

**Vault** (`your-vault/.env`):

```env
ENGINE_PATH=../starlight-obsidian-engine

# ftps = FTP over TLS (port 21, no SSH). sftp = SSH (port 22).
DEPLOY_PROTOCOL=ftps

DEPLOY_HOST=ftp.example.com
DEPLOY_PORT=21
DEPLOY_USER=your-user
DEPLOY_PASSWORD=your-password
# SFTP only — private key instead of password:
# DEPLOY_PRIVATE_KEY_PATH=id_ed25519
# SFTP only — passphrase of that private key, if it has one:
# DEPLOY_PASSPHRASE=your-passphrase
# SFTP only — expected SSH host key (ssh-keygen -lf, or printed at the first deploy); another key is refused:
# DEPLOY_HOST_FINGERPRINT=SHA256:...

# FTPS: the certificate is always verified; a chain sent without its intermediate is completed
# (see « FTPS certificates » below). Only for a certificate that does not carry the host name
# (some shared hosts present one for another name, e.g. *.o2switch.net), when no name on it
# works as DEPLOY_HOST, this turns verification off:
# DEPLOY_FTPS_INSECURE=true

DEPLOY_REMOTE_PATH=/
```

> The legacy `SFTP_*` names (`SFTP_HOST`, `SFTP_USER`, …) are still accepted as a
> fallback, but `DEPLOY_*` is the canonical, protocol-neutral naming.

If `DEPLOY_PROTOCOL` is omitted, port `21` selects `ftps` and port `22` selects `sftp`.

Copy from each repo's `.env.example`. Ensure the remote directory exists on your host.

**Remote path & FTPS chroot.** FTPS accounts are almost always **chrooted** to their own
space, so after login the working directory is already the site web root — use
`DEPLOY_REMOTE_PATH=/`. Do **not** repeat the absolute `/home/USER/site` path you see in
FileZilla; that path is relative to the chroot and would nest the upload inside itself.
The engine prints the **resolved absolute target** before uploading so you can confirm.
For SFTP, `/` is the real server root, so use a dedicated absolute directory instead.

**FTPS certificates.** The engine verifies the FTP server's certificate: chain up to a root of
Node's trust store, and host name. Some FTP services send their certificate without the
intermediate one. FileZilla fetches the missing certificate from the « CA Issuers » URL of the
certificate (AIA extension); Node does not, and fails with `unable to verify the first certificate`.
The engine now does what FileZilla does: it reads the server certificate on a separate connection
that never logs in, downloads the missing certificates from their AIA URL (up to four levels),
checks that each one signed the previous one, then logs in again with full verification, and prints
one line naming the URL. The completed list is reused for the rest of the run. A pinned chain file
in `NODE_EXTRA_CA_CERTS` is no longer needed for this, so a renewal under another intermediate
breaks nothing. `DEPLOY_FTPS_INSECURE=true` turns verification off altogether: keep it for a
certificate that does not carry the host name. On failure, the message names the actual cause:
host name not on the certificate, chain that could not be completed (and why), expired or not yet
valid certificate, self-signed certificate.

**Protected entries.** At the site root, over FTPS and SFTP alike, server-managed entries are left
alone: dotfiles (`.htaccess`, `.well-known`, `.ftpquota`) are never uploaded nor deleted, and the
top-level entries of a configurable list (`DEPLOY_PROTECT`, default `cgi-bin`) are never deleted.

### Commands

| Command | Git | Build | Upload | Typical use |
|---------|-----|-------|--------|-------------|
| `npm run publish` | yes (interactive or flags) | yes | yes | Full workflow: backup + go live |
| `npm run deploy` | no | yes | yes | Rebuild and upload after local edits |
| `npm run upload` | no | no | yes | Push an existing `dist/<vault>/` only |

All three work **from the engine or from the vault** (vault scripts delegate to the engine).

```bash
# From the engine
npm run publish
npm run deploy
npm run upload

# From the vault (same commands, delegates via ENGINE_PATH)
cd ../your-obsidian-vault
npm run upload
```

### Interactive git (`publish` only)

When run in a terminal, each repo with **uncommitted changes** prompts:

1. **Cancel** — abort (nothing is deployed)
2. **Auto-commit** — asks for a commit message, then commits and pushes that repo
3. **Publish anyway** — skip git for that repo (deploys local files; GitHub stays behind)

Repos that are clean but **ahead of origin** are pushed automatically.

### Incremental deploy (default)

By default, `deploy`, `upload`, and `publish` use a **deploy manifest** (SHA-256 of every file in the
last successful deploy):

- **Local copy:** `.deploy-manifest.json` in the vault root (gitignored).
- **Remote copy:** same filename at `{DEPLOY_REMOTE_PATH}/.deploy-manifest.json` (dotfile beside
  `dist/` contents; uploaded directly, not part of the static site).

Before each incremental run, the engine **syncs the manifest from the remote** (when present) and merges
it with the local copy: remote wins if local is absent (CI / fresh clone); otherwise the newer
`updatedAt` wins. After upload or delete, both copies are updated.

After the build, the engine hashes every file of `dist/<vault>/` and compares it to the merged manifest:

- **Upload** only new or changed files (no remote FTP listing — preview is instant).
- **Delete** remote files that are no longer in `dist/` (obsolete `_astro` bundles, old Pagefind fragments, etc.).
- **Update both manifests**: the local one during the transfer (every 20 files over SFTP, after each folder or
  batch of 45 files over FTPS), the remote one at the end of the uploads and of the deletes (safe to resume if
  FTPS drops mid-transfer).

First deploy on a target uploads everything and creates both manifests. If you change `DEPLOY_HOST` or
`DEPLOY_REMOTE_PATH`, the manifest is reset automatically for the new target.

Over **SFTP**, changed files upload in parallel (up to 8 concurrent `put` calls on one connection).

Example preview:

```
🔍 Incremental deploy (manifest sync)
   Syncing manifest from remote…
   Hashing dist/ … 274/274

📋 Planned changes (incremental, synced manifest):
   + upload:     12 file(s) (420.5 KB)
   ~ skip:       262 unchanged
   − delete:     8 obsolete remote file(s)
```

### Full deploy (`--full`)

Legacy behaviour: scan the remote tree (~10 s on FTPS), upload **all** of `dist/`, then mirror-walk
the server to remove stale files. Regenerates **local and remote** manifests at the end. Use after manual edits on
the host, a corrupted manifest, or when you want to resync from scratch:

```bash
npm run deploy -- --full
npm run publish -- --full --yes
```

### Preview & confirmation

The prompt appears when running in a terminal. Skip it with `--yes` (or `-y`) for non-interactive runs;
in a non-TTY context (CI) the upload proceeds without prompting.

During the transfer the engine renders a single-line **progress bar** (by transferred bytes over FTPS,
by file count over SFTP). It is shown only in an interactive terminal; piped/CI logs stay clean.

### Orphan cleanup & `--no-mirror`

By default, incremental deploy **deletes obsolete remote files** tracked in the manifest (same goal as
mirror, without a full remote tree walk). Dotfiles and top-level protected entries (`DEPLOY_PROTECT`,
default `cgi-bin`) are never touched.

Keep obsolete remote files (additive upload):

```bash
npm run upload -- --no-mirror     # alias: --additive
npm run deploy -- --no-mirror
npm run publish -- --no-mirror

# skip the confirmation prompt
npm run deploy -- --yes
```

### Non-interactive flags (`publish` only)

```bash
npm run publish -- --commit-message "Update notes"
npm run publish -- --skip-git          # build + upload, no git
npm run publish -- --help
```

`deploy` and `upload` never touch git.

### Private site (Basic Auth)

> **Apache only.** This feature generates `.htaccess` + `.htpasswd` files. It works on Apache-based shared hosting (o2switch, OVH mutualisé, cPanel, etc.). It has **no effect** on Nginx, Caddy, Vercel, Netlify, AWS S3, or any host that does not process `.htaccess`.

Make the deployed site private with Apache Basic Auth. The engine generates a `.htpasswd`
(Apache `$apr1$` MD5 hash, salted) and a `.htaccess`, then uploads both to the site root
over the same `DEPLOY_*` connection.

Add to the **vault** `.env`:

```env
AUTH_USER=lecteur
AUTH_PASSWORD=a-strong-password
# Real absolute server path of the site root (what Apache sees). On a chrooted FTP
# account, "/" maps to this path — copy it from cPanel / your host:
AUTH_SERVER_ROOT=/home/USER/your-site-folder
# AUTH_HTPASSWD_NAME=.htpasswd   # filename at the site root (must stay hidden)
AUTH_REALM=IA On-Premise          # text in the browser login popup
```

```bash
npm run auth:install                 # generate + upload .htpasswd then .htaccess
npm run auth:remove                  # delete .htaccess (or reset it to the apache site rules) and .htpasswd
npm run auth:remove -- --keep-htpasswd   # delete only .htaccess
npm run auth:remove -- --yes             # skip the confirmation prompt
```

After install, the site returns **401** without credentials and **200** with the
`AUTH_USER` / `AUTH_PASSWORD` pair.

Notes:

- The reader credentials are **independent** of the FTP account (`DEPLOY_USER`) — least privilege.
- `.htpasswd` lives at the site root inside the chroot (so FTP can write it), but is a dotfile:
  never served by Apache, never uploaded or deleted by `deploy` / `upload` mirroring. The generated
  `.htaccess` also denies any `^\.ht` file.
- `AUTH_SERVER_ROOT` is the **real absolute path** used for `AuthUserFile` (Apache reads the real
  filesystem, not the chroot view), distinct from `DEPLOY_REMOTE_PATH=/` used by FTP.
- Files are streamed from memory — the hashed password is never written to local disk.
- With an `apache` block in `site.config.json`, its site rules are prepended to the Basic Auth rules. With
  `forceHttps`, credentials are only requested over HTTPS (`<If>` on the same condition as the redirect),
  so plain `http://` is redirected before any password is sent in clear.

### Notes & limitations

- **Mirror is the default** (remote files absent locally are deleted). Use `--no-mirror` for additive
  uploads. Over SFTP, `DEPLOY_REMOTE_PATH` must be a dedicated directory (mirror refuses the server root).
- **Dotfiles are skipped** during `dist/` upload and **never deleted** by mirror (protects `.htaccess`, etc.);
  the deploy manifest (`.deploy-manifest.json`) is managed separately and stored at the remote deploy root;
  `DEPLOY_PROTECT` (default `cgi-bin`) adds top-level entries that are never deleted.
- **Public URL:** set `url` in the vault's `site.config.json` (not in the engine). Enables the sitemap and
  absolute canonical URLs at build time.

### Private / unpublished notes

The engine excludes Markdown/MDX from the site when paths match any of:

1. **Hardcoded rules** — vault-root `README.md` / `readme.txt`, and the entire `_private/` tree (even if negated in `.gitignore`).
2. **`publish.exclude` in `site.config.json`** — version-controlled paths that must stay out of the public site (agent plans, skills, Cursor rules, etc.).
3. **Vault `.gitignore`** — files that should neither be committed nor published.

Deploy only uploads the build (`dist/<vault>/`), so excluded notes never reach the web. With mirror mode (default),
pages that were previously published but are now excluded are **removed from the remote** on the next deploy.

Example in the vault's `site.config.json`:

```json
{
  "publish": {
    "exclude": [
      "docs/plans/**",
      ".agents/**",
      ".cursor/**"
    ]
  }
}
```

Convention in the vault:

```
README.md          ← repository docs at the vault root (GitHub); never built as a site page
_private/          ← confidential notes (gitignored except _private/README.md placeholder)
.gitignore         ← git-only exclusions (also excluded from the build)
site.config.json   ← publish.exclude for tracked-but-unpublished folders
```

Add custom paths to `.gitignore` when content should not be in Git. Use `publish.exclude` when content
should be versioned but not published. Do not reference private pages in `site.config.json` sidebar.

With `--no-mirror`, excluded pages already online are **not** deleted from the server automatically.

## Build analysis & bundle size

`npm run build` prints a Vite warning: *"Some chunks are larger than 500 kB"*. This is expected and
**safe to ignore**. The only chunks above 500 kB are Mermaid's own bundles:

| Chunk | ~Size | Loaded when |
|-------|-------|-------------|
| `mermaid.core.*` | ~590 kB | a page contains any Mermaid diagram |
| `wardley-*` | ~600 kB | a page contains a Wardley map |
| `cytoscape.esm.*` | ~430 kB | architecture / cose-bilkent layouts |
| `katex.*` | ~255 kB | a Mermaid diagram contains math labels (client-side, via `astro-mermaid`) |

These are **lazily imported client-side** by `astro-mermaid` — they are fetched only on pages that
actually render that diagram type, so they never weigh on the initial page load. They are also already
optimally code-split per diagram type; grouping them with `manualChunks` would merge separate lazy
bundles into one eager bundle (worse), and raising `chunkSizeWarningLimit` would only hide the message.
We intentionally do neither.

To inspect what goes into each chunk, run an **opt-in** analysis build (writes `dist/stats.html`, beside the
vault's folder: never part of a normal build or deploy):

```bash
# bash / zsh
ANALYZE=true npm run build

# PowerShell
$env:ANALYZE="true"; npm run build; Remove-Item Env:\ANALYZE
```

## Built-in modules

- **Mermaid** — `src/components/MermaidEnhancer.astro` + `src/styles/mermaid.css` (pan/zoom/fullscreen) on
  top of `astro-mermaid`. See the bundled debugging skill in `.agents/skills/astro-mermaid/`.
- **Backlinks** — `src/components/PageBacklinks.astro` injected into `src/components/PageSidebar.astro`
  (Starlight `PageSidebar` override). Reads `src/generated/link-graph.json` built at `predev`/`prebuild`.
- **Editorial badge** — `src/components/VerifiedBadge.astro` renders `last_modified`, `last_verified`,
  `verified_by`, `verified_hitl`, and `prices_valid_as_of` frontmatter fields at the bottom of each page; the human
  reviewer is resolved by `config/editorial.mjs`. See
  [Editorial badge](#editorial-badge-editorialhitl-in-siteconfigjson-frontmatter).
- **Math (LaTeX)** — `remark-math` + `rehype-katex` (`config/markdown.mjs`) for Obsidian `$...$` /
  `$$...$$` syntax, rendered at build time (no client JS). Styles: `katex/dist/katex.min.css` +
  `src/styles/katex-starlight.css`. Single dollars follow Obsidian's rule (`config/remark/obsidian-math.mjs`): no
  space after the opening `$`, none before the closing one, no digit after it. Two prices in a paragraph
  ("$5 … $10", « 5 $ … 10 $ ») are therefore text, not a formula.
- **Wiki links** — `remark-wiki-link` (`config/markdown.mjs`) for Obsidian's `[[...]]` syntax. `[[page#Heading]]`
  points to the heading of the published page; every link uses the published address (`config/wiki-link-permalink.mjs`).
- **Lexicon tooltips** — `config/rehype/lexicon-tooltips.mjs` (build time) + `src/components/LexiconTooltips.astro`
  (popover script, injected by `Head.astro`). See [Lexicon tooltips](#lexicon-tooltips).
- **Reading prerequisites** — `src/components/PrerequisitesBox.astro` in the `MarkdownContent` override, from the
  `prerequisites` frontmatter. See [Reading prerequisites](#reading-prerequisites-prerequisites-frontmatter).
- **i18n** — locales and labels driven by `site.config.json`.

## Project layout

```
config/               engine config (vault resolution, site config loader, integrations, markdown, Starlight)
scripts/              vault linking, pre-dev/build checks, publish (FTPS/SFTP)
src/pages/            robots.txt endpoint, localized 404 pages
src/starlight-route-data.mjs  Starlight route middleware (emoji-free <title>)
src/components/       Head, Footer, MarkdownContent, PageSidebar, SocialIcons overrides; MermaidEnhancer, PageBacklinks,
                      VerifiedBadge, LexiconTooltips, PrerequisitesBox, SiteFooterNote, SiteFeedback,
                      FootnoteBackrefHighlight
src/lib/              browser-safe helpers: backlinks panel, readers' feedback (text, mail, issue and repository links)
src/styles/           Mermaid, KaTeX, backlinks, footnotes, external-links Starlight overrides
src/generated/        link-graph.json (gitignored; rebuilt at predev/prebuild)
src/content.config.ts content collection (compositeLoader: docsLoader + vault glob, junction-aware)
```

## Contributing

Issues and PRs welcome. The engine is intentionally content-agnostic — keep your notes in your own vault repo.

## License

[MIT License](./LICENSE): free to use, modify and redistribute, including in closed-source and commercial
projects, provided the copyright notice and the licence text are kept.
