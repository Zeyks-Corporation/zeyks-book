#!/usr/bin/env node
/**
 * The built site in a real browser: every public page on a phone and a desktop,
 * every demo section, and what a visitor sees when a file does not arrive.
 *
 *   npm run test:site
 *
 * It builds into a temporary folder and serves it by the rules in vercel.json,
 * so a wrong address or a missing file is answered as it is on the live site.
 */

import { createServer } from 'node:http';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { build } from 'vite';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = mkdtempSync(path.join(tmpdir(), 'zeyks-site-'));
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.xml': 'application/xml', '.txt': 'text/plain',
};
const rules = JSON.parse(readFileSync(path.join(root, 'vercel.json'), 'utf8')).routes.filter((rule) => rule.src && !rule.continue);

const server = createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost').pathname;
  const send = (file, status = 200) => {
    res.writeHead(status, { 'Content-Type': TYPES[path.extname(file)] ?? 'application/octet-stream' });
    res.end(readFileSync(file));
  };
  const file = path.join(dist, url === '/' ? 'index.html' : url);
  if (file.startsWith(dist) && existsSync(file) && statSync(file).isFile()) return send(file);
  const rule = rules.find(({ src }) => new RegExp(`^${src}$`, 'u').test(url));
  if (rule?.dest?.endsWith('.html')) return send(path.join(dist, rule.dest), rule.status);
  res.writeHead(503, { 'Content-Type': 'application/json' });
  return res.end('{"error":"There is no API in this test."}');
});

let passed = 0;
const failures = [];
async function check(name, body) {
  try {
    await body();
    passed += 1;
  } catch (error) {
    failures.push(name);
    console.log(`FAIL  ${name}\n      ${String(error?.message ?? error).split('\n')[0]}`);
  }
}
const expect = (ok, message) => { if (!ok) throw new Error(message); };

