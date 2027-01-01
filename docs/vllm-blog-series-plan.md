# vLLM Production Optimization Blog Series — Editorial Plan & PR Tracker

> **Internal planning document (not published on `hfawaz.github.io`).** Astro builds static pages only from `src/pages/`, `src/content/blog/`, and `public/`, so files under `docs/` are never included in `dist/` or deployed to GitHub Pages.

- **Working Series Title:** _From 5% to 70% Goodput: An Empirical Playbook for Optimizing vLLM in Production_
- **Source Study & Code:** [`hfawaz/vllm-benchmark`](https://github.com/hfawaz/vllm-benchmark) (`docs/qwen3-6-goodput/`)
- **Workflow:** One PR per blog post targeting `master`, merged manually on each post's publishing date.
- **Launch Date:** Monday, `2027-01-04` (weekly Mondays by default; Mon/Thu cadence kept as an alternative below).
- **Visual Style:** Highly visual, zero-dependency interactive JS charts and animations styled in the site's editorial palette (`#f7f7f2` paper, `#285542` forest green, `#25352e` ink, Newsreader + DM Sans), honoring `prefers-reduced-motion` and passing `@axe-core/playwright` accessibility checks.

---

## Publishing Schedule & PR Tracker

| Part  | Target Date (Weekly Mon) | Alt. Date (Mon/Thu) | Proposed Slug                                          | Status  | PR  |
| :---: | :----------------------: | :-----------------: | ------------------------------------------------------ | :-----: | :-: |
| **1** |       `2027-01-04`       |    `2027-01-04`     | `why-throughput-lies-diagnosing-vllm-goodput`          |  In PR  | #11 |
| **2** |       `2027-01-11`       |    `2027-01-07`     | `tuning-vllm-single-node-upgrade-vs-triton-kernels`    | Planned |  —  |
| **3** |       `2027-01-18`       |    `2027-01-11`     | `scaling-vllm-pcie-gpus-pp-tp-vs-native-dp`            | Planned |  —  |
| **4** |       `2027-01-25`       |    `2027-01-14`     | `disaggregated-prefill-decode-pcie-gpus-reality-check` | Planned |  —  |
| **5** |       `2027-02-01`       |    `2027-01-18`     | `soft-context-length-routing-llm-d-vllm`               | Planned |  —  |
| **6** |       `2027-02-08`       |    `2027-01-21`     | `vllm-production-waterfall-soak-testing-playbook`      | Planned |  —  |

---

## Detailed Post Outlines

### Part 1 — Measurement, Traffic Patterns & Diagnosis

- **Headline:** _Why Throughput Lies: Diagnosing Why Our vLLM Deployment Collapsed to 5% Goodput_
- **Target Date:** `2027-01-04` (Mon)
- **Core Lesson:** Aggregate `tok/s` hides terrible user experience; optimize **joint SLO goodput** (`TTFT <= 5,000 ms` and `TPOT <= 33.33 ms` / `>= 30 tok/s`) under realistic bimodal, bursty production traffic.
- **Key Content & Numbers:**
  - Baseline `Qwen3.6-35B-A3B-FP8` on `2× NVIDIA L4` (`vLLM 0.21.0`): `52.0%` goodput @ `0.025 RPS`, `41.0%` @ `0.05 RPS`, collapsing to **`5.0%` @ `0.10 RPS`** (`7/100` ingress timeouts).
  - Real production traffic shape: sharply bimodal (`70%` of requests are `<= 32k` tokens and hold `75.3%` of output tokens, while `30%` are `> 32k` and carry **`94%` of all input tokens**; `mean 34,357` in / `735` out, `r = -0.179`, `burstiness = 0.6`).
  - Four compounding bottlenecks: KV-cache starvation (`2.62 GiB/GPU`, `1.02×` concurrency @ `262k`), `1.0–1.6 s` prefill chunk stalls freezing decode streams, near-zero prefix caching (`0.0–0.3%` despite `23.4%` shared prompts and observed production CDF reaching `P90 = 79.5%`), and raw L4 prefill compute ceiling (`~22k` uncached tokens in `5 s`).
  - Benchmarking discipline: two-stage loop (micro-sweep + production RPS sweep), isolated warmup (fixing the Req `#0` `144k`-token pre-cache illusion), distinct seeds across concurrency cells, and the **mandatory iso-GPU comparison rule**.
- **Interactive Charts & Animations:**
  1. **Prompt-Length Tail & Survival Curve (`> 4k` to `> 200k`)** with an interactive `5 s` L4 prefill ceiling marker (`~22k` tokens).
  2. **Traffic Burstiness & Bimodal Inversion Visualizer** (`burstiness = 0.6` vs. Poisson `1.0` arrivals + Requests vs. Input Tokens vs. Output Tokens split).
  3. **Production Prefix-Cache CDF (`8,717` samples from `production.yaml`) vs. Baseline `2× L4` Hit Rate (`0.1%`)**.
  4. **Animated Chunk-Stall Stream & Forensic Request Explorer** (uncongested `12 ms` ITL vs. `1.0–1.6 s` chunk freeze + real baseline requests `#0, #1, #3, #15, #43, #44`).
- **Source Docs:** `docs/qwen3-6-goodput/baseline-diagnosis.md`, `docs/qwen3-6-goodput/methodology-and-mlflow.md`, `production.yaml`, `workload.py`.

---

### Part 2 — Single-Node Tuning & Engine Upgrades (Tracks A & B)

- **Headline:** _Tuning vLLM on a Single Node: Why Upgrading the Engine Beat Hand-Tuned Triton Kernels_
- **Target Date:** `2027-01-11` (Mon) _(Alt: `2027-01-07`)_
- **Core Lesson:** Micro-optimizing GPU kernels rarely moves production goodput when PCIe collectives, KV capacity, and hybrid prefix-cache granularity dominate.
- **Key Content & Numbers:**
  - **Myth busted #1 (`enable-expert-parallel: true` on PCIe):** Disabling EP (pure `TP=2`, `A4`) lifted goodput **`+4–6 pp`** (`52% → 56%` @ `0.025 RPS`, `41% → 47%` @ `0.05 RPS`) and cut P95 TPOT up to **`-52%`**.
  - **Myth busted #2 (custom Triton autotuning, `A6`):** Tuning 6 L4 FP8/MoE JSONs sped up kernels `1.01–2.59×` and decode `-9–10%` (`94.3 tok/s`), yet delivered **zero goodput gain** (`43–45%` vs. `47%`) plus JIT-compile variance.
  - **The `v0.21.0 → v0.36.0` rollercoaster:** Default `v0.36.0` crashed `262k` startup (`enable_extensible_kv_cache=True`) and regressed `-5 pp` (`47% → 42%`) until setting `no-enable-extensible-kv-cache: true` and `VLLM_USE_BREAKABLE_CUDAGRAPH=0`.
  - **The three unlocks (`B4`):** Native `32 GiB` CPU KV offload (`1.66M` CPU tokens, `0` crashes), sub-block Mamba prefix matching (`prefix-match-unit: 64` + shared prefix checkpoints breaking the `1,088`-token floor → **`34–79×` higher cache hits**, `5.5–10.2%`), and `FLASHINFER` fitting at `262k` (`10.40 ms` / `96.2 tok/s` decode) + `enable_qk_norm_rope_fusion`.
  - **Operational gotchas:** vLLM `--config` YAML omits `false` booleans (must use `<flag>: null` + `no-<flag>: true`), and `/reset_prefix_cache` does not evict `OffloadingConnector` CPU RAM.
- **Interactive Charts & Animations:**
  1. **Animated Hybrid Mamba Block-Floor & CPU Offload Diagram** (`v0.21.0` `1,056`-tok blocks / `267k` GPU-only vs. `v0.36.0` `pmu=64` + `1.66M` CPU offload).
  2. **Interactive Track A/B Scorecard** (metric switcher: Goodput, TTFT Pass, TPOT Pass, P95 TPOT, Cache Hit Rate).
  3. **Solo Decode Speed vs. Production Goodput Scatter** (visualizing why `A6` faster solo decode failed to lift goodput).
- **Source Docs:** `docs/qwen3-6-goodput/results/track-a/results.md`, `docs/qwen3-6-goodput/results/track-b/results.md`.

---

### Part 3 — Multi-GPU Parallelism Traps on PCIe (Tracks C & D)

- **Headline:** _Scaling vLLM Across PCIe GPUs: Why `TP=4`, `TP=8`, and Native Data Parallelism All Failed_
- **Target Date:** `2027-01-18` (Mon) _(Alt: `2027-01-11`)_
- **Core Lesson:** PCIe interconnect topology (`PHB`, dual-NUMA `SYS`), KV head count, and block-FP8 geometry dictate scaling—default parallelism flags can cut goodput in half at identical GPU cost.
- **Key Content & Numbers:**
  - **Why naive `TP=4` collapsed (`30.0%` @ `0.10 RPS`, `-17 pp` behind `2× [2× L4]` `47.0%`):** vLLM disables custom P2P all-reduce above 2 PCIe GPUs (`PYNCCL` fallback) and duplicates `num_key_value_heads=2`.
  - **`PP=2, TP=2` breakthrough:** Retains 2-GPU P2P all-reduce, nearly doubles GPU KV cache (`1.20M → 2.28M` tokens, `8.70×` @ `262k`), cuts `32k` TTFT **`-35%`** (`5.44 → 3.53 s`), lifts `32k-c4` throughput **`+50%`** (`8,470 tok/s`), and flips `long-prefill-token-threshold: 4096` from a `-3 pp` loser on `2× L4` to a **`+3 pp` winner** (`41% → 44%`).
  - **Why `TP=8` fails structurally** (`512 / 8 = 64 < FP8 block_k = 128`), and why **`2× [4× L4 PP=2, TP=2]` (`68.0%`)** beat **`1× [8× L4 PP=4, TP=2]` (`59.0%`)** and **`4× [2× L4]` (`58.0%`)** at equal 8-L4 compute.
  - **Why vLLM-native `--data-parallel-size > 1` collapsed (`20%–36%`, `-32 to -46 pp` below K8s replicas):** MoE DP enforces lockstep `DPEngineCoreProc` waves + `AllGather+ReduceScatter` across `DP × TP` / cross-NUMA `SYS`, freezing peer ranks for **`850–1,528 ms` P99 ITL**.
  - **MTP speculative decoding reality check (`A7`):** `70.1%` acceptance rate (`2.40` len) looked strong solo, yet regressed mixed-batch goodput (`44% → 40%`).
- **Interactive Charts & Animations:**
  1. **Animated GPU Topology & Lockstep Wave Diagram** (toggle `TP=4`, `PP=2, TP=2`, `DP=2` lockstep wave stalls, and `2× [4× L4]` independent replicas).
  2. **Prompt-Length TTFT Scaling Curves (`1k → 128k`)** across `2× L4`, `4× L4 TP=4`, `4× L4 PP2+TP2`, and `8× L4 PP4+TP2` vs. the `5 s` SLO line.
  3. **Iso-GPU `4× L4` & `8× L4` Leaderboard** (interactive `0.10` / `0.25 RPS` switcher comparing Goodput, TTFT pass, and P99 ITL).
- **Source Docs:** `docs/qwen3-6-goodput/results/track-c/results.md`, `docs/qwen3-6-goodput/results/track-d/results.md`.

---

### Part 4 — Disaggregated Prefill/Decode Reality Check (Track E)

- **Headline:** _Disaggregated Prefill/Decode on Commodity PCIe GPUs: Great Decode Isolation, Wrong Interconnect_
- **Target Date:** `2027-01-25` (Mon) _(Alt: `2027-01-14`)_
- **Core Lesson:** Disaggregated P/D works technically on hybrid Mamba/attention models and delivers impressive decode isolation, but loses on joint goodput without RDMA or NVLink transfer bandwidth.
- **Key Content & Numbers:**
  - Full compatibility proof at `262k` with `MultiConnector` (`NixlConnector` + `32 GiB` CPU offload) + `llm-d` v0.9.0 `routing-proxy`, including heterogeneous `PP=2, TP=2` prefill → `TP=2, PP=1` decode (`E2c`).
  - **What succeeded:** `E2c` achieved **`32.5 ms` P99 ITL** (beating colocated `C2`'s `34.9 ms`) and `2.5–3.8×` better mean TPOT (`17.2 ms` vs. `43.7 ms`), with `7,968 tok/s` @ `0.25 RPS`.
  - **Why it still lost:** Best P/D (`E2f-bal` / `E3c`, `3P+1D`) reached **`62.0%` @ `0.10 RPS`** (`-6 pp` vs. `C2` `68.0%`) and **`17.0%` @ `0.25 RPS`** (`-19 pp` vs. `C2` `36.0%`).
  - **Forensic root cause (not VPC bandwidth):** Same-node `veth` TCP (`73.3 MB/s`) matched cross-node (`72.8 MB/s`); even single-pod `shareProcessNamespace + hostIPC` unlocking `cuda_ipc` topped out at **`283–462 MB/s`** — still **`23×` slower** than `OffloadingConnector` (`6.49 GB/s`). `NixlPushConnector` was slower still (`202 MB/s`).
  - **Clear rule of thumb:** Revisit P/D on InfiniBand/RoCE RDMA or NVLink; keep colocated + smart routing on PCIe/Ethernet.
- **Interactive Charts & Animations:**
  1. **Goodput vs. P99 ITL Quadrant Scatter (`8× L4`)** contrasting decode isolation (`E2c`) against joint goodput (`C2`).
  2. **KV Transfer Bandwidth Reality Chart (Log Scale):** `73 MB/s` (`E2a`) → `202 MB/s` (`3P+1D`) → `283 MB/s` (`cuda_ipc`) vs. `6.49 GB/s` (CPU offload) vs. RDMA/NVLink.
  3. **Interactive P/D Break-Even Bandwidth Slider** showing handoff overhead vs. interconnect speed.
- **Source Docs:** `docs/qwen3-6-goodput/results/track-e/results.md`.

---

### Part 5 — Smart Routing & Soft Context-Length Tiering (Track F)

- **Headline:** _The Biggest Win Wasn't Inside vLLM: Soft Context-Length Routing with `llm-d`_
- **Target Date:** `2027-02-01` (Mon) _(Alt: `2027-01-18`)_
- **Core Lesson:** On PCIe clusters, disaggregate **by prompt length** at the Gateway layer instead of disaggregating prefill from decode—and keep spillover soft.
- **Key Content & Numbers:**
  - **Uniform prefix + load routing (`F4a` `prefix:3, queue:2`):** Doubled GPU prefix-cache hits (`3.56% → 8.49%` @ `0.10`, `6.23% → 13.09%` @ `0.25`) and lifted `0.25 RPS` TTFT pass `+12 pp`; over-weighting `queue:4` (`F4b`) oscillated and regressed (`32%` vs. `38%`).
  - **Heterogeneous tiering at identical `8× L4` compute:** `2× [2× L4 PP=1]` short tier (`0–32k`) + `1× [4× L4 PP=2, TP=2]` long tier (`32k+`). Why `2× 2L4` beat `1× 4L4` (`F3c`) for short prompts (`11.4 ms` vs. `14.2 ms` decode + 2-pod isolation).
  - **Soft (`enableFiltering: false`, `F3b`) vs. Hard (`F3a`) tiering:** Letting idle short pods absorb overflow (`~355k` spilled tokens @ `0.25 RPS`) kept `SHORT <= 32k` at **`94.3%` (`0.10`) / `88.6%` (`0.25`)** while slashing mean TTFT **`-43.6%`** (`16.19 → 9.13 s`), P95 ITL **`-63.8%`** (`107.7 → 39.0 ms`), and lifting throughput **`+9.3%`** (`6,691 → 7,312 tok/s`).
  - **Study records:** **`70.0%` @ `0.10 RPS`** (`718 ms` med TTFT) and **`62.0%` @ `0.25 RPS` (`+26.0 pp` over colocated round-robin `36.0%`)**.
- **Interactive Charts & Animations:**
  1. **Animated `llm-d` Gateway Routing Simulator** (toggle Round-Robin `C2`, Prefix-Aware `F4a`, Hard Tiering `F3a`, and Soft Spillover `F3b`).
  2. **Per-Pod Token Load & Spillover Distribution Chart** (real Track F per-pod token skew & spillover counts).
  3. **Tiered Goodput Jump (`SHORT <= 32k` vs. `LONG > 32k`)** across `C2 → F4a → F3c → F3a → F3b` at `0.10` and `0.25 RPS`.
- **Source Docs:** `docs/qwen3-6-goodput/results/track-f/results.md`.

---

### Part 6 — End-to-End Waterfall, 30-Min Soak & The Physics Ceiling (Track G)

- **Headline:** _2.7× Goodput on the Same GPUs: End-to-End Production Waterfall, Soak Testing, and Knowing When to Stop Tuning_
- **Target Date:** `2027-02-08` (Mon) _(Alt: `2027-01-21`)_
- **Core Lesson:** Measure the stacked waterfall under full duration-based production traffic, run long soaks to expose slow saturation, scale only the bottleneck tier, and know when software optimization hits hardware physics.
- **Key Content & Numbers:**
  - **Apples-to-apples `8× L4` waterfall at full L4 prod load (`0.331 RPS`, `duration = 600 s`):**
    - `G-Base` (`v0.21.0`, `EP=true`, RR): **`20.6%`** (`29.5 s` med TTFT, `2` fails)
    - `G-A` (pure `TP=2` + fusion): `22.1%` (`0` fails, `2×` faster med TTFT)
    - `G-B` (`v0.36.0 B4` + `32 GiB` CPU offload): `33.2%` (**`+11.1 pp`**)
    - `G-B-F4a` (`llm-d` prefix/load routing): `38.7%` (`10,661 tok/s` peak)
    - `G-F3-3S1L` (`3S+1L 2× L4` soft tiering): `40.7%`
    - **`G2` (`2S [2× L4] + 1L [4× L4 PP2]` soft tiering):** **`55.8%`** (**`2.7×` goodput**, `20.5×` faster med TTFT `29.5 → 1.44 s`, `SHORT` `29.7% → 79.9%`).
  - **What a 30-minute soak (`G4`, `0.25 RPS`, `n=450`) caught:** Short tier stayed strong (`84.4%`, `447 ms` med TTFT, `0` fails) while the single `4× L4` long pod gradually saturated (`4` fails, `59.1%` overall).
  - **Scaling only the bottleneck tier (`G2-12L4`):** Adding one `4× L4` long pod eliminated saturation completely: **`70.7%` @ `0.25 RPS` (`97.1%` SHORT)** and **`65.8%` @ `0.331 RPS` (`94.2%` SHORT, `11,038 tok/s`, `0` fails, `3.2×` baseline goodput)**.
  - **Honest closing & production cheat sheet:** Why uncached `LONG > 32k` hits L4 FLOP physics against a flat `5 s` TTFT SLO, how to design length-tiered SLOs or heterogeneous GPU pools (L4 short/decode + higher-FLOP GPUs for long prefill), and a scannable **Do / Don't vLLM Optimization Checklist**.
- **Interactive Charts & Animations:**
  1. **Interactive Cross-Track `8× L4` Waterfall (`20.6% → 55.8% → 65.8%`)** with RPS selector (`0.10`, `0.165`, `0.25`, `0.331 RPS`) + `12× L4` toggle.
  2. **Multi-Architecture RPS Load-Ramp Curves** comparing all 7 Track G configs across `0.10 → 0.331 RPS`.
  3. **10-Min Sweep vs. 30-Min Soak (`G4`) & Tiered SLO Ceiling Chart** (`SHORT` vs. `LONG`).
- **Source Docs:** `docs/qwen3-6-goodput/results/track-g/results.md`, `docs/qwen3-6-goodput/README.md`.

---

## Technical & PR Implementation Notes (`hfawaz.github.io`)

- **Editorial & visual bar (established in Part 1):**
  - Start each post directly with the opening hook prose (`hideLeadFigure: true` in frontmatter), followed immediately by a clean, single-eye, auto-playing looping hero animation suitable for LinkedIn announcements.
  - Favor simple, clean auto-playing looping animations over cluttered interactive dashboards—each concept gets one focused animation so prose stays tight and scannable.
  - Explain foundational concepts without assuming prior LLM-serving knowledge, cite primary papers/docs inline and in a `References` section, avoid wide detached uppercase letter-spacing on tags/labels, and never leak internal filenames or MLflow run IDs into prose.
  - Label upcoming/unmerged parts with `(coming soon)` in the series sidebar and footer navigation.
- **Shared series UX (introduced in PR #11):**
  - Optional `series` (`{ id, title, part, total, repoUrl, repoLabel }`) and `hideLeadFigure` metadata in `src/content.config.ts`, rendered via a series sidebar card + prev/next footer navigation in `src/pages/blog/[slug].astro` matching the existing `paper-ref-card` aesthetic.
  - Dynamically links only to posts already merged on `master`, showing upcoming parts cleanly with `(soon)`.
- **Interactive chart runtime:**
  - Zero-dependency client TypeScript modules under `src/scripts/` + editorial chart CSS under `src/styles/` reusing `--bg`, `--ink`, `--muted`, `--green`, `--line`, `--soft`.
  - Respect `@media (prefers-reduced-motion: reduce)` and provide accessible labels/live summaries so CI's `@axe-core/playwright` checks pass cleanly.
- **Verification per PR (via Docker `node:24`):**
  - `npm run format:check`
  - `npm run build` (confirm `0` errors/warnings)
  - Live preview on port `3000` bound to all interfaces for external VM IP access (`http://<vm-ip>:3000/blog/<slug>/`):
    ```bash
    docker run --rm --name hfawaz-blog-preview --user "$(id -u):$(id -g)" -e HOME=/tmp \
      -p 3000:3000 -v "$PWD:/site" -w /site node:24 \
      npx astro dev --host 0.0.0.0 --port 3000 --ignore-lock
    ```
  - Open each PR against `master` via `gh pr create` and confirm GitHub Actions (`format:check`, `build`, Playwright + `axe-core`) passes before merging.
