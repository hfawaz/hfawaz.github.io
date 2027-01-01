---
title: 'Why Throughput Lies: Diagnosing a 5% Goodput Collapse in Production vLLM'
summary: 'Total tokens per second climbed 3.2× while user-facing goodput collapsed from 52% to 5%. A visual, ground-up guide to LLM serving fundamentals, why real production traffic breaks standard benchmarks, and the four bottlenecks behind a 5% goodput collapse.'
publishedAt: '2027-01-04'
hideLeadFigure: true
series:
  id: 'vllm-goodput-playbook'
  title: 'From 5% to 70% Goodput: An Empirical Playbook for Optimizing vLLM in Production'
  part: 1
  total: 6
  repoUrl: 'https://github.com/hfawaz/vllm-benchmark'
  repoLabel: 'hfawaz/vllm-benchmark'
tags:
  - vLLM
  - LLM Inference
  - Benchmarking
  - Production AI
figure:
  src: '/figures/vllm-part1-goodput.svg'
  width: 640
  height: 276
  alt: 'Combined chart with a green left Y-axis showing total throughput climbing 3.2x from 865 to 2,740 tokens per second and a terracotta right Y-axis showing goodput collapsing from 52% to 41% to 5% with 7 timeouts.'
  caption: 'Total throughput (in + out tok/s, ~98% input) climbs 3.2× while goodput collapses to 5%.'
---

