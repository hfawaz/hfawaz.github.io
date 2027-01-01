/* Zero-dependency auto-playing looping animations for Part 1 (4 focused figures) */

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
 * FIG. 1 — HERO LOOP: "Why Throughput Lies" (single-eye stacked layout)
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

function mountHeroLoop(stage: HTMLElement): void {
  stage.innerHTML = '';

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

  let lastIdx = -1;
  let lastProg = '';

  const ctrl = runLoop(
    stage,
    9000,
    'Why Throughput Lies',
    (progress, isPaused) => {
      const idx = Math.max(0, Math.min(2, Math.floor(progress * 3)));
      const local = progress * 3 - idx;
      const st = HERO_STAGES[idx];

      if (idx !== lastIdx) {
        pillBtns.forEach((b, i) => {
          const active = i === idx;
          b.classList.toggle('is-active', active);
          b.setAttribute('aria-pressed', String(active));
        });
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
          userRows[i].bar.style.width = `${u.fill}%`;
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
        lastIdx = idx;
      }

      st.users.forEach((u, i) => {
        if (u.tone === 'ok' && !isPaused) {
          const scale = 1 + Math.sin(local * Math.PI * 3 + i) * 0.03;
          userRows[i].bar.style.transform = `scaleX(${scale.toFixed(4)})`;
        } else if (userRows[i].bar.style.transform) {
          userRows[i].bar.style.transform = '';
        }
      });

      const progStr = `${(progress * 100).toFixed(1)}%`;
      if (progStr !== lastProg) {
        progFill.style.width = progStr;
        lastProg = progStr;
      }
    },
    0.84,
  );

  pillBtns.forEach((b, idx) =>
    b.addEventListener('click', () => ctrl.setProgress((idx + 0.02) / 3)),
  );
  controls.append(pillsWrap, ctrl.pauseBtn);
  top.append(title, controls);
  stage.append(top, stack, progTrack);
}

/* =========================================================================
 * FIG. 2 — SINGLE UNIFIED GRAPH: Sequential Serving vs. vLLM Continuous Batching
 * ========================================================================= */
