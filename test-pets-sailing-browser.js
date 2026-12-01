'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const site = process.env.AUDIT_DIST === '1' ? path.join(__dirname, 'dist') : __dirname;
const origin = 'http://localhost:7331';
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json', '.svg': 'image/svg+xml' };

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
      const file = path.resolve(site, url.pathname === '/' ? 'index.html' : '.' + decodeURIComponent(url.pathname));
      if (file.startsWith(site + path.sep) && fs.existsSync(file) && fs.statSync(file).isFile()) {
        return route.fulfill({ path: file, contentType: mime[path.extname(file)] });
      }
      return route.fulfill({ status: 404, body: '' });
    });

    await page.goto(`${origin}/#/petTournament`);
    await page.getByText('No matches in this export.').waitFor();
    await page.getByRole('tab', { name: 'Pet Mart', exact: true }).click();
    await page.getByText('No offers in this export.').first().waitFor();
    await page.getByRole('tab', { name: 'Pets', exact: true }).click();
    await page.getByText('This export has no companion list.').waitFor();
    await page.locator('#navHome').click();
    await page.evaluate(() => window.addEventListener('idleon:import-finished', () => { window.activitySaveImported = true; }, { once: true }));
    await page.locator('#fileInput').setInputFiles(path.join(__dirname, '..', 'example json.txt'));
    await page.waitForFunction(() => window.activitySaveImported, {}, { timeout: 60000 });

    async function open(route) {
      await page.evaluate(name => window.dispatchEvent(new CustomEvent('idleon:navigate', { detail: name })), route);
    }

    await open('petTournament');
    const matches = page.locator('.pet-activities [popovertarget^="pet-match-"]:not([popovertargetaction])');
    await matches.first().waitFor();
    assert.equal(await matches.count(), 11);
    async function popupCheck(button, selector, gridSelector, name) {
      for (const width of [1440, 390]) {
        await page.setViewportSize({ width, height: 920 });
        const grid = page.locator(gridSelector).first();
        const originalHeight = await grid.evaluate(element => element.offsetHeight);
        await button.click();
        const popup = page.locator(`${selector}:popover-open`);
        await popup.waitFor();
        assert(await popup.evaluate(element => {
          const box = element.getBoundingClientRect();
          return box.left >= 0 && box.top >= 0 && innerWidth - box.right <= 17 && innerHeight - box.bottom <= 17 && getComputedStyle(element).backgroundColor === 'rgb(32, 21, 43)';
        }));
        assert.equal(await grid.evaluate(element => element.offsetHeight), originalHeight);
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        if (process.env.ACTIVITY_SCREENSHOTS === '1') await page.screenshot({ path: path.join(__dirname, '..', 'audit', `${name}-${width}.png`) });
        await page.keyboard.press('Escape');
        await popup.waitFor({ state: 'hidden' });
        await button.click();
        await page.mouse.click(3, 3);
        await popup.waitFor({ state: 'hidden' });
      }
    }
    await popupCheck(matches.first(), '.pet-activity-popover', '.pet-activity-grid', 'pet-tournament');

    await open('petMart');
    const offers = page.locator('button.pet-activity-card');
    await offers.first().waitFor();
    assert.equal(await offers.count(), 10);
    assert.match(await offers.first().innerText(), /crystals/);
    await open('petRaids');
    await page.getByText(/1 in \d/).first().waitFor();
    assert.equal(await page.locator('article.pet-activity-card').count(), 3);

    await open('sailing');
    await page.getByRole('button', { name: 'Boats', exact: true }).click();
    await page.getByText(/Voyage times at export/).waitFor();
    const boats = page.locator('.sailing-voyage-card');
    assert.equal(await boats.count(), 20);
    assert.match(await boats.first().innerText(), /\/ hr/);
    await popupCheck(boats.first(), '.sailing-voyage-popover', '.sailing-voyage-grid', 'sailing-voyages');
    assert.deepEqual(errors, []);
    console.log('Full save: 11 Tournament matches, 10 Pet Mart offers, three raid reward lists, 20 voyages, and desktop/mobile details pass.');
  } finally {
    await browser.close();
  }
}

run().catch(error => {
  console.error(error.message.split('Call log:')[0]);
  process.exitCode = 1;
});
