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

    await page.goto(`${origin}/#/cooking`);
    const meal = page.locator('.cook-meal[data-meal="0"]');
    const popup = page.locator('#cookDetail:popover-open');
    await meal.click();
    assert.match(await popup.innerText(), /Import a save for meal levels/);
    await page.keyboard.press('Escape');
    await popup.waitFor({ state: 'detached' });

    await page.locator('#navHome').click();
    await page.locator('#fileInput').setInputFiles(path.join(__dirname, '..', 'example json.txt'));
    await page.waitForFunction(() => /^(Save age|Imported):/.test(document.getElementById('qolFreshness').textContent), {}, { timeout: 60000 });
    await page.evaluate(() => window.dispatchEvent(new CustomEvent('idleon:navigate', { detail: 'cooking' })));
    await page.locator('.cook-breakdown').waitFor({ timeout: 60000 });
    assert.equal(await page.locator('.cook-meal').count(), 74);

    const grid = page.locator('.cook-list');
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 920 });
      const height = await grid.evaluate(element => element.offsetHeight);
      await meal.click();
      const value = label => popup.locator('dl > div').filter({ has: page.getByText(label, { exact: true }) }).locator('dd');
      const boosted = await value('Saved bonus').innerText();
      const base = await value('Base bonus').innerText();
      assert.match(boosted, /Total Damage/);
      assert.notEqual(boosted, base);
      assert.equal(await meal.locator('.cook-effect').innerText(), boosted);
      const breakdown = popup.locator('.cook-detail-breakdown summary');
      await breakdown.click();
      assert.match(await popup.innerText(), /Ribbon rank|Ribbon\n/);
      assert.match(await popup.innerText(), /Yellow mastery/);
      await breakdown.click();
      assert.equal(await grid.evaluate(element => element.offsetHeight), height);
      assert(await popup.evaluate(element => {
        const box = element.getBoundingClientRect();
        return box.left >= 0 && box.top >= 0 && innerWidth - box.right <= 17 && innerHeight - box.bottom <= 17
          && getComputedStyle(element).backgroundColor === 'rgb(32, 21, 43)';
      }));
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      if (process.env.COOKING_SCREENSHOTS === '1') await page.screenshot({ path: path.join(__dirname, '..', 'audit', `cooking-meal-detail-${width}.png`) });
      await popup.getByRole('button', { name: 'Close meal details' }).click();
      await popup.waitFor({ state: 'detached' });
      await meal.click();
      await page.mouse.click(3, 3);
      await popup.waitFor({ state: 'detached' });
    }
    assert.deepEqual(errors, []);
    console.log('Cooking meal browser checks passed for all 74 cards, saved bonuses, and desktop/mobile popovers.');
  } finally {
    await browser.close();
  }
}

run().catch(error => {
  console.error(error.name, error.message.split('Call log:')[0]);
  process.exitCode = 1;
});
