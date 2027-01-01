---
title: 'Tuning vLLM on a Single Node: Why Upgrading the Engine Beat Hand-Tuned Triton Kernels'
summary: 'Six custom-tuned L4 Triton kernels sped up solo decoding to 94 tok/s yet moved production goodput by zero percentage points. Disabling Expert Parallelism over PCIe gained +6 pp immediately, and upgrading vLLM to 0.36.0 unlocked 34–79× higher prefix-cache hit rates via CPU KV offloading and 64-token sub-block matching.'
publishedAt: '2027-01-11'
hideLeadFigure: true
series:
  id: 'vllm-goodput-playbook'
  title: 'From 5% to 70% Goodput: An Empirical Playbook for Optimizing vLLM in Production'
  part: 2
  total: 6
  repoUrl: 'https://github.com/hfawaz/vllm-benchmark'
  repoLabel: 'hfawaz/vllm-benchmark'
tags:
  - vLLM
  - LLM Inference
  - Triton
  - KV Cache
figure:
  src: '/figures/vllm-part2-progression.svg'
  width: 640
  height: 296
  alt: 'Dual-axis chart across five single-node 2x L4 configurations at 0.05 RPS showing goodput rising from 41% to 47% while server prefix-cache hit rates jump 55x from 0.1% to 5.53% on the vLLM 0.36.0 stack.'
  caption: 'Single-node 2× L4 milestones at 0.05 RPS: disabling EP lifted goodput +6 pp, custom Triton added zero goodput, and vLLM 0.36.0 unlocked 55× higher prefix-cache hits.'
---

