'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const { weekSeconds } = require('./weekly-bosses-model');

const site = process.env.AUDIT_DIST === '1' ? path.join(__dirname, 'dist') : __dirname;
const origin = 'http://localhost:7331';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json' };

async function run() {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const rollover = 2968 * weekSeconds * 1000;
    await page.clock.setFixedTime(new Date(rollover - 1));
    const errors = [];
    const missing = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) return route.abort();
      if (url.pathname.startsWith('/__')) return route.fulfill({ json: {} });
      const file = path.resolve(site, url.pathname === '/' ? 'index.html' : '.' + decodeURIComponent(url.pathname));
      if (file.startsWith(site + path.sep) && fs.existsSync(file) && fs.statSync(file).isFile()) {
        return route.fulfill({ path: file, contentType: types[path.extname(file)] });
      }
      missing.push(url.pathname);
      return route.fulfill({ status: 404, body: '' });
    });

    await page.goto(`${origin}/#/weeklyBosses`);
    await page.getByText('Import a save for fight progress, trophy balance, and theme ownership.').waitFor();
    assert.equal(await page.locator('#navWeeklyBosses').getAttribute('aria-current'), 'page');
    assert.deepEqual(await page.locator('.wb-grid').evaluateAll(grids => grids.map(grid => grid.children.length)), [15, 4]);

    await page.locator('#navHome').click();
    const options = [];
    Object.assign(options, { 185: 0, 186: 99, 187: 2, 188: 50, 189: 4, 190: 0, 191: 2967 });
    const data = { Research: '[]', OptLacc: JSON.stringify(options), TimeAway: JSON.stringify({ GlobalTime: 2967.1 * weekSeconds }), Lv0_0: JSON.stringify(Array(21).fill(100)), WeeklyBoss: '{}' };
    await page.evaluate(() => window.addEventListener('idleon:import-finished', () => { window.weeklyBossFixtureImported = true; }, { once: true }));
    await page.locator('#fileInput').setInputFiles({ name: 'weekly-bosses.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(data)) });
    await page.waitForFunction(() => window.weeklyBossFixtureImported);
    await page.evaluate(() => window.dispatchEvent(new CustomEvent('idleon:navigate', { detail: 'weeklyBosses' })));

    const active = page.locator('.wb-active');
    await active.waitFor();
    assert.match(await active.innerText(), /Turn 1 · Active/);
    assert.equal(await page.locator('.wb-summary dd').first().innerText(), '50');
    assert.match(await page.locator('.wb-summary').innerText(), /Current damage\s+99/);
    assert((await page.locator('.wb-grid').first().locator('strong').allTextContents()).every(Boolean));
    const rotation = page.locator('#wbRotation');
    assert.equal(await rotation.locator('option').count(), 4);
    await rotation.selectOption('1');
    assert.equal(await active.count(), 0);
    assert.match(await page.locator('.wb-summary').innerText(), /Starting boss HP/);
    await rotation.selectOption('0');

    const popup = page.locator('.wb-popup:popover-open');
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 900 });
      const grid = page.locator('.wb-grid').first();
      const closedHeight = await grid.evaluate(element => element.offsetHeight);
      await active.click();
      assert.equal(await popup.locator('li').count(), 3);
      assert.match(await popup.innerText(), /Chopping level\s+100/);
      assert.equal(await grid.evaluate(element => element.offsetHeight), closedHeight);
      assert.equal(await popup.evaluate(element => {
        const bounds = element.getBoundingClientRect();
        return bounds.left >= 0 && bounds.top >= 0 && innerWidth - bounds.right <= 17 && innerHeight - bounds.bottom <= 17;
      }), true);
      assert.equal(await popup.evaluate(element => getComputedStyle(element).backgroundColor), 'rgb(32, 21, 43)');
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      if (process.env.WEEKLY_BOSSES_SCREENSHOTS === '1') await page.screenshot({ path: path.join(__dirname, '..', 'audit', `weekly-bosses-${width}.png`) });
      await page.keyboard.press('Escape');
      await popup.waitFor({ state: 'hidden' });
      await page.locator('.wb-grid').last().getByRole('button').first().click();
      assert.match(await popup.innerText(), /trophies/i);
      await popup.getByRole('button', { name: 'Close reward details' }).click();
      await popup.waitFor({ state: 'hidden' });
      await active.click();
      await page.mouse.click(3, 3);
      await popup.waitFor({ state: 'hidden' });
    }
    await page.clock.setFixedTime(new Date(rollover));
    await page.evaluate(() => {
      window.dispatchEvent(new CustomEvent('idleon:navigate', { detail: 'home' }));
      window.dispatchEvent(new CustomEvent('idleon:navigate', { detail: 'weeklyBosses' }));
    });
    await active.waitFor();
    assert.equal(await rotation.locator('option').count(), 5);
    assert.equal(await rotation.locator('option').nth(1).innerText(), 'Current week');
    assert.match(await page.locator('.wb-summary').innerText(), /Current damage\s+99/);
    await rotation.selectOption('1');
    const startDate = await page.evaluate(time => new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).format(time), rollover);
    assert.equal(await page.locator('.wb-heading p').innerText(), `Week starting ${startDate}`);
    assert.equal(await active.count(), 0);
    assert.deepEqual(errors, []);
    assert.deepEqual(missing, []);
    console.log('Weekly Boss browser: preview, save import, rollover, and desktop/mobile popovers pass.');
  } finally {
    await browser.close();
  }
}

run().catch(error => {
  console.error(error.message.split('Call log:')[0]);
  process.exitCode = 1;
});