function mountVllmBatching(stage: HTMLElement): void {
  stage.innerHTML = '';

  const top = el('div', 'anim-top');
  const title = el('p', 'anim-title', 'How vLLM Serves Multiple Users at Once');

  const surface = el('div', 'anim-surface');
  const legend = el('div', 'anim-legend');
  legend.innerHTML = `
    <span class="anim-legend-item"><span class="anim-swatch" style="background:#d9cfc6"></span>Waiting in queue</span>
    <span class="anim-legend-item"><span class="anim-swatch" style="background:#9e3521"></span>Sequential serving</span>
    <span class="anim-legend-item"><span class="anim-swatch" style="background:#285542"></span>vLLM continuous batching</span>
  `;

  // Single unified SVG Gantt timeline (x: 112..616 = 504px = 10s total)
  const W = 640;
  const H = 204;
  const x0 = 116;
  const xW = 500;
  const toX = (sec: number) => x0 + (sec / 10) * xW;

  const svg = svgEl('svg', {
    viewBox: `0 0 ${W} ${H}`,
    role: 'img',
    'aria-label':
      'Unified timeline graph comparing sequential serving where users 2 and 3 wait in queue against vLLM continuous batching where all three users stream in parallel and finish twice as fast.',
  });

  // Time grid lines (0s..10s)
  for (const s of [0, 2, 4, 6, 8, 10]) {
    const x = toX(s);
    svg.append(
      svgEl('line', {
        x1: x,
        y1: 16,
        x2: x,
        y2: 180,
        stroke: s === 0 ? '#bac4b8' : '#ecefe7',
        'stroke-width': 1,
      }),
      svgEl(
        'text',
        {
          x,
          y: 196,
          'text-anchor': 'middle',
          fill: '#4d5a51',
          'font-size': 10,
        },
        `${s}s`,
      ),
    );
  }

  // Band headings
  svg.append(
    svgEl(
      'text',
      { x: 4, y: 24, fill: '#9e3521', 'font-size': 10.5, 'font-weight': 700 },
      'Sequential',
    ),
    svgEl('line', {
      x1: 4,
      y1: 98,
      x2: 616,
      y2: 98,
      stroke: '#dcded5',
      'stroke-width': 1,
      'stroke-dasharray': '4 3',
    }),
    svgEl(
      'text',
      { x: 4, y: 116, fill: '#285542', 'font-size': 10.5, 'font-weight': 700 },
      'vLLM Batching',
    ),
  );

  // Define the 6 bars: 3 sequential (top), 3 vLLM batched (bottom)
  interface GanttRow {
    label: string;
    y: number;
    waitEnd: number;
    runEnd: number;
    color: string;
  }
  const rows: GanttRow[] = [
    { label: 'User 1', y: 34, waitEnd: 0, runEnd: 3.4, color: '#9e3521' },
    { label: 'User 2', y: 55, waitEnd: 3.4, runEnd: 6.6, color: '#9e3521' },
    { label: 'User 3', y: 76, waitEnd: 6.6, runEnd: 9.8, color: '#9e3521' },
    { label: 'User 1', y: 124, waitEnd: 0, runEnd: 4.4, color: '#285542' },
    { label: 'User 2', y: 145, waitEnd: 0.2, runEnd: 3.9, color: '#285542' },
    { label: 'User 3', y: 166, waitEnd: 0.4, runEnd: 4.8, color: '#285542' },
  ];

  const barRefs = rows.map((r) => {
    svg.append(
      svgEl(
        'text',
        {
          x: x0 - 10,
          y: r.y + 11,
          'text-anchor': 'end',
          fill: '#4d5a51',
          'font-size': 10,
          'font-weight': 600,
        },
        r.label,
      ),
    );
    const waitRect = svgEl('rect', {
      x: toX(0),
      y: r.y,
      width: 0,
      height: 14,
      rx: 3,
      fill: '#ded6ce',
    });
    const runRect = svgEl('rect', {
      x: toX(r.waitEnd),
      y: r.y,
      width: 0,
      height: 14,
      rx: 3,
      fill: r.color,
    });
    const doneTxt = svgEl(
      'text',
      {
        x: toX(r.runEnd) + 6,
        y: r.y + 11,
        fill: r.color,
        'font-size': 9.5,
        'font-weight': 700,
        opacity: 0,
      },
      '✓',
    );
    svg.append(waitRect, runRect, doneTxt);
    return { r, waitRect, runRect, doneTxt };
  });

  const vllmDoneLabel = svgEl(
    'text',
    {
      x: toX(4.9) + 10,
      y: 152,
      fill: '#285542',
      'font-size': 10.5,
      'font-weight': 700,
      opacity: 0,
    },
    'All 3 users done in 4.8 s',
  );
  svg.append(vllmDoneLabel);

  const playhead = svgEl('line', {
    x1: toX(0),
    y1: 14,
    x2: toX(0),
    y2: 182,
    stroke: '#25352e',
    'stroke-width': 1.6,
    'stroke-dasharray': '3 3',
  });
  svg.append(playhead);

  surface.append(legend, svg);

  const progTrack = el('div', 'anim-progress');
  const progFill = el('div', 'anim-progress-fill');
  progTrack.append(progFill);

  const ctrl = runLoop(
    stage,
    7200,
    'How vLLM Serves Multiple Users at Once',
    (p) => {
      // Sweep 0..10s over first 82%, hold final frame for 18%
      const sec = Math.min(10, (p / 0.82) * 10);
      const px = toX(sec);
      playhead.setAttribute('x1', px.toFixed(1));
      playhead.setAttribute('x2', px.toFixed(1));

      barRefs.forEach(({ r, waitRect, runRect, doneTxt }) => {
        const wSec = Math.max(0, Math.min(sec, r.waitEnd));
        waitRect.setAttribute('width', ((wSec / 10) * xW).toFixed(1));

        const rSec = Math.max(0, Math.min(sec, r.runEnd) - r.waitEnd);
        runRect.setAttribute('width', ((rSec / 10) * xW).toFixed(1));
        doneTxt.setAttribute('opacity', sec >= r.runEnd ? '1' : '0');
      });

      const vllmDone = sec >= 4.8;
      vllmDoneLabel.setAttribute('opacity', vllmDone ? '1' : '0');
      progFill.style.width = `${(p * 100).toFixed(1)}%`;
    },
    0.88,
  );

  top.append(title, ctrl.pauseBtn);
  stage.append(top, surface, progTrack);
}

