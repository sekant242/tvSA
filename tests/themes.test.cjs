const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const acorn = require('acorn');
const { JSDOM } = require('jsdom');
const createFixture = require('./lampa-fixture.js');
const source = fs.readFileSync(path.join(__dirname, '../ladd/themes.js'), 'utf8');
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

function setup(t, options = {}) {
  const dom = new JSDOM('<!doctype html><html><head></head><body></body></html>', {
    url: 'https://lampa.test/', runScripts: 'outside-only', pretendToBeVisual: true
  });
  const w = dom.window;
  const themeId = options.theme || 'nes';
  w.innerWidth = 1280; w.innerHeight = 720;
  let time = 0, nextFrame = 0, maxPending = 0;
  const frames = new Map(), errors = [];
  w.console = { log() {}, info() {}, warn() {}, error(...args) { errors.push(args); } };
  w.requestAnimationFrame = callback => {
    const id = ++nextFrame; frames.set(id, callback);
    maxPending = Math.max(maxPending, frames.size); return id;
  };
  w.cancelAnimationFrame = id => frames.delete(id);
  const contexts = [];
  w.HTMLCanvasElement.prototype.getContext = function () {
    if (options.noCanvas) return null;
    if (!this.testContext) {
      this.testContext = {
        draws: 0, posters: [], save() {}, restore() {}, setTransform() {}, translate() {}, scale() {},
        fillRect() {}, beginPath() {}, rect() {}, clip() {},
        drawImage(...args) {
          this.draws++;
          if (options.nativeCard && args[0].tagName === 'IMG' && args.length === 9) this.posters.push(args.slice(1));
        }
      };
      contexts.push(this.testContext);
    }
    return this.testContext;
  };
  w.HTMLCanvasElement.prototype.getBoundingClientRect = () => ({ left: 0, top: 0, width: w.innerWidth, height: w.innerHeight });
  w.Image = class {
    set src(value) {
      this._src = value; this.complete = !!value;
      this.naturalWidth = value && !options.imagesFail ? 240 : 0;
      this.naturalHeight = value && !options.imagesFail ? 160 : 0;
    }
    get src() { return this._src; }
  };
  const fixture = createFixture(w, { test: true, saved: 'nes', ...options });
  if (options.nativeCard) {
    for (const card of fixture.root.querySelectorAll('.card')) {
      const view = card.querySelector('.card__view');
      Object.defineProperty(view, 'offsetWidth', { get: () => options.nativeCard.width });
      Object.defineProperty(view, 'offsetHeight', { get: () => options.nativeCard.height });
      Object.defineProperty(card, 'offsetHeight', { get: () => options.nativeCard.height + 48 });
      const image = card.querySelector('.card__img');
      Object.defineProperty(image, 'naturalWidth', { value: 240 });
      Object.defineProperty(image, 'naturalHeight', { value: 360 });
      Object.defineProperty(image, 'complete', { value: true });
      // Focus transforms must not change the measured poster dimensions.
      view.getBoundingClientRect = () => ({ width: options.nativeCard.width * 1.1, height: options.nativeCard.height * 1.1 });
    }
  }
  w.eval(source);
  const api = w.RadicalThemes;
  const state = () => JSON.parse(JSON.stringify(api.getThemeMeta(themeId).getState()));
  function step(ms = 16) {
    time += ms;
    const next = [...frames.values()]; frames.clear();
    for (const callback of next) callback(time);
  }
  function advance(ms) { for (let elapsed = 0; elapsed < ms; elapsed += 16) step(); }
  async function flush() { await delay(65); step(); }
  function touch(type, x, y) {
    const e = new w.Event(type, { cancelable: true });
    e.touches = type === 'touchstart' ? [{ clientX: x, clientY: y }] : [];
    e.changedTouches = [{ clientX: x, clientY: y }];
    canvas().dispatchEvent(e); return e;
  }
  const canvas = () => w.document.getElementById('rt-stage-canvas');
  t.after(() => { api.reset(true); w.close(); });
  step();
  return { w, api, fixture, state, step, advance, flush, touch, canvas, frames, contexts, errors, maxPending: () => maxPending };
}

test('plugin remains ES5 and embeds the exact optimized RGBA sheet', () => {
  acorn.parse(source, { ecmaVersion: 5 });
  const match = source.match(/var SPRITE_DATA = 'data:image\/png;base64,([^']+)'/);
  assert.ok(match);
  const image = Buffer.from(match[1], 'base64');
  assert.deepEqual(image, fs.readFileSync(path.join(__dirname, '../ladd/assets/nes-character.png')));
  assert.equal(image.readUInt32BE(16), 240); assert.equal(image.readUInt32BE(20), 160);
  assert.equal(image[25], 6, 'RGBA alpha must be retained');
});

test('registry, saved selection, duplicate-load guard and default opt-in', t => {
  const h = setup(t, { saved: 'default' });
  assert.deepEqual(Array.from(h.api.list()), ['nes', 'monsters', 'tv']);
  assert.equal(h.api.version, '4.5.0');
  assert.equal(h.api.current(), 'default');
  assert.equal(h.w.document.body.classList.contains('rt-canvas-active'), false);
  h.api.apply('nes', true);
  assert.equal(h.fixture.store.radical_theme, 'nes');
  assert.equal(h.w.localStorage.getItem('lampa_radical_theme_active'), 'nes');
  assert.equal(h.w.Lampa.Controller.enabled().name, 'radical_themes_nes');
  const count = h.w.Lampa.SettingsApi.params.length;
  h.w.eval(source);
  assert.equal(h.w.Lampa.SettingsApi.params.length, count);
  assert.equal(h.w.document.querySelectorAll('#rt-stage-canvas').length, 1);
});