let browser;
try {
  await build({ root, logLevel: 'error', build: { outDir: dist, emptyOutDir: true } });
  await new Promise((resolve) => server.listen(0, resolve));
  const base = `http://localhost:${server.address().port}`;
  browser = await chromium.launch();

  const open = async ({ width = 1280, height = 850, serviceWorkers = 'block' } = {}) => {
    const context = await browser.newContext({ viewport: { width, height }, serviceWorkers });
    const page = await context.newPage();
    page.errors = [];
    page.on('pageerror', (error) => page.errors.push(error.message));
    return page;
  };
  const gone = (route) => route.fulfill({ status: 404, contentType: 'text/html', body: 'gone' });

  const paths = [...readFileSync(path.join(dist, 'sitemap.xml'), 'utf8').matchAll(/<loc>https:\/\/www\.zeyksbook\.app([^<]*)<\/loc>/gu)]
    .map((match) => match[1] || '/').concat('/signin', '/nothing-here');

  const everyPage = (width, height) => async () => {
    const page = await open({ width, height });
    for (const url of paths) {
      await check(`${url} at ${width}px`, async () => {
        page.errors.length = 0;
        const response = await page.goto(base + url);
        expect(response.status() === (url === '/nothing-here' ? 404 : 200), `answered ${response.status()}`);
        await page.locator('.seo-fallback').waitFor({ state: 'detached', timeout: 10_000 });
        await page.waitForTimeout(250);
        expect(await page.locator('h1').first().isVisible() || url === '/demo', 'no heading');
        const extra = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        expect(extra <= 0, `${extra}px wider than the screen`);
        expect(page.errors.length === 0, page.errors[0]);
      });
    }
  };

  const demoSections = () => check('every demo section shows something', async () => {
    const page = await open();
    await page.goto(`${base}/demo`);
    const menu = page.locator('aside, nav');
    await menu.getByRole('button', { name: /^Sales/ }).first().waitFor();
    for (const name of ['Sales', 'Purchases', 'Inventory', 'Premium tools', 'Expenses', 'Payments', 'Reports', 'Settings', 'Dashboard']) {
      await menu.getByRole('button', { name: new RegExp(`^${name}`) }).first().click();
      await page.waitForFunction(() => {
        const text = document.querySelector('main').innerText.trim();
        return text.length > 60 && !/^Loading/u.test(text);
      }, null, { timeout: 8_000 }).catch(() => { throw new Error(`${name} is empty`); });
    }
    expect(page.errors.length === 0, page.errors[0]);
  });

  const savesOnce = (section, button, party, save) => () => check(`a ${party.toLowerCase()} bill is saved in the demo, once`, async () => {
    const page = await open();
    await page.goto(`${base}/demo`);
    await page.getByRole('button', { name: new RegExp(`^${section}`) }).first().click();
    await page.getByRole('button', { name: button }).click();
    const form = page.getByRole('dialog');
    await form.getByLabel(party).fill('Browser Test Party');
    await form.getByLabel('Item 1 description').fill('Rice');
    await form.getByLabel('Item 1 unit price').fill('1000');
    await form.getByRole('button', { name: save }).dblclick();
    await form.waitFor({ state: 'detached', timeout: 8_000 });
    await page.waitForTimeout(400);
    const found = await page.locator('main').getByText('Browser Test Party').count();
    expect(found === 1, `it is listed ${found} times`);
    expect(page.errors.length === 0, page.errors[0]);
  });

  const lostOnce = () => check('a download that fails once is tried again', async () => {
    const page = await open();
    let tries = 0;
    await page.route(/assets\/DemoPage.*\.js/u, (route) => { tries += 1; return tries === 1 ? route.abort() : route.continue(); });
    await page.goto(`${base}/demo`);
    await page.getByText('Sample Shop').first().waitFor({ timeout: 10_000 });
  });

  const newVersion = () => check('a page opened before a release loads the new version', async () => {
    const page = await open();
    await page.goto(base);
    await page.getByRole('link', { name: 'Demo', exact: true }).first().waitFor();
    // The old file is gone until the page is loaded again.
    let reloaded = false;
    page.on('request', (request) => { if (request.isNavigationRequest()) reloaded = true; });
    await page.route(/assets\/DemoPage.*\.js/u, (route) => (reloaded ? route.continue() : gone(route)));
    await page.getByRole('link', { name: 'Demo', exact: true }).first().click();
    await page.getByText('Sample Shop').first().waitFor({ timeout: 12_000 });
    expect(reloaded, 'it should have loaded the page again');
  });

  const goneForGood = () => check('a file that never arrives gives a message, not a blank page or a loop', async () => {
    const page = await open();
    let loads = 0;
    page.on('request', (request) => { if (request.isNavigationRequest()) loads += 1; });
    await page.route(/assets\/DemoPage.*\.js/u, gone);
    await page.goto(`${base}/demo`);
    await page.getByRole('button', { name: 'Load again' }).waitFor({ timeout: 15_000 });
    await page.waitForTimeout(1_500);
    expect(loads === 2, `loaded ${loads} times`);
  });

  const homeSurvives = () => check('the home page stays when one of its sections is missing', async () => {
    const page = await open();
    await page.route(/assets\/ComparisonSection.*\.js/u, gone);
    await page.goto(base);
    await page.waitForTimeout(5_000);
    expect(await page.getByRole('heading', { name: 'Suited for' }).count() === 1, 'the rest of the page is gone');
  });

  const badCopy = () => check('a wrong file saved by the old worker is thrown away', async () => {
    const page = await open({ serviceWorkers: 'allow' });
    // A plain file, so the old copy is in place before the new worker first runs.
    await page.goto(`${base}/robots.txt`);
    await page.evaluate(async () => {
      const script = /\/assets\/index-[^"]+\.js/u.exec(await (await fetch('/')).text())[0];
      const old = await caches.open('zeyks-assets-v1');
      await old.put(script, new Response('<!doctype html>', { headers: { 'Content-Type': 'text/html' } }));
    });
    await page.goto(base);
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
    await page.waitForTimeout(1_000);
    await page.reload();
    await page.getByRole('link', { name: 'Demo', exact: true }).first().waitFor({ timeout: 8_000 });
    const left = await page.evaluate(() => caches.keys());
    expect(!left.includes('zeyks-assets-v1'), 'the old copies are still there');
  });

  await Promise.all([
    everyPage(1280, 850)(), everyPage(360, 780)(), demoSections(),
    savesOnce('Sales', 'Record a sale', 'Customer', 'Save sale')(),
    savesOnce('Purchases', 'Record a purchase', 'Supplier', 'Save purchase')(),
    lostOnce(), newVersion(), goneForGood(), homeSurvives(), badCopy(),
  ]);
} finally {
  await browser?.close();
  server.close();
  rmSync(dist, { recursive: true, force: true });
}

console.log(`\n${passed} passed, ${failures.length} failed`);
process.exit(failures.length === 0 ? 0 : 1);
