/* Zero-dependency auto-playing looping animations for Part 1 */

const SVG_NS = 'http://www.w3.org/2000/svg';

function reducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function svgEl<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number> = {},
  text?: string,
): SVGElementTagNameMap[K] {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    node.setAttribute(k, String(v));
  }
  if (text !== undefined) node.textContent = text;
  return node;
}

/** Shared loop controller that auto-plays while visible, pauses offscreen, and honors reduced motion. */
function runLoop(
  root: HTMLElement,
  durationMs: number,
  onFrame: (progress: number, paused: boolean) => void,
  staticProgress = 0.85,
): { pauseBtn: HTMLButtonElement; setProgress: (p: number) => void } {
  let paused = reducedMotion();
  let visible = true;
  let elapsed = paused ? staticProgress * durationMs : 0;
  let last = performance.now();

  const pauseBtn = el('button', 'anim-pause', paused ? 'Play' : 'Pause');
  pauseBtn.type = 'button';
  pauseBtn.addEventListener('click', () => {
    paused = !paused;
    pauseBtn.textContent = paused ? 'Play' : 'Pause';
    last = performance.now();
    onFrame(elapsed / durationMs, paused);
  });

  if (typeof IntersectionObserver !== 'undefined') {
    const io = new IntersectionObserver(
      (entries) => {
        visible = entries[0]?.isIntersecting ?? true;
        last = performance.now();
      },
      { threshold: 0.08 },
    );
    io.observe(root);
  }

  function step(now: number): void {
    const dt = Math.min(64, now - last);
    last = now;
    if (!paused && visible) {
      elapsed = (elapsed + dt) % durationMs;
      onFrame(elapsed / durationMs, false);
    }
    requestAnimationFrame(step);
  }

  onFrame(elapsed / durationMs, paused);
  requestAnimationFrame(step);

  return {
    pauseBtn,
    setProgress: (p: number) => {
      elapsed = (((p % 1) + 1) % 1) * durationMs;
      onFrame(elapsed / durationMs, paused);
    },
  };
}

/* =========================================================================
 * 1. HERO LOOP: "Why Throughput Lies" (single-eye stacked horizontal layout)
 * ========================================================================= */
const HERO_STAGES = [
  {
    label: 'Light Load',
    tp: '865 tok/s',
    tpPct: 30,
    tpTag: 'Looks healthy',
    gp: '52%',
    gpTag: 'Half passing',
    gpTone: 'ok' as const,
    users: [
      { fill: 94, tone: 'ok', state: 'Fast ✓' },
      { fill: 88, tone: 'ok', state: 'Fast ✓' },
      { fill: 82, tone: 'ok', state: 'Fast ✓' },
      { fill: 42, tone: 'slow', state: 'Slow' },
      { fill: 26, tone: 'stuck', state: 'Waiting' },
    ],
  },
  {
    label: 'Medium Load',
    tp: '1,713 tok/s',
    tpPct: 62,
    tpTag: '2× higher ↑',
    gp: '41%',
    gpTag: 'Degrading',
    gpTone: 'warn' as const,
    users: [
      { fill: 92, tone: 'ok', state: 'Fast ✓' },
      { fill: 84, tone: 'ok', state: 'Fast ✓' },
      { fill: 45, tone: 'slow', state: 'Stalling' },
      { fill: 22, tone: 'stuck', state: 'Queued' },
      { fill: 14, tone: 'stuck', state: 'Frozen' },
    ],
  },
  {
    label: 'Heavy Load',
    tp: '2,740 tok/s',
    tpPct: 96,
    tpTag: '3.2× peak ↑',
    gp: '5%',
    gpTag: '95% too slow',
    gpTone: 'danger' as const,
    users: [
      { fill: 86, tone: 'ok', state: 'Fast ✓' },
      { fill: 18, tone: 'stuck', state: 'Frozen' },
      { fill: 12, tone: 'stuck', state: 'Stuck 3m' },
      { fill: 8, tone: 'stuck', state: 'Queued' },
      { fill: 5, tone: 'stuck', state: 'Timed out' },
    ],
  },
];

