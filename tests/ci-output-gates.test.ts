import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync, type SpawnSyncReturns } from 'node:child_process';
import { validateManifest, type WorksIsland } from '../scripts/gates/islands.ts';
import { checkZeroJs } from '../scripts/gates/zero-js.ts';
import { checkOrigins, isNonSameOrigin, scanHtmlResources } from '../scripts/gates/origins.ts';
import { checkLinksAndAnchors, extractHtmlLinksAndAnchors } from '../scripts/gates/links.ts';
import { checkCanonicalAndSitemap, parseMetaRefreshRedirect } from '../scripts/gates/canonical-sitemap.ts';
import { isRedirectHtml } from '../scripts/gates/axe.ts';
import { lintColourLiterals, lintThemeCss, lintLedgerGaps, lintAstroContent, lintTsScriptContent, runCssLints } from '../scripts/gates/css-lint.ts';
import { lintReleasedPicotol, lintCreditsCompleteness, lintPicotolNoticeParity, runIntegrityLints } from '../scripts/gates/integrity-lint.ts';
import { checkBudgets, extractPageAssets, getPageType } from '../scripts/gates/budgets.ts';

test('islands manifest cross-check: empty MVP manifest passes with 0 JS dist', () => {
  const emptyManifest: WorksIsland[] = [];
  const errors = validateManifest(emptyManifest);
  assert.equal(errors.length, 0);
});

test('islands manifest: rejects non-/works/** routes', () => {
  const invalidManifest: WorksIsland[] = [
    {
      route: '/words/my-essay/',
      reason: 'Interactive essay',
      js: true,
      origins: [],
    },
  ];
  const errors = validateManifest(invalidManifest);
  assert.equal(errors.length, 1);
  assert.match(errors[0].error, /must be under \/works\/\*\*/);
});

test('islands manifest: rejects invalid origin URLs', () => {
  const invalidManifest: WorksIsland[] = [
    {
      route: '/works/demo/',
      reason: 'Demo widget',
      js: false,
      origins: [{ origin: 'not-a-url', reason: 'bad url' }],
    },
  ];
  const errors = validateManifest(invalidManifest);
  assert.equal(errors.length, 1);
  assert.match(errors[0].error, /Invalid origin URL/);
});

test('zero-js gate: detects unauthorized <script> in HTML', (t) => {
  const tmpDir = path.join(process.cwd(), 'tests', 'fixtures', 'temp-zero-js-test');
  fs.mkdirSync(tmpDir, { recursive: true });
  t.after(() => fs.rmSync(tmpDir, { recursive: true, force: true }));

  fs.writeFileSync(
    path.join(tmpDir, 'index.html'),
    '<!doctype html><html><head><script>console.log("bad")</script></head><body></body></html>'
  );

  const result = checkZeroJs(tmpDir, []);
  assert.equal(result.ok, false);
  assert.equal(result.errors.length, 1);
  assert.match(result.errors[0], /Forbidden <script> tag found in HTML route/);
});

test('zero-js gate: permits declared /works/** island with js: true', (t) => {
  const tmpDir = path.join(process.cwd(), 'tests', 'fixtures', 'temp-zero-js-works');
  const worksDir = path.join(tmpDir, 'works', 'interactive-sim');
  fs.mkdirSync(worksDir, { recursive: true });
  t.after(() => fs.rmSync(tmpDir, { recursive: true, force: true }));

  fs.writeFileSync(
    path.join(worksDir, 'index.html'),
    '<!doctype html><html><head><script src="/works/interactive-sim/app.js"></script></head><body></body></html>'
  );

  const manifest: WorksIsland[] = [
    {
      route: '/works/interactive-sim/',
      reason: 'Interactive simulation island',
      js: true,
      origins: [],
    },
  ];

  const result = checkZeroJs(tmpDir, manifest);
  assert.equal(result.ok, true);
});

test('zero-js gate: fails when declared route has no script (stale declaration)', (t) => {
  const tmpDir = path.join(process.cwd(), 'tests', 'fixtures', 'temp-zero-js-stale');
  const worksDir = path.join(tmpDir, 'works', 'interactive-sim');
  fs.mkdirSync(worksDir, { recursive: true });
  t.after(() => fs.rmSync(tmpDir, { recursive: true, force: true }));

  fs.writeFileSync(
    path.join(worksDir, 'index.html'),
    '<!doctype html><html><head></head><body>No scripts here</body></html>'
  );

  const manifest: WorksIsland[] = [
    {
      route: '/works/interactive-sim/',
      reason: 'Stale declaration',
      js: true,
      origins: [],
    },
  ];

  const result = checkZeroJs(tmpDir, manifest);
  assert.equal(result.ok, false);
  assert.match(result.errors[0], /stale declaration/);
});

test('zero-js gate: rejects invalid manifest (non-/works/** route)', (t) => {
  const tmpDir = path.join(process.cwd(), 'tests', 'fixtures', 'temp-zero-js-manifest-invalid-route');
  fs.mkdirSync(tmpDir, { recursive: true });
  t.after(() => fs.rmSync(tmpDir, { recursive: true, force: true }));

  const invalidManifest: WorksIsland[] = [
    {
      route: '/words/invalid-route/',
      reason: 'Interactive essay outside /works/**',
      js: false,
      origins: [],
    },
  ];

  const result = checkZeroJs(tmpDir, invalidManifest);
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((err) => err.includes('must be under /works/**')));
});

test('zero-js gate: rejects invalid manifest (invalid origin URL)', (t) => {
  const tmpDir = path.join(process.cwd(), 'tests', 'fixtures', 'temp-zero-js-manifest-invalid-origin');
  fs.mkdirSync(tmpDir, { recursive: true });
  t.after(() => fs.rmSync(tmpDir, { recursive: true, force: true }));

  const invalidManifest: WorksIsland[] = [
    {
      route: '/works/demo/',
      reason: 'Demo island with malformed origin',
      js: false,
      origins: [{ origin: 'not-a-valid-url', reason: 'bad url' }],
    },
  ];

  const result = checkZeroJs(tmpDir, invalidManifest);
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((err) => err.includes('Invalid origin URL')));
});

test('origins gate: detects unauthorized third-party resource attributes', () => {
  const html = `
    <html>
      <head>
        <link rel="stylesheet" href="https://fonts.googleapis.com/css?family=Roboto">
        <link rel="canonical" href="https://kidthales.github.io/legacy-canonical/">
        <link href="https://kidthales.com/reverse-order/" rel="canonical">
      </head>
      <body>
        <img src="https://cdn.example.com/image.png" alt="example">
        <a href="https://external-link.org">Outbound links are NOT scanned</a>
      </body>
    </html>
  `;

  const urls = scanHtmlResources(html);
  assert.equal(urls.length, 2);
  assert.ok(urls.includes('https://fonts.googleapis.com/css?family=Roboto'));
  assert.ok(urls.includes('https://cdn.example.com/image.png'));
  assert.ok(!urls.includes('https://external-link.org'));

  const parsed1 = isNonSameOrigin('https://fonts.googleapis.com/css?family=Roboto');
  assert.equal(parsed1.isExternal, true);
  assert.equal(parsed1.origin, 'https://fonts.googleapis.com');

  const parsedLocal = isNonSameOrigin('/fonts/font.woff2');
  assert.equal(parsedLocal.isExternal, false);
});