test('right/left run, down falls with acceleration, up jumps', async t => {
  const h = setup(t);
  await h.flush();
  const start = h.state();
  h.fixture.trigger('right');
  assert.equal(h.state().column, 1); assert.equal(h.state().motion, 'run');
  assert.equal(h.fixture.root.querySelectorAll('.card.focus').length, 1);
  h.advance(80); assert.ok(h.state().x > start.x && h.state().x < start.x + 172);
  h.advance(500); assert.equal(h.state().motion, 'idle');
  h.fixture.trigger('down');
  assert.equal(h.state().row, 1); assert.equal(h.state().motion, 'fall');
  assert.equal(h.fixture.root.querySelectorAll('.card.focus').length, 1);
  h.advance(96); const first = h.state().y - start.y;
  h.advance(96); const second = h.state().y - start.y - first;
  assert.ok(first > 0 && second > first, 'fall is gravity-driven, not a row teleport');
  h.advance(500); const bottom = h.state().y;
  h.fixture.trigger('up'); assert.equal(h.state().motion, 'jump');
  h.advance(80); assert.ok(h.state().y < bottom);
  h.advance(600); assert.equal(h.state().y, start.y);
  h.fixture.trigger('left'); h.advance(500); assert.equal(h.state().column, 0);
  assert.ok(h.fixture.records.nativeRows.includes(1), 'native row scroll/pagination was notified');
  assert.equal(h.errors.length, 0);
});

test('unequal row lengths clamp and remember the requested column; rapid input stays finite', t => {
  const h = setup(t, { counts: [8, 2, 8] });
  for (let i = 0; i < 6; i++) h.fixture.trigger('right');
  assert.equal(h.state().column, 6);
  h.fixture.trigger('down'); assert.equal(h.state().column, 1);
  h.fixture.trigger('down'); assert.equal(h.state().column, 6);
  h.fixture.trigger('down'); assert.equal(h.state().row, 2);
  for (let i = 0; i < 25; i++) h.fixture.trigger('right');
  assert.equal(h.state().column, 7);
  h.advance(800);
  assert.equal(h.state().motion, 'idle');
  assert.ok(Number.isFinite(h.state().x) && Number.isFinite(h.state().y));
});

test('OK performs a single strike, coin and native activation, then returns to the same card', async t => {
  const h = setup(t);
  h.fixture.trigger('right'); h.advance(500);
  const selected = h.state().title;
  h.fixture.trigger('enter');
  assert.equal(h.state().motion, 'strike');
  for (let i = 0; i < 10; i++) h.fixture.trigger('enter');
  h.fixture.trigger('right'); // Locked only while the short strike is pending.
  h.advance(240);
  assert.equal(h.fixture.records.opened.length, 0);
  assert.equal(h.state().column, 1);
  h.advance(80); assert.equal(h.state().coins, 1);
  h.advance(400); assert.equal(h.fixture.records.opened.length, 1);
  assert.equal(h.fixture.active().component, 'full');
  await h.flush();
  assert.equal(h.canvas().style.display, 'none');
  assert.equal(h.w.document.body.classList.contains('rt-canvas-active'), false);
  h.fixture.trigger('back'); await h.flush();
  assert.equal(h.state().visible, true);
  assert.equal(h.state().title, selected);
  assert.equal(h.state().column, 1);
  assert.equal(h.w.Lampa.Controller.enabled().name, 'radical_themes_nes');
});

test('menu/head/dialog/settings keep the backdrop but own input and cancel delayed strikes', async t => {
  const h = setup(t);
  h.fixture.trigger('left'); await h.flush();
  assert.equal(h.w.Lampa.Controller.enabled().name, 'menu');
  assert.equal(h.canvas().style.display, 'block');
  assert.equal(h.state().interactive, false);
  h.fixture.trigger('back'); await h.flush();
  assert.equal(h.state().visible, true);
  assert.equal(h.state().interactive, true);
  h.fixture.trigger('up'); await h.flush();
  assert.equal(h.w.Lampa.Controller.enabled().name, 'head');
  assert.equal(h.state().visible, true);
  assert.equal(h.state().interactive, false);
  assert.ok(h.w.document.body.classList.contains('rt-native-head'));
  h.fixture.trigger('down'); await h.flush();
  assert.equal(h.w.document.body.classList.contains('rt-native-head'), false);
  for (const type of ['modal', 'settings']) {
    h.fixture.trigger('enter'); h.advance(100);
    h.fixture.showOverlay(type); await h.flush();
    assert.equal(h.state().visible, true);
    assert.equal(h.state().interactive, false);
    assert.equal(h.w.Lampa.Controller.enabled().name, type);
    h.advance(1000); assert.equal(h.fixture.records.opened.length, 0);
    h.fixture.trigger('back'); await h.flush();
    assert.equal(h.state().visible, true);
    assert.equal(h.state().interactive, true);
  }
});

test('Back and long OK cancel pending activation and dispatch only native actions', async t => {
  const h = setup(t, { openFilms: false });
  h.fixture.trigger('enter'); h.advance(160);
  h.fixture.trigger('long'); h.advance(1000);
  assert.equal(h.fixture.records.longs.length, 1); assert.equal(h.fixture.records.opened.length, 0);
  h.fixture.trigger('enter'); h.advance(100);
  h.fixture.trigger('back'); await h.flush(); h.advance(1000);
  assert.equal(h.fixture.records.backward, 1); assert.equal(h.fixture.records.opened.length, 0);
  assert.equal(h.state().visible, true, 'Back at the root must not freeze the scene');
});

test('click runs to the target before striking; touch swipes and synthetic click suppression', async t => {
  const h = setup(t, { openFilms: false });
  const target = h.api.getThemeMeta('nes').getCardRect(0, 2);
  const clientX = target.x + target.width / 2, clientY = target.y + target.height / 2;
  h.canvas().dispatchEvent(new h.w.MouseEvent('click', { clientX, clientY }));
  assert.equal(h.state().column, 2); assert.equal(h.state().motion, 'run');
  h.advance(100); assert.equal(h.fixture.records.opened.length, 0);
  h.advance(1200); assert.equal(h.fixture.records.opened.length, 1);
  await h.flush();
  h.touch('touchstart', 500, 450); h.touch('touchend', 500, 530);
  assert.equal(h.state().row, 1); assert.equal(h.state().motion, 'fall');
  h.advance(700);
  h.touch('touchstart', 600, 500); h.touch('touchend', 500, 500);
  assert.equal(h.state().column, 3);
  h.advance(700);
  // Footer OK is always accessible on touch devices.
  const x = h.w.innerWidth * 4.5 / 6, y = 704;
  h.touch('touchstart', x, y); h.touch('touchend', x, y);
  h.canvas().dispatchEvent(new h.w.MouseEvent('click', { clientX: x, clientY: y }));
  h.advance(800);
  assert.equal(h.fixture.records.opened.length, 2);
});

