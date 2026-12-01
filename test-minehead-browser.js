'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const directory = process.env.AUDIT_DIST === '1' ? path.join(__dirname, 'dist') : __dirname;
const origin = 'http://localhost:7331';
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png' };

async function run() {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
    page.setDefaultTimeout(15000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) return route.abort();
      if (url.pathname.startsWith('/__')) return route.fulfill({ json: {} });
      const file = path.resolve(directory, url.pathname === '/' ? 'index.html' : '.' + decodeURIComponent(url.pathname));
      if (file.startsWith(directory + path.sep) && fs.existsSync(file) && fs.statSync(file).isFile()) {
        return route.fulfill({ path: file, contentType: types[path.extname(file)] });
      }
      return route.fulfill({ status: 404, body: '' });
    });
    const navigate = view => page.evaluate(detail => window.dispatchEvent(new CustomEvent('idleon:navigate', { detail })), view);

    await page.goto(`${origin}/#/minehead`);
    await page.getByRole('heading', { name: 'Minehead', exact: true, level: 2 }).waitFor();
    assert.equal(await page.locator('.mine-upgrade-card').count(), 30);
    assert.match(await page.locator('.mine-progress-status').innerText(), /Load a save to see progress and adjusted costs/);

    await page.locator('#navHome').click();
    await page.evaluate(() => {
      window.addEventListener('idleon:import-finished', () => { window.mineheadFixtureImported = true; }, { once: true });
    });
    await page.locator('#fileInput').setInputFiles(path.join(__dirname, '..', 'example json.txt'));
    await page.waitForFunction(() => window.mineheadFixtureImported === true);
    await navigate('minehead');
    await page.locator('.mine-progress-status').waitFor({ state: 'detached' });
    const notesToggle = page.locator('#quickNotesToggle[aria-expanded="true"]');
    if (await notesToggle.isVisible()) await notesToggle.click();
    const upgrades = page.locator('.mine-upgrade-grid');
    assert.equal(await upgrades.locator('button').count(), 30);
    await page.getByLabel('Show upgrades').selectOption('Locked');
    assert((await upgrades.locator('button').count()) > 0);
    assert.match(await upgrades.locator('button').first().innerText(), /Locked/);
    await page.getByLabel('Show upgrades').selectOption('All');

    const popup = page.locator('.mine-progress-popup:popover-open');
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 900 });
      const height = await upgrades.evaluate(element => element.offsetHeight);
      await upgrades.locator('button').first().click();
      await popup.waitFor();
      assert.match(await popup.innerText(), /Research level needed/);
      assert.equal(await upgrades.evaluate(element => element.offsetHeight), height);
      assert.equal(await popup.evaluate(element => {
        const bounds = element.getBoundingClientRect();
        return bounds.left >= 0 && bounds.top >= 0 && innerWidth - bounds.right <= 20 && innerHeight - bounds.bottom <= 20;
      }), true);
      assert.equal(await popup.evaluate(element => getComputedStyle(element).backgroundColor), 'rgb(32, 21, 43)');
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      if (process.env.MINEHEAD_SCREENSHOTS === '1') {
        await page.screenshot({ path: path.join(__dirname, '..', 'audit', `minehead-${width}.png`) });
      }
      await page.keyboard.press('Escape');
      await popup.waitFor({ state: 'detached' });
      await upgrades.locator('button').first().click();
      await popup.getByRole('button', { name: 'Close details' }).click();
      await popup.waitFor({ state: 'detached' });
      await upgrades.locator('button').first().click();
      await page.mouse.click(3, 3);
      await popup.waitFor({ state: 'detached' });
    }

    await page.getByRole('button', { name: 'Bosses', exact: true }).click();
    assert.equal(await page.locator('.mine-boss-card').count(), 32);
    assert.match(await page.locator('.mine-boss-card.current').innerText(), /Depth charges/);
    assert.match(await page.locator('.mine-boss-card').last().innerText(), /Health/);

    await page.getByRole('button', { name: 'Overview', exact: true }).click();
    assert.match(await page.locator('.mine-progress-stats').innerText(), /Board size\s+[0-9]+ × [0-9]+/);
    await page.getByRole('button', { name: 'Mine Currency sources', exact: true }).click();
    assert.match(await popup.innerText(), /Base per hour/);
    await page.keyboard.press('Escape');
    await popup.waitFor({ state: 'detached' });

    await navigate('glimbo');
    await page.getByRole('heading', { name: 'Glimbo’s Swap Meet' }).waitFor();
    await page.locator('.mine-progress-status').waitFor({ state: 'detached' });
    assert.equal(await page.locator('.mine-trade-card').count(), 22);
    assert.match(await page.locator('.mine-trade-card').first().innerText(), /Vault level cap\s+[\d,]+ → [\d,]+/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    assert.deepEqual(errors, []);
    console.log('Minehead and Glimbo routes, saved progress, and desktop/mobile details passed.');
  } finally {
    await browser.close();
  }
}

run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