test('origins gate: js grant never grants an origin', (t) => {
  const tmpDir = path.join(process.cwd(), 'tests', 'fixtures', 'temp-origin-test');
  const worksDir = path.join(tmpDir, 'works', 'map');
  fs.mkdirSync(worksDir, { recursive: true });
  t.after(() => fs.rmSync(tmpDir, { recursive: true, force: true }));

  fs.writeFileSync(
    path.join(worksDir, 'index.html'),
    '<!doctype html><html><head><script src="https://api.mapbox.com/mapbox.js"></script></head><body></body></html>'
  );

  // Route grants JS, but does NOT list the mapbox origin
  const manifest: WorksIsland[] = [
    {
      route: '/works/map/',
      reason: 'Map viewer',
      js: true,
      origins: [],
    },
  ];

  const result = checkOrigins(tmpDir, manifest);
  assert.equal(result.ok, false);
  assert.match(result.errors[0], /Unauthorized third-party origin "https:\/\/api\.mapbox\.com"/);
});

test('origins gate: rejects invalid manifest (non-/works/** route)', (t) => {
  const tmpDir = path.join(process.cwd(), 'tests', 'fixtures', 'temp-origins-manifest-invalid-route');
  fs.mkdirSync(tmpDir, { recursive: true });
  t.after(() => fs.rmSync(tmpDir, { recursive: true, force: true }));

  const invalidManifest: WorksIsland[] = [
    {
      route: '/words/invalid-route/',
      reason: 'Route outside /works/**',
      js: false,
      origins: [],
    },
  ];

  const result = checkOrigins(tmpDir, invalidManifest);
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((err) => err.includes('must be under /works/**')));
});

test('origins gate: rejects invalid manifest (invalid origin URL)', (t) => {
  const tmpDir = path.join(process.cwd(), 'tests', 'fixtures', 'temp-origins-manifest-invalid-origin');
  fs.mkdirSync(tmpDir, { recursive: true });
  t.after(() => fs.rmSync(tmpDir, { recursive: true, force: true }));

  const invalidManifest: WorksIsland[] = [
    {
      route: '/works/demo/',
      reason: 'Demo island with malformed origin',
      js: false,
      origins: [{ origin: 'not-a-valid-url', reason: 'bad url' }],
    },
  ];

  const result = checkOrigins(tmpDir, invalidManifest);
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((err) => err.includes('Invalid origin URL')));
});

test('internal links gate: verifies anchors and enforces trailing slash', () => {
  const html = `
    <html>
      <body>
        <h2 id="section-1">Section 1</h2>
        <a href="#section-1">Local Anchor</a>
        <a href="/words/">Valid Words</a>
        <a href="/words/no-slash">Invalid No Slash</a>
      </body>
    </html>
  `;
  const { links, anchors } = extractHtmlLinksAndAnchors(html);
  assert.ok(anchors.includes('section-1'));
  assert.ok(links.includes('#section-1'));
  assert.ok(links.includes('/words/'));
  assert.ok(links.includes('/words/no-slash'));
});

test('css-lint: flags raw color literals and verifies theme.css invariants', () => {
  const badCss = `
    .badge {
      background-color: #ff0000;
      color: rgb(0, 0, 0);
      border: 1px solid blue;
    }
  `;
  const colorErrors = lintColourLiterals(badCss, 'bad.css');
  assert.equal(colorErrors.length, 3);
  assert.match(colorErrors[0], /raw hex color literal/);
  assert.match(colorErrors[1], /raw functional color/);
  assert.match(colorErrors[2], /raw named color/);

  const invalidThemeCss = `
    @font-face {
      font-family: 'BadFont';
      src: url('https://external.com/font.woff2');
    }
    .custom-class {
      display: block;
    }
  `;
  const themeErrors = lintThemeCss(invalidThemeCss);
  assert.equal(themeErrors.length, 2);
});

test('css-lint: verifies picotol-gaps.css ledger citations', () => {
  const validGaps = `
    /* kidthales/picotol#12: add support for compact callout */
    .callout-compact {
      margin: 0;
    }
  `;
  const { errors: validErrors, ledgerCount: count1 } = lintLedgerGaps(validGaps);
  assert.equal(validErrors.length, 0);
  assert.equal(count1, 1);

  const uncitedGaps = `
    .uncited {
      margin: 0;
    }
  `;
  const { errors: uncitedErrors } = lintLedgerGaps(uncitedGaps);
  assert.equal(uncitedErrors.length, 1);
  assert.match(uncitedErrors[0], /does not cite upstream issue/);
});

test('css-lint: runCssLints scans theme, gaps, astro, and ts scripts successfully', () => {
  const stylesDir = path.join(process.cwd(), 'src', 'styles');
  const result = runCssLints(stylesDir);
  assert.equal(result.ok, true);
  assert.equal(result.errors.length, 0);
  assert.equal(result.themeChecksPassed, true);
  assert.equal(typeof result.ledgerCount, 'number');
});

test('css-lint: scans <style> blocks in .astro files for raw colour literals', () => {
  const cleanAstro = `
    ---
    const title = 'Clean Component';
    ---
    <div class="box">Clean</div>
    <style>
      .box {
        color: var(--pt-color);
        background: var(--pt-card-bg);
        border: 1px solid var(--pt-muted-border);
      }
    </style>
  `;
  const cleanErrors = lintAstroContent(cleanAstro, 'Clean.astro');
  assert.equal(cleanErrors.length, 0);

  const dirtyAstro = `
    ---
    const title = 'Dirty Component';
    ---
    <div class="box">Dirty</div>
    <style>
      .box {
        color: #ff0000;
        background: rgb(255, 255, 255);
        border-color: red;
      }
    </style>
  `;
  const dirtyErrors = lintAstroContent(dirtyAstro, 'Dirty.astro');
  assert.equal(dirtyErrors.length, 3);
  assert.match(dirtyErrors[0], /raw hex color literal/);
  assert.match(dirtyErrors[1], /raw functional color/);
  assert.match(dirtyErrors[2], /raw named color/);
});

test('css-lint: scans string and template literals with CSS property-like syntax in .ts files', () => {
  const cleanTs = `
    export function renderSvg() {
      const badge = \`<circle cx="10" cy="10" r="5" fill="var(--pt-card-bg)" stroke="var(--pt-status-info-border)" />\`;
      const text = '<text fill="var(--pt-status-info-fg)">1</text>';
      return badge + text;
    }
  `;
  const cleanErrors = lintTsScriptContent(cleanTs, 'clean.ts');
  assert.equal(cleanErrors.length, 0);

  const dirtyTs = `
    export function renderSvg() {
      const hexSvg = \`<circle cx="10" cy="10" r="5" fill="#aabbcc" />\`;
      const namedSvg = '<rect width="10" height="10" fill="blue" stroke="rgb(0,0,0)" />';
      return hexSvg + namedSvg;
    }
  `;
  const dirtyErrors = lintTsScriptContent(dirtyTs, 'dirty.ts');
  assert.equal(dirtyErrors.length, 3);
  assert.match(dirtyErrors[0], /raw hex color literal/);
  assert.match(dirtyErrors[1], /raw named color/);
  assert.match(dirtyErrors[2], /raw functional color/);
});