test('catalog cache, appended rows/cards, visibility-once, and no cross-activity leakage', async t => {
  const h = setup(t, { counts: [4, 3] });
  await h.flush();
  const initial = h.api.host.collectCatalog();
  h.advance(500);
  assert.equal(h.api.host.collectCatalog(), initial, 'DOM is not rescanned every animation frame');
  const body = h.fixture.rows[0].querySelector('.items-line__body');
  const added = h.fixture.makeCard(0, 4); body.appendChild(added);
  // Hidden by Lampa's lazy layer, not removed from the catalog.
  h.fixture.rows[1].style.visibility = 'hidden';
  await h.flush();
  const next = h.api.host.collectCatalog();
  assert.equal(next.length, 2); assert.equal(next[0].films.length, 5);
  assert.notEqual(next, initial);
  h.fixture.trigger('right'); h.fixture.trigger('left'); h.fixture.trigger('right');
  const card = next[0].films[1].el;
  assert.equal(h.fixture.records.visible.filter(el => el === card).length, 1);
  h.w.Lampa.Activity.push({ component: 'full', title: 'Другой экран' });
  await h.flush();
  assert.equal(h.api.host.collectCatalog().length, 0);
  assert.equal(h.state().visible, false);
});

test('plain grids are grouped into real rows and reflow retains the selected element', async t => {
  const h = setup(t, { counts: [8], nativeLines: false });
  const root = h.fixture.root;
  const cards = Array.from(root.querySelectorAll('.card'));
  root.innerHTML = '';
  let columns = 4;
  cards.forEach((card, i) => {
    card.getBoundingClientRect = () => ({ width: 160, height: 240, left: (i % columns) * 180, top: Math.floor(i / columns) * 280 - (card.classList.contains('focus') ? 20 : 0) });
    Object.defineProperty(card, 'offsetParent', { get: () => root });
    Object.defineProperty(card, 'offsetTop', { get: () => Math.floor(i / columns) * 280 });
    root.appendChild(card);
  });
  await h.flush();
  assert.equal(h.api.host.collectCatalog().length, 2);
  h.fixture.trigger('right'); h.fixture.trigger('right'); h.fixture.trigger('down');
  h.advance(800); await h.flush(); const title = h.state().title;
  assert.equal(h.api.host.collectCatalog().length, 2, 'focus lift must not split grid rows');
  assert.equal(h.state().row, 1); assert.equal(h.state().column, 2);
  columns = 2; h.w.innerWidth = 390; h.w.innerHeight = 844;
  h.w.dispatchEvent(new h.w.Event('resize')); await h.flush();
  assert.equal(h.api.host.collectCatalog().length, 4);
  assert.equal(h.state().title, title); assert.equal(h.state().row, 3); assert.equal(h.state().column, 0);
  const card = h.state().card;
  assert.equal(h.state().x, 48 + card.width / 2);
  assert.equal(h.state().y, 72 + 3 * (32 + card.height + 80 + 32) + 32 + card.height + 80);
  assert.ok(card.y >= 65 && card.y + card.height < 844 - 54, 'selected full-size card fits after reflow');
  assert.equal(h.canvas().width, 390); assert.equal(h.canvas().height, 844);
});

test('visibilitychange stops the loop and cancels a queued opening', async t => {
  const h = setup(t, { openFilms: false });
  h.fixture.trigger('enter'); h.advance(100);
  Object.defineProperty(h.w.document, 'hidden', { configurable: true, value: true });
  h.w.document.dispatchEvent(new h.w.Event('visibilitychange'));
  assert.equal(h.frames.size, 0); assert.equal(h.state().visible, false);
  h.advance(2000); assert.equal(h.fixture.records.opened.length, 0);
  Object.defineProperty(h.w.document, 'hidden', { configurable: true, value: false });
  h.w.document.dispatchEvent(new h.w.Event('visibilitychange')); await h.flush();
  assert.equal(h.state().visible, true); assert.equal(h.frames.size, 1);
});

test('reset/reapply cleans every scoped listener and keeps exactly one RAF loop', async t => {
  const h = setup(t);
  for (let i = 0; i < 8; i++) {
    h.api.host.refresh(); h.api.host.refresh(); await h.flush();
    h.fixture.trigger('enter'); h.advance(48);
    h.api.reset(true);
    assert.equal(h.frames.size, 0);
    assert.equal(h.w.Lampa.Listener.count('activity'), 0);
    assert.equal(h.w.Lampa.Controller.listener.count('toggle'), 0);
    assert.notEqual(h.w.Lampa.Controller.enabled().name, 'radical_themes_nes');
    assert.equal(h.w.document.body.getAttribute('data-rt-theme'), null);
    h.api.apply('nes', true); h.step();
    assert.equal(h.w.Lampa.Listener.count('activity'), 1);
    assert.equal(h.w.Lampa.Controller.listener.count('toggle'), 1);
  }
  assert.equal(h.fixture.records.opened.length, 0);
  assert.equal(h.maxPending(), 1, 'refresh must not fork the RAF loop');
  assert.equal(h.w.document.querySelectorAll('#rt-stage-canvas').length, 1);
});

test('quick selector can reset to default without reviving a dead NES controller', async t => {
  const h = setup(t);
  h.api.openQuick(); await h.flush();
  h.w.document.querySelector('.selectbox button').click(); await h.flush();
  assert.equal(h.api.current(), 'default');
  assert.notEqual(h.w.Lampa.Controller.enabled().name, 'radical_themes_nes');
  assert.equal(h.frames.size, 0);
});

test('gallery offers the NES preview and standard reset; saved choice does not cover it', async t => {
  const h = setup(t);
  h.api.openGallery(); await h.flush();
  assert.equal(h.state().visible, false);
  assert.equal(h.w.document.querySelectorAll('.rt-skin-card').length, 4);
  assert.ok(h.w.document.querySelector('.rt-skin-preview__hero').style.backgroundImage.includes('data:image/png'));
  h.w.document.querySelectorAll('.rt-skin-card')[3].click();
  assert.equal(h.api.current(), 'default');
  assert.equal(h.w.document.querySelectorAll('.rt-skin-card--active').length, 1);
});

