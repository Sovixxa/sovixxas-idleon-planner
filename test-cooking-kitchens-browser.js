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
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) return route.abort();
      if (url.pathname.startsWith('/__')) return route.fulfill({ json: {} });
      const file = path.resolve(site, url.pathname === '/' ? 'index.html' : '.' + decodeURIComponent(url.pathname));
      if (file.startsWith(site + path.sep) && fs.existsSync(file) && fs.statSync(file).isFile()) {
        return route.fulfill({ path: file, contentType: contentTypes[path.extname(file)] });
      }
      return route.fulfill({ status: 404, body: '' });
    });

    const raw = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'example json.txt'), 'utf8'));
    const data = raw.data || raw;
    const kitchens = typeof data.Cooking === 'string' ? JSON.parse(data.Cooking) : data.Cooking;
    kitchens[1][0] = 0;
    Object.assign(kitchens[9], { 0: 3, 2: 0, 3: 1, 4: -1, 5: -1, 10: 456 });
    data.Cooking = JSON.stringify(kitchens);
    await page.goto(origin);
    if (!await page.locator('#jsonInput').isVisible()) await page.locator('#changeJsonBtn').click();
    await page.locator('#jsonInput').fill(JSON.stringify(raw));
    await page.locator('#parseBtn').click();
    await page.waitForFunction(() => !document.getElementById('parseBtn').disabled);
    assert.equal(await page.locator('#jsonInput').inputValue(), '', await page.locator('#error').textContent());
    await page.evaluate(() => window.dispatchEvent(new CustomEvent('idleon:navigate', { detail: 'cooking' })));
    await page.getByRole('tab', { name: 'Kitchens', exact: true }).click();
    await page.locator('#cookCharacter').waitFor({ timeout: 60000 });
    await page.getByText('9 of 10 unlocked', { exact: true }).waitFor();
    assert.equal(await page.locator('.cook-kitchen-card').count(), 10);
    assert.match(await page.locator('[data-kitchen-index="1"]').innerText(), /Locked[\s\S]*8,200,000 coins/);
    assert.match(await page.locator('[data-kitchen-index="9"]').innerText(), /Discovering recipe[\s\S]*456/);
    const daily = await page.locator('.cook-kitchen-daily li').allTextContents();
    assert.deepEqual(daily, ['Kitchen 1 · Luck 752 → 753', 'Kitchen 1 · Fire 763 → 764', 'Kitchen 1 · Speed 763 → 764']);
    assert.equal(await page.locator('.cook-spice-card').count(), 26);
    assert.match(await page.locator('.cook-spice-card').first().innerText(), /Grasslands[\s\S]*Ready to claim[\s\S]*2,196/);
    await page.locator('.cook-spice-card img').evaluateAll(images => Promise.all(images.map(img => {
      img.loading = 'eager';
      return img.decode();
    })));

    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 960 });
      const grid = page.locator('.cook-kitchen-grid');
      const height = await grid.evaluate(element => element.offsetHeight);
      const trigger = page.getByRole('button', { name: 'Kitchen 1 details', exact: true });
      await trigger.click();
      const detail = page.locator('.cook-kitchen-popover:popover-open');
      assert.match(await detail.innerText(), /Next kitchen upgrades[\s\S]*Grasslands[\s\S]*needed/);
      assert.equal(await detail.evaluate(element => {
        const rect = element.getBoundingClientRect();
        return rect.left >= 0 && rect.top >= 0 && innerWidth - rect.right <= 17 && innerHeight - rect.bottom <= 17;
      }), true);
      assert.equal(await detail.evaluate(element => getComputedStyle(element).backgroundColor), 'rgb(32, 21, 43)');
      assert.equal(await grid.evaluate(element => element.offsetHeight), height);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      if (process.env.COOK_KITCHEN_SCREENSHOTS === '1') {
        await page.screenshot({ path: path.join(__dirname, '..', 'audit', `cooking-kitchens-${width}.png`) });
      }
      await detail.getByRole('button', { name: 'Close details', exact: true }).click();
      await detail.waitFor({ state: 'detached' });
      await trigger.click();
      await page.keyboard.press('Escape');
      await detail.waitFor({ state: 'detached' });
      await trigger.click();
      await page.mouse.click(3, 3);
      await detail.waitFor({ state: 'detached' });
    }
    assert.deepEqual(errors, []);
    console.log('Cooking kitchens browser: imported assignments, locked kitchen, recipe fire, spice artwork, and desktop/mobile native popovers pass.');
  } finally {
    await browser.close();
  }
}

run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
