# Writing Guidelines & Methodology — vLLM Production Optimization Series

> **Internal editorial handbook (not published on `hfawaz.github.io`).** Every rule in this document was distilled from iterative review of Part 1 (`why-throughput-lies-diagnosing-vllm-goodput`). Follow this playbook when drafting, illustrating, and reviewing Parts 2–6 so the entire series reads with one coherent voice and visual standard.

---

## 1. Reader-First Philosophy & Progressive Disclosure

1. **Never assume prior LLM-serving expertise.**
   - Every new infrastructure or engine concept introduced in a post (e.g., continuous batching, KV cache, EP/TP/PP, Triton kernels, Mamba hybrid blocks, NIXL disaggregation, `llm-d` routing) must be explained step by step in plain language before analyzing benchmark numbers.
   - For concepts already covered in Part 1 (vLLM, prefill/decode, KV cache, throughput, TTFT, TPOT, goodput), link back to the relevant Part 1 section instead of repeating the full primer.
2. **Let experienced readers skip ahead inline—without bulky callout boxes.**
   - Place a concise skip link right inside the lead-in paragraph (e.g., _"If you are already comfortable with X, jump straight to [the results](#results)."_).
   - Do **not** add separate `"Reading guide:"` callout boxes.
3. **Ground every threshold and design choice in evidence.**
   - Whenever citing an SLO, latency threshold, or architectural assumption (such as `5 s` TTFT or `30 tok/s` streaming speed), justify it with primary research or industry sources rather than treating it as an arbitrary number.

---

## 2. Article Structure & Opening Flow

1. **Title & metadata:**
   - Keep titles crisp, specific, and free of repeated filler words (avoid patterns like _"Why X: Diagnosing Why Y"_).
   - Keep `hideLeadFigure: true` in frontmatter so the article opens directly with prose—not a static image wall.
   - Do **not** place a `← All posts` button at the top of blog articles.
   - List SEO tags cleanly in the explicit **`Keywords:`** row under the article subtitle/metadata (never as detached, wide-tracked uppercase pill strings like `VLLM · LLM INFERENCE · BENCHMARKING`).
2. **Opening hook → Fig. 1 (Hero Animation):**
   - Start immediately with 1–2 sharp opening paragraphs stating the central misconception or engineering problem and what the post proves.
   - Follow the opening directly with **Fig. 1**: a clean, auto-playing, looping animation that communicates the post's core thesis at a glance.
   - **LinkedIn-ready rule for Fig. 1:** Keep Fig. 1 visually minimal and self-explanatory—zero dense tables, zero dashboard jargon (never use filler words like _"dashboard"_), and clean metric labels so a screen recording or GIF of Fig. 1 can double directly as a LinkedIn announcement visual.
3. **Ending structure:**
   - Close with clear, actionable takeaways and a smooth bridge to the next part.
   - Explicitly mention that the benchmark code and reproduction configs are open source on GitHub (`hfawaz/vllm-benchmark`).
   - Always finish with a numbered **`References`** section (`## References`) listing every paper, documentation page, model card, and benchmark cited in the post.

---

## 3. Prose, Voice & What to Leave Out

1. **Avoid possessive `"our ..."` phrasing.**
   - Replace _"our vLLM"_, _"our prompts"_, _"our cluster"_, _"our baseline"_ with neutral, objective phrasing (_"the production vLLM deployment"_, _"production traffic"_, _"the benchmark cluster"_, _"the baseline configuration"_).
   - Run an explicit audit pass across the finished Markdown for `\bour\b` before opening or updating a PR.
2. **Never leak internal repository plumbing into prose.**
   - Never mention internal filenames (`data/data.csv`, `production.yaml`, `workload.py`), internal run labels (`A4`, `B4`, `E2f-bal` unless defined as clean human-readable labels in a table), or MLflow run IDs inside reader-facing prose.
   - Keep source file references strictly inside `docs/vllm-blog-series/plan.md`.
3. **Do not narrate graphs with dense number dumps.**
   - If a chart, animation, or table already shows the full breakdown, do **not** repeat 6–10 raw numbers and parenthetical fractions in a single paragraph.
   - State the behavioral takeaway and mechanism in prose, anchor it with the 1–3 numbers that matter most, and point the reader directly to the clickable figure or table link.
4. **Let visuals replace repetitive prose.**
   - Every time you add a clear animation or diagram, tighten the surrounding paragraphs so the text complements the visual instead of duplicating it sentence-for-sentence.
