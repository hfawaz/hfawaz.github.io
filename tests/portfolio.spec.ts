import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { readFileSync } from 'node:fs';

test.beforeEach(async ({ page }) => {
  await page.route('https://api.github.com/**', (route) => route.abort());
});

const sourceBib = readFileSync(
  new URL('../references.bib', import.meta.url),
  'utf8',
);
const sourceCount = (sourceBib.match(/^@/gm) || []).length;

const routes = [
  '/',
  '/about/',
  '/work/',
  '/publications/',
  '/blog/',
  '/blog/tuning-vllm-single-node-upgrade-vs-triton-kernels/',
  '/blog/why-throughput-lies-diagnosing-vllm-goodput/',
  '/blog/deep-learning-for-time-series-classification-review/',
  '/blog/inceptiontime-finding-alexnet-for-time-series-classification/',
  '/blog/transfer-learning-for-time-series-classification/',
];

for (const route of routes) {
  test(`${route} renders accessibly without overflow or browser errors`, async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    const response = await page.goto(route);
    expect(response?.status()).toBe(200);
    await expect(page.locator('h1')).toHaveCount(1);
    await page.evaluate(() => document.fonts.ready);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
    expect(errors).toEqual([]);
    const accessibility = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
      .analyze();
    expect(accessibility.violations).toEqual([]);
  });
}

test('publication search, combined year filtering, empty state, reset, and citation expansion', async ({
  page,
}) => {
  await page.goto('/publications/');
  await expect(page.locator('[data-publication]')).toHaveCount(sourceCount);
  await expect(page.locator('#paper-count')).toHaveText(
    `${sourceCount} publications`,
  );
  await page.getByLabel('Search publications').fill('inceptiontime');
  await expect(page.locator('[data-publication]:visible')).toHaveCount(1);
  await expect(page.locator('#paper-count')).toHaveText('1 publication');
  await page.getByLabel('Year', { exact: true }).selectOption('2025');
  await expect(page.locator('#no-results')).toBeVisible();
  await page.getByRole('button', { name: 'Reset' }).click();
  await expect(page.locator('[data-publication]:visible')).toHaveCount(
    sourceCount,
  );
  await page.getByLabel('Year', { exact: true }).selectOption('2025');
  await expect(page.locator('[data-publication]:visible')).toHaveCount(1);
  await expect(
    page.locator('[data-publication]:visible .authors'),
  ).toContainText('Aurélie Boisbunon');
  await page.locator('[data-publication]:visible summary').click();
  await expect(page.locator('[data-publication]:visible pre')).toContainText(
    '@InProceedings',
  );
});

test('all local links, images, downloads, and anchors resolve', async ({
  page,
  request,
}) => {
  const paths = new Set<string>();
  for (const route of routes) {
    await page.goto(route);
    const links = await page
      .locator('a[href^="/"], img[src^="/"]')
      .evaluateAll((elements) =>
        elements.map(
          (el) => el.getAttribute('href') || el.getAttribute('src') || '',
        ),
      );
    links.forEach((link) => paths.add(link));
    const anchors = await page
      .locator('a[href^="#"]')
      .evaluateAll((elements) =>
        elements.map((el) => el.getAttribute('href')!.slice(1)),
      );
    for (const id of anchors)
      expect(
        await page.evaluate((id) => !!document.getElementById(id), id),
      ).toBe(true);
  }
  for (const path of paths)
    expect((await request.get(path)).status(), path).toBe(200);
  expect(await (await request.get('/references.bib')).text()).toBe(sourceBib);
  const cv = await request.get('/cv.pdf');
  expect(await cv.body()).toEqual(
    readFileSync(new URL('../latex/CV-4-Industry/hassan.pdf', import.meta.url)),
  );
  expect((await request.get('/social-card.png')).status()).toBe(200);
  const sitemap = await (await request.get('/sitemap.xml')).text();
  expect(sitemap).toContain('/blog/');
  expect(sitemap).toContain(
    '/blog/tuning-vllm-single-node-upgrade-vs-triton-kernels/',
  );
  expect(sitemap).toContain(
    '/blog/why-throughput-lies-diagnosing-vllm-goodput/',
  );
  expect(sitemap).toContain(
    '/blog/deep-learning-for-time-series-classification-review/',
  );
  expect(sitemap).toContain(
    '/blog/inceptiontime-finding-alexnet-for-time-series-classification/',
  );
  expect(sitemap).toContain(
    '/blog/transfer-learning-for-time-series-classification/',
  );
});

