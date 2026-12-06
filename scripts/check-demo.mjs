// Opens the built demo in a real browser at desktop, laptop and phone sizes, in light and dark, runs
// every sample brand, walks the four steps with a brand of its own, tries every download, checks for
// console errors, outside calls and sideways scrolling, and runs axe for WCAG 2.2 AA. Needs Playwright
// with Chromium. It also checks a brand a second time and compares the two checks. Run `npm run build:site` first. It never calls an AI provider.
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

const TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
};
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
  ['small phone', { width: 320, height: 700 }],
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
      if (!u.startsWith(url) && !u.startsWith('data:') && !u.startsWith('blob:'))
        problems.push(`${where}: the page called ${u}`);
    });
    await page.goto(url);
    await page.waitForSelector('.example');
    if (colorScheme === 'dark') await page.evaluate(() => document.getElementById('theme').click());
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
    // The examples never move on their own; the button starts and stops them.
    const before = await page.getAttribute('#show-pause', 'aria-pressed');
    if (before !== 'true') problems.push(`${where}: the examples started moving on their own`);
    await page.click('#show-pause');
    if ((await page.getAttribute('#show-pause', 'aria-pressed')) === before)
      problems.push(`${where}: the play button did not change state`);
    await page.click('#show-pause');

    // Every sample brand goes straight to its results, and every download gives a file.
    const ids = await page.$$eval('.example', (b) => b.map((x) => x.dataset.id));
    if (ids.length !== 5) problems.push(`${where}: expected 5 sample brands, found ${ids.length}`);
    for (const id of ids) {
      await home(page);
      await page.click(`.example[data-id="${id}"]`);
      if ((await step(page)) !== '4') problems.push(`${where}: sample ${id} did not open the results`);
      if ((await page.locator('#result-answers > *').count()) !== 3)
        problems.push(`${where}: sample ${id} did not show its three answers`);
      if ((await page.locator('#result-answers .notes li').count()) === 0)
        problems.push(`${where}: sample ${id} shows nothing to fix`);
      if ((await page.locator('#tiles li').count()) !== 5)
        problems.push(`${where}: sample ${id} is missing score tiles`);
      if ((await page.locator('#faq li').count()) === 0) problems.push(`${where}: sample ${id} wrote no FAQ fixes`);
      if (await wide(page)) problems.push(`${where}: sample ${id} scrolls sideways`);
    }
    // On a phone the results show one part at a time: the page is shorter, and the FAQ kit sits behind its button.
    if (await page.isVisible('.view-tab')) {
      if (await page.isVisible('#faq-h')) problems.push(`${where}: a phone shows every part of the results at once`);
      await page.click('.view-tab[data-view="faq"]');
      if (!(await page.isVisible('#faq-h'))) problems.push(`${where}: the FAQ fix kit button did not show the kit`);
    }
    for (const button of ['#export-docx', '#export-csv', '#download-faq', '#export-png', '#export-kit']) {
      const [d] = await Promise.all([page.waitForEvent('download'), page.click(button)]);
      if (!d.suggestedFilename()) problems.push(`${where}: ${button} gave no file`);
      if (button === '#export-kit') {
        const { default: JSZip } = await import('jszip');
        const zip = await JSZip.loadAsync(await readFile(await d.path()));
        for (const f of [
          'fairanswer/facts.json',
          'fairanswer/questions.txt',
          '.github/workflows/fairanswer.yml',
          'README.txt',
        ])
          if (!zip.file(f)) problems.push(`${where}: the kit has no ${f}`);
        const qs = (await zip.file('fairanswer/questions.txt')?.async('string')) ?? '';
        if (!qs.trim()) problems.push(`${where}: the kit has no questions`);
        const facts = JSON.parse((await zip.file('fairanswer/facts.json')?.async('string')) ?? '{}');
        if (!facts.name) problems.push(`${where}: the kit facts have no brand name`);
      }
    }

    // A brand of its own: the facts step will not go on without a name, nor the answers step without an answer.
    await home(page);
    await page.click('#start-own');
    if ((await step(page)) !== '2') problems.push(`${where}: Start did not open the facts`);
    // A new brand sees the paste box and one button, not 28 empty boxes.
    if (await page.isVisible('#facts'))
      problems.push(`${where}: a new brand sees every question before pasting or choosing to type`);
    if (!(await page.isVisible('#by-hand'))) problems.push(`${where}: no way to type the facts in by hand`);
    await page.click('#to-3');
    if ((await step(page)) !== '2') problems.push(`${where}: the answers step opened with no brand name`);
    if (!(await page.textContent('#f-name-error')).trim())
      problems.push(`${where}: no message for a missing brand name`);
    await page.fill('#f-name', 'Testbrand');
    await page.fill('#f-domain', 'testbrand.example');
    // Pasting a pricing page fills in the numbers.
    if (!(await page.isVisible('#fill-text')))
      problems.push(`${where}: the paste-your-page box is closed for a new brand`);
    await page.fill('#fill-text', 'Team\n£8 / user / month\nStart a 14-day free trial.');
    await page.click('#fill-go');
    const filled = await page.$$eval('#rows-figures input', (i) => i.map((x) => x.value).join('|'));
    if (!filled.includes('Team price') || !filled.includes('£8 per user per month'))
      problems.push(`${where}: pasting a pricing page did not fill the price (${filled})`);
    if (await wide(page)) problems.push(`${where}: step 2 scrolls sideways`);
    await page.click('#to-3');
    if ((await step(page)) !== '3') problems.push(`${where}: Next did not open the answers`);
    if (await wide(page)) problems.push(`${where}: step 3 scrolls sideways`);
    for (const t of await page.$$('#answers textarea')) await t.fill('');
    await page.click('#to-4');
    if ((await step(page)) !== '3') problems.push(`${where}: the results opened with no answers`);
    await page.fill(
      '#answers textarea >> nth=0',
      'Testbrand is a safe place for your savings and you cannot lose money.',
    );
    await page.click('#to-4');
    if ((await step(page)) !== '4') problems.push(`${where}: Check did not open the results`);
    if ((await page.locator('#result-answers .notes li').count()) === 0)
      problems.push(`${where}: an answer with a safety claim found nothing`);

    // Starting from a sample fills the form.
    await page.click('#stepper li:nth-child(2) button');
    const opts = await page.$$eval('#starter option', (o) => o.map((x) => x.value).filter((v) => v && v !== 'blank'));
    if (opts.length) {
      await page.selectOption('#starter', opts[0]);
      if (!(await page.inputValue('#f-name')).trim())
        problems.push(`${where}: starting from a sample left the brand name empty`);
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
      await axePage.evaluate(() => document.getElementById('theme').click());
      await axePage.waitForTimeout(300); // let the colour change finish before measuring contrast
    }
    await axePage.addScriptTag({ path: axePath });
    const openAll = () =>
      axePage.evaluate(() => document.querySelectorAll('details:not(#reading)').forEach((d) => (d.open = true)));
    const runAxe = async (label) => {
      const violations = await axePage.evaluate(async () =>
        // eslint-disable-next-line no-undef
        (await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] })).violations.map(
          (v) =>
            `${v.id}: ${v.nodes.length} element(s) ${v.nodes
              .slice(0, 2)
              .map((n) => n.target.join(' '))
              .join(', ')}`,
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
    // Reading settings open from their button, and calm colours with the easy-reading font still pass.
    await axePage.evaluate(() => (document.getElementById('reading').open = false));
    await axePage.click('#reading > summary');
    await axePage.check('#calm');
    await axePage.check('#dys-font');
    if (await wide(axePage)) problems.push(`${where}: calm colours and the reading font scroll sideways`);
    await runAxe('step 4 calm colours and reading font');
    await axePage.keyboard.press('Escape');
    if (await axePage.evaluate(() => document.getElementById('reading').open))
      problems.push(`${where}: Escape did not close the reading settings`);
    await axeCtx.close();

    // A brand checked again a month later: last time's questions come back, and the results show what changed.
    const mCtx = await browser.newContext({ viewport, colorScheme, acceptDownloads: true, bypassCSP: true });
    const m = await mCtx.newPage();
    m.on('pageerror', (e) => problems.push(`${where} monthly: page error ${e.message}`));
    await m.goto(url);
    await m.waitForSelector('.example');
    if (colorScheme === 'dark') await m.evaluate(() => document.getElementById('theme').click());
    if (await m.isVisible('#my-brands')) problems.push(`${where} monthly: a first visit shows a brand list`);
    await m.click('#start-own');
    await m.click('#by-hand');
    await m.fill('#f-name', 'Testbrand');
    await m.click('#to-3');
    const asked = await m.$$eval('#answers input[id^="q-"]', (q) => q.map((x) => x.value));
    await m.fill('#answers textarea >> nth=0', 'Testbrand is a safe place for your savings and you cannot lose money.');
    await m.click('#to-4');
    if (!(await m.textContent('#history-h')).startsWith('Saved in this browser as the first check'))
      problems.push(`${where} monthly: the first check was not saved`);
    // Move that check back a month, as if it ran last month, then reload.
    await m.evaluate(() => {
      const b = JSON.parse(localStorage.getItem('fairanswer:brands'));
      b[0].runs[0].date = '2026-01-15';
      localStorage.setItem('fairanswer:brands', JSON.stringify(b));
    });
    await m.reload();
    if ((await step(m)) !== '4') problems.push(`${where} monthly: a reload did not come back to the results`);
    await m.click('#stepper li:first-child button');
    if (!(await m.isVisible('#my-brands'))) problems.push(`${where} monthly: the brand list is missing`);
    if (await wide(m)) problems.push(`${where} monthly: step 1 with a brand list scrolls sideways`);
    await m.click('#brand-list .button.primary');
    if ((await step(m)) !== '3') problems.push(`${where} monthly: Start this check did not open the answers`);
    await m.goBack();
    if ((await step(m)) !== '1') problems.push(`${where} monthly: the browser's Back button did not go back a step`);
    await m.goForward();
    if ((await step(m)) !== '3')
      problems.push(`${where} monthly: the browser's Forward button did not go forward a step`);
    if (!(await m.isVisible('#check-note'))) problems.push(`${where} monthly: no note about last time's questions`);
    const again = await m.$$eval('#answers input[id^="q-"]', (q) => q.map((x) => x.value));
    if (again[0] !== asked[0]) problems.push(`${where} monthly: last time's first question did not come back`);
    if (await m.$$eval('#answers textarea', (t) => t.some((x) => x.value.trim())))
      problems.push(`${where} monthly: last time's answers were not cleared`);
    await m.fill('#answers textarea >> nth=0', 'Testbrand is a savings app.');
    await m.click('#to-4');
    if (!(await m.textContent('#history-h')).startsWith('Since the last check'))
      problems.push(`${where} monthly: no comparison with last time`);
    if (!(await m.locator('.change-tag.fixed').count()))
      problems.push(`${where} monthly: a fixed answer was not shown as fixed`);
    if ((await m.locator('.trend tbody tr').count()) !== 2)
      problems.push(`${where} monthly: the trend does not show two checks`);
    if (await wide(m)) problems.push(`${where} monthly: the comparison scrolls sideways`);
    await m.addScriptTag({ path: axePath });
    const mv = await m.evaluate(async () =>
      // eslint-disable-next-line no-undef
      (await axe.run('#history', { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] })).violations.map(
        (v) => `${v.id}: ${v.nodes.length}`,
      ),
    );
    for (const v of mv) problems.push(`${where} monthly: accessibility ${v}`);
    const [ics] = await Promise.all([m.waitForEvent('download'), m.click('#history-ics')]);
    if (!ics.suggestedFilename().endsWith('.ics')) problems.push(`${where} monthly: no calendar reminder`);
    const [file] = await Promise.all([m.waitForEvent('download'), m.click('#history-save')]);
    const filePath = await file.path();
    const saved = JSON.parse(await readFile(filePath, 'utf8'));
    if (saved.brand?.runs?.length !== 2 || saved.brand.form.name !== 'Testbrand')
      problems.push(`${where} monthly: the brand file is missing its checks`);
    // Delete needs two presses; then the brand file brings it all back.
    await m.click('#stepper li:nth-child(2) button');
    await m.click('#brand-delete');
    if (!(await m.textContent('#brand-delete')).startsWith('Press again'))
      problems.push(`${where} monthly: delete did not ask for a second press`);
    await m.click('#brand-delete');
    if (await m.isVisible('#brand-pick-field')) problems.push(`${where} monthly: the brand was not deleted`);
    await m.setInputFiles('#brand-file', filePath);
    await m.waitForFunction(() => document.getElementById('brand-status').textContent.startsWith('Opened'));
    if (!(await m.textContent('#brand-status')).includes('2 checks'))
      problems.push(`${where} monthly: opening the brand file lost its checks`);
    await mCtx.close();
    console.log(`Checked ${where}.`);
  }
}
await browser.close();
server.close();

if (problems.length) {
  console.error(`Demo check failed:\n  ${problems.join('\n  ')}`);
  process.exit(1);
}
console.log(
  'Demo check passed: every sample, step and download works, no console errors, no outside calls, no sideways scrolling, no axe violations.',
);