function mountHeroLoop(root: HTMLElement): void {
  root.innerHTML = '';

  const top = el('div', 'anim-top');
  const title = el('p', 'anim-title', 'Why Throughput Lies');
  const controls = el('div', 'anim-controls');
  const pillsWrap = el('div', 'anim-stage-pills');
  pillsWrap.setAttribute('role', 'group');
  pillsWrap.setAttribute('aria-label', 'Traffic level');

  const pillBtns: HTMLButtonElement[] = [];
  HERO_STAGES.forEach((st) => {
    const b = el('button', 'anim-stage-pill', st.label);
    b.type = 'button';
    pillBtns.push(b);
    pillsWrap.append(b);
  });

  const stack = el('div', 'hero-stack');

  // Compact top horizontal Throughput bar (single-eye glance)
  const tpStrip = el('div', 'hero-tp-strip');
  const tpHead = el('div', 'hero-strip-head');
  const tpLabel = el('span', 'hero-strip-label', 'Throughput (in + out tok/s)');
  const tpRight = el('div');
  const tpNum = el('span', 'hero-strip-num', '865 tok/s');
  const tpTag = el('span', 'a-badge', 'Looks healthy');
  tpRight.append(tpNum, tpTag);
  tpHead.append(tpLabel, tpRight);
  const tpTrack = el('div', 'hero-bar-track');
  const tpFill = el('div', 'hero-bar-fill');
  tpTrack.append(tpFill);
  tpStrip.append(tpHead, tpTrack);

  // Main Goodput & User lanes directly below
  const gpPanel = el('div', 'anim-surface');
  const gpHead = el('div', 'hero-gp-head');
  const gpLeft = el('div');
  const gpLbl = el('div', 'hero-strip-label', 'User Experience · Goodput');
  const gpNum = el('div', 'hero-gp-num', '52%');
  gpLeft.append(gpLbl, gpNum);
  const gpTag = el('span', 'a-badge', 'Half passing');
  gpHead.append(gpLeft, gpTag);

  const usersList = el('div', 'hero-users-list');
  const userRows: Array<{ bar: HTMLElement; state: HTMLElement }> = [];
  for (let i = 0; i < 5; i += 1) {
    const row = el('div', 'hero-user-row');
    row.append(el('span', 'hero-user-name', `User ${i + 1}`));
    const track = el('div', 'hero-user-track');
    const bar = el('div', 'hero-user-bar');
    track.append(bar);
    const state = el('span', 'hero-user-state', 'Fast ✓');
    row.append(track, state);
    usersList.append(row);
    userRows.push({ bar, state });
  }
  gpPanel.append(gpHead, usersList);
  stack.append(tpStrip, gpPanel);

  const progTrack = el('div', 'anim-progress');
  const progFill = el('div', 'anim-progress-fill');
  progTrack.append(progFill);

  const ctrl = runLoop(
    root,
    9000,
    (progress, isPaused) => {
      const idx = Math.min(2, Math.floor(progress * 3));
      const local = progress * 3 - idx;
      const st = HERO_STAGES[idx];

      pillBtns.forEach((b, i) => b.classList.toggle('is-active', i === idx));
      tpNum.textContent = st.tp;
      tpTag.textContent = st.tpTag;
      tpFill.style.width = `${st.tpPct}%`;

      gpNum.textContent = st.gp;
      gpNum.className =
        'hero-gp-num' +
        (st.gpTone === 'warn'
          ? ' is-warn'
          : st.gpTone === 'danger'
            ? ' is-danger'
            : '');
      gpTag.textContent = st.gpTag;
      gpTag.className =
        'a-badge' +
        (st.gpTone === 'warn'
          ? ' is-warn'
          : st.gpTone === 'danger'
            ? ' is-danger'
            : '');
      gpPanel.classList.toggle('is-alert', st.gpTone === 'danger');

      st.users.forEach((u, i) => {
        const wave =
          u.tone === 'ok' && !isPaused
            ? Math.sin(local * Math.PI * 3 + i) * 5
            : 0;
        userRows[i].bar.style.width =
          `${Math.max(4, Math.min(100, u.fill + wave))}%`;
        userRows[i].bar.className =
          'hero-user-bar' +
          (u.tone === 'slow'
            ? ' is-slow'
            : u.tone === 'stuck'
              ? ' is-stuck'
              : '');
        userRows[i].state.textContent = u.state;
        userRows[i].state.className =
          'hero-user-state' +
          (u.tone === 'slow'
            ? ' is-slow'
            : u.tone === 'stuck'
              ? ' is-stuck'
              : '');
      });
      progFill.style.width = `${(progress * 100).toFixed(1)}%`;
    },
    0.84,
  );

  pillBtns.forEach((b, idx) =>
    b.addEventListener('click', () => ctrl.setProgress((idx + 0.02) / 3)),
  );
  controls.append(pillsWrap, ctrl.pauseBtn);
  top.append(title, controls);
  root.append(top, stack, progTrack);
}

/* =========================================================================
 * 2. WHAT IS vLLM: Naive One-at-a-Time vs. Continuous Batching + PagedAttention
 * ========================================================================= */