test('core content and navigation work with JavaScript disabled', async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto(baseURL!);
  await page
    .getByRole('navigation', { name: 'Main navigation' })
    .getByRole('link', { name: 'Publications' })
    .click();
  await expect(page.locator('[data-publication]')).toHaveCount(sourceCount);
  await expect(page.locator('.publication-filters')).toBeHidden();
  await page.locator('summary').first().click();
  await expect(page.locator('pre').first()).toBeVisible();
  await context.close();
});

test('missing pages show a useful 404', async ({ page }) => {
  const response = await page.goto('/missing-page/');
  expect(response?.status()).toBe(404);
  await expect(page.getByRole('link', { name: 'Back to home' })).toBeVisible();
});

test('research metrics link to the matching paper and unknown counts stay absent', async ({
  page,
}) => {
  const snapshot = JSON.parse(
    readFileSync(new URL('../src/data/impact.json', import.meta.url), 'utf8'),
  );
  await page.goto('/');
  await expect(page.locator('[data-impact="citations"] strong')).toHaveText(
    snapshot.scholar.citations.toLocaleString('en-US'),
  );
  const paper = snapshot.scholar.papers.ismailfawaz2018deep;
  await expect(
    page.locator('#ismailfawaz2018deep .paper-impact'),
  ).toHaveAttribute('href', paper.url);
  await expect(
    page.locator('#ismailfawaz2018deep .paper-impact strong'),
  ).toHaveText(paper.count.toLocaleString('en-US'));
  await expect(
    page.locator(
      '.star-badge[href="https://github.com/hfawaz/dl-4-tsc/stargazers"]',
    ),
  ).toBeVisible();
  const sectionOrder = await page
    .locator('#blog, #publications')
    .evaluateAll((els) => els.map((el) => el.id));
  expect(sectionOrder).toEqual(['blog', 'publications']);
  await page.goto('/publications/');
  await expect(page.locator('#IsmailFawaz2018gdr .paper-impact')).toHaveCount(
    0,
  );
});

