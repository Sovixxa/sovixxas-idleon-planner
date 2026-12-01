'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const root = process.env.AUDIT_DIST === '1' ? path.join(__dirname, 'dist') : __dirname;
const origin = 'http://localhost:7331';
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png' };

async function run() {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 920 } });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) return route.abort();
      if (url.pathname.startsWith('/__')) return route.fulfill({ json: {} });
      const file = path.resolve(root, url.pathname === '/' ? 'index.html' : '.' + decodeURIComponent(url.pathname));
      if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
        return route.fulfill({ status: 404, body: '' });
      }
      return route.fulfill({ path: file, contentType: mime[path.extname(file)] });
    });

    await page.goto(`${origin}/#/alchemy`);
    await page.getByRole('tab', { name: 'Liquids' }).click();
    const cards = page.locator('.liquid-card');
    const status = page.locator('.liquid-status');
    const details = cards.first().getByRole('button', { name: 'View Water Drops details' });
    const popup = page.locator('#liquid-detail-0:popover-open');
    await status.waitFor();
    assert.match(await status.innerText(), /Import a save/);
    assert.equal(await cards.count(), 4);
    assert((await cards.first().locator('.liquid-facts dd').allTextContents()).every(value => value === '—'));
    assert.equal(await page.getByRole('tab', { name: 'Liquids' }).getAttribute('aria-selected'), 'true');
    await details.click();
    await popup.waitFor();
    await page.keyboard.press('Escape');
    await popup.waitFor({ state: 'detached' });

    await page.locator('#navHome').click();
    await page.locator('#fileInput').setInputFiles(path.join(__dirname, '..', 'example json.txt'));
    await page.waitForFunction(() => /^(Save age|Imported):/.test(document.getElementById('qolFreshness').textContent), {}, { timeout: 60000 });
    await page.evaluate(() => window.dispatchEvent(new CustomEvent('idleon:navigate', { detail: 'alchemy' })));
    await page.getByRole('tab', { name: 'Liquids' }).click();
    await page.getByText('Estimates use your saved assignments and bonuses.', { exact: true }).waitFor({ timeout: 60000 });
    await page.waitForFunction(() => Array.from(document.querySelectorAll('.liquid-card img')).every(img => img.complete && img.naturalWidth > 0));
    assert((await cards.first().locator('.liquid-facts dd').allTextContents()).every(value => value !== '—'));

    const grid = page.locator('.liquid-grid');
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 920 });
      const height = await grid.evaluate(element => element.offsetHeight);
      await details.click();
      const breakdown = popup.getByText('Capacity · flat bonuses', { exact: true });
      await breakdown.click();
      await popup.getByText('Da Daily Drip', { exact: true }).waitFor();
      assert.equal(await grid.evaluate(element => element.offsetHeight), height);
      assert(await popup.evaluate(element => {
        const box = element.getBoundingClientRect();
        return box.left >= 0 && box.top >= 0 && innerWidth - box.right <= 17 && innerHeight - box.bottom <= 17
          && getComputedStyle(element).backgroundColor === 'rgb(32, 21, 43)';
      }));
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      if (process.env.ALCHEMY_SCREENSHOTS === '1') await page.screenshot({ path: path.join(__dirname, '..', 'audit', `alchemy-liquids-${width}.png`) });
      await breakdown.click();
      await popup.getByRole('button', { name: 'Close liquid details' }).click();
      await popup.waitFor({ state: 'detached' });
      await details.click();
      await page.mouse.click(3, 3);
      await popup.waitFor({ state: 'detached' });
    }
    assert.deepEqual(errors, []);
    console.log('Alchemy liquids browser checks passed for the preview, saved estimates, and desktop/mobile popovers.');
  } finally {
    await browser.close();
  }
}

run().catch(error => {
  console.error(error.name, error.message.split('Call log:')[0]);
  process.exitCode = 1;
});