/* =========================================================================
 * FIG. 4 — FULL 10-MINUTE PRODUCTION TRAFFIC ANIMATION (~331 prompts)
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
  t: number;
  inTok: number;
  outTok: number;
  isLong: boolean;
}

function buildTenMinTraffic(): ProdReq[] {
  const rng = mulberry32(202703);
  const items: ProdReq[] = [];
  const rate = 0.552;
  let t = 0.8;
  while (t < 600) {
    t += sampleGamma(0.6, rng) / 0.6 / rate;
    if (t >= 600) break;
    const isLong = rng() < 0.302;
    const inTok = isLong
      ? Math.round(36000 + Math.pow(rng(), 1.15) * 184000)
      : Math.round(220 + Math.pow(rng(), 3.2) * 16000);
    const outTok = isLong
      ? Math.round(200 + rng() * 980)
      : Math.round(260 + Math.pow(rng(), 1.4) * 1550);
    items.push({ t, inTok, outTok, isLong });
  }
  return items;
}

function mountTrafficShape(stage: HTMLElement): void {
  stage.innerHTML = '';

  const requests = buildTenMinTraffic();
  const top = el('div', 'anim-top');
  const title = el('p', 'anim-title', '10 Minutes of Production Traffic');
  const controls = el('div', 'anim-controls');
  const clockBadge = el(
    'span',
    'a-badge is-fixed-clock',
    '0:00 / 10:00 · 0 reqs',
  );

  const surface = el('div', 'anim-surface');
  const legend = el('div', 'anim-legend');
  legend.innerHTML = `
    <span class="anim-legend-item"><span class="anim-swatch" style="background:#285542"></span>Short prompts (≤ 32k tokens)</span>
    <span class="anim-legend-item"><span class="anim-swatch" style="background:#9e3521"></span>Long prompts (&gt; 32k tokens)</span>
  `;

  const W = 640;
  const H = 154;
  const pad = { top: 14, right: 16, bottom: 40, left: 56 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;

  const svg = svgEl('svg', {
    viewBox: `0 0 ${W} ${H}`,
    role: 'img',
    'aria-label':
      '10-minute production request arrival stream showing frequent short prompts and bursty spikes of long prompts',
  });
  // Y-axis title (rotated)
  svg.append(
    svgEl(
      'text',
      {
        x: 13,
        y: pad.top + plotH / 2,
        'text-anchor': 'middle',
        fill: '#4d5a51',
        'font-size': 9.5,
        'font-weight': 600,
        transform: `rotate(-90 13 ${pad.top + plotH / 2})`,
      },
      'Prompt length',
    ),
  );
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
          y: pad.top + plotH + 15,
          'text-anchor': 'middle',
          fill: '#4d5a51',
          'font-size': 9.5,
        },
        `${min}m`,
      ),
    );
  }
  // X-axis title
  svg.append(
    svgEl(
      'text',
      {
        x: pad.left + plotW / 2,
        y: H - 5,
        'text-anchor': 'middle',
        fill: '#4d5a51',
        'font-size': 9.5,
        'font-weight': 600,
      },
      'Time (minutes)',
    ),
  );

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

  const setBar = (
    pair: { s: HTMLElement; l: HTMLElement },
    sv: number,
    lv: number,
  ) => {
    const tot = sv + lv;
    if (tot === 0) {
      pair.s.style.width = '0%';
      pair.s.textContent = '';
      pair.l.style.width = '0%';
      pair.l.textContent = '';
      return;
    }
    const sp = Math.round((sv / tot) * 100);
    const lp = 100 - sp;
    pair.s.style.width = `${Math.max(5, sp)}%`;
    pair.s.textContent = `${sp}%`;
    pair.l.style.width = `${Math.max(5, lp)}%`;
    pair.l.textContent = `${lp}%`;
  };

  let shownCount = 0;
  let sReq = 0;
  let lReq = 0;
  let sIn = 0;
  let lIn = 0;
  let sOut = 0;
  let lOut = 0;
  let lastClockText = '';
  let lastBarCount = -1;

  const ctrl = runLoop(
    stage,
    9500,
    '10 Minutes of Production Traffic',
    (p) => {
      const simSec = Math.min(600, (p / 0.8) * 600);
      const mins = Math.floor(simSec / 60);
      const secs = Math.floor(simSec % 60);

      // Reset incremental cursors cleanly when the loop wraps back to 0.
      if (shownCount > 0 && simSec < requests[shownCount - 1].t) {
        for (let i = 0; i < shownCount; i += 1) {
          barEls[i].setAttribute('opacity', '0');
        }
        shownCount = 0;
        sReq = 0;
        lReq = 0;
        sIn = 0;
        lIn = 0;
        sOut = 0;
        lOut = 0;
      }

      while (shownCount < requests.length && requests[shownCount].t <= simSec) {
        const r = requests[shownCount];
        barEls[shownCount].setAttribute('opacity', '0.92');
        if (r.isLong) {
          lReq += 1;
          lIn += r.inTok;
          lOut += r.outTok;
        } else {
          sReq += 1;
          sIn += r.inTok;
          sOut += r.outTok;
        }
        shownCount += 1;
      }

      const sx = pad.left + (simSec / 600) * plotW;
      scanLine.setAttribute('x1', sx.toFixed(1));
      scanLine.setAttribute('x2', sx.toFixed(1));

      const clockText = `${mins}:${String(secs).padStart(2, '0')} / 10:00 · ${shownCount} reqs`;
      if (clockText !== lastClockText) {
        clockBadge.textContent = clockText;
        lastClockText = clockText;
      }

      if (shownCount !== lastBarCount) {
        setBar(spReq, sReq, lReq);
        setBar(spOut, sOut, lOut);
        setBar(spIn, sIn, lIn);
        lastBarCount = shownCount;
      }

      progFill.style.width = `${(p * 100).toFixed(1)}%`;
    },
    0.9,
  );

  controls.append(clockBadge, ctrl.pauseBtn);
  top.append(title, controls);
  stage.append(top, surface, progTrack);
}

/* =========================================================================
 * FIG. 5 — CHUNK-STALL LOOP (snappier ~0.5 s/tok illustrative pace)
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
  'tok/s—',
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
  'prefill ',
  'chunk ',
  'stalls ',
  'live ',
  'text ',
  'output.',
];

function mountChunkStallLoop(stage: HTMLElement): void {
  stage.innerHTML = '';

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
    <div class="chunk-meter"><div class="chunk-meter-fill" style="width:0%;background:#285542" data-fast-bar></div></div>
    <div class="chunk-log">
      <span class="chunk-log-prev" data-fast-prev></span>
      <span class="chunk-log-curr is-ok" data-fast-curr>Streaming smoothly…</span>
    </div>
  `;

  const right = el('div', 'anim-subcard is-alert');
  right.innerHTML = `
    <div class="anim-subcard-head">
      <span>Shared GPU (chunked prefill)</span>
      <span class="a-badge is-danger">~2 tok/s (0.5 s/tok) ✗</span>
    </div>
    <div class="stream-box" data-slow></div>
    <div class="chunk-meter"><div class="chunk-meter-fill" data-chunk></div></div>
    <div class="chunk-log">
      <span class="chunk-log-prev" data-slow-prev></span>
      <span class="chunk-log-curr is-alert" data-slow-curr>Waiting behind 4,096-token chunk…</span>
    </div>
  `;

  const fastBox = left.querySelector('[data-fast]') as HTMLElement;
  const fastBar = left.querySelector('[data-fast-bar]') as HTMLElement;
  const fastPrev = left.querySelector('[data-fast-prev]') as HTMLElement;
  const fastCurr = left.querySelector('[data-fast-curr]') as HTMLElement;
  const slowBox = right.querySelector('[data-slow]') as HTMLElement;
  const chunkFill = right.querySelector('[data-chunk]') as HTMLElement;
  const slowPrev = right.querySelector('[data-slow-prev]') as HTMLElement;
  const slowCurr = right.querySelector('[data-slow-curr]') as HTMLElement;

  grid.append(left, right);

  const progTrack = el('div', 'anim-progress');
  const progFill = el('div', 'anim-progress-fill');
  progTrack.append(progFill);

  const fastText = document.createTextNode('');
  const fastCursor = el('span', 'stream-cursor');
  fastBox.append(fastText, fastCursor);

  const slowText = document.createTextNode('');
  const slowCursor = el('span', 'stream-cursor');
  slowBox.append(slowText, slowCursor);

  let lastFastCount = -1;
  let lastSlowCount = -1;
  let lastBlocking: boolean | null = null;
  let lastChunkNum = -1;

  const ctrl = runLoop(
    stage,
    8000,
    'How Prefill Chunks Freeze Active Replies',
    (p) => {
      const simMs = p * 8000;
      const fastCount = Math.min(STALL_TOKENS.length, Math.floor(simMs / 24));
      if (fastCount !== lastFastCount) {
        fastText.nodeValue = STALL_TOKENS.slice(0, fastCount).join('');
        fastBar.style.width = `${Math.round((fastCount / STALL_TOKENS.length) * 100)}%`;
        if (fastCount < STALL_TOKENS.length) {
          fastCursor.style.display = '';
          fastPrev.textContent = 'Request started immediately';
          fastCurr.textContent = `Streaming word ${fastCount + 1} / ${STALL_TOKENS.length} (12 ms/tok)`;
        } else {
          fastCursor.style.display = 'none';
          fastPrev.textContent = `Streamed all ${STALL_TOKENS.length} words smoothly`;
          fastCurr.textContent = 'Finished in 0.6 s ✓';
        }
        lastFastCount = fastCount;
      }

      // Snappier ~500 ms/token illustrative stall (still 15× worse than 33.3 ms SLO)
      const cycleMs = 500;
      const slowCount = Math.min(
        STALL_TOKENS.length,
        Math.floor(simMs / cycleMs),
      );
      const inCycle = (simMs % cycleMs) / cycleMs;
      const blocking = inCycle > 0.18;
      const chunkNum = Math.floor(simMs / cycleMs) + 1;

      if (slowCount !== lastSlowCount) {
        slowText.nodeValue = STALL_TOKENS.slice(0, slowCount).join('');
        lastSlowCount = slowCount;
      }
      if (blocking !== lastBlocking || chunkNum !== lastChunkNum) {
        slowCursor.className = blocking
          ? 'stream-cursor is-frozen'
          : 'stream-cursor';
        if (blocking) {
          slowPrev.textContent =
            slowCount > 0
              ? `Emitted word #${slowCount} (“${STALL_TOKENS[slowCount - 1].trim()}”)`
              : 'Request admitted to GPU';
          slowCurr.textContent = `Stalled — running 4,096-token prefill chunk #${chunkNum}`;
          slowCurr.className = 'chunk-log-curr is-alert';
        } else {
          slowPrev.textContent =
            chunkNum > 1
              ? `Finished 4,096-token prefill chunk #${chunkNum - 1}`
              : 'Request admitted to GPU';
          slowCurr.textContent =
            slowCount > 0
              ? `Emitted 1 word (“${STALL_TOKENS[slowCount - 1].trim()}”) — next chunk starting…`
              : 'Emitting first word — next chunk starting…';
          slowCurr.className = 'chunk-log-curr';
        }
        lastBlocking = blocking;
        lastChunkNum = chunkNum;
      }

      chunkFill.style.width = `${(inCycle * 100).toFixed(0)}%`;
      progFill.style.width = `${(p * 100).toFixed(1)}%`;
    },
    0.72,
  );

  top.append(title, ctrl.pauseBtn);
  stage.append(top, grid, progTrack);
}

export function initVllmPart1Charts(): void {
  const mounts = document.querySelectorAll<HTMLElement>('[data-vllm-chart]');
  mounts.forEach((node) => {
    const kind = node.dataset.vllmChart;
    if (kind === 'hero-loop') mountHeroLoop(node);
    else if (kind === 'vllm-batching') mountVllmBatching(node);
    else if (kind === 'traffic-shape') mountTrafficShape(node);
    else if (kind === 'chunk-stall-loop') mountChunkStallLoop(node);
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initVllmPart1Charts);
} else {
  initVllmPart1Charts();
}