test('integrity-lint: verifies exact semver picotol and font credits completeness', () => {
  const goodPkgPath = path.join(process.cwd(), 'package.json');
  const picotolErrors = lintReleasedPicotol(goodPkgPath);
  assert.equal(picotolErrors.length, 0);

  const creditsPath = path.join(process.cwd(), 'src/pages/credits.astro');
  const creditsErrors = lintCreditsCompleteness(goodPkgPath, creditsPath);
  assert.equal(creditsErrors.length, 0);

  const result = runIntegrityLints(process.cwd());
  assert.equal(result.ok, true, `Expected runIntegrityLints to pass, got: ${result.errors.join('; ')}`);
});

test('integrity-lint: verifies picotol NOTICE byte parity and credits.astro link (positive and negative)', (t) => {
  const tmpDir = path.join(process.cwd(), 'tests', 'fixtures', 'temp-picotol-notice');
  const upstreamPath = path.join(tmpDir, 'node_modules', '@kidthales', 'picotol', 'NOTICE');
  const vendoredPath = path.join(tmpDir, 'public', 'credits', 'PICOTOL-NOTICE.txt');
  const creditsPath = path.join(tmpDir, 'src', 'pages', 'credits.astro');

  fs.mkdirSync(path.dirname(upstreamPath), { recursive: true });
  fs.mkdirSync(path.dirname(vendoredPath), { recursive: true });
  fs.mkdirSync(path.dirname(creditsPath), { recursive: true });
  t.after(() => fs.rmSync(tmpDir, { recursive: true, force: true }));

  const noticeBytes = Buffer.from('picotol: third-party notices\nline 2\n', 'utf8');
  fs.writeFileSync(upstreamPath, noticeBytes);
  fs.writeFileSync(vendoredPath, noticeBytes);
  fs.writeFileSync(
    creditsPath,
    '<p>Notice: <a href="/credits/PICOTOL-NOTICE.txt">/credits/PICOTOL-NOTICE.txt</a></p>',
    'utf8'
  );

  // Positive: byte-identical vendored NOTICE + linked in credits.astro
  assert.deepEqual(lintPicotolNoticeParity(upstreamPath, vendoredPath, creditsPath), []);

  // Negative 1: vendored NOTICE drifts byte-for-byte (e.g. CRLF vs LF)
  fs.writeFileSync(vendoredPath, Buffer.from('picotol: third-party notices\r\nline 2\r\n', 'utf8'));
  const driftErrors = lintPicotolNoticeParity(upstreamPath, vendoredPath, creditsPath);
  assert.equal(driftErrors.length, 1);
  assert.match(driftErrors[0], /drifts byte-for-byte/);

  // Restore byte-identical vendored NOTICE for next negative case
  fs.writeFileSync(vendoredPath, noticeBytes);

  // Negative 2: credits.astro does not link to /credits/PICOTOL-NOTICE.txt (plain text is insufficient)
  fs.writeFileSync(creditsPath, '<p>Notice path: /credits/PICOTOL-NOTICE.txt</p>', 'utf8');
  const unlinkedErrors = lintPicotolNoticeParity(upstreamPath, vendoredPath, creditsPath);
  assert.equal(unlinkedErrors.length, 1);
  assert.match(unlinkedErrors[0], /must link to "\/credits\/PICOTOL-NOTICE\.txt"/);

  // Restore valid credits.astro for missing-file negative cases
  fs.writeFileSync(
    creditsPath,
    '<p>Notice: <a href="/credits/PICOTOL-NOTICE.txt">/credits/PICOTOL-NOTICE.txt</a></p>',
    'utf8'
  );

  // Negative 3: vendored NOTICE missing
  fs.rmSync(vendoredPath);
  const missingVendoredErrors = lintPicotolNoticeParity(upstreamPath, vendoredPath, creditsPath);
  assert.equal(missingVendoredErrors.length, 1);
  assert.match(missingVendoredErrors[0], /Vendored picotol NOTICE not found/);

  // Negative 4: upstream NOTICE missing (fail closed)
  fs.writeFileSync(vendoredPath, noticeBytes);
  fs.rmSync(upstreamPath);
  const missingUpstreamErrors = lintPicotolNoticeParity(upstreamPath, vendoredPath, creditsPath);
  assert.equal(missingUpstreamErrors.length, 1);
  assert.match(missingUpstreamErrors[0], /Upstream @kidthales\/picotol NOTICE not found/);

  // Negative 5: credits.astro missing (fail closed)
  fs.writeFileSync(upstreamPath, noticeBytes);
  fs.rmSync(creditsPath);
  const missingCreditsErrors = lintPicotolNoticeParity(upstreamPath, vendoredPath, creditsPath);
  assert.equal(missingCreditsErrors.length, 1);
  assert.match(missingCreditsErrors[0], /credits\.astro not found/);
});

test('end-to-end output gates: checkCanonicalAndSitemap, checkLinksAndAnchors, checkBudgets work on simulated valid build', (t) => {
  const tmpDir = path.join(process.cwd(), 'tests', 'fixtures', 'temp-e2e-dist');
  fs.mkdirSync(path.join(tmpDir, 'words'), { recursive: true });
  fs.mkdirSync(path.join(tmpDir, 'fonts'), { recursive: true });
  fs.mkdirSync(path.join(tmpDir, '_astro'), { recursive: true });
  t.after(() => fs.rmSync(tmpDir, { recursive: true, force: true }));

  // Create simulated valid dist
  fs.writeFileSync(
    path.join(tmpDir, 'index.html'),
    '<!doctype html><html><head><link rel="canonical" href="https://kidthales.com/"><title>Home</title></head><body><h1 id="top">Home</h1><a href="/words/">Words</a><a href="#top">Top</a></body></html>'
  );

  fs.writeFileSync(
    path.join(tmpDir, 'words', 'index.html'),
    '<!doctype html><html><head><link rel="canonical" href="https://kidthales.com/words/"><title>Words</title></head><body><a href="/">Home</a></body></html>'
  );

  fs.writeFileSync(
    path.join(tmpDir, 'sitemap.xml'),
    `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>https://kidthales.com/</loc></url>
  <url><loc>https://kidthales.com/words/</loc></url>
</urlset>`
  );

  fs.writeFileSync(path.join(tmpDir, 'fonts', 'font.woff2'), Buffer.alloc(100));
  fs.writeFileSync(path.join(tmpDir, '_astro', 'main.css'), 'body { margin: 0; }');

  const canonicalRes = checkCanonicalAndSitemap(tmpDir);
  assert.equal(canonicalRes.ok, true);

  const linksRes = checkLinksAndAnchors(tmpDir);
  assert.equal(linksRes.ok, true);

  const testBudgetsPath = path.join(tmpDir, 'budgets.json');
  fs.writeFileSync(
    testBudgetsPath,
    JSON.stringify({
      pageBudgets: {
        index: { measuredCompressedBytes: 50, maxCompressedBytes: 1000 },
      },
      assetBudgets: {
        totalWoff2Bytes: { measuredBytes: 100, maxBytes: 1000 },
      },
    })
  );

  const budgetRes = checkBudgets(tmpDir, testBudgetsPath);
  assert.equal(budgetRes.ok, true);
});