In [Part 1](/blog/why-throughput-lies-diagnosing-vllm-goodput/), the baseline [`Qwen3.6-35B-A3B-FP8`](https://huggingface.co/Qwen/Qwen3.6-35B-A3B-FP8) deployment on two NVIDIA L4 GPUs delivered only **41% goodput** at light load (`0.05 RPS`) and collapsed to **5%** under less than a fifth of real production traffic.

Before buying more GPUs, the natural instinct is to tune the low-level math—writing or autotuning custom GPU kernels, adjusting batch sizes, and shaving milliseconds off token generation. Six custom-tuned L4 Triton kernels did make solo streaming noticeably faster, climbing from **81 to 94 tokens per second**.

Yet under real production traffic, goodput didn't budge—it actually dipped slightly. What actually moved the needle on a single node was turning **off** Expert Parallelism and upgrading vLLM from `0.21.0` to `0.36.0`, unlocking **34–79× higher prefix-cache hit rates** and **96 tok/s** streaming out of the box with zero custom kernel code ([**Fig. 1**](#fig-1)).

<figure class="anim-figure" id="fig-1">
  <div
    class="anim-stage"
    data-vllm-chart="part2-hero-loop"
    role="region"
    aria-label="Looping animation comparing solo decode speed against production goodput and prefix-cache hit rates across Baseline, Custom Triton, and Upgraded vLLM"
  >
    <p><strong>Why Upgrading Beat Custom Kernels:</strong> Custom L4 Triton kernels lift solo decode speed from 81 to 94 tok/s yet deliver only 45% production goodput and 0.1% prefix-cache hits. Upgrading vLLM reaches 96 tok/s solo decode, 47% goodput, 77% smooth streams, and 55× higher prefix-cache hits.</p>
  </div>
  <figcaption>
    <strong>Fig. 1 · Solo decode speed vs. production impact on 2× NVIDIA L4 (0.05 RPS).</strong> Hand-tuned Triton kernels made single-user decoding 16% faster yet trailed untuned Pure <code>TP=2</code> (47%) on production goodput. Upgrading vLLM matched peak goodput, beat Triton on solo speed, and revived prefix caching 55×.
  </figcaption>
</figure>

## Four Concepts Behind Single-Node Tuning

This post builds on the serving fundamentals from [Part 1](/blog/why-throughput-lies-diagnosing-vllm-goodput/#the-building-blocks-of-llm-serving) (continuous batching, prefill vs. decode, KV cache, TTFT, TPOT, and goodput targets: TTFT ≤ 5 s and TPOT ≤ 33.3 ms / ≥ 30 tok/s). Readers already comfortable with Tensor vs. Expert Parallelism, Triton kernels, and hybrid prefix caching can [jump straight to the tuning results →](#turning-off-expert-parallelism-won-immediately).

### Tensor Parallelism vs. Expert Parallelism

[`Qwen3.6-35B-A3B-FP8`](https://huggingface.co/Qwen/Qwen3.6-35B-A3B-FP8) is a **Mixture-of-Experts (MoE)** model: instead of activating all 35 billion parameters for every word, it routes each token through just **8 of 256** specialist sub-networks ("experts"). When splitting that model across two GPUs, vLLM offers two strategies ([vLLM Parallelism Docs](https://docs.vllm.ai/en/stable/serving/parallelism_scaling/)):

- **Tensor Parallelism (TP):** Every layer—including every expert—is sliced evenly across both GPUs ([Shoeybi et al., 2019](https://arxiv.org/abs/1909.08053)). Both GPUs work on every token in parallel and combine their partial answers in one fast sync step.
- **Expert Parallelism (EP):** Whole experts live on separate GPUs ([Lepikhin et al., 2020](https://arxiv.org/abs/2006.16668)). Whenever a token needs an expert hosted on the other GPU, the server must ship that token across the interconnect and ship the result back on every MoE layer.

On high-speed NVLink clusters, Expert Parallelism shines at large scale. Across two commodity **PCIe** GPUs, that extra back-and-forth shuffling adds noticeable delay on every token step ([**Fig. 2**](#fig-2)).

<figure class="anim-figure" id="fig-2">
  <div
    class="anim-stage"
    data-vllm-chart="part2-tp-vs-ep"
    role="region"
    aria-label="Animation comparing Expert Parallelism shipping tokens back and forth over PCIe against Pure Tensor Parallelism syncing partial results in one step"
  >
    <p><strong>Expert Parallelism vs. Pure TP=2 on 2 PCIe GPUs:</strong> Expert Parallelism places whole experts on separate GPUs and shuffles tokens back and forth across PCIe on every layer (41% goodput). Pure TP=2 slices every expert across both GPUs for one fast peer-to-peer sync (47% goodput).</p>
  </div>
  <figcaption>
    <strong>Fig. 2 · Why disabling Expert Parallelism helped on 2× PCIe L4.</strong> Removing cross-GPU expert routing eliminated two-way token shuffling over PCIe on every layer, immediately lifting 0.05 RPS goodput from 41% to 47% and cutting tail streaming latency in half.
  </figcaption>
</figure>

### GPU Kernels and Triton Autotuning

Every matrix multiplication inside an LLM executes in small GPU programs called **kernels**, many written in **[Triton](https://triton-lang.org/)** ([Tillet et al., 2019](https://dl.acm.org/doi/10.1145/3315508.3329973)). Kernel speed depends on how data is tiled across GPU memory for a specific chip.

When vLLM starts on a GPU without pre-tuned tile configs—as happened on NVIDIA L4—it logs a warning and falls back to generic defaults. Engineers often respond by running offline **autotuning** to generate custom hardware JSON profiles. The hidden catch is **just-in-time (JIT) compilation**: the first time a custom kernel sees a new batch size, the GPU can pause for several seconds to compile it on the fly.

### Hybrid Prefix Blocks and CPU KV Offloading

As seen in [Part 1](/blog/why-throughput-lies-diagnosing-vllm-goodput/#3-prefix-caching-collapsed-to-nearly-zero), Qwen3.6 mixes standard attention layers with **Mamba** recurrent layers ([Gu & Dao, 2023](https://arxiv.org/abs/2312.00752)) that compress earlier text into a running state. Because recurrent layers cannot jump into the middle of a sequence without a saved checkpoint, **[automatic prefix caching](https://docs.vllm.ai/en/stable/features/automatic_prefix_caching/)** in `v0.21.0` enforced a huge **1,056-token minimum block size**.

**[CPU KV offloading](https://docs.vllm.ai/en/stable/features/kv_cache_offloading/)** attacks the companion problem—tiny GPU memory. Instead of throwing away evicted KV cache blocks when GPU memory fills up, vLLM copies them asynchronously over PCIe into a much larger host-RAM pool and reloads them when a follow-up request reuses that prefix.

## Turning Off Expert Parallelism Won Immediately

Because Qwen3.6 is an MoE model, the baseline `v0.21.0` deployment shipped with Expert Parallelism enabled. Simply turning it **off** (pure `TP=2`) required zero extra GPU memory and delivered the biggest single-node goodput jump of the study:

- **+4 to +6 percentage points higher goodput:** Rising from **52% to 56%** at very light load and from **41% to 47%** at light load, while cutting heavy-load ingress timeouts from **7 to 4**.
- **Tail streaming latency cut in half:** P95 TPOT fell by **52%** at 0.05 RPS (from **472 ms to 227 ms**), and median first-token wait dropped across every load level.

As [**Fig. 2**](#fig-2) illustrates, pure `TP=2` avoids cross-GPU token routing and stays on vLLM's fast two-GPU peer-to-peer sync path. On small PCIe MoE nodes, turning Expert Parallelism off is a free win.

## Why Hand-Tuned Triton Kernels Missed the Bottleneck

Next came the classic GPU-tuning bet: offline-tuning all six missing NVIDIA L4 FP8 and MoE Triton kernel configs.

In isolated micro-benchmarks, the effort looked like a slam dunk. Raw kernels sped up by up to **2.59×**, and—paired with a free attention/position-embedding fusion pass—solo decoding jumped **16% over baseline** to **94.3 tok/s**.

Then the tuned server met realistic production traffic—and **goodput went backward**. Triton alone scored **43%**, and Triton plus fusion scored **45%**, both trailing untuned pure `TP=2` (**47%**). [**Fig. 3**](#fig-3) shows why chasing solo decode speed missed the real bottleneck.

<figure class="article-figure" id="fig-3">
  <div class="article-figure-frame">
    <img src="/figures/vllm-part2-decode-vs-goodput.svg" width="640" height="292" alt="Scatter plot comparing solo 1k-prompt decode speed in tokens per second against calibrated 0.05 RPS production goodput percentage on 2x NVIDIA L4. Custom L4 Triton kernels push solo decode speed to 94.3 tok/s yet deliver 43% to 45% goodput—below untuned Pure TP=2 at 47%—while the v0.36.0 combined stack reaches 96.2 tok/s and 47% goodput with 55x higher prefix-cache hits." />
  </div>
  <figcaption>
    <strong>Fig. 3 · Solo decode speed vs. 0.05 RPS production goodput on 2× NVIDIA L4.</strong> Pushing solo decoding from 85 to 94 tok/s with six hand-tuned Triton JSONs produced zero goodput gain; production requests were failing on KV starvation, prefill stalls, and 0.1% prefix-cache hits—not raw decode speed.
  </figcaption>
</figure>

Two simple facts explain the result:

1. **Solo decode was never the bottleneck:** At 85 tok/s, untuned pure `TP=2` was already nearly **3× faster than the 30 tok/s streaming target**. Speeding it up to 94 tok/s did nothing for prompts stuck behind 22k-token prefill walls or 0.1% cache hits.
2. **JIT compilation pauses hurt tail wait times:** Whenever production traffic hit a new batch-size bucket for the first time, custom Triton kernels triggered **2–5 second compilation pauses** that pushed early requests past the 5-second TTFT limit.

### Why Every Other vLLM 0.21.0 Tweak Hit a Wall

Screening the remaining single-node levers on `v0.21.0` revealed three dead ends that no flag tweak could bypass:

- **Almost zero VRAM headroom:** Supporting 262k context left barely **50 MiB** of spare GPU memory per L4. Faster attention backends (`FLASHINFER`), alternative MoE backends, and interactivity presets all failed startup memory checks immediately.
- **Scheduler tweaks only traded one target for the other:** Smaller prefill chunks or aggressive short-prompt interleaving improved first-token wait times, but stalled active replies—or triggered request preemptions—leaving overall goodput flat or lower.
- **Prefix caching was broken in the engine:** Enabling CPU KV offloading spilled gigabytes to host RAM cleanly and then **crashed the engine on the very first cache hit**, while finer Mamba cache modes were unsupported in `v0.21.0`.

Only one low-level pass survived `v0.21.0`: fusing QK-norm and RoPE trimmed solo first-token wait at zero VRAM cost. Fixing KV capacity and prefix caching meant upgrading the engine itself.

## Upgrading vLLM from 0.21.0 to 0.36.0

Moving to the official upstream `v0.36.0` image worked cleanly on existing GPU drivers with full vision, tool-calling, and reasoning support. Even so, it did **not** win out of the box—two new defaults had to be corrected first.

### Two Default Traps on Upgrade

1. **Extensible KV cache starved 24 GB GPUs at startup:** `v0.36.0` enabled extensible KV cache by default, reserving **1.46 GiB per GPU** for transient activations. On tight 24 GB L4s, that dropped KV memory below the 262k minimum and crashed startup until explicitly disabled.
2. **Breakable CUDA graphs silently disabled compilation:** Default `v0.36.0` also turned off `torch.compile` fusions and switched dense FP8 layers to Marlin kernels ([Frantar et al., 2024](https://arxiv.org/abs/2408.11743))—boosting solo decode speed while slowing uncached L4 prefill slightly, which pulled initial goodput down **-5 pp** (to **42%**). Disabling breakable CUDA graphs restored compiled graph fusions and freed roughly **25,000 extra GPU KV tokens**.

### Three Unlocks That Beat Custom Kernels

With those two defaults fixed, `v0.36.0` unlocked every capability that had crashed or run out of memory on `v0.21.0`:

1. **Working 32 GiB CPU KV offloading:** The hybrid prefix-cache crash was fixed. Adding a 32 GiB host-RAM pool created **1.66 million CPU KV tokens**—nearly **6× the GPU cache**—reloading evicted sessions over PCIe at up to **11.9 GB/s** with zero crashes and **54× higher cache hits** at 0.05 RPS.
2. **64-token hybrid prefix matching:** Replacing the rigid 1,056-token floor with **64-token sub-blocks** and shared-prefix Mamba checkpoints let short system prompts and tool definitions hit the cache for the first time (**14×** more GPU hits even without CPU offload).
3. **`FLASHINFER` fit at 262k out of the box:** Lower workspace overhead allowed [`FLASHINFER`](https://arxiv.org/abs/2501.01005) to boot cleanly and reach **96.2 tok/s** solo decoding—beating all six hand-tuned Triton kernels with zero custom config files and zero JIT pauses.

[**Fig. 4**](#fig-4) shows how the first two unlocks fix both causes of the 0.0%–0.3% prefix-cache collapse from [Part 1](/blog/why-throughput-lies-diagnosing-vllm-goodput/#3-prefix-caching-collapsed-to-nearly-zero).

<figure class="anim-figure" id="fig-4">
  <div
    class="anim-stage"
    data-vllm-chart="part2-mamba-offload"
    role="region"
    aria-label="Looping animation comparing vLLM 0.21.0 GPU-only 1,056-token blocks against vLLM 0.36.0 64-token sub-block matching and 32 GiB CPU KV offloading"
  >
    <p><strong>Reviving Prefix Caching in vLLM 0.36.0:</strong> On v0.21.0, a 640-token system prompt falls below the 1,056-token block floor (0% hit), and a 168k prompt evicts a cached 144k session from the 267k GPU pool. On v0.36.0, 64-token sub-blocks cache the system prompt completely, and the 32 GiB CPU pool saves evicted sessions over PCIe for fast ~11.7 GB/s reload.</p>
  </div>
  <figcaption>
    <strong>Fig. 4 · How 64-token sub-blocks and 32 GiB CPU KV offloading revive hybrid prefix caching.</strong> Sub-block matching breaks the 1,056-token floor for short shared prefixes, while host-RAM offloading keeps large sessions alive across GPU evictions.
  </figcaption>
</figure>

## The Combined Single-Node Result

Stacking pure `TP=2`, `v0.36.0`, the two upgrade fixes, `FLASHINFER`, 32 GiB CPU KV offloading, and 64-token sub-block matching produced the frozen single-node champion. [**Fig. 5**](#fig-5) and [**Table 1**](#table-1) compare every major single-node milestone at calibrated `0.05 RPS` production traffic.

<figure class="article-figure" id="fig-5">
  <div class="article-figure-frame">
    <img src="/figures/vllm-part2-progression.svg" width="640" height="296" alt="Dual-axis chart across five single-node 2x L4 configurations at 0.05 RPS showing goodput bars on the green left axis moving from 41% to 47% and server prefix-cache hit rate on the amber right axis jumping 55x from 0.1% to 5.53% on the vLLM 0.36.0 combined stack." />
  </div>
  <figcaption>
    <strong>Fig. 5 · Single-node 2× L4 progression at 0.05 RPS.</strong> Disabling Expert Parallelism delivered the +6 pp goodput jump; custom Triton and default <code>v0.36.0</code> both dipped, before the combined <code>v0.36.0</code> stack matched peak goodput with the highest streaming pass rate (77%) and a 55× jump in prefix-cache hits.
  </figcaption>
</figure>

<figure class="table-figure" id="table-1">
  <div
    class="table-wrap"
    tabindex="0"
    role="region"
    aria-label="Table 1: Single-node 2x NVIDIA L4 progression at 0.05 RPS"
  >
    <table>
      <thead>
        <tr>
          <th>Configuration (2× L4 · 0.05 RPS)</th>
          <th class="num">Solo Decode</th>
          <th class="num">P95 Stream (TPOT)</th>
          <th class="num">Cache Hits</th>
          <th class="num">Goodput</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>Baseline (<code>v0.21.0</code>, EP on)</td>
          <td class="num">81 tok/s</td>
          <td class="num">472 ms</td>
          <td class="num">0.1%</td>
          <td class="num"><strong>41%</strong></td>
        </tr>
        <tr>
          <td>Pure <code>TP=2</code> (<code>v0.21.0</code>, EP off)</td>
          <td class="num">85 tok/s</td>
          <td class="num">227 ms</td>
          <td class="num">0.1%</td>
          <td class="num"><strong>47%</strong></td>
        </tr>
        <tr>
          <td>Pure <code>TP=2</code> + Custom Triton</td>
          <td class="num">94 tok/s</td>
          <td class="num">225 ms</td>
          <td class="num">0.1%</td>
          <td class="num"><strong>45%</strong></td>
        </tr>
        <tr>
          <td><code>v0.36.0</code> Default (extensible KV off)</td>
          <td class="num">95 tok/s</td>
          <td class="num">484 ms</td>
          <td class="num">0.1%</td>
          <td class="num"><strong>42%</strong></td>
        </tr>
        <tr>
          <td><strong><code>v0.36.0</code> Combined Stack</strong></td>
          <td class="num"><strong>96 tok/s</strong></td>
          <td class="num"><strong>210 ms</strong></td>
          <td class="num"><strong>5.5% (55×)</strong></td>
          <td class="num"><strong>47%</strong></td>
        </tr>
      </tbody>
    </table>
  </div>
  <figcaption>
    <strong>Table 1 · Calibrated 2× NVIDIA L4 single-node comparison at 0.05 RPS.</strong> Every run started with cold GPU and host-RAM prefix caches. The <code>v0.36.0</code> stack also achieved the highest TTFT pass rate (59%), highest TPOT pass rate (77%), and lowest mean end-to-end latency (34.6 s).
  </figcaption>
</figure>

The same pattern held across the full load sweep. At lighter load (`0.025 RPS`), the `v0.36.0` stack hit **55% goodput** with **10.2% prefix-cache hits (34×)** and **23% faster median wait** (1.37 s vs. 1.77 s). Under heavy saturation (`0.10 RPS`), it reached **7.9% cache hits** (up from 0.0%), boosted output throughput **+15%**, and **halved 10-minute timeouts** from 4 to 2.

Just as importantly, [**Table 1**](#table-1) shows why single-node tuning stops at **47% goodput**: two 72 W L4 GPUs still hit the raw ~22k-token prefill wall from Part 1. Freezing `v0.36.0` here gave multi-GPU scaling a much stronger engine—with working CPU offloading and 64-token prefix matching ready to compound as KV memory grows.

## Two Deployment Gotchas Worth Bookmarking

Anyone rolling out this configuration in Kubernetes or automated benchmark suites should watch for two subtle quirks:

- **YAML boolean flags in [`vllm --config`](https://docs.vllm.ai/en/stable/configuration/engine_args/):** Dropping an inherited default-false flag (like `enable-expert-parallel`) uses `<flag>: null`. Disabling a **default-true** flag (like `enable-extensible-kv-cache`) requires setting `no-<flag>: true` alongside `<flag>: null`—plain `false` is ignored.
- **Prefix-cache resets leave CPU RAM full:** Calling `POST /reset_prefix_cache` clears GPU blocks, but leaves the CPU offload pool populated. Cycle the serving pod between benchmark runs (or strict tenant resets) to guarantee a truly cold host-RAM cache.

Here is the frozen single-node configuration carried forward into the rest of the series:

```yaml
env:
  VLLM_USE_BREAKABLE_CUDAGRAPH: '0'

vllmConfig:
  tensor-parallel-size: 2
  enable-expert-parallel: null
  no-enable-extensible-kv-cache: true
  attention-backend: FLASHINFER
  kv-offloading-backend: native
  kv-offloading-size: 32
  prefix-match-unit: 64
  enable-mamba-shared-prefix-checkpoint: true
  compilation-config:
    pass_config:
      enable_qk_norm_rope_fusion: true
```

## What Comes Next

Single-node optimization proved a durable lesson: **fix communication waste, KV capacity, and caching before hand-tuning GPU kernels.** Turning off Expert Parallelism beat six custom Triton kernels by up to 4 percentage points, and upgrading vLLM delivered faster solo decoding plus **34–79× higher prefix-cache hit rates** with zero custom kernel maintenance. All benchmark runners and reproduction configs are open source on GitHub ([`hfawaz/vllm-benchmark`](https://github.com/hfawaz/vllm-benchmark)).

With the `v0.36.0` engine frozen, getting past the two-L4 prefill wall requires scaling to more GPUs. In **Part 3**, the study moves to **4× and 8× PCIe L4 GPUs**—revealing why naive `TP=4`, `TP=8`, and vLLM's native Data Parallelism all collapsed by up to **46 percentage points**, and which multi-GPU layout actually unlocked **68% goodput** on the exact same hardware budget.

## References

<ol class="references-list">
  <li>Shoeybi, M., Patwary, M., Puri, R., LeGresley, P., Casper, J., &amp; Catanzaro, B. (2019). <em>Megatron-LM: Training Multi-Billion Parameter Language Models Using Model Parallelism</em>. <a href="https://arxiv.org/abs/1909.08053">arXiv:1909.08053</a></li>
  <li>Lepikhin, D., Lee, H., Xu, Y., Chen, D., Firat, O., Huang, Y., Krikun, M., Shazeer, N., &amp; Chen, Z. (2020). <em>GShard: Scaling Giant Models with Conditional Computation and Automatic Sharding</em>. <a href="https://arxiv.org/abs/2006.16668">arXiv:2006.16668</a></li>
  <li>Tillet, P., Kung, H. T., &amp; Cox, D. (2019). <em>Triton: An Intermediate Language and Compiler for Tiled Neural Network Computations</em> (MAPL 2019). <a href="https://dl.acm.org/doi/10.1145/3315508.3329973">doi:10.1145/3315508.3329973</a> · <a href="https://triton-lang.org/">triton-lang.org</a></li>
  <li>Gu, A., &amp; Dao, T. (2023). <em>Mamba: Linear-Time Sequence Modeling with Selective State Spaces</em>. <a href="https://arxiv.org/abs/2312.00752">arXiv:2312.00752</a></li>
  <li>Frantar, E., Castro, R. L., Chen, J., Hoefler, T., &amp; Alistarh, D. (2024). <em>MARLIN: Mixed-Precision Auto-Regressive Parallel Inference on Large Language Models</em>. <a href="https://arxiv.org/abs/2408.11743">arXiv:2408.11743</a></li>
  <li>Ye, Z., Chen, L., Lai, R., Lin, W., Zhang, Y., Wang, S., Chen, T., Kasikci, B., Grover, V., Krishnamurthy, A., &amp; Ceze, L. (2025). <em>FlashInfer: Efficient and Customizable Attention Engine for LLM Inference Serving</em>. <a href="https://arxiv.org/abs/2501.01005">arXiv:2501.01005</a></li>
  <li>vLLM Documentation — <a href="https://docs.vllm.ai/en/stable/serving/parallelism_scaling/">Parallelism and Scaling</a>, <a href="https://docs.vllm.ai/en/stable/features/automatic_prefix_caching/">Automatic Prefix Caching</a>, <a href="https://docs.vllm.ai/en/stable/features/kv_cache_offloading/">KV Cache Offloading</a>, and <a href="https://docs.vllm.ai/en/stable/configuration/engine_args/">Engine Arguments</a>.</li>
  <li>Qwen Team. <em>Qwen3.6-35B-A3B-FP8</em> model checkpoint. <a href="https://huggingface.co/Qwen/Qwen3.6-35B-A3B-FP8">Hugging Face</a></li>
  <li>Ismail Fawaz, H. (2027). <a href="/blog/why-throughput-lies-diagnosing-vllm-goodput/"><em>Why Throughput Lies: Diagnosing a 5% Goodput Collapse in Production vLLM</em></a> (Part 1 of this series) and <a href="https://github.com/hfawaz/vllm-benchmark"><code>hfawaz/vllm-benchmark</code></a> open-source benchmark suite on GitHub.</li>
</ol>
