// Opens the built demo in a real browser at desktop, laptop and phone sizes, in light and dark, runs
// every sample brand, walks the four steps with a brand of its own, tries every download, checks for
// console errors, outside calls and sideways scrolling, and runs axe for WCAG 2.2 AA. Needs Playwright
// with Chromium. Run `npm run build:site` first. It never calls an AI provider.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { extname, join, normalize, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const siteDir = join(root, 'site', 'build');
const axePath = require.resolve('axe-core/axe.min.js');
let chromium;
try {
  ({ chromium } = require('playwright'));
} catch {
  console.error('Playwright is not installed. Install it with: npm i -D playwright && npx playwright install chromium');
  process.exit(2);
}

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };
const server = createServer(async (req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '');
  try {
    const file = join(siteDir, path === '/' || path === '\\' ? 'index.html' : path);
    if (!file.startsWith(siteDir)) throw new Error('outside the site');
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' }).end(body);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/`;

const problems = [];
const browser = await chromium.launch();
const wide = (page) => page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
const step = (page) => page.$eval('section.step:not([hidden])', (s) => s.dataset.step);
const home = async (page) => {
  if (await page.isVisible('#stepper li:first-child button')) await page.click('#stepper li:first-child button');
};

const SIZES = [
  ['desktop', { width: 1280, height: 900 }],
  ['laptop', { width: 900, height: 800 }],
  ['phone', { width: 390, height: 844 }],
];
for (const [name, viewport] of SIZES) {
  for (const colorScheme of ['light', 'dark']) {
    const ctx = await browser.newContext({ viewport, colorScheme, acceptDownloads: true });
    const page = await ctx.newPage();
    const where = `${name} ${colorScheme}`;
    page.on('console', (m) => m.type() === 'error' && problems.push(`${where}: console error ${m.text()}`));
    page.on('pageerror', (e) => problems.push(`${where}: page error ${e.message}`));
    page.on('request', (r) => {
      const u = r.url();
      if (!u.startsWith(url) && !u.startsWith('data:') && !u.startsWith('blob:')) problems.push(`${where}: the page called ${u}`);
    });
    await page.goto(url);
    await page.waitForSelector('.example');
    if (colorScheme === 'dark') await page.click('#theme');
    if (await wide(page)) problems.push(`${where}: step 1 scrolls sideways`);

    // The rotating showcase: every tab shows a marked answer with notes, and pause stops the rotation.
    const tabs = await page.$$('#show-tabs [role=tab]');
    if (tabs.length !== 5) problems.push(`${where}: expected 5 showcase tabs, found ${tabs.length}`);
    for (let i = 0; i < tabs.length; i++) {
      await page.click(`#show-tab-${i}`);
      const marks = await page.$$eval('#show-doc mark', (m) => m.length);
      const notes = await page.$$eval('#show-notes li', (n) => n.length);
      if (!marks || !notes) problems.push(`${where}: showcase tab ${i + 1} shows no marked problems`);
      if (await wide(page)) problems.push(`${where}: showcase tab ${i + 1} scrolls sideways`);
    }
    // The examples play on wider screens and wait for a tap on a phone; the button switches between the two.
    const before = await page.getAttribute('#show-pause', 'aria-pressed');
    if (before !== (name === 'phone' ? 'true' : 'false')) problems.push(`${where}: the examples started in the wrong play state (${before})`);
    await page.click('#show-pause');
    if ((await page.getAttribute('#show-pause', 'aria-pressed')) === before) problems.push(`${where}: the play button did not change state`);
    await page.click('#show-pause');

    // Every sample brand goes straight to its results, and every download gives a file.
    const ids = await page.$$eval('.example', (b) => b.map((x) => x.dataset.id));
    if (ids.length !== 5) problems.push(`${where}: expected 5 sample brands, found ${ids.length}`);
    for (const id of ids) {
      await home(page);
      await page.click(`.example[data-id="${id}"]`);
      if ((await step(page)) !== '4') problems.push(`${where}: sample ${id} did not open the results`);
      if ((await page.locator('#result-answers > *').count()) !== 3) problems.push(`${where}: sample ${id} did not show its three answers`);
      if ((await page.locator('#result-answers .notes li').count()) === 0) problems.push(`${where}: sample ${id} shows nothing to fix`);
      if ((await page.locator('#tiles li').count()) !== 5) problems.push(`${where}: sample ${id} is missing score tiles`);
      if ((await page.locator('#faq li').count()) === 0) problems.push(`${where}: sample ${id} wrote no FAQ fixes`);
      if (await wide(page)) problems.push(`${where}: sample ${id} scrolls sideways`);
    }
    for (const button of ['#export-docx', '#export-csv', '#download-faq']) {
      const [d] = await Promise.all([page.waitForEvent('download'), page.click(button)]);
      if (!d.suggestedFilename()) problems.push(`${where}: ${button} gave no file`);
    }

    // A brand of its own: the facts step will not go on without a name, nor the answers step without an answer.
    await home(page);
    await page.click('#start-own');
    if ((await step(page)) !== '2') problems.push(`${where}: Start did not open the facts`);
    await page.fill('#f-name', '');
    await page.click('#to-3');
    if ((await step(page)) !== '2') problems.push(`${where}: the answers step opened with no brand name`);
    if (!(await page.textContent('#f-name-error')).trim()) problems.push(`${where}: no message for a missing brand name`);
    await page.fill('#f-name', 'Testbrand');
    await page.fill('#f-domain', 'testbrand.example');
    if (await wide(page)) problems.push(`${where}: step 2 scrolls sideways`);
    await page.click('#to-3');
    if ((await step(page)) !== '3') problems.push(`${where}: Next did not open the answers`);
    if (await wide(page)) problems.push(`${where}: step 3 scrolls sideways`);
    for (const t of await page.$$('#answers textarea')) await t.fill('');
    await page.click('#to-4');
    if ((await step(page)) !== '3') problems.push(`${where}: the results opened with no answers`);
    await page.fill('#answers textarea >> nth=0', 'Testbrand is a safe place for your savings and you cannot lose money.');
    await page.click('#to-4');
    if ((await step(page)) !== '4') problems.push(`${where}: Check did not open the results`);
    if ((await page.locator('#result-answers .notes li').count()) === 0) problems.push(`${where}: an answer with a safety claim found nothing`);

    // Starting from a sample fills the form.
    await page.click('#stepper li:nth-child(2) button');
    const opts = await page.$$eval('#starter option', (o) => o.map((x) => x.value).filter((v) => v && v !== 'blank'));
    if (opts.length) {
      await page.selectOption('#starter', opts[0]);
      if (!(await page.inputValue('#f-name')).trim()) problems.push(`${where}: starting from a sample left the brand name empty`);
    } else problems.push(`${where}: no samples to start from`);

    // Larger text must not break the layout.
    await page.click('#comfort');
    for (const n of ['1', '2', '3', '4']) {
      await page.click(`#stepper li:nth-child(${n}) button`);
      if (await wide(page)) problems.push(`${where}: step ${n} scrolls sideways with larger text`);
    }
    await ctx.close();

    // axe needs to inject a script, which the page's own security policy rightly blocks.
    const axeCtx = await browser.newContext({ viewport, colorScheme, bypassCSP: true });
    const axePage = await axeCtx.newPage();
    await axePage.goto(url);
    await axePage.waitForSelector('.example');
    if (colorScheme === 'dark') {
      await axePage.click('#theme');
      await axePage.waitForTimeout(300); // let the colour change finish before measuring contrast
    }
    await axePage.addScriptTag({ path: axePath });
    const openAll = () => axePage.evaluate(() => document.querySelectorAll('details').forEach((d) => (d.open = true)));
    const runAxe = async (label) => {
      const violations = await axePage.evaluate(async () =>
        // eslint-disable-next-line no-undef
        (await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] })).violations.map(
          (v) => `${v.id}: ${v.nodes.length} element(s) ${v.nodes.slice(0, 2).map((n) => n.target.join(' ')).join(', ')}`,
        ),
      );
      for (const v of violations) problems.push(`${where} ${label}: accessibility ${v}`);
    };
    // Pause the rotating examples so contrast is measured at rest.
    if ((await axePage.getAttribute('#show-pause', 'aria-pressed')) !== 'true') await axePage.click('#show-pause');
    await axePage.waitForTimeout(500);
    await runAxe('step 1');
    const firstId = await axePage.$eval('.example', (b) => b.dataset.id);
    await axePage.click(`.example[data-id="${firstId}"]`);
    await openAll();
    await runAxe('step 4');
    await axePage.click('#stepper li:nth-child(2) button');
    await openAll();
    await runAxe('step 2');
    await axePage.click('#to-3');
    await openAll();
    await runAxe('step 3');
    await axePage.click('#comfort');
    await axePage.click('#stepper li:nth-child(4) button');
    await openAll();
    await runAxe('step 4 larger text');
    await axeCtx.close();
    console.log(`Checked ${where}.`);
  }
}
await browser.close();
server.close();

if (problems.length) {
  console.error(`Demo check failed:\n  ${problems.join('\n  ')}`);
  process.exit(1);
}
console.log('Demo check passed: every sample, step and download works, no console errors, no outside calls, no sideways scrolling, no axe violations.');