test('redirect gates: parseMetaRefreshRedirect & isRedirectHtml parse redirect stubs correctly', () => {
  const redirectHtml = `
    <!doctype html>
    <html lang="en">
      <head>
        <meta charset="utf-8" />
        <meta http-equiv="refresh" content="0;url=/works/spiderex/" />
        <meta name="robots" content="noindex" />
        <link rel="canonical" href="https://kidthales.github.io/works/spiderex/" />
      </head>
      <body>
        <p>Redirecting to <a href="/works/spiderex/">Spiderex</a>...</p>
      </body>
    </html>
  `;

  const parsed = parseMetaRefreshRedirect(redirectHtml);
  assert.equal(parsed.isRedirect, true);
  assert.equal(parsed.target, '/works/spiderex/');
  assert.equal(isRedirectHtml(redirectHtml), true);

  const normalHtml = `
    <!doctype html>
    <html>
      <head><title>Normal</title></head>
      <body><h1>Normal</h1></body>
    </html>
  `;
  const normalParsed = parseMetaRefreshRedirect(normalHtml);
  assert.equal(normalParsed.isRedirect, false);
  assert.equal(normalParsed.target, null);
  assert.equal(isRedirectHtml(normalHtml), false);
});

test('canonical & sitemap gate: verifies redirect stubs require noindex, canonical to target, and sitemap omission', (t) => {
  const tmpDir = path.join(process.cwd(), 'tests', 'fixtures', 'temp-redirect-gate');
  const spiderexDir = path.join(tmpDir, 'spiderex');
  const worksSpiderexDir = path.join(tmpDir, 'works', 'spiderex');
  fs.mkdirSync(spiderexDir, { recursive: true });
  fs.mkdirSync(worksSpiderexDir, { recursive: true });
  t.after(() => fs.rmSync(tmpDir, { recursive: true, force: true }));

  // Valid target page
  fs.writeFileSync(
    path.join(worksSpiderexDir, 'index.html'),
    '<!doctype html><html><head><link rel="canonical" href="https://kidthales.com/works/spiderex/"><title>Spiderex</title></head><body><h1>Spiderex</h1></body></html>'
  );

  // Valid redirect stub
  fs.writeFileSync(
    path.join(spiderexDir, 'index.html'),
    `<!doctype html><html><head>
      <meta http-equiv="refresh" content="0;url=/works/spiderex/" />
      <meta name="robots" content="noindex" />
      <link rel="canonical" href="https://kidthales.com/works/spiderex/" />
    </head><body><p>Redirecting...</p></body></html>`
  );

  // Valid sitemap omitting /spiderex/
  fs.writeFileSync(
    path.join(tmpDir, 'sitemap.xml'),
    `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>https://kidthales.com/works/spiderex/</loc></url>
</urlset>`
  );

  const validResult = checkCanonicalAndSitemap(tmpDir);
  assert.equal(validResult.ok, true);

  // Failure scenario 1: redirect stub missing noindex
  fs.writeFileSync(
    path.join(spiderexDir, 'index.html'),
    `<!doctype html><html><head>
      <meta http-equiv="refresh" content="0;url=/works/spiderex/" />
      <link rel="canonical" href="https://kidthales.com/works/spiderex/" />
    </head><body><p>Redirecting...</p></body></html>`
  );
  const noNoindexResult = checkCanonicalAndSitemap(tmpDir);
  assert.equal(noNoindexResult.ok, false);
  assert.ok(noNoindexResult.errors.some((e) => e.includes('must have <meta name="robots" content="noindex">')));

  // Permitted scenario: redirect stub self-canonical (/spiderex/)
  fs.writeFileSync(
    path.join(spiderexDir, 'index.html'),
    `<!doctype html><html><head>
      <meta http-equiv="refresh" content="0;url=/works/spiderex/" />
      <meta name="robots" content="noindex" />
      <link rel="canonical" href="https://kidthales.com/spiderex/" />
    </head><body><p>Redirecting...</p></body></html>`
  );
  const selfCanonicalResult = checkCanonicalAndSitemap(tmpDir);
  assert.equal(selfCanonicalResult.ok, true);

  // Permitted scenario: legacy origin canonical on redirect stub (https://kidthales.github.io/...)
  fs.writeFileSync(
    path.join(spiderexDir, 'index.html'),
    `<!doctype html><html><head>
      <meta http-equiv="refresh" content="0;url=/works/spiderex/" />
      <meta name="robots" content="noindex" />
      <link rel="canonical" href="https://kidthales.github.io/works/spiderex/" />
    </head><body><p>Redirecting...</p></body></html>`
  );
  const legacyCanonicalResult = checkCanonicalAndSitemap(tmpDir);
  assert.equal(legacyCanonicalResult.ok, true);

  // Failure scenario 2: redirect stub canonical pointing to unrelated URL
  fs.writeFileSync(
    path.join(spiderexDir, 'index.html'),
    `<!doctype html><html><head>
      <meta http-equiv="refresh" content="0;url=/works/spiderex/" />
      <meta name="robots" content="noindex" />
      <link rel="canonical" href="https://kidthales.com/unrelated-page/" />
    </head><body><p>Redirecting...</p></body></html>`
  );
  const badCanonicalResult = checkCanonicalAndSitemap(tmpDir);
  assert.equal(badCanonicalResult.ok, false);
  assert.ok(badCanonicalResult.errors.some((e) => e.includes('Canonical URL mismatch')));

  // Failure scenario 3: redirect stub included in sitemap.xml
  fs.writeFileSync(
    path.join(spiderexDir, 'index.html'),
    `<!doctype html><html><head>
      <meta http-equiv="refresh" content="0;url=/works/spiderex/" />
      <meta name="robots" content="noindex" />
      <link rel="canonical" href="https://kidthales.com/works/spiderex/" />
    </head><body><p>Redirecting...</p></body></html>`
  );
  fs.writeFileSync(
    path.join(tmpDir, 'sitemap.xml'),
    `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>https://kidthales.com/spiderex/</loc></url>
  <url><loc>https://kidthales.com/works/spiderex/</loc></url>
</urlset>`
  );
  const sitemapLeakResult = checkCanonicalAndSitemap(tmpDir);
  assert.equal(sitemapLeakResult.ok, false);
  assert.ok(sitemapLeakResult.errors.some((e) => e.includes('points to a page marked with noindex') || e.includes('points to a redirect page')));
});

