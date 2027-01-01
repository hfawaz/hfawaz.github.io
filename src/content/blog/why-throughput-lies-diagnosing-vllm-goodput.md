---
title: 'Why Throughput Lies: Diagnosing Why Our vLLM Deployment Collapsed to 5% Goodput'
summary: 'Aggregate tokens per second climbed 3.2× while user-facing goodput collapsed from 52% to 5%. A ground-up guide to LLM serving fundamentals, why real production traffic breaks naive benchmarks, and the four bottlenecks behind our baseline collapse.'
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
  height: 258
  alt: 'Side-by-side bar charts comparing total throughput (mostly input tokens) climbing 3.2x from 865 to 2,740 tokens per second while goodput drops from 52% to 41% to 5% with 7 timeouts.'
  caption: 'Fig. 1 · Total throughput (input + output tokens processed, ~98% input) climbs 3.2× while goodput—the share of requests that both start fast and stream smoothly—collapses to 5%.'
---

If you only look at an aggregate throughput dashboard, our baseline `Qwen3.6-35B-A3B-FP8` deployment on two NVIDIA L4 GPUs looked like it was scaling gracefully. As traffic increased, total tokens processed per second climbed steadily—jumping more than **3×** at peak load.

Meanwhile, real users were staring at frozen chat streams and ten-minute timeouts.

At that exact throughput peak—still less than a fifth of our historical production traffic—only **5% of requests** actually delivered an acceptable experience. The rest waited minutes for the first word, crawled at one token per second, or timed out completely.

