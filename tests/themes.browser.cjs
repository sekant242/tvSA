// Run against `npm run preview:themes`; no external catalog/network required.
// npx playwright install chromium
// npm run test:browser
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const base = process.env.THEMES_PREVIEW_URL || 'http://127.0.0.1:4173';
const screenshots = process.env.THEMES_SCREENSHOTS;

(async () => {
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.CHROMIUM_PATH || undefined,
    args: ['--disable-gpu']
  });
  const errors = [];
  function observe(page) { page.on('pageerror', error => errors.push(error.message)); page.setDefaultTimeout(8000); }
  const state = page => page.evaluate(() => RadicalThemes.getThemeMeta('nes').getState());
  async function settled(page) { await page.waitForFunction(() => RadicalThemes.getThemeMeta('nes').getState().visible && RadicalThemes.getThemeMeta('nes').getState().interactive && RadicalThemes.getThemeMeta('nes').getState().motion === 'idle'); }
  async function shot(page, name) {
    if (!screenshots) return;
    fs.mkdirSync(screenshots, { recursive: true });
    await page.screenshot({ path: path.join(screenshots, name + '.png'), timeout: 8000 });
  }
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    observe(page);
    await page.goto(base);
    await page.waitForFunction(() => window.RadicalThemes && RadicalThemes.getThemeMeta('nes').getState().visible);
    await settled(page);
    // Native Select is mounted even before it has ever been opened. Its
    // wrapper is display:block; only the body flag/panel position changes.
    assert.equal(await page.locator('.selectbox').count(), 1);
    assert.deepEqual(await page.evaluate(() => ({
      display: getComputedStyle(fixture.selectRoot).display,
      opened: Lampa.Select.opened(),
      offscreen: fixture.selectRoot.querySelector('.selectbox__content').getBoundingClientRect().left >= innerWidth
    })), { display: 'block', opened: false, offscreen: true });
    const nativePoster = await page.locator('.card__view').first().evaluate(el => ({ width: el.offsetWidth, height: el.offsetHeight }));
    const bounds = (await state(page)).card;
    assert.ok(Math.abs(bounds.posterWidth - nativePoster.width) < 2);
    assert.ok(Math.abs(bounds.posterHeight - nativePoster.height) < 2);
    assert.ok(bounds.posterHeight > bounds.posterWidth, 'portrait is not replaced by a small wide thumbnail');
    await shot(page, 'nes-desktop');
    assert.equal((await state(page)).column, 0);

    // Repeated edge exits must keep NES drawn, yet native controls must really
    // be visible/clickable above it (the sidebar is a child of .wrap in Lampa).
    for (let i = 0; i < 2; i++) {
      await page.keyboard.press('ArrowLeft');
      await page.waitForFunction(() => Lampa.Controller.enabled().name === 'menu' && !RadicalThemes.getThemeMeta('nes').getState().interactive);
      assert.equal((await state(page)).visible, true);
      assert.equal(await page.locator('.wrap__content').evaluate(el => getComputedStyle(el).opacity), '0');
      await shot(page, 'nes-menu');
      await page.locator('.wrap__left button').first().click();
      await settled(page);
      await page.keyboard.press('ArrowUp');
      await page.waitForFunction(() => Lampa.Controller.enabled().name === 'head' && !RadicalThemes.getThemeMeta('nes').getState().interactive);
      assert.equal((await state(page)).visible, true);
      assert.equal(await page.locator('.head').evaluate(el => getComputedStyle(el).opacity), '1');
      await shot(page, 'nes-head');
      await page.keyboard.press('ArrowDown'); await settled(page);
      assert.equal((await state(page)).column, 0);
      assert.equal(await page.evaluate(() => RadicalThemes.current()), 'nes');
    }
    await page.keyboard.press('ArrowRight'); await settled(page);
    assert.equal((await state(page)).column, 1);
    const beforeFall = (await state(page)).y;
    await page.keyboard.press('ArrowDown');
    await page.waitForFunction(() => RadicalThemes.getThemeMeta('nes').getState().motion === 'fall');
    await page.waitForTimeout(100);
    assert.ok((await state(page)).y > beforeFall);
    await settled(page);
    assert.equal((await state(page)).row, 1);
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => RadicalThemes.getThemeMeta('nes').getState().coins === 1);
    assert.equal(await page.evaluate(() => fixture.records.opened.length), 0, 'native activation must wait for landing');
    await page.waitForFunction(() => Lampa.Activity.active().component === 'full' && document.getElementById('rt-stage-canvas').style.display === 'none');
    assert.equal(await page.evaluate(() => fixture.records.opened.length), 1);
    await page.keyboard.press('Escape'); await settled(page);
    assert.equal((await state(page)).row, 1); assert.equal((await state(page)).column, 1);

    await page.evaluate(() => Lampa.Controller.trigger('long'));
    await page.waitForFunction(() => !RadicalThemes.getThemeMeta('nes').getState().interactive);
    assert.equal((await state(page)).visible, true);
    assert.equal(await page.evaluate(() => Lampa.Controller.enabled().name), 'modal');
    await page.keyboard.press('Escape'); await settled(page);

    await page.evaluate(() => RadicalThemes.openGallery());
    await page.waitForSelector('.rt-skin-preview__hero');
    await page.waitForFunction(() => !RadicalThemes.getThemeMeta('nes').getState().visible);
    assert.equal(await page.locator('.rt-skin-card').count(), 2);
    await shot(page, 'nes-gallery');
    await page.keyboard.press('Escape'); await settled(page);
    await page.evaluate(() => RadicalThemes.openQuick());
    await page.waitForFunction(() => Lampa.Select.opened() && !RadicalThemes.getThemeMeta('nes').getState().interactive);
    assert.equal(await page.evaluate(() => Lampa.Controller.enabled().name), 'select');
    await page.locator('.selectbox button').first().click();
    await page.waitForFunction(() => RadicalThemes.current() === 'default' && !Lampa.Select.opened());
    assert.notEqual(await page.evaluate(() => Lampa.Controller.enabled().name), 'radical_themes_nes');
    assert.equal(await page.locator('.selectbox').count(), 1, 'closing Select retains its shell');

    // The reported path: select a theme in the gallery, then return to the
    // catalog. Exercise the actual UI, not a direct apply() shortcut.
    await page.evaluate(() => RadicalThemes.openGallery());
    await page.locator('.rt-skin-card').first().click();
    await page.waitForFunction(() => RadicalThemes.current() === 'nes');
    assert.equal((await state(page)).visible, false);
    assert.ok(await page.evaluate(() => fixture.records.notices.some(text => text.includes('Назад'))));
    await page.keyboard.press('Escape'); await settled(page);
    assert.equal(await page.locator('.selectbox').count(), 1);
    await page.evaluate(() => RadicalThemes.openQuick());
    await page.waitForFunction(() => Lampa.Select.opened() && !RadicalThemes.getThemeMeta('nes').getState().interactive);
    await page.locator('.selectbox button').nth(1).click();
    await settled(page);
    assert.equal(await page.evaluate(() => Lampa.Select.opened()), false);
    assert.equal(await page.locator('.selectbox').count(), 1);

    const selectedId = await page.evaluate(() => {
      const s = RadicalThemes.getThemeMeta('nes').getState();
      return RadicalThemes.host.collectCatalog()[s.row].films[s.column].el.getAttribute('data-fixture-id');
    });
    await page.evaluate(() => fixture.switchLayout());
    // A new DOM snapshot can precede the renderer's next frame. Check the
    // selected element, not old row indices against a newly collected grid.
    await page.waitForFunction(expected => {
      const s = RadicalThemes.getThemeMeta('nes').getState();
      const cats = RadicalThemes.host.collectCatalog();
      const film = cats[s.row] && cats[s.row].films[s.column];
      return cats.length > 5 && film && film.el.getAttribute('data-fixture-id') === expected;
    }, selectedId);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForFunction(expected => {
      const s = RadicalThemes.getThemeMeta('nes').getState();
      const cats = RadicalThemes.host.collectCatalog();
      const film = cats[s.row] && cats[s.row].films[s.column];
      return document.getElementById('rt-stage-canvas').width === 390 && film && film.el.getAttribute('data-fixture-id') === expected;
    }, selectedId);
    await settled(page);
    const afterResize = await page.evaluate(() => {
      const s = RadicalThemes.getThemeMeta('nes').getState();
      return RadicalThemes.host.collectCatalog()[s.row].films[s.column].el.getAttribute('data-fixture-id');
    });
    assert.equal(afterResize, selectedId);

    const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const phone = await mobile.newPage(); observe(phone);
    await phone.goto(base);
    await phone.waitForFunction(() => window.RadicalThemes && RadicalThemes.getThemeMeta('nes').getState().visible);
    await settled(phone); await shot(phone, 'nes-mobile');
    // A touch user must be able to return from the header without a remote.
    await phone.keyboard.press('ArrowUp');
    await phone.waitForFunction(() => Lampa.Controller.enabled().name === 'head' && !RadicalThemes.getThemeMeta('nes').getState().interactive);
    // Trusted browser touch, including its compatibility mouse/click sequence.
    const tap = await phone.evaluate(() => RadicalThemes.getThemeMeta('nes').getCardRect(0, 1));
    await phone.touchscreen.tap(tap.x + tap.width / 2, tap.y + tap.height / 2);
    await phone.waitForFunction(() => Lampa.Activity.active().component === 'full');
    assert.equal(await phone.evaluate(() => fixture.records.opened.length), 1);
    await phone.keyboard.press('Escape'); await settled(phone);
    const cdp = await mobile.newCDPSession(phone);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 310, y: 470 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 310, y: 560 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await settled(phone);
    assert.equal((await state(phone)).row, 1);
    assert.equal(await phone.evaluate(() => fixture.records.opened.length), 1, 'a swipe must not open another film');
    assert.deepEqual(errors, []);
    console.log('Browser checks passed: native-size portraits, persistent NES at menu/head edges, native Select, gallery/quick selection/reset, keyboard, fall/strike, native page/back, grid resize, trusted touch/swipe; no page errors.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