test('no Canvas or a failing renderer leaves native Lampa visible and controllable', t => {
  const h = setup(t, { noCanvas: true });
  assert.equal(h.w.document.body.classList.contains('rt-canvas-active'), false);
  assert.notEqual(h.w.Lampa.Controller.enabled().name, 'radical_themes_nes');
  assert.equal(h.frames.size, 0);
});

test('renderer exception fails open and does not schedule another frame', t => {
  const h = setup(t);
  h.api.register('broken', { name: 'Broken test', render() { throw new Error('fixture render failure'); } });
  h.api.apply('broken', true); h.step();
  assert.equal(h.w.document.body.classList.contains('rt-canvas-active'), false);
  assert.equal(h.frames.size, 0);
  assert.equal(h.errors.length, 1);
});

test('native category filters sharing content can be reached and return to the focused card', async t => {
  const h = setup(t, { nativeLines: false, counts: [4] });
  const filter = h.w.document.createElement('button');
  filter.className = 'selector category-filter'; filter.textContent = 'Фильтры';
  h.fixture.root.prepend(filter);
  h.fixture.controllers.content.up = () => {
    h.fixture.root.querySelectorAll('.focus').forEach(node => node.classList.remove('focus'));
    filter.classList.add('focus');
  };
  h.fixture.trigger('up'); await h.flush();
  assert.equal(h.w.Lampa.Controller.enabled().name, 'content');
  assert.equal(h.state().visible, true);
  assert.equal(h.state().interactive, false);
  assert.equal(h.w.document.body.classList.contains('rt-native-content'), true);
  assert.equal(h.w.getComputedStyle(h.fixture.content).opacity, '1', 'native filters remain visible');
  assert.equal(h.w.getComputedStyle(h.fixture.root.querySelector('.card')).opacity, '0', 'native cards do not replace the NES backdrop');
  filter.classList.remove('focus');
  const target = h.fixture.root.querySelectorAll('.card')[2];
  target.classList.add('focus'); h.fixture.event(target, 'hover:focus');
  await h.flush();
  assert.equal(h.state().visible, true); assert.equal(h.state().column, 2);
  assert.equal(h.w.Lampa.Controller.enabled().name, 'radical_themes_nes');
});

test('last-row Down delegates native lazy-row loading rather than trapping the catalog', async t => {
  const h = setup(t, { counts: [3] });
  let calls = 0;
  const original = h.fixture.controllers.items_line.down;
  h.fixture.controllers.items_line.down = () => {
    calls++;
    const line = h.w.document.createElement('section'); line.className = 'items-line';
    line.innerHTML = '<h2 class="items-line__title">Подгруженный ряд</h2><div class="items-line__body"></div>';
    line.lastChild.appendChild(h.fixture.makeCard(1, 0));
    h.fixture.rows.push(line); h.fixture.root.appendChild(line);
    original();
  };
  h.fixture.trigger('down'); await h.flush();
  assert.equal(calls, 1); assert.equal(h.api.host.collectCatalog().length, 2);
  h.fixture.trigger('down'); h.advance(800);
  assert.equal(h.state().row, 1);
  assert.equal(h.errors.length, 0);
});

test('native more actions are included once, and missing posters are not misidentified as more', async t => {
  const h = setup(t, { counts: [2], openFilms: false });
  const line = h.fixture.rows[0];
  const heading = h.w.document.createElement('div'); heading.className = 'items-line__more selector';
  line.prepend(heading); await h.flush();
  assert.equal(h.api.host.collectCatalog()[0].films.length, 3);
  const more = h.w.document.createElement('div'); more.className = 'card-more selector';
  more.innerHTML = '<div class="card-more__title">Ещё</div>';
  let opens = 0; more.addEventListener('hover:enter', () => opens++);
  line.querySelector('.items-line__body').appendChild(more);
  const missingPoster = line.querySelector('.card');
  missingPoster.querySelector('.card__img').remove();
  await h.flush();
  const films = h.api.host.collectCatalog()[0].films;
  assert.equal(films.length, 3); assert.equal(films[0].more, false); assert.equal(films[2].more, true);
  h.fixture.trigger('right'); h.fixture.trigger('right'); h.advance(700);
  h.fixture.trigger('enter'); h.advance(800);
  assert.equal(opens, 1);
});

test('removed cards and an immediately opened overlay cannot receive stale activation', async t => {
  const h = setup(t, { openFilms: false });
  h.fixture.trigger('enter'); h.advance(160);
  h.fixture.root.querySelector('.card').remove();
  h.advance(1000);
  assert.equal(h.fixture.records.opened.length, 0);
  await h.flush();
  h.fixture.trigger('enter'); h.advance(160);
  const modal = h.w.document.createElement('div'); modal.className = 'modal'; h.w.document.body.appendChild(modal);
  // No timer/observer tick before the pending strike reaches its commit guard.
  h.advance(1000);
  assert.equal(h.fixture.records.opened.length, 0);
});

test('sprite/poster failures retain a usable fallback cursor and native card action', t => {
  const h = setup(t, { imagesFail: true, openFilms: false });
  h.fixture.trigger('right'); h.advance(500);
  h.fixture.trigger('enter'); h.advance(800);
  assert.equal(h.fixture.records.opened.length, 1);
  assert.equal(h.state().visible, true); assert.equal(h.errors.length, 0);
});

test('reselecting NES in quick select reacquires the real native row controller', async t => {
  const h = setup(t);
  h.api.openQuick(); await h.flush();
  h.w.document.querySelectorAll('.selectbox button')[1].click(); await h.flush();
  assert.equal(h.state().visible, true);
  assert.equal(h.w.Lampa.Controller.enabled().name, 'radical_themes_nes');
  const previous = h.fixture.records.nativeRows.length;
  h.fixture.trigger('down'); h.advance(700);
  assert.equal(h.state().row, 1);
  assert.ok(h.fixture.records.nativeRows.length > previous, 'row scrolling/pagination must survive quick re-apply');
});

