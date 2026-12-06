// Regression check of the real vertical scroll of the "Ужасы" section.
//
// The plugin is loaded into a locally built upstream Lampa (LAMPA_PUBLIC_DIR)
// and driven with the remote keys in a real browser: every ArrowDown has to
// move the focus AND the list has to scroll — the focused card must stay
// inside the visible area of the vertical scroll.
//
//   LAMPA_PUBLIC_DIR=/path/to/lampa/build/web npm run test:horror:lampa
//
// Optional: CHROMIUM_PATH (a Chromium binary), HORROR_SCREENSHOTS (a folder).
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const publicDir = process.env.LAMPA_PUBLIC_DIR && path.resolve(process.env.LAMPA_PUBLIC_DIR);
const screenshots = process.env.HORROR_SCREENSHOTS;
const pluginPath = path.join(__dirname, '../ladd/horror.js');
const origin = 'http://lampa.test';

const MOVIES = 60;

function state(page) {
  return page.evaluate(() => {
    const comp = Lampa.Activity.active().activity.component;
    const scroll = comp.scroll;
    const body = scroll.body(true);
    const view = scroll.render(true).getBoundingClientRect();
    const focused = document.querySelector('.activity--active .selector.focus');
    const rect = focused ? focused.getBoundingClientRect() : null;
    const transform = getComputedStyle(body).transform;
    let offset = 0;
    if (transform && transform !== 'none') {
      const parts = transform.match(/matrix\(([^)]+)\)/);
      if (parts) offset = parseFloat(parts[1].split(',')[5]);
    }
    let kind = 'none';
    if (focused) {
      if (focused.classList.contains('horror-frighten-btn')) kind = 'frighten';
      else if (focused.classList.contains('horror-filter-btn')) kind = 'filter';
      else if (focused.closest('.horror-rows')) kind = 'row';
      else if (focused.classList.contains('card')) kind = 'grid';
    }
    return {
      offset: Math.round(offset),
      position: Math.round(scroll.position()),
      kind: kind,
      focusedTop: rect ? Math.round(rect.top) : null,
      focusedBottom: rect ? Math.round(rect.bottom) : null,
      viewTop: Math.round(view.top),
      viewBottom: Math.round(view.bottom),
      visible: rect ? (rect.top >= view.top - 2 && rect.bottom <= view.bottom + 2) : false,
      navFocus: Navigator.getFocusedElement() === focused,
      collection: Navigator._collection ? Navigator._collection.length : -1,
      controller: Lampa.Controller.enabled().name,
      cards: document.querySelectorAll('.activity--active .card').length
    };
  });
}

