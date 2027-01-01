---
title: 'Why Throughput Lies: Diagnosing Why Our vLLM Deployment Collapsed to 5% Goodput'
summary: 'Total tokens per second climbed 3.2× while user-facing goodput collapsed from 52% to 5%. A visual, ground-up guide to LLM serving fundamentals, why real production traffic breaks naive benchmarks, and the four bottlenecks behind our baseline collapse.'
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
  alt: 'Single combined chart showing total throughput bars climbing 3.2x from 865 to 2,740 tokens per second while the goodput line collapses from 52% to 41% to 5% with 7 timeouts.'
  caption: 'Fig. 1 · Total throughput (input + output tokens processed, ~98% input) climbs 3.2× while goodput—the share of requests that both start fast and stream smoothly—collapses to 5%.'
---

If you only look at an aggregate throughput chart, our baseline [`Qwen3.6-35B-A3B-FP8`](https://huggingface.co/Qwen/Qwen3.6-35B-A3B-FP8) deployment on two NVIDIA L4 GPUs looked like it was scaling gracefully. As traffic increased, total tokens processed per second climbed steadily—jumping more than **3×** at peak load.

Meanwhile, real users were staring at frozen chat streams and ten-minute timeouts.

At that exact throughput peak—still less than a fifth of our historical production traffic—only **5% of requests** actually delivered an acceptable experience. The rest waited minutes for the first word, crawled at one token per second, or timed out completely.

That gap between healthy-looking throughput and broken user experience is the central trap of LLM serving. This post kicks off a **six-part empirical playbook** based on our open-source benchmark code on GitHub ([`hfawaz/vllm-benchmark`](https://github.com/hfawaz/vllm-benchmark)), where we took this workload from **5% to 70% goodput**.

Before touching a single vLLM flag, we had to fix how we measured the system and understand _why_ it was failing.

<div
  class="anim-card"
  data-vllm-chart="hero-loop"
  role="region"
  aria-label="Looping animation showing throughput climbing 3.2x while user goodput collapses to 5%"
>
  <p><strong>Why Throughput Lies:</strong> As traffic rises from light to heavy load, throughput (in + out tok/s) climbs 3.2× (865 → 2,740 tok/s) while user-facing goodput collapses from 52% to 5%.</p>
</div>

## The Building Blocks of LLM Serving

Before diving into our numbers, let's establish the shared vocabulary we will use across all six parts of this series. If you are already comfortable with vLLM, prefill vs. decode, and goodput, [jump straight to the baseline diagnosis →](#the-baseline-collapse).

### What Is vLLM?

Running a language model for one user in a Python script is straightforward. Serving dozens of concurrent users on shared GPUs is a much harder systems problem: prompts have wildly different lengths, replies finish at unpredictable times, and GPU memory fragments quickly.

**[vLLM](https://docs.vllm.ai/en/stable/)** is an open-source serving engine built to keep GPUs busy across concurrent users. Instead of processing requests one at a time, it groups active users dynamically using **[continuous batching](https://www.usenix.org/conference/osdi22/presentation/yu)** and slices GPU memory into compact reusable pages using **[PagedAttention](https://arxiv.org/abs/2309.06180)**.

<div
  class="anim-card"
  data-vllm-chart="vllm-batching"
  role="region"
  aria-label="Animation comparing one-at-a-time naive serving against vLLM continuous batching and PagedAttention"
>
  <p><strong>How vLLM serves multiple users:</strong> Naive serving queues users behind one another and wastes memory. vLLM batches active users together and packs GPU memory tightly into pages.</p>
</div>

### Prefill, Decode, and the KV Cache

Every LLM request runs in **two distinct phases**: **prefill** reads your entire prompt in one parallel GPU pass before emitting the first token, and **decode** writes the reply one token at a time. (For an intuitive walkthrough of the Transformer attention math behind this, see Jay Alammar's [_The Illustrated Transformer_](https://jalammar.github.io/illustrated-transformer/).)

To avoid re-reading the prompt on every generated word, vLLM saves the model's intermediate "working notes" in GPU memory—the **KV cache**. If a later request starts with the same instructions or document, **[automatic prefix caching](https://docs.vllm.ai/en/stable/features/automatic_prefix_caching/)** reuses those saved blocks instead of recomputing prefill.

<div
  class="anim-card"
  data-vllm-chart="prefill-decode-kv"
  role="region"
  aria-label="Animation showing prefill populating the KV cache, decode reading from it, and prefix caching skipping redundant prefill"
>
  <p><strong>Prefill, Decode, and Prefix Caching:</strong> Prefill reads all prompt tokens in parallel into the KV cache; decode writes output one token at a time; prefix caching skips prefill when prompts share an opening prefix.</p>
</div>

### TTFT, TPOT, and Goodput

Raw server throughput (`tok/s`) mixes input and output tokens together and hides individual user wait times. Following the [DistServe](https://arxiv.org/abs/2401.09670) serving framework, we measure user experience with three metrics:

<div class="metric-defs">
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
    <span>The percentage of requests that satisfy <strong>both</strong> your TTFT and TPOT latency targets.</span>
  </div>
</div>

Why did we choose **≤ 5 seconds TTFT** and **≤ 33.3 ms TPOT (`≥ 30 tok/s`)**, targeting **≥ 95% goodput**?

- **Why 30 tokens/second (`33.3 ms` TPOT):** A large meta-analysis of adult silent reading ([Brysbaert, 2019](https://doi.org/10.1016/j.jml.2019.104047)) puts average non-fiction reading speed around **238 words per minute** (~4 words/s, or roughly **5–6 tokens/s**). Streaming at 30 tok/s stays roughly **5× faster than average reading speed**—plenty fast for power readers and skimmers without overpaying for GPUs to chase imperceptible gains.
- **Why 5 seconds TTFT:** Classic human-computer interaction research ([Nielsen, 1993](https://www.nngroup.com/articles/response-times-3-important-limits/)) places **~10 seconds** as the limit before users lose focus and switch away from a task. Holding first-token wait under **5 seconds** keeps interactive long-context workflows feeling responsive without forcing users to abandon the tab.

<div
  class="anim-card"
  data-vllm-chart="ttft-tpot-goodput"
  role="region"
  aria-label="Animation showing three requests racing TTFT and TPOT targets to illustrate why goodput requires both"
>
  <p><strong>Why goodput needs both:</strong> A request must start within 5 s (TTFT) and stream smoothly (TPOT ≤ 33.3 ms). Passing only one still fails goodput.</p>
</div>

## The Baseline Collapse

Here is what happened when we benchmarked our baseline [`Qwen3.6-35B-A3B-FP8`](https://huggingface.co/Qwen/Qwen3.6-35B-A3B-FP8) deployment on two 24 GB NVIDIA L4 GPUs across three arrival rates using realistic production traffic.

<figure class="article-figure">
  <div class="article-figure-frame">
    <img src="/figures/vllm-part1-goodput.svg" width="640" height="276" alt="Single combined chart showing total throughput bars climbing 3.2x from 865 to 2,740 tokens per second while the goodput line collapses from 52% to 41% to 5% with 7 timeouts." />
  </div>
  <figcaption>
    <strong>Fig. 1 · Total Throughput vs. Goodput on our 2× L4 baseline.</strong> <em>Total throughput</em> counts all tokens processed by the server—here ~98% are <strong>input prompt tokens</strong> read during prefill, not generated replies. <em>Goodput</em> is the share of requests passing both user targets (TTFT ≤ 5 s and TPOT ≤ 33.3 ms). Throughput climbs 3.2× while goodput collapses to 5%.
  </figcaption>
</figure>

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

_\*Because prompts are far longer than replies in our workload, ~98% of total throughput is input prefill; actual output generation was only 18–42 tok/s._

Even at one request every 40 seconds (`0.025 RPS`), nearly half of requests missed our latency targets. Pushing to `0.10 RPS` drove median wait times past three minutes and caused seven 10-minute timeouts.

## Real Production Traffic Is Bimodal and Bursty

Textbook LLM benchmarks assume short, uniform prompts arriving at a smooth, steady rate. Real enterprise traffic looks completely different.

Across a month of working-hour traffic, two distinct workloads collided on the same GPUs: frequent short prompts that generate rich, multi-paragraph answers, and a smaller stream of massive document-analysis prompts that return short answers yet consume nearly all prompt-reading compute—arriving in sudden waves.

Watch a full **10-minute production window** unfold below:

<div
  class="anim-card"
  data-vllm-chart="traffic-shape"
  role="region"
  aria-label="Animation of a 10-minute production traffic window showing short prompts carrying 75% of outputs while long bursty prompts carry 94% of input tokens"
>
  <p><strong>10 minutes of production traffic (~330 requests):</strong> Short prompts (≤ 32k) make up ~70% of requests and ~75% of output tokens, while bursty long prompts (&gt; 32k) carry ~94% of all input tokens.</p>
</div>

## Four Compounding Bottlenecks on 2× NVIDIA L4

Inspecting live memory usage and per-request latency traces isolated **four bottlenecks** stacking together.

### 1. Severe KV-Cache Starvation

Model weights alone consume **17.2 GiB on each 24 GB L4 GPU**, leaving only **2.62 GiB per GPU** for the KV cache—roughly **267,000 tokens total**. Because our deployment supports 262k-token contexts, a single massive document prompt can consume over 80% of all KV memory, filling the cache to 99% and trapping tiny chat questions in multi-minute queues.

### 2. Chunked Prefill Freezes Live Replies

On a quiet GPU, this exact deployment streams at **82 tokens per second**—well ahead of our 30 tok/s goal.

To stop giant prompts from locking the GPU for a full minute, vLLM enables **[chunked prefill](https://docs.vllm.ai/en/stable/configuration/optimization/?h=optim#chunked-prefill)**, slicing long prompts into 4,096-token chunks interleaved with active replies. On two L4s, however, even a single 4,096-token chunk takes **~1 second** to compute—freezing every active user's stream on every chunk.

<div
  class="anim-card"
  data-vllm-chart="chunk-stall-loop"
  role="region"
  aria-label="Looping animation comparing smooth 82 tokens per second streaming on a quiet GPU against 1 token per second stalls behind 4,096-token prefill chunks"
>
  <p><strong>Prefill chunk stalls:</strong> On an idle GPU, replies stream cleanly at 82 tok/s. Behind a long prompt’s 4,096-token prefill chunks, active replies freeze for roughly a second per token.</p>
</div>

### 3. Prefix Caching Collapsed to Nearly Zero

Production traffic naturally shares heavy prefixes—system prompts, tool schemas, and multi-turn histories regularly reach **60–80% reuse** in production logs. Yet our baseline server recorded **`0.0%–0.3%`** actual cache hits.

Two separate failure modes wiped out almost every hit. First, because [`Qwen3.6-35B-A3B-FP8`](https://huggingface.co/Qwen/Qwen3.6-35B-A3B-FP8) mixes linear-attention and full-attention layers, our baseline vLLM version forced **[automatic prefix caching](https://docs.vllm.ai/en/stable/features/automatic_prefix_caching/)** blocks to be **1,056 tokens wide**—so any shorter shared prefix could never be cached:

<div
  class="anim-card"
  data-vllm-chart="cache-block-floor"
  role="region"
  aria-label="Looping animation showing a 900-token shared prefix failing to fill a 1,056-token hybrid cache block, resulting in zero cache hits"
>
  <p><strong>The 1,056-token block floor:</strong> A 900-token shared system prompt cannot fill a single 1,056-token aligned block, producing zero prefix-cache hits.</p>
</div>

Second, even for long prompts that _did_ fill blocks, the tiny **267k-token KV pool** evicted warm sessions before their next turn could arrive:

<div
  class="anim-card"
  data-vllm-chart="cache-eviction"
  role="region"
  aria-label="Looping animation showing Prompt B (168k) evicting Prompt A (144k) from the 267k KV cache before turn 2 arrives"
>
  <p><strong>Instant KV eviction:</strong> When a 168k prompt arrives right after a 144k prompt, their combined 312k tokens exceed the 267k pool—evicting the first session before reuse.</p>
</div>

### 4. The Raw Hardware Prefill Wall

Finally, two 72 W PCIe L4 GPUs simply have a finite compute ceiling: even on an empty server, uncached prefill runs at roughly **3,000–5,150 tokens/second**. That puts the 5-second uncached TTFT limit around **22,000 tokens**.

<div
  class="anim-card"
  data-vllm-chart="prefill-wall"
  role="region"
  aria-label="Looping animation racing four prompt sizes against a 5-second uncached prefill wall on two NVIDIA L4 GPUs"
>
  <p><strong>The 5-second uncached wall:</strong> Prompts up to ~22k tokens finish inside 5 seconds on an empty 2× L4 server, while 65k and 180k prompts fall far short—leaving ~35% of production traffic unreachable without prefix caching or more compute.</p>
</div>

This is why **[prefix caching](https://docs.vllm.ai/en/stable/features/automatic_prefix_caching/)** is so critical on L4 hardware: when a **144k-token prompt** actually hits the prefix cache, it bypasses the compute wall completely and starts answering in **~1.3 seconds** instead of nearly a minute.

## Benchmarking Rules That Kept Us Honest

Before starting optimizations, we locked three simple rules into our open-source GitHub benchmark runner ([`hfawaz/vllm-benchmark`](https://github.com/hfawaz/vllm-benchmark)) so every experiment stayed fair:

1. **Test realistic bimodal, bursty traffic:** Screen changes with fast synthetic micro-tests first, then validate winners under our real heavy-tailed prompt distribution and bursty arrival pattern.
2. **Isolate every run cleanly:** Disable autoscaling, verify zero restarts, and flush both GPU and host-RAM caches between load steps.
3. **Compare equal GPU budgets (the iso-GPU rule):** Never compare a 4-GPU server against a single 2-GPU server. Always pit **4 GPUs against 4 GPUs** and **8 GPUs against 8 GPUs**.

## What Comes Next

With an honest baseline and all four bottlenecks clear, the roadmap writes itself: reclaim KV memory, revive prefix caching, isolate short chats from long-prompt stalls, and scale intelligently across PCIe GPUs.

In **Part 2**, we stay on a single 2× L4 node—showing why turning **off** Expert Parallelism beat hand-tuned Triton GPU kernels, and how upgrading vLLM unlocked **34–79× higher prefix-cache hit rates** via CPU KV offloading and finer hybrid cache blocks.

## References

<ol class="references-list">
  <li>Kwon, W., Li, Z., Zhuang, S., Sheng, Y., Zheng, L., Yu, C. H., Gonzalez, J. E., Zhang, H., &amp; Stoica, I. (2023). <em>Efficient Memory Management for Large Language Model Serving with PagedAttention</em> (SOSP 2023). <a href="https://arxiv.org/abs/2309.06180">arXiv:2309.06180</a></li>
  <li>Yu, G.-I., Jeong, J. S., Kim, G.-W., Kim, S., &amp; Chun, B.-G. (2022). <em>Orca: A Distributed Serving System for Transformer-Based Generative Models</em> (USENIX OSDI 2022). <a href="https://www.usenix.org/conference/osdi22/presentation/yu">USENIX OSDI ’22</a></li>
  <li>Zhong, Y., Liu, S., Chen, J., Hu, J., Zhu, Y., Liu, X., Jin, X., &amp; Zhang, H. (2024). <em>DistServe: Disaggregating Prefill and Decoding for Goodput-optimized Large Language Model Serving</em> (USENIX OSDI 2024). <a href="https://arxiv.org/abs/2401.09670">arXiv:2401.09670</a></li>
  <li>vLLM Documentation — <a href="https://docs.vllm.ai/en/stable/">Overview</a>, <a href="https://docs.vllm.ai/en/stable/configuration/optimization/?h=optim#chunked-prefill">Chunked Prefill</a>, and <a href="https://docs.vllm.ai/en/stable/features/automatic_prefix_caching/">Automatic Prefix Caching</a>.</li>
  <li>Alammar, J. <em>The Illustrated Transformer</em>. <a href="https://jalammar.github.io/illustrated-transformer/">jalammar.github.io/illustrated-transformer</a></li>
  <li>Brysbaert, M. (2019). <em>How many words do we read per minute? A review and meta-analysis of reading rate</em>. Journal of Memory and Language, 109, 104047. <a href="https://doi.org/10.1016/j.jml.2019.104047">doi:10.1016/j.jml.2019.104047</a></li>
  <li>Nielsen, J. (1993). <em>Response Times: The 3 Important Limits</em> (Usability Engineering). <a href="https://www.nngroup.com/articles/response-times-3-important-limits/">Nielsen Norman Group</a></li>
  <li>Qwen Team. <em>Qwen3.6-35B-A3B-FP8</em> model checkpoint. <a href="https://huggingface.co/Qwen/Qwen3.6-35B-A3B-FP8">Hugging Face</a></li>
  <li>Ismail Fawaz, H. <em>vllm-benchmark</em> — open-source benchmark suite, configs, and study logs on GitHub. <a href="https://github.com/hfawaz/vllm-benchmark">github.com/hfawaz/vllm-benchmark</a></li>
</ol>
