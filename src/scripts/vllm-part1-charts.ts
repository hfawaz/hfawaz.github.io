/* Zero-dependency interactive visualizations & hero animation for Part 1 */

const SVG_NS = 'http://www.w3.org/2000/svg';

function prefersReducedMotion(): boolean {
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

function fmtTokens(tokens: number): string {
  if (tokens >= 1000) {
    const k = tokens / 1000;
    return k >= 100
      ? `${Math.round(k)}k`
      : `${k.toFixed(1).replace(/\.0$/, '')}k`;
  }
  return String(Math.round(tokens));
}

/* =========================================================================
 * HERO ANIMATION: Auto-playing, looping, LinkedIn-ready "Why Throughput Lies"
 * ========================================================================= */
interface HeroStage {
  label: string;
  throughput: number;
  throughputTag: string;
  goodput: number;
  goodputTag: string;
  goodputTone: 'ok' | 'warn' | 'danger';
  curveProgress: number; // 0..1 along rising curve
  users: Array<{
    fill: number;
    tone: 'ok' | 'slow' | 'stuck';
    state: string;
  }>;
}

const HERO_STAGES: HeroStage[] = [
  {
    label: 'Light Traffic',
    throughput: 865,
    throughputTag: 'Looks healthy',
    goodput: 52,
    goodputTag: 'Half passing',
    goodputTone: 'ok',
    curveProgress: 0.3,
    users: [
      { fill: 94, tone: 'ok', state: 'Fast ✓' },
      { fill: 88, tone: 'ok', state: 'Fast ✓' },
      { fill: 82, tone: 'ok', state: 'Fast ✓' },
      { fill: 42, tone: 'slow', state: 'Slow' },
      { fill: 28, tone: 'stuck', state: 'Waiting' },
    ],
  },
  {
    label: 'Medium Traffic',
    throughput: 1713,
    throughputTag: '2× higher ↑',
    goodput: 41,
    goodputTag: 'Degrading',
    goodputTone: 'warn',
    curveProgress: 0.64,
    users: [
      { fill: 92, tone: 'ok', state: 'Fast ✓' },
      { fill: 84, tone: 'ok', state: 'Fast ✓' },
      { fill: 46, tone: 'slow', state: 'Stalling' },
      { fill: 24, tone: 'stuck', state: 'Queued' },
      { fill: 14, tone: 'stuck', state: 'Frozen' },
    ],
  },
  {
    label: 'Heavy Traffic',
    throughput: 2740,
    throughputTag: '3.2× peak ↑',
    goodput: 5,
    goodputTag: '95% too slow',
    goodputTone: 'danger',
    curveProgress: 1.0,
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

  const top = el('div', 'hero-anim-top');
  const title = el('p', 'hero-anim-title', 'Why Throughput Lies');
  const controls = el('div', 'hero-anim-controls');
  const pillsWrap = el('div', 'hero-stage-pills');
  pillsWrap.setAttribute('role', 'group');
  pillsWrap.setAttribute('aria-label', 'Traffic load stage');

  const pillBtns: HTMLButtonElement[] = [];
  HERO_STAGES.forEach((st, idx) => {
    const b = el('button', 'hero-stage-pill', st.label);
    b.type = 'button';
    b.addEventListener('click', () => {
      stageIdx = idx;
      stageElapsed = 0;
      renderStage(idx, 0);
    });
    pillBtns.push(b);
    pillsWrap.append(b);
  });

  const pauseBtn = el('button', 'hero-pause-btn', 'Pause');
  pauseBtn.type = 'button';
  controls.append(pillsWrap, pauseBtn);
  top.append(title, controls);

  const grid = el('div', 'hero-anim-grid');

  // Left panel: Throughput climbing
  const leftPanel = el('div', 'hero-panel');
  const leftKicker = el('p', 'hero-panel-kicker', 'DASHBOARD · THROUGHPUT');
  const leftRow = el('div', 'hero-panel-metric-row');
  const leftVal = el('div', 'hero-panel-value', '865 tok/s');
  const leftTag = el('span', 'hero-panel-tag', 'Looks healthy');
  leftRow.append(leftVal, leftTag);
  const leftChart = el('div', 'hero-chart-box');
  leftPanel.append(leftKicker, leftRow, leftChart);

  // Right panel: Goodput collapsing
  const rightPanel = el('div', 'hero-panel');
  const rightKicker = el('p', 'hero-panel-kicker', 'USER REALITY · GOODPUT');
  const rightRow = el('div', 'hero-panel-metric-row');
  const rightVal = el('div', 'hero-panel-value', '52%');
  const rightTag = el('span', 'hero-panel-tag', 'Half passing');
  rightRow.append(rightVal, rightTag);
  const usersList = el('div', 'hero-users-list');

  const userRows: Array<{
    bar: HTMLElement;
    state: HTMLElement;
  }> = [];
  for (let i = 0; i < 5; i += 1) {
    const row = el('div', 'hero-user-row');
    const name = el('span', 'hero-user-name', `User ${i + 1}`);
    const track = el('div', 'hero-user-track');
    const bar = el('div', 'hero-user-bar');
    track.append(bar);
    const state = el('span', 'hero-user-state', 'Fast ✓');
    row.append(name, track, state);
    usersList.append(row);
    userRows.push({ bar, state });
  }
  rightPanel.append(rightKicker, rightRow, usersList);

  grid.append(leftPanel, rightPanel);

  const progressTrack = el('div', 'hero-anim-progress');
  const progressFill = el('div', 'hero-anim-progress-fill');
  progressTrack.append(progressFill);

  root.append(top, grid, progressTrack);

  // Build rising throughput SVG once and animate dot/line smoothly
  const svg = svgEl('svg', {
    viewBox: '0 0 280 124',
    role: 'img',
    'aria-label': 'Rising throughput curve climbing steadily as load increases',
  });
  for (const y of [22, 62, 102]) {
    svg.append(
      svgEl('line', {
        x1: 12,
        y1: y,
        x2: 268,
        y2: y,
        stroke: y === 102 ? '#ccd2c6' : '#ecefe7',
        'stroke-width': 1,
      }),
    );
  }
  const areaEl = svgEl('path', {
    d: '',
    fill: '#285542',
    'fill-opacity': 0.12,
  });
  const lineEl = svgEl('path', {
    d: '',
    fill: 'none',
    stroke: '#285542',
    'stroke-width': 3.2,
    'stroke-linecap': 'round',
  });
  const pulseRing = svgEl('circle', {
    cx: 80,
    cy: 80,
    r: 10,
    fill: '#285542',
    'fill-opacity': 0.18,
  });
  const dotEl = svgEl('circle', {
    cx: 80,
    cy: 80,
    r: 5,
    fill: '#285542',
    stroke: '#ffffff',
    'stroke-width': 2,
  });
  const xLabels = [
    { x: 64, text: 'Light' },
    { x: 158, text: 'Medium' },
    { x: 252, text: 'Heavy' },
  ];
  for (const lbl of xLabels) {
    svg.append(
      svgEl(
        'text',
        {
          x: lbl.x,
          y: 119,
          'text-anchor': 'middle',
          fill: '#4d5a51',
          'font-size': 10,
        },
        lbl.text,
      ),
    );
  }
  svg.append(areaEl, lineEl, pulseRing, dotEl);
  leftChart.append(svg);

  // Curve waypoints across the 3 load stages
  const pts: Array<[number, number]> = [
    [16, 98],
    [64, 78],
    [158, 52],
    [252, 20],
  ];

  function sampleCurve(t: number): Array<[number, number]> {
    const clamped = Math.max(0.05, Math.min(1, t));
    const segs = pts.length - 1;
    const scaled = clamped * segs;
    const idx = Math.min(segs - 1, Math.floor(scaled));
    const local = scaled - idx;
    const out: Array<[number, number]> = pts.slice(0, idx + 1);
    const [x1, y1] = pts[idx];
    const [x2, y2] = pts[idx + 1];
    out.push([x1 + (x2 - x1) * local, y1 + (y2 - y1) * local]);
    return out;
  }

  let stageIdx = prefersReducedMotion() ? 2 : 0;
  let paused = prefersReducedMotion();
  let stageElapsed = 0;
  const STAGE_MS = 2800;
  let lastTs = performance.now();

  if (paused) pauseBtn.textContent = 'Play';

  function renderStage(idx: number, phase: number): void {
    const st = HERO_STAGES[idx];
    pillBtns.forEach((b, i) => b.classList.toggle('is-active', i === idx));

    leftVal.textContent = `${st.throughput.toLocaleString('en-US')} tok/s`;
    leftTag.textContent = st.throughputTag;

    rightVal.textContent = `${st.goodput}%`;
    rightVal.classList.toggle('is-warn', st.goodputTone === 'warn');
    rightVal.classList.toggle('is-danger', st.goodputTone === 'danger');

    rightTag.textContent = st.goodputTag;
    rightTag.classList.toggle('is-warn', st.goodputTone === 'warn');
    rightTag.classList.toggle('is-danger', st.goodputTone === 'danger');
    rightPanel.classList.toggle('is-alert', st.goodputTone === 'danger');

    // Animate curve smoothly toward stage's target progress
    const prevProg = idx === 0 ? 0.12 : HERO_STAGES[idx - 1].curveProgress;
    const ease = 1 - Math.pow(1 - Math.min(1, phase * 2.2), 3);
    const prog = prevProg + (st.curveProgress - prevProg) * ease;
    const sampled = sampleCurve(prog);
    const dLine = sampled
      .map(
        (p, i) => `${i === 0 ? 'M' : 'L'}${p[0].toFixed(1)},${p[1].toFixed(1)}`,
      )
      .join(' ');
    const last = sampled[sampled.length - 1];
    const dArea = `${dLine} L${last[0].toFixed(1)},102 L16,102 Z`;
    lineEl.setAttribute('d', dLine);
    areaEl.setAttribute('d', dArea);
    dotEl.setAttribute('cx', last[0].toFixed(1));
    dotEl.setAttribute('cy', last[1].toFixed(1));
    pulseRing.setAttribute('cx', last[0].toFixed(1));
    pulseRing.setAttribute('cy', last[1].toFixed(1));
    const pulseR = 7 + Math.sin(phase * Math.PI * 4) * 3.5;
    pulseRing.setAttribute('r', pulseR.toFixed(1));

    // Update user lanes with subtle streaming motion on active green bars
    st.users.forEach((u, i) => {
      const row = userRows[i];
      const wave =
        u.tone === 'ok' && !paused ? Math.sin(phase * Math.PI * 3 + i) * 6 : 0;
      row.bar.style.width = `${Math.max(4, Math.min(100, u.fill + wave))}%`;
      row.bar.className =
        'hero-user-bar' +
        (u.tone === 'slow'
          ? ' is-slow'
          : u.tone === 'stuck'
            ? ' is-stuck'
            : '');
      row.state.textContent = u.state;
      row.state.className =
        'hero-user-state' +
        (u.tone === 'slow'
          ? ' is-slow'
          : u.tone === 'stuck'
            ? ' is-stuck'
            : '');
    });

    const totalPct = ((idx + phase) / HERO_STAGES.length) * 100;
    progressFill.style.width = `${totalPct.toFixed(1)}%`;
  }

  function loop(now: number): void {
    const dt = Math.min(64, now - lastTs);
    lastTs = now;
    if (!paused) {
      stageElapsed += dt;
      if (stageElapsed >= STAGE_MS) {
        stageElapsed = 0;
        stageIdx = (stageIdx + 1) % HERO_STAGES.length;
      }
      renderStage(stageIdx, stageElapsed / STAGE_MS);
    }
    requestAnimationFrame(loop);
  }

  pauseBtn.addEventListener('click', () => {
    paused = !paused;
    pauseBtn.textContent = paused ? 'Play' : 'Pause';
    lastTs = performance.now();
  });

  renderStage(stageIdx, paused ? 1 : 0);
  requestAnimationFrame(loop);
}

/* =========================================================================
 * CHART 1: Prompt-Length Tail & Survival Curve + Interactive 5s L4 Ceiling
 * ========================================================================= */
const SURVIVAL_POINTS = [
  { tokens: 0, pct: 100, label: '0' },
  { tokens: 4096, pct: 53.2, label: '4k' },
  { tokens: 16384, pct: 37.2, label: '16k' },
  { tokens: 20000, pct: 35.3, label: '20k' },
  { tokens: 32768, pct: 30.2, label: '32k' },
  { tokens: 65536, pct: 21.1, label: '64k' },
  { tokens: 131072, pct: 8.6, label: '128k' },
  { tokens: 200000, pct: 1.6, label: '200k' },
  { tokens: 262144, pct: 0, label: '262k' },
];

function interpSurvival(tokens: number): number {
  if (tokens <= 0) return 100;
  if (tokens >= 262144) return 0;
  for (let i = 0; i < SURVIVAL_POINTS.length - 1; i += 1) {
    const a = SURVIVAL_POINTS[i];
    const b = SURVIVAL_POINTS[i + 1];
    if (tokens >= a.tokens && tokens <= b.tokens) {
      const t = (tokens - a.tokens) / (b.tokens - a.tokens);
      return a.pct + t * (b.pct - a.pct);
    }
  }
  return 0;
}

function mountTailCeiling(root: HTMLElement): void {
  const body = root.querySelector('.vllm-viz-body') as HTMLElement | null;
  if (!body) return;
  body.innerHTML = '';

  let prefillRate = 4400;
  let sloSec = 5;
  let activeIdx = 4; // 32k milestone

  const controls = el('div', 'viz-controls');

  const sliderWrap = el('div', 'viz-slider-wrap');
  const sliderLabel = el('label', 'viz-control-label', 'Prefill speed');
  sliderLabel.htmlFor = 'tail-prefill-slider';
  const slider = el('input', 'viz-slider');
  slider.id = 'tail-prefill-slider';
  slider.type = 'range';
  slider.min = '3000';
  slider.max = '10000';
  slider.step = '100';
  slider.value = String(prefillRate);
  const sliderVal = el('span', 'viz-slider-val', '4,400 tok/s');
  sliderWrap.append(sliderLabel, slider, sliderVal);

  const sloGroup = el('div', 'viz-control-group');
  const sloLabel = el('span', 'viz-control-label', 'TTFT target');
  const sloSeg = el('div', 'viz-segmented');
  sloSeg.setAttribute('role', 'group');
  sloSeg.setAttribute('aria-label', 'TTFT target');
  const sloButtons: HTMLButtonElement[] = [];
  for (const sec of [5, 10]) {
    const btn = el('button', 'viz-btn', `${sec} s`);
    btn.type = 'button';
    btn.setAttribute('aria-pressed', String(sec === sloSec));
    btn.addEventListener('click', () => {
      sloSec = sec;
      for (const b of sloButtons) {
        b.setAttribute('aria-pressed', String(b === btn));
      }
      render();
    });
    sloButtons.push(btn);
    sloSeg.append(btn);
  }
  sloGroup.append(sloLabel, sloSeg);

  const presetGroup = el('div', 'viz-control-group');
  const presets = [
    { label: 'Heavy prompt (3.0k)', rate: 3000 },
    { label: 'Typical 2× L4 (4.4k)', rate: 4400 },
    { label: '2× faster GPU (9.0k)', rate: 9000 },
  ];
  for (const preset of presets) {
    const btn = el('button', 'viz-btn-ghost', preset.label);
    btn.type = 'button';
    btn.addEventListener('click', () => {
      prefillRate = preset.rate;
      slider.value = String(prefillRate);
      render();
    });
    presetGroup.append(btn);
  }

  controls.append(sliderWrap, sloGroup, presetGroup);

  const kpiRow = el('div', 'viz-kpi-row');
  const kpiMax = el('div', 'viz-kpi');
  const kpiFail = el('div', 'viz-kpi is-danger');
  const kpiPoint = el('div', 'viz-kpi is-ok');
  kpiRow.append(kpiMax, kpiFail, kpiPoint);

  const stage = el('div', 'viz-svg-stage');
  const liveNote = el('p', 'sr-only');
  liveNote.setAttribute('aria-live', 'polite');

  body.append(controls, kpiRow, stage, liveNote);

  const W = 680;
  const H = 260;
  const pad = { top: 24, right: 24, bottom: 42, left: 48 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;

  const xPos = (tokens: number) =>
    pad.left + Math.pow(Math.min(tokens, 262144) / 262144, 0.56) * plotW;
  const yPos = (pct: number) => pad.top + (1 - pct / 100) * plotH;

  function render(): void {
    const maxTokens = Math.min(262144, prefillRate * sloSec);
    const impossiblePct = interpSurvival(maxTokens);
    const milestone = SURVIVAL_POINTS[activeIdx];

    sliderVal.textContent = `${prefillRate.toLocaleString('en-US')} tok/s`;

    kpiMax.innerHTML = `
      <div class="viz-kpi-label">Max uncached prompt</div>
      <div class="viz-kpi-value">${fmtTokens(maxTokens)} tokens</div>
      <div class="viz-kpi-sub">Within ${sloSec} s at zero queue</div>
    `;
    kpiFail.innerHTML = `
      <div class="viz-kpi-label">Can’t pass uncached</div>
      <div class="viz-kpi-value">${impossiblePct.toFixed(1)}%</div>
      <div class="viz-kpi-sub">Of prompts exceed ${fmtTokens(maxTokens)}</div>
    `;
    kpiPoint.innerHTML = `
      <div class="viz-kpi-label">Selected point</div>
      <div class="viz-kpi-value">${milestone.pct.toFixed(0)}% &gt; ${milestone.label}</div>
      <div class="viz-kpi-sub">~${(milestone.tokens / prefillRate).toFixed(1)} s uncached TTFT</div>
    `;
    liveNote.textContent = `At ${prefillRate} tokens per second and a ${sloSec} second TTFT target, the maximum uncached prompt is ${Math.round(maxTokens)} tokens, leaving ${impossiblePct.toFixed(1)} percent of prompts unable to pass without prefix caching.`;

    stage.innerHTML = '';
    const svg = svgEl('svg', {
      viewBox: `0 0 ${W} ${H}`,
      role: 'group',
      'aria-label':
        'Prompt length survival curve showing share of traffic exceeding each token length relative to the uncached prefill ceiling.',
    });

    for (const pct of [0, 25, 50, 75, 100]) {
      const y = yPos(pct);
      svg.append(
        svgEl('line', {
          x1: pad.left,
          y1: y,
          x2: W - pad.right,
          y2: y,
          stroke: pct === 0 ? '#bac4b8' : '#e7eae2',
          'stroke-width': 1,
        }),
        svgEl(
          'text',
          {
            x: pad.left - 8,
            y: y + 4,
            'text-anchor': 'end',
            fill: '#4d5a51',
            'font-size': 10.5,
          },
          `${pct}%`,
        ),
      );
    }

    const cx = xPos(maxTokens);
    const cy = yPos(impossiblePct);

    const rightPts: Array<[number, number]> = [
      [cx, yPos(0)],
      [cx, cy],
    ];
    for (const pt of SURVIVAL_POINTS) {
      if (pt.tokens > maxTokens) {
        rightPts.push([xPos(pt.tokens), yPos(pt.pct)]);
      }
    }
    rightPts.push([xPos(262144), yPos(0)]);
    svg.append(
      svgEl('path', {
        d:
          rightPts
            .map(
              (p, i) =>
                `${i === 0 ? 'M' : 'L'}${p[0].toFixed(1)},${p[1].toFixed(1)}`,
            )
            .join(' ') + ' Z',
        fill: '#9e3521',
        'fill-opacity': 0.14,
      }),
    );

    const leftPts: Array<[number, number]> = [[xPos(0), yPos(0)]];
    for (const pt of SURVIVAL_POINTS) {
      if (pt.tokens < maxTokens) {
        leftPts.push([xPos(pt.tokens), yPos(pt.pct)]);
      }
    }
    leftPts.push([cx, cy], [cx, yPos(0)]);
    svg.append(
      svgEl('path', {
        d:
          leftPts
            .map(
              (p, i) =>
                `${i === 0 ? 'M' : 'L'}${p[0].toFixed(1)},${p[1].toFixed(1)}`,
            )
            .join(' ') + ' Z',
        fill: '#285542',
        'fill-opacity': 0.1,
      }),
    );

    svg.append(
      svgEl('path', {
        d: SURVIVAL_POINTS.map(
          (pt, i) =>
            `${i === 0 ? 'M' : 'L'}${xPos(pt.tokens).toFixed(1)},${yPos(pt.pct).toFixed(1)}`,
        ).join(' '),
        fill: 'none',
        stroke: '#285542',
        'stroke-width': 2.5,
      }),
    );

    svg.append(
      svgEl('line', {
        x1: cx,
        y1: pad.top,
        x2: cx,
        y2: yPos(0),
        stroke: '#9e3521',
        'stroke-width': 2,
        'stroke-dasharray': '5 4',
      }),
      svgEl('circle', {
        cx,
        cy,
        r: 4.5,
        fill: '#9e3521',
        stroke: '#ffffff',
        'stroke-width': 1.5,
      }),
    );

    const anchorRight = cx > W - 210;
    svg.append(
      svgEl(
        'text',
        {
          x: anchorRight ? cx - 8 : cx + 8,
          y: pad.top + 12,
          'text-anchor': anchorRight ? 'end' : 'start',
          fill: '#9e3521',
          'font-size': 11,
          'font-weight': 700,
        },
        `${sloSec}s ceiling: ${fmtTokens(maxTokens)} (${impossiblePct.toFixed(1)}% unreachable)`,
      ),
    );

    for (const idx of [1, 2, 4, 5, 6, 7, 8]) {
      const pt = SURVIVAL_POINTS[idx];
      const x = xPos(pt.tokens);
      svg.append(
        svgEl('line', {
          x1: x,
          y1: yPos(0),
          x2: x,
          y2: yPos(0) + 5,
          stroke: '#8a998f',
          'stroke-width': 1,
        }),
        svgEl(
          'text',
          {
            x,
            y: yPos(0) + 18,
            'text-anchor': 'middle',
            fill: '#4d5a51',
            'font-size': 10,
          },
          pt.label,
        ),
      );
    }

    svg.append(
      svgEl(
        'text',
        {
          x: pad.left + plotW / 2,
          y: H - 5,
          'text-anchor': 'middle',
          fill: '#4d5a51',
          'font-size': 10.5,
          'font-weight': 600,
        },
        'Prompt length (tokens · click any point to inspect)',
      ),
    );

    SURVIVAL_POINTS.forEach((pt, idx) => {
      if (idx === 0 || idx === SURVIVAL_POINTS.length - 1) return;
      const x = xPos(pt.tokens);
      const y = yPos(pt.pct);
      const isSelected = idx === activeIdx;
      const exceeds = pt.tokens > maxTokens;

      const dot = svgEl('circle', {
        cx: x,
        cy: y,
        r: isSelected ? 6 : 4,
        fill: exceeds ? '#9e3521' : '#285542',
        stroke: '#ffffff',
        'stroke-width': isSelected ? 2 : 1.5,
        class: 'viz-svg-point',
        tabindex: 0,
        role: 'button',
        'aria-label': `Prompts longer than ${pt.label} tokens: ${pt.pct}% of traffic`,
      });
      const select = () => {
        activeIdx = idx;
        render();
      };
      dot.addEventListener('click', select);
      dot.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          select();
        }
      });
      svg.append(dot);
    });

    stage.append(svg);
  }

  slider.addEventListener('input', () => {
    prefillRate = Number(slider.value);
    render();
  });

  render();
}

