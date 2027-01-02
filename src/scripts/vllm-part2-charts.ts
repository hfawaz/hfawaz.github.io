/* Zero-dependency auto-playing looping animations for Part 2 (3 focused figures) */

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
  ariaTitle: string,
  onFrame: (progress: number, paused: boolean) => void,
  staticProgress = 0.85,
): { pauseBtn: HTMLButtonElement; setProgress: (p: number) => void } {
  let paused = reducedMotion();
  let visible = true;
  let elapsed = paused ? staticProgress * durationMs : 0;
  let last = performance.now();
  let rafId: number | null = null;

  const pauseBtn = el('button', 'anim-pause', paused ? 'Play' : 'Pause');
  pauseBtn.type = 'button';

  const syncPauseBtn = () => {
    pauseBtn.textContent = paused ? 'Play' : 'Pause';
    pauseBtn.setAttribute('aria-pressed', String(paused));
    pauseBtn.setAttribute(
      'aria-label',
      `${paused ? 'Play' : 'Pause'} "${ariaTitle}" animation`,
    );
  };
  syncPauseBtn();

  function stop(): void {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  function step(now: number): void {
    rafId = null;
    if (paused || !visible) return;
    const dt = Math.max(0, Math.min(64, now - last));
    last = now;
    elapsed = (elapsed + dt) % durationMs;
    onFrame(elapsed / durationMs, false);
    rafId = requestAnimationFrame(step);
  }

  function syncRunning(): void {
    if (!paused && visible) {
      if (rafId === null) {
        last = performance.now();
        rafId = requestAnimationFrame(step);
      }
    } else {
      stop();
    }
  }

  pauseBtn.addEventListener('click', () => {
    paused = !paused;
    syncPauseBtn();
    onFrame(elapsed / durationMs, paused);
    syncRunning();
  });

  if (typeof IntersectionObserver !== 'undefined') {
    const io = new IntersectionObserver(
      (entries) => {
        visible = entries[0]?.isIntersecting ?? true;
        syncRunning();
      },
      { threshold: 0.08 },
    );
    io.observe(root);
  }

  onFrame(elapsed / durationMs, paused);
  syncRunning();

  return {
    pauseBtn,
    setProgress: (p: number) => {
      elapsed = (((p % 1) + 1) % 1) * durationMs;
      last = performance.now();
      onFrame(elapsed / durationMs, paused);
    },
  };
}

/* =========================================================================
 * FIG. 1 — HERO LOOP: Clean 3-stage LinkedIn-ready comparison
 * ========================================================================= */
const PART2_HERO_STAGES = [
  {
    pill: 'Baseline',
    solo: '81 tok/s',
    soloPct: 58,
    soloTag: 'v0.21.0 · EP on',
    gp: '41%',
    gpTag: 'Slow PCIe sync',
    gpTone: 'danger' as const,
    rows: [
      { label: 'Smooth streams', pct: 63, tone: 'slow', val: '63%' },
      { label: 'Cache hits', pct: 2, tone: 'stuck', val: '0.1%' },
    ],
  },
  {
    pill: 'Custom Triton',
    solo: '94 tok/s',
    soloPct: 91,
    soloTag: '+16% faster ↑',
    gp: '45%',
    gpTag: 'No gain (-2 pp)',
    gpTone: 'warn' as const,
    rows: [
      { label: 'Smooth streams', pct: 72, tone: 'slow', val: '72%' },
      { label: 'Cache hits', pct: 2, tone: 'stuck', val: '0.1%' },
    ],
  },
  {
    pill: 'Upgraded vLLM',
    solo: '96 tok/s',
    soloPct: 97,
    soloTag: 'Fastest ↑',
    gp: '47%',
    gpTag: '55× cache hits ✓',
    gpTone: 'ok' as const,
    rows: [
      { label: 'Smooth streams', pct: 77, tone: 'ok', val: '77%' },
      { label: 'Cache hits', pct: 86, tone: 'ok', val: '5.5% (55×)' },
    ],
  },
];

function mountPart2HeroLoop(stage: HTMLElement): void {
  stage.innerHTML = '';

  const top = el('div', 'anim-top');
  const title = el('p', 'anim-title', 'Why Upgrading Beat Custom Kernels');
  const controls = el('div', 'anim-controls');
  const pillsWrap = el('div', 'anim-stage-pills');
  pillsWrap.setAttribute('role', 'group');
  pillsWrap.setAttribute('aria-label', 'Single-node tuning stage');

  const pillBtns: HTMLButtonElement[] = [];
  PART2_HERO_STAGES.forEach((st) => {
    const b = el('button', 'anim-stage-pill', st.pill);
    b.type = 'button';
    pillBtns.push(b);
    pillsWrap.append(b);
  });

  const stack = el('div', 'hero-stack');

  const soloStrip = el('div', 'hero-tp-strip');
  const soloHead = el('div', 'hero-strip-head');
  const soloLabel = el(
    'span',
    'hero-strip-label',
    'Solo Decode Speed (1 user)',
  );
  const soloRight = el('div');
  const soloNum = el('span', 'hero-strip-num', '81 tok/s');
  const soloTag = el('span', 'a-badge', 'v0.21.0 · EP on');
  soloRight.append(soloNum, soloTag);
  soloHead.append(soloLabel, soloRight);
  const soloTrack = el('div', 'hero-bar-track');
  const soloFill = el('div', 'hero-bar-fill');
  soloTrack.append(soloFill);
  soloStrip.append(soloHead, soloTrack);

  const prodPanel = el('div', 'anim-surface');
  const gpHead = el('div', 'hero-gp-head');
  const gpLeft = el('div');
  const gpLbl = el('div', 'hero-strip-label', 'Production Goodput');
  const gpNum = el('div', 'hero-gp-num', '41%');
  gpLeft.append(gpLbl, gpNum);
  const gpTag = el('span', 'a-badge', 'Slow PCIe sync');
  gpHead.append(gpLeft, gpTag);

  const rowsList = el('div', 'hero-users-list');
  const rowRefs: Array<{ bar: HTMLElement; val: HTMLElement }> = [];
  PART2_HERO_STAGES[0].rows.forEach((r) => {
    const row = el('div', 'hero-user-row p2-metric-row');
    row.append(el('span', 'hero-user-name', r.label));
    const track = el('div', 'hero-user-track');
    const bar = el('div', 'hero-user-bar');
    track.append(bar);
    const val = el('span', 'hero-user-state', r.val);
    row.append(track, val);
    rowsList.append(row);
    rowRefs.push({ bar, val });
  });

  prodPanel.append(gpHead, rowsList);
  stack.append(soloStrip, prodPanel);

  const progTrack = el('div', 'anim-progress');
  const progFill = el('div', 'anim-progress-fill');
  progTrack.append(progFill);

  let lastIdx = -1;
  let lastProg = '';

  const ctrl = runLoop(
    stage,
    9600,
    'Why Upgrading Beat Custom Kernels',
    (progress, isPaused) => {
      const idx = Math.max(0, Math.min(2, Math.floor(progress * 3)));
      const local = progress * 3 - idx;
      const st = PART2_HERO_STAGES[idx];

      if (idx !== lastIdx) {
        pillBtns.forEach((b, i) => {
          const active = i === idx;
          b.classList.toggle('is-active', active);
          b.setAttribute('aria-pressed', String(active));
        });

        soloNum.textContent = st.solo;
        soloTag.textContent = st.soloTag;
        soloFill.style.width = `${st.soloPct}%`;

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
        prodPanel.classList.toggle('is-alert', st.gpTone === 'danger');

        st.rows.forEach((r, i) => {
          rowRefs[i].bar.style.width = `${r.pct}%`;
          rowRefs[i].bar.className =
            'hero-user-bar' +
            (r.tone === 'slow'
              ? ' is-slow'
              : r.tone === 'stuck'
                ? ' is-stuck'
                : '');
          rowRefs[i].val.textContent = r.val;
          rowRefs[i].val.className =
            'hero-user-state' +
            (r.tone === 'slow'
              ? ' is-slow'
              : r.tone === 'stuck'
                ? ' is-stuck'
                : '');
        });

        lastIdx = idx;
      }

      st.rows.forEach((r, i) => {
        if (r.tone === 'ok' && !isPaused) {
          const scale = 1 + Math.sin(local * Math.PI * 3 + i) * 0.02;
          rowRefs[i].bar.style.transform = `scaleX(${scale.toFixed(4)})`;
        } else if (rowRefs[i].bar.style.transform) {
          rowRefs[i].bar.style.transform = '';
        }
      });

      const progStr = `${(progress * 100).toFixed(1)}%`;
      if (progStr !== lastProg) {
        progFill.style.width = progStr;
        lastProg = progStr;
      }
    },
    0.85,
  );

  pillBtns.forEach((b, idx) =>
    b.addEventListener('click', () => ctrl.setProgress((idx + 0.02) / 3)),
  );
  controls.append(pillsWrap, ctrl.pauseBtn);
  top.append(title, controls);
  stage.append(top, stack, progTrack);
}

/* =========================================================================
 * FIG. 2 — SINGLE-EYE ANIMATION: Expert Parallelism vs. Pure TP=2 on PCIe
 * ========================================================================= */
function mountTpVsEpLoop(stage: HTMLElement): void {
  stage.innerHTML = '';

  const top = el('div', 'anim-top');
  const title = el(
    'p',
    'anim-title',
    'Expert Parallelism vs. Pure TP=2 on 2 PCIe GPUs',
  );

  const surface = el('div', 'anim-surface');

  const W = 640;
  const H = 224;
  const svg = svgEl('svg', {
    viewBox: `0 0 ${W} ${H}`,
    role: 'img',
    'aria-label':
      'Unified animation comparing Expert Parallelism shipping tokens back and forth over PCIe against Pure Tensor Parallelism slicing every expert across both GPUs for one fast sync.',
  });

  // --- TOP BAND: Expert Parallelism (EP on) ---
  svg.append(
    svgEl(
      'text',
      { x: 6, y: 18, fill: '#9e3521', 'font-size': 11, 'font-weight': 700 },
      'Expert Parallelism (EP on) — whole experts live on separate GPUs',
    ),
    svgEl(
      'text',
      {
        x: 634,
        y: 18,
        'text-anchor': 'end',
        fill: '#9e3521',
        'font-size': 10,
        'font-weight': 700,
      },
      '41% goodput · 472 ms P95',
    ),
    // GPU 0
    svgEl('rect', {
      x: 6,
      y: 28,
      width: 214,
      height: 62,
      rx: 6,
      fill: '#fffbfa',
      stroke: '#dfb3a8',
      'stroke-width': 1.2,
    }),
    svgEl(
      'text',
      { x: 18, y: 46, fill: '#25352e', 'font-size': 10, 'font-weight': 700 },
      'GPU 0 (L4)',
    ),
    svgEl(
      'text',
      { x: 18, y: 63, fill: '#6b2416', 'font-size': 9.5 },
      'Experts 1–128',
    ),
    svgEl(
      'text',
      { x: 18, y: 79, fill: '#6b766e', 'font-size': 8.8 },
      'Sends tokens to GPU 1, waits',
    ),
    // GPU 1
    svgEl('rect', {
      x: 420,
      y: 28,
      width: 214,
      height: 62,
      rx: 6,
      fill: '#fffbfa',
      stroke: '#dfb3a8',
      'stroke-width': 1.2,
    }),
    svgEl(
      'text',
      { x: 432, y: 46, fill: '#25352e', 'font-size': 10, 'font-weight': 700 },
      'GPU 1 (L4)',
    ),
    svgEl(
      'text',
      { x: 432, y: 63, fill: '#6b2416', 'font-size': 9.5 },
      'Experts 129–256',
    ),
    svgEl(
      'text',
      { x: 432, y: 79, fill: '#6b766e', 'font-size': 8.8 },
      'Runs experts, sends back',
    ),
    // PCIe bridge (two arrows: dispatch + combine)
    svgEl('line', {
      x1: 226,
      y1: 48,
      x2: 414,
      y2: 48,
      stroke: '#dfb3a8',
      'stroke-width': 2,
      'stroke-dasharray': '4 3',
    }),
    svgEl('line', {
      x1: 226,
      y1: 72,
      x2: 414,
      y2: 72,
      stroke: '#dfb3a8',
      'stroke-width': 2,
      'stroke-dasharray': '4 3',
    }),
    svgEl(
      'text',
      {
        x: 320,
        y: 41,
        'text-anchor': 'middle',
        fill: '#9e3521',
        'font-size': 8.8,
        'font-weight': 700,
      },
      '1. Dispatch tokens over PCIe →',
    ),
    svgEl(
      'text',
      {
        x: 320,
        y: 86,
        'text-anchor': 'middle',
        fill: '#9e3521',
        'font-size': 8.8,
        'font-weight': 700,
      },
      '← 2. Combine results every layer',
    ),
  );

  const epSend = svgEl('rect', {
    x: 230,
    y: 42,
    width: 24,
    height: 12,
    rx: 3,
    fill: '#9e3521',
  });
  const epBack = svgEl('rect', {
    x: 386,
    y: 66,
    width: 24,
    height: 12,
    rx: 3,
    fill: '#c27829',
    opacity: 0,
  });
  svg.append(epSend, epBack);

  // Divider
  svg.append(
    svgEl('line', {
      x1: 6,
      y1: 112,
      x2: 634,
      y2: 112,
      stroke: '#dcded5',
      'stroke-width': 1,
      'stroke-dasharray': '4 3',
    }),
  );

  // --- BOTTOM BAND: Pure TP=2 (EP off) ---
  svg.append(
    svgEl(
      'text',
      { x: 6, y: 132, fill: '#285542', 'font-size': 11, 'font-weight': 700 },
      'Pure Tensor Parallelism (EP off) — every expert sliced evenly across both GPUs',
    ),
    svgEl(
      'text',
      {
        x: 634,
        y: 132,
        'text-anchor': 'end',
        fill: '#285542',
        'font-size': 10,
        'font-weight': 700,
      },
      '47% goodput (+6 pp) · 227 ms P95',
    ),
    // GPU 0
    svgEl('rect', {
      x: 6,
      y: 142,
      width: 214,
      height: 62,
      rx: 6,
      fill: '#fbfcf9',
      stroke: '#9cbba8',
      'stroke-width': 1.2,
    }),
    svgEl(
      'text',
      { x: 18, y: 160, fill: '#25352e', 'font-size': 10, 'font-weight': 700 },
      'GPU 0 (L4)',
    ),
    svgEl(
      'text',
      { x: 18, y: 177, fill: '#285542', 'font-size': 9.5 },
      'First half of all 256 experts',
    ),
    svgEl(
      'text',
      { x: 18, y: 193, fill: '#4d5a51', 'font-size': 8.8 },
      'Computes locally, no routing hop',
    ),
    // GPU 1
    svgEl('rect', {
      x: 420,
      y: 142,
      width: 214,
      height: 62,
      rx: 6,
      fill: '#fbfcf9',
      stroke: '#9cbba8',
      'stroke-width': 1.2,
    }),
    svgEl(
      'text',
      { x: 432, y: 160, fill: '#25352e', 'font-size': 10, 'font-weight': 700 },
      'GPU 1 (L4)',
    ),
    svgEl(
      'text',
      { x: 432, y: 177, fill: '#285542', 'font-size': 9.5 },
      'Second half of all 256 experts',
    ),
    svgEl(
      'text',
      { x: 432, y: 193, fill: '#4d5a51', 'font-size': 8.8 },
      'Computes locally, no routing hop',
    ),
    // Fast single P2P sync bridge
    svgEl('line', {
      x1: 226,
      y1: 173,
      x2: 414,
      y2: 173,
      stroke: '#285542',
      'stroke-width': 2.2,
    }),
    svgEl(
      'text',
      {
        x: 320,
        y: 162,
        'text-anchor': 'middle',
        fill: '#285542',
        'font-size': 9,
        'font-weight': 700,
      },
      'Single fast P2P sum',
    ),
    svgEl(
      'text',
      {
        x: 320,
        y: 192,
        'text-anchor': 'middle',
        fill: '#4d5a51',
        'font-size': 8.8,
        'font-weight': 600,
      },
      'No all-to-all token shuffling ✓',
    ),
  );

  const tpLeft = svgEl('circle', { cx: 232, cy: 173, r: 5.5, fill: '#285542' });
  const tpRight = svgEl('circle', {
    cx: 408,
    cy: 173,
    r: 5.5,
    fill: '#285542',
  });
  const tpMerge = svgEl('circle', {
    cx: 320,
    cy: 173,
    r: 8,
    fill: '#285542',
    opacity: 0,
  });
  svg.append(tpLeft, tpRight, tpMerge);

  surface.append(svg);

  const progTrack = el('div', 'anim-progress');
  const progFill = el('div', 'anim-progress-fill');
  progTrack.append(progFill);

  const ctrl = runLoop(
    stage,
    5600,
    'Expert Parallelism vs. Pure TP=2 on 2 PCIe GPUs',
    (p) => {
      // EP takes the whole cycle: 0..0.46 dispatch right, 0.46..0.54 compute, 0.54..1.0 combine left
      if (p < 0.46) {
        const t = p / 0.46;
        epSend.setAttribute('opacity', '1');
        epSend.setAttribute('x', (228 + t * 160).toFixed(1));
        epBack.setAttribute('opacity', '0');
      } else if (p < 0.56) {
        epSend.setAttribute('opacity', '0.35');
        epSend.setAttribute('x', '388');
        epBack.setAttribute('opacity', '0');
      } else {
        const t = (p - 0.56) / 0.44;
        epSend.setAttribute('opacity', '0');
        epBack.setAttribute('opacity', '1');
        epBack.setAttribute('x', (388 - t * 160).toFixed(1));
      }

      // Pure TP=2 completes two crisp fast pulses in the same cycle
      const tpPhase = (p * 2) % 1;
      if (tpPhase < 0.45) {
        const t = tpPhase / 0.45;
        tpLeft.setAttribute('opacity', '1');
        tpRight.setAttribute('opacity', '1');
        tpLeft.setAttribute('cx', (232 + t * 88).toFixed(1));
        tpRight.setAttribute('cx', (408 - t * 88).toFixed(1));
        tpMerge.setAttribute('opacity', '0');
      } else if (tpPhase < 0.65) {
        tpLeft.setAttribute('opacity', '0');
        tpRight.setAttribute('opacity', '0');
        tpMerge.setAttribute('opacity', '0.95');
      } else {
        const t = (tpPhase - 0.65) / 0.35;
        tpLeft.setAttribute('opacity', '1');
        tpRight.setAttribute('opacity', '1');
        tpLeft.setAttribute('cx', (320 - t * 88).toFixed(1));
        tpRight.setAttribute('cx', (320 + t * 88).toFixed(1));
        tpMerge.setAttribute('opacity', '0');
      }

      progFill.style.width = `${(p * 100).toFixed(1)}%`;
    },
    0.72,
  );

  top.append(title, ctrl.pauseBtn);
  stage.append(top, surface, progTrack);
}

/* =========================================================================
 * FIG. 4 — HYBRID MAMBA PREFIX GRANULARITY + 32 GiB CPU KV OFFLOAD
 * ========================================================================= */
function mountMambaOffloadLoop(stage: HTMLElement): void {
  stage.innerHTML = '';

  const top = el('div', 'anim-top');
  const title = el(
    'p',
    'anim-title',
    'How 64-Token Sub-Blocks & CPU Offload Revive Prefix Caching',
  );
  const controls = el('div', 'anim-controls');
  const pillsWrap = el('div', 'anim-stage-pills');
  pillsWrap.setAttribute('role', 'group');
  pillsWrap.setAttribute('aria-label', 'vLLM prefix caching mode');

  const pillOld = el('button', 'anim-stage-pill', 'v0.21.0 (GPU-only)');
  pillOld.type = 'button';
  const pillNew = el('button', 'anim-stage-pill', 'v0.36.0 (Offload + 64-tok)');
  pillNew.type = 'button';
  pillsWrap.append(pillOld, pillNew);

  const surface = el('div', 'anim-surface');

  const W = 640;
  const H = 252;
  const svg = svgEl('svg', {
    viewBox: `0 0 ${W} ${H}`,
    role: 'img',
    'aria-label':
      'Animated comparison of v0.21.0 GPU-only 1,056-token prefix blocks versus v0.36.0 64-token sub-block matching and 32 GiB CPU KV offloading.',
  });

  // --- LANE 1: Short shared prompt (640 tokens) ---
  svg.append(
    svgEl(
      'text',
      {
        x: 6,
        y: 18,
        fill: '#25352e',
        'font-size': 11,
        'font-weight': 700,
      },
      '1. Shared system prompt (640 tokens)',
    ),
  );
  const lane1Status = svgEl(
    'text',
    {
      x: 634,
      y: 18,
      'text-anchor': 'end',
      fill: '#9e3521',
      'font-size': 10.5,
      'font-weight': 700,
    },
    '0% hit · under 1,056-tok floor',
  );
  svg.append(lane1Status);

  const blockBg = svgEl('rect', {
    x: 6,
    y: 28,
    width: 384,
    height: 36,
    rx: 5,
    fill: '#f7f7f2',
    stroke: '#bac4b8',
    'stroke-width': 1.2,
    'stroke-dasharray': '4 3',
  });
  svg.append(blockBg);

  const oldFillGroup = svgEl('g');
  const oldPromptFill = svgEl('rect', {
    x: 8,
    y: 30,
    width: 0,
    height: 32,
    rx: 4,
    fill: '#dfb3a8',
  });
  const oldPromptLbl = svgEl(
    'text',
    {
      x: 124,
      y: 50,
      'text-anchor': 'middle',
      fill: '#6b2416',
      'font-size': 10,
      'font-weight': 700,
      opacity: 0,
    },
    '640 / 1,056 tok — block unfilled',
  );
  const oldFloorLbl = svgEl(
    'text',
    {
      x: 382,
      y: 50,
      'text-anchor': 'end',
      fill: '#6b766e',
      'font-size': 9.2,
      'font-weight': 600,
    },
    '1,056-tok floor',
  );
  oldFillGroup.append(oldPromptFill, oldPromptLbl, oldFloorLbl);
  svg.append(oldFillGroup);

  const newSubGroup = svgEl('g', { opacity: 0 });
  const subCells: SVGRectElement[] = [];
  for (let i = 0; i < 16; i += 1) {
    const cx = 10 + i * 23.6;
    const cell = svgEl('rect', {
      x: cx.toFixed(1),
      y: 32,
      width: 20.6,
      height: 28,
      rx: 3,
      fill: '#ecefe7',
      stroke: '#cfd6cb',
      'stroke-width': 0.9,
    });
    subCells.push(cell);
    newSubGroup.append(cell);
  }
  const newSubCap = svgEl(
    'text',
    {
      x: 128,
      y: 50,
      'text-anchor': 'middle',
      fill: '#ffffff',
      'font-size': 9.5,
      'font-weight': 700,
      opacity: 0,
    },
    '10 × 64-tok sub-blocks cached ✓',
  );
  newSubGroup.append(newSubCap);
  svg.append(newSubGroup);

  const lane1OutcomeBg = svgEl('rect', {
    x: 404,
    y: 28,
    width: 230,
    height: 36,
    rx: 5,
    fill: '#f9ebe7',
    stroke: '#dfb3a8',
    'stroke-width': 1,
  });
  const lane1OutcomeTxt = svgEl(
    'text',
    {
      x: 519,
      y: 50,
      'text-anchor': 'middle',
      fill: '#9e3521',
      'font-size': 10.2,
      'font-weight': 700,
    },
    'Recomputed from scratch ✗',
  );
  svg.append(lane1OutcomeBg, lane1OutcomeTxt);

  svg.append(
    svgEl('line', {
      x1: 6,
      y1: 82,
      x2: 634,
      y2: 82,
      stroke: '#dcded5',
      'stroke-width': 1,
      'stroke-dasharray': '4 3',
    }),
  );

  // --- LANE 2: Long-session eviction vs. 32 GiB CPU KV Offload ---
  svg.append(
    svgEl(
      'text',
      {
        x: 6,
        y: 102,
        fill: '#25352e',
        'font-size': 11,
        'font-weight': 700,
      },
      '2. Multi-turn long sessions (144k + 168k > 267k GPU KV pool)',
    ),
  );
  const lane2Status = svgEl(
    'text',
    {
      x: 634,
      y: 102,
      'text-anchor': 'end',
      fill: '#9e3521',
      'font-size': 10.5,
      'font-weight': 700,
    },
    'GPU-only · evicted & lost',
  );
  svg.append(lane2Status);

  svg.append(
    svgEl('rect', {
      x: 6,
      y: 114,
      width: 264,
      height: 98,
      rx: 6,
      fill: '#f7f7f2',
      stroke: '#bac4b8',
      'stroke-width': 1.2,
    }),
  );
  const gpuHeader = svgEl(
    'text',
    {
      x: 16,
      y: 132,
      fill: '#25352e',
      'font-size': 10,
      'font-weight': 700,
    },
    '2× L4 GPU KV Cache (267k tok)',
  );
  svg.append(gpuHeader);

  const sessAGpu = svgEl('rect', {
    x: 16,
    y: 142,
    width: 114,
    height: 30,
    rx: 4,
    fill: '#285542',
  });
  const sessAGpuTxt = svgEl(
    'text',
    {
      x: 73,
      y: 161,
      'text-anchor': 'middle',
      fill: '#ffffff',
      'font-size': 9.8,
      'font-weight': 700,
    },
    'Session A · 144k',
  );
  const sessBGpu = svgEl('rect', {
    x: 16,
    y: 142,
    width: 146,
    height: 30,
    rx: 4,
    fill: '#4d6f5d',
    opacity: 0,
  });
  const sessBGpuTxt = svgEl(
    'text',
    {
      x: 89,
      y: 161,
      'text-anchor': 'middle',
      fill: '#ffffff',
      'font-size': 9.8,
      'font-weight': 700,
      opacity: 0,
    },
    'Session B · 168k',
  );
  const gpuSubNote = svgEl(
    'text',
    {
      x: 16,
      y: 196,
      fill: '#4d5a51',
      'font-size': 9.5,
      'font-weight': 600,
    },
    'Session A cached in VRAM',
  );
  svg.append(sessAGpu, sessAGpuTxt, sessBGpu, sessBGpuTxt, gpuSubNote);

  const pcieLine = svgEl('line', {
    x1: 278,
    y1: 158,
    x2: 362,
    y2: 158,
    stroke: '#bac4b8',
    'stroke-width': 2,
    'stroke-dasharray': '4 3',
  });
  const pciePacket = svgEl('rect', {
    x: 280,
    y: 148,
    width: 24,
    height: 20,
    rx: 3,
    fill: '#8a5308',
    opacity: 0,
  });
  const pcieLbl = svgEl(
    'text',
    {
      x: 320,
      y: 141,
      'text-anchor': 'middle',
      fill: '#4d5a51',
      'font-size': 9,
      'font-weight': 700,
    },
    'PCIe Offload',
  );
  const pcieSpeed = svgEl(
    'text',
    {
      x: 320,
      y: 183,
      'text-anchor': 'middle',
      fill: '#6b766e',
      'font-size': 8.8,
      'font-weight': 600,
    },
    'Disabled',
  );
  svg.append(pcieLine, pciePacket, pcieLbl, pcieSpeed);

  const cpuBox = svgEl('rect', {
    x: 370,
    y: 114,
    width: 264,
    height: 98,
    rx: 6,
    fill: '#f7f7f2',
    stroke: '#bac4b8',
    'stroke-width': 1.2,
  });
  const cpuHeader = svgEl(
    'text',
    {
      x: 380,
      y: 132,
      fill: '#6b766e',
      'font-size': 10,
      'font-weight': 700,
    },
    '32 GiB Host CPU Pool (1.66M tok)',
  );
  const cpuBlock = svgEl('rect', {
    x: 380,
    y: 142,
    width: 114,
    height: 30,
    rx: 4,
    fill: '#8a5308',
    opacity: 0,
  });
  const cpuBlockTxt = svgEl(
    'text',
    {
      x: 437,
      y: 161,
      'text-anchor': 'middle',
      fill: '#ffffff',
      'font-size': 9.8,
      'font-weight': 700,
      opacity: 0,
    },
    'Session A · Saved',
  );
  const cpuNote = svgEl(
    'text',
    {
      x: 380,
      y: 196,
      fill: '#9e3521',
      'font-size': 9.5,
      'font-weight': 600,
    },
    'v0.21.0: External KV connector crashed',
  );
  svg.append(cpuBox, cpuHeader, cpuBlock, cpuBlockTxt, cpuNote);

  const bannerBg = svgEl('rect', {
    x: 6,
    y: 222,
    width: 628,
    height: 26,
    rx: 5,
    fill: '#f9ebe7',
  });
  const bannerTxt = svgEl(
    'text',
    {
      x: 320,
      y: 239,
      'text-anchor': 'middle',
      fill: '#9e3521',
      'font-size': 10.2,
      'font-weight': 700,
    },
    'v0.21.0 result: 0.0%–0.3% prefix-cache hit rate (block floor + instant eviction)',
  );
  svg.append(bannerBg, bannerTxt);

  surface.append(svg);

  const progTrack = el('div', 'anim-progress');
  const progFill = el('div', 'anim-progress-fill');
  progTrack.append(progFill);

  let lastMode = -1;

  const ctrl = runLoop(
    stage,
    11000,
    'How 64-Token Sub-Blocks and CPU Offload Revive Prefix Caching',
    (p) => {
      const mode = p < 0.48 ? 0 : 1;
      const local = mode === 0 ? p / 0.48 : (p - 0.48) / 0.52;

      if (mode !== lastMode) {
        pillOld.classList.toggle('is-active', mode === 0);
        pillOld.setAttribute('aria-pressed', String(mode === 0));
        pillNew.classList.toggle('is-active', mode === 1);
        pillNew.setAttribute('aria-pressed', String(mode === 1));

        oldFillGroup.setAttribute('opacity', mode === 0 ? '1' : '0');
        newSubGroup.setAttribute('opacity', mode === 1 ? '1' : '0');

        if (mode === 0) {
          gpuHeader.textContent = '2× L4 GPU KV Cache (267k tok)';
          lane1Status.textContent = '0% hit · under 1,056-tok floor';
          lane1Status.setAttribute('fill', '#9e3521');
          lane1OutcomeBg.setAttribute('fill', '#f9ebe7');
          lane1OutcomeBg.setAttribute('stroke', '#dfb3a8');
          lane1OutcomeTxt.textContent = 'Recomputed from scratch ✗';
          lane1OutcomeTxt.setAttribute('fill', '#9e3521');

          lane2Status.textContent = 'GPU-only · evicted & lost';
          lane2Status.setAttribute('fill', '#9e3521');
          cpuBox.setAttribute('fill', '#f4f4ef');
          cpuBox.setAttribute('stroke', '#d7dad0');
          cpuHeader.setAttribute('fill', '#6b766e');
          cpuNote.textContent = 'v0.21.0: Crashed on first cache hit';
          cpuNote.setAttribute('fill', '#9e3521');
          pcieLine.setAttribute('stroke', '#cfd4ca');
          pcieSpeed.textContent = 'Disabled';
          pcieSpeed.setAttribute('fill', '#6b766e');

          bannerBg.setAttribute('fill', '#f9ebe7');
          bannerTxt.setAttribute('fill', '#9e3521');
          bannerTxt.textContent =
            'v0.21.0 result: 0.0%–0.3% prefix-cache hit rate (block floor + instant eviction)';
        } else {
          gpuHeader.textContent = '2× L4 GPU KV Cache (292k tok)';
          lane1Status.textContent = '100% hit · 64-tok sub-blocks';
          lane1Status.setAttribute('fill', '#285542');
          lane1OutcomeBg.setAttribute('fill', '#eef4ef');
          lane1OutcomeBg.setAttribute('stroke', '#9cbba8');
          lane1OutcomeTxt.textContent = '10 sub-blocks reused ✓';
          lane1OutcomeTxt.setAttribute('fill', '#285542');

          lane2Status.textContent = 'Spilled to CPU RAM · reloaded';
          lane2Status.setAttribute('fill', '#285542');
          cpuBox.setAttribute('fill', '#fbfcf9');
          cpuBox.setAttribute('stroke', '#9cbba8');
          cpuHeader.setAttribute('fill', '#285542');
          pcieLine.setAttribute('stroke', '#285542');

          bannerBg.setAttribute('fill', '#eef4ef');
          bannerTxt.setAttribute('fill', '#285542');
          bannerTxt.textContent =
            'v0.36.0 result: 5.5%–10.2% prefix-cache hits (34–79× higher · 0 crashes)';
        }
        lastMode = mode;
      }

      if (mode === 0) {
        const fillW = Math.min(230, Math.round((local / 0.35) * 230));
        oldPromptFill.setAttribute('width', String(fillW));
        oldPromptLbl.setAttribute('opacity', local > 0.25 ? '1' : '0');

        cpuBlock.setAttribute('opacity', '0');
        cpuBlockTxt.setAttribute('opacity', '0');
        pciePacket.setAttribute('opacity', '0');
        if (local < 0.32) {
          sessAGpu.setAttribute('opacity', '1');
          sessAGpu.setAttribute('fill', '#285542');
          sessAGpuTxt.setAttribute('opacity', '1');
          sessBGpu.setAttribute('opacity', '0');
          sessBGpuTxt.setAttribute('opacity', '0');
          gpuSubNote.textContent = 'Turn 1: Session A (144k) stored in GPU';
          gpuSubNote.setAttribute('fill', '#4d5a51');
        } else if (local < 0.68) {
          sessAGpu.setAttribute('opacity', '0.25');
          sessAGpu.setAttribute('fill', '#9e3521');
          sessAGpuTxt.setAttribute('opacity', '0');
          sessBGpu.setAttribute('opacity', '1');
          sessBGpuTxt.setAttribute('opacity', '1');
          gpuSubNote.textContent = '168k doc arrives → Session A evicted!';
          gpuSubNote.setAttribute('fill', '#9e3521');
        } else {
          sessAGpu.setAttribute('opacity', '0');
          sessAGpuTxt.setAttribute('opacity', '0');
          sessBGpu.setAttribute('opacity', '1');
          sessBGpuTxt.setAttribute('opacity', '1');
          gpuSubNote.textContent = 'Turn 2 misses cache → full 45 s prefill ✗';
          gpuSubNote.setAttribute('fill', '#9e3521');
        }
      } else {
        const lit = Math.min(10, Math.floor((local / 0.38) * 10) + 1);
        subCells.forEach((cell, i) => {
          if (i < lit) {
            cell.setAttribute('fill', '#285542');
            cell.setAttribute('stroke', '#1f4434');
          } else {
            cell.setAttribute('fill', '#ecefe7');
            cell.setAttribute('stroke', '#cfd6cb');
          }
        });
        newSubCap.setAttribute('opacity', lit >= 10 ? '1' : '0');

        if (local < 0.22) {
          sessAGpu.setAttribute('opacity', '1');
          sessAGpu.setAttribute('fill', '#285542');
          sessAGpuTxt.setAttribute('opacity', '1');
          sessBGpu.setAttribute('opacity', '0');
          sessBGpuTxt.setAttribute('opacity', '0');
          pciePacket.setAttribute('opacity', '0');
          cpuBlock.setAttribute('opacity', '0');
          cpuBlockTxt.setAttribute('opacity', '0');
          gpuSubNote.textContent = 'Turn 1: Session A (144k) stored in GPU';
          gpuSubNote.setAttribute('fill', '#4d5a51');
          pcieSpeed.textContent = 'Idle';
          pcieSpeed.setAttribute('fill', '#4d5a51');
          cpuNote.textContent = '1.66M-token CPU pool ready (6× GPU)';
          cpuNote.setAttribute('fill', '#4d5a51');
        } else if (local < 0.52) {
          const t = (local - 0.22) / 0.3;
          sessAGpu.setAttribute('opacity', '0');
          sessAGpuTxt.setAttribute('opacity', '0');
          sessBGpu.setAttribute('opacity', '1');
          sessBGpuTxt.setAttribute('opacity', '1');
          pciePacket.setAttribute('opacity', '1');
          pciePacket.setAttribute('fill', '#8a5308');
          pciePacket.setAttribute('x', (278 + t * 62).toFixed(1));
          cpuBlock.setAttribute('opacity', t > 0.7 ? '1' : '0.35');
          cpuBlockTxt.setAttribute('opacity', t > 0.7 ? '1' : '0');
          gpuSubNote.textContent = '168k doc arrives → spills A to host RAM';
          gpuSubNote.setAttribute('fill', '#285542');
          pcieSpeed.textContent = 'GPU→CPU 4.6 GB/s';
          pcieSpeed.setAttribute('fill', '#8a5308');
          cpuNote.textContent = 'Saving Session A safely in RAM…';
          cpuNote.setAttribute('fill', '#8a5308');
        } else if (local < 0.72) {
          sessAGpu.setAttribute('opacity', '0');
          sessAGpuTxt.setAttribute('opacity', '0');
          sessBGpu.setAttribute('opacity', '1');
          sessBGpuTxt.setAttribute('opacity', '1');
          pciePacket.setAttribute('opacity', '0');
          cpuBlock.setAttribute('opacity', '1');
          cpuBlockTxt.setAttribute('opacity', '1');
          gpuSubNote.textContent = 'Session B completes cleanly on GPU';
          gpuSubNote.setAttribute('fill', '#285542');
          pcieSpeed.textContent = 'Resident in RAM';
          pcieSpeed.setAttribute('fill', '#285542');
          cpuNote.textContent = 'Session A preserved across eviction ✓';
          cpuNote.setAttribute('fill', '#285542');
        } else {
          const t = Math.min(1, (local - 0.72) / 0.22);
          sessBGpu.setAttribute('opacity', t < 0.5 ? '0.4' : '0');
          sessBGpuTxt.setAttribute('opacity', '0');
          sessAGpu.setAttribute('opacity', t > 0.65 ? '1' : '0.25');
          sessAGpu.setAttribute('fill', '#285542');
          sessAGpuTxt.setAttribute('opacity', t > 0.65 ? '1' : '0');
          pciePacket.setAttribute('opacity', t < 0.9 ? '1' : '0');
          pciePacket.setAttribute('fill', '#285542');
          pciePacket.setAttribute('x', (340 - t * 62).toFixed(1));
          cpuBlock.setAttribute('opacity', '1');
          cpuBlockTxt.setAttribute('opacity', '1');
          gpuSubNote.textContent = 'Turn 2 hits CPU cache → ~1.3 s TTFT ✓';
          gpuSubNote.setAttribute('fill', '#285542');
          pcieSpeed.textContent = 'CPU→GPU 11.7 GB/s';
          pcieSpeed.setAttribute('fill', '#285542');
          cpuNote.textContent = 'Reloaded over PCIe · zero recompute ✓';
          cpuNote.setAttribute('fill', '#285542');
        }
      }

      progFill.style.width = `${(p * 100).toFixed(1)}%`;
    },
    0.92,
  );

  pillOld.addEventListener('click', () => ctrl.setProgress(0.02));
  pillNew.addEventListener('click', () => ctrl.setProgress(0.5));
  controls.append(pillsWrap, ctrl.pauseBtn);
  top.append(title, controls);
  stage.append(top, surface, progTrack);
}

export function initVllmPart2Charts(): void {
  const mounts = document.querySelectorAll<HTMLElement>('[data-vllm-chart]');
  mounts.forEach((node) => {
    const kind = node.dataset.vllmChart;
    if (kind === 'part2-hero-loop') mountPart2HeroLoop(node);
    else if (kind === 'part2-tp-vs-ep') mountTpVsEpLoop(node);
    else if (kind === 'part2-mamba-offload') mountMambaOffloadLoop(node);
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initVllmPart2Charts);
} else {
  initVllmPart2Charts();
}