test('canonical & sitemap gate: rejects sitemap entries that do not correspond to any generated HTML file in dist (e.g. external works)', (t) => {
  const tmpDir = path.join(process.cwd(), 'tests', 'fixtures', 'temp-sitemap-missing-html');
  const worksDir = path.join(tmpDir, 'works');
  fs.mkdirSync(worksDir, { recursive: true });
  t.after(() => fs.rmSync(tmpDir, { recursive: true, force: true }));

  // Only root and /works/ exist
  fs.writeFileSync(
    path.join(tmpDir, 'index.html'),
    '<!doctype html><html><head><link rel="canonical" href="https://kidthales.com/"><title>Home</title></head><body>Home</body></html>'
  );
  fs.writeFileSync(
    path.join(worksDir, 'index.html'),
    '<!doctype html><html><head><link rel="canonical" href="https://kidthales.com/works/"><title>Works</title></head><body>Works</body></html>'
  );

  // Sitemap mistakenly includes external work detail URL which has no generated HTML
  fs.writeFileSync(
    path.join(tmpDir, 'sitemap.xml'),
    `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>https://kidthales.com/</loc></url>
  <url><loc>https://kidthales.com/works/</loc></url>
  <url><loc>https://kidthales.com/works/external-game/</loc></url>
</urlset>`
  );

  const result = checkCanonicalAndSitemap(tmpDir);
  assert.equal(result.ok, false);
  assert.ok(
    result.errors.some((e) =>
      e.includes('Sitemap URL "https://kidthales.com/works/external-game/" (route "/works/external-game/") does not correspond to any generated HTML file in dist.')
    )
  );
});

test('budgets gate: extractPageAssets and getPageType handle works vs workIsland correctly', () => {
  const htmlWithoutJs = `
    <html>
      <head>
        <link rel="stylesheet" href="/_astro/main.123456.css" />
      </head>
      <body><h1>Static</h1></body>
    </html>
  `;
  const assets1 = extractPageAssets(htmlWithoutJs);
  assert.deepEqual(assets1.cssAssets, ['/_astro/main.123456.css']);
  assert.deepEqual(assets1.jsAssets, []);
  assert.equal(getPageType('works/sample-game/index.html', assets1.jsAssets.length > 0), 'work');

  const htmlWithJs = `
    <html>
      <head>
        <link rel="stylesheet" href="/_astro/main.123456.css" />
        <script type="module" src="/_astro/spiderex-trainer.789012.js"></script>
      </head>
      <body><spiderex-trainer></spiderex-trainer></body>
    </html>
  `;
  const assets2 = extractPageAssets(htmlWithJs);
  assert.deepEqual(assets2.cssAssets, ['/_astro/main.123456.css']);
  assert.deepEqual(assets2.jsAssets, ['/_astro/spiderex-trainer.789012.js']);
  assert.equal(getPageType('works/spiderex/index.html', assets2.jsAssets.length > 0), 'workIsland');
});

test('budgets gate: getPageType classifies 404.html as index and words via HTML content without slug substrings', () => {
  assert.equal(getPageType('404.html'), 'index');

  const essayHtml = '<article class="prose" data-entry-form="essay"><h1>An Analysis</h1></article>';
  assert.equal(getPageType('words/custom-slug/index.html', false, essayHtml), 'essay');

  const paperHtml = '<article class="prose" data-entry-form="paper"><h1>A Whitepaper</h1></article>';
  assert.equal(getPageType('words/custom-slug/index.html', false, paperHtml), 'paper');

  const noteHtml = '<article class="prose" data-entry-form="note"><h1>A Note</h1></article>';
  assert.equal(getPageType('words/custom-slug/index.html', false, noteHtml), 'note');
});

test('canonical & sitemap gate: reverse completeness rejects indexable HTML route missing from sitemap.xml', (t) => {
  const tmpDir = path.join(process.cwd(), 'tests', 'fixtures', 'temp-sitemap-reverse-missing');
  const wordsDir = path.join(tmpDir, 'words', 'my-note');
  fs.mkdirSync(wordsDir, { recursive: true });
  t.after(() => fs.rmSync(tmpDir, { recursive: true, force: true }));

  fs.writeFileSync(
    path.join(tmpDir, 'index.html'),
    '<!doctype html><html><head><link rel="canonical" href="https://kidthales.com/"><title>Home</title></head><body>Home</body></html>'
  );
  fs.writeFileSync(
    path.join(wordsDir, 'index.html'),
    '<!doctype html><html><head><link rel="canonical" href="https://kidthales.com/words/my-note/"><title>Note</title></head><body>Note</body></html>'
  );

  // sitemap only includes home, omitting /words/my-note/
  fs.writeFileSync(
    path.join(tmpDir, 'sitemap.xml'),
    `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>https://kidthales.com/</loc></url>
</urlset>`
  );

  const result = checkCanonicalAndSitemap(tmpDir);
  assert.equal(result.ok, false);
  assert.ok(
    result.errors.some((e) =>
      e.includes('Indexable HTML route "/words/my-note/"') && e.includes('missing from sitemap.xml')
    )
  );
});

test('links & anchors gate: validates aria-labelledby and aria-describedby ID targets', (t) => {
  const tmpDir = path.join(process.cwd(), 'tests', 'fixtures', 'temp-aria-links-gate');
  fs.mkdirSync(tmpDir, { recursive: true });
  t.after(() => fs.rmSync(tmpDir, { recursive: true, force: true }));

  fs.writeFileSync(
    path.join(tmpDir, 'index.html'),
    '<!doctype html><html><body><section aria-labelledby="missing-heading" aria-describedby="missing-desc"><p>Content</p></section></body></html>'
  );

  const result = checkLinksAndAnchors(tmpDir);
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((e) => e.includes('aria-labelledby') && e.includes('missing-heading')));
  assert.ok(result.errors.some((e) => e.includes('aria-describedby') && e.includes('missing-desc')));
});

test('css-lint: checks all 148 CSS named colors, colon splitting, outline suppression, and fixed px font-size', () => {
  // Test obscure named color (chartreuse, crimson)
  const obscureNamedCss = '.btn { color: chartreuse; border-color: crimson; }';
  const colorErrors1 = lintColourLiterals(obscureNamedCss, 'test.css');
  assert.equal(colorErrors1.length, 2);
  assert.match(colorErrors1[0], /raw named color "chartreuse"/);
  assert.match(colorErrors1[1], /raw named color "crimson"/);

  // Single-line declaration colon splitting
  const singleLineCss = '.box { color: red; background: blue; }';
  const colorErrors2 = lintColourLiterals(singleLineCss, 'single.css');
  assert.equal(colorErrors2.length, 2);

  // Focus outline suppression
  const outlineNoneCss = 'button:focus { outline: none; }';
  const outlineZeroCss = 'button:focus { outline: 0; }';
  assert.match(lintColourLiterals(outlineNoneCss, 'outline.css')[0], /focus outline suppression/);
  assert.match(lintColourLiterals(outlineZeroCss, 'outline.css')[0], /focus outline suppression/);

  // Fixed px font-size
  const fixedPxCss = 'p { font-size: 16px; }';
  assert.match(lintColourLiterals(fixedPxCss, 'font.css')[0], /fixed px font-size/);
});