test('a permanently mounted closed native selectbox must not block the NES catalog', t => {
  const h = setup(t);
  const shell = h.fixture.selectRoot;
  assert.ok(h.w.document.body.contains(shell));
  assert.equal(h.w.getComputedStyle(shell).display, 'block');
  assert.equal(h.w.getComputedStyle(shell.querySelector('.selectbox__content')).left, '100%');
  assert.equal(h.w.Lampa.Select.opened(), false);
  assert.equal(h.api.current(), 'nes');
  assert.equal(h.state().visible, true, 'a closed native selectbox is not a modal');
  assert.equal(h.canvas().style.display, 'block');
});

test('choosing NES in the gallery appears on return to the catalog with native panels mounted', async t => {
  const h = setup(t, { saved: 'default' });
  h.api.openGallery();
  h.w.document.querySelector('.rt-skin-card').click();
  await h.flush();
  assert.equal(h.api.current(), 'nes');
  assert.equal(h.state().visible, false, 'gallery remains native until Back');
  assert.match(h.fixture.records.notices.at(-1), /Назад/);
  h.fixture.trigger('back'); await h.flush();
  assert.equal(h.fixture.active().component, 'main');
  assert.ok(h.w.document.body.contains(h.fixture.selectRoot));
  assert.equal(h.state().visible, true);
  assert.equal(h.w.Lampa.Controller.enabled().name, 'radical_themes_nes');
});

test('a first quick selection activates NES without removing Lampa Select from the DOM', async t => {
  const h = setup(t, { saved: 'default' });
  h.api.openQuick();
  assert.equal(h.w.Lampa.Select.opened(), true);
  h.w.document.querySelectorAll('.selectbox button')[1].click();
  await h.flush();
  assert.equal(h.w.Lampa.Select.opened(), false);
  assert.ok(h.w.document.body.contains(h.fixture.selectRoot));
  assert.equal(h.state().visible, true);
  h.fixture.trigger('right'); h.advance(600);
  assert.equal(h.state().column, 1);
});

test('native select open state suspends the scene and closing resumes it', async t => {
  const h = setup(t, { openFilms: false });
  h.fixture.trigger('enter'); h.advance(100);
  h.w.document.body.classList.add('selectbox--open');
  await h.flush();
  assert.equal(h.state().visible, true);
  assert.equal(h.state().interactive, false);
  assert.equal(h.canvas().style.display, 'block');
  assert.equal(h.frames.size, 0);
  h.advance(1000);
  assert.equal(h.fixture.records.opened.length, 0);
  h.w.document.body.classList.remove('selectbox--open');
  await h.flush();
  assert.equal(h.state().visible, true);
  assert.equal(h.state().motion, 'idle');
});

test('Select.opened is respected without a body class and older builds can omit it', async t => {
  const h = setup(t);
  h.w.Lampa.Select.opened = () => true;
  h.api.host.refresh(); await h.flush();
  assert.equal(h.state().visible, true);
  assert.equal(h.state().interactive, false, 'native Select state takes precedence');
  delete h.w.Lampa.Select.opened;
  h.api.host.refresh(); await h.flush();
  assert.equal(h.state().visible, true);
  h.w.document.body.classList.add('selectbox--open');
  await h.flush();
  assert.equal(h.state().visible, true);
  assert.equal(h.state().interactive, false, 'body state works even without opened()');
  h.w.document.body.classList.remove('selectbox--open');
  await h.flush();
  assert.equal(h.state().visible, true);
});

test('overlay descendants inside a hidden retained wrapper do not block the catalog', async t => {
  const h = setup(t);
  const retained = h.w.document.createElement('div');
  retained.style.display = 'none';
  retained.innerHTML = '<div class="modal"></div><div class="player"></div><div class="screensaver"></div>';
  h.w.document.body.appendChild(retained);
  await h.flush();
  assert.equal(h.state().visible, true);
  retained.style.display = 'block';
  h.api.host.refresh(); await h.flush();
  assert.equal(h.state().visible, false);
  retained.style.display = 'none';
  h.api.host.refresh(); await h.flush();
  assert.equal(h.state().visible, true);
});

test('theme-hidden native content does not hide a newly inserted modal from the guard', async t => {
  const h = setup(t);
  const modal = h.w.document.createElement('div'); modal.className = 'modal';
  h.fixture.root.appendChild(modal);
  await h.flush();
  assert.equal(h.state().visible, false);
  modal.remove(); await h.flush();
  assert.equal(h.state().visible, true);
});

test('NES keeps the native full-size portrait instead of cropping it into a short block', async t => {
  const h = setup(t, { nativeCard: { width: 198, height: 297 } });
  await h.flush();
  const card = h.state().card;
  assert.ok(card, 'the selected card exposes its screen bounds');
  assert.ok(Math.abs(card.posterWidth - 198) <= 2);
  assert.ok(Math.abs(card.posterHeight - 297) <= 2);
  assert.ok(card.height > card.posterHeight, 'title is below the complete poster');
  const draws = h.contexts.flatMap(ctx => ctx.posters);
  assert.ok(draws.length > 0);
  for (const [sx, sy, sw, sh, dx, dy, dw, dh] of draws) {
    assert.deepEqual([sx, sy, sw, sh], [0, 0, 240, 360], 'source poster is not cropped');
    assert.ok(Math.abs(dw / dh - 2 / 3) < 0.001, 'source proportions are not stretched');
  }
  h.fixture.trigger('right'); h.advance(600); await h.flush();
  assert.equal(h.state().card.posterWidth, card.posterWidth, 'focus does not rescale the card');
});