5. **Cut minor harness/bug tangents.**
   - Skip small benchmark-harness bugs (such as warmup script fixes) unless they teach a lasting production lesson. Focus prose on durable engineering insights.
6. **Numbering discipline.**
   - Only number items when the number is referenced or communicates sequence.
   - Use plain numbers (`1`, `2`, `Fig. 1`, `Table 1`)—never decorative zero-padded prefixes like `01 · Responsiveness` or `INTERACTIVE VISUALIZER 01`.

---

## 4. Visuals, Animations, Figures & Tables

### 4.1 Sequential Numbering & Clickable Cross-References

- **Every visual (both animations and static SVGs) is a numbered Figure (`Fig. 1`, `Fig. 2`, ...)** with an explicit HTML anchor (`id="fig-1"`, `id="fig-2"`, ...) and a concise, self-contained `<figcaption>`.
- **Every table is numbered (`Table 1`, `Table 2`, ...)** with an explicit anchor (`id="table-1"`), a `<caption>` or figure caption, and an explicit reference in the text—never leave floating unreferenced tables.
- **Every mention in prose must be clickable:** write `[Fig. 2](#fig-2)` and `[Table 1](#table-1)` so readers can jump directly to the referenced visual.

### 4.2 When to Animate vs. Static SVG vs. Prose

Choose the lightest medium that makes the concept click instantly:

| Medium                             | Use when...                                                                                              | Avoid when...                                                                              |
| ---------------------------------- | -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| **Auto-playing looping animation** | Time, concurrency, queuing, streaming stalls, routing spillover, or wave lockstep is the core mechanism. | The data is a static curve/comparison, or 2 sentences of prose already explain it clearly. |
| **Static pure-vector SVG**         | Comparing final metrics, dual-axis trends, scaling curves, latency ceilings, or bandwidth charts.        | Motion would merely decorate static bars without explaining _why_.                         |
| **Plain prose / small table**      | Edge-case mechanics (e.g., short prefix block-alignment eviction) or compact numeric summaries.          | Numbers pile up into an unreadable paragraph.                                              |

### 4.3 Animation Design Standards

1. **Simple auto-playing loops over complex interactive dashboards.**
   - Animations must start automatically, loop smoothly, and require zero clicks to understand. Do **not** build multi-tab "interactive visualizers" or label figures as dashboards.
2. **Single-eye readability.**
   - Never force the reader's eye to track two competing moving charts side by side simultaneously.
   - Prefer either **one unified chart/timeline** (e.g., sequential vs. continuous batching in a single Gantt view) or a **vertical stack** where a compact summary bar sits above the primary lanes.
3. **Uncluttered scope and honest labels.**
   - Show only what proves the point—strip out tangential hardware blocks (e.g., omit VRAM/Paged block diagrams when explaining continuous batching), unnecessary target lines, and noisy live status pills.
   - Specify exact metric units everywhere (e.g., `Throughput (in + out tok/s)` rather than ambiguous `Throughput`).
   - Use realistic traffic scale when illustrating workload distributions (e.g., a full 10-minute production window rather than a tiny sample).
   - Tune illustrative speeds so readers can actually feel the contrast without waiting awkwardly (e.g., `~2 tok/s` / `0.5 s/tok` clearly illustrates a severe SLO-violating streaming stall without freezing the animation for 2 seconds per word).
   - When displaying streaming event logs, stack the last two messages vertically so readers can follow transitions without losing context.
4. **Zero scroll-jump / zero layout-drift guarantee.**
   - Apply `overflow-anchor: none` to every `.anim-figure`.
   - Reserve fixed heights (and fixed widths for ticking clocks/counters) on any dynamic text boxes, stream previews, or event logs so the figure height stays locked at **`0.00 px` drift** across every frame on both desktop and mobile viewports.
   - Honor `@media (prefers-reduced-motion: reduce)` cleanly.

### 4.4 Static SVG & Table Standards

1. **Pure vector SVGs only:** Save static figures in `public/figures/<name>.svg`. Never embed raster `<image>` tags inside SVGs (CI verifies this automatically).
2. **Clear axes and color consistency:**
   - Every plot must have explicit X- and Y-axis labels with units.
   - On dual-axis charts, match each Y-axis label and tick color directly to its legend series color.