test('zero-js gate: detects unreferenced .js file in dist when island route is declared', (t) => {
  const tmpDir = path.join(process.cwd(), 'tests', 'fixtures', 'temp-zero-js-unref');
  const worksDir = path.join(tmpDir, 'works', 'sim');
  const astroDir = path.join(tmpDir, '_astro');
  fs.mkdirSync(worksDir, { recursive: true });
  fs.mkdirSync(astroDir, { recursive: true });
  t.after(() => fs.rmSync(tmpDir, { recursive: true, force: true }));

  fs.writeFileSync(
    path.join(worksDir, 'index.html'),
    '<!doctype html><html><head><script src="/_astro/used.js"></script></head><body></body></html>'
  );
  fs.writeFileSync(path.join(astroDir, 'used.js'), 'console.log("used");');
  fs.writeFileSync(path.join(astroDir, 'unreferenced.js'), 'console.log("orphan");');

  const manifest: WorksIsland[] = [
    {
      route: '/works/sim/',
      reason: 'Simulation island',
      js: true,
      origins: [],
    },
  ];

  const result = checkZeroJs(tmpDir, manifest);
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((e) => e.includes('Unreferenced client JavaScript file') && e.includes('unreferenced.js')));
});

test('fouc prevention: astro.config.mjs inlines stylesheets and all head templates declare color-scheme meta', () => {
  const astroConfig = fs.readFileSync(path.join(process.cwd(), 'astro.config.mjs'), 'utf8');
  assert.match(
    astroConfig,
    /inlineStylesheets\s*:\s*['"]always['"]/,
    'astro.config.mjs must set build.inlineStylesheets to "always" to prevent FOUC'
  );

  const headFiles = [
    'src/layouts/BaseLayout.astro',
    'src/pages/spiderex.astro',
    'src/pages/pgmmv/index.astro',
    'src/pages/pgmmv/collision-plugin.astro',
    'src/pages/pgmmv/coordinates-plugin.astro',
    'src/pages/pgmmv/snap-to-tile-plugin.astro',
    'src/pages/pgmmv/storage-plugin.astro',
  ];

  for (const relPath of headFiles) {
    const content = fs.readFileSync(path.join(process.cwd(), relPath), 'utf8');
    assert.match(
      content,
      /<meta\s+name=["']color-scheme["']\s+content=["']light dark["']\s*\/?>/,
      `${relPath} must declare <meta name="color-scheme" content="light dark" /> in <head>`
    );
  }
});

const PWSH_SPAWN_TIMEOUT_MS = 30_000;

function getAvailablePwsh(): string | null {
  for (const cmd of ['pwsh', 'pwsh.exe', 'powershell', 'powershell.exe']) {
    try {
      const res = spawnSync(cmd, ['-NoProfile', '-Command', '$PSVersionTable.PSVersion.Major'], {
        encoding: 'utf8',
        stdio: ['pipe', 'pipe', 'pipe'],
        timeout: PWSH_SPAWN_TIMEOUT_MS,
      });
      if (res.status === 0 && res.stdout) {
        return cmd;
      }
    } catch {
      // Continue search
    }
  }
  return null;
}

test('ci-local.ps1 contract: eliminates deprecated receipt invocation and enforces Schema v2 gate keys', () => {
  const scriptPath = path.join(process.cwd(), 'scripts', 'ci-local.ps1');
  const content = fs.readFileSync(scriptPath, 'utf8');

  // Must not reference deprecated seldon ci receipt or $SeldonBin
  assert.equal(
    content.includes('seldon ci receipt'),
    false,
    'scripts/ci-local.ps1 must not invoke standalone seldon ci receipt subcommand'
  );
  assert.equal(
    content.includes('$SeldonBin'),
    false,
    'scripts/ci-local.ps1 must not contain legacy $SeldonBin lookup'
  );
  assert.equal(
    content.includes('.ci-local/receipt.json'),
    false,
    'scripts/ci-local.ps1 must not manually write or reference .ci-local/receipt.json'
  );

  // Must declare required CLI parameters
  assert.match(content, /\[string\]\$BaseRef\b/);
  assert.match(content, /\[switch\]\$CI\b/);
  assert.match(content, /\[switch\]\$Quick\b/);
  assert.match(content, /\[switch\]\$Gate0Only\b/);
  assert.match(content, /\[string\]\$WorkflowsPath\b/);

  // Must declare all 7 Schema v2 gate keys
  const expectedGateKeys = [
    'gate0_workflow_contract',
    'gate1_action_pins_and_leaks',
    'gate2_pwsh_ast',
    'gate3_typecheck_contrast_and_unit',
    'gate4_prod_build_and_structural',
    'gate5_fixture_axe_and_budgets',
    'gate6_lints_errata_and_negative',
  ];

  for (const key of expectedGateKeys) {
    assert.match(
      content,
      new RegExp(`["']${key}["']\\s*=`),
      `scripts/ci-local.ps1 must define gate result key '${key}'`
    );
  }

  // Must define Write-GateSummary and invoke it as a standalone call in all three paths
  const normalizedContent = content.replace(/\r\n/g, '\n');
  assert.match(normalizedContent, /^function\s+Write-GateSummary\b/m);

  const standaloneCalls = normalizedContent.match(/^[ \t]*Write-GateSummary[ \t]*$/gm) ?? [];
  assert.equal(
    standaloneCalls.length,
    3,
    `scripts/ci-local.ps1 must invoke standalone Write-GateSummary exactly 3 times (-Gate0Only, try pass, catch failure), found ${standaloneCalls.length}`
  );

  const gate0OnlyMatch = normalizedContent.match(/if\s*\(\$Gate0Only\)\s*\{([^}]*\$GateResults[^}]*)\}/);
  assert.ok(gate0OnlyMatch, 'scripts/ci-local.ps1 must contain if ($Gate0Only) block');
  assert.match(
    gate0OnlyMatch[1],
    /^[ \t]*Write-GateSummary[ \t]*$/m,
    'scripts/ci-local.ps1 must invoke Write-GateSummary inside -Gate0Only path'
  );

  const tryPassSection = normalizedContent.match(
    /\$GateResults\["gate6_lints_errata_and_negative"\]\s*=\s*"pass"([\s\S]*?)\}\s*catch\s*\{/
  );
  assert.ok(tryPassSection, 'scripts/ci-local.ps1 must contain Gate 6 pass tail before catch block');
  assert.match(
    tryPassSection[1],
    /^[ \t]*Write-GateSummary[ \t]*$/m,
    'scripts/ci-local.ps1 must invoke Write-GateSummary in try pass path'
  );

  const catchMatch = normalizedContent.match(/\}\s*catch\s*\{([\s\S]*?)\}\s*finally\s*\{/);
  assert.ok(catchMatch, 'scripts/ci-local.ps1 must contain catch { ... } finally { ... } block');
  assert.match(
    catchMatch[1],
    /^[ \t]*Write-GateSummary[ \t]*$/m,
    'scripts/ci-local.ps1 must invoke Write-GateSummary inside catch failure path'
  );

  // Must normalize -WorkflowsPath once against $RootDir and share it across Gate 0 and Gate 1
  assert.match(content, /\[System\.IO\.Path\]::IsPathRooted\(\$WorkflowsPath\)/);
  assert.match(content, /Join-Path\s+\$RootDir\s+\$WorkflowsPath/);
  assert.match(content, /workflow-contract\.ts\s+\$resolvedWorkflowsPath\b/);
  assert.match(content, /Get-ChildItem\s+-Path\s+\$resolvedWorkflowsPath\b/);
});