test('blog index lists posts and cross-links papers and series', async ({
  page,
}) => {
  await page.goto('/blog/');
  await expect(page.locator('.blog-entry')).toHaveCount(5);
  await page
    .locator(
      '.blog-entry h2 a[href="/blog/why-throughput-lies-diagnosing-vllm-goodput/"]',
    )
    .click();
  await expect(page).toHaveURL(
    /\/blog\/why-throughput-lies-diagnosing-vllm-goodput\/$/,
  );
  await expect(page.locator('.series-footer-nav')).toContainText(
    'From 5% to 70% Goodput',
  );
  await expect(
    page.locator(
      '.sidebar-repo a[href="https://github.com/hfawaz/vllm-benchmark"]',
    ),
  ).toHaveAttribute('target', '_blank');
  await expect(page.locator('.sidebar-next')).toContainText('Up Next · Part 2');
  await expect(
    page.locator(
      '.sidebar-next a[href="/blog/tuning-vllm-single-node-upgrade-vs-triton-kernels/"]',
    ),
  ).toBeVisible();
  const externalLinks = await page
    .locator('.blog-article-layout a[href^="http"]')
    .evaluateAll((els) =>
      els.map((el) => ({
        href: el.getAttribute('href'),
        target: el.getAttribute('target'),
        rel: el.getAttribute('rel'),
      })),
    );
  expect(externalLinks.length).toBeGreaterThan(10);
  for (const link of externalLinks) {
    expect(link.target, link.href ?? '').toBe('_blank');
    expect(link.rel, link.href ?? '').toContain('noopener');
  }
  const internalAnchorTargets = await page
    .locator(
      '.blog-article-layout a[href^="#"], .blog-article-layout a[href^="/"]',
    )
    .evaluateAll((els) => els.map((el) => el.getAttribute('target')));
  expect(internalAnchorTargets.every((target) => target === null)).toBe(true);
  await expect(page.locator('[data-vllm-chart]')).toHaveCount(4);
  const pauseLabels = await page
    .locator('.anim-pause')
    .evaluateAll((els) => els.map((el) => el.getAttribute('aria-label')));
  expect(pauseLabels).toHaveLength(4);
  expect(new Set(pauseLabels).size).toBe(4);
  const animFigures = page.locator('.anim-figure');
  const animCount = await animFigures.count();
  expect(animCount).toBe(4);
  for (let i = 0; i < animCount; i += 1) {
    const fig = animFigures.nth(i);
    await fig.scrollIntoViewIfNeeded();
    const heightBefore = await fig.evaluate(
      (el) => el.getBoundingClientRect().height,
    );
    if (i === 0) {
      await page.locator('.anim-stage-pill').nth(2).click();
      await expect(page.locator('.anim-stage-pill').nth(2)).toHaveAttribute(
        'aria-pressed',
        'true',
      );
    }
    await page.waitForTimeout(350);
    const heightAfter = await fig.evaluate(
      (el) => el.getBoundingClientRect().height,
    );
    expect(
      Math.abs(heightAfter - heightBefore),
      `Fig ${i + 1} height drift`,
    ).toBe(0);
  }
  await page
    .locator(
      '.sidebar-next a[href="/blog/tuning-vllm-single-node-upgrade-vs-triton-kernels/"]',
    )
    .click();
  await expect(page).toHaveURL(
    /\/blog\/tuning-vllm-single-node-upgrade-vs-triton-kernels\/$/,
  );
  await expect(page.locator('.sidebar-next')).toContainText(
    'Up Next · Part 3 (coming soon)',
  );
  await expect(page.locator('.sidebar-next')).toContainText(
    'Multi-GPU Parallelism Traps on PCIe',
  );
  await expect(
    page.locator(
      '.series-footer-nav a[href="/blog/why-throughput-lies-diagnosing-vllm-goodput/"]',
    ),
  ).toBeVisible();
  const part2ExternalLinks = await page
    .locator('.blog-article-layout a[href^="http"]')
    .evaluateAll((els) =>
      els.map((el) => ({
        href: el.getAttribute('href'),
        target: el.getAttribute('target'),
        rel: el.getAttribute('rel'),
      })),
    );
  expect(part2ExternalLinks.length).toBeGreaterThan(8);
  for (const link of part2ExternalLinks) {
    expect(link.target, link.href ?? '').toBe('_blank');
    expect(link.rel, link.href ?? '').toContain('noopener');
  }
  const part2InternalTargets = await page
    .locator(
      '.blog-article-layout a[href^="#"], .blog-article-layout a[href^="/"]',
    )
    .evaluateAll((els) => els.map((el) => el.getAttribute('target')));
  expect(part2InternalTargets.every((target) => target === null)).toBe(true);
  await expect(page.locator('[data-vllm-chart]')).toHaveCount(3);
  const part2PauseLabels = await page
    .locator('.anim-pause')
    .evaluateAll((els) => els.map((el) => el.getAttribute('aria-label')));
  expect(part2PauseLabels).toHaveLength(3);
  expect(new Set(part2PauseLabels).size).toBe(3);
  const part2AnimFigures = page.locator('.anim-figure');
  for (let i = 0; i < 3; i += 1) {
    const fig = part2AnimFigures.nth(i);
    await fig.scrollIntoViewIfNeeded();
    const heightBefore = await fig.evaluate(
      (el) => el.getBoundingClientRect().height,
    );
    const pills = fig.locator('.anim-stage-pill');
    const pillCount = await pills.count();
    if (pillCount > 0) {
      for (let p = 0; p < pillCount; p += 1) {
        await pills.nth(p).click();
        await page.waitForTimeout(150);
        const heightAfter = await fig.evaluate(
          (el) => el.getBoundingClientRect().height,
        );
        expect(
          Math.abs(heightAfter - heightBefore),
          `Part 2 Fig ${i + 1} pill ${p + 1} height drift`,
        ).toBe(0);
      }
    } else {
      await page.waitForTimeout(350);
      const heightAfter = await fig.evaluate(
        (el) => el.getBoundingClientRect().height,
      );
      expect(
        Math.abs(heightAfter - heightBefore),
        `Part 2 Fig ${i + 1} height drift`,
      ).toBe(0);
    }
  }
  await page.goto('/blog/');
  await page
    .locator(
      '.blog-entry h2 a[href="/blog/deep-learning-for-time-series-classification-review/"]',
    )
    .click();
  await expect(page).toHaveURL(
    /\/blog\/deep-learning-for-time-series-classification-review\/$/,
  );
  await expect(page.locator('.paper-ref-card')).toContainText(
    'Deep learning for time series classification: a review',
  );
  await page.locator('.article-bibtex summary').click();
  await expect(page.locator('.article-bibtex pre')).toContainText(
    'ismailfawaz2018deep',
  );
  await page.goto('/publications/');
  await expect(
    page.locator('#ismailfawaz2018deep a[href^="/blog/"]'),
  ).toHaveCount(1);
  await expect(
    page.locator('#ismailFawaz2020incpetionTime a[href^="/blog/"]'),
  ).toHaveCount(1);
  await expect(
    page.locator('#IsmailFawaz2018transfer a[href^="/blog/"]'),
  ).toHaveCount(1);
});

