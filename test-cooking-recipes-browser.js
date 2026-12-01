'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const site = process.env.AUDIT_DIST === '1' ? path.join(__dirname, 'dist') : __dirname;
const origin = 'http://localhost:7331';
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png' };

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
        return route.fulfill({ path: file, contentType: types[path.extname(file)] });
      }
      return route.fulfill({ status: 404, body: '' });
    });

    await page.goto(`${origin}/#/cooking`);
    await page.getByRole('tab', { name: 'Recipes', exact: true }).click();
    await page.getByRole('heading', { name: 'Find a recipe' }).waitFor();
    assert.match(await page.locator('.cook-recipes-summary').innerText(), /74 recipes · 26 spices/);
    assert.equal(await page.locator('#cookRecipeMeal option').count(), 74);
    assert.equal(await page.locator('.cook-recipe-spice').count(), 26);

    await page.locator('#navHome').click();
    const stock = Array(26).fill(-1);
    stock[0] = 0;
    stock[1] = 7;
    const levels = Array(74).fill(0);
    levels[0] = 10;
    const data = { Research: [], Meals: [levels, [], [], stock], Cooking: [[3, -1, 1, -1, -1, -1, 0, 0, 10, 0, 1000], [0], [2]] };
    await page.evaluate(() => {
      window.addEventListener('idleon:import-finished', () => { window.recipeFixtureImported = true; }, { once: true });
    });
    await page.locator('#fileInput').setInputFiles({ name: 'cooking-fixture.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ data })) });
    await page.waitForFunction(() => window.recipeFixtureImported === true);
    await page.evaluate(() => window.dispatchEvent(new CustomEvent('idleon:navigate', { detail: 'cooking' })));
    await page.getByRole('tab', { name: 'Recipes', exact: true }).click();
    assert.match(await page.locator('.cook-recipes-summary').innerText(), /1\/74 recipes discovered · 2\/26 spices unlocked/);
    assert.equal(await page.locator('[data-spice="0"] small').innerText(), '0 in stock');
    assert.equal(await page.locator('[data-spice="2"] small').innerText(), 'Locked');
    assert.match(await page.locator('.cook-recipe-stats').innerText(), /Saved fire level/);
    assert.equal(await page.locator('#cookRecipeKitchen option').count(), 2);
    assert.match(await page.locator('#cookRecipeKitchen option').last().innerText(), /Kitchen 3/);
    assert.match(await page.locator('[data-recipe-outcome="1"]').innerText(), /Egg/);

    await page.locator('#cookRecipeMeal').selectOption('72');
    assert.match(await page.locator('.cook-recipes-count').innerText(), /2 combinations/);
    await page.getByRole('checkbox', { name: 'Unlocked spices only' }).check();
    assert.match(await page.locator('.cook-recipes-count').innerText(), /0 combinations/);
    await page.getByRole('checkbox', { name: 'Unlocked spices only' }).uncheck();
    await page.locator('.cook-recipe-variant').first().click();
    assert.equal(await page.locator('.cook-recipe-spice[aria-pressed="true"]').count(), 4);
    assert.equal(await page.locator('.cook-recipe-spice:disabled').count(), 22);
    assert(await page.locator('[data-recipe-outcome="72"]').isVisible());
    await page.getByRole('button', { name: 'Use saved spices' }).click();
    assert.equal(await page.locator('.cook-recipe-spice[aria-pressed="true"]').count(), 1);

    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 960 });
      const cards = page.locator('.cook-recipe-outcomes');
      const height = await cards.evaluate(element => element.offsetHeight);
      await cards.locator('button').first().click();
      const popup = page.locator('.cook-recipe-popup:popover-open');
      await popup.waitFor();
      assert.equal(await cards.evaluate(element => element.offsetHeight), height);
      assert.equal(await popup.evaluate(element => {
        const bounds = element.getBoundingClientRect();
        return bounds.left >= 0 && bounds.top >= 0 && innerWidth - bounds.right <= 20 && innerHeight - bounds.bottom <= 20;
      }), true);
      assert.equal(await popup.evaluate(element => getComputedStyle(element).backgroundColor), 'rgb(32, 21, 43)');
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      if (process.env.COOK_RECIPE_SCREENSHOTS === '1') {
        await page.screenshot({ path: path.join(__dirname, '..', 'audit', `cooking-recipes-${width}.png`) });
      }
      await page.keyboard.press('Escape');
      await popup.waitFor({ state: 'detached' });
      await cards.locator('button').first().click();
      await popup.getByRole('button', { name: 'Close recipe details' }).click();
      await popup.waitFor({ state: 'detached' });
      await cards.locator('button').first().click();
      await page.mouse.click(3, 3);
      await popup.waitFor({ state: 'detached' });
    }

    await page.getByRole('button', { name: 'Clear selection' }).click();
    assert.equal(await page.locator('.cook-recipe-outcomes button').count(), 0);
    assert.deepEqual(errors, []);
    console.log('Recipes browser checks passed for all meals and spices, saved progress, recipe controls, and desktop/mobile popovers.');
  } finally {
    await browser.close();
  }
}

run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