test('ci-local.ps1 execution: rejects invalid flag combinations under -CI fail-closed mode', (t) => {
  const pwsh = getAvailablePwsh();
  if (!pwsh) {
    t.skip('PowerShell (pwsh/powershell) not available in runtime environment');
    return;
  }

  const scriptPath = path.join(process.cwd(), 'scripts', 'ci-local.ps1');

  const invalidInvocations = [
    { args: ['-CI', '-Quick'], expectedFlag: '-Quick' },
    { args: ['-CI', '-Gate0Only'], expectedFlag: '-Gate0Only' },
    { args: ['-CI', '-WorkflowsPath', 'dummy'], expectedFlag: '-WorkflowsPath' },
    {
      args: ['-CI', '-Quick', '-Gate0Only', '-WorkflowsPath', 'dummy'],
      expectedFlag: '-Quick, -Gate0Only, -WorkflowsPath',
    },
  ];

  for (const inv of invalidInvocations) {
    const res: SpawnSyncReturns<string> = spawnSync(pwsh, ['-NoProfile', '-File', scriptPath, ...inv.args], {
      cwd: process.cwd(),
      encoding: 'utf8',
      timeout: PWSH_SPAWN_TIMEOUT_MS,
    });

    assert.equal(
      res.status,
      1,
      `Expected exit code 1 for invalid flags: ${inv.args.join(' ')}`
    );
    const combinedOutput = `${res.stdout || ''}\n${res.stderr || ''}`;
    assert.ok(
      combinedOutput.includes('CI mode is fail-closed and cannot be combined with skip or partial flags'),
      `Output must explain fail-closed rejection for ${inv.args.join(' ')}`
    );
    assert.ok(
      combinedOutput.includes(inv.expectedFlag),
      `Output must list rejected flag '${inv.expectedFlag}' for ${inv.args.join(' ')}`
    );
  }
});

test('ci-local.ps1 execution: -Gate0Only emits structured Schema v2 Gate Summary and exits 0', (t) => {
  const pwsh = getAvailablePwsh();
  if (!pwsh) {
    t.skip('PowerShell (pwsh/powershell) not available in runtime environment');
    return;
  }

  const cleanEnv: NodeJS.ProcessEnv = { ...process.env };
  delete cleanEnv.GITHUB_ACTIONS;

  const scriptPath = path.join(process.cwd(), 'scripts', 'ci-local.ps1');
  const res: SpawnSyncReturns<string> = spawnSync(pwsh, ['-NoProfile', '-File', scriptPath, '-Gate0Only'], {
    cwd: process.cwd(),
    encoding: 'utf8',
    env: cleanEnv,
    timeout: PWSH_SPAWN_TIMEOUT_MS,
  });

  assert.equal(
    res.status,
    0,
    `Expected exit code 0 for -Gate0Only, got ${res.status}. Output:\n${res.stdout}\n${res.stderr}`
  );

  const stdout = res.stdout || '';
  assert.ok(stdout.includes('Gate Summary:'), 'Output must contain "Gate Summary:" header');
  assert.match(stdout, /\[gate0_workflow_contract:\s*PASS\]/);
  assert.match(stdout, /\[gate1_action_pins_and_leaks:\s*NOT-APPLICABLE\]/);
  assert.match(stdout, /\[gate2_pwsh_ast:\s*NOT-APPLICABLE\]/);
  assert.match(stdout, /\[gate3_typecheck_contrast_and_unit:\s*NOT-APPLICABLE\]/);
  assert.match(stdout, /\[gate4_prod_build_and_structural:\s*NOT-APPLICABLE\]/);
  assert.match(stdout, /\[gate5_fixture_axe_and_budgets:\s*NOT-APPLICABLE\]/);
  assert.match(stdout, /\[gate6_lints_errata_and_negative:\s*NOT-APPLICABLE\]/);
});

test('ci-local.ps1 execution: gate failure emits structured Gate Summary in catch block and exits 1', (t) => {
  const pwsh = getAvailablePwsh();
  if (!pwsh) {
    t.skip('PowerShell (pwsh/powershell) not available in runtime environment');
    return;
  }

  const cleanEnv: NodeJS.ProcessEnv = { ...process.env };
  delete cleanEnv.GITHUB_ACTIONS;

  const tmpWorkflowsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ci-local-gate0-fail-'));
  t.after(() => fs.rmSync(tmpWorkflowsDir, { recursive: true, force: true }));

  const scriptPath = path.join(process.cwd(), 'scripts', 'ci-local.ps1');
  // Pass an isolated ephemeral empty directory as WorkflowsPath, forcing Gate 0 failure
  const res: SpawnSyncReturns<string> = spawnSync(
    pwsh,
    ['-NoProfile', '-File', scriptPath, '-Gate0Only', '-WorkflowsPath', tmpWorkflowsDir],
    {
      cwd: process.cwd(),
      encoding: 'utf8',
      env: cleanEnv,
      timeout: PWSH_SPAWN_TIMEOUT_MS,
    }
  );

  assert.equal(
    res.status,
    1,
    `Expected exit code 1 for failing gate, got ${res.status}`
  );

  const stdout = res.stdout || '';
  assert.ok(stdout.includes('Gate Summary:'), 'Output must contain "Gate Summary:" header on failure');
  assert.match(stdout, /\[gate0_workflow_contract:\s*FAIL\]/);
  assert.ok(stdout.includes('CI FAILED:'), 'Output must contain "CI FAILED:" message on failure');
});

