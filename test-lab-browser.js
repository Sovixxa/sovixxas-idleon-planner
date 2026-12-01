'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const root = process.env.AUDIT_DIST === '1' ? path.join(__dirname, 'dist') : __dirname;
const origin = 'http://localhost:7332';
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png' };

async function run() {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 920 } });
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) return route.abort();
      if (url.pathname.startsWith('/__')) return route.fulfill({ json: {} });
      if (url.pathname === '/prayer-math-engine.js' && process.env.LAB_ENGINE_PATH) {
        return route.fulfill({ path: process.env.LAB_ENGINE_PATH, contentType: mime['.js'] });
      }
      const file = path.resolve(root, url.pathname === '/' ? 'index.html' : '.' + decodeURIComponent(url.pathname));
      if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
        return route.fulfill({ status: 404, body: '' });
      }
      return route.fulfill({ path: file, contentType: mime[path.extname(file)] });
    });
    await page.goto(`${origin}/#/home`);
    const lab = page.locator('.lab-content');
    const marker = lab.locator('.lab-marker-mainframe[data-lab-item="mainframe:0"]');
    const popup = page.locator('#labDetail:popover-open');
    await page.locator('#fileInput').setInputFiles(path.join(__dirname, '..', 'example json.txt'));
    await page.waitForFunction(() => /^(Save age|Imported):/.test(document.getElementById('qolFreshness').textContent), {}, { timeout: 60000 });
    await page.evaluate(() => window.dispatchEvent(new CustomEvent('idleon:navigate', { detail: 'lab' })));
    const status = lab.getByRole('status').filter({ hasText: /\d+ connected/ });
    await status.waitFor({ timeout: 60000 });
    assert.match(await status.innerText(), /\d+ connected · \d+ active bonuses · \d+ active jewels/);
    assert.equal(await lab.locator('.lab-marker-mainframe').count(), 18);
    assert.equal(await lab.locator('.lab-marker-jewels').count(), 24);
    assert.ok(await lab.locator('.lab-link').count() > 0);
    assert.ok(await lab.locator('.lab-marker-characters.lab-active').count() > 0);

    const grid = lab.locator('.lab-catalog');
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 920 });
      const height = await grid.evaluate(element => element.offsetHeight);
      await marker.click();
      assert.match(await popup.innerText(), /\bActive\b|\bInactive\b/);
      assert.equal(await grid.evaluate(element => element.offsetHeight), height);
      assert(await popup.evaluate(element => {
        const box = element.getBoundingClientRect();
        return box.left >= 0 && box.top >= 0 && innerWidth - box.right <= 17 && innerHeight - box.bottom <= 17
          && getComputedStyle(element).backgroundColor === 'rgb(32, 21, 43)';
      }));
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      if (process.env.LAB_SCREENSHOTS === '1') {
        await page.screenshot({ path: path.join(__dirname, '..', 'audit', `lab-mainframe-${width}.png`) });
      }
      await popup.getByRole('button', { name: 'Close Lab details' }).click();
      await popup.waitFor({ state: 'detached' });
      await marker.click();
      await page.mouse.click(3, 3);
      await popup.waitFor({ state: 'detached' });
      await marker.click();
      await page.keyboard.press('Escape');
      await popup.waitFor({ state: 'detached' });
    }

    await page.getByRole('tab', { name: 'Characters' }).click();
    assert.ok(await lab.locator('.lab-character-name').count() > 0);
    assert.match(await lab.innerText(), /\d+ px/);
    await page.getByRole('tab', { name: 'Jewels' }).click();
    assert.equal(await lab.locator('[data-lab-item]').count(), 24);
    assert.deepEqual(errors, []);
    console.log(`Lab Mainframe browser checks passed (${await lab.locator('[data-lab-item]').count()} jewels, desktop/mobile popovers).`);
  } finally {
    await browser.close();
  }
}

run().catch(error => {
  console.error(error.name, error.message.split('Call log:')[0]);
  console.error(error.stack.split('\n').find(line => line.includes('test-lab-browser.js:')) || '');
  process.exitCode = 1;
});