(async () => {
  assert.ok(publicDir && fs.existsSync(path.join(publicDir, 'app.js')),
    'Set LAMPA_PUBLIC_DIR to a built Lampa directory; see docs/horror.md');
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    headless: true,
    args: ['--disable-gpu']
  });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on('pageerror', error => { errors.push(error.message); console.log('PAGE ERROR', error.message); });
  async function shot(name) {
    if (!screenshots) return;
    fs.mkdirSync(screenshots, { recursive: true });
    await page.screenshot({ path: path.join(screenshots, name + '.png') });
  }

  // The real Lampa UI and runtime come from the pinned upstream source. All
  // external requests are blocked, only the catalog DATA is substituted.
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
    localStorage.setItem('helper', 'false');
    localStorage.setItem('screensaver', 'false');
    localStorage.setItem('animation', 'true');
  });

  try {
    await page.goto(origin);
    await page.waitForFunction(() => window.appready === true, null, { timeout: 30000 });
    await page.locator('.welcome').waitFor({ state: 'hidden' });

    await page.evaluate(count => {
      Lampa.Api.list = function (params, resolve) {
        const results = Array.from({ length: count }, (_, i) => ({
          id: 1000 + i, title: 'Ужас ' + (i + 1), original_title: 'Horror ' + (i + 1),
          source: 'tmdb', media_type: 'movie', poster_path: null, backdrop_path: null,
          release_date: '2025-01-01', vote_average: 7.5, overview: 'Тестовый фильм ' + (i + 1)
        }));
        setTimeout(() => resolve({ results: results, total_pages: 5, page: 1 }), 0);
      };
      Lampa.Network.silent = function (url, success) {
        if (/company\//.test(url)) return setTimeout(() => success({ logo_path: null }), 0);
        const results = Array.from({ length: 20 }, (_, i) => ({
          id: 5000 + i, title: 'Подборка ' + (i + 1), source: 'tmdb', media_type: 'movie',
          poster_path: null, release_date: '2025-02-02', vote_average: 7.1
        }));
        setTimeout(() => success({ results: results, total_pages: 1 }), 0);
      };
    }, MOVIES);

    await page.addScriptTag({ path: pluginPath });
    await page.waitForFunction(() => !!window.Lampa && !!window.Lampa.Component);
    await page.evaluate(() => Lampa.Activity.push({
      component: 'horror', source: 'tmdb', title: 'Ужасы', page: 1,
      url: 'discover/movie', genres: '27|53', query: '', filter: {}, sort_by: ''
    }));
    await page.waitForSelector('.activity--active .card', { timeout: 20000 });
    await page.waitForFunction(() => {
      const comp = Lampa.Activity.active().activity.component;
      return comp && comp.scroll && comp.scroll.position() === 0;
    });
    await page.waitForTimeout(1200);

    const start = await state(page);
    assert.equal(start.controller, 'content');
    assert.equal(start.kind, 'frighten', 'на ТВ фокус должен стоять на кнопке «Испугай меня»');
    assert.equal(start.offset, 0, 'раздел открыт, список не прокручен');
    assert.ok(start.cards >= MOVIES, 'карточки каталога не отрисованы');
    await shot('horror-start');

    // Down has to move the focus AND the list: the focused element must stay
    // inside the visible area of the vertical scroll.
    const down = [];
    let previous = start;
    for (let i = 0; i < 6; i++) {
      await page.keyboard.press('ArrowDown');
      await page.waitForTimeout(650);
      const current = await state(page);
      down.push(current);
      assert.ok(current.visible, 'фокус ушёл за пределы видимой области: ' + JSON.stringify(current));
      assert.ok(current.navFocus, 'навигатор потерял фокус: ' + JSON.stringify(current));
      assert.ok(current.offset < previous.offset,
        'список не прокрутился вниз: ' + JSON.stringify(current));
      assert.equal(current.controller, 'content');
      previous = current;
    }
    await shot('horror-down');

    // The focus has to walk through the rows of the top block and the grid.
    assert.ok(down.some(item => item.kind === 'row'), 'подборки не попали в вертикальную навигацию');
    assert.ok(down.some(item => item.kind === 'grid'), 'сетка каталога не попала в вертикальную навигацию');

    // Up has to scroll the list back.
    const up = [];
    for (let i = 0; i < 6; i++) {
      await page.keyboard.press('ArrowUp');
      await page.waitForTimeout(650);
      const current = await state(page);
      up.push(current);
      assert.ok(current.visible, 'фокус ушёл за пределы видимой области: ' + JSON.stringify(current));
      assert.ok(current.navFocus, 'навигатор потерял фокус: ' + JSON.stringify(current));
    }
    assert.ok(up[up.length - 1].offset > up[0].offset, 'список не прокрутился обратно вверх');
    assert.ok(up[up.length - 1].offset <= 0, 'верхний блок должен вернуться в поле зрения');
    await shot('horror-up');

    assert.deepEqual(errors, []);
    console.log('REAL LAMPA PASS: vertical scroll of "Ужасы" follows the remote focus ' +
      '(down ' + down.map(d => d.offset).join(', ') + ' / up ' + up.map(u => u.offset).join(', ') +
      '), the focused element stays visible, no uncaught page errors.');
  } catch (error) {
    console.log('STATE ON FAILURE', await page.evaluate(() => {
      const comp = window.Lampa && Lampa.Activity.active() && Lampa.Activity.active().activity.component;
      return {
        ready: window.appready,
        controller: window.Lampa && Lampa.Controller.enabled().name,
        activity: window.Lampa && Lampa.Activity.active().component,
        position: comp && comp.scroll ? comp.scroll.position() : null,
        cards: document.querySelectorAll('.activity--active .card').length
      };
    }).catch(() => ({})));
    await shot('horror-failure').catch(() => {});
    throw error;
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
