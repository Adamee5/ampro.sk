# AGENTS

Template for small business / portfolio websites: **Astro (static) + TypeScript 7 + Bun + Tailwind v4 + Decap CMS + Fancybox**, hosted on **Cloudflare Pages**, contact form e-mails through **Resend**, photos as **AVIF image sets in the repo** (compressed in the CMS, no image CDN). Out of the box it scores Lighthouse 100/100/100/100 on mobile and desktop – keep it that way.

## First thing in a new project

When this template is used for a new site (fresh clone, `Název firmy` / `example.cz` still in the content), **before anything else**:

1. Run the **`update-dependencies`** skill – bring every package, Bun, Node (LTS) and CI to the latest stable/LTS versions, then build.
2. Run the **`new-project`** skill – name, domain, brand, content, CMS repo, Cloudflare, Resend, icons.

Never start building pages on outdated dependencies.

## Skills

Project skills live in `.agents/skills/<name>/SKILL.md`. When a task matches a skill's description (front matter), read that `SKILL.md` first and follow it.

| Skill | Use when |
| --- | --- |
| `design-system` | **Any** change to markup, styles, content headings, a new page or component: tokens, type scale, colour meaning, patterns (strict, checked by `bun run design:check`) |
| `update-dependencies` | First run of a new project, or periodic upkeep: latest packages, Bun, Node LTS, CI |
| `new-project` | Turning the template into a client site (checklist end to end) |
| `performance-audit` | Core Web Vitals / Lighthouse performance; fonts; images; third parties |
| `accessibility-audit` | a11y (WCAG 2.2 AA): contrast, keyboard, focus, forms, motion, screen readers |
| `seo-audit` | Meta, structured data, sitemap, robots, share images, Search Console, indexing |
| `image-pipeline` | Anything about photos: CMS uploads, image sets, focus, bulk import |
| `decap-cms` | Collections, widgets, GitHub OAuth app, editors, editorial workflow |
| `resend-email` | Contact form, Resend domain, recipients, spam protection |
| `cloudflare-deploy` | Pages project, secrets, custom domain, DNS (incl. keeping e-mail at the old host), NSSET, apex redirect, DNSSEC |
| `site-migration` | Replacing an existing site (Webnode, WordPress, …): URLs, SEO, photos, e-mail, DNS |
| `i18n` | The site needs more than one language |
| `client-handoff` | Client guide (PDF), inviting editors, final checks |

## Fixed decisions (do not replace without the user asking)

