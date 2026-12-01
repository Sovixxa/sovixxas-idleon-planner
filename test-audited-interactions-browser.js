'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const root = process.env.AUDIT_DIST === '1' ? path.join(__dirname, 'dist') : __dirname;
const origin = 'http://localhost:7392';
const mime = { '.css': 'text/css', '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };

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
      if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return route.fulfill({ status: 404 });
      return route.fulfill({ path: file, contentType: mime[path.extname(file)] });
    });
    const go = route => page.evaluate(detail => window.dispatchEvent(new CustomEvent('idleon:navigate', { detail })), route);
    const homeTab = route => page.getByRole('tab', { name: route === 'dailies' ? 'Daily timers' : 'Characters', exact: true });
    async function assertHomeTab(route) {
      await page.waitForURL('**/#/' + route);
      assert.equal(await homeTab(route).getAttribute('aria-selected'), 'true');
      assert.equal(await page.locator('#navHome').getAttribute('aria-current'), 'page');
    }
    await page.goto(origin + '/#/dailies');
    await assertHomeTab('dailies');
    await page.reload();
    await assertHomeTab('dailies');
    await homeTab('dailies').press('Home');
    await assertHomeTab('home');
    await page.goBack();
    await assertHomeTab('dailies');
    await page.goForward();
    await assertHomeTab('home');
    const raw = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'example json.txt'), 'utf8'));
    if (Array.isArray(raw.charNames)) raw.charNames = raw.charNames.map((_, i) => 'Audit character ' + (i + 1));
    await homeTab('home').press('End');
    await assertHomeTab('dailies');
    if (!(await page.locator('#jsonInput').isVisible())) await page.locator('#changeJsonBtn').click();
    await page.locator('#jsonInput').fill(JSON.stringify(raw));
    await page.locator('#parseBtn').click();
    await page.locator('#characterDashboard .character-card').first().waitFor({ state: 'attached' });
    await assertHomeTab('dailies');

    async function assertFocusedTab(tablist, tab) {
      await tab.waitFor();
      assert.equal(await tab.getAttribute('aria-selected'), 'true');
      assert.equal(await tablist.locator('[role="tab"][tabindex="0"]').count(), 1);
      assert(await tab.evaluate(el => el === document.activeElement));
    }
    await go('jelly');
    const jellyTabs = page.getByRole('tablist', { name: 'Jelly Operator workspace' });
    await jellyTabs.getByRole('tab', { name: 'Optimizer', exact: true }).press('ArrowRight');
    await assertFocusedTab(jellyTabs, jellyTabs.getByRole('tab', { name: 'Practice game' }));
    await page.keyboard.press('Home');
    await assertFocusedTab(jellyTabs, jellyTabs.getByRole('tab', { name: 'Optimizer', exact: true }));

    await go('alchemy');
    const alchemyTabs = page.getByRole('tablist', { name: 'Alchemy pages' });
    await alchemyTabs.getByRole('tab', { name: 'Alchemy', exact: true }).press('ArrowRight');
    await page.waitForURL('**/#/alchemyCollection');
    await assertFocusedTab(alchemyTabs, alchemyTabs.getByRole('tab', { name: 'Bubble Collection' }));
    await page.keyboard.press('Home');
    await page.waitForURL('**/#/alchemy');
    await assertFocusedTab(alchemyTabs, alchemyTabs.getByRole('tab', { name: 'Alchemy', exact: true }));

    await go('hole');
    const holeGroups = page.getByRole('tablist', { name: 'The Hole groups' });
    await holeGroups.getByRole('tab', { name: 'Villagers' }).press('ArrowRight');
    await page.waitForURL('**/#/holeAllBonuses');
    await assertFocusedTab(holeGroups, holeGroups.getByRole('tab', { name: 'Hole', exact: true }));
    const holeTabs = page.getByRole('tablist', { name: 'Hole sections', exact: true });
    await holeTabs.locator('[data-skill-tab="holeAllBonuses"]').press('ArrowRight');
    await page.waitForURL('**/#/holeFloors');
    await assertFocusedTab(holeTabs, holeTabs.locator('[data-skill-tab="holeFloors"]'));

    for (const [route, title, firstName, secondName, lastName] of [
      ['lab', 'Lab', 'Mainframe', 'Characters', 'Menagerie'],
      ['construction', 'Construction', 'Buildings', 'Cogs', 'Sampling'],
      ['sailing', 'Sailing', 'Artifacts', 'Artifact Find Chance', 'Captains'],
      ['gaming', 'Gaming', 'Garden', 'Logbook', 'Superbits'],
    ]) {
      await go(route);
      const tabs = page.getByRole('tablist', { name: `${title} sections`, exact: true });
      const tab = name => tabs.getByRole('tab', { name, exact: true });
      async function assertActive(name) {
        const active = tab(name);
        assert.equal(await active.getAttribute('aria-selected'), 'true');
        assert.equal(await tabs.locator('[role="tab"][tabindex="0"]').count(), 1, title + ' has one tab stop');
        assert(await active.evaluate(el => el === document.activeElement), name + ' keeps focus');
        const panel = page.locator('#' + await active.getAttribute('aria-controls'));
        assert(await panel.isVisible());
        assert.equal(await panel.getAttribute('aria-labelledby'), await active.getAttribute('id'));
      }
      await tab(firstName).press('ArrowRight');
      await assertActive(secondName);
      await page.keyboard.press('Home');
      await assertActive(firstName);
      await page.keyboard.press('ArrowLeft');
      await assertActive(lastName);
      await page.keyboard.press('ArrowRight');
      await assertActive(firstName);
      await page.keyboard.press('End');
      await assertActive(lastName);
      await tab(secondName).press('Enter');
      await assertActive(secondName);
    }

    await go('sailing');
    await page.getByRole('tab', { name: 'Artifacts', exact: true }).click();
    const artifacts = page.locator('.w5-grid.artifacts');
    const artifact = artifacts.locator('[data-w5="artifact"]').first();
    const world5Detail = page.locator('#w5Detail:popover-open');
    const notes = page.locator('#quickNotes');
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: width === 390 ? 760 : 900 });
      await notes.evaluate(el => Object.assign(el.style, { left: 'auto', top: 'auto', right: '12px', bottom: '12px' }));
      const height = await artifacts.evaluate(el => el.offsetHeight);
      const title = await artifact.locator('strong').innerText();
      await artifact.press('Enter');
      assert(await page.getByRole('dialog', { name: title, exact: true }).isVisible());
      assert.equal(await artifacts.evaluate(el => el.offsetHeight), height);
      const close = world5Detail.getByRole('button', { name: 'Close details' });
      assert(await close.evaluate(el => el === document.activeElement));
      const layout = await world5Detail.evaluate(el => {
        const box = el.getBoundingClientRect(), button = el.querySelector('button');
        const closeBox = button.getBoundingClientRect(), x = (closeBox.left + closeBox.right) / 2, y = (closeBox.top + closeBox.bottom) / 2;
        const notes = document.querySelector('#quickNotes').getBoundingClientRect();
        return {
          top: box.top, left: box.left, right: innerWidth - box.right, bottom: innerHeight - box.bottom,
          purple: getComputedStyle(el).backgroundColor, backdrop: getComputedStyle(el, '::backdrop').backgroundColor,
          overlapsNotes: x > notes.left && x < notes.right && y > notes.top && y < notes.bottom,
          closeClickable: document.elementFromPoint(x, y) === button,
        };
      });
      assert(layout.top >= 0 && layout.left >= 0 && layout.right >= 0 && layout.right <= 24 && layout.bottom >= 0 && layout.bottom <= 24);
      assert.equal(layout.purple, 'rgb(32, 21, 43)');
      assert.equal(layout.backdrop, 'rgba(0, 0, 0, 0)');
      assert(layout.overlapsNotes && layout.closeClickable, 'Details stay above overlapping Quick Notes');
      if (process.env.INTERACTION_PREVIEW === '1') {
        console.log('SAILING_PREVIEW_' + width + ':' + (await page.screenshot({ type: 'jpeg', quality: 75, clip: { x: width - 385, y: (width === 390 ? 760 : 900) - 242, width: 385, height: 242 } })).toString('base64'));
      }
      await page.keyboard.press('Escape');
      await world5Detail.waitFor({ state: 'detached' });
      assert(await artifact.evaluate(el => el === document.activeElement));
      await artifact.press('Space');
      await world5Detail.waitFor();
      await page.mouse.click(3, 3);
      await world5Detail.waitFor({ state: 'detached' });
      await artifact.press('Enter');
      await close.click();
      await world5Detail.waitFor({ state: 'detached' });
    }
    await notes.evaluate(el => el.removeAttribute('style'));
    await page.setViewportSize({ width: 1440, height: 900 });
    for (const [route, tab, kind] of [
      ['sailing', 'Captains', 'captain'],
      ['gaming', 'Garden', 'plant'],
      ['gaming', 'Upgrades', 'upgrade'],
      ['gaming', 'Superbits', 'superbit'],
    ]) {
      await go(route);
      await page.getByRole('tab', { name: tab, exact: true }).click();
      const opener = page.locator(`[data-w5="${kind}"]`).first();
      await opener.press('Enter');
      assert(await world5Detail.locator('h3').innerText());
      await page.keyboard.press('Escape');
      await world5Detail.waitFor({ state: 'detached' });
    }

    async function assertWorld6Page(route, title, tab) {
      await page.waitForFunction(({ route, title, tab }) =>
        location.hash === '#/' + route &&
        document.title.startsWith(title + ' —') &&
        document.getElementById('pageHeading').textContent === title &&
        document.getElementById('qolPageName').textContent === title &&
        document.querySelector('#worldContent .skill-tab.active')?.dataset.w6Tab === tab, { route, title, tab });
    }
    for (const [parent, parentTitle, defaultTab, siblingTab, child, childTitle, childTab] of [
      ['farming', 'Farming', 'crops', 'market', 'nightMarket', 'Night Market', 'night'],
      ['sneaking', 'Sneaking', 'twins', 'knowledge', 'jadeEmporium', 'Jade Emporium', 'emporium'],
    ]) {
      const tab = name => page.locator(`[data-w6-tab="${name}"]`);
      await page.evaluate(route => { location.hash = '#/' + route; }, child);
      await assertWorld6Page(child, childTitle, childTab);
      await tab(defaultTab).click();
      await assertWorld6Page(parent, parentTitle, defaultTab);
      await page.goBack();
      await assertWorld6Page(child, childTitle, childTab);
      await page.goForward();
      await assertWorld6Page(parent, parentTitle, defaultTab);
      await go('home');
      await page.goBack();
      await assertWorld6Page(parent, parentTitle, defaultTab);
      await tab(siblingTab).click();
      await tab(childTab).click();
      await assertWorld6Page(child, childTitle, childTab);
      await page.goBack();
      await assertWorld6Page(parent, parentTitle, siblingTab);
      await page.goForward();
      await assertWorld6Page(child, childTitle, childTab);
    }

    await go('holeAllBonuses');
    const grid = page.locator('.hole-bonus-grid').first();
    const tile = grid.locator('[data-hole-bonus]').first();
    const popup = page.locator('#holeBonusDetail:popover-open');
    await tile.waitFor({ timeout: 60000 });
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 900 });
      const before = await grid.evaluate(el => el.offsetHeight);
      const title = await tile.locator('strong').innerText();
      await tile.press('Enter');
      assert.equal(await popup.locator('h3').innerText(), title);
      assert.equal(await grid.evaluate(el => el.offsetHeight), before);
      const layout = await popup.evaluate(el => {
        const box = el.getBoundingClientRect();
        const style = getComputedStyle(el);
        return { top: box.top, left: box.left, right: innerWidth - box.right, bottom: innerHeight - box.bottom, purple: style.backgroundColor, backdrop: getComputedStyle(el, '::backdrop').backgroundColor };
      });
      assert(layout.top >= 0 && layout.left >= 0 && layout.right >= 0 && layout.right <= 24 && layout.bottom >= 0 && layout.bottom <= 24);
      assert.equal(layout.purple, 'rgb(32, 21, 43)');
      assert.equal(layout.backdrop, 'rgba(0, 0, 0, 0)');
      if (process.env.INTERACTION_PREVIEW === '1') {
        console.log('HOLE_PREVIEW_' + width + ':' + (await popup.screenshot({ type: 'jpeg', quality: 70 })).toString('base64'));
      }
      await page.keyboard.press('Escape');
      await popup.waitFor({ state: 'detached' });
      await tile.click();
      await page.mouse.click(3, 3);
      await popup.waitFor({ state: 'detached' });
      await tile.click();
      await popup.getByRole('button', { name: 'Close bonus details' }).click();
      await popup.waitFor({ state: 'detached' });
      await page.waitForFunction(() => !document.querySelector('.hole-bonus-tile.selected'));
    }
    assert.deepEqual(errors, []);
    console.log('Keyboard tabs, Daily timers and World 6 history, and desktop/mobile Sailing and Hole popovers passed.');
  } finally {
    await browser.close();
  }
}

run().catch(error => { console.error(error.message, error.stack); process.exitCode = 1; });