3. **De-crowded layouts:** Keep tables to the minimum columns needed to support the prose; wrap tables in accessible scrollable containers (`tabindex="0" role="region" aria-label="..."`) for mobile viewports.
4. **Typography:** Reuse the site's editorial tokens (`--bg`, `--ink`, `--muted`, `--green`, `--line`, `--soft`, Newsreader + DM Sans) and avoid wide detached uppercase letter-spacing on labels and tags.

---

## 5. Citations, References & External Links

1. **Cite primary, authoritative sources:**
   - **LLM fundamentals:** link to canonical intuition guides (e.g., Jay Alammar's _Illustrated Transformer_) when introducing Transformer/attention mechanics.
   - **Models:** link directly to the Hugging Face model card (e.g., `Qwen/Qwen3.6-35B-A3B-FP8`).
   - **vLLM concepts:** link directly to the exact official vLLM documentation section or official vLLM engineering blog post (e.g., chunked prefill docs, PagedAttention / KV-cache memory posts).
   - **Benchmark baselines:** when contrasting production traffic with standard benchmarks, link to real public benchmark studies/dashboards (e.g., the official vLLM benchmarking dashboard) rather than just a CLI reference page.
   - **Research papers:** cite primary papers for SLO perception bounds, PagedAttention, DistServe, etc.
2. **External links open in a new tab automatically:**
   - `src/pages/blog/[slug].astro` automatically applies `target="_blank" rel="noopener noreferrer"` to every external `http(s)://` link in blog articles and sidebars at build time, while keeping `#anchors` and internal `/...` routes in the same tab.

---

## 6. Series Navigation & Sidebar Conventions

1. **Sidebar structure (fixed across all series posts):**
   - `ON THIS PAGE` (`h2` table of contents, ending with `References`)
   - Subtle divider → GitHub icon + `hfawaz/vllm-benchmark ↗`
   - Subtle divider → `Up Next · Part N (coming soon)` + next part title (automatically becomes clickable once Part N is added to `src/content/blog/`)
   - Do **not** put a multi-part series index card in the sidebar.
2. **Upcoming label convention:**
   - Always use **`(coming soon)`**—never `(soon)` or `Upcoming`—in both the sidebar and the bottom series footer navigation.
3. **When publishing Part N:**
   - Add `src/content/blog/<slug>.md` with matching `series` frontmatter (`id: 'vllm-goodput-playbook'`, `part: N`, `total: 6`, `repoUrl`, `repoLabel`).
   - Update `docs/vllm-blog-series/plan.md` status and PR number.
   - Part `N-1`'s sidebar `Up Next` and footer `Next` slot will automatically become live links to Part `N` without editing Part `N-1`.

---

## 7. Authoring, Local Preview & PR Verification Checklist

Follow this loop for every post (Parts 2–6):

1. **Draft & illustrate** from the source track documentation in `/home/hassan/vllm-benchmark` while applying every rule in Sections 1–6 above.
2. **Audit prose before previewing:**
   - Zero possessive `"our ..."` phrasing.
   - Zero leaked internal filenames or MLflow IDs.
   - Every `Fig. N` and `Table N` exists, has a clickable `#fig-N` / `#table-N` reference in prose, and carries explicit units/axes.
   - Every concept, model, benchmark, and SLO claim is cited inline and listed in `## References`.
3. **Preview live on localhost via Docker (`node:24`):**
   ```bash
   docker run --rm --name hfawaz-blog-preview --user "$(id -u):$(id -g)" -e HOME=/tmp \
     -p 3000:3000 -v "$PWD:/site" -w /site node:24 \
     npx astro dev --host 0.0.0.0 --port 3000 --ignore-lock
   ```
   _(If frontmatter schema in `src/content.config.ts` changed, clear `.astro/data-store.json` and restart the container.)_
4. **Visually verify in headless Chromium:**
   - Inspect rendered desktop and mobile screenshots of the sidebar, every animation, and every static SVG.
   - Measure bounding-box height stability across animation frames to confirm **`0.00 px` height drift** (no scroll jumps).
5. **Run full automated verification:**
   - `npm run format && npm run format:check`
   - `npm run build` (`astro check && astro build` — must pass with `0` errors and `0` warnings)
   - `npm test` (full Playwright + `@axe-core/playwright` WCAG 2.1 AA suite — `0` errors, `0` overflow, `0` accessibility violations, pure-vector SVGs, all `#anchors` valid, external links opening in new tabs)
6. **Commit and push to the post's PR** against `master` (`gh pr create` / `git push`), confirm CI is green, and iterate on user review feedback before merging on the target publishing date.