That gap between healthy-looking throughput and broken user experience is the central trap of LLM serving. This post kicks off a **six-part empirical playbook** based on our open-source benchmark study in [`hfawaz/vllm-benchmark`](https://github.com/hfawaz/vllm-benchmark), where we took this exact workload from **5% to 70% goodput** step by step.

Before touching a single vLLM flag, we had to fix how we measured the system and understand _why_ it was failing.

<div
  class="vllm-hero-anim"
  data-vllm-chart="hero-loop"
  role="region"
  aria-label="Looping animation contrasting rising throughput with collapsing user goodput"
>
  <p><strong>Why Throughput Lies:</strong> As traffic increases from light to heavy load, dashboard throughput climbs 3.2× (865 → 2,740 tok/s) while user-facing goodput collapses from 52% to 5%.</p>
</div>

## The Building Blocks of LLM Serving

Before diving into our numbers, let's establish the shared vocabulary we will use across all six parts of this series. If you are already comfortable with vLLM, prefill vs. decode, and goodput, feel free to jump right past the basics.

<div class="guide-skip-bar">
  <span><strong>Reading guide:</strong> New to LLM serving? Read the three short sections below. Already familiar with vLLM, TTFT, TPOT, and goodput?</span>
  <a href="#the-baseline-collapse">Skip to the baseline diagnosis →</a>
</div>

### What Is vLLM?

Loading a large language model in a Python script works fine for one user at a time. Serving dozens of concurrent users on expensive GPUs is a completely different systems problem: prompts arrive at different lengths, answers finish at unpredictable times, and GPU memory fills up fast.

**[vLLM](https://docs.vllm.ai/)** is the most widely used open-source serving engine built to solve that problem. Think of it as the web server and scheduler sitting in front of your GPUs. Instead of processing one request from start to finish before starting the next, vLLM batches active users together dynamically (**continuous batching**) and manages GPU memory in small reusable pages (**PagedAttention**) so GPUs stay busy without wasting memory.

### How an LLM Answers a Request: Prefill, Decode, and the KV Cache

Every LLM request goes through **two very different phases**, and almost every serving bottleneck comes from how those two phases collide:

1. **Prefill (reading the prompt):** First, the model reads your entire input prompt in one big parallel pass to understand the context and produce the very first output token. Prefill is **compute-bound**—longer prompts mean dramatically more GPU math before a single word appears.
2. **Decode (writing the answer):** Next, the model generates the reply **one token at a time** (roughly three-quarters of a word per token). Because each new token depends on the previous one, decode cannot run all output tokens in parallel—it is mostly limited by how fast the GPU can move weights and memory around.

To avoid re-reading your entire prompt from scratch for every single output word, the engine stores the model's intermediate "working notes" from prefill inside GPU memory. That memory is called the **KV cache** (key-value cache).

The KV cache grows with prompt length—a massive prompt consumes a huge slice of GPU memory. Even better, if two requests begin with the exact same instructions or document, **prefix caching** lets vLLM reuse those saved working notes instead of running prefill all over again.

### The Three Metrics That Matter: TTFT, TPOT, and Goodput

When teams benchmark an LLM deployment, they often look at **aggregate throughput** (`tokens/second` across the whole server). The problem is that throughput mixes input and output tokens together and completely ignores how long individual users waited.

To measure what a human actually experiences, we track three metrics:

<div class="concept-cards">
  <div class="concept-card">
    <p class="concept-card-kicker">01 · Responsiveness</p>
    <h4 class="concept-card-title">TTFT</h4>
    <p><strong>Time-to-First-Token.</strong> How long a user waits from hitting send until the first word appears. Dominated by queueing and prefill.</p>
  </div>
  <div class="concept-card">
    <p class="concept-card-kicker">02 · Smoothness</p>
    <h4 class="concept-card-title">TPOT</h4>
    <p><strong>Time-Per-Output-Token.</strong> The average gap between generated tokens once streaming starts. At 33 ms per token (~30 tok/s), text flows faster than reading speed.</p>
  </div>
  <div class="concept-card">
    <p class="concept-card-kicker">03 · User Reality</p>
    <h4 class="concept-card-title">Goodput</h4>
    <p>The percentage of requests that meet <strong>both</strong> latency targets—starting fast enough <em>and</em> streaming smoothly enough.</p>
  </div>
</div>

In our production service, a request only counts as **good** if it starts within **5 seconds** (`TTFT ≤ 5 s`) **and** streams at **30+ tokens per second** (`TPOT ≤ 33.3 ms`). Our goal is **≥ 95% goodput**.

Passing one target while failing the other still feels broken: a reply that starts in one second and then freezes for a full second between words is a terrible user experience.

## The Baseline Collapse

With those building blocks in place, here is what happened when we tested our baseline deployment (`Qwen3.6-35B-A3B-FP8` running on two 24 GB NVIDIA L4 GPUs) across three traffic levels—using realistic prompts sampled from a month of production traffic.

<figure class="article-figure">
  <div class="article-figure-frame">
    <img src="/figures/vllm-part1-goodput.svg" width="640" height="258" alt="Side-by-side bar charts comparing total throughput climbing 3.2x from 865 to 2,740 tokens per second while goodput drops from 52% to 41% to 5% with 7 timeouts." />
  </div>
  <figcaption>
    <strong>Fig. 1 · Throughput vs. Goodput on our 2× L4 baseline.</strong> <em>Total throughput</em> counts every token processed by the server—here ~98% of those tokens are <strong>input prompt tokens</strong> read during prefill, not text streamed to users. <em>Goodput</em> is the share of requests passing both user-facing targets (TTFT ≤ 5 s and TPOT ≤ 33.3 ms). As load rises, throughput climbs 3.2× while goodput collapses to 5%.
  </figcaption>
</figure>

A quick look at the median numbers shows why the throughput chart was so misleading:

<div
  class="table-wrap"
  tabindex="0"
  role="region"
  aria-label="Baseline throughput, latency, and goodput across arrival rates"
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

_\*Total throughput includes both input and output tokens. Because prompts are vastly longer than replies here, roughly 98% of that number is input prefill—output generation was only 18 to 42 tok/s._

Two things immediately jumped out. First, even at **one request every 40 seconds** (`0.025 RPS`), nearly half of all users missed our latency target. Second, pushing to just `0.10 RPS` drove median wait times past **three minutes** and triggered 10-minute timeouts.

Why did the server fall off a cliff so early? Because real production traffic looks nothing like a textbook benchmark.

## Real Production Traffic Is Bimodal and Bursty

Most public LLM benchmarks send uniform, short prompts arriving at a smooth, steady pace. When we analyzed a month of real working-hour traffic, we saw two patterns that break every naive assumption:

- **Two opposite workloads share the same GPUs.** Most requests are relatively short prompts that ask for rich, multi-paragraph answers. A smaller minority are huge document-analysis prompts that return just a few sentences—yet those massive prompts dominate almost all of the GPU's prompt-reading work.
- **Traffic arrives in waves, not evenly.** Users do not space themselves neatly like a metronome. Requests cluster together in bursts, slamming the server all at once.

When both workloads share the same GPUs, a small wave of giant prompts can hijack the entire cluster and stall responses for the short-prompt majority. Explore that split—and toggle between real bursty arrivals and a steady textbook benchmark—below:

<figure class="vllm-viz" data-vllm-chart="bimodal-burst">
  <div class="vllm-viz-head">
    <div>
      <p class="vllm-viz-kicker">INTERACTIVE VISUALIZER 01 · TRAFFIC SHAPE</p>
      <h3 class="vllm-viz-title">The Bimodal Split &amp; Bursty Arrivals</h3>
      <p class="vllm-viz-subtitle">Short prompts drive most output generation, while a minority of long prompts consume almost all prompt-reading compute—and arrive in bursts.</p>
    </div>
  </div>
  <div class="vllm-viz-body">
    <p><strong>Summary:</strong> Short prompts (≤ 32k tokens) make up 70% of requests and 75% of output tokens, but only 6% of input tokens. Long prompts (&gt; 32k tokens) make up 30% of requests yet carry 94% of all input tokens. At 0.10 RPS, incoming prompt load overtakes 2× L4 prefill capacity.</p>
  </div>
  <div class="vllm-viz-foot">
    Derived from 30 days of working-hour production traffic statistics. Click any RPS level or replay the arrival stream to see burst clustering.
  </div>
</figure>

## Four Compounding Bottlenecks on 2× NVIDIA L4

Inspecting live server logs, GPU memory allocation, and individual request traces revealed **four bottlenecks** stacking on top of each other.

### 1. Severe KV-Cache Starvation

Remember that a GPU has to hold both the **model weights** and the **KV cache** (the working notes for active conversations) in VRAM at the same time.

Our model weights alone consume **17.2 GiB on each 24 GB L4 GPU**. Once PyTorch runtime overhead and execution buffers are reserved, only **2.62 GiB per GPU** is left for the KV cache—enough for roughly **267,000 tokens total**.

That sounds large until you realize our deployment supports contexts up to 262,000 tokens. **One single giant prompt can swallow over 80% of the entire server's KV memory.** As soon as memory hits 99% full, vLLM cannot admit new work—so tiny 200-word questions get trapped waiting minutes in line behind a single massive document.

### 2. Prefill Chunks Freeze Live Answers

You might assume two L4 GPUs simply cannot generate text fast enough to hit 30 tokens per second. Our request traces proved the opposite: on a quiet GPU, this exact deployment streams at **82 tokens per second**—more than twice as fast as our target.

So why did a tiny 51-token question crawl at **1 token per second** under load?

To keep giant prompts from monopolizing the GPU for a full minute straight, vLLM uses **chunked prefill**: it slices long prompts into chunks (4,096 tokens at a time) and interleaves them with active replies. The catch is that on two L4 GPUs, processing just _one_ 4,096-token chunk still takes **roughly one full second**. While the GPU crunches that chunk, **every active user's streaming reply freezes completely**.

Watch the difference in real time—and click individual requests from our baseline trace to see how each one failed:

<figure class="vllm-viz" data-vllm-chart="chunk-stall">
  <div class="vllm-viz-head">
    <div>
      <p class="vllm-viz-kicker">INTERACTIVE VISUALIZER 02 · STREAMING STALLS</p>
      <h3 class="vllm-viz-title">Live Chunk-Stall Demo &amp; Request Inspector</h3>
      <p class="vllm-viz-subtitle">Press play to compare a smooth uncongested reply against one frozen behind 4,096-token prefill chunks, then inspect six real requests from our baseline run.</p>
    </div>
  </div>
  <div class="vllm-viz-body">
    <p><strong>Summary:</strong> On an idle GPU, Req #0 streamed at 82 tok/s (13 ms TPOT). Under load, Req #44 (just 51 input tokens) started in 1.6 s but stalled to 1 tok/s (992 ms TPOT) behind Req #43’s 180k-token prompt chunks, while Req #15 (355 tokens) waited 167 s in a full KV queue.</p>
  </div>
  <div class="vllm-viz-foot">
    Real per-request timings captured on our 2× L4 baseline. Respects your browser’s reduced-motion preference.
  </div>
</figure>

### 3. Prefix Caching Collapsed to Nearly Zero

In real production traffic, users constantly reuse shared system prompts, tool definitions, and conversation histories. Across a month of production logs, prefix-cache reuse regularly climbed past **60–80%** during busy periods.

Yet on our baseline 2× L4 server, actual server-side cache hits flatlined between **0.0% and 0.3%**—even when we deliberately sent prompts with heavy shared prefixes.

Two hidden issues erased almost every cache hit:

1. **Oversized cache blocks:** Our model uses a hybrid architecture mixing linear-attention layers with standard attention layers. To keep both memory layouts aligned, our baseline vLLM version forced cache blocks to be **1,056 tokens wide**. Any shared prompt shorter than 1,056 tokens could never match a single block.
2. **Instant eviction:** Even when a long prompt _did_ cache, the tiny 267k-token KV pool could not hold two large sessions at once—the second giant prompt immediately evicted the first before any follow-up turn could reuse it.

Scrub the production reuse curve and step through the memory eviction sequence below:

<figure class="vllm-viz" data-vllm-chart="prefix-cdf">
  <div class="vllm-viz-head">
    <div>
      <p class="vllm-viz-kicker">INTERACTIVE VISUALIZER 03 · LOST PREFIX REUSE</p>
      <h3 class="vllm-viz-title">Expected Production Cache Reuse vs. Baseline Reality</h3>
      <p class="vllm-viz-subtitle">Real production traffic has strong prefix reuse, yet our baseline server converted almost none of it into cache hits.</p>
    </div>
  </div>
  <div class="vllm-viz-body">
    <p><strong>Summary:</strong> Observed production prefix-cache reuse reached 15% at the median and 79.5% at P90, yet baseline 2× L4 hit rates stayed between 0.0% and 0.3% due to 267k-token KV evictions and a 1,056-token hybrid block alignment floor.</p>
  </div>
  <div class="vllm-viz-foot">
    Based on 30 days of production cache observations (8,700+ snapshots) compared against calibrated 2× L4 baseline sweeps.
  </div>
</figure>

### 4. The Raw Hardware Prefill Ceiling

Finally, there is a hard physics limit. NVIDIA L4s are compact, power-efficient 72 W GPUs connected over standard PCIe—not high-wattage data-center training chips with NVLink.

Even with **zero queue** and **one user alone on the server**, two L4s read uncached prompts at roughly **3,000 to 5,150 tokens per second**. Do the quick math for a 5-second TTFT target: `~4,400 tok/s × 5 s ≈ 22,000 tokens`.

Any uncached prompt longer than roughly **22k tokens** is **physically incapable** of starting within 5 seconds on two L4s, no matter how cleverly you tune the scheduler. And because roughly a third of our production prompts sit beyond that line, prefix caching—or more prefill compute—is mandatory.

Drag the prefill-speed slider below to see how hardware speed and SLO targets shift the unreachable zone:

<figure class="vllm-viz" data-vllm-chart="tail-ceiling">
  <div class="vllm-viz-head">
    <div>
      <p class="vllm-viz-kicker">INTERACTIVE VISUALIZER 04 · HARDWARE PHYSICS</p>
      <h3 class="vllm-viz-title">Prompt-Length Tail vs. Uncached Prefill Ceiling</h3>
      <p class="vllm-viz-subtitle">Adjust prefill speed or switch the TTFT target to see what share of prompts cannot mathematically pass without a cache hit.</p>
    </div>
  </div>
  <div class="vllm-viz-body">
    <p><strong>Summary:</strong> Over a third of production prompts exceed 20k tokens and over a fifth exceed 64k tokens. At typical 2× L4 uncached prefill speeds (~4,400 tok/s) and a 5 s TTFT target, prompts above ~22k tokens (~34.5% of traffic) cannot pass without prefix caching.</p>
  </div>
  <div class="vllm-viz-foot">
    Click any milestone point on the curve to inspect its uncached wait time.
  </div>
</figure>

## Benchmarking Discipline: How We Stopped Fooling Ourselves

Diagnosing those four bottlenecks taught us an equally valuable lesson: **it is surprisingly easy to run a benchmark that flatters your server while lying about production.** Early on, we caught a trap that almost skewed our entire roadmap.

In one low-traffic diagnostic test, a massive **144,000-token prompt** miraculously started answering in **1.3 seconds**—nearly 30× faster than the hardware could physically read it.

It wasn't a sudden miracle. The default warmup option had silently replayed the _first prompt of our test dataset_ right before starting the clock, pre-loading all 144,000 tokens into the prefix cache. It proved two things at once: genuine prefix-cache hits completely shatter the L4 compute wall, **and** sloppy warmups can make a broken setup look superhuman.

To keep every experiment honest from that point forward, we locked in four simple rules (all automated in [`hfawaz/vllm-benchmark`](https://github.com/hfawaz/vllm-benchmark)):

1. **Always warm up with throwaway prompts.** Never let warmup requests overlap with the measured benchmark dataset, and use distinct random seeds across test cells so one run never inherits another run's cache.
2. **Test in two stages.** Run fast synthetic micro-tests first to isolate raw prefill and decode speed, then validate promising winners under realistic bimodal, bursty production traffic.
3. **Keep clusters strictly isolated and fixed.** Disable autoscaling during benchmarks, verify zero pod restarts, and flush both GPU and host-RAM caches cleanly between load steps.
4. **Compare equal GPU budgets (the iso-GPU rule).** Never compare a 4-GPU server against a single 2-GPU server and call it an architecture win. Always pit **4 GPUs against 4 GPUs** (for example, one 4-GPU pod vs. two 2-GPU replicas) and **8 GPUs against 8 GPUs**.

## What Comes Next

With an honest baseline and all four bottlenecks exposed, the mission was clear: reclaim KV memory, revive prefix caching, shield short interactive chats from long-prompt stalls, and scale intelligently across PCIe GPUs.

In **Part 2**, we stay on a single 2× L4 node and test what actually moves the needle—busting two popular optimization myths (why turning **off** Expert Parallelism beat hand-tuned Triton GPU kernels) and showing how upgrading vLLM unlocked **34–79× higher prefix-cache hit rates** via CPU KV offloading and finer hybrid cache blocks.
