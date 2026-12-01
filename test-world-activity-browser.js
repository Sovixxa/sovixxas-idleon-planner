'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const site = process.env.AUDIT_DIST === '1' ? path.join(__dirname, 'dist') : __dirname;
const url = 'http://localhost:7342/';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json', '.svg': 'image/svg+xml' };

function navigate(page, key) {
  return page.evaluate(detail => window.dispatchEvent(new CustomEvent('idleon:navigate', { detail })), key);
}

(async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 940 }, locale: 'en-US' });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', route => {
      const target = new URL(route.request().url());
      if (target.host !== 'localhost:7342') return route.abort();
      if (target.pathname.startsWith('/__')) return route.fulfill({ json: {} });
      const file = path.resolve(site, target.pathname === '/' ? 'index.html' : '.' + decodeURIComponent(target.pathname));
      if (!file.startsWith(site + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return route.fulfill({ status: 404 });
      return route.fulfill({ path: file, contentType: types[path.extname(file)] || 'application/octet-stream' });
    });
    await page.goto(url);
    await page.evaluate(() => window.addEventListener('idleon:import-finished', () => { window.worldActivityImported = true; }, { once: true }));
    await page.locator('#fileInput').setInputFiles(path.join(__dirname, '..', 'example json.txt'));
    await page.waitForFunction(() => window.worldActivityImported, null, { timeout: 60000 });
    if (await page.locator('#quickNotes:not(.collapsed)').count()) await page.locator('#quickNotesToggle').click();

    const popup = page.locator(':popover-open').filter({ has: page.getByRole('heading') });
    const checks = {
      async rift() {
        await page.locator('[data-rift-skill]').first().waitFor();
        assert.equal(await page.locator('[data-rift-skill]').count(), 19);
        const card = page.getByRole('button', { name: /^Spelunking / });
        await card.click();
        const open = page.locator('#w4RiftDetails:popover-open');
        assert.match(await open.innerText(), /max stamina for every character/);
        assert.equal(await open.locator('dt').count(), 7);
      },
      async breeding() {
        const rack = page.locator('[data-egg-rack]');
        await rack.getByText(/per incubation/).waitFor({ timeout: 45000 });
        assert.match(await rack.innerText(), /\/ 15 occupied/);
        assert.equal(await rack.locator('li').count(), 15);
      },
      async lab() {
        await page.getByRole('tab', { name: 'Chip Repository' }).click();
        const offers = page.locator('.lab-shop-grid article');
        await offers.first().waitFor({ timeout: 45000 });
        assert.equal(await offers.count(), 9);
        assert((await offers.locator('dl').allTextContents()).every(row => row.includes('/')));
      },
      async farming() {
        await page.getByRole('button', { name: 'Day Market', exact: true }).click();
        await page.waitForFunction(() => [...document.querySelectorAll('.exotic-card .exotic-card-footer')].some(item => /\d/.test(item.lastElementChild.textContent)));
        const grid = page.locator('.exotic-grid');
        const before = await grid.evaluate(node => node.offsetHeight);
        const purchasable = page.locator('.exotic-card').filter({ hasText: 'Next: crop' }).first();
        await purchasable.click();
        const open = page.locator('.farm-exotic-popup:popover-open');
        assert.match(await open.innerText(), /Next price/);
        assert.equal(await grid.evaluate(node => node.offsetHeight), before);
        assert(await open.evaluate(node => {
          const box = node.getBoundingClientRect();
          return box.left >= 0 && box.top >= 0 && innerWidth - box.right <= 19 && innerHeight - box.bottom <= 19;
        }));
        if (process.env.WORLD_ACTIVITY_SCREENSHOTS === '1') {
          await page.screenshot({ path: path.join(__dirname, '..', 'audit', `world-activity-farming-detail-${page.viewportSize().width}.png`) });
        }
        await page.keyboard.press('Escape');
        assert.equal(await open.count(), 0);
        await page.getByRole('button', { name: 'Night Market', exact: true }).click();
        assert((await page.locator('.exotic-card .exotic-card-footer').allTextContents()).some(text => /Magic Beans\s*\d/.test(text)));
      },
      async sneaking() {
        await page.getByText(/Saved rates use/).waitFor({ timeout: 45000 });
        const values = await page.locator('.twin-rates dd').allTextContents();
        assert(values.length >= 2 && values.some(value => value !== '—'));
        assert(values.some(value => value.includes('%')));
      }
    };
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 940 });
      for (const [route, check] of Object.entries(checks)) {
        await navigate(page, route);
        await check();
        const overflow=await page.evaluate(()=>[...document.querySelectorAll('#worldContent *')].filter(node=>node.getBoundingClientRect().right>innerWidth+1).slice(0,12).map(node=>[node.tagName,node.className,Math.round(node.getBoundingClientRect().right)]));
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${route} must fit on ${width}px (${JSON.stringify(overflow)})`);
        if (await popup.count() === 1) {
          const box = await popup.boundingBox();
          assert(box.x >= 0 && box.y >= 0 && box.x + box.width <= width + 1 && box.y + box.height <= 941);
        }
        if (process.env.WORLD_ACTIVITY_SCREENSHOTS === '1') await page.screenshot({ path: path.join(__dirname, '..', 'audit', `world-activity-${route}-${width}.png`) });
        await page.keyboard.press('Escape');
      }
    }
    assert.deepEqual(errors, []);
    console.log('Farming prices, Sneaking rates, Rift mastery, Lab shop, and Breeding rack passed with the workspace save on desktop/mobile.');
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error.message.split('Call log:')[0]);
  process.exitCode = 1;
});