- **Hosting: Cloudflare Pages** (Git integration, deploy on push to `main`). Functions in `functions/` for `/api/*`.
- **E-mail from the site: Resend** (EU region, the client's domain verified, sending only). Mailboxes stay where they are (MX untouched).
- **Images: our in-repo pipeline** – AVIF image sets in `public/gallery/`, compressed in the browser by the CMS (`public/admin/image-pipeline.js`) or by `bun run image-set`. No Cloudinary/imgix/WebP fallbacks.
- **CMS: Decap** with GitHub backend + editorial workflow, Czech UI, custom photo widgets.
- **Lightbox: Fancybox** (`@fancyapps/ui`), CSS loaded on demand.
- **Multilingual sites: an i18n library** (see the `i18n` skill), never hand-rolled string maps.
- Fonts self-hosted, critical CSS inlined, no render-blocking third parties.
- **Design: Variant B "Noc"** (approved by the client): dark theme by default, light behind the toggle, Space Grotesk + Inter, capsule header, rounded cards, colour by meaning. Rules: `design-system` skill.

## Tech stack

| Area | Library / service | Where |
| --- | --- | --- |
| Framework | Astro (static output, `trailingSlash: "always"`, `inlineStylesheets: "always"`) | `astro.config.ts`, `src/` |
| Runtime / package manager | Bun (`packageManager` in `package.json`) – also runs the TypeScript scripts in `scripts/` directly | `bun install`, `bun run …`, `bun scripts/<name>.ts` |
| Node.js | LTS, for tools that require it (Astro CLI, CI setup) | `.node-version`, `engines`, CI |
| Language | TypeScript 7 (`typescript-7`, native `tsc`) for `.ts`; TypeScript 6 kept only for `@astrojs/check` until its API supports 7 | `bun run typecheck` |
| Styling | Tailwind CSS v4 via `@tailwindcss/cli`; design tokens + 8-step type scale | `public/styles/tailwind.source.css` → `tailwind.css` (generated, committed) |
| Design check | Type scale, no `font-size` outside tokens, no full stop after headings, contrast ≥ 4.5:1 in both themes | `scripts/design-check.ts` (`bun run design:check`, part of `verify`) |
| Fonts | Space Grotesk (headings) + Inter (text), Fontsource variable fonts subset by `subset-font` | `scripts/fonts.ts` → `public/fonts/` |
| Variants | `tailwind-variants` + `tailwind-merge` | `src/components/ui/Button.astro` |
| Lightbox | Fancybox `@fancyapps/ui` | `src/pages/projekty.astro` |
| Images | AVIF image sets, widths 400/800/1200/1800/2400, never upscaled; tiles ≤ 800 px, lightbox ≥ 1200 px, `sizes="auto"` for lazy images, focus point → `object-position` | `src/lib/image-set.ts`, `src/components/ui/ResponsiveImage.astro`, `scripts/image-set.ts`, `public/admin/image-*.js` |
| CMS | Decap CMS (unpkg) + `decap-server` locally; driver.js tours | `public/admin/` |
| CMS auth | GitHub OAuth app via Pages Functions; `_middleware.ts` ignores service-worker navigation-preload requests (else the one-time OAuth code is exchanged twice) | `functions/api/auth.ts`, `callback.ts`, `_middleware.ts` |
| Contact form | Resend via `/api/inquiry` (JSON from script, 303 redirect without JS, honeypot + time + link checks, confirmation e-mail) | `functions/api/inquiry.ts`, `src/pages/kontakt.astro` |
| Content | JSON in git, composed by `src/data/site.ts` | `src/data/content/**/*.json` |
| Rich text | `marked` (project descriptions from the CMS) | `src/lib/markdown.ts` |
| SEO | Meta/OG/Twitter, JSON-LD graph, sitemap with images, robots, share images rendered by sharp | `src/layouts/BaseLayout.astro`, `src/lib/structured-data.ts`, `src/pages/sitemap.xml.ts`, `src/lib/og-image.ts` |
| AI agents | `llms.txt`, `/agent/site.json` | `src/pages/llms.txt.ts`, `src/lib/site-data.ts` |
| Analytics | Google Tag Manager, only when `settings.json → analytics.gtmId` is set; loaded on idle/first interaction | `BaseLayout.astro` |
| PWA | Manifest + service worker + offline page | `public/manifest.webmanifest`, `public/sw.js`, `src/pages/offline.astro` |
| UI icons | [Heroicons](https://heroicons.com) (`heroicons` package, MIT, by Tailwind Labs) inlined at build – `<Icon name="…">`, no JS | `src/components/ui/Icon.astro` |
| App icons | Favicon/PWA set generated from `public/images/logo.svg` | `bun run icons` |
| CI | GitHub Actions build check only (Cloudflare deploys) | `.github/workflows/build.yml` |

## Structure

```
functions/api/        auth.ts, callback.ts (CMS login), inquiry.ts (contact form → Resend)
public/admin/         Decap CMS: config.yml, photo pipeline, widgets, tours, publish status, vendor/ (AVIF encoder, resize, smartcrop)
public/gallery/       image sets: web/ (site photos), projekty/<slug>/ (project galleries)
public/fonts/         Space Grotesk + Inter woff2 (Latin + Latin Extended-A, from `bun run fonts`) + licences
public/images/        logo.svg (white art), favicons/ (generated)
public/styles/        tailwind.source.css (tokens), global.css, tailwind.css (generated)
scripts/              image-set.ts, generate-icons.ts, placeholders.ts, fonts.ts, design-check.ts
src/data/             site.ts + content/ (settings, home, projects page, contact, projects/<slug>.json)
src/lib/              image-set, gallery, images (hero preload), markdown, navigation, og-image, structured-data, site-data
src/components/       SiteHeader, TabBar, SiteFooter, HeroSection, ServiceSplit, ShowroomBand, PageHero, SectionIntro, CtaBand, FaqSection, InquiryForm, … ui/, icons/
src/pages/            index, projekty, kontakt, 404, offline, sitemap.xml, llms.txt, build.json, og/[slug].jpg, agent/site.json
```

## Design system

**Binding rule: every change to the UI follows the `design-system` skill strictly** – read `.agents/skills/design-system/SKILL.md` before touching markup, styles or content headings, use only its tokens, type steps and patterns, and add anything missing there first (token file + skill), never as a one-off in a component. `bun run verify` fails on a violation (`scripts/design-check.ts`); do not weaken or bypass the check to make a change pass.

- **Tokens** live only in `public/styles/tailwind.source.css` (`@theme static` = dark "Noc" default, `[data-theme="light"]` = light). Components use utilities (`bg-surface`, `text-muted`, `rounded-3xl`, …); `global.css` holds layout patterns (bands, calculator, reveal, glass) with `var()` only.
- **Type scale**: only `text-micro`, `text-small`, `text-body`, `text-lead`, `text-h3`, `text-h2`, `text-h1`, `text-display` (Tailwind's default `text-xs…9xl` is off). No `font-size` or `text-[…]` outside the token file. Headings never end with a full stop.
- **Fonts**: `--font-heading` Space Grotesk (h1–h3, legends, prices), `--font-sans` Inter (text); self-hosted, made by `bun run fonts`, metric fallbacks in `BaseLayout`.
- **Colour = meaning**: blue `primary` = Projekcia, green `energy` = Energetika, orange `burn` = Koľko spáli / prekúrim, everything else neutral. `data-tone="projekcia|energetika|burn|neutral"` colours a block (`--tone`, `--tone-deep`, `--on-tone`, …). A service colour fills a button only for that service's own action. Text contrast ≥ 4.5:1 in both themes (checked).
- **Patterns**: capsule `SiteHeader`, `PageHero` panel in the page tone, `.band` sections (alternate surface automatically) each opening with `SectionIntro` (eyebrow, H2, lead), `CtaBand` at the end, floating `TabBar` on phones.
- **Z-index**: `--z-base/sticky/header/overlay/modal`; Tailwind v4 has no `z-*` mapping → `z-[var(--z-modal)]`.
- Theme: `BaseLayout` sets `data-theme="dark"` unless the visitor chose light (`ThemeToggle`, persisted); `@custom-variant dark` hooks `dark:` to the attribute.
- Scoped component styles are unlayered and beat Tailwind utilities: a `display` that responsive `hidden`/`lg:flex` classes must override goes into `@layer components { … }`.
- Glass header: `.glass` in `global.css` puts the blur on `::before`, so it does not become a containing block for fixed elements.

## Components

- `BaseLayout.astro` – head (meta, OG, Twitter, canonical, hreflang, JSON-LD), **inlined critical CSS** (`@font-face` + fallback faces + `tailwind.css` + `global.css` in one `<style>`), LCP preload, theme init (dark default), deferred GTM with consent, skip link, SW registration.
- `SiteHeader.astro` – sticky capsule: wordmark, page name in its tone (phone), service pills with "+ cena", Showroom/Referencie/Stretnutie, "Viac" (sheet), theme toggle, CTA "Nezáväzný dopyt". Floats over the home hero.
- `TabBar.astro` – floating bottom bar below `md` (Projekcia, Energetika, Kontakt, Viac) and the "Viac" sheet with every page – native **Popover API**, one inline line closes it on link tap.
- `HeroSection.astro` (home) – full-bleed image set (LCP, `priority`), ink shade, `text-display` H1 with gradient service words, one sentence, "Zistiť viac" + "Showroom". `ServiceSplit.astro` – blue/green halves linking to the calculators. `BuildingCard.astro` – Sídlo firmy. `ShowroomBand.astro` – CSS parallax band.
- `PageHero.astro` – top panel of every subpage. `SectionIntro.astro` – eyebrow + H2 + lead for every band. `CtaBand.astro` – closing band.
- `FaqSection.astro` – native `<details name>` accordion band; also the FAQPage schema.
- `ServiceShowcase.astro` – bands before the calculators (samples, what you get, steps). `InquiryForm.astro` – inquiry band (Resend). `ConsumptionEstimator.astro` – "Koľko spáli váš dom?" (burn tone). `PriceDock.astro` – price bar on phones.
- `ProjectSection.astro` – one project band: title, subtitle, Markdown text, gallery (tiles ≤ 800 px with focus crop, Fancybox srcset ≥ 1200 px, 400 px thumbs).
- `ui/Button.astro` (pill; variants `primary`, `secondary`, `outline`, `outline-on-dark`, `ghost`, `hero-primary`, `hero-outline`; tailwind-merge knows the type steps), `ui/ResponsiveImage.astro`, `ui/Icon.astro` – Heroicons (`variant`: outline, solid, mini, micro; `label` makes it meaningful, else `aria-hidden`); brand logos (Facebook, Instagram) stay in `src/components/icons/`.
## Data layer

Content is edited in Decap CMS and stored as JSON; `src/data/site.ts` composes it into one typed `site` object – components never import JSON directly.

- `settings.json` – name, tagline, description, `language`, keywords, social, `company` (legal name, IČO, address, geo, opening hours, contacts, map embed), `analytics.gtmId`, `googleSiteVerification`.
- `home.json` – `seo`, `hero`, `split` (Projekcia / Energetika halves), `seat` (Sídlo firmy), `showroom` (band), `faq`; older sections (`doors`, `axes`, `process`, …) still feed other pages or wait for reuse.
- `projects.json` – projects page intro + `seo`.
- `contact.json` – intro, `form` (`recipients`, `topics`, success texts, confirmation e-mail), `seo`.
- `projects/<slug>.json` – CMS folder collection: `order`, `slug`, `title`, `subtitle`, `text` (Markdown), `images: [{ src, alt, hidden, focus }]` (`src` = image-set base path).

`site.nav` stays in code (`src/data/site.ts`). Adding a page: content JSON + CMS file entry + page + nav + `ogPages()` + sitemap images if any.

## Conventions

- Copy lives in content JSON (CMS), never hardcoded in templates (UI micro-copy like form labels excepted).
- Images: `<ResponsiveImage>` with an image-set path, fixed width/height, `max` for small boxes; only the LCP image gets `priority` (+ preload via `heroPreload()`).
- Cards that are not links get **no hover effect** (no lift, no zoom) – it suggests a click.
- **As little JavaScript as possible.** Prefer HTML/CSS platform features: `<details>`, Popover API, `<dialog>`, `:has()`, `:user-invalid`, `@starting-style`, scroll-driven animations, native form posts. JS only where the platform can't (persisting the theme, Fancybox, form enhancement), inline and small, loaded late; every feature must work or degrade gracefully without it. Icons are build-time SVG, never an icon font or JS library.
- All CTAs that ask for an inquiry link to `/kontakt/#poptavka`; nav "Kontakt" goes to the page top.
- Anchors clear the sticky header through `scroll-padding-block-start` on `html` – no per-element `scroll-margin`.
- Scroll reveals are CSS-only (`data-reveal`, `animation-timeline: view()`), stagger with `--reveal-i`.
- Component `<style>` only for what Tailwind can't express (layered gradients with `color-mix()`, keyframes, compound selectors).
- Never use the `hidden` attribute for something CSS must show later: Tailwind preflight hides `[hidden]` with a layered `!important` no unlayered rule beats.
- Agents (llms.txt, site.json) are read-only; nothing may submit the form for a visitor.
- **TypeScript everywhere** (`.ts`, `astro.config.ts`, `scripts/*.ts` run by Bun – no build step, no `.mjs`). Only type syntax a runtime can strip (`erasableSyntaxOnly`: no `enum`/`namespace`). Plain JavaScript only in `public/` (served to the browser as-is: `public/admin/*.js`, `public/sw.js`).
- After editing `public/admin/*.js`, bump `?v=` in `public/admin/index.html`.
- Commit messages: Conventional Commits in English. Client-facing text: the client's language (Czech by default).

## UX rules

- Dark theme by default on the first visit (brand look), light behind the toggle; both themes keep ≥ 4.5:1 text contrast.
- Tap targets ≥ 44 px (`min-h-11`); focus ring `focus-visible` with `primary`.
- Respect `prefers-reduced-motion` (global override in `global.css`, hero zoom, reveals).
- Mobile-first: full-width CTAs below `sm`.
- Forms: native validation styled with `:user-valid` / `:user-invalid`, inline hints via `:has()`, related fields in one row through CSS subgrid so an error message never misaligns the pair.

## Performance budget

Lighthouse 100 in all four categories on every page, mobile and desktop; LCP < 2 s (mobile, simulated), TBT 0 ms, CLS ≤ 0.01. Details and the fixes that got there: `performance-audit` skill.

## Build & dev

- `bun run dev` – Tailwind watcher + Astro dev server (http://localhost:4321)
- `bun run cms:local` – local Decap backend; edit at `http://localhost:4321/admin/` (writes files directly)
- `bun run build` – minify CSS → `astro check` → TypeScript 7 `tsc --noEmit` → `astro build`
- `bun run verify` – `design:check` + `build`; run before every commit (CI runs it too)
- `bun run design:check` – design-system rules (type scale, font sizes, headings, contrast)
- `bun run fonts` – rebuild `public/fonts/` from the Fontsource packages
- `bun run preview` – serve `dist/`
- `bun run image-set <file-or-url> /gallery/<group>/<name>` – make an image set, prints `{ src, focus, … }`
- `bun run icons` – favicon/PWA icons from `public/images/logo.svg`
- `bun run placeholders` – regenerate the template's placeholder photos
- `public/styles/tailwind.css` is generated but committed – regenerate, never edit.