test('leaving a catalog edge retains the NES scene while native menu/head own input', async t => {
  const h = setup(t, { openFilms: false });
  for (const edge of ['left', 'up']) {
    h.fixture.trigger(edge); await h.flush();
    assert.equal(h.api.current(), 'nes');
    assert.equal(h.state().visible, true, 'no return to the standard catalog');
    assert.equal(h.state().interactive, false);
    assert.equal(h.canvas().style.display, 'block');
    assert.equal(h.frames.size, 0, 'background scene freezes while native UI has focus');
    assert.equal(h.w.document.body.classList.contains('rt-canvas-active'), true);
    const title = h.state().title;
    h.canvas().dispatchEvent(new h.w.MouseEvent(edge === 'left' ? 'click' : 'mousemove', { clientX: 150, clientY: 180 }));
    h.advance(1000);
    assert.equal(h.fixture.records.opened.length, 0);
    h.fixture.trigger('back'); await h.flush();
    assert.equal(h.state().visible, true);
    assert.equal(h.state().interactive, true);
    assert.equal(h.state().title, title);
    assert.equal(h.w.Lampa.Controller.enabled().name, 'radical_themes_nes');
  }
});

test('native card size changes, wide posters and resize during a paused menu retain selection', async t => {
  const nativeCard = { width: 198, height: 297 };
  const h = setup(t, { nativeCard });
  h.fixture.trigger('right'); h.advance(600);
  h.fixture.trigger('down'); h.advance(800);
  const title = h.state().title;
  h.fixture.showOverlay('menu'); await h.flush();
  nativeCard.width = 280; nativeCard.height = 158;
  h.w.innerWidth = 1920; h.w.innerHeight = 1080;
  // The native resize-end event can arrive after window resize.
  h.w.dispatchEvent(new h.w.Event('resize')); await h.flush();
  h.w.Lampa.Listener.send('resize_end'); await h.flush();
  assert.equal(h.state().visible, true); assert.equal(h.state().interactive, false);
  assert.equal(h.state().title, title);
  assert.ok(Math.abs(h.state().card.posterWidth - 280) < 2);
  assert.ok(Math.abs(h.state().card.posterHeight - 158) < 2);
  assert.equal(h.frames.size, 0);
  h.fixture.trigger('right'); await h.flush();
  assert.equal(h.state().title, title); assert.equal(h.state().interactive, true);
  h.fixture.trigger('enter'); h.advance(800);
  assert.equal(h.fixture.records.opened.length, 1, 'strike still reaches the resized block');
});

test('repeated right/bottom edge input scrolls or clamps without hiding NES', async t => {
  const h = setup(t, { counts: [12, 9], nativeCard: { width: 198, height: 297 } });
  for (let i = 0; i < 20; i++) h.fixture.trigger('right');
  h.advance(1200); await h.flush();
  assert.equal(h.state().column, 11); assert.equal(h.state().visible, true);
  assert.equal(h.state().interactive, true);
  assert.ok(h.state().card.x >= 0 && h.state().card.x + h.state().card.width <= 1282);
  for (let i = 0; i < 8; i++) { h.fixture.trigger('down'); h.advance(800); await h.flush(); }
  assert.equal(h.state().row, 1); assert.equal(h.state().column, 8);
  assert.equal(h.state().visible, true); assert.equal(h.state().interactive, true);
  assert.equal(h.api.current(), 'nes');
  assert.ok(h.state().card.y >= 64 && h.state().card.y + h.state().card.height < 720 - 40);
});

test('reset from native chrome removes backdrop styles and restores normal Lampa', async t => {
  const h = setup(t);
  h.fixture.trigger('up'); await h.flush();
  assert.ok(h.w.document.body.classList.contains('rt-native-head'));
  h.api.reset(true);
  assert.equal(h.canvas().style.display, 'none');
  assert.equal(h.frames.size, 0);
  for (const cls of ['rt-native-head', 'rt-native-content', 'rt-canvas-passive', 'rt-canvas-active']) {
    assert.equal(h.w.document.body.classList.contains(cls), false, cls + ' must be removed');
  }
  assert.equal(h.w.Lampa.Listener.count('resize_end'), 0);
  assert.equal(h.w.Lampa.Controller.enabled().name, 'head', 'reset must not steal native focus');
  h.fixture.trigger('down');
  h.api.apply('nes', true); h.step();
  assert.equal(h.state().interactive, true); assert.equal(h.frames.size, 1);
});

test('a direct tap returns from native header to NES, but never through an open dialog', async t => {
  const h = setup(t, { openFilms: false });
  h.fixture.trigger('up'); await h.flush();
  assert.equal(h.state().interactive, false);
  const card = h.state().card;
  const x = card.x + card.width / 2, y = card.y + card.height / 2;
  // A newly opened panel wins even before the 40ms observer synchronization.
  h.w.document.body.classList.add('selectbox--open');
  h.canvas().dispatchEvent(new h.w.MouseEvent('click', { clientX: x, clientY: y }));
  h.advance(1000);
  assert.equal(h.fixture.records.opened.length, 0);
  assert.equal(h.w.Lampa.Controller.enabled().name, 'head');
  h.w.document.body.classList.remove('selectbox--open');
  await h.flush();
  h.touch('touchstart', x, y); h.touch('touchend', x, y);
  await h.flush(); h.advance(800);
  assert.equal(h.state().interactive, true);
  assert.equal(h.fixture.records.opened.length, 1);
  assert.equal(h.w.Lampa.Controller.enabled().name, 'radical_themes_nes');
});

// ---------------------------------------------------------------------------
// Монстры: платформер как у NES, но существа в случайном порядке
// ---------------------------------------------------------------------------

test('monsters embeds the full RGBA sheet and shuffles a fresh creature deck on every apply', t => {
  acorn.parse(source, { ecmaVersion: 5 });
  const match = source.match(/var MONSTERS_SPRITE_DATA = 'data:image\/png;base64,([^']+)'/);
  assert.ok(match, 'the monsters sprite must be embedded');
  const image = Buffer.from(match[1], 'base64');
  assert.deepEqual(image, fs.readFileSync(path.join(__dirname, '../ladd/assets/monsters-sheet.png')));
  assert.equal(image.readUInt32BE(16), 1920); assert.equal(image.readUInt32BE(20), 384);

  const h = setup(t, { saved: 'monsters', theme: 'monsters' });
  const first = h.state().deck;
  assert.equal(first.length, 10);
  assert.equal(new Set(first).size, 10, 'the deck must contain every creature exactly once');
  assert.ok(first.every(n => n >= 0 && n < 10));
  h.api.apply('monsters', true); h.api.apply('default', true); h.api.apply('monsters', true);
  const again = h.state().deck;
  assert.equal(again.length, 10);
  assert.equal(new Set(again).size, 10);
});