If you only look at an aggregate throughput chart, the baseline production [`Qwen3.6-35B-A3B-FP8`](https://huggingface.co/Qwen/Qwen3.6-35B-A3B-FP8) deployment on two NVIDIA L4 GPUs looked like it was scaling gracefully. As traffic increased, total tokens processed per second climbed steadily—jumping more than **3×** at peak load.

Meanwhile, real users were staring at frozen chat streams and ten-minute timeouts.

At that exact throughput peak—still less than a fifth of historical production traffic—only **5% of requests** actually delivered an acceptable experience. The rest waited minutes for the first word, crawled at roughly one token per second, or timed out completely ([**Fig. 1**](#fig-1)).

That gap between healthy-looking throughput and broken user experience is the central trap of LLM serving. This post kicks off a **six-part empirical playbook** backed by open-source benchmark code on GitHub ([`hfawaz/vllm-benchmark`](https://github.com/hfawaz/vllm-benchmark)), tracking how this production workload moved from **5% to 70% goodput**.

Before touching a single vLLM flag, the first step was fixing how performance is measured and diagnosing _why_ the baseline deployment collapsed.

<figure class="anim-figure" id="fig-1">
  <div
    class="anim-stage"
    data-vllm-chart="hero-loop"
    role="region"
    aria-label="Looping animation showing throughput climbing 3.2x while user goodput collapses to 5%"
  >
    <p><strong>Why Throughput Lies:</strong> As traffic rises from light to heavy load, throughput (in + out tok/s) climbs 3.2× (865 → 2,740 tok/s) while user-facing goodput collapses from 52% to 5%.</p>
  </div>
  <figcaption>
    <strong>Fig. 1 · Why throughput lies.</strong> Under rising load on the 2× NVIDIA L4 baseline, total throughput (input + output tokens/s) climbs 3.2× while goodput—the share of users meeting latency targets—drops to 5%.
  </figcaption>
</figure>

## The Building Blocks of LLM Serving

Before diving into the baseline numbers, let's establish the shared vocabulary used across all six parts of this series. Readers already comfortable with vLLM, prefill vs. decode, and goodput can [jump straight to the baseline diagnosis →](#the-baseline-collapse).

### What Is vLLM?

Running a language model for one user in a Python script is straightforward. Serving dozens of concurrent users on shared GPUs is a much harder systems problem: prompts have wildly different lengths, replies finish at unpredictable times, and GPU memory fragments quickly.

**[vLLM](https://docs.vllm.ai/en/stable/)** is an open-source serving engine built to keep GPUs busy across concurrent users. Instead of processing requests one at a time, it groups active users dynamically using **[continuous batching](https://www.usenix.org/conference/osdi22/presentation/yu)** and manages GPU memory in compact reusable pages via **[PagedAttention](https://arxiv.org/abs/2309.06180)**. [**Fig. 2**](#fig-2) contrasts sequential serving against continuous batching on a single timeline.

<figure class="anim-figure" id="fig-2">
  <div
    class="anim-stage"
    data-vllm-chart="vllm-batching"
    role="region"
    aria-label="Unified timeline animation comparing sequential serving against vLLM continuous batching"
  >
    <p><strong>Sequential serving vs. vLLM continuous batching:</strong> Under sequential serving, Users 2 and 3 wait in queue until User 1 finishes (9.8 s total). With vLLM continuous batching, all three stream concurrently and finish in 4.8 s.</p>
  </div>
  <figcaption>
    <strong>Fig. 2 · Sequential serving vs. vLLM continuous batching.</strong> Serving three concurrent users one at a time leaves later users waiting in queue; continuous batching serves all three together on the same GPUs and finishes roughly twice as fast.
  </figcaption>
</figure>

### Prefill, Decode, and the KV Cache

Every LLM request runs in **two distinct phases**: **prefill** reads the entire input prompt in one compute-heavy parallel pass before emitting the first token, and **decode** generates the reply one token at a time. (For an intuitive visual walkthrough of the Transformer attention math behind this, see Jay Alammar's [_The Illustrated Transformer_](https://jalammar.github.io/illustrated-transformer/).)

To avoid re-reading the prompt on every generated word, vLLM stores the model's intermediate "working notes" in GPU memory—the **KV cache**. When a subsequent request starts with the same system prompt, tool schema, or document, **[automatic prefix caching](https://docs.vllm.ai/en/stable/features/automatic_prefix_caching/)** reuses those saved KV blocks instead of recomputing prefill from scratch.

### Throughput, TTFT, TPOT, and Goodput

Following the [DistServe](https://arxiv.org/abs/2401.09670) serving framework, evaluating production LLM serving requires separating raw server volume from per-user responsiveness:

<div class="metric-defs">
  <div class="metric-def-row">
    <span class="metric-def-term">Throughput</span>
    <span>Total tokens processed per second across the server—combining both input (prompt) tokens and output (generated) tokens—without measuring how long any individual user waited.</span>
  </div>
  <div class="metric-def-row">
    <span class="metric-def-term">Time-to-First-Token (TTFT)</span>
    <span>How long a user waits from sending a prompt until the first word appears—governed by queueing and prefill.</span>
  </div>
  <div class="metric-def-row">
    <span class="metric-def-term">Time-Per-Output-Token (TPOT)</span>
    <span>Average gap between generated tokens once streaming begins (33.3 ms/token equals 30 tokens/second).</span>
  </div>
  <div class="metric-def-row">
    <span class="metric-def-term">Goodput</span>
    <span>The percentage of requests that satisfy <strong>both</strong> the TTFT and TPOT latency targets. Passing only one still feels broken to the user.</span>
  </div>
</div>

In this production deployment, the latency targets are **TTFT ≤ 5 seconds** and **TPOT ≤ 33.3 ms (`≥ 30 tok/s`)**, with a service goal of **≥ 95% goodput**:

- **Why 30 tokens/second (`33.3 ms` TPOT):** A meta-analysis of adult silent reading ([Brysbaert, 2019](https://doi.org/10.1016/j.jml.2019.104047)) puts average non-fiction reading speed around **238 words per minute** (~4 words/s, or roughly **5–6 tokens/s**). Streaming at 30 tok/s stays roughly **5× faster than average reading speed**—smooth even for fast skimmers without over-provisioning GPUs for imperceptible speedups.
- **Why 5 seconds TTFT:** Classic usability research ([Nielsen, 1993](https://www.nngroup.com/articles/response-times-3-important-limits/)) places **~10 seconds** as the upper threshold before users lose focus and switch away from a task. Keeping first-token wait under **5 seconds** preserves interactive flow even on long-context enterprise prompts.

## The Baseline Collapse

With those metrics defined, [**Fig. 3**](#fig-3) and [**Table 1**](#table-1) summarize the baseline [`Qwen3.6-35B-A3B-FP8`](https://huggingface.co/Qwen/Qwen3.6-35B-A3B-FP8) deployment running on two 24 GB NVIDIA L4 GPUs across three arrival rates under realistic production traffic.

<figure class="article-figure" id="fig-3">
  <div class="article-figure-frame">
    <img src="/figures/vllm-part1-goodput.svg" width="640" height="276" alt="Combined chart with a green left Y-axis showing total throughput climbing 3.2x from 865 to 2,740 tokens per second and a terracotta right Y-axis showing goodput collapsing from 52% to 41% to 5% with 7 timeouts." />
  </div>
  <figcaption>
    <strong>Fig. 3 · Total Throughput vs. Goodput on the 2× L4 baseline.</strong> <em>Total throughput</em> (green bars, left axis) counts all processed tokens—here ~98% are <strong>input prompt tokens</strong> read during prefill. <em>Goodput</em> (terracotta line, right axis) is the share of requests passing both user targets (TTFT ≤ 5 s and TPOT ≤ 33.3 ms).
  </figcaption>
</figure>

<figure class="table-figure" id="table-1">
  <div
    class="table-wrap"
    tabindex="0"
    role="region"
    aria-label="Table 1: Baseline throughput, latency, and goodput across arrival rates"
  >
    <table>
      <thead>
        <tr>
          <th>Arrival Rate</th>
          <th class="num">Total Throughput*</th>
          <th class="num">Median Wait (TTFT)</th>
          <th class="num">Median Stream (TPOT)</th>
          <th class="num">Goodput</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td><strong>0.025 RPS</strong> (very light)</td>
          <td class="num">865 tok/s</td>
          <td class="num">2.5 s</td>
          <td class="num">16 ms</td>
          <td class="num"><strong>52%</strong></td>
        </tr>
        <tr>
          <td><strong>0.05 RPS</strong> (light)</td>
          <td class="num">1,713 tok/s</td>
          <td class="num">3.9 s</td>
          <td class="num">23 ms</td>
          <td class="num"><strong>41%</strong></td>
        </tr>
        <tr>
          <td><strong>0.10 RPS</strong> (18% of prod)</td>
          <td class="num">2,740 tok/s</td>
          <td class="num">190 s</td>
          <td class="num">96 ms</td>
          <td class="num"><strong>5%</strong> (7 timeouts)</td>
        </tr>
      </tbody>
    </table>
  </div>
  <figcaption>
    <strong>Table 1 · Calibrated 2× NVIDIA L4 baseline across three arrival rates.</strong> *Total throughput combines input and output tokens (~98% input prefill; generated output was only 18–42 tok/s). All 7 failures at 0.10 RPS hit the 600-second ingress timeout.
  </figcaption>
</figure>

As [**Table 1**](#table-1) shows, even at one request every 40 seconds (`0.025 RPS`), nearly half of requests missed the latency targets. Pushing load to `0.10 RPS` drove median wait times past three minutes and caused seven 10-minute timeouts.

## Real Production Traffic Is Bimodal and Bursty

Public LLM serving benchmarks—such as the automated serving suites tracked on vLLM's public [Performance Dashboard](https://docs.vllm.ai/en/stable/benchmarking/dashboard/) (which evaluate TTFT, TPOT, and throughput on short conversational datasets like ShareGPT or fixed-length synthetic traffic under steady arrivals)—look very different from heavy-tailed enterprise traffic.

Across a month of working-hour production traffic, two opposite workloads collided on the same GPUs: frequent short prompts generating rich answers, and a smaller wave of massive document-analysis prompts returning short answers yet dominating nearly all prompt-reading compute. [**Fig. 4**](#fig-4) replays a full 10-minute production window to show how sharply requests, output tokens, and input tokens diverge.

<figure class="anim-figure" id="fig-4">
  <div
    class="anim-stage"
    data-vllm-chart="traffic-shape"
    role="region"
    aria-label="Animation of a 10-minute production traffic window showing short prompts carrying 75% of outputs while long bursty prompts carry 94% of input tokens"
  >
    <p><strong>10 minutes of production traffic (~330 requests):</strong> Short prompts (≤ 32k) make up ~70% of requests and ~75% of output tokens, while bursty long prompts (&gt; 32k) carry ~94% of all input tokens.</p>
  </div>
  <figcaption>
    <strong>Fig. 4 · A 10-minute window of production traffic (~330 requests at 0.552 RPS).</strong> Short prompts (≤ 32k tokens) represent the majority of requests and generated output, while bursty long prompts (&gt; 32k tokens) consume ~94% of prompt-reading compute.
  </figcaption>
</figure>

## Four Compounding Bottlenecks on 2× NVIDIA L4

Inspecting live memory usage and per-request latency traces isolated **four bottlenecks** stacking together.

### 1. Severe KV-Cache Starvation

As documented in the [vLLM launch post](https://blog.vllm.ai/2023/06/20/vllm.html) and [vLLM V1 architecture overview](https://blog.vllm.ai/2025/01/27/v1-alpha-release.html), finite GPU memory for the KV cache is the primary concurrency bottleneck in LLM serving: once physical KV blocks run out, incoming prompts stall in the waiting queue and active requests risk preemption and recomputation.

On two 24 GB NVIDIA L4 GPUs, model weights alone occupy **17.2 GiB per GPU**, leaving just **2.62 GiB per GPU** for the KV cache—roughly **267,000 tokens total**. Because the deployment supports 262k-token contexts, a single giant document prompt can swallow over 80% of all KV memory, driving utilization to 99% and trapping tiny chat questions in multi-minute queues.

### 2. Chunked Prefill Freezes Live Replies

On a quiet GPU, this deployment streams at **82 tokens per second**—well ahead of the 30 tok/s target.

To stop long prompts from locking the GPU for a full minute, vLLM enables **[chunked prefill](https://docs.vllm.ai/en/stable/configuration/optimization/#chunked-prefill)**, slicing long prompts into 4,096-token chunks interleaved with active replies. On two L4s, however, even one 4,096-token chunk freezes active decode streams noticeably—stretching real baseline replies to roughly **1 token per second** (and [**Fig. 5**](#fig-5) illustrates the stall effect at a slightly brisker 0.5 s/token pace so the freeze-and-drip cadence is easy to follow).

<figure class="anim-figure" id="fig-5">
  <div
    class="anim-stage"
    data-vllm-chart="chunk-stall-loop"
    role="region"
    aria-label="Looping animation comparing smooth 82 tokens per second streaming on a quiet GPU against chunk-stalled decoding behind 4,096-token prefill chunks"
  >
    <p><strong>Prefill chunk stalls:</strong> On an idle GPU, replies stream cleanly at 82 tok/s. Behind a long prompt’s 4,096-token prefill chunks, active replies stall on every chunk—violating the 33.3 ms TPOT target.</p>
  </div>
  <figcaption>
    <strong>Fig. 5 · How prefill chunks freeze active replies.</strong> In the <em>Quiet GPU</em> panel, decoding runs at 82 tok/s. In the <em>Shared GPU</em> panel, each 4,096-token prefill chunk blocks token output—shown here at an illustrative ~0.5 s/token pace (~2 tok/s, already 15× slower than the 33.3 ms SLO; worst-case baseline stalls reached ~1 s/token).
  </figcaption>
</figure>

### 3. Prefix Caching Collapsed to Nearly Zero

Production traffic naturally shares heavy prefixes—system prompts, tool schemas, and multi-turn histories regularly reach **60–80% reuse** in production logs. Yet the baseline 2× L4 server recorded **`0.0%–0.3%`** actual cache hits.

Two separate issues erased nearly every hit:

- **The 1,056-token hybrid block floor:** Because [`Qwen3.6-35B-A3B-FP8`](https://huggingface.co/Qwen/Qwen3.6-35B-A3B-FP8) mixes linear-attention and full-attention layers, the baseline vLLM version forced **[automatic prefix caching](https://docs.vllm.ai/en/stable/features/automatic_prefix_caching/)** blocks to be **1,056 tokens wide**. Any shared prompt shorter than 1,056 tokens could never fill a complete block and produced zero hits.
- **Instant KV eviction:** Even for long prompts that _did_ fill blocks, the 267k-token KV pool could not hold two large sessions at once. When a 168k prompt arrived after a 144k prompt, their combined 312k tokens exceeded capacity—wiping the first session from memory before its follow-up turn arrived.

### 4. The Raw Hardware Prefill Wall

Finally, two 72 W PCIe L4 GPUs have a hard compute ceiling: even on an empty server, uncached prefill runs at roughly **3,000–5,150 tokens/second**, putting the 5-second uncached TTFT limit around **22,000 tokens**. [**Fig. 6**](#fig-6) plots the production prompt-length distribution against that wall.

<figure class="article-figure" id="fig-6">
  <div class="article-figure-frame">
    <img src="/figures/vllm-part1-prefill-wall.svg" width="640" height="268" alt="Static survival curve showing the share of production prompts exceeding each token length against a vertical dashed line at 22,000 tokens marking the 5-second uncached prefill ceiling on two L4 GPUs, leaving roughly 35% of prompts unreachable without prefix caching." />
  </div>
  <figcaption>
    <strong>Fig. 6 · Production prompt-length tail vs. the 5-second uncached prefill limit on 2× L4.</strong> Without a prefix-cache hit, roughly <strong>35% of production prompts</strong> exceed ~22k tokens and cannot finish prefill within 5 seconds—even on an empty server.
  </figcaption>
</figure>

This is why **[prefix caching](https://docs.vllm.ai/en/stable/features/automatic_prefix_caching/)** is indispensable on L4 hardware: when a **144k-token prompt** hits the prefix cache, it bypasses the compute wall completely and starts answering in **~1.3 seconds** instead of nearly a minute.

## Benchmarking Rules That Kept Experiments Honest

Before starting optimizations, three rules were enforced in the open-source GitHub benchmark runner ([`hfawaz/vllm-benchmark`](https://github.com/hfawaz/vllm-benchmark)) so every comparison stayed fair:

1. **Test realistic bimodal, bursty traffic:** Screen changes with fast synthetic micro-tests first, then validate winners under the real heavy-tailed prompt distribution and bursty arrival pattern shown in [**Fig. 4**](#fig-4).
2. **Isolate every run cleanly:** Disable autoscaling, verify zero restarts, and flush both GPU and host-RAM caches between load steps.
3. **Compare equal GPU budgets (the iso-GPU rule):** Never compare a 4-GPU server against a single 2-GPU server. Always pit **4 GPUs against 4 GPUs** and **8 GPUs against 8 GPUs**.

## What Comes Next

With an honest baseline ([**Fig. 3**](#fig-3), [**Table 1**](#table-1)) and all four bottlenecks clear, the roadmap writes itself: reclaim KV memory, revive prefix caching, shield short chats from long-prompt stalls, and scale intelligently across PCIe GPUs.

In **Part 2**, the investigation stays on a single 2× L4 node—showing why turning **off** Expert Parallelism beat hand-tuned Triton GPU kernels, and how upgrading vLLM unlocked **34–79× higher prefix-cache hit rates** via CPU KV offloading and finer hybrid cache blocks.

## References

<ol class="references-list">
  <li>Kwon, W., Li, Z., Zhuang, S., Sheng, Y., Zheng, L., Yu, C. H., Gonzalez, J. E., Zhang, H., &amp; Stoica, I. (2023). <em>Efficient Memory Management for Large Language Model Serving with PagedAttention</em> (SOSP 2023). <a href="https://arxiv.org/abs/2309.06180">arXiv:2309.06180</a></li>
  <li>Yu, G.-I., Jeong, J. S., Kim, G.-W., Kim, S., &amp; Chun, B.-G. (2022). <em>Orca: A Distributed Serving System for Transformer-Based Generative Models</em> (USENIX OSDI 2022). <a href="https://www.usenix.org/conference/osdi22/presentation/yu">USENIX OSDI ’22</a></li>
  <li>Zhong, Y., Liu, S., Chen, J., Hu, J., Zhu, Y., Liu, X., Jin, X., &amp; Zhang, H. (2024). <em>DistServe: Disaggregating Prefill and Decoding for Goodput-optimized Large Language Model Serving</em> (USENIX OSDI 2024). <a href="https://arxiv.org/abs/2401.09670">arXiv:2401.09670</a></li>
  <li>vLLM Blog — <a href="https://blog.vllm.ai/2023/06/20/vllm.html"><em>vLLM: Easy, Fast, and Cheap LLM Serving with PagedAttention</em> (2023)</a> and <a href="https://blog.vllm.ai/2025/01/27/v1-alpha-release.html"><em>Inside vLLM V1: High-Performance LLM Serving</em> (2025)</a>.</li>
  <li>vLLM Documentation &amp; Benchmarks — <a href="https://docs.vllm.ai/en/stable/">Overview</a>, <a href="https://docs.vllm.ai/en/stable/benchmarking/dashboard/">Performance Dashboard</a>, <a href="https://docs.vllm.ai/en/stable/configuration/optimization/#chunked-prefill">Chunked Prefill</a>, and <a href="https://docs.vllm.ai/en/stable/features/automatic_prefix_caching/">Automatic Prefix Caching</a>.</li>
  <li>Alammar, J. <em>The Illustrated Transformer</em>. <a href="https://jalammar.github.io/illustrated-transformer/">jalammar.github.io/illustrated-transformer</a></li>
  <li>Brysbaert, M. (2019). <em>How many words do we read per minute? A review and meta-analysis of reading rate</em>. Journal of Memory and Language, 109, 104047. <a href="https://doi.org/10.1016/j.jml.2019.104047">doi:10.1016/j.jml.2019.104047</a></li>
  <li>Nielsen, J. (1993). <em>Response Times: The 3 Important Limits</em> (Usability Engineering). <a href="https://www.nngroup.com/articles/response-times-3-important-limits/">Nielsen Norman Group</a></li>
  <li>Qwen Team. <em>Qwen3.6-35B-A3B-FP8</em> model checkpoint. <a href="https://huggingface.co/Qwen/Qwen3.6-35B-A3B-FP8">Hugging Face</a></li>
  <li>Ismail Fawaz, H. <em>vllm-benchmark</em> — open-source benchmark suite, configs, and study logs on GitHub. <a href="https://github.com/hfawaz/vllm-benchmark">github.com/hfawaz/vllm-benchmark</a></li>
</ol>
