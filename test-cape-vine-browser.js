'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const site = process.env.AUDIT_DIST === '1' ? path.join(__dirname, 'dist') : __dirname;
const origin = 'http://localhost:7331';
const contentTypes = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png' };

async function run() {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const missing = [];
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) return route.abort();
      if (url.pathname.startsWith('/__')) return route.fulfill({ json: {} });
      const file = path.resolve(site, url.pathname === '/' ? 'index.html' : '.' + decodeURIComponent(url.pathname));
      if (file.startsWith(site + path.sep) && fs.existsSync(file) && fs.statSync(file).isFile()) {
        return route.fulfill({ path: file, contentType: contentTypes[path.extname(file)] });
      }
      missing.push(url.pathname);
      return route.fulfill({ status: 404, body: '' });
    });

    await page.goto(`${origin}/#/capeVine`);
    await page.getByRole('status').filter({ hasText: 'Import a recent save with Cape Vine data' }).waitFor();
    assert.equal(await page.locator('#navCapeVine').getAttribute('aria-current'), 'page');
    const balloon = page.getByRole('button', { name: /^Lovely Balloon/ });
    assert(await balloon.isVisible());
    await balloon.click();
    const popup = page.locator('.cape-vine-popup:popover-open');
    assert.match(await popup.innerText(), /\+250%/);
    await page.keyboard.press('Escape');
    await popup.waitFor({ state: 'detached' });

    async function importSave(data) {
      await page.locator('#navHome').click();
      if (!await page.locator('#jsonInput').isVisible()) await page.locator('#changeJsonBtn').click();
      await page.locator('#jsonInput').fill(JSON.stringify({ Research: [], ...data }));
      await page.locator('#parseBtn').click();
      await page.waitForFunction(() => !document.getElementById('parseBtn').disabled);
      assert.equal(await page.locator('#jsonInput').inputValue(), '', await page.locator('#error').textContent());
      assert(await page.locator('#changeJsonBtn').isVisible());
      await page.evaluate(() => window.dispatchEvent(new CustomEvent('idleon:navigate', { detail: 'capeVine' })));
    }

    const spelunk = [];
    spelunk[54] = ['EquipmentCape23', 'EquipmentCape7'];
    const options = [];
    options[669] = 0;
    await importSave({ Spelunk: JSON.stringify(spelunk), OptLacc: JSON.stringify(options), BundlesReceived: {} });
    const summary = page.locator('.cape-vine-summary');
    await summary.waitFor();
    assert.deepEqual(await summary.locator('dd').allTextContents(), ['2', '1', '1.02×']);
    assert.match(await page.locator('.cape-vine-totals').innerText(), /\+262\.65%/);
    const golden = page.getByRole('button', { name: 'Lovely Balloon Golden Vine' });
    const regular = page.getByRole('button', { name: 'Molten Cloak Regular Vine' });
    const grid = page.locator('.cape-vine-grid').first();
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 960 });
      const gridHeight = await grid.evaluate(element => element.offsetHeight);
      await golden.click();
      assert.match(await popup.innerText(), /\+255%/);
      assert.equal(await grid.evaluate(element => element.offsetHeight), gridHeight);
      assert.equal(await popup.evaluate(element => {
        const rect = element.getBoundingClientRect();
        return rect.left >= 0 && rect.top >= 0 && innerWidth - rect.right <= 17 && innerHeight - rect.bottom <= 17;
      }), true);
      assert.equal(await popup.evaluate(element => getComputedStyle(element).backgroundColor), 'rgb(32, 21, 43)');
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      if (process.env.CAPE_VINE_SCREENSHOTS === '1') {
        await page.screenshot({ path: path.join(__dirname, '..', 'audit', `cape-vine-${width}.png`) });
      }
      await popup.getByRole('button', { name: 'Close details' }).click();
      await popup.waitFor({ state: 'detached' });
      await regular.click();
      assert.match(await popup.innerText(), /\+7\.65%/);
      await page.mouse.click(3, 3);
      await popup.waitFor({ state: 'detached' });
    }

    await page.setViewportSize({ width: 1440, height: 960 });
    spelunk[54] = [];
    await importSave({ Spelunk: spelunk, OptLacc: options, BundlesReceived: { ban_o: 1 } });
    await page.getByText('No capes deposited yet.').waitFor();
    assert.deepEqual(await summary.locator('dd').allTextContents(), ['0', '4', '1×']);

    await importSave({ Spelunk: [] });
    await page.getByRole('status').filter({ hasText: 'Import a recent save with Cape Vine data' }).waitFor();
    assert.equal(await summary.count(), 0);
    assert.deepEqual(errors, []);
    assert.deepEqual(missing, []);
    console.log('Cape Vine browser: navigation, save replacement, bonuses, artwork, and desktop/mobile popovers pass.');
  } finally {
    await browser.close();
  }
}

run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
