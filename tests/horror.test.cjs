// Beta test for ladd/horror.js ("Ladd Horror").
//
// The plugin is loaded into a mock of the real Lampa 3.4.9 runtime
// (tests/horror-fixture.js) and driven through its public surface: menu
// button, settings, catalog activity, filters, rows and the "Испугай меня"
// roulette.  Everything the plugin asks Lampa for is asserted, so a change
// that breaks the real API contract fails here first.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const acorn = require('acorn');
const { JSDOM } = require('jsdom');
const createHorrorFixture = require('./horror-fixture.js');

const source = fs.readFileSync(path.join(__dirname, '../ladd/horror.js'), 'utf8');
const storeSource = fs.readFileSync(path.join(__dirname, '../ladd/store.js'), 'utf8');
const pluginVersion = (source.match(/var VERSION = '([^']+)'/) || [])[1];
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

function movie(id, title) {
  return {
    id: id,
    title: title,
    original_title: title,
    poster_path: '/p' + id + '.jpg',
    backdrop_path: '/b' + id + '.jpg',
    release_date: '2021-05-05',
    vote_average: 7.9,
    overview: 'Описание ' + title,
    media_type: 'movie',
    source: 'tmdb'
  };
}

function defaultRespond(url) {
  if (url.indexOf('search/movie') >= 0) {
    return { results: [movie(550, 'Fight Club')], page: 1, total_pages: 1 };
  }
  if (url.indexOf('discover/movie') >= 0) {
    return { results: [movie(1, 'The Thing'), movie(2, 'Hereditary')], page: 1, total_pages: 42, total_results: 84 };
  }
  if (url.indexOf('company/') >= 0) return { logo_path: '/logo.png' };
  return { results: [] };
}

function setup(t, options = {}) {
  const dom = new JSDOM('<!doctype html><html><head></head><body></body></html>', {
    url: 'https://lampa.test/', runScripts: 'outside-only', pretendToBeVisual: true
  });
  const w = dom.window;
  w.innerWidth = 1280; w.innerHeight = 720;
  const errors = [];
  w.console = { log() {}, info() {}, warn() {}, error(...args) { errors.push(args); } };
  w.requestAnimationFrame = callback => { callback(Date.now()); return 1; };
  w.HTMLCanvasElement.prototype.getContext = () => ({
    createImageData: (w2, h2) => ({ data: new Uint8ClampedArray(Math.max(1, w2 * h2 * 4)) }),
    putImageData() {}, clearRect() {}
  });
  const fixture = createHorrorFixture(w, Object.assign({ respond: defaultRespond }, options));
  w.eval(source);
  t.after(() => w.close());

  const api = {
    doc: w.document,
    win: w,
    w: w,
    fixture,
    records: fixture.records,
    Lampa: w.Lampa,
    errors,
    logs: () => (w.LAMPA_LOGS || []).filter(entry => entry.plugin === 'Horror'),
    async open() {
      w.Lampa.Activity.push({
        component: 'horror', title: 'Ужасы', source: 'tmdb', page: 1,
        url: 'discover/movie', genres: '27|53', query: '', filter: {}, sort_by: ''
      });
      await delay(30);
      return this;
    },
    topSection: () => w.document.querySelector('.horror-top-section'),
    filterButtons: () => Array.from(w.document.querySelectorAll('.horror-filter-btn')),
    filterButton: label => api.filterButtons().filter(b => b.textContent.indexOf(label) === 0)[0],
    frightenButton: () => w.document.querySelector('.horror-frighten-btn'),
    rows: () => Array.from(w.document.querySelectorAll('.horror-rows .items-line')),
    lastApiUrl: () => {
      const lists = fixture.records.requests.filter(r => r.kind === 'api.list');
      return lists.length ? lists[lists.length - 1].url : '';
    },
    press: node => {
      const event = w.document.createEvent('Event');
      event.initEvent('hover:enter', false, true);
      node.dispatchEvent(event);
      return node;
    },
    lastApiObject: () => {
      const lists = fixture.records.apiLists;
      return lists.length ? lists[lists.length - 1] : null;
    }
  };
  return api;
}

