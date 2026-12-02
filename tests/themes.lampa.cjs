// Optional integration test against a locally built upstream Lampa (no fixture UI).
// LAMPA_PUBLIC_DIR must contain index.html, app.js, css/ and vender/.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const publicDir = process.env.LAMPA_PUBLIC_DIR && path.resolve(process.env.LAMPA_PUBLIC_DIR);
const screenshots = process.env.THEMES_SCREENSHOTS;
const pluginPath = path.join(__dirname, '../ladd/themes.js');
const origin = 'http://lampa.test';

(async () => {
  assert.ok(publicDir && fs.existsSync(path.join(publicDir, 'app.js')), 'Set LAMPA_PUBLIC_DIR to a built Lampa directory; see docs/themes-nes.md');
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, headless: true, args: ['--disable-gpu'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.setDefaultTimeout(10000);
  const errors = [];
  async function shot(name) {
    if (!screenshots) return;
    fs.mkdirSync(screenshots, { recursive: true });
    await page.screenshot({ path: path.join(screenshots, name + '.png') });
  }
  page.on('pageerror', e => { errors.push(e.message); console.log('PAGE ERROR', e.message); });
  page.on('console', m => { if (m.text().includes('[Themes]')) console.log(m.text()); });
  // The real Lampa UI and runtime come from the pinned upstream source. All
  // external requests are blocked. Only catalog DATA below is substituted.
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    const pathname = decodeURIComponent(url.pathname);
    if (url.origin === origin && !pathname.includes('..')) {
      const file = path.join(publicDir, pathname === '/' ? 'index.html' : pathname);
      if (fs.existsSync(file) && fs.statSync(file).isFile()) return route.fulfill({ path: file });
    }
    return route.fulfill({ status: 503, contentType: 'application/json', body: '{}' });
  });
  await page.addInitScript(() => {
    window.lampa_settings = {
      socket_use: false, account_use: false, account_sync: false,
      plugins_use: false, plugins_store: false, lang_use: false,
      services: false, youtube: false, geo: false, mirrors: false,
      disable_features: { remote_configuration: true, install_proxy: true, ads: true }
    };
    localStorage.setItem('language', 'ru');
    localStorage.setItem('radical_theme', 'default');
    localStorage.setItem('helper', 'false');
    localStorage.setItem('screensaver', 'false');
    localStorage.setItem('animation', 'false');
  });
  const settled = async () => page.waitForFunction(() => RadicalThemes.getThemeMeta('nes').getState().visible && RadicalThemes.getThemeMeta('nes').getState().interactive && RadicalThemes.getThemeMeta('nes').getState().motion === 'idle');
  try {
    await page.goto(origin);
    await page.waitForFunction(() => window.appready === true, null, { timeout: 20000 });
    // Activity.last() is scheduled after init; wait for startup/navigation, not
    // just appready, before opening our test catalog and gallery.
    await page.locator('.welcome').waitFor({ state: 'hidden' });
    console.log('Lampa initialized:', await page.evaluate(() => ({ version: Lampa.Manifest.app_version, controller: Lampa.Controller.enabled().name, selectMounted: !!document.querySelector('.selectbox'), selectOpened: Lampa.Select.opened() })));
    await page.evaluate(() => {
      Lampa.Api.main = function (object, resolve) {
        const lines = Array.from({ length: 4 }, (_, row) => ({
          title: 'Ряд ' + (row + 1),
          results: Array.from({ length: 12 }, (_, column) => ({
            id: 1000 + row * 12 + column,
            title: 'Тестовый фильм ' + (row * 12 + column + 1),
            original_title: 'Test movie',
            source: 'tmdb', media_type: 'movie',
            poster_path: null, backdrop_path: null,
            release_date: '2025-01-01', vote_average: 7.5,
            overview: 'Локальные тестовые данные. UI, DOM и контроллеры — настоящая Lampa.'
          }))
        }));
        setTimeout(() => resolve(lines), 0);
      };
      Lampa.Activity.push({ component: 'main', source: 'tmdb', title: 'Проверка темы' });
    });
    await page.waitForSelector('.activity--active .card');
    await page.waitForFunction(() => Lampa.Controller.enabled().name === 'items_line');
    await page.addScriptTag({ path: pluginPath });
    assert.equal(await page.evaluate(() => RadicalThemes.current()), 'default');
    await page.evaluate(() => RadicalThemes.openGallery());
    await page.locator('.rt-skin-card').first().click();
    await page.waitForFunction(() => RadicalThemes.current() === 'nes');
    assert.equal(await page.evaluate(() => RadicalThemes.getThemeMeta('nes').getState().visible), false);
    await page.keyboard.press('Escape');
    await settled();
    console.log('Selected via gallery:', await page.evaluate(() => ({ state: RadicalThemes.getThemeMeta('nes').getState(), controller: Lampa.Controller.enabled().name, selectDisplay: getComputedStyle(document.querySelector('.selectbox')).display, selectOpened: Lampa.Select.opened() })));
    await shot('nes-fullsize-real-lampa');
    const measured = await page.evaluate(() => {
      const view = Lampa.Activity.active().activity.render(true).querySelector('.card__view');
      return { width: view.offsetWidth, height: view.offsetHeight, card: RadicalThemes.getThemeMeta('nes').getState().card };
    });
    assert.ok(Math.abs(measured.width - measured.card.posterWidth) < 2);
    assert.ok(Math.abs(measured.height - measured.card.posterHeight) < 2);
    console.log('Native / NES poster size', measured);
    for (let repeat = 0; repeat < 2; repeat++) {
      await page.keyboard.press('ArrowLeft');
      await page.waitForFunction(() => Lampa.Controller.enabled().name === 'menu' && !RadicalThemes.getThemeMeta('nes').getState().interactive);
      assert.equal(await page.evaluate(() => RadicalThemes.getThemeMeta('nes').getState().visible), true);
      assert.equal(await page.locator('.wrap__left').evaluate(el => getComputedStyle(el).opacity), '1');
      assert.equal(await page.locator('.wrap__content').evaluate(el => getComputedStyle(el).opacity), '0');
      await shot('nes-fullsize-real-menu');
      await page.keyboard.press('ArrowDown');
      assert.equal(await page.evaluate(() => Lampa.Controller.enabled().name), 'menu');
      await page.keyboard.press('ArrowRight');
      await settled();
      await page.keyboard.press('ArrowUp');
      await page.waitForFunction(() => Lampa.Controller.enabled().name === 'head' && !RadicalThemes.getThemeMeta('nes').getState().interactive);
      assert.equal(await page.evaluate(() => RadicalThemes.getThemeMeta('nes').getState().visible), true);
      assert.equal(await page.locator('.head').evaluate(el => getComputedStyle(el).opacity), '1');
      await shot('nes-fullsize-real-head');
      await page.keyboard.press('ArrowDown');
      await settled();
      assert.equal(await page.evaluate(() => RadicalThemes.current()), 'nes');
    }
    await page.keyboard.press('ArrowRight');
    await settled();
    assert.equal(await page.evaluate(() => RadicalThemes.getThemeMeta('nes').getState().column), 1);
    await page.keyboard.press('ArrowDown');
    await settled();
    assert.equal(await page.evaluate(() => RadicalThemes.getThemeMeta('nes').getState().row), 1);
    await page.evaluate(() => RadicalThemes.openQuick());
    await page.waitForFunction(() => Lampa.Select.opened() && !RadicalThemes.getThemeMeta('nes').getState().interactive);
    await page.keyboard.press('Escape');
    await settled();
    assert.equal(await page.evaluate(() => Lampa.Select.opened()), false);
    assert.equal(await page.locator('.selectbox').count(), 1);
    await page.evaluate(() => RadicalThemes.openQuick());
    await page.waitForFunction(() => Lampa.Select.opened());
    // Real Lampa intentionally disables pointer events after keyboard input.
    // Continue with the remote/keyboard contract instead of forcing a click.
    await page.keyboard.press('ArrowDown');
    await page.waitForFunction(() => document.querySelectorAll('.selectbox-item')[1].classList.contains('focus'));
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => !Lampa.Select.opened());
    await settled();
    assert.equal(await page.evaluate(() => Lampa.Controller.enabled().name), 'radical_themes_nes');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => Lampa.Activity.active().component === 'full' && !RadicalThemes.getThemeMeta('nes').getState().visible);
    await page.keyboard.press('Escape'); await settled();
    assert.equal(await page.evaluate(() => RadicalThemes.getThemeMeta('nes').getState().row), 1);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForFunction(() => {
      const view = Lampa.Activity.active().activity.render(true).querySelector('.card__view');
      const card = RadicalThemes.getThemeMeta('nes').getState().card;
      return document.getElementById('rt-stage-canvas').width === 390 && card && Math.abs(card.posterWidth - view.offsetWidth) < 2 && Math.abs(card.posterHeight - view.offsetHeight) < 2;
    });
    await settled();
    await shot('nes-fullsize-real-mobile');
    await page.keyboard.press('ArrowLeft'); await settled();
    await page.keyboard.press('ArrowLeft');
    await page.waitForFunction(() => Lampa.Controller.enabled().name === 'modal' && !RadicalThemes.getThemeMeta('nes').getState().interactive);
    assert.equal(await page.evaluate(() => RadicalThemes.getThemeMeta('nes').getState().visible), true);
    await shot('nes-fullsize-real-mobile-menu');
    await page.keyboard.press('Escape'); await settled();
    await page.keyboard.press('ArrowUp'); await settled();
    await page.keyboard.press('ArrowUp');
    await page.waitForFunction(() => Lampa.Controller.enabled().name === 'head' && !RadicalThemes.getThemeMeta('nes').getState().interactive);
    const tap = await page.evaluate(() => RadicalThemes.getThemeMeta('nes').getState().card);
    await page.mouse.move(tap.x + tap.width / 2, tap.y + tap.height / 2);
    await page.mouse.click(tap.x + tap.width / 2, tap.y + tap.height / 2);
    await page.waitForFunction(() => Lampa.Activity.active().component === 'full' && !RadicalThemes.getThemeMeta('nes').getState().visible);
    await page.keyboard.press('Escape'); await settled();
    assert.deepEqual(errors, []);
    console.log('REAL LAMPA PASS: native-size posters, menu/head edges, native Select, strike/full/back, mobile menu, scene continuity. No uncaught page errors.');
  } catch (error) {
    console.log('STATE ON FAILURE', await page.evaluate(() => ({ ready: window.appready, controller: window.Lampa && Lampa.Controller.enabled().name, activity: window.Lampa && Lampa.Activity.active().component, body: document.body.className, cards: document.querySelectorAll('.card').length, theme: window.RadicalThemes && RadicalThemes.getThemeMeta('nes').getState() })).catch(() => ({})));
    await shot('nes-fullsize-real-failure').catch(() => {});
    throw error;
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