test('monsters runs, falls, jumps and strikes like NES while cycling creatures in random order', async t => {
  const h = setup(t, { saved: 'monsters', theme: 'monsters' });
  await h.flush();
  const start = h.state();
  assert.equal(start.deck.length, 10);
  assert.equal(start.creature, start.deck[start.position]);

  h.fixture.trigger('right');
  assert.equal(h.state().column, 1); assert.equal(h.state().motion, 'run');
  h.advance(600); assert.equal(h.state().motion, 'idle');
  h.fixture.trigger('down');
  assert.equal(h.state().row, 1); assert.equal(h.state().motion, 'fall');
  h.advance(900); assert.equal(h.state().motion, 'idle');
  h.fixture.trigger('up'); assert.equal(h.state().motion, 'jump');
  h.advance(900); assert.equal(h.state().motion, 'idle');

  const creatureBefore = h.state().creature;
  h.fixture.trigger('enter');
  assert.equal(h.state().motion, 'strike');
  h.advance(80); assert.equal(h.state().coins, 0);
  h.advance(600);
  assert.equal(h.state().coins, 1, 'a strike awards a coin');
  assert.notEqual(h.state().creature, creatureBefore, 'a strike advances to the next creature');
  assert.equal(h.state().creature, h.state().deck[h.state().position], 'creature tracks the deck position');
  assert.equal(h.fixture.records.opened.length, 1);
  assert.equal(h.errors.length, 0);
});

test('monsters row lengths clamp and the card/creature assignment stays in the deck', t => {
  const h = setup(t, { saved: 'monsters', theme: 'monsters', counts: [8, 2, 8] });
  for (let i = 0; i < 6; i++) h.fixture.trigger('right');
  assert.equal(h.state().column, 6);
  h.fixture.trigger('down'); assert.equal(h.state().column, 1);
  h.fixture.trigger('down'); assert.equal(h.state().column, 6);
  h.fixture.trigger('down'); assert.equal(h.state().row, 2);
  for (let i = 0; i < 25; i++) h.fixture.trigger('right');
  assert.equal(h.state().column, 7);
  h.advance(800);
  assert.equal(h.state().motion, 'idle');
  assert.ok(Number.isFinite(h.state().x) && Number.isFinite(h.state().y));
  assert.equal(new Set(h.state().deck).size, 10);
});

test('monsters menu/head own input over the scene and Back restores the catalog', async t => {
  const h = setup(t, { saved: 'monsters', theme: 'monsters' });
  await h.flush();
  h.fixture.trigger('left'); await h.flush();
  assert.equal(h.w.Lampa.Controller.enabled().name, 'menu');
  assert.equal(h.canvas().style.display, 'block');
  assert.equal(h.state().interactive, false);
  h.fixture.trigger('back'); await h.flush();
  assert.equal(h.state().visible, true);
  assert.equal(h.state().interactive, true);
  assert.equal(h.errors.length, 0);
});

test('monsters gallery offers its own preview and reset keeps native Lampa', async t => {
  const h = setup(t, { saved: 'monsters', theme: 'monsters' });
  h.api.openGallery();
  await h.flush();
  const preview = h.w.document.querySelector('.rt-skin-preview--monsters');
  assert.ok(preview, 'the gallery lists a monsters preview');
  const hero = preview.querySelector('.rt-skin-preview__hero');
  assert.ok(hero.style.backgroundImage.startsWith('url("data:image'), 'the preview uses the rendered canvas art');
  h.api.reset(true);
  assert.equal(h.w.document.body.classList.contains('theme-monsters'), false);
  assert.equal(h.w.document.body.classList.contains('rt-canvas-active'), false);
});

// ---------------------------------------------------------------------------
// Телевизор: фильмы как каналы на экране пузатого GoldStar
// ---------------------------------------------------------------------------

test('tv embeds the room art and the preview from ladd/assets', () => {
  const bg = source.match(/var TV_BG_DATA = 'data:image\/jpeg;base64,([^']+)'/);
  assert.ok(bg);
  assert.deepEqual(Buffer.from(bg[1], 'base64'), fs.readFileSync(path.join(__dirname, '../ladd/assets/tv-bg.jpg')));
  const pv = source.match(/var TV_PREVIEW_DATA = 'data:image\/jpeg;base64,([^']+)'/);
  assert.ok(pv);
  assert.deepEqual(Buffer.from(pv[1], 'base64'), fs.readFileSync(path.join(__dirname, '../ladd/assets/tv-preview.jpg')));
  const bv = source.match(/var TV_BG_V_DATA = 'data:image\/jpeg;base64,([^']+)'/);
  assert.ok(bv);
  assert.deepEqual(Buffer.from(bv[1], 'base64'), fs.readFileSync(path.join(__dirname, '../ladd/assets/tv-bg-v.jpg')));
});

test('tv channels: films flip like channels, the row is the channel number', async t => {
  const h = setup(t, { saved: 'tv' });
  await h.flush();
  const tv = () => JSON.parse(JSON.stringify(h.api.getThemeMeta('tv').getState()));
  let s = tv();
  assert.equal(s.channel, '01');
  assert.equal(s.column, 0);
  assert.equal(s.visible, true);
  assert.equal(h.w.Lampa.Controller.enabled().name, 'radical_themes_tv');
  h.fixture.trigger('right');
  s = tv();
  assert.equal(s.column, 1);
  assert.equal(s.switches, 1);
  assert.equal(s.osd, true);
  assert.equal(s.switching, true);
  h.advance(400);
  assert.equal(tv().switching, false);
  h.fixture.trigger('left');
  assert.equal(tv().column, 0);
  h.fixture.trigger('down');
  s = tv();
  assert.equal(s.row, 1);
  assert.equal(s.channel, '02');
  h.fixture.trigger('up');
  assert.equal(tv().row, 0);
  h.fixture.trigger('up');
  assert.equal(h.w.Lampa.Controller.enabled().name, 'head');
  assert.equal(h.errors.length, 0);
});

