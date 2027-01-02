# vLLM Production Optimization Blog Series — Editorial Plan & PR Tracker

> **Internal planning document (not published on `hfawaz.github.io`).** Astro builds static pages only from `src/pages/`, `src/content/blog/`, and `public/`, so files under `docs/` are never included in `dist/` or deployed to GitHub Pages.
>
> **Companion guide:** Read [`writing-guidelines.md`](./writing-guidelines.md) before drafting, revising, or reviewing any post in this series. It captures the editorial voice, structural rules, animation/visual standards, citation rules, and verification checklist established during Part 1.

- **Working Series Title:** _From 5% to 70% Goodput: An Empirical Playbook for Optimizing vLLM in Production_
- **Source Study & Code:** [`hfawaz/vllm-benchmark`](https://github.com/hfawaz/vllm-benchmark) (`docs/qwen3-6-goodput/`)
- **Workflow:** One PR per blog post targeting `master` (Part 1 lives alongside these series docs in PR #11), merged manually on each post's publishing date.
- **Launch Date:** Monday, `2027-01-04` (weekly Mondays by default; Mon/Thu cadence kept as an alternative below).
- **Visual Style:** Clean, single-eye auto-playing looping animations and pure-vector static SVGs styled in the site's editorial palette (`#f7f7f2` paper, `#285542` forest green, `#25352e` ink, Newsreader + DM Sans), honoring `prefers-reduced-motion`, maintaining `0.00 px` layout drift while animating, and passing `@axe-core/playwright` WCAG 2.1 AA checks.

---

## Publishing Schedule & PR Tracker

| Part  | Target Date (Weekly Mon) | Alt. Date (Mon/Thu) | Proposed Slug                                          |  Status   | PR  |
| :---: | :----------------------: | :-----------------: | ------------------------------------------------------ | :-------: | :-: |
| **1** |       `2027-01-04`       |    `2027-01-04`     | `why-throughput-lies-diagnosing-vllm-goodput`          | Published | #11 |
| **2** |       `2027-01-11`       |    `2027-01-07`     | `tuning-vllm-single-node-upgrade-vs-triton-kernels`    |   In PR   | #12 |
| **3** |       `2027-01-18`       |    `2027-01-11`     | `scaling-vllm-pcie-gpus-pp-tp-vs-native-dp`            |  Planned  |  —  |
| **4** |       `2027-01-25`       |    `2027-01-14`     | `disaggregated-prefill-decode-pcie-gpus-reality-check` |  Planned  |  —  |
| **5** |       `2027-02-01`       |    `2027-01-18`     | `soft-context-length-routing-llm-d-vllm`               |  Planned  |  —  |
| **6** |       `2027-02-08`       |    `2027-01-21`     | `vllm-production-waterfall-soak-testing-playbook`      |  Planned  |  —  |

---

## Detailed Post Outlines

### Part 1 — Measurement, Traffic Patterns & Diagnosis _(In PR #11)_

- **Headline:** _Why Throughput Lies: Diagnosing a 5% Goodput Collapse in Production vLLM_
- **Target Date:** `2027-01-04` (Mon)
- **Core Lesson:** Aggregate `tok/s` hides terrible user experience; optimize **joint SLO goodput** (`TTFT <= 5,000 ms` and `TPOT <= 33.33 ms` / `>= 30 tok/s`) under realistic bimodal, bursty production traffic.
- **Structure & Key Content:**
  - Opens directly with the hook prose (`hideLeadFigure: true`) followed immediately by a clean, LinkedIn-ready hero animation (**Fig. 1**).
  - **Building Blocks of LLM Serving** (skippable via inline anchor link for experienced readers): plain-language introduction to vLLM & continuous batching (**Fig. 2**), prefill vs. decode & KV cache / prefix caching, and Throughput, TTFT, TPOT & Goodput—with research citations justifying the `5 s` TTFT and `30 tok/s` SLOs and a pointer to Jay Alammar's _Illustrated Transformer_.
  - **Baseline collapse on `Qwen3.6-35B-A3B-FP8` (`2× NVIDIA L4`, `vLLM 0.21.0`):** `52.0%` goodput @ `0.025 RPS`, `41.0%` @ `0.05 RPS`, collapsing to **`5.0%` @ `0.10 RPS`** (`7/100` timeouts) even while aggregate throughput climbs 3.2× from `865` to `2,740 tok/s` (**Fig. 3** + **Table 1**).
  - **Real production traffic shape:** Contrasted with standard uniform benchmarks (citing official vLLM benchmark dashboard examples). Real traffic is sharply bimodal and bursty (`0.552 RPS`, `burstiness = 0.6`), with short prompts driving output generation and a long tail carrying the vast majority of input tokens (**Fig. 4**).
  - **Four compounding bottlenecks:**
    1. **KV-cache starvation** (`2.62 GiB/GPU`, `1.02×` concurrency at `262k`), citing vLLM's PagedAttention blog.
    2. **Chunked-prefill streaming stalls** (`1.0–1.6 s` freezes mid-sentence when a long prompt shares the GPU with active decode users, **Fig. 5**).
    3. **Near-zero prefix-cache reuse** (`0.0–0.3%` hit rate vs. production traffic potential), explained concisely in prose without unnecessary animations.
    4. **Hardware prefill physics ceiling:** `~22k` uncached tokens in `5 s` on `2× L4` (~35% of production prompts exceed this uncached ceiling, **Fig. 6**).
  - **Measurement discipline:** Two-stage benchmark loop, prefix-caching hygiene, distinct seeds across concurrency cells, and the **iso-GPU comparison rule**, plus explicit mention of the public GitHub repository (`hfawaz/vllm-benchmark`) and a numbered **References** section.
- **Figures & Tables (implemented in PR #11):**
  - **Fig. 1 (Looping Animation, Hero):** Single-eye stacked `Throughput (in + out tok/s)` bar above 5-user `Goodput` lanes (clean, LinkedIn-ready).
  - **Fig. 2 (Looping Animation):** Unified timeline comparing sequential serving vs. vLLM continuous batching.
  - **Fig. 3 (Static Vector SVG):** Dual-axis `Throughput (tok/s)` vs. `Goodput (%)` across arrival rates with color-matched Y-axes (`public/figures/vllm-part1-goodput.svg`).
  - **Fig. 4 (Looping Animation):** 10-minute production traffic window showing bursty arrivals and bimodal prompt lengths with explicit X/Y axis labels.
  - **Fig. 5 (Looping Animation):** Quiet GPU (`82 tok/s`) vs. Shared GPU (`~2 tok/s` / `0.5 s/tok` illustrative stall) with a 2-line stacked vertical event log.
  - **Fig. 6 (Static Vector SVG):** Prompt-length survival curve vs. the `~22k`-token 5 s uncached L4 prefill wall (`public/figures/vllm-part1-prefill-wall.svg`).
  - **Table 1:** Baseline metrics across `0.025`, `0.05`, and `0.10 RPS` (referenced directly in prose).
- **Source Docs (internal authoring reference only — never name these files in blog prose):** `docs/qwen3-6-goodput/baseline-diagnosis.md`, `docs/qwen3-6-goodput/methodology-and-mlflow.md`, `production.yaml`, `workload.py`.

---

### Part 2 — Single-Node Tuning & Engine Upgrades (Tracks A & B)

- **Headline:** _Tuning vLLM on a Single Node: Why Upgrading the Engine Beat Hand-Tuned Triton Kernels_
- **Target Date:** `2027-01-11` (Mon) _(Alt: `2027-01-07`)_
- **Core Lesson:** Micro-optimizing GPU kernels rarely moves production goodput when PCIe collectives, KV capacity, and hybrid prefix-cache granularity dominate.
- **Key Content & Numbers:**
  - Brief bridge from Part 1 (linking back for basics) + plain-language definitions of Tensor Parallelism (`TP`), Expert Parallelism (`EP`), Triton kernels, and hybrid Mamba/attention KV blocks (with an inline skip link).
  - **Myth busted #1 (Expert Parallelism on PCIe):** Disabling EP (pure `TP=2`) lifted goodput **`+4–6 pp`** (`52% → 56%` @ `0.025 RPS`, `41% → 47%` @ `0.05 RPS`) and cut P95 TPOT up to **`-52%`**.
  - **Myth busted #2 (custom Triton autotuning):** Tuning L4 FP8/MoE kernels sped up raw kernels `1.01–2.59×` and solo decode `-9–10%` (`94.3 tok/s`), yet delivered **zero goodput gain** (`43–45%` vs. `47%`) plus JIT-compile variance.
  - **The `v0.21.0 → v0.36.0` upgrade pitfalls:** Default `v0.36.0` crashed `262k` startup (`enable_extensible_kv_cache=True`) and regressed `-5 pp` (`47% → 42%`) until disabling extensible KV cache and breakable CUDA graphs.
  - **The three unlocks:** Native `32 GiB` CPU KV offload (`1.66M` CPU tokens, `0` crashes), sub-block Mamba prefix matching (`prefix-match-unit: 64` + shared prefix checkpoints breaking the `1,088`-token floor → **`34–79×` higher cache hits**, `5.5–10.2%`), and `FLASHINFER` fitting at `262k` (`10.40 ms` / `96.2 tok/s` decode) + fused QK-norm/RoPE.
  - **Operational gotchas:** vLLM `--config` YAML boolean handling (`<flag>: null` + `no-<flag>: true`) and CPU offload cache persistence across `/reset_prefix_cache`.
- **Planned Visuals (following `writing-guidelines.md`):**
  - **Fig. 1 (Looping Animation, Hero, LinkedIn-ready):** Single-eye comparison showing faster Triton kernels moving solo decode speed while goodput stays flat vs. engine upgrade + CPU KV offload lifting goodput cleanly.
  - **Fig. 2 (Looping Animation):** Hybrid Mamba prefix-cache granularity & CPU KV offload (`1,056`-token block floor / GPU-only eviction vs. `64`-token sub-block matching + `32 GiB` CPU spillover).
  - **Fig. 3 (Static Vector SVG):** Solo decode speed (`tok/s`) vs. production goodput (`%`) scatter illustrating why kernel micro-tuning missed the bottleneck.
  - **Fig. 4 (Static Vector SVG):** Clean Track A → Track B progression chart (Goodput & prefix-cache hit rate across milestones) + captioned **Table 1** scorecard.
- **Source Docs (internal reference):** `docs/qwen3-6-goodput/results/track-a/results.md`, `docs/qwen3-6-goodput/results/track-b/results.md`.

---

### Part 3 — Multi-GPU Parallelism Traps on PCIe (Tracks C & D)

- **Headline:** _Scaling vLLM Across PCIe GPUs: Why `TP=4`, `TP=8`, and Native Data Parallelism All Failed_
- **Target Date:** `2027-01-18` (Mon) _(Alt: `2027-01-11`)_
- **Core Lesson:** PCIe interconnect topology (`PHB`, dual-NUMA `SYS`), KV head count, and block-FP8 geometry dictate scaling—default parallelism flags can cut goodput in half at identical GPU cost.
- **Key Content & Numbers:**
  - Plain-language primer on `TP`, `PP`, native `DP` vs. independent replicas, and PCIe vs. NVLink interconnects (with inline skip link).
  - **Why naive `TP=4` collapsed (`30.0%` @ `0.10 RPS`, `-17 pp` behind `2× [2× L4]` `47.0%`):** vLLM disables custom P2P all-reduce above 2 PCIe GPUs (`PYNCCL` fallback) and duplicates `num_key_value_heads=2`.
  - **`PP=2, TP=2` breakthrough:** Retains 2-GPU P2P all-reduce, nearly doubles GPU KV cache (`1.20M → 2.28M` tokens, `8.70×` @ `262k`), cuts `32k` TTFT **`-35%`** (`5.44 → 3.53 s`), lifts `32k-c4` throughput **`+50%`** (`8,470 tok/s`), and flips `long-prefill-token-threshold: 4096` from a `-3 pp` loser on `2× L4` to a **`+3 pp` winner** (`41% → 44%`).
  - **Why `TP=8` fails structurally** (`512 / 8 = 64 < FP8 block_k = 128`), and why **`2× [4× L4 PP=2, TP=2]` (`68.0%`)** beat **`1× [8× L4 PP=4, TP=2]` (`59.0%`)** and **`4× [2× L4]` (`58.0%`)** at equal 8-L4 compute.
  - **Why vLLM-native `--data-parallel-size > 1` collapsed (`20%–36%`, `-32 to -46 pp` below K8s replicas):** MoE DP enforces lockstep waves + cross-NUMA collectives, freezing peer ranks for **`850–1,528 ms` P99 ITL**.
  - **MTP speculative decoding reality check:** `70.1%` acceptance rate (`2.40` mean accepted length) looked strong solo, yet regressed mixed-batch goodput (`44% → 40%`).
- **Planned Visuals (following `writing-guidelines.md`):**
  - **Fig. 1 (Looping Animation, Hero, LinkedIn-ready):** Same 8 PCIe GPUs, drastically different goodput—showing lockstep native DP stalling every rank vs. independent `PP=2, TP=2` replicas streaming smoothly.
  - **Fig. 2 (Looping Animation):** Lockstep MoE Data Parallelism wave stall (one slow long prompt freezing sibling DP ranks) vs. independent Kubernetes replicas.
  - **Fig. 3 (Static Vector SVG):** Prompt-length TTFT scaling curves (`1k → 128k`) across `2× L4`, `4× L4 TP=4`, `4× L4 PP=2/TP=2`, and `8× L4 PP=4/TP=2` against the `5 s` SLO line.
  - **Fig. 4 (Static Vector SVG):** Iso-GPU `4× L4` and `8× L4` goodput comparison bar chart + captioned **Table 1**.
- **Source Docs (internal reference):** `docs/qwen3-6-goodput/results/track-c/results.md`, `docs/qwen3-6-goodput/results/track-d/results.md`.

---

### Part 4 — Disaggregated Prefill/Decode Reality Check (Track E)

- **Headline:** _Disaggregated Prefill/Decode on Commodity PCIe GPUs: Great Decode Isolation, Wrong Interconnect_
- **Target Date:** `2027-01-25` (Mon) _(Alt: `2027-01-14`)_
- **Core Lesson:** Disaggregated P/D works technically on hybrid Mamba/attention models and delivers impressive decode isolation, but loses on joint goodput without RDMA or NVLink transfer bandwidth.
- **Key Content & Numbers:**
  - Plain-language intro to Prefill/Decode (P/D) disaggregation and KV-cache transfer handoffs (citing DistServe and NIXL).
  - Full compatibility proof at `262k` with `MultiConnector` (`NixlConnector` + `32 GiB` CPU offload) + `llm-d` `routing-proxy`, including heterogeneous `PP=2, TP=2` prefill → `TP=2, PP=1` decode.
  - **What succeeded:** Heterogeneous P/D achieved **`32.5 ms` P99 ITL** (beating colocated `34.9 ms`) and `2.5–3.8×` better mean TPOT (`17.2 ms` vs. `43.7 ms`), with `7,968 tok/s` @ `0.25 RPS`.
  - **Why it still lost:** Best P/D (`3P+1D`) reached **`62.0%` @ `0.10 RPS`** (`-6 pp` vs. colocated `68.0%`) and **`17.0%` @ `0.25 RPS`** (`-19 pp` vs. colocated `36.0%`).
  - **Forensic root cause (not VPC bandwidth):** Same-node `veth` TCP (`73.3 MB/s`) matched cross-node (`72.8 MB/s`); even single-pod `cuda_ipc` topped out at **`283–462 MB/s`** — still **`23×` slower** than CPU KV offload (`6.49 GB/s`).
  - **Clear rule of thumb:** Revisit P/D on InfiniBand/RoCE RDMA or NVLink; keep colocated serving + smart routing on PCIe/Ethernet.
- **Planned Visuals (following `writing-guidelines.md`):**
  - **Fig. 1 (Looping Animation, Hero, LinkedIn-ready):** Request lifecycle comparing fast decode isolation against the slow Ethernet/PCIe KV-cache handoff bottleneck delaying first token delivery.
  - **Fig. 2 (Static Vector SVG):** Goodput (`%`) vs. P99 ITL (`ms`) scatter on `8× L4` contrasting decode isolation against joint goodput.
  - **Fig. 3 (Static Vector SVG):** Log-scale KV transfer bandwidth reality chart (`73 MB/s` TCP → `283 MB/s` `cuda_ipc` vs. `6.49 GB/s` CPU offload vs. RDMA/NVLink) + captioned **Table 1**.
- **Source Docs (internal reference):** `docs/qwen3-6-goodput/results/track-e/results.md`.

---

### Part 5 — Smart Routing & Soft Context-Length Tiering (Track F)

- **Headline:** _The Biggest Win Wasn't Inside vLLM: Soft Context-Length Routing with `llm-d`_
- **Target Date:** `2027-02-01` (Mon) _(Alt: `2027-01-18`)_
- **Core Lesson:** On PCIe clusters, disaggregate **by prompt length** at the Gateway layer instead of disaggregating prefill from decode—and keep spillover soft.
- **Key Content & Numbers:**
  - Plain-language intro to inference-aware routing (`llm-d`, prefix-cache scoring, queue scoring, and hard vs. soft prompt-length tiering).
  - **Uniform prefix + load routing (`prefix:3, queue:2`):** Doubled GPU prefix-cache hits (`3.56% → 8.49%` @ `0.10`, `6.23% → 13.09%` @ `0.25`) and lifted `0.25 RPS` TTFT pass `+12 pp`; over-weighting queue depth (`queue:4`) oscillated and regressed (`32%` vs. `38%`).
  - **Heterogeneous tiering at identical `8× L4` compute:** `2× [2× L4 PP=1]` short tier (`0–32k`) + `1× [4× L4 PP=2, TP=2]` long tier (`32k+`). Why `2× 2L4` beat `1× 4L4` for short prompts (`11.4 ms` vs. `14.2 ms` decode + 2-pod isolation).
  - **Soft (`enableFiltering: false`) vs. Hard tiering:** Letting idle short pods absorb overflow (`~355k` spilled tokens @ `0.25 RPS`) kept `SHORT <= 32k` at **`94.3%` (`0.10`) / `88.6%` (`0.25`)** while slashing mean TTFT **`-43.6%`** (`16.19 → 9.13 s`), P95 ITL **`-63.8%`** (`107.7 → 39.0 ms`), and lifting throughput **`+9.3%`** (`6,691 → 7,312 tok/s`).
  - **Study records:** **`70.0%` @ `0.10 RPS`** (`718 ms` med TTFT) and **`62.0%` @ `0.25 RPS` (`+26.0 pp` over colocated round-robin `36.0%`)**.
- **Planned Visuals (following `writing-guidelines.md`):**
  - **Fig. 1 (Looping Animation, Hero, LinkedIn-ready):** Single-eye traffic flow showing long prompts clogging round-robin pods vs. soft context-length routing isolating short prompts on fast `2× L4` pods while letting idle capacity absorb bursts.
  - **Fig. 2 (Looping Animation):** Hard tiering (long-pod queue piling up while short pods sit idle) vs. Soft spillover (overflow smoothly draining across idle short pods).
  - **Fig. 3 (Static Vector SVG):** Tiered goodput jump (`SHORT <= 32k` vs. `LONG > 32k`) across Round-Robin, Prefix-Aware, Hard Tiering, and Soft Tiering at `0.10` and `0.25 RPS` + captioned **Table 1**.
- **Source Docs (internal reference):** `docs/qwen3-6-goodput/results/track-f/results.md`.

---

### Part 6 — End-to-End Waterfall, 30-Min Soak & The Physics Ceiling (Track G)

- **Headline:** _2.7× Goodput on the Same GPUs: End-to-End Production Waterfall, Soak Testing, and Knowing When to Stop Tuning_
- **Target Date:** `2027-02-08` (Mon) _(Alt: `2027-01-21`)_
- **Core Lesson:** Measure the stacked waterfall under full duration-based production traffic, run long soaks to expose slow saturation, scale only the bottleneck tier, and know when software optimization hits hardware physics.
- **Key Content & Numbers:**
  - **Apples-to-apples `8× L4` waterfall at full L4 production load (`0.331 RPS`, 10-minute window):**
    - Baseline (`v0.21.0`, `EP=true`, round-robin): **`20.6%`** (`29.5 s` med TTFT, `2` fails)
    - Pure `TP=2` + fusion: `22.1%` (`0` fails, `2×` faster med TTFT)
    - `v0.36.0` + `32 GiB` CPU KV offload + sub-block matching: `33.2%` (**`+11.1 pp`**)
    - `llm-d` prefix/load routing: `38.7%` (`10,661 tok/s` peak)
    - Uniform `3S+1L` soft tiering: `40.7%`
    - **Heterogeneous `2S [2× L4] + 1L [4× L4 PP=2]` soft tiering:** **`55.8%`** (**`2.7×` goodput**, `20.5×` faster med TTFT `29.5 → 1.44 s`, `SHORT` `29.7% → 79.9%`).
  - **What a 30-minute soak (`0.25 RPS`, 450 requests) caught:** Short tier stayed strong (`84.4%`, `447 ms` med TTFT, `0` fails) while the single `4× L4` long pod gradually saturated (`4` fails, `59.1%` overall).
  - **Scaling only the bottleneck tier (`12× L4`):** Adding one `4× L4` long pod eliminated saturation completely: **`70.7%` @ `0.25 RPS` (`97.1%` SHORT)** and **`65.8%` @ `0.331 RPS` (`94.2%` SHORT, `11,038 tok/s`, `0` fails, `3.2×` baseline goodput)**.
  - **Honest closing & production cheat sheet:** Why uncached `LONG > 32k` hits L4 FLOP physics against a flat `5 s` TTFT SLO, how to design length-tiered SLOs or heterogeneous GPU pools (L4 short/decode + higher-FLOP GPUs for long prefill), and a scannable **Do / Don't vLLM Optimization Checklist**.
- **Planned Visuals (following `writing-guidelines.md`):**
  - **Fig. 1 (Looping Animation, Hero, LinkedIn-ready):** Step-by-step waterfall rising from `20.6% → 55.8%` on the same 8 GPUs (and `65.8%` when scaling only the long tier), pairing each milestone with its single-line engineering unlock.
  - **Fig. 2 (Static Vector SVG):** Multi-architecture RPS load-ramp curves (`0.10 → 0.331 RPS`) showing how each optimization holds up under load.
  - **Fig. 3 (Static Vector SVG):** 10-minute sweep vs. 30-minute soak (`8× L4` vs. `12× L4`) showing gradual long-pod saturation and its elimination + captioned **Table 1** Do/Don't playbook.
- **Source Docs (internal reference):** `docs/qwen3-6-goodput/results/track-g/results.md`, `docs/qwen3-6-goodput/README.md`.

---

## Site Architecture & Shared Series UX (`hfawaz.github.io`)

- **Shared series metadata (`src/content.config.ts`, `src/data/blog.ts`):**
  - Optional `series` (`{ id, title, part, total, repoUrl, repoLabel }`) and `hideLeadFigure` frontmatter fields.
  - Planned part titles live in `SERIES_OUTLINES` (`src/data/blog.ts`) so unmerged parts render cleanly with `(coming soon)` and automatically upgrade into clickable links as soon as the next Markdown post is added.
- **Minimal sidebar layout (`src/pages/blog/[slug].astro`, `src/styles/vllm-charts.css`):**
  - Top of article has no `← All posts` back button; tags appear cleanly as a `Keywords:` row below the subtitle/metadata.
  - Sidebar shows `ON THIS PAGE` (`h2` headings ending in `References`), followed by the GitHub icon + `hfawaz/vllm-benchmark ↗` link, followed by a compact `Up Next · Part N (coming soon)` block (clickable once Part N is published). Full Previous/Next series navigation sits in the article footer.
- **Automatic new-tab external links (`src/pages/blog/[slug].astro`):**
  - Build-time HTML pass automatically adds `target="_blank" rel="noopener noreferrer"` to all external `http(s)://` links across blog posts while keeping in-page `#anchors` and internal site routes in the same tab.
- **Full rules & QA workflow:** See [`writing-guidelines.md`](./writing-guidelines.md).