/* =========================================================================
 * CHART 2: Bimodal Inversion + Burstiness Arrival Visualizer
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
    const u = Math.max(1e-9, rng());
    return sampleGamma(shape + 1, rng) * Math.pow(u, 1 / shape);
  }
  const d = shape - 1 / 3;
  const c = 1 / Math.sqrt(9 * d);
  for (;;) {
    let x = 0;
    let v = 0;
    do {
      const u1 = Math.max(1e-9, rng());
      const u2 = rng();
      x = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
      v = 1 + c * x;
    } while (v <= 0);
    v = v * v * v;
    const u = rng();
    if (u < 1 - 0.0331 * x * x * x * x) return d * v;
    if (Math.log(u) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v;
  }
}

interface ArrivalEvent {
  t: number;
  tokens: number;
  isLong: boolean;
}

function generateArrivals(burstiness: number): ArrivalEvent[] {
  const rng = mulberry32(4207);
  const events: ArrivalEvent[] = [];
  const rate = 0.22;
  let t = 1.5;
  while (t < 118) {
    const gap = sampleGamma(burstiness, rng) / burstiness / rate;
    t += gap;
    if (t >= 118) break;
    const u = rng();
    const isLong = u > 0.7;
    const tokens = isLong
      ? Math.round(36000 + Math.pow(rng(), 1.4) * 184000)
      : Math.round(250 + Math.pow(rng(), 1.8) * 19000);
    events.push({ t, tokens, isLong });
  }
  return events;
}

function mountBimodalBurst(root: HTMLElement): void {
  const body = root.querySelector('.vllm-viz-body') as HTMLElement | null;
  if (!body) return;
  body.innerHTML = '';

  const rpsPresets = [
    {
      rps: 0.025,
      inTokS: 859,
      goodput: '52%',
      status: 'Light load — long prompts still miss TTFT',
      overload: false,
    },
    {
      rps: 0.05,
      inTokS: 1718,
      goodput: '41%',
      status: 'Bursts cause intermittent stalls',
      overload: false,
    },
    {
      rps: 0.1,
      inTokS: 3436,
      goodput: '5%',
      status: 'Crosses the 2× L4 prefill wall — queues explode',
      overload: true,
    },
    {
      rps: 0.552,
      inTokS: 18958,
      goodput: 'Overloaded',
      status: 'Production average — ~6× above a single 2× L4 server',
      overload: true,
    },
  ];
  let selectedRpsIdx = 2;
  let burstMode: 'bursty' | 'poisson' = 'bursty';
  let rafId: number | null = null;
  let revealProgress = 1;

  const legend = el('div', 'viz-legend');
  legend.innerHTML = `
    <span class="viz-legend-item"><span class="viz-swatch viz-swatch-green"></span>Short prompts (≤ 32k tokens)</span>
    <span class="viz-legend-item"><span class="viz-swatch viz-swatch-danger"></span>Long prompts (&gt; 32k tokens)</span>
  `;

  const splitRows = [
    {
      label: 'Requests',
      shortPct: 70,
      longPct: 30,
      shortText: '70%',
      longText: '30%',
    },
    {
      label: 'Output tokens',
      shortPct: 75.3,
      longPct: 24.7,
      shortText: '75%',
      longText: '25%',
    },
    {
      label: 'Input tokens',
      shortPct: 6,
      longPct: 94,
      shortText: '6%',
      longText: '94%',
    },
  ];
  const bimodalGrid = el('div', 'viz-bimodal-grid');
  for (const row of splitRows) {
    const r = el('div', 'viz-split-row');
    const lbl = el('div', 'viz-split-label', row.label);
    const bar = el('div', 'viz-split-bar');
    bar.setAttribute(
      'aria-label',
      `${row.label}: ${row.shortText} short prompts, ${row.longText} long prompts`,
    );
    const s = el('div', 'viz-split-short', row.shortText);
    s.style.width = `${row.shortPct}%`;
    const l = el('div', 'viz-split-long', row.longText);
    l.style.width = `${row.longPct}%`;
    bar.append(s, l);
    r.append(lbl, bar);
    bimodalGrid.append(r);
  }

  const capBox = el('div', 'viz-capacity-box');
  const capTop = el('div', 'viz-capacity-top');
  const capLabel = el(
    'span',
    'viz-control-label',
    'Incoming prompt load vs. 2× L4 prefill capacity',
  );
  const rpsSeg = el('div', 'viz-segmented');
  rpsSeg.setAttribute('role', 'group');
  rpsSeg.setAttribute('aria-label', 'Select arrival rate');
  const rpsBtns: HTMLButtonElement[] = [];
  rpsPresets.forEach((p, idx) => {
    const b = el('button', 'viz-btn', `${p.rps} RPS`);
    b.type = 'button';
    b.setAttribute('aria-pressed', String(idx === selectedRpsIdx));
    b.addEventListener('click', () => {
      selectedRpsIdx = idx;
      rpsBtns.forEach((btn, i) =>
        btn.setAttribute('aria-pressed', String(i === selectedRpsIdx)),
      );
      renderCapacity();
    });
    rpsBtns.push(b);
    rpsSeg.append(b);
  });
  capTop.append(capLabel, rpsSeg);

  const meterTrack = el('div', 'viz-meter-track');
  const meterFill = el('div', 'viz-meter-fill');
  const meterCeiling = el('div', 'viz-meter-ceiling');
  meterCeiling.style.left = '53%';
  meterTrack.append(meterFill, meterCeiling);

  const capReadout = el('div', 'viz-kpi-sub');
  capReadout.style.marginTop = '8px';
  capBox.append(capTop, meterTrack, capReadout);

  const burstControls = el('div', 'viz-controls');
  burstControls.style.marginTop = '16px';
  const burstGroup = el('div', 'viz-control-group');
  const burstLbl = el('span', 'viz-control-label', 'Arrival pattern');
  const burstSeg = el('div', 'viz-segmented');
  burstSeg.setAttribute('role', 'group');
  burstSeg.setAttribute('aria-label', 'Arrival pattern');
  const btnBursty = el('button', 'viz-btn', 'Real traffic (bursty)');
  btnBursty.type = 'button';
  btnBursty.setAttribute('aria-pressed', 'true');
  const btnPoisson = el('button', 'viz-btn', 'Steady Poisson');
  btnPoisson.type = 'button';
  btnPoisson.setAttribute('aria-pressed', 'false');
  burstSeg.append(btnBursty, btnPoisson);
  burstGroup.append(burstLbl, burstSeg);

  const playBtn = el('button', 'viz-btn-action', 'Replay arrivals');
  playBtn.type = 'button';
  burstControls.append(burstGroup, playBtn);

  const burstStage = el('div', 'viz-svg-stage');
  const burstCaption = el('div', 'viz-kpi-sub');
  burstCaption.style.marginTop = '6px';

  body.append(
    legend,
    bimodalGrid,
    capBox,
    burstControls,
    burstStage,
    burstCaption,
  );

  const burstyEvents = generateArrivals(0.6);
  const poissonEvents = generateArrivals(1.0);

  function renderCapacity(): void {
    const p = rpsPresets[selectedRpsIdx];
    const pct = Math.min(100, (p.inTokS / 6000) * 100);
    meterFill.style.width = `${pct.toFixed(1)}%`;
    meterFill.classList.toggle('is-overload', p.overload);
    capReadout.innerHTML = `<strong>${p.inTokS.toLocaleString('en-US')} input tok/s arriving</strong> · Goodput: <strong>${p.goodput}</strong> — ${p.status}.`;
  }

  function renderTimeline(): void {
    const events = burstMode === 'bursty' ? burstyEvents : poissonEvents;
    const W = 680;
    const H = 160;
    const pad = { top: 20, right: 20, bottom: 28, left: 44 };
    const plotW = W - pad.left - pad.right;
    const plotH = H - pad.top - pad.bottom;

    burstStage.innerHTML = '';
    const svg = svgEl('svg', {
      viewBox: `0 0 ${W} ${H}`,
      role: 'img',
      'aria-label': `Request arrival timeline for ${burstMode === 'bursty' ? 'real bursty traffic' : 'steady Poisson traffic'}`,
    });

    for (const tok of [0, 100000, 200000]) {
      const y = pad.top + (1 - tok / 220000) * plotH;
      svg.append(
        svgEl('line', {
          x1: pad.left,
          y1: y,
          x2: W - pad.right,
          y2: y,
          stroke: tok === 0 ? '#bac4b8' : '#e7eae2',
          'stroke-width': 1,
        }),
        svgEl(
          'text',
          {
            x: pad.left - 8,
            y: y + 3.5,
            'text-anchor': 'end',
            fill: '#4d5a51',
            'font-size': 9.5,
          },
          tok === 0 ? '0' : `${tok / 1000}k`,
        ),
      );
    }

    const y32 = pad.top + (1 - 32768 / 220000) * plotH;
    svg.append(
      svgEl('line', {
        x1: pad.left,
        y1: y32,
        x2: W - pad.right,
        y2: y32,
        stroke: '#8a998f',
        'stroke-width': 1,
        'stroke-dasharray': '3 3',
      }),
      svgEl(
        'text',
        {
          x: W - pad.right,
          y: y32 - 4,
          'text-anchor': 'end',
          fill: '#4d5a51',
          'font-size': 9,
        },
        '32k split',
      ),
    );

    const cutoffTime = revealProgress * 120;
    let maxCluster = 0;
    let maxClusterStart = 0;
    for (let t0 = 0; t0 <= 105; t0 += 2) {
      const c = events.filter((e) => e.t >= t0 && e.t < t0 + 15).length;
      if (c > maxCluster) {
        maxCluster = c;
        maxClusterStart = t0;
      }
    }

    if (burstMode === 'bursty' && cutoffTime >= maxClusterStart + 15) {
      const bx1 = pad.left + (maxClusterStart / 120) * plotW;
      const bw = (15 / 120) * plotW;
      svg.append(
        svgEl('rect', {
          x: bx1,
          y: pad.top,
          width: bw,
          height: plotH,
          fill: '#9e3521',
          'fill-opacity': 0.09,
          rx: 3,
        }),
        svgEl(
          'text',
          {
            x: bx1 + bw / 2,
            y: pad.top + 11,
            'text-anchor': 'middle',
            fill: '#9e3521',
            'font-size': 9.5,
            'font-weight': 700,
          },
          `Burst (${maxCluster} reqs / 15s)`,
        ),
      );
    }

    for (const ev of events) {
      if (ev.t > cutoffTime) continue;
      const x = pad.left + (ev.t / 120) * plotW;
      const barH = Math.max(4, (ev.tokens / 220000) * plotH);
      const y = pad.top + plotH - barH;
      svg.append(
        svgEl('rect', {
          x: x - 3,
          y,
          width: 6,
          height: barH,
          rx: 2,
          fill: ev.isLong ? '#9e3521' : '#285542',
        }),
      );
    }

    for (const sec of [0, 30, 60, 90, 120]) {
      const x = pad.left + (sec / 120) * plotW;
      svg.append(
        svgEl(
          'text',
          {
            x,
            y: H - 6,
            'text-anchor': 'middle',
            fill: '#4d5a51',
            'font-size': 9.5,
          },
          `${sec}s`,
        ),
      );
    }

    burstStage.append(svg);

    burstCaption.innerHTML =
      burstMode === 'bursty'
        ? `<strong>Bursty traffic:</strong> Up to <strong>${maxCluster} requests</strong> arrive in a single 15-second wave, colliding inside GPU memory at once.`
        : `<strong>Steady Poisson:</strong> Requests space themselves politely—making synthetic benchmarks look far healthier than production.`;
  }

  function startReplay(): void {
    if (rafId !== null) cancelAnimationFrame(rafId);
    if (prefersReducedMotion()) {
      revealProgress = 1;
      renderTimeline();
      return;
    }
    revealProgress = 0;
    const start = performance.now();
    const duration = 2000;
    const step = (now: number) => {
      revealProgress = Math.min(1, (now - start) / duration);
      renderTimeline();
      if (revealProgress < 1) {
        rafId = requestAnimationFrame(step);
      } else {
        rafId = null;
      }
    };
    rafId = requestAnimationFrame(step);
  }

  btnBursty.addEventListener('click', () => {
    burstMode = 'bursty';
    btnBursty.setAttribute('aria-pressed', 'true');
    btnPoisson.setAttribute('aria-pressed', 'false');
    revealProgress = 1;
    renderTimeline();
  });
  btnPoisson.addEventListener('click', () => {
    burstMode = 'poisson';
    btnBursty.setAttribute('aria-pressed', 'false');
    btnPoisson.setAttribute('aria-pressed', 'true');
    revealProgress = 1;
    renderTimeline();
  });
  playBtn.addEventListener('click', startReplay);

  renderCapacity();
  renderTimeline();
}

/* =========================================================================
 * CHART 3: Production Prefix-Cache CDF vs. Baseline 2x L4 Hit Collapse
 * ========================================================================= */