test('tv: left on the first film opens the Lampa menu, ends do not wrap', async t => {
  const h = setup(t, { saved: 'tv' });
  await h.flush();
  const tv = () => JSON.parse(JSON.stringify(h.api.getThemeMeta('tv').getState()));
  h.fixture.trigger('left'); await h.flush();
  assert.equal(h.w.Lampa.Controller.enabled().name, 'menu', 'left on the first card opens the menu');
  assert.equal(tv().column, 0);
  assert.equal(h.canvas().style.display, 'block', 'the scene stays on behind the menu');
  const css = h.w.document.getElementById('lampa-radical-themes').textContent;
  assert.ok(/theme-tv\.rt-canvas-active\.menu--open \.wrap__left\{opacity:1/.test(css), 'the menu draws above the scene');
  assert.ok(/theme-tv\.rt-canvas-active \.wrap__left\{opacity:0/.test(css), 'the rail hides when the menu is closed');
  h.fixture.trigger('back'); await h.flush();
  assert.equal(tv().interactive, true, 'closing the menu returns to the television');
  assert.equal(h.w.document.body.classList.contains('menu--open'), false, 'the menu really closes');
  assert.equal(h.fixture.records.backward, 0, 'Back closes the menu without popping the catalog');
  for (let i = 0; i < 12; i++) h.fixture.trigger('right');
  assert.equal(tv().column, 9);
  h.fixture.trigger('right');
  assert.equal(tv().column, 9, 'films stop at the end of the channel');
  assert.equal(h.errors.length, 0);
});

test('tv switches to the vertical scene on portrait screens', async t => {
  const h = setup(t, { saved: 'tv' });
  await h.flush();
  const tv = () => JSON.parse(JSON.stringify(h.api.getThemeMeta('tv').getState()));
  assert.equal(tv().vertical, false);
  h.w.innerWidth = 390; h.w.innerHeight = 844;
  h.w.dispatchEvent(new h.w.Event('resize')); await h.flush();
  assert.equal(tv().vertical, true, 'portrait picks the vertical room scene');
  assert.equal(tv().visible, true);
  h.w.innerWidth = 1280; h.w.innerHeight = 720;
  h.w.dispatchEvent(new h.w.Event('resize')); await h.flush();
  assert.equal(tv().vertical, false, 'rotating back returns the landscape scene');
  assert.equal(tv().visible, true);
  assert.equal(h.errors.length, 0);
});

test('tv: system Back from the menu closes it and keeps the catalog', async t => {
  const h = setup(t, { saved: 'tv' });
  await h.flush();
  const tv = () => JSON.parse(JSON.stringify(h.api.getThemeMeta('tv').getState()));
  h.fixture.trigger('left'); await h.flush();
  assert.equal(h.w.Lampa.Controller.enabled().name, 'menu', 'the menu is open');
  h.w.Lampa.Activity.back(); await h.flush();
  assert.equal(h.w.Lampa.Controller.enabled().name !== 'menu', true, 'the menu is closed');
  assert.equal(tv().interactive, true, 'the television takes input back');
  assert.equal(h.fixture.records.backward, 0, 'the activity stack is untouched');
  h.fixture.trigger('right'); await h.flush();
  assert.equal(tv().column, 1, 'channel switching works after the menu');
  assert.equal(h.errors.length, 0);
});

test('tv osd times out and returns on the next flip', async t => {
  const h = setup(t, { saved: 'tv' });
  await h.flush();
  assert.equal(h.api.getThemeMeta('tv').getState().osd, true);
  h.advance(3500);
  assert.equal(h.api.getThemeMeta('tv').getState().osd, false);
  h.fixture.trigger('right');
  assert.equal(h.api.getThemeMeta('tv').getState().osd, true);
  assert.equal(h.errors.length, 0);
});

test('tv prefers the film backdrop and falls back to the poster', async t => {
  const h = setup(t, { saved: 'tv' });
  await h.flush();
  const cards = h.fixture.root.querySelectorAll('.card');
  const poster = cards[0].querySelector('.card__img').src;
  assert.equal(h.api.getThemeMeta('tv').getState().backdrop, poster);
  cards[0].card_data.backdrop_path = '/x.jpg';
  h.fixture.trigger('right');
  h.fixture.trigger('left');
  assert.equal(h.api.getThemeMeta('tv').getState().backdrop, 'https://image.tmdb.org/t/p/w1280/x.jpg');
  assert.equal(h.errors.length, 0);
});

test('tv auto-channel flips films after a minute of idle', async t => {
  const h = setup(t, { saved: 'tv' });
  await h.flush();
  h.fixture.store.radical_tv_auto = 'true';
  const before = h.api.getThemeMeta('tv').getState().switches;
  h.advance(46000);
  const s = h.api.getThemeMeta('tv').getState();
  assert.ok(s.switches > before);
  assert.equal(s.column, 1);
  assert.equal(h.errors.length, 0);
});

test('tv opens the film natively and Back leaves to Lampa', async t => {
  const h = setup(t, { saved: 'tv', openFilms: false });
  await h.flush();
  h.fixture.trigger('enter');
  assert.equal(h.fixture.records.opened.length, 1);
  h.advance(200);
  h.fixture.trigger('back');
  await h.flush();
  assert.equal(h.fixture.records.backward, 1);
  assert.equal(h.errors.length, 0);
});

test('tv renders with and without the kinescope effects', async t => {
  const h = setup(t, { saved: 'tv' });
  await h.flush();
  h.fixture.store.radical_tv_effects = 'false';
  h.fixture.trigger('right');
  assert.equal(h.api.getThemeMeta('tv').getState().switching, false, 'no noise burst without effects');
  h.advance(400);
  assert.equal(h.errors.length, 0);
});

test('gallery lists the tv card with its own preview art', async t => {
  const h = setup(t, { saved: 'default' });
  h.api.openGallery();
  await h.flush();
  const pv = h.w.document.querySelectorAll('.rt-skin-preview--tv');
  assert.equal(pv.length, 1);
  assert.ok(pv[0].querySelector('.rt-skin-preview__hero').style.backgroundImage.includes('data:image/jpeg'));
});