function mountVllmBatching(root: HTMLElement): void {
  root.innerHTML = '';

  const top = el('div', 'anim-top');
  const title = el('p', 'anim-title', 'How vLLM Serves Multiple Users at Once');
  const grid = el('div', 'anim-two-col');

  // Left: Naive one-at-a-time
  const naive = el('div', 'anim-subcard');
  naive.innerHTML = `
    <div class="anim-subcard-head">
      <span>Naive Serving</span>
      <span class="a-badge is-warn">Users wait in line</span>
    </div>
    <div class="hero-users-list" data-naive-users></div>
    <div class="kv-strip">
      <span class="kv-strip-label">VRAM</span>
      <span class="kv-page is-u1"></span>
      <span class="kv-page is-u1"></span>
      <span class="kv-page is-waste"></span>
      <span class="kv-page is-waste"></span>
      <span class="kv-page is-waste"></span>
      <span class="kv-page is-waste"></span>
    </div>
  `;

  // Right: vLLM continuous batching + PagedAttention
  const vllm = el('div', 'anim-subcard is-highlight');
  vllm.innerHTML = `
    <div class="anim-subcard-head">
      <span>vLLM (Continuous Batching)</span>
      <span class="a-badge">All users active</span>
    </div>
    <div class="hero-users-list" data-vllm-users></div>
    <div class="kv-strip">
      <span class="kv-strip-label">Paged</span>
      <span class="kv-page is-u1"></span>
      <span class="kv-page is-u2"></span>
      <span class="kv-page is-u3"></span>
      <span class="kv-page is-u1"></span>
      <span class="kv-page is-u2"></span>
      <span class="kv-page is-u3"></span>
    </div>
  `;

  const makeRows = (container: HTMLElement) => {
    const out: Array<{ bar: HTMLElement; state: HTMLElement }> = [];
    for (let i = 0; i < 3; i += 1) {
      const r = el('div', 'hero-user-row');
      r.append(el('span', 'hero-user-name', `User ${i + 1}`));
      const t = el('div', 'hero-user-track');
      const b = el('div', 'hero-user-bar');
      t.append(b);
      const s = el('span', 'hero-user-state', 'Running');
      r.append(t, s);
      container.append(r);
      out.push({ bar: b, state: s });
    }
    return out;
  };

  const naiveRows = makeRows(naive.querySelector('[data-naive-users]')!);
  const vllmRows = makeRows(vllm.querySelector('[data-vllm-users]')!);
  grid.append(naive, vllm);

  const progTrack = el('div', 'anim-progress');
  const progFill = el('div', 'anim-progress-fill');
  progTrack.append(progFill);

  const ctrl = runLoop(
    root,
    6500,
    (p) => {
      // Naive: User 1 runs 0..0.45, User 2 runs 0.45..0.8, User 3 waits until 0.8
      const n1 = Math.min(100, (p / 0.42) * 100);
      const n2 = p < 0.45 ? 0 : Math.min(100, ((p - 0.45) / 0.35) * 100);
      const n3 = p < 0.82 ? 0 : Math.min(100, ((p - 0.82) / 0.18) * 100);
      const nVals = [n1, n2, n3];
      nVals.forEach((v, i) => {
        naiveRows[i].bar.style.width = `${Math.max(4, v)}%`;
        naiveRows[i].bar.className =
          'hero-user-bar' + (v === 0 ? ' is-stuck' : '');
        naiveRows[i].state.textContent =
          v >= 99 ? 'Done ✓' : v > 0 ? 'Running' : 'Waiting';
        naiveRows[i].state.className =
          'hero-user-state' + (v === 0 ? ' is-stuck' : '');
      });

      // vLLM: all 3 stream together; User 2 finishes early and User 4/new slot fills smoothly
      const v1 = Math.min(100, (p / 0.72) * 100);
      const v2 = Math.min(100, ((p + 0.08) / 0.56) * 100);
      const v3 = p < 0.12 ? 0 : Math.min(100, ((p - 0.12) / 0.68) * 100);
      [v1, v2, v3].forEach((v, i) => {
        vllmRows[i].bar.style.width = `${Math.max(4, v)}%`;
        vllmRows[i].bar.className = 'hero-user-bar';
        vllmRows[i].state.textContent = v >= 99 ? 'Done ✓' : 'Streaming';
        vllmRows[i].state.className = 'hero-user-state';
      });
      progFill.style.width = `${(p * 100).toFixed(1)}%`;
    },
    0.55,
  );

  top.append(title, ctrl.pauseBtn);
  root.append(top, grid, progTrack);
}

/* =========================================================================
 * 3. PREFILL, DECODE & KV CACHE (3-phase loop)
 * ========================================================================= */
function mountPrefillDecodeKv(root: HTMLElement): void {
  root.innerHTML = '';

  const top = el('div', 'anim-top');
  const title = el('p', 'anim-title', 'Prefill, Decode, and Prefix Caching');
  const controls = el('div', 'anim-controls');
  const badge = el('span', 'a-badge', 'Phase 1 · Prefill');

  const surface = el('div', 'anim-surface');
  const promptRow = el('div', 'token-row');
  const promptLbl = el('span', 'kv-strip-label', 'Prompt:');
  const promptWords = [
    'Summarize',
    'this',
    '40-page',
    'contract',
    'for',
    'risks',
  ];
  const promptChips = promptWords.map((w) => el('span', 'tok-chip', w));
  promptRow.append(promptLbl, ...promptChips);

  const kvStrip = el('div', 'kv-strip');
  kvStrip.style.margin = '12px 0';
  const kvLbl = el('span', 'kv-strip-label', 'KV Cache (working notes)');
  const kvPages = Array.from({ length: 6 }, () => el('span', 'kv-page'));
  kvStrip.append(kvLbl, ...kvPages);

  const outRow = el('div', 'token-row');
  const outLbl = el('span', 'kv-strip-label', 'Answer:');
  const outWords = ['Key', 'risks', 'include', 'indemnity', 'caps…'];
  const outChips = outWords.map((w) => el('span', 'tok-chip', w));
  outRow.append(outLbl, ...outChips);

  const note = el('p', 'anim-caption');
  surface.append(promptRow, kvStrip, outRow, note);

  const progTrack = el('div', 'anim-progress');
  const progFill = el('div', 'anim-progress-fill');
  progTrack.append(progFill);

  const ctrl = runLoop(
    root,
    8400,
    (p) => {
      if (p < 0.34) {
        // Phase 1: Prefill (all prompt tokens fire in parallel, filling KV cache)
        const local = p / 0.34;
        badge.textContent = '1 · Prefill (read prompt in parallel)';
        badge.className = 'a-badge';
        promptChips.forEach((c) => {
          c.className = 'tok-chip is-prefill';
        });
        const filled = Math.ceil(local * 6);
        kvPages.forEach((pg, i) => {
          pg.className = 'kv-page' + (i < filled ? ' is-u1' : '');
        });
        outChips.forEach((c, i) => {
          c.className =
            'tok-chip' + (local > 0.8 && i === 0 ? ' is-decode' : '');
        });
        note.textContent =
          'Prefill reads the entire prompt in one heavy parallel pass and saves its working notes into GPU memory (the KV cache).';
      } else if (p < 0.72) {
        // Phase 2: Decode (reads KV cache, emits output tokens one-by-one)
        const local = (p - 0.34) / 0.38;
        const shown = Math.max(
          1,
          Math.min(outChips.length, Math.ceil(local * outChips.length)),
        );
        badge.textContent = '2 · Decode (write one token at a time)';
        badge.className = 'a-badge';
        promptChips.forEach((c) => {
          c.className = 'tok-chip';
        });
        kvPages.forEach((pg) => {
          pg.className = 'kv-page is-u1';
        });
        outChips.forEach((c, i) => {
          c.className = 'tok-chip' + (i < shown ? ' is-decode' : '');
        });
        note.textContent =
          'Decode reuses the saved KV cache instead of re-reading the prompt, generating the answer one token at a time.';
      } else {
        // Phase 3: Prefix Cache Hit (second prompt reuses first 4 cached blocks!)
        const local = (p - 0.72) / 0.28;
        badge.textContent = '3 · Prefix Cache Hit (skip redundant prefill)';
        badge.className = 'a-badge';
        promptChips.forEach((c, i) => {
          c.className = i < 4 ? 'tok-chip is-cached' : 'tok-chip is-prefill';
        });
        kvPages.forEach((pg, i) => {
          pg.className = i < 4 ? 'kv-page is-u3' : 'kv-page is-u1';
        });
        outChips.forEach((c, i) => {
          c.className =
            'tok-chip' + (i < Math.ceil(local * 3) ? ' is-decode' : '');
        });
        note.textContent =
          'When a follow-up request shares the same opening prompt, prefix caching reuses the green KV blocks and jumps straight to answering.';
      }
      progFill.style.width = `${(p * 100).toFixed(1)}%`;
    },
    0.52,
  );

  controls.append(badge, ctrl.pauseBtn);
  top.append(title, controls);
  root.append(top, surface, progTrack);
}