test('plugin stays ES5 (old Smart TV browsers)', () => {
  acorn.parse(source, { ecmaVersion: 5 });
  const banned = [
    [/=>/, 'arrow functions'],
    [/\bconst\s/, 'const'],
    [/\blet\s/, 'let'],
    [/\.\.\.\s*[a-zA-Z_$[{]/, 'spread/rest'],
    [/Object\.assign/, 'Object.assign'],
    [/Array\.from/, 'Array.from'],
    [/\.includes\(/, 'Array.prototype.includes'],
    [/\.startsWith\(/, 'String.prototype.startsWith'],
    [/\.repeat\(/, 'String.prototype.repeat'],
    [/\bPromise\b/, 'Promise']
  ];
  banned.forEach(([pattern, name]) => {
    assert.ok(!pattern.test(source), name + ' is not available on old Smart TV browsers');
  });
});

test('boot registers the component, the manifest, the settings and the menu button', t => {
  const h = setup(t);
  assert.equal(h.Lampa.Manifest.plugins.length, 1);
  assert.equal(h.Lampa.Manifest.plugins[0].name, 'Horror Unified');
  assert.equal(h.Lampa.Manifest.plugins[0].version, pluginVersion);
  assert.ok(h.records.components.horror, 'компонент «Ужасы» не зарегистрирован');
  assert.equal(h.records.menu.length, 1);
  assert.equal(h.records.menu[0].title, 'Ужасы');
  assert.equal(h.records.settingsComponents[0].component, 'horror_unified');
  const names = h.records.params.map(p => p.param.name);
  assert.deepEqual(names, ['horror_card_theme', 'horror_fx', 'horror_show_in_menu']);
  // Lampa reads values[name][key] for select params — an empty values map breaks the settings screen.
  h.records.params.forEach(p => {
    if (p.param.type === 'select') {
      assert.ok(p.param.values && Object.keys(p.param.values).length, p.param.name + ': values пустые');
    }
  });
  assert.ok(h.doc.getElementById('horror-unified-styles'));
  assert.ok(h.doc.getElementById('horror-themes-styles'));
  assert.ok(h.records.notices.some(text => text.indexOf('Хоррор') >= 0));
});

test('the store catalog shows the same version as the plugin', () => {
  const match = storeSource.match(/id: 'horror'[\s\S]*?version: '([^']+)'/);
  assert.ok(match, 'плагин «Ужасы» не найден в каталоге магазина');
  assert.equal(match[1], pluginVersion);
});

test('double load does not register the plugin twice', t => {
  const h = setup(t);
  h.win.eval(source);
  assert.equal(h.records.components.horror ? 1 : 0, 1);
  assert.equal(h.records.menu.length, 1);
  assert.equal(h.Lampa.Manifest.plugins.length, 1);
});

test('catalog request uses the horror genre filter and keeps the Lampa URL contract', async t => {
  const h = setup(t);
  await h.open();
  const url = h.lastApiUrl();
  assert.ok(url.indexOf('/3/discover/movie?') >= 0, url);
  assert.ok(url.indexOf('with_genres=27%7C53') >= 0 || url.indexOf('with_genres=27|53') >= 0, url);
  assert.ok(url.indexOf('page=1') >= 0, url);
  assert.ok(url.indexOf('language=ru') >= 0, url);
  assert.equal(h.records.router.length, 0);
});

test('the catalog screen shows the filter bar, the roulette button and the rows', async t => {
  const h = setup(t);
  await h.open();
  assert.ok(h.topSection(), 'нет блока «Ужасы»');
  const labels = h.filterButtons().map(b => b.textContent);
  assert.deepEqual(labels, ['Жанр', 'Язык', 'Поджанр', 'Студия', 'Поиск']);
  assert.ok(h.frightenButton(), 'нет кнопки «Испугай меня»');
  assert.equal(h.rows().length, 3, 'ожидались три ряда подборок');
  // The buttons must be reachable with the remote.
  const selectors = h.topSection().querySelectorAll('.selector');
  assert.ok(selectors.length >= 6, 'кнопки не помечены классом selector');
});

test('on a TV the roulette button takes the focus when the screen opens', async t => {
  const h = setup(t);
  await h.open();
  await delay(200);
  assert.equal(h.records.focus, h.frightenButton(), 'фокус не на кнопке «Испугай меня»');
});

test('genre filter re-queries the catalog with a single genre', async t => {
  const h = setup(t);
  await h.open();
  h.press(h.filterButton('Жанр'));
  const select = h.fixture.lastSelect();
  assert.equal(select.title, 'Жанр');
  assert.deepEqual(Array.from(select.items, i => i.title), ['Все', 'Ужасы', 'Триллеры']);
  h.fixture.selectItem('Ужасы');
  await delay(30);
  const url = h.lastApiUrl();
  assert.ok(url.indexOf('with_genres=27&') >= 0 || url.endsWith('with_genres=27'), url);
  assert.ok(url.indexOf('27|53') < 0, 'старый жанр остался в запросе: ' + url);
  assert.equal(h.filterButton('Жанр').textContent, 'Жанр: Ужасы');
});

test('language filter is sent as with_original_language', async t => {
  const h = setup(t);
  await h.open();
  h.press(h.filterButton('Язык'));
  const select = h.fixture.lastSelect();
  assert.equal(select.title, 'Язык');
  h.fixture.selectItem('Японский');
  h.fixture.selectBack();
  await delay(30);
  const url = h.lastApiUrl();
  assert.ok(url.indexOf('with_original_language=ja') >= 0, url);
  assert.equal(h.filterButton('Язык').textContent, 'Язык1');
});

test('subgenre filter is sent as with_keywords', async t => {
  const h = setup(t);
  await h.open();
  h.press(h.filterButton('Поджанр'));
  const select = h.fixture.lastSelect();
  assert.equal(select.title, 'Поджанр');
  h.fixture.selectItem('Зомби');
  h.fixture.selectBack();
  await delay(30);
  const url = h.lastApiUrl();
  assert.ok(url.indexOf('with_keywords=12377') >= 0, url);
});

test('studio filter adds the company and sorts by release date', async t => {
  const h = setup(t);
  await h.open();
  h.press(h.filterButton('Студия'));
  const select = h.fixture.lastSelect();
  assert.equal(select.title, 'Студия');
  assert.ok(select.items.some(i => i.title === 'Blumhouse'));
  h.fixture.selectItem('Blumhouse');
  await delay(30);
  const url = h.lastApiUrl();
  assert.ok(url.indexOf('with_companies=3172') >= 0, url);
  assert.ok(url.indexOf('sort_by=primary_release_date.asc') >= 0, url);
});

test('search switches the request to search/movie', async t => {
  const h = setup(t);
  await h.open();
  h.press(h.filterButton('Поиск'));
  const input = h.records.inputs[h.records.inputs.length - 1];
  assert.ok(input, 'окно поиска не открылось');
  input.callback('  Оно  ');
  await delay(30);
  const url = h.lastApiUrl();
  assert.ok(url.indexOf('/3/search/movie?') >= 0, url);
  assert.ok(url.indexOf('query=%D0%9E%D0%BD%D0%BE') >= 0, url);
  assert.ok(url.indexOf('with_genres') < 0, 'в поиске не должно быть жанров: ' + url);
});

test('reset button clears every filter', async t => {
  const h = setup(t);
  await h.open();
  h.press(h.filterButton('Жанр'));
  h.fixture.selectItem('Ужасы');
  await delay(30);
  const reset = h.filterButton('Сбросить');
  assert.ok(reset, 'нет кнопки сброса');
  h.press(reset);
  await delay(30);
  assert.ok(h.lastApiUrl().indexOf('with_genres=27|53') >= 0, h.lastApiUrl());
  assert.equal(h.filterButton('Сбросить'), undefined);
});

test('rows offer the «Ещё» button and open the full category', async t => {
  const h = setup(t);
  await h.open();
  const more = h.doc.querySelectorAll('.items-line__more');
  assert.equal(more.length, 2, 'в рядах рекомендаций и новинок нет кнопки «Ещё»');
  h.press(more[0]);
  const activity = h.records.activities[h.records.activities.length - 1];
  assert.equal(activity.component, 'category_full');
  assert.ok(String(activity.object.url).indexOf('discover/movie') >= 0);
});

test('collection cards open the horror catalog with the collection keywords', async t => {
  const h = setup(t);
  await h.open();
  const line = h.rows()[2];
  const card = line.querySelector('.card');
  assert.ok(card, 'нет карточек в ряду подборок');
  h.press(card);
  await delay(30);
  const activity = h.records.activities[h.records.activities.length - 1];
  assert.equal(activity.component, 'horror');
  assert.ok(activity.object.filter.with_keywords, 'не применены ключевые слова подборки');
});

test('roulette searches TMDB and offers the found film', async t => {
  const h = setup(t);
  await h.open();
  h.press(h.frightenButton());
  await delay(50);
  const modal = h.fixture.lastModal();
  assert.ok(modal, 'модальное окно рулетки не открылось');
  assert.ok(String(modal.title).indexOf('Тебе попался') >= 0, modal.title);
  assert.deepEqual(Array.from(modal.buttons, b => b.name), ['🎲 Ещё раз', '🎬 Смотреть', 'Закрыть']);
  const search = h.records.requests.filter(r => r.url.indexOf('search/movie') >= 0);
  assert.ok(search.length >= 1, 'TMDB не запрашивался');
  assert.ok(search[0].url.indexOf('api_key=') >= 0, 'ключ TMDB не подставлен');
});

test('roulette "Смотреть" opens the film card', async t => {
  const h = setup(t);
  await h.open();
  h.press(h.frightenButton());
  await delay(50);
  const modal = h.fixture.lastModal();
  modal.buttons[1].onSelect();
  await delay(30);
  const activity = h.records.activities[h.records.activities.length - 1];
  assert.equal(activity.component, 'full');
  assert.equal(activity.object.id, 550);
});

test('card themes and effects are applied on the horror screen only', async t => {
  const h = setup(t);
  await h.open();
  const theme = h.records.params.filter(p => p.param.name === 'horror_card_theme')[0];
  const fx = h.records.params.filter(p => p.param.name === 'horror_fx')[0];
  assert.equal(h.doc.body.classList.contains('horror-page'), true);
  theme.onChange('blood_moon');
  assert.equal(h.doc.body.getAttribute('data-horror-theme'), 'blood_moon');
  fx.onChange('all');
  assert.ok(h.doc.body.getAttribute('data-horror-fx'), 'эффекты не применились');
  theme.onChange('none');
  assert.equal(h.doc.body.getAttribute('data-horror-theme'), null);
});

test('effects are limited to the safe set on a TV', async t => {
  const h = setup(t, { tv: true });
  await h.open();
  const fx = h.records.params.filter(p => p.param.name === 'horror_fx')[0];
  fx.onChange('all');
  const applied = h.doc.body.getAttribute('data-horror-fx') || '';
  assert.ok(applied, 'эффекты не применились');
  applied.split(/\s+/).filter(Boolean).forEach(token => {
    assert.ok(['vignette', 'scanline'].indexOf(token) >= 0, 'небезопасный эффект на ТВ: ' + token);
  });
});

test('the plugin writes structured entries into the shared log', async t => {
  const h = setup(t);
  await h.open();
  const entries = h.logs();
  assert.ok(entries.length > 0, 'нет записей в LAMPA_LOGS');
  assert.ok(entries.some(e => e.text.indexOf('Плагин запущен') >= 0));
  assert.ok(entries.every(e => e.plugin === 'Horror'));
  assert.ok(entries.every(e => typeof e.level === 'string' && typeof e.t === 'number'));
});

test('the menu button can be switched off from the settings', async t => {
  const h = setup(t);
  const trigger = h.records.params.filter(p => p.param.name === 'horror_show_in_menu')[0];
  trigger.onChange('false');
  assert.equal(h.doc.querySelectorAll('.menu .menu__item').length, 0);
  trigger.onChange('true');
  assert.equal(h.doc.querySelectorAll('.menu .menu__item').length, 1);
});

test('menu button opens the horror catalog', async t => {
  const h = setup(t);
  h.records.menu[0].action();
  await delay(30);
  const activity = h.records.activities[h.records.activities.length - 1];
  assert.equal(activity.component, 'horror');
});

test('an empty answer shows the empty screen with a filter reset button', async t => {
  const h = setup(t, {
    respond: url => (url.indexOf('discover/movie') >= 0 ? { results: [], page: 1, total_pages: 0 } : { results: [] })
  });
  await h.open();
  assert.ok(h.doc.querySelector('.empty'), 'нет пустого экрана');
  const reset = h.doc.querySelector('.empty .simple-button');
  assert.ok(reset, 'нет кнопки «Сбросить фильтры»');
  h.press(reset);
  await delay(30);
  assert.ok(h.lastApiUrl().indexOf('with_genres=27|53') >= 0, h.lastApiUrl());
});

test('the next page is requested with the increased page number', async t => {
  const h = setup(t);
  await h.open();
  const instance = h.records.activities[h.records.activities.length - 1].instance;
  const before = h.records.apiLists.length;
  instance.object.page = 2;
  instance.emit('next', () => {}, () => {});
  await delay(30);
  assert.equal(h.records.apiLists.length, before + 1);
  assert.equal(h.lastApiObject().page, 2);
});

test('returning to the screen does not steal the focus from the cards', async t => {
  const h = setup(t);
  await h.open();
  await delay(200);
  assert.equal(h.records.focus, h.frightenButton());
  h.records.focus = 'sentinel';
  const instance = h.records.activities[h.records.activities.length - 1].instance;
  instance.start();
  await delay(200);
  assert.equal(h.records.focus, 'sentinel', 'фокус снова увели на кнопку рулетки');
});

test('the horror page class is dropped when the screen is closed', async t => {
  const h = setup(t);
  await h.open();
  assert.equal(h.doc.body.classList.contains('horror-page'), true);
  h.Lampa.Activity.backward();
  await delay(30);
  assert.equal(h.doc.body.classList.contains('horror-page'), false);
});

test('the plugin waits for Lampa and boots as soon as it appears', async t => {
  const dom = new JSDOM('<!doctype html><html><head></head><body></body></html>', {
    url: 'https://lampa.test/', runScripts: 'outside-only', pretendToBeVisual: true
  });
  const w = dom.window;
  w.console = { log() {}, info() {}, warn() {}, error() {} };
  w.eval(source);
  const fixture = createHorrorFixture(w, { respond: defaultRespond });
  await delay(300);
  assert.ok(fixture.records.components.horror, 'плагин не запустился после появления Lampa');
  assert.equal(fixture.records.menu.length, 1);
  w.close();
});

test('studio logos are loaded and shown in the studio filter', async t => {
  const h = setup(t);
  await h.open();
  await delay(60);
  h.press(h.filterButton('Студия'));
  const select = h.fixture.lastSelect();
  const blumhouse = Array.from(select.items).filter(i => i.title === 'Blumhouse')[0];
  assert.ok(blumhouse.thumbnail, 'логотип студии не загрузился');
  assert.ok(blumhouse.template === 'selectbox_icon');
});

test('cards in the rows open the film page', async t => {
  const h = setup(t);
  await h.open();
  const card = h.rows()[0].querySelector('.card');
  assert.ok(card, 'в ряду нет карточек');
  h.press(card);
  const activity = h.records.activities[h.records.activities.length - 1];
  assert.equal(activity.component, 'full');
  assert.equal(activity.object.id, 1);
  assert.equal(activity.object.source, 'tmdb');
});

test('heavy effects and card animations are available on a desktop only', async t => {
  const tv = setup(t, { tv: true });
  const tvCss = tv.doc.getElementById('horror-unified-styles').textContent;
  assert.ok(tvCss.indexOf('hfx-card-shake') < 0, 'на ТВ включены анимации карточек');
  assert.ok(tvCss.indexOf('hfx-fx-noise') < 0);
  await tv.open();
  const tvFx = tv.records.params.filter(p => p.param.name === 'horror_fx')[0];
  tvFx.onChange('all');
  const tvApplied = (tv.doc.body.getAttribute('data-horror-fx') || '').split(/\s+/).filter(Boolean);
  assert.deepEqual(tvApplied, ['vignette', 'scanline']);

  const desktop = setup(t, { tv: false });
  const css = desktop.doc.getElementById('horror-unified-styles').textContent;
  assert.ok(css.indexOf('hfx-card-shake') >= 0, 'на компьютере нет анимации карточек');
  assert.ok(css.indexOf('.horror-fx-canvas') >= 0, 'на компьютере нет шума');
  await desktop.open();
  const fx = desktop.records.params.filter(p => p.param.name === 'horror_fx')[0];
  fx.onChange('all');
  const applied = (desktop.doc.body.getAttribute('data-horror-fx') || '').split(/\s+/).filter(Boolean);
  assert.ok(applied.indexOf('noise') >= 0, 'шум не включился на компьютере: ' + applied.join(','));
});

test('the roulette reports a failure when TMDB finds nothing', async t => {
  const h = setup(t, {
    respond: url => {
      if (url.indexOf('search/movie') >= 0) return { results: [] };
      return defaultRespond(url);
    }
  });
  await h.open();
  h.press(h.frightenButton());
  await delay(120);
  assert.ok(h.records.notices.some(text => text.indexOf('Не удалось найти фильм') >= 0),
    'нет уведомления об ошибке: ' + JSON.stringify(h.records.notices));
});

test('the rows are hidden when TMDB does not answer', async t => {
  const h = setup(t, {
    respond: url => {
      if (url.indexOf('discover/movie') >= 0) return { __error: new Error('network down') };
      return defaultRespond(url);
    }
  });
  await h.open();
  const hidden = Array.from(h.doc.querySelectorAll('.horror-row-slot')).filter(s => s.style.display === 'none');
  assert.equal(hidden.length, 3, 'пустые ряды не скрыты');
});

test('the «Ещё» button survives the cached rows', async t => {
  const h = setup(t);
  await h.open();
  h.Lampa.Activity.backward();
  await h.open();
  const more = h.doc.querySelectorAll('.items-line__more');
  assert.equal(more.length, 2, 'в рядах из кеша пропала кнопка «Ещё»');
});

/* ------------------------------------------------------------------ *
 *  Вертикальная прокрутка раздела «Ужасы» на пульте
 * ------------------------------------------------------------------ */

// Lampa помечает сфокусированный элемент классом focus только на ТВ.
function focusNode(w, node) {
  const event = w.document.createEvent('Event');
  event.initEvent('hover:focus', false, true);
  node.dispatchEvent(event);
  return node;
}

function categoryInstance(h) {
  const activities = h.records.activities;
  return activities[activities.length - 1].instance;
}

function gridCards(h) {
  const body = categoryInstance(h).body;
  return Array.from(body.children).filter(node => node.classList.contains('card'));
}

test('focus on a row card scrolls the section down', async t => {
  const h = setup(t);
  await h.open();
  const card = h.rows()[0].querySelector('.card');
  assert.ok(card, 'в ряду подборок нет карточек');
  h.records.scrollUpdates.length = 0;
  focusNode(h.win, card);
  assert.equal(h.records.scrollUpdates.length, 1, 'карточка подборки не повела за собой скролл');
  assert.equal(h.records.scrollUpdates[0].elem, card, 'скролл ведёт не за той карточкой');
  assert.equal(h.records.scrollUpdates[0].tocenter, false, 'вертикальный скролл не центрируется');
});

test('focus on the top block buttons scrolls the whole block into view', async t => {
  const h = setup(t);
  await h.open();
  h.records.scrollUpdates.length = 0;
  focusNode(h.win, h.frightenButton());
  assert.equal(h.records.scrollUpdates.length, 1, 'кнопка «Испугай меня» не повела за собой скролл');
  assert.equal(h.records.scrollUpdates[0].elem, h.topSection(), 'скролл должен показать верхний блок целиком');

  h.records.scrollUpdates.length = 0;
  focusNode(h.win, h.filterButton('Жанр'));
  assert.equal(h.records.scrollUpdates.length, 1, 'кнопка фильтра не повела за собой скролл');
  assert.equal(h.records.scrollUpdates[0].elem, h.topSection());
});

test('the top block returns to the navigator collection after Lampa rebuilds it', async t => {
  const h = setup(t);
  await h.open();
  const card = h.rows()[0].querySelector('.card');
  focusNode(h.win, card);
  card.classList.add('focus');
  // Lampa после каждой прокрутки собирает коллекцию заново — только из карточек сетки.
  h.fixture.navigator.setCollection([]);
  categoryInstance(h).emit('scroll');
  assert.ok(h.fixture.navigator._collection.indexOf(card) >= 0, 'карточка подборки выпала из коллекции');
  assert.ok(h.fixture.navigator._collection.indexOf(h.frightenButton()) >= 0, 'кнопка «Испугай меня» выпала из коллекции');
  assert.ok(h.fixture.navigator._collection.indexOf(h.filterButton('Жанр')) >= 0, 'кнопки фильтров выпали из коллекции');
  assert.equal(h.fixture.navigator.getFocusedElement(), card, 'фокус не восстановлен на карточке подборки');
});

test('focus in the grid releases the top block focus', async t => {
  const h = setup(t);
  await h.open();
  const rowCard = h.rows()[0].querySelector('.card');
  focusNode(h.win, rowCard);
  rowCard.classList.add('focus');
  categoryInstance(h).emit('scroll');
  assert.equal(h.fixture.navigator.getFocusedElement(), rowCard, 'фокус не восстановлен на карточке подборки');
  const gridCard = gridCards(h)[0];
  assert.ok(gridCard, 'в сетке раздела нет карточек');
  focusNode(h.win, gridCard);
  gridCard.classList.add('focus');
  rowCard.classList.remove('focus');
  // Lampa ставит фокус на последнюю карточку сетки — плагин его не должен перебивать.
  h.fixture.navigator.focused(gridCard);
  categoryInstance(h).emit('scroll');
  assert.equal(h.fixture.navigator.getFocusedElement(), gridCard, 'фокус вернулся в верхний блок');
});
