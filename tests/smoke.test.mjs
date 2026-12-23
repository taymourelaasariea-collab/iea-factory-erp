// Opens every app page in a real browser with all outside network blocked, logs in,
// presses buttons across the screens and fails on any script error or missing file.
// Needs Chrome or Chromium: set CHROME_PATH if it is not found automatically.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import puppeteer from 'puppeteer-core';
import { startServer } from '../scripts/serve.mjs';

const CHROME = [
  process.env.CHROME_PATH, '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
].find((p) => p && existsSync(p));

const PAGES = [
  { path: '/', width: 390, clicks: 0 },
  { path: '/mixer/', width: 390, pin: '12345', clicks: 200 },
  { path: '/mixer/dashboard/', width: 1440, clicks: 0 },
  { path: '/gate/', width: 390, pin: '45678', clicks: 200 },
  { path: '/gate/?nightShift=true', width: 390, pin: '56789', clicks: 50 },
  { path: '/attendance/', width: 390, clicks: 200 },
  { path: '/attendance/manager/', width: 390, clicks: 100 },
  { path: '/production-manager/', width: 390, pin: '22222', clicks: 200 },
];

const pause = (ms) => new Promise((r) => setTimeout(r, ms));
let server, browser, origin;

before(async () => {
  assert.ok(CHROME, 'Chrome not found. Set CHROME_PATH.');
  server = await startServer();
  origin = `http://localhost:${server.address().port}`;
  browser = await puppeteer.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
});
after(async () => { await browser?.close(); server?.close(); });

for (const spec of PAGES) {
  test(spec.path, async () => {
    const page = await browser.newPage();
    const problems = [];
    await page.setViewport({ width: spec.width, height: 844 });
    await page.setRequestInterception(true);
    page.on('request', (r) => {
      if (r.url().startsWith(origin) || r.url().startsWith('data:')) return r.continue();
      problems.push(`outside request: ${r.url()}`);
      return r.abort();
    });
    page.on('response', (r) => { if (r.status() >= 400 && !r.url().endsWith('favicon.ico')) problems.push(`${r.status()} ${r.url()}`); });
    page.on('pageerror', (e) => problems.push(String(e)));

    await page.goto(origin + spec.path, { waitUntil: 'load' });
    await pause(300);

    if (spec.pin) {
      const before = await page.evaluate(() => document.body.innerText);
      for (const digit of spec.pin) {
        await page.evaluate((d) => [...document.querySelectorAll('button')].find((b) => b.innerText.trim() === d).click(), digit);
        await pause(50);
      }
      await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => /^(دخول|ادخل)/.test(b.innerText.trim()))?.click());
      await pause(300);
      assert.notEqual(await page.evaluate(() => document.body.innerText), before, 'login did not change the screen');
    }

    for (let i = 0; i < spec.clicks; i++) {
      await page.evaluate((n) => {
        const buttons = [...document.querySelectorAll('button')].filter((b) => !/خروج/.test(b.innerText));
        buttons[(n * 7) % buttons.length]?.click();
      }, i);
      await pause(10);
    }

    const state = await page.evaluate(() => ({
      text: document.body.innerText.length,
      holes: /\{\{/.test(document.getElementById('root')?.innerHTML ?? ''),
      font: document.fonts.check("16px 'IBM Plex Sans Arabic'"),
    }));
    assert.deepEqual(problems, []);
    assert.ok(state.text > 100, 'page is empty');
    assert.equal(state.holes, false, 'unfilled template holes');
    assert.ok(state.font, 'font not loaded');
    await page.close();
  });
}
