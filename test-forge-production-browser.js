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

    await page.goto(`${origin}/#/smithing`);
    const heading = page.getByRole('heading', { name: 'Forge', exact: true }).last();
    const slots = page.locator('.forge-slot');
    await heading.waitFor();
    assert.match(page.url(), /#\/forge$/);
    assert.equal(await page.getByRole('tab', { name: 'Forge', exact: true }).getAttribute('aria-selected'), 'true');
    assert.match(await page.locator('.forge-status').innerText(), /Import a save/);
    assert.equal(await slots.count(), 0);
    for (const name of ['Forge Bonuses', 'Anvil Upgrades']) {
      await page.getByRole('tab', { name, exact: true }).click();
      await page.locator('#worldContent').getByRole('heading', { name, exact: true }).waitFor();
      await page.getByRole('tab', { name: 'Forge', exact: true }).click();
    }

    await page.locator('#navHome').click();
    const fixture = {
      ForgeItemOrder: ['Copper', 'Blank', 'CopperBar', 'Blank', 'Blank', 'PrehistriumBar'],
      ForgeItemQty: [301, 0, 82, 0, 0, 9], ForgeLV: [2, 6, 8, 2, 4, 1], Lv0_0: [10, 1, 2],
      GemItemsPurchased: Array.from({ length: 105 }, (_, id) => Number(id === 104))
    };
    await page.locator('#changeJsonBtn').click();
    await page.locator('#jsonInput').fill(JSON.stringify(fixture));
    await page.locator('#parseBtn').click();
    await page.waitForFunction(() => document.getElementById('inputPanel').classList.contains('hidden') && document.getElementById('jsonInput').value === '');
    await page.evaluate(() => window.dispatchEvent(new CustomEvent('idleon:navigate', { detail: 'forge' })));
    await slots.first().waitFor();
    assert.equal(await slots.count(), 2);
    assert.match(await slots.first().innerText(), /Brimstone[\s\S]*Copper Ore[\s\S]*301[\s\S]*Copper Bar[\s\S]*82/i);
    assert.match(await slots.last().innerText(), /Prehistrium Bar[\s\S]*9/i);
    assert.equal(await page.locator('.forge-upgrades .coin-price').count(), 6);
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 920 });
      await slots.last().scrollIntoViewIfNeeded();
      await page.waitForFunction(() => Array.from(document.querySelectorAll('.forge-slot img')).every(img => img.complete && img.naturalWidth > 0));
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      if (process.env.FORGE_SCREENSHOTS === '1') await page.screenshot({ path: path.join(__dirname, '..', 'audit', `forge-production-${width}.png`) });
    }
    assert.deepEqual(errors, []);
    console.log('Forge browser checks passed for the legacy route, preview, queue, upgrade costs, and mobile layout.');
  } finally {
    await browser.close();
  }
}

run().catch(error => {
  console.error(error.name, error.message.split('Call log:')[0]);
  process.exitCode = 1;
});
