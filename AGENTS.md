# Repository Agent Instructions (`hfawaz.github.io`)

This repository holds Hassan Ismail Fawaz's personal portfolio and technical blog, built with **Astro 7 + TypeScript** and deployed to GitHub Pages (`https://hfawaz.github.io/`) from `master`.

- **Published sources:** Astro builds static pages exclusively from `src/` and `public/`.
- **Internal docs:** Files under `docs/` are planning/reference material only and are never included in `dist/` or published.
- **Legacy files:** Older root files (`index.html`, `css/`, `js/`, etc.) are historical; preview and edit the Astro app under `src/`.

---

## Writing & Updating the vLLM Blog Series

Before drafting, revising, or reviewing **any** post in the vLLM Production Optimization series (Parts 1–6), read both files in `docs/vllm-blog-series/`:

1. [`docs/vllm-blog-series/writing-guidelines.md`](docs/vllm-blog-series/writing-guidelines.md) — **mandatory** editorial rules, reader-first progressive disclosure, prose/voice rules (no possessive `"our ..."` phrasing, no leaked internal filenames or MLflow IDs), sequential `Fig. N` / `Table N` numbering with clickable `#fig-N` / `#table-N` anchors, single-eye auto-playing looping animation standards (`0.00 px` height drift), pure-vector static SVG standards, citation/reference rules, sidebar conventions, and QA checklist.
2. [`docs/vllm-blog-series/plan.md`](docs/vllm-blog-series/plan.md) — 6-part editorial roadmap, publishing schedule, PR tracker, per-part outlines, and internal source-doc pointers in `hfawaz/vllm-benchmark`.

Key implementation files for blog posts:

- `src/content/blog/*.md` — Markdown blog posts (`hideLeadFigure: true` and `series` frontmatter supported in `src/content.config.ts`).
- `src/data/blog.ts` — series helpers and `SERIES_OUTLINES` (unmerged parts automatically render with `(coming soon)` and upgrade into clickable links once the corresponding post is added).
- `src/pages/blog/[slug].astro` — article template, sidebar (`ON THIS PAGE` → GitHub repo link → `Up Next`), bottom series nav, and build-time external link transform (`target="_blank" rel="noopener noreferrer"` for external `http(s)://` URLs; internal `/` and `#` links stay in the same tab).
- `src/scripts/` and `src/styles/vllm-charts.css` — zero-dependency animation/chart scripts and editorial styles reusing `--bg`, `--ink`, `--muted`, `--green`, `--line`, `--soft`.
- `public/figures/*.svg` — static figures must be **pure vector SVGs** with no embedded raster `<image>` tags (enforced by Playwright tests).

---

## Portfolio Content & CV Maintenance

| Area                                       | Primary Files                                                                       |
| ------------------------------------------ | ----------------------------------------------------------------------------------- |
| Role, contact, links, experience, projects | `src/data/profile.ts`                                                               |
| Publications & BibTeX download             | `references.bib`, `src/data/publications.ts`                                        |
| Homepage, About, Work pages                | `src/pages/index.astro`, `src/pages/about.astro`, `src/pages/work.astro`            |
| Teaching, awards, academic records         | `src/data/academic.json`                                                            |
| Global typography & layout                 | `src/styles/global.css`                                                             |
| CV source & public PDF                     | `latex/CV-4-Industry/hassan.tex`, `latex/CV-4-Industry/hassan.pdf`, `public/cv.pdf` |

- **Confidentiality:** Refer to the current Riyadh Forward Deployed AI Engineering Lead engagement as **Confidential** and its platform generically (e.g., **self-hosted enterprise LLM platform**). Do not reintroduce the organization name or external press links.
- **CV synchronization:** After editing `latex/CV-4-Industry/hassan.tex`, recompile `latex/CV-4-Industry/hassan.pdf` (with `pdflatex` + `biber`) and copy it to `public/cv.pdf`. The Playwright suite asserts byte-for-byte equality between both PDFs.

---

## Local Preview & Required Verification

Use Node.js 24 LTS (`.nvmrc`).

- **Local dev server:** `npm run dev` (or via Docker for external/LAN preview on port `3000`):
  ```bash
  docker run --rm --name hfawaz-blog-preview --user "$(id -u):$(id -g)" -e HOME=/tmp \
    -p 3000:3000 -v "$PWD:/site" -w /site node:24 \
    npx astro dev --host 0.0.0.0 --port 3000 --ignore-lock
  ```
- **Required checks before committing or updating a PR:**
  ```bash
  npm run format && npm run format:check
  npm run build
  npm test
  ```
  - `npm run build` runs `astro check && astro build` (must finish with `0` errors and `0` warnings).
  - `npm test` runs Playwright across desktop and mobile viewports, verifying zero console/page errors, zero horizontal overflow, zero `@axe-core/playwright` WCAG 2.1 AA violations, valid local links and `#anchors`, pure-vector SVGs, new-tab external blog links, CV PDF parity, and JavaScript-disabled navigation.
  - When adding or modifying blog animations, visually inspect rendered screenshots in headless Chromium and verify `0.00 px` container height drift across animation frames on both desktop and mobile.
