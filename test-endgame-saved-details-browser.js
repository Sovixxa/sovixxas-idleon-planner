'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const root = process.env.AUDIT_DIST === '1' ? path.join(__dirname, 'dist') : __dirname;
const origin = 'http://localhost:7331';
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json' };

function fixture() {
  const raw = JSON.parse(fs.readFileSync('../example json.txt', 'utf8'));
  const data = raw.data || raw;
  const field = key => typeof data[key] === 'string' ? JSON.parse(data[key]) : data[key];
  const catalog = vm.runInNewContext(fs.readFileSync('world7-data.js', 'utf8') + '\nwindow.WORLD7_CATALOG', { window: {} });
  const press = catalog.Research[39].findIndex(value => Number(value) % catalog.ButtonTasks.length === 33);
  assert(press >= 0);
  const opts = field('OptLacc') ?? field('OptionsListAccount');
  opts[594] = press;
  opts[595] = 7;
  data.OptLacc = JSON.stringify(opts);
  delete data.OptionsListAccount;
  const first = field('Lv0_0'), second = field('Lv0_1');
  first[1] = 1;
  second[1] = 9000;
  data.Lv0_0 = JSON.stringify(first);
  data.Lv0_1 = JSON.stringify(second);
  const spelunk = field('Spelunk');
  spelunk[4][6] = 1;
  spelunk[4][7] = 2;
  spelunk[45][0] = 2;
  data.Spelunk = JSON.stringify(spelunk);
  return raw;
}

async function run() {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) return route.abort();
      if (url.pathname.startsWith('/__')) return route.fulfill({ json: {} });
      const file = path.resolve(root, url.pathname === '/' ? 'index.html' : '.' + decodeURIComponent(url.pathname));
      if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return route.fulfill({ status: 404, body: '' });
      return route.fulfill({ path: file, contentType: mime[path.extname(file)] });
    });
    await page.goto(origin);
    await page.evaluate(() => window.addEventListener('idleon:import-finished', () => { window.endgameFixtureImported = true; }, { once: true }));
    await page.locator('#fileInput').setInputFiles({ name: 'example.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(fixture())) });
    await page.waitForFunction(() => window.endgameFixtureImported, {}, { timeout: 60000 });
    const go = key => page.evaluate(name => window.dispatchEvent(new CustomEvent('idleon:navigate', { detail: name })), key);

    await go('royalArmory');
    await page.locator('.mc-upgrade-row').first().waitFor();
    assert(await page.locator('.mc-row-cost').filter({ hasNotText: /Unknown/ }).count(), 'Expected priced Royal Armory rows');
    await page.getByRole('tab', { name: 'Next Purchase Optimizer' }).click();
    await page.getByText('Costs include your saved discounts.', { exact: false }).waitFor();

    await go('zenithMarket');
    const zen = page.locator('.zenith-market-row').filter({ hasText: 'True Zen' });
    await zen.waitFor();
    assert.match(await zen.locator('.zenith-upgrade-cost').innerText(), /3/);

    await go('button');
    const task = page.locator('[data-button-progress]');
    await task.waitFor();
    assert.match(await page.locator('.button-progress-overview').innerText(), /Instant skips left\s+7/);
    assert.match(await task.innerText(), /^1\s*\//);
    await page.getByLabel('Task character').selectOption('1');
    assert.match(await task.innerText(), /9,000\s*\/[\s\S]+Ready in save/);

    await go('dancingCoral');
    const dance = page.locator('.dance-row.next');
    await dance.waitFor();
    assert.match(await dance.innerText(), /83 Vibrant Coral/);
    await page.getByLabel('Character inventory').selectOption('1');
    assert.match(await dance.innerText(), /83 Vibrant Coral/);

    await go('nametags');
    const grid = page.locator('.trophy-catalog');
    await grid.waitFor();
    const notes = page.getByTitle('Collapse notes');
    if (await notes.isVisible()) await notes.click();
    const galleryTabs = page.getByLabel('Gallery sections');
    await galleryTabs.getByRole('button', { name: 'Bonuses', exact: true }).click();
    await page.getByLabel('Gallery profile').waitFor();
    assert.match(await page.locator('.gallery-totals').innerText(), /× Gallery multiplier/);
    await page.getByLabel('Gallery profile').selectOption('0');
    assert.match(await page.locator('.gallery-totals').innerText(), /Gallery multiplier|has not unlocked/);
    await galleryTabs.getByRole('button', { name: 'Gallery', exact: true }).click();
    await page.locator('.pedestal').first().waitFor();
    assert.match(await page.locator('.pedestal').first().innerText(), /Lv [1-4] · [\d.]+× base/);
    await galleryTabs.getByRole('button', { name: 'Trophies', exact: true }).click();
    assert.equal(await page.getByLabel('Gallery status').evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(51, 34, 69)');
    const popup = page.locator('.gallery-detail-popup:popover-open');
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 900 });
      const height = await grid.evaluate(el => el.offsetHeight);
      await grid.locator('.trophy-card.owned').first().click();
      await popup.waitFor();
      assert.match(await popup.innerText(), /Account contribution/);
      assert.equal(await grid.evaluate(el => el.offsetHeight), height);
      assert(await popup.evaluate(el => {
        const r = el.getBoundingClientRect();
        return r.left >= 0 && r.top >= 0 && innerWidth - r.right <= 17 && innerHeight - r.bottom <= 17 && getComputedStyle(el).backgroundColor === 'rgb(32, 21, 43)';
      }));
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      if (process.env.ENDGAME_DETAILS_SCREENSHOTS === '1') await page.screenshot({ path: path.join(__dirname, '..', 'audit', `gallery-effective-${width}.png`) });
      await page.keyboard.press('Escape');
      await popup.waitFor({ state: 'hidden' });
      await grid.locator('.trophy-card.owned').first().click();
      await popup.getByRole('button', { name: 'Close Gallery details' }).click();
      await popup.waitFor({ state: 'hidden' });
    }
    assert.deepEqual(errors, []);
    console.log('Endgame browser passed for Royal Armory, Zenith, Button, Dancing Coral, and Gallery desktop/mobile details.');
  } finally { await browser.close(); }
}

run().catch(error => { console.error(error.message.split('Call log:')[0]); process.exitCode = 1; });