/* =========================================================================
 * 4. TTFT, TPOT & GOODPUT (3 requests racing both latency targets)
 * ========================================================================= */
function mountTtftTpotGoodput(root: HTMLElement): void {
  root.innerHTML = '';

  const top = el('div', 'anim-top');
  const title = el(
    'p',
    'anim-title',
    'Why Goodput Requires Both Fast Start and Smooth Streaming',
  );

  const surface = el('div', 'anim-surface');
  const rowsData = [
    {
      name: 'Req A',
      waitEnd: 0.16,
      streamRate: 1.4,
      verdict: 'Goodput ✓',
      tone: 'ok' as const,
      detail: 'Starts in 1.2 s · streams smoothly',
    },
    {
      name: 'Req B',
      waitEnd: 0.14,
      streamRate: 0.25,
      verdict: 'Fails TPOT ✗',
      tone: 'danger' as const,
      detail: 'Starts in 1.0 s · freezes between words',
    },
    {
      name: 'Req C',
      waitEnd: 0.68,
      streamRate: 1.4,
      verdict: 'Fails TTFT ✗',
      tone: 'danger' as const,
      detail: 'Waits 18 s · streams fast too late',
    },
  ];

  const list = el('div', 'race-list');
  const rowEls = rowsData.map((r) => {
    const wrap = el('div');
    const row = el('div', 'race-row');
    const lbl = el('strong', '', r.name);
    const track = el('div', 'race-track');
    // 5s TTFT marker at 35% of the bar
    const marker = el('div');
    marker.style.cssText =
      'position:absolute;left:35%;top:0;bottom:0;width:2px;background:#25352e;opacity:0.45;z-index:2;';
    const waitSeg = el('div');
    waitSeg.style.cssText =
      'position:absolute;left:0;top:0;bottom:0;background:#d8cfc6;';
    const streamSeg = el('div');
    streamSeg.style.cssText =
      'position:absolute;top:0;bottom:0;border-radius:0 4px 4px 0;';
    track.append(waitSeg, streamSeg, marker);
    const verdict = el('span', 'a-badge', r.verdict);
    row.append(lbl, track, verdict);
    const sub = el('div', 'anim-caption', r.detail);
    sub.style.marginTop = '3px';
    wrap.append(row, sub);
    list.append(wrap);
    return { r, waitSeg, streamSeg, verdict };
  });

  const legend = el('p', 'anim-caption');
  legend.innerHTML =
    'Gray bar = waiting for first token (<strong>TTFT</strong>; dark line marks the <strong>5 s</strong> limit). Colored bar = streaming output tokens (<strong>TPOT</strong>; target ≤ 33 ms/tok).';

  surface.append(list, legend);

  const progTrack = el('div', 'anim-progress');
  const progFill = el('div', 'anim-progress-fill');
  progTrack.append(progFill);

  const ctrl = runLoop(
    root,
    7200,
    (p) => {
      const t = Math.min(1, p * 1.12);
      rowEls.forEach(({ r, waitSeg, streamSeg, verdict }) => {
        const waitShown = Math.min(t, r.waitEnd) * 100;
        waitSeg.style.width = `${waitShown.toFixed(1)}%`;

        const streamElapsed = Math.max(0, t - r.waitEnd);
        const maxStreamWidth = 100 - r.waitEnd * 100;
        let streamW = Math.min(
          maxStreamWidth,
          streamElapsed * r.streamRate * 100,
        );
        // Make Req B visually stutter in discrete chunks
        if (r.name === 'Req B') {
          streamW = Math.floor(streamW / 6) * 6;
        }
        streamSeg.style.left = `${(r.waitEnd * 100).toFixed(1)}%`;
        streamSeg.style.width = `${streamW.toFixed(1)}%`;
        streamSeg.style.background =
          r.tone === 'ok'
            ? '#285542'
            : r.name === 'Req B'
              ? '#9e3521'
              : '#b86b35';

        verdict.className =
          'a-badge' + (r.tone === 'danger' ? ' is-danger' : '');
      });
      progFill.style.width = `${(p * 100).toFixed(1)}%`;
    },
    0.85,
  );

  top.append(title, ctrl.pauseBtn);
  root.append(top, surface, progTrack);
}