test('ci-local.ps1 execution: normalizes relative -WorkflowsPath against RootDir while preserving rooted paths', (t) => {
  const pwsh = getAvailablePwsh();
  if (!pwsh) {
    t.skip('PowerShell (pwsh/powershell) not available in runtime environment');
    return;
  }

  const cleanEnv: NodeJS.ProcessEnv = { ...process.env };
  delete cleanEnv.GITHUB_ACTIONS;

  const tmpCwd = fs.mkdtempSync(path.join(fs.realpathSync.native(os.tmpdir()), 'ci-local-rel-cwd-'));
  t.after(() => fs.rmSync(tmpCwd, { recursive: true, force: true }));

  // Create an empty decoy .github/workflows in tmpCwd so cwd-relative resolution would fail Gate 0
  fs.mkdirSync(path.join(tmpCwd, '.github', 'workflows'), { recursive: true });
  const nestedDir = path.join(tmpCwd, 'nested');
  const rootedEmptyDir = path.join(tmpCwd, 'rooted-wf');
  fs.mkdirSync(nestedDir, { recursive: true });
  fs.mkdirSync(rootedEmptyDir, { recursive: true });

  const scriptPath = path.join(process.cwd(), 'scripts', 'ci-local.ps1');
  const expectedRepoWorkflows = path.resolve(process.cwd(), '.github', 'workflows');

  // 1. Relative -WorkflowsPath from external cwd resolves against $RootDir
  const relRes: SpawnSyncReturns<string> = spawnSync(
    pwsh,
    ['-NoProfile', '-File', scriptPath, '-Gate0Only', '-WorkflowsPath', './scripts/../.github/workflows'],
    {
      cwd: tmpCwd,
      encoding: 'utf8',
      env: cleanEnv,
      timeout: PWSH_SPAWN_TIMEOUT_MS,
    }
  );
  assert.equal(
    relRes.status,
    0,
    `Expected exit code 0 for relative -WorkflowsPath, got ${relRes.status}. Output:\n${relRes.stdout}\n${relRes.stderr}`
  );
  assert.ok(
    (relRes.stdout || '').includes(expectedRepoWorkflows),
    `Expected normalized relative path '${expectedRepoWorkflows}' in stdout:\n${relRes.stdout}`
  );
  assert.match(relRes.stdout || '', /\[gate0_workflow_contract:\s*PASS\]/);

  // 2. Rooted -WorkflowsPath preserves root (does not prepend $RootDir) and normalizes segments
  const unnormalizedRooted = path.join(nestedDir, '..', 'rooted-wf');
  const rootedFailRes: SpawnSyncReturns<string> = spawnSync(
    pwsh,
    ['-NoProfile', '-File', scriptPath, '-Gate0Only', '-WorkflowsPath', unnormalizedRooted],
    {
      cwd: tmpCwd,
      encoding: 'utf8',
      env: cleanEnv,
      timeout: PWSH_SPAWN_TIMEOUT_MS,
    }
  );
  assert.equal(rootedFailRes.status, 1, 'Expected exit code 1 for empty rooted -WorkflowsPath');
  const rootedOutput = `${rootedFailRes.stdout || ''}\n${rootedFailRes.stderr || ''}`;
  assert.ok(
    rootedOutput.includes(rootedEmptyDir),
    `Expected preserved rooted path '${rootedEmptyDir}' in output:\n${rootedOutput}`
  );
  assert.match(rootedFailRes.stdout || '', /\[gate0_workflow_contract:\s*FAIL\]/);

  // 3. Rooted valid -WorkflowsPath passes Gate 0 from external cwd
  const rootedValid = path.join(process.cwd(), 'scripts', '..', '.github', 'workflows');
  const rootedPassRes: SpawnSyncReturns<string> = spawnSync(
    pwsh,
    ['-NoProfile', '-File', scriptPath, '-Gate0Only', '-WorkflowsPath', rootedValid],
    {
      cwd: tmpCwd,
      encoding: 'utf8',
      env: cleanEnv,
      timeout: PWSH_SPAWN_TIMEOUT_MS,
    }
  );
  assert.equal(
    rootedPassRes.status,
    0,
    `Expected exit code 0 for valid rooted -WorkflowsPath, got ${rootedPassRes.status}. Output:\n${rootedPassRes.stdout}\n${rootedPassRes.stderr}`
  );
  assert.ok(
    (rootedPassRes.stdout || '').includes(expectedRepoWorkflows),
    `Expected normalized rooted path '${expectedRepoWorkflows}' in stdout:\n${rootedPassRes.stdout}`
  );
});

test('picotol 1.0 status primitives: detail callouts bind [data-status] while preserving .callout-* classes', () => {
  const wordsDetail = fs.readFileSync(
    path.join(process.cwd(), 'src', 'pages', 'words', '[slug].astro'),
    'utf8'
  );
  assert.match(
    wordsDetail,
    /<aside\b[^>]*class="pt-callout callout-withdrawal"[^>]*data-status="critical"[^>]*>/
  );
  assert.match(
    wordsDetail,
    /<aside\b[^>]*class="pt-callout callout-superseded"[^>]*data-status="warning"[^>]*>/
  );
  assert.match(
    wordsDetail,
    /<aside\b[^>]*class="pt-callout callout-supersedes"[^>]*data-status="info"[^>]*>/
  );
  assert.match(
    wordsDetail,
    /<aside\b[^>]*class="pt-callout callout-errata"[^>]*data-status=\{isCorrected\(entry\) \? 'warning' : 'info'\}[^>]*>/s
  );

  const worksDetail = fs.readFileSync(
    path.join(process.cwd(), 'src', 'pages', 'works', '[slug].astro'),
    'utf8'
  );
  assert.match(
    worksDetail,
    /<aside\b[^>]*class="pt-callout callout-retired"[^>]*data-status="warning"[^>]*>/
  );
});

test('picotol 1.0 status primitives: listing pages render bracketless .pt-badge[data-status="warning"] pills', () => {
  const wordListings = [
    'src/pages/index.astro',
    'src/pages/words/index.astro',
    'src/pages/words/notes/index.astro',
    'src/pages/words/essays/index.astro',
    'src/pages/words/papers/index.astro',
  ];

  for (const relPath of wordListings) {
    const content = fs.readFileSync(path.join(process.cwd(), relPath), 'utf8');
    assert.ok(
      content.includes('<span class="pt-badge marker" data-status="warning">Superseded</span>'),
      `${relPath} must render bracketless Superseded .pt-badge pill`
    );
    assert.ok(
      content.includes('<span class="pt-badge marker" data-status="warning">Corrected</span>'),
      `${relPath} must render bracketless Corrected .pt-badge pill`
    );
    assert.ok(
      !/\[(?:Superseded|Corrected)\]/.test(content),
      `${relPath} must not retain square brackets around status markers`
    );
  }

  const worksListing = fs.readFileSync(path.join(process.cwd(), 'src/pages/works/index.astro'), 'utf8');
  assert.ok(
    worksListing.includes('<span class="pt-badge marker" data-status="warning">Retired</span>'),
    'src/pages/works/index.astro must render bracketless Retired .pt-badge pill'
  );
  assert.ok(
    !/\[Retired\]/.test(worksListing),
    'src/pages/works/index.astro must not retain square brackets around Retired marker'
  );

  const picotolCss = fs.readFileSync(
    path.join(process.cwd(), 'node_modules', '@kidthales', 'picotol', 'dist', 'picotol.css'),
    'utf8'
  );
  for (const status of ['critical', 'warning', 'info']) {
    assert.ok(
      picotolCss.includes(`[data-status="${status}"]`),
      `@kidthales/picotol CSS must define [data-status="${status}"] selector`
    );
  }
  assert.ok(
    picotolCss.includes('.pt-badge[data-status="warning"]'),
    '@kidthales/picotol CSS must define .pt-badge[data-status="warning"] selector'
  );
});