const PREFIX_CDF = [
  { p: 0, rate: 0.0 },
  { p: 42.75, rate: 0.0 },
  { p: 45, rate: 0.3 },
  { p: 50, rate: 15.2 },
  { p: 60, rate: 34.2 },
  { p: 70, rate: 42.6 },
  { p: 80, rate: 61.18 },
  { p: 90, rate: 79.5 },
  { p: 95, rate: 86.2 },
  { p: 99, rate: 96.6 },
  { p: 100, rate: 97.2 },
];

function interpCdf(p: number): number {
  for (let i = 0; i < PREFIX_CDF.length - 1; i += 1) {
    const a = PREFIX_CDF[i];
    const b = PREFIX_CDF[i + 1];
    if (p >= a.p && p <= b.p) {
      const t = (p - a.p) / (b.p - a.p);
      return a.rate + t * (b.rate - a.rate);
    }
  }
  return 0;
}

function mountPrefixCdf(root: HTMLElement): void {
  const body = root.querySelector('.vllm-viz-body') as HTMLElement | null;
  if (!body) return;
  body.innerHTML = '';

  let selectedP = 90;
  let kvStep: 'req0' | 'req1' | 'floor' = 'req1';

  const controls = el('div', 'viz-controls');
  const sliderWrap = el('div', 'viz-slider-wrap');
  const sLabel = el('label', 'viz-control-label', 'Inspect percentile');
  sLabel.htmlFor = 'prefix-cdf-slider';
  const slider = el('input', 'viz-slider');
  slider.id = 'prefix-cdf-slider';
  slider.type = 'range';
  slider.min = '0';
  slider.max = '100';
  slider.step = '1';
  slider.value = String(selectedP);
  const sVal = el('span', 'viz-slider-val', 'P90 → 79.5%');
  sliderWrap.append(sLabel, slider, sVal);
  controls.append(sliderWrap);

  const stage = el('div', 'viz-svg-stage');

  const compare = el('div', 'viz-compare-bars');
  const runs = [
    { rps: '0.025 RPS', client: 23.4, server: 0.3 },
    { rps: '0.05 RPS', client: 12.8, server: 0.1 },
    { rps: '0.10 RPS', client: 20.6, server: 0.0 },
  ];
  for (const run of runs) {
    const card = el('div', 'viz-compare-card');
    card.innerHTML = `
      <div class="viz-kpi-label">${run.rps}</div>
      <div class="viz-mini-bar-row"><span>Shared prompts</span><strong>${run.client.toFixed(1)}%</strong></div>
      <div class="viz-mini-track"><div class="viz-mini-fill" style="width:${run.client}%;background:#285542"></div></div>
      <div class="viz-mini-bar-row"><span>Server cache hits</span><strong style="color:#9e3521">${run.server.toFixed(1)}%</strong></div>
      <div class="viz-mini-track"><div class="viz-mini-fill" style="width:${Math.max(1.5, run.server)}%;background:#9e3521"></div></div>
    `;
    compare.append(card);
  }

  const kvBox = el('div', 'viz-kv-sim');
  const kvTop = el('div', 'viz-capacity-top');
  const kvTitle = el(
    'span',
    'viz-control-label',
    'Why reuse vanishes inside a 267k-token KV pool',
  );
  const kvSeg = el('div', 'viz-segmented');
  kvSeg.setAttribute('role', 'group');
  kvSeg.setAttribute('aria-label', 'KV cache bottleneck scenario');

  const kvButtons: Array<{ id: 'req0' | 'req1' | 'floor'; label: string }> = [
    { id: 'req0', label: '1. Prompt A (144k)' },
    { id: 'req1', label: '2. Prompt B (168k)' },
    { id: 'floor', label: '3. Short prefix (900 tok)' },
  ];
  const btnNodes: HTMLButtonElement[] = [];
  for (const item of kvButtons) {
    const b = el('button', 'viz-btn', item.label);
    b.type = 'button';
    b.setAttribute('aria-pressed', String(item.id === kvStep));
    b.addEventListener('click', () => {
      kvStep = item.id;
      btnNodes.forEach((btn, idx) =>
        btn.setAttribute('aria-pressed', String(kvButtons[idx].id === kvStep)),
      );
      renderKv();
    });
    btnNodes.push(b);
    kvSeg.append(b);
  }
  kvTop.append(kvTitle, kvSeg);
  const kvPool = el('div', 'viz-kv-pool');
  const kvNote = el('div', 'viz-kpi-sub');
  kvBox.append(kvTop, kvPool, kvNote);

  body.append(controls, stage, compare, kvBox);

  const W = 680;
  const H = 228;
  const pad = { top: 22, right: 24, bottom: 38, left: 48 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;

  const xPos = (p: number) => pad.left + (p / 100) * plotW;
  const yPos = (rate: number) => pad.top + (1 - rate / 100) * plotH;

  function renderChart(): void {
    const rate = interpCdf(selectedP);
    sVal.textContent = `P${selectedP} → ${rate.toFixed(1)}%`;

    stage.innerHTML = '';
    const svg = svgEl('svg', {
      viewBox: `0 0 ${W} ${H}`,
      role: 'img',
      'aria-label':
        'Observed production prefix-cache hit rate distribution compared with baseline 2x L4 server hit rate near zero.',
    });

    for (const r of [0, 25, 50, 75, 100]) {
      const y = yPos(r);
      svg.append(
        svgEl('line', {
          x1: pad.left,
          y1: y,
          x2: W - pad.right,
          y2: y,
          stroke: r === 0 ? '#bac4b8' : '#e7eae2',
          'stroke-width': 1,
        }),
        svgEl(
          'text',
          {
            x: pad.left - 8,
            y: y + 4,
            'text-anchor': 'end',
            fill: '#4d5a51',
            'font-size': 10,
          },
          `${r}%`,
        ),
      );
    }

    const areaD =
      `M${xPos(0)},${yPos(0)} ` +
      PREFIX_CDF.map(
        (pt) => `L${xPos(pt.p).toFixed(1)},${yPos(pt.rate).toFixed(1)}`,
      ).join(' ') +
      ` L${xPos(100)},${yPos(0)} Z`;
    svg.append(
      svgEl('path', {
        d: areaD,
        fill: '#285542',
        'fill-opacity': 0.11,
      }),
    );

    svg.append(
      svgEl('path', {
        d: PREFIX_CDF.map(
          (pt, i) =>
            `${i === 0 ? 'M' : 'L'}${xPos(pt.p).toFixed(1)},${yPos(pt.rate).toFixed(1)}`,
        ).join(' '),
        fill: 'none',
        stroke: '#285542',
        'stroke-width': 2.5,
      }),
    );

    const yBase = yPos(0.3);
    svg.append(
      svgEl('line', {
        x1: pad.left,
        y1: yBase,
        x2: W - pad.right,
        y2: yBase,
        stroke: '#9e3521',
        'stroke-width': 2.5,
      }),
      svgEl(
        'text',
        {
          x: pad.left + 8,
          y: yBase - 7,
          fill: '#9e3521',
          'font-size': 10,
          'font-weight': 700,
        },
        'Baseline 2× L4 actual hits: 0.0%–0.3%',
      ),
    );

    const sx = xPos(selectedP);
    const sy = yPos(rate);
    svg.append(
      svgEl('line', {
        x1: sx,
        y1: pad.top,
        x2: sx,
        y2: yPos(0),
        stroke: '#25352e',
        'stroke-width': 1.2,
        'stroke-dasharray': '4 3',
      }),
      svgEl('circle', {
        cx: sx,
        cy: sy,
        r: 5.5,
        fill: '#285542',
        stroke: '#fff',
        'stroke-width': 2,
      }),
      svgEl(
        'text',
        {
          x: selectedP > 72 ? sx - 10 : sx + 10,
          y: Math.max(pad.top + 12, sy - 8),
          'text-anchor': selectedP > 72 ? 'end' : 'start',
          fill: '#25352e',
          'font-size': 11,
          'font-weight': 700,
        },
        `P${selectedP}: ${rate.toFixed(1)}% hit rate`,
      ),
    );

    for (const p of [0, 25, 50, 75, 90, 100]) {
      svg.append(
        svgEl(
          'text',
          {
            x: xPos(p),
            y: yPos(0) + 17,
            'text-anchor': 'middle',
            fill: '#4d5a51',
            'font-size': 10,
          },
          `P${p}`,
        ),
      );
    }
    svg.append(
      svgEl(
        'text',
        {
          x: pad.left + plotW / 2,
          y: H - 4,
          'text-anchor': 'middle',
          fill: '#4d5a51',
          'font-size': 10.5,
          'font-weight': 600,
        },
        'Production reuse percentile (30 days of server logs)',
      ),
    );

    stage.append(svg);
  }

  function renderKv(): void {
    kvPool.innerHTML = '';
    if (kvStep === 'req0') {
      const segA = el(
        'div',
        'viz-kv-seg req-a',
        'Prompt A: 144k (54% of pool)',
      );
      segA.style.width = '54%';
      kvPool.append(segA);
      kvNote.innerHTML =
        'One long prompt already eats over half of the entire GPU memory cache.';
    } else if (kvStep === 'req1') {
      const segEvict = el('div', 'viz-kv-seg evicted', 'Prompt A evicted');
      segEvict.style.width = '37%';
      const segB = el(
        'div',
        'viz-kv-seg req-b',
        'Prompt B: 168k (63% of pool)',
      );
      segB.style.width = '63%';
      kvPool.append(segEvict, segB);
      kvNote.innerHTML =
        '<strong>144k + 168k exceeds 267k capacity:</strong> Prompt A gets wiped from memory before its follow-up turn arrives.';
    } else {
      const segFloor = el(
        'div',
        'viz-kv-seg evicted',
        '900 shared tokens < 1,056-token block → 0 hits',
      );
      segFloor.style.width = '100%';
      kvPool.append(segFloor);
      kvNote.innerHTML =
        'Because this hybrid model aligns cache blocks to <strong>1,056 tokens</strong>, any shorter shared system prompt cannot match a single block.';
    }
  }

  slider.addEventListener('input', () => {
    selectedP = Number(slider.value);
    renderChart();
  });

  renderChart();
  renderKv();
}

/* =========================================================================
 * CHART 4: Animated Chunk-Stall Stream + Forensic Request Explorer
 * ========================================================================= */
const DEMO_TOKENS = [
  'On ',
  'an ',
  'idle ',
  'GPU, ',
  'our ',
  'model ',
  'streams ',
  'at ',
  '82 ',
  'tokens ',
  'per ',
  'second—',
  'faster ',
  'than ',
  'anyone ',
  'can ',
  'read. ',
  'But ',
  'when ',
  'a ',
  'long ',
  'prompt ',
  'enters ',
  'the ',
  'same ',
  'GPU, ',
  'every ',
  'prefill ',
  'chunk ',
  'freezes ',
  'live ',
  'replies ',
  'for ',
  'a ',
  'full ',
  'second.',
];

interface ForensicReq {
  id: string;
  pill: string;
  title: string;
  input: number;
  output: number;
  ttftMs: number;
  tpotMs: number;
  maxItlMs: number;
  passTtft: boolean;
  passTpot: boolean;
  kvPct: number;
  summary: string;
}

const FORENSIC_REQUESTS: ForensicReq[] = [
  {
    id: 'req-0',
    pill: 'Req #0',
    title: 'Uncongested baseline',
    input: 189,
    output: 1364,
    ttftMs: 184,
    tpotMs: 13.3,
    maxItlMs: 508,
    passTtft: true,
    passTpot: true,
    kvPct: 0.6,
    summary:
      'Arrived on a quiet GPU and streamed smoothly at ~75–82 tokens/sec. Proves the hardware easily beats our streaming speed target when nothing blocks it.',
  },
  {
    id: 'req-1',
    pill: 'Req #1',
    title: 'Started fast, then stalled',
    input: 4752,
    output: 215,
    ttftMs: 923,
    tpotMs: 613.6,
    maxItlMs: 1580,
    passTtft: true,
    passTpot: false,
    kvPct: 1.9,
    summary:
      'Started responding in under a second, then got caught mid-answer behind Req #3’s giant prompt. Freezes up to 1.6 s dropped it to ~1.6 tokens/sec.',
  },
  {
    id: 'req-3',
    pill: 'Req #3',
    title: 'The 219k-token whale',
    input: 219253,
    output: 1,
    ttftMs: 72784,
    tpotMs: 0,
    maxItlMs: 0,
    passTtft: false,
    passTpot: true,
    kvPct: 82.0,
    summary:
      'Spent 73 seconds just reading its prompt and consumed 82% of all GPU cache memory by itself—pushing every other request into a waiting line.',
  },
  {
    id: 'req-15',
    pill: 'Req #15',
    title: 'Tiny prompt, 167s wait',
    input: 355,
    output: 1079,
    ttftMs: 167166,
    tpotMs: 54.1,
    maxItlMs: 830,
    passTtft: false,
    passTpot: false,
    kvPct: 0.5,
    summary:
      'A short 355-token question waited nearly three minutes in the queue because GPU memory was 99% full—then still streamed too slowly once admitted.',
  },
  {
    id: 'req-43',
    pill: 'Req #43',
    title: 'Pushed KV cache to 99.6%',
    input: 179901,
    output: 297,
    ttftMs: 54797,
    tpotMs: 84.4,
    maxItlMs: 761,
    passTtft: false,
    passTpot: false,
    kvPct: 67.4,
    summary:
      'Took 55 seconds to prefill, drove memory utilization to 99.6%, and froze Req #44 across dozens of consecutive prefill chunks.',
  },
  {
    id: 'req-44',
    pill: 'Req #44',
    title: 'One token per second',
    input: 51,
    output: 43,
    ttftMs: 1601,
    tpotMs: 992.0,
    maxItlMs: 1351,
    passTtft: true,
    passTpot: false,
    kvPct: 0.1,
    summary:
      'A 51-token question began answering in 1.6 s, then dripped out roughly one word per second because each decode step waited behind another chunk of Req #43.',
  },
];

function mountChunkStall(root: HTMLElement): void {
  const body = root.querySelector('.vllm-viz-body') as HTMLElement | null;
  if (!body) return;
  body.innerHTML = '';

  const controls = el('div', 'viz-controls');
  const playBtn = el('button', 'viz-btn-action', 'Play live demo');
  playBtn.type = 'button';
  const resetBtn = el('button', 'viz-btn-ghost', 'Reset');
  resetBtn.type = 'button';

  const speedGroup = el('div', 'viz-control-group');
  const speedLbl = el('span', 'viz-control-label', 'Speed');
  const speedSeg = el('div', 'viz-segmented');
  speedSeg.setAttribute('role', 'group');
  speedSeg.setAttribute('aria-label', 'Animation speed');
  let speed = 1;
  const speedBtns: HTMLButtonElement[] = [];
  for (const s of [
    { val: 1, label: '1× Real Time' },
    { val: 2, label: '2× Fast' },
  ]) {
    const b = el('button', 'viz-btn', s.label);
    b.type = 'button';
    b.setAttribute('aria-pressed', String(s.val === speed));
    b.addEventListener('click', () => {
      speed = s.val;
      speedBtns.forEach((btn, i) =>
        btn.setAttribute('aria-pressed', String((i === 0 ? 1 : 2) === speed)),
      );
    });
    speedBtns.push(b);
    speedSeg.append(b);
  }
  speedGroup.append(speedLbl, speedSeg);
  controls.append(playBtn, resetBtn, speedGroup);

  const streamGrid = el('div', 'viz-stream-grid');

  const fastCard = el('div', 'viz-stream-card');
  fastCard.innerHTML = `
    <div class="viz-stream-head">
      <span class="viz-stream-name">Quiet GPU (Req #0)</span>
      <span class="viz-badge viz-badge-pass">82 tok/s ✓</span>
    </div>
    <div class="viz-gpu-bar"><span>Status:</span><span class="viz-gpu-pill" data-fast-state>Ready</span></div>
    <div class="viz-stream-box" data-fast-text aria-live="off"></div>
    <div class="viz-stream-stats">
      <span data-fast-count>0 / ${DEMO_TOKENS.length} tokens</span>
      <span data-fast-elapsed>0.0 s</span>
    </div>
  `;

  const stallCard = el('div', 'viz-stream-card is-stalled');
  stallCard.innerHTML = `
    <div class="viz-stream-head">
      <span class="viz-stream-name">Behind a Long Prompt (Req #44)</span>
      <span class="viz-badge viz-badge-fail">1 tok/s ✗</span>
    </div>
    <div class="viz-gpu-bar"><span>Status:</span><span class="viz-gpu-pill" data-stall-state>Ready</span></div>
    <div class="viz-stream-box" data-stall-text aria-live="off"></div>
    <div class="viz-stream-stats">
      <span data-stall-count>0 / ${DEMO_TOKENS.length} tokens</span>
      <span data-stall-elapsed>0.0 s</span>
    </div>
  `;
  streamGrid.append(fastCard, stallCard);

  const fastTextEl = fastCard.querySelector('[data-fast-text]') as HTMLElement;
  const fastStateEl = fastCard.querySelector(
    '[data-fast-state]',
  ) as HTMLElement;
  const fastCountEl = fastCard.querySelector(
    '[data-fast-count]',
  ) as HTMLElement;
  const fastElapsedEl = fastCard.querySelector(
    '[data-fast-elapsed]',
  ) as HTMLElement;

  const stallTextEl = stallCard.querySelector(
    '[data-stall-text]',
  ) as HTMLElement;
  const stallStateEl = stallCard.querySelector(
    '[data-stall-state]',
  ) as HTMLElement;
  const stallCountEl = stallCard.querySelector(
    '[data-stall-count]',
  ) as HTMLElement;
  const stallElapsedEl = stallCard.querySelector(
    '[data-stall-elapsed]',
  ) as HTMLElement;

  let running = false;
  let rafId: number | null = null;
  let simMs = 4200;
  let lastFrame = 0;

  const FAST_STEP_MS = 16;
  const STALL_CYCLE_MS = 1020;
  const MAX_SIM_MS = 10200;

  function renderStreams(): void {
    const fastTokens = Math.min(
      DEMO_TOKENS.length,
      Math.floor(simMs / FAST_STEP_MS),
    );
    const stallTokens = Math.min(
      DEMO_TOKENS.length,
      Math.floor(simMs / STALL_CYCLE_MS),
    );
    const fastDone = fastTokens >= DEMO_TOKENS.length;
    const inChunkBlock =
      running &&
      simMs > 0 &&
      simMs % STALL_CYCLE_MS > 70 &&
      stallTokens < DEMO_TOKENS.length;

    fastTextEl.textContent = DEMO_TOKENS.slice(0, fastTokens).join('');
    if (!fastDone && running) {
      fastTextEl.append(el('span', 'viz-cursor'));
    }
    fastCountEl.textContent = `${fastTokens} / ${DEMO_TOKENS.length} tokens`;
    const fastFinishSec = (
      Math.min(simMs, DEMO_TOKENS.length * FAST_STEP_MS) / 1000
    ).toFixed(2);
    fastElapsedEl.textContent = fastDone
      ? `Done in ${fastFinishSec} s`
      : `${fastFinishSec} s`;
    fastStateEl.textContent = fastDone
      ? 'Finished cleanly'
      : running
        ? 'Streaming smoothly'
        : 'Ready';
    fastStateEl.classList.remove('is-blocking');

    stallTextEl.textContent = DEMO_TOKENS.slice(0, stallTokens).join('');
    if (running) {
      stallTextEl.append(
        el('span', inChunkBlock ? 'viz-cursor is-frozen' : 'viz-cursor'),
      );
    }
    stallCountEl.textContent = `${stallTokens} / ${DEMO_TOKENS.length} tokens`;
    stallElapsedEl.textContent = `${(simMs / 1000).toFixed(1)} s`;

    if (!running && simMs === 0) {
      stallStateEl.textContent = 'Ready';
      stallStateEl.classList.remove('is-blocking');
    } else if (inChunkBlock) {
      const chunkNum = Math.floor(simMs / STALL_CYCLE_MS) + 1;
      stallStateEl.textContent = `FROZEN — prefill chunk #${chunkNum}`;
      stallStateEl.classList.add('is-blocking');
    } else if (simMs >= MAX_SIM_MS) {
      stallStateEl.textContent = `Only ${stallTokens} tokens after 10.2 s`;
      stallStateEl.classList.add('is-blocking');
    } else {
      stallStateEl.textContent = '1 token out — next chunk blocking…';
      stallStateEl.classList.remove('is-blocking');
    }
  }

  function stopAnim(): void {
    running = false;
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    playBtn.textContent =
      simMs >= MAX_SIM_MS ? 'Replay demo' : 'Play live demo';
  }

  function tick(now: number): void {
    if (!running) return;
    const dt = Math.min(80, now - lastFrame) * speed;
    lastFrame = now;
    simMs = Math.min(MAX_SIM_MS, simMs + dt);
    renderStreams();
    if (simMs >= MAX_SIM_MS) {
      stopAnim();
    } else {
      rafId = requestAnimationFrame(tick);
    }
  }

  playBtn.addEventListener('click', () => {
    if (prefersReducedMotion()) {
      simMs = MAX_SIM_MS;
      renderStreams();
      return;
    }
    if (running) {
      stopAnim();
      renderStreams();
      return;
    }
    if (simMs >= MAX_SIM_MS) simMs = 0;
    running = true;
    lastFrame = performance.now();
    playBtn.textContent = 'Pause';
    rafId = requestAnimationFrame(tick);
  });

  resetBtn.addEventListener('click', () => {
    stopAnim();
    simMs = 0;
    renderStreams();
  });

  renderStreams();

  const forensicHeading = el('p', 'vllm-viz-kicker', 'INSPECT REAL REQUESTS');
  forensicHeading.style.marginTop = '18px';
  forensicHeading.style.marginBottom = '10px';

  const tabs = el('div', 'viz-forensic-tabs');
  tabs.setAttribute('role', 'tablist');
  tabs.setAttribute('aria-label', 'Select a baseline request to inspect');

  const panel = el('div', 'viz-forensic-panel');
  panel.setAttribute('role', 'tabpanel');

  let selectedReqIdx = 5;
  const tabBtns: HTMLButtonElement[] = [];

  function renderForensic(): void {
    const req = FORENSIC_REQUESTS[selectedReqIdx];
    const passBoth = req.passTtft && req.passTpot;
    const ttftDisplay =
      req.ttftMs >= 1000
        ? `${(req.ttftMs / 1000).toFixed(1)} s`
        : `${req.ttftMs} ms`;
    const tpotDisplay =
      req.tpotMs === 0 ? '1 output token' : `${req.tpotMs.toFixed(0)} ms`;
    const ttftBarPct = Math.min(100, (req.ttftMs / 75000) * 100);
    const tpotBarPct = Math.min(100, (req.tpotMs / 1000) * 100);

    panel.innerHTML = `
      <div class="viz-forensic-head">
        <div>
          <div class="viz-forensic-title">${req.pill} · ${req.title}</div>
          <div class="viz-kpi-sub">${req.input.toLocaleString('en-US')} input · ${req.output.toLocaleString('en-US')} output tokens · ${req.kvPct.toFixed(1)}% of GPU cache</div>
        </div>
        <span class="viz-badge ${passBoth ? 'viz-badge-pass' : 'viz-badge-fail'}">${passBoth ? 'Passed' : 'Missed SLO'}</span>
      </div>
      <div class="viz-slo-gauges">
        <div class="viz-gauge">
          <div class="viz-gauge-top">
            <span><strong>TTFT:</strong> ${ttftDisplay}</span>
            <span style="color:${req.passTtft ? '#285542' : '#9e3521'};font-weight:650">${req.passTtft ? 'PASS' : 'FAIL'}</span>
          </div>
          <div class="viz-gauge-track">
            <div class="viz-gauge-fill" style="width:${Math.max(3, ttftBarPct)}%;background:${req.passTtft ? '#285542' : '#9e3521'}"></div>
          </div>
        </div>
        <div class="viz-gauge">
          <div class="viz-gauge-top">
            <span><strong>TPOT:</strong> ${tpotDisplay}</span>
            <span style="color:${req.passTpot ? '#285542' : '#9e3521'};font-weight:650">${req.passTpot ? 'PASS' : 'FAIL'}</span>
          </div>
          <div class="viz-gauge-track">
            <div class="viz-gauge-fill" style="width:${Math.max(3, tpotBarPct)}%;background:${req.passTpot ? '#285542' : '#9e3521'}"></div>
          </div>
        </div>
      </div>
      <p class="viz-forensic-note">${req.summary}</p>
    `;
  }

  FORENSIC_REQUESTS.forEach((req, idx) => {
    const btn = el('button', 'viz-req-pill');
    btn.type = 'button';
    btn.setAttribute('role', 'tab');
    btn.setAttribute('aria-selected', String(idx === selectedReqIdx));
    const dot = el(
      'span',
      `viz-req-dot ${req.passTtft && req.passTpot ? 'pass' : 'fail'}`,
    );
    dot.setAttribute('aria-hidden', 'true');
    btn.append(dot, document.createTextNode(req.pill));
    btn.addEventListener('click', () => {
      selectedReqIdx = idx;
      tabBtns.forEach((t, i) =>
        t.setAttribute('aria-selected', String(i === selectedReqIdx)),
      );
      renderForensic();
    });
    tabBtns.push(btn);
    tabs.append(btn);
  });

  renderForensic();
  body.append(controls, streamGrid, forensicHeading, tabs, panel);
}

function initVllmPart1Charts(): void {
  const mounts = document.querySelectorAll<HTMLElement>('[data-vllm-chart]');
  mounts.forEach((node) => {
    const kind = node.dataset.vllmChart;
    if (kind === 'hero-loop') mountHeroLoop(node);
    else if (kind === 'tail-ceiling') mountTailCeiling(node);
    else if (kind === 'bimodal-burst') mountBimodalBurst(node);
    else if (kind === 'prefix-cdf') mountPrefixCdf(node);
    else if (kind === 'chunk-stall') mountChunkStall(node);
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initVllmPart1Charts);
} else {
  initVllmPart1Charts();
}