/* =========================================================================
 * 5. FULL 10-MINUTE PRODUCTION TRAFFIC ANIMATION (~331 prompts @ 0.552 RPS)
 * ========================================================================= */
function mulberry32(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function sampleGamma(shape: number, rng: () => number): number {
  if (shape < 1) {
    return (
      sampleGamma(shape + 1, rng) * Math.pow(Math.max(1e-9, rng()), 1 / shape)
    );
  }
  const d = shape - 1 / 3;
  const c = 1 / Math.sqrt(9 * d);
  for (;;) {
    let x = 0;
    let v = 0;
    do {
      x =
        Math.sqrt(-2 * Math.log(Math.max(1e-9, rng()))) *
        Math.cos(2 * Math.PI * rng());
      v = 1 + c * x;
    } while (v <= 0);
    v = v * v * v;
    const u = rng();
    if (u < 1 - 0.0331 * x * x * x * x) return d * v;
    if (Math.log(u) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v;
  }
}

interface ProdReq {
  t: number; // 0..600s
  inTok: number;
  outTok: number;
  isLong: boolean;
}

function buildTenMinTraffic(): ProdReq[] {
  const rng = mulberry32(202701);
  const items: ProdReq[] = [];
  const rate = 0.552; // full production mean RPS (~331 prompts in 600s)
  let t = 0.8;
  while (t < 600) {
    t += sampleGamma(0.6, rng) / 0.6 / rate;
    if (t >= 600) break;
    const isLong = rng() < 0.302;
    const inTok = isLong
      ? Math.round(33000 + Math.pow(rng(), 1.35) * 185000)
      : Math.round(250 + Math.pow(rng(), 1.9) * 18000);
    // Negative correlation: short prompts produce longer outputs
    const outTok = isLong
      ? Math.round(120 + rng() * 900)
      : Math.round(300 + Math.pow(rng(), 1.3) * 1900);
    items.push({ t, inTok, outTok, isLong });
  }
  return items;
}

function mountTrafficShape(root: HTMLElement): void {
  root.innerHTML = '';

  const requests = buildTenMinTraffic();
  const top = el('div', 'anim-top');
  const title = el('p', 'anim-title', '10 Minutes of Production Traffic');
  const controls = el('div', 'anim-controls');
  const clockBadge = el('span', 'a-badge', '0:00 / 10:00 · 0 reqs');

  const surface = el('div', 'anim-surface');
  const legend = el('div', 'anim-legend');
  legend.innerHTML = `
    <span class="anim-legend-item"><span class="anim-swatch" style="background:#285542"></span>Short prompts (≤ 32k tokens)</span>
    <span class="anim-legend-item"><span class="anim-swatch" style="background:#9e3521"></span>Long prompts (&gt; 32k tokens)</span>
  `;

  const W = 640;
  const H = 132;
  const pad = { top: 14, right: 16, bottom: 24, left: 38 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;

  const svg = svgEl('svg', {
    viewBox: `0 0 ${W} ${H}`,
    role: 'img',
    'aria-label':
      '10-minute production request arrival stream showing frequent short prompts and bursty spikes of long prompts',
  });
  for (const tok of [0, 100000, 200000]) {
    const y = pad.top + (1 - tok / 220000) * plotH;
    svg.append(
      svgEl('line', {
        x1: pad.left,
        y1: y,
        x2: W - pad.right,
        y2: y,
        stroke: tok === 0 ? '#bac4b8' : '#ecefe7',
        'stroke-width': 1,
      }),
      svgEl(
        'text',
        {
          x: pad.left - 6,
          y: y + 3.5,
          'text-anchor': 'end',
          fill: '#4d5a51',
          'font-size': 9.5,
        },
        tok === 0 ? '0' : `${tok / 1000}k`,
      ),
    );
  }
  for (const min of [0, 2, 4, 6, 8, 10]) {
    const x = pad.left + (min / 10) * plotW;
    svg.append(
      svgEl(
        'text',
        {
          x,
          y: H - 5,
          'text-anchor': 'middle',
          fill: '#4d5a51',
          'font-size': 9.5,
        },
        `${min}m`,
      ),
    );
  }

  const barEls = requests.map((req) => {
    const x = pad.left + (req.t / 600) * plotW;
    const h = Math.max(3, (req.inTok / 220000) * plotH);
    const rect = svgEl('rect', {
      x: (x - 1.2).toFixed(1),
      y: (pad.top + plotH - h).toFixed(1),
      width: 2.4,
      height: h.toFixed(1),
      rx: 1,
      fill: req.isLong ? '#9e3521' : '#285542',
      opacity: 0,
    });
    svg.append(rect);
    return rect;
  });

  const scanLine = svgEl('line', {
    x1: pad.left,
    y1: pad.top,
    x2: pad.left,
    y2: pad.top + plotH,
    stroke: '#25352e',
    'stroke-width': 1.2,
    'stroke-dasharray': '3 3',
  });
  svg.append(scanLine);

  const splitStack = el('div', 'split-stack');
  const makeSplit = (label: string) => {
    const row = el('div', 'split-row');
    row.append(el('span', 'split-lbl', label));
    const bar = el('div', 'split-bar');
    const s = el('div', 'split-s', '50%');
    const l = el('div', 'split-l', '50%');
    bar.append(s, l);
    row.append(bar);
    splitStack.append(row);
    return { s, l };
  };
  const spReq = makeSplit('Requests');
  const spOut = makeSplit('Output tokens');
  const spIn = makeSplit('Input tokens');

  surface.append(legend, svg, splitStack);

  const progTrack = el('div', 'anim-progress');
  const progFill = el('div', 'anim-progress-fill');
  progTrack.append(progFill);

  const ctrl = runLoop(
    root,
    9500,
    (p) => {
      // Sweep 0..600s over first 80% of loop, hold final full 10-min summary for last 20%
      const simSec = Math.min(600, (p / 0.8) * 600);
      const mins = Math.floor(simSec / 60);
      const secs = Math.floor(simSec % 60);

      let sReq = 0;
      let lReq = 0;
      let sIn = 0;
      let lIn = 0;
      let sOut = 0;
      let lOut = 0;

      for (let i = 0; i < requests.length; i += 1) {
        const r = requests[i];
        const visible = r.t <= simSec;
        barEls[i].setAttribute('opacity', visible ? '0.92' : '0');
        if (visible) {
          if (r.isLong) {
            lReq += 1;
            lIn += r.inTok;
            lOut += r.outTok;
          } else {
            sReq += 1;
            sIn += r.inTok;
            sOut += r.outTok;
          }
        }
      }

      const sx = pad.left + (simSec / 600) * plotW;
      scanLine.setAttribute('x1', sx.toFixed(1));
      scanLine.setAttribute('x2', sx.toFixed(1));

      const totalReq = sReq + lReq;
      clockBadge.textContent = `${mins}:${String(secs).padStart(2, '0')} / 10:00 · ${totalReq} reqs`;

      const setBar = (
        pair: { s: HTMLElement; l: HTMLElement },
        sv: number,
        lv: number,
      ) => {
        const tot = sv + lv || 1;
        const sp = Math.round((sv / tot) * 100);
        const lp = 100 - sp;
        pair.s.style.width = `${Math.max(5, sp)}%`;
        pair.s.textContent = `${sp}%`;
        pair.l.style.width = `${Math.max(5, lp)}%`;
        pair.l.textContent = `${lp}%`;
      };
      setBar(spReq, sReq, lReq);
      setBar(spOut, sOut, lOut);
      setBar(spIn, sIn, lIn);

      progFill.style.width = `${(p * 100).toFixed(1)}%`;
    },
    0.9,
  );

  controls.append(clockBadge, ctrl.pauseBtn);
  top.append(title, controls);
  root.append(top, surface, progTrack);
}

/* =========================================================================
 * 6. CHUNK-STALL LOOP (simple auto-play, no forensic tab clutter)
 * ========================================================================= */
const STALL_TOKENS = [
  'On ',
  'a ',
  'quiet ',
  'GPU, ',
  'replies ',
  'stream ',
  'at ',
  '82 ',
  'tokens/s—',
  'faster ',
  'than ',
  'anyone ',
  'can ',
  'read. ',
  'Behind ',
  'a ',
  'long ',
  'prompt, ',
  'every ',
  '4,096-token ',
  'chunk ',
  'freezes ',
  'text ',
  'for ',
  'a ',
  'full ',
  'second.',
];

function mountChunkStallLoop(root: HTMLElement): void {
  root.innerHTML = '';

  const top = el('div', 'anim-top');
  const title = el(
    'p',
    'anim-title',
    'How Prefill Chunks Freeze Active Replies',
  );
  const grid = el('div', 'anim-two-col');

  const left = el('div', 'anim-subcard is-highlight');
  left.innerHTML = `
    <div class="anim-subcard-head">
      <span>Quiet GPU</span>
      <span class="a-badge">82 tok/s ✓</span>
    </div>
    <div class="stream-box" data-fast></div>
    <span class="anim-caption" data-fast-status>Finished cleanly</span>
  `;

  const right = el('div', 'anim-subcard is-alert');
  right.innerHTML = `
    <div class="anim-subcard-head">
      <span>Shared GPU (chunked prefill)</span>
      <span class="a-badge is-danger">~1 tok/s ✗</span>
    </div>
    <div class="stream-box" data-slow></div>
    <div class="chunk-meter"><div class="chunk-meter-fill" data-chunk></div></div>
    <span class="anim-caption" data-slow-status>Waiting behind 4,096-token chunk…</span>
  `;

  const fastBox = left.querySelector('[data-fast]') as HTMLElement;
  const fastStatus = left.querySelector('[data-fast-status]') as HTMLElement;
  const slowBox = right.querySelector('[data-slow]') as HTMLElement;
  const chunkFill = right.querySelector('[data-chunk]') as HTMLElement;
  const slowStatus = right.querySelector('[data-slow-status]') as HTMLElement;

  grid.append(left, right);

  const progTrack = el('div', 'anim-progress');
  const progFill = el('div', 'anim-progress-fill');
  progTrack.append(progFill);

  const ctrl = runLoop(
    root,
    7800,
    (p) => {
      const simMs = p * 7800;
      const fastCount = Math.min(STALL_TOKENS.length, Math.floor(simMs / 24));
      fastBox.textContent = STALL_TOKENS.slice(0, fastCount).join('');
      if (fastCount < STALL_TOKENS.length) {
        fastBox.append(el('span', 'stream-cursor'));
        fastStatus.textContent = 'Streaming smoothly…';
      } else {
        fastStatus.textContent = 'Finished in 0.6 s';
      }

      const cycleMs = 1100;
      const slowCount = Math.min(
        STALL_TOKENS.length,
        Math.floor(simMs / cycleMs),
      );
      const inCycle = (simMs % cycleMs) / cycleMs;
      const blocking = inCycle > 0.1;

      slowBox.textContent = STALL_TOKENS.slice(0, slowCount).join('');
      slowBox.append(
        el('span', blocking ? 'stream-cursor is-frozen' : 'stream-cursor'),
      );
      chunkFill.style.width = `${(inCycle * 100).toFixed(0)}%`;
      const chunkNum = Math.floor(simMs / cycleMs) + 1;
      slowStatus.textContent = blocking
        ? `Frozen — running 4,096-token prefill chunk #${chunkNum}`
        : 'Emitted 1 word — next chunk starting…';

      progFill.style.width = `${(p * 100).toFixed(1)}%`;
    },
    0.72,
  );

  top.append(title, ctrl.pauseBtn);
  root.append(top, grid, progTrack);
}

/* =========================================================================
 * 7. PREFIX CACHE FAILURE #1: The 1,056-Token Block Floor
 * ========================================================================= */
function mountCacheBlockFloor(root: HTMLElement): void {
  root.innerHTML = '';

  const top = el('div', 'anim-top');
  const title = el(
    'p',
    'anim-title',
    'Why Short Shared Prefixes Missed the Cache',
  );
  const badge = el('span', 'a-badge is-danger', '0 cached blocks');

  const surface = el('div', 'anim-surface');
  const pool = el('div', 'pool-bar');
  const fillSeg = el('div', 'pool-seg is-amber', '900 shared tokens');
  const gapSeg = el('div', 'pool-seg is-evicted', '156 short');
  pool.append(fillSeg, gapSeg);

  const note = el('p', 'anim-caption');
  surface.append(pool, note);

  const progTrack = el('div', 'anim-progress');
  const progFill = el('div', 'anim-progress-fill');
  progTrack.append(progFill);

  const ctrl = runLoop(
    root,
    6000,
    (p) => {
      if (p < 0.45) {
        const fill = Math.min(85, (p / 0.42) * 85);
        fillSeg.style.width = `${fill.toFixed(0)}%`;
        fillSeg.textContent =
          fill > 35 ? `${Math.round((fill / 85) * 900)} shared tokens` : '';
        gapSeg.style.width = '0%';
        gapSeg.textContent = '';
        badge.textContent = 'Filling 1,056-token block…';
        badge.className = 'a-badge is-warn';
        note.textContent =
          'A shared 900-token system prompt enters a single 1,056-token hybrid cache block.';
      } else {
        fillSeg.style.width = '85%';
        fillSeg.textContent = '900 shared tokens';
        gapSeg.style.width = '15%';
        gapSeg.textContent = '156 short';
        badge.textContent = 'Block incomplete → 0 hits';
        badge.className = 'a-badge is-danger';
        note.textContent =
          'Because it never fills a full 1,056-token block, vLLM cannot cache it—every request recomputes those 900 tokens from scratch.';
      }
      progFill.style.width = `${(p * 100).toFixed(1)}%`;
    },
    0.75,
  );

  const controls = el('div', 'anim-controls');
  controls.append(badge, ctrl.pauseBtn);
  top.append(title, controls);
  root.append(top, surface, progTrack);
}

/* =========================================================================
 * 8. PREFIX CACHE FAILURE #2: Instant Eviction in the 267k KV Pool
 * ========================================================================= */
function mountCacheEviction(root: HTMLElement): void {
  root.innerHTML = '';

  const top = el('div', 'anim-top');
  const title = el(
    'p',
    'anim-title',
    'Why Long Sessions Got Evicted Before Reuse',
  );
  const badge = el('span', 'a-badge', 'Step 1 · Prompt A cached');

  const surface = el('div', 'anim-surface');
  const pool = el('div', 'pool-bar');
  const seg1 = el('div', 'pool-seg is-green');
  const seg2 = el('div', 'pool-seg is-red');
  pool.append(seg1, seg2);

  const note = el('p', 'anim-caption');
  surface.append(pool, note);

  const progTrack = el('div', 'anim-progress');
  const progFill = el('div', 'anim-progress-fill');
  progTrack.append(progFill);

  const ctrl = runLoop(
    root,
    7500,
    (p) => {
      if (p < 0.34) {
        seg1.className = 'pool-seg is-green';
        seg1.style.width = '54%';
        seg1.textContent = 'Prompt A · 144k (54% of pool)';
        seg2.style.width = '0%';
        seg2.textContent = '';
        badge.textContent = '1 · Prompt A cached';
        badge.className = 'a-badge';
        note.textContent =
          'Prompt A (144k tokens) fills more than half of the 267k-token KV pool on 2× L4.';
      } else if (p < 0.68) {
        seg1.className = 'pool-seg is-evicted';
        seg1.style.width = '37%';
        seg1.textContent = 'Prompt A evicted';
        seg2.className = 'pool-seg is-red';
        seg2.style.width = '63%';
        seg2.textContent = 'Prompt B · 168k (63% of pool)';
        badge.textContent = '2 · Prompt B evicts A';
        badge.className = 'a-badge is-warn';
        note.textContent =
          'Prompt B (168k tokens) arrives. Since 144k + 168k exceeds 267k, vLLM wipes Prompt A from GPU memory.';
      } else {
        seg1.className = 'pool-seg is-red';
        seg1.style.width = '54%';
        seg1.textContent = 'Prompt A (turn 2) · cache miss!';
        seg2.className = 'pool-seg is-evicted';
        seg2.style.width = '46%';
        seg2.textContent = 'Prompt B evicted';
        badge.textContent = '3 · Cache miss (0% reuse)';
        badge.className = 'a-badge is-danger';
        note.textContent =
          'When Prompt A returns for turn 2, its cache is gone—forcing a full recompute and evicting Prompt B in a cycle.';
      }
      progFill.style.width = `${(p * 100).toFixed(1)}%`;
    },
    0.55,
  );

  const controls = el('div', 'anim-controls');
  controls.append(badge, ctrl.pauseBtn);
  top.append(title, controls);
  root.append(top, surface, progTrack);
}

/* =========================================================================
 * 9. HARDWARE PREFILL WALL: 5-Second Race on 2× L4
 * ========================================================================= */
function mountPrefillWall(root: HTMLElement): void {
  root.innerHTML = '';

  const top = el('div', 'anim-top');
  const title = el(
    'p',
    'anim-title',
    'Racing the 5-Second Prefill Wall on 2× L4',
  );
  const timerBadge = el('span', 'a-badge', '0.0 s / 5.0 s');

  const surface = el('div', 'anim-surface');
  const prompts = [
    { label: '4k prompt', needSec: 0.8 },
    { label: '20k prompt', needSec: 4.5 },
    { label: '65k prompt', needSec: 14.8 },
    { label: '180k prompt', needSec: 54.8 },
  ];

  const list = el('div', 'race-list');
  const rows = prompts.map((item) => {
    const row = el('div', 'race-row');
    row.append(el('strong', '', item.label));
    const track = el('div', 'race-track');
    const fill = el('div', 'race-fill');
    track.append(fill);
    const stat = el('span', 'hero-user-state', '0%');
    row.append(track, stat);
    list.append(row);
    return { item, fill, stat };
  });

  const wallNote = el('div', 'race-wall');
  wallNote.innerHTML =
    '<strong>The physics limit:</strong> Without a prefix-cache hit, roughly <strong>35% of our production prompts</strong> exceed ~22k tokens and cannot finish prefill within 5 seconds on two L4 GPUs—even on an empty server.';

  surface.append(list, wallNote);

  const progTrack = el('div', 'anim-progress');
  const progFill = el('div', 'anim-progress-fill');
  progTrack.append(progFill);

  const ctrl = runLoop(
    root,
    6800,
    (p) => {
      // Sweep 0..5.0s over first 74% of loop, hold result for last 26%
      const sec = Math.min(5.0, (p / 0.74) * 5.0);
      timerBadge.textContent = `${sec.toFixed(1)} s / 5.0 s`;
      timerBadge.className = 'a-badge' + (sec >= 5.0 ? ' is-danger' : '');

      rows.forEach(({ item, fill, stat }) => {
        const pct = Math.min(100, (sec / item.needSec) * 100);
        const done = pct >= 99.9;
        const failed = !done && sec >= 5.0;

        fill.style.width = `${pct.toFixed(1)}%`;
        fill.className = 'race-fill' + (failed ? ' is-fail' : '');

        if (done) {
          stat.textContent = `Done (${item.needSec} s) ✓`;
          stat.className = 'hero-user-state';
        } else if (failed) {
          stat.textContent = `${Math.round(pct)}% (${Math.round(item.needSec)} s) ✗`;
          stat.className = 'hero-user-state is-stuck';
        } else {
          stat.textContent = `${Math.round(pct)}% read`;
          stat.className = 'hero-user-state is-slow';
        }
      });

      progFill.style.width = `${(p * 100).toFixed(1)}%`;
    },
    0.85,
  );

  const controls = el('div', 'anim-controls');
  controls.append(timerBadge, ctrl.pauseBtn);
  top.append(title, controls);
  root.append(top, surface, progTrack);
}

function initVllmPart1Charts(): void {
  const mounts = document.querySelectorAll<HTMLElement>('[data-vllm-chart]');
  mounts.forEach((node) => {
    const kind = node.dataset.vllmChart;
    if (kind === 'hero-loop') mountHeroLoop(node);
    else if (kind === 'vllm-batching') mountVllmBatching(node);
    else if (kind === 'prefill-decode-kv') mountPrefillDecodeKv(node);
    else if (kind === 'ttft-tpot-goodput') mountTtftTpotGoodput(node);
    else if (kind === 'traffic-shape') mountTrafficShape(node);
    else if (kind === 'chunk-stall-loop') mountChunkStallLoop(node);
    else if (kind === 'cache-block-floor') mountCacheBlockFloor(node);
    else if (kind === 'cache-eviction') mountCacheEviction(node);
    else if (kind === 'prefill-wall') mountPrefillWall(node);
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initVllmPart1Charts);
} else {
  initVllmPart1Charts();
}