test('all blog paper figures are pure vector SVGs without raster images', async ({
  page,
  request,
}) => {
  for (const route of [
    '/blog/',
    '/blog/tuning-vllm-single-node-upgrade-vs-triton-kernels/',
    '/blog/why-throughput-lies-diagnosing-vllm-goodput/',
    '/blog/deep-learning-for-time-series-classification-review/',
    '/blog/inceptiontime-finding-alexnet-for-time-series-classification/',
    '/blog/transfer-learning-for-time-series-classification/',
  ]) {
    await page.goto(route);
    const srcs = await page
      .locator('.blog-entry-figure img, .article-figure img')
      .evaluateAll((imgs) => imgs.map((img) => img.getAttribute('src') || ''));
    expect(srcs.length).toBeGreaterThan(0);
    for (const src of srcs) {
      expect(src).toMatch(/^\/figures\/.+\.svg$/);
      const res = await request.get(src);
      expect(res.status(), src).toBe(200);
      expect(await res.text(), src).not.toContain('<image');
    }
  }
});

test('Keras authorship and all three Hugging Face integrations have source links', async ({
  page,
}) => {
  await page.goto('/');
  const section = page.locator('#open-source');
  await expect(
    section.getByRole('link', { name: 'Read the Keras tutorial' }),
  ).toHaveAttribute(
    'href',
    'https://keras.io/examples/timeseries/timeseries_classification_from_scratch/',
  );
  for (const [name, number] of [
    ['DBpedia-14', '1116'],
    ['Yelp Review Full', '1315'],
    ['Amazon Polarity', '1389'],
  ]) {
    await expect(
      section.getByRole('link', { name: `Merged pull request for ${name}` }),
    ).toHaveAttribute(
      'href',
      `https://github.com/huggingface/datasets/pull/${number}`,
    );
  }
  await page.goto('/work/#open-source');
  await expect(
    page.getByRole('heading', { name: 'Making knowledge usable.' }),
  ).toBeVisible();
});

// A direct API request does not reproduce Astro's HTML-navigation route guard.
// Exercise real clicks so a legacy root file cannot silently break the public CV.
for (const [route, selector] of [
  ['/', '.nav-cv'],
  ['/about/', '.button.primary'],
]) {
  test(`CV opens as a PDF when clicked from ${route}`, async ({ page }) => {
    await page.goto(route);
    const link = page.locator(selector);
    await expect(link).toHaveAttribute('href', '/cv.pdf');
    const responsePromise = page.waitForResponse(
      (response) => new URL(response.url()).pathname === '/cv.pdf',
    );
    await link.click();
    const response = await responsePromise;
    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toContain('application/pdf');
  });
}
