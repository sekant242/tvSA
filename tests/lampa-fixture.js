/* Minimal Lampa contract fixture shared by tests and the interactive preview.
 * This is NOT a replacement for testing on a real television/Lampa build.
 */
(function (scope) {
    'use strict';
    function createLampaFixture(win, options) {
        options = options || {};
        var doc = win.document;
        var records = { opened: [], longs: [], notices: [], backward: 0, focused: [], visible: [], nativeRows: [] };
        var components = {}, controllers = {}, store = { radical_theme: options.saved || 'default' };
        var current = '', stack = [], nativeRow = 0, rowFocus = [];
        var overlay = null, overlayType = '', returnController = 'content';
        var backCallback = false;
        var nativeLines = options.nativeLines !== false;

        function bus() {
            var events = {};
            return {
                follow: function (name, fn) { (events[name] || (events[name] = [])).push(fn); },
                remove: function (name, fn) { events[name] = (events[name] || []).filter(function (f) { return f !== fn; }); },
                send: function (name, e) { (events[name] || []).slice().forEach(function (fn) { fn(e || {}); }); },
                count: function (name) { return (events[name] || []).length; }
            };
        }
        function event(el, name) {
            var e = doc.createEvent('Event'); e.initEvent(name, false, true); el.dispatchEvent(e);
        }
        function button(label, fn) {
            var b = doc.createElement('button'); b.textContent = label; b.onclick = fn; return b;
        }
        function el(tag, cls, text) {
            var node = doc.createElement(tag); node.className = cls || '';
            if (text) node.textContent = text;
            return node;
        }
        function active() { return stack[stack.length - 1]; }
        function record(root, component, title) {
            return { component: component, title: title, root: root, activity: { render: function () { return root; } } };
        }
        function trigger(name) {
            // Real Lampa routes the Back key through Controller.back().
            if (name === 'back' && L.Controller.back) { L.Controller.back(); return; }
            var c = controllers[current];
            if (c && c[name]) c[name]();
        }
        function closeOverlay() {
            // Real Lampa keeps Select's shell in the DOM after hide()/close().
            if (overlay && overlay !== selectRoot) overlay.remove();
            overlay = null; overlayType = '';
            doc.body.classList.remove('menu--open', 'settings--open', 'selectbox--open');
            if (menuRoot) menuRoot.classList.add('wrap__left--hidden');
        }
        function showOverlay(type) {
            returnController = current;
            closeOverlay();
            overlayType = type;
            overlay = el('div', type === 'menu' ? 'fixture-menu' : type);
            var panel = el('div', 'fixture-panel');
            panel.appendChild(el('h1', '', type === 'menu' ? 'LAMPA / NES' : (type === 'settings' ? 'Настройки Lampa' : 'Меню карточки')));
            panel.appendChild(el('p', '', 'Интерактивный стенд плагина. Каталог и API Lampa здесь эмулируются; постеры — тестовые иллюстрации.'));
            panel.appendChild(button('Вернуться в каталог', function () { closeOverlay(); L.Controller.toggle('content'); }));
            if (type === 'menu') {
                panel.appendChild(button('Галерея тем', function () { closeOverlay(); win.RadicalThemes.openGallery(); }));
                panel.appendChild(button('Быстрый выбор темы', function () { closeOverlay(); win.RadicalThemes.openQuick(); }));
                panel.appendChild(button('Проверить настройки', function () { showOverlay('settings'); }));
                panel.appendChild(button('Стандартная Lampa', function () { closeOverlay(); win.RadicalThemes.reset(true); L.Controller.toggle('content'); }));
                panel.appendChild(button('Сетка карточек / ряды', function () { closeOverlay(); switchLayout(); }));
            }
            overlay.appendChild(panel);
            // Native desktop menu lives INSIDE .wrap, not in a body-level
            // modal. This catches opacity/z-index regressions in the theme.
            if (type === 'menu') { menuRoot.appendChild(overlay); menuRoot.classList.remove('wrap__left--hidden'); }
            else doc.body.appendChild(overlay);
            if (type === 'menu' || type === 'settings') doc.body.classList.add(type + '--open');
            var name = type === 'menu' ? 'menu' : type;
            L.Controller.add(name, {
                toggle: function () {},
                right: function () { if (type === 'menu') { closeOverlay(); L.Controller.toggle('content'); } },
                // Real Lampa: Back in the main menu goes into the activity
                // history (a no-op on the root screen) — it does NOT close the menu.
                back: function () {
                    if (type === 'menu') { L.Activity.backward(); return; }
                    closeOverlay(); L.Controller.toggle(returnController === name ? 'content' : returnController);
                }
            });
            L.Controller.toggle(name);
        }

        function art(i) {
            var palettes = [ ['#1c1933','#db7743','#f6d6a6'], ['#0b1c35','#3d6d9b','#b6dde5'], ['#251c40','#c8518d','#fcbb79'], ['#163c36','#53875c','#d7df9f'], ['#172b4b','#5c8fa8','#f7c56b'], ['#503b4c','#a26453','#f6ca90'] ];
            var p = palettes[i % palettes.length];
            var variant = i % 6;
            var landscape = variant === 1 || variant === 4;
            var shapes = '<circle cx="' + (landscape ? 153 : 66) + '" cy="68" r="' + (landscape ? 37 : 46) + '" fill="' + p[2] + '"/>';
            if (variant === 2) {
                for (var k = 0; k < 8; k++) {
                    var h = 50 + k % 3 * 28;
                    shapes += '<rect x="' + (k * 30) + '" y="' + (210 - h) + '" width="24" height="' + (h + 100) + '" fill="' + (k % 2 ? p[1] : p[0]) + '"/>';
                    shapes += '<rect x="' + (k * 30 + 6) + '" y="' + (217 - h) + '" width="4" height="14" fill="' + p[2] + '"/>';
                }
            } else {
                shapes += '<path d="M0 200L58 90L107 181L161 119L240 195V340H0Z" fill="' + p[1] + '"/>';
                shapes += '<path d="M0 247L77 165L126 229L200 170L240 219V340H0Z" fill="' + p[0] + '"/>';
                if (variant === 3) shapes += '<path d="M28 212L52 132L76 212ZM129 218L154 119L180 218Z" fill="#234b40"/>';
                shapes += '<path d="M104 340L115 212L124 212L145 340Z" fill="' + p[2] + '" opacity=".36"/>';
            }
            var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="340" viewBox="0 0 240 340"><rect width="240" height="340" fill="' + p[0] + '"/><path d="M0 80L240 10V150L0 220Z" fill="' + p[1] + '" opacity=".22"/>' + shapes + '<circle cx="121" cy="196" r="5" fill="#080e1c"/><path d="M116 201H126L130 227H111Z" fill="#080e1c"/><text x="120" y="293" fill="' + p[2] + '" font-family="monospace" font-size="10" text-anchor="middle" letter-spacing="4">CINEMA ' + (i + 1) + '</text></svg>';
            return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
        }
        var titles = ['Песчаная планета', 'За пределами', 'Город огней', 'Лесные духи', 'Лунный экспресс', 'Путь домой', 'Последний маяк', 'Ветер с востока', 'Тихий океан', 'Другая сторона', 'Полночный рейс', 'Звёздная пыль'];
        var names = ['Продолжим приключение', 'Новые миры', 'Для всей семьи', 'Легенды большого экрана', 'За горизонтом'];
        var counts = options.counts || [10, 8, 6, 10, 4];
        var catalogRoot = el('div', 'activity activity--active');
        var head = el('div', 'head');
        head.appendChild(el('strong', '', 'LAMPA · тестовый каталог'));
        head.appendChild(button('Меню', function () { showOverlay('menu'); }));
        head.appendChild(button('Темы', function () { win.RadicalThemes.openGallery(); }));
        head.appendChild(button('Включить NES', function () { win.RadicalThemes.apply('nes', true); }));
        var wrap = el('div', 'wrap'), content = el('div', 'wrap__content');
        var menuRoot = el('div', 'wrap__left wrap__left--hidden');
        wrap.appendChild(menuRoot); wrap.appendChild(content); doc.body.appendChild(head); doc.body.appendChild(wrap);
        // Match Select.init()/hideHtml() and selectbox/box.scss: a permanently
        // mounted, display:block wrapper with fixed children off screen. Merely
        // querying .selectbox (or its computed display) does NOT mean it is open.
        var selectRoot = el('div', 'selectbox fixture-select');
        selectRoot.innerHTML = '<div class="selectbox__layer"></div><div class="selectbox__content"><div class="selectbox__head"><h1 class="selectbox__title"></h1></div><div class="selectbox__body"></div></div>';
        var selectBody = selectRoot.querySelector('.selectbox__body');
        var selectStyles = el('style');
        selectStyles.textContent = '.selectbox.fixture-select{position:fixed;top:0;right:0;bottom:auto;left:auto;width:auto;height:auto;display:block;background:none;padding:0;overflow:visible;z-index:60}'
            + '.fixture-select>.selectbox__layer{position:fixed;top:0;right:0;bottom:0;left:0;display:none;background:rgba(8,12,24,.65)}'
            + '.fixture-select>.selectbox__content{position:fixed;top:0;left:100%;width:35%;min-width:300px;max-width:100%;height:100%;overflow:auto;background:#182236;transform:translateX(0)}'
            + '.fixture-select .selectbox__head{padding:20px 24px 0}.fixture-select .selectbox__title{margin:0;font:24px Arial,sans-serif}'
            + '.fixture-select .fixture-panel{width:100%;min-width:0;margin:0;padding:20px 24px;border:0;border-radius:0}'
            + 'body.selectbox--open .fixture-select>.selectbox__layer{display:block}'
            + 'body.selectbox--open .fixture-select>.selectbox__content{transform:translateX(-100%)}'
            + '.wrap{position:relative;z-index:10}.head{position:relative;z-index:15}'
            + '.wrap__left{position:fixed;top:0;left:0;width:300px;max-width:86vw;height:100%;overflow:auto;z-index:2}'
            + '.wrap__left--hidden{visibility:hidden}.wrap__left .fixture-menu{position:static;display:block;background:#101c36;padding:16px}'
            + '.wrap__left .fixture-panel{width:100%;padding:0;background:none;border:0;border-radius:0}.wrap__left button{border-radius:0}';
        doc.head.appendChild(selectStyles);
        doc.body.appendChild(selectRoot);
        var rows = [];
        var cardIndex = 0;
        function makeCard(r, c) {
            var i = cardIndex++;
            var card = el('div', 'card selector');
            card.setAttribute('data-fixture-id', r + ':' + c);
            card.card_data = { id: i + 1, title: titles[i % titles.length] };
            var view = el('div', 'card__view');
            var img = el('img', 'card__img'); img.src = art(i); img.alt = '';
            view.appendChild(img); view.appendChild(el('div', 'card__vote', (7.1 + (i % 18) / 10).toFixed(1)));
            card.appendChild(view); card.appendChild(el('div', 'card__title', card.card_data.title));
            card.addEventListener('hover:focus', function () {
                nativeRow = r; rowFocus[r] = c; records.focused.push(card);
                if (options.onFocus) options.onFocus(card, r, c);
            });
            card.addEventListener('visible', function () { records.visible.push(card); });
            card.addEventListener('hover:enter', function () {
                records.opened.push(card);
                if (options.openFilms !== false) L.Activity.push({ component: 'full', title: card.card_data.title, card: card.card_data, poster: img.src });
            });
            card.addEventListener('hover:long', function () { records.longs.push(card); if (!options.test) showOverlay('modal'); });
            card.addEventListener('click', function () { event(card, 'hover:enter'); });
            return card;
        }
        counts.forEach(function (count, r) {
            var line = el('section', 'items-line');
            line.appendChild(el('h2', 'items-line__title', names[r] || 'Ряд ' + (r + 1)));
            var body = el('div', 'items-line__body'); line.appendChild(body);
            for (var c = 0; c < count; c++) body.appendChild(makeCard(r, c));
            rows.push(line); catalogRoot.appendChild(line);
        });
        content.appendChild(catalogRoot);
        stack.push(record(catalogRoot, 'main', 'Главная'));

        function nativeFocus(r, c) {
            var cards = rows[r] && rows[r].querySelectorAll('.card');
            if (!cards || !cards.length) return;
            c = Math.max(0, Math.min(cards.length - 1, c || 0));
            catalogRoot.querySelectorAll('.focus').forEach(function (node) { node.classList.remove('focus'); });
            cards[c].classList.add('focus'); event(cards[c], 'hover:focus');
        }
        function lineController(r) {
            return {
                link: { render: function () { return rows[r]; } },
                toggle: function () { records.nativeRows.push(r); nativeFocus(r, rowFocus[r]); },
                left: function () { if (!rowFocus[r]) showOverlay('menu'); else nativeFocus(r, rowFocus[r] - 1); },
                right: function () { nativeFocus(r, (rowFocus[r] || 0) + 1); },
                down: function () { openLine(Math.min(rows.length - 1, nativeRow + 1)); },
                up: function () { if (nativeRow) openLine(nativeRow - 1); else L.Controller.toggle('head'); },
                back: function () { L.Activity.backward(); },
                enter: function () { var card = rows[r].querySelectorAll('.card')[rowFocus[r] || 0]; if (card) event(card, 'hover:enter'); }
            };
        }
        function openLine(r) {
            L.Controller.add('items_line', lineController(r)); L.Controller.toggle('items_line');
        }
        function setupContent() {
            L.Controller.add('content', {
                toggle: function () { if (active().component === 'main' && nativeLines) openLine(nativeRow); },
                back: function () { L.Activity.backward(); },
                left: function () { showOverlay('menu'); }, up: function () { L.Controller.toggle('head'); }
            });
        }
        function showActivity(rec) {
            content.innerHTML = ''; content.appendChild(rec.root);
            closeOverlay(); setupContent();
            if (rec.instance) rec.instance.start();
            else L.Controller.toggle('content');
            L.Listener.send('activity', { type: 'start', component: rec.component, object: rec });
        }
        function switchLayout() {
            nativeLines = !nativeLines;
            if (!nativeLines) {
                var grid = el('div', 'fixture-grid');
                rows.forEach(function (r) { r.querySelectorAll('.card').forEach(function (card) { grid.appendChild(card); }); });
                catalogRoot.innerHTML = ''; catalogRoot.appendChild(grid);
            } else {
                catalogRoot.innerHTML = '';
                counts.forEach(function (count, r) {
                    var b = rows[r].querySelector('.items-line__body'); b.innerHTML = '';
                    for (var c = 0; c < count; c++) b.appendChild(makeCard(r, c));
                    catalogRoot.appendChild(rows[r]);
                });
            }
            setupContent(); L.Controller.toggle('content'); L.Listener.send('activity', { type: 'start' });
        }
        var L = win.Lampa = {
            Manifest: {}, Listener: bus(),
            Storage: { field: function (k) { return store[k]; }, get: function (k, fallback) { return k in store ? store[k] : fallback; }, set: function (k, v) { store[k] = v; } },
            SettingsApi: { params: [], addComponent: function () {}, addParam: function (p) { this.params.push(p); } },
            Component: { add: function (name, factory) { components[name] = factory; } },
            Head: { addIcon: function () { return {}; } }, Menu: {
                addButton: function () { return {}; },
                opened: function () { return (overlay && overlayType === 'menu') || doc.body.classList.contains('menu--open'); },
                close: function () { if (L.Menu.opened()) { closeOverlay(); L.Controller.toggle('content'); } }
            },
            Noty: { show: function (message) {
                records.notices.push(message);
                if (!options.test) { var n = el('div', 'fixture-notice', message); doc.body.appendChild(n); win.setTimeout(function () { n.remove(); }, 2200); }
            } },
            Controller: {
                listener: bus(), add: function (name, c) { controllers[name] = c; },
                toggle: function (name) {
                    if (name === 'menu' && !overlay) { showOverlay('menu'); return; }
                    if (!controllers[name]) return;
                    var old = controllers[current]; if (old && old.gone) old.gone(name);
                    current = name;
                    var next = controllers[name];
                    if (next.toggle) next.toggle(); if (next.update) next.update();
                    if (L.Activity && L.Activity.call) L.Activity.call(function () { L.Controller.back(); });
                    this.listener.send('toggle', { name: name });
                },
                enabled: function () { return { name: current, controller: controllers[current] }; },
                back: function () { var c = controllers[current]; if (c && c.back) c.back(); },
                collectionSet: function () {}, collectionFocus: function () {}, clear: function () {}, trigger: trigger
            },
            Activity: {
                active: active,
                call: function (fn) { backCallback = fn; },
                back: function () { if (backCallback) backCallback(); else L.Activity.backward(); },
                push: function (data) {
                    var node, rec;
                    if (components[data.component]) {
                        var instance = new components[data.component](data);
                        instance.activity = { loader: function () {}, toggle: function () {} };
                        instance.create(); node = instance.render(true);
                        rec = record(node, data.component, data.title); rec.instance = instance;
                    } else {
                        node = el('div', 'activity activity--active');
                        var full = el('section', 'full-start');
                        var image = el('img', 'fixture-poster'); image.src = data.poster || art(0); full.appendChild(image);
                        var info = el('div', 'fixture-film');
                        info.appendChild(el('small', '', 'ШТАТНАЯ СТРАНИЦА ФИЛЬМА / ТЕСТОВЫЙ СТЕНД'));
                        info.appendChild(el('h1', '', data.title || 'Фильм'));
                        info.appendChild(el('p', '', 'Удар снизу завершён. Плагин передал штатное событие hover:enter карточке и убрал игровую сцену. Здесь в Lampa открываются описание, источники и плеер.'));
                        info.appendChild(button('← Назад в мир', function () { L.Activity.backward(); }));
                        full.appendChild(info); node.appendChild(full);
                        rec = record(node, data.component || 'full', data.title);
                    }
                    stack.push(rec); showActivity(rec);
                },
                backward: function () {
                    records.backward++;
                    backCallback = false;
                    // Real Lampa: on the root activity Back changes nothing.
                    if (stack.length > 1) {
                        var old = stack.pop(); if (old.instance) old.instance.destroy();
                        showActivity(active());
                    }
                }
            },
            Select: {
                opened: function () { return doc.body.classList.contains('selectbox--open'); },
                show: function (data) {
                    returnController = current; closeOverlay();
                    overlay = selectRoot;
                    selectBody.innerHTML = '';
                    selectRoot.querySelector('.selectbox__title').textContent = data.title;
                    var panel = el('div', 'fixture-panel');
                    data.items.forEach(function (item) { panel.appendChild(button(item.title, function () { closeOverlay(); data.onSelect(item); })); });
                    selectBody.appendChild(panel);
                    doc.body.classList.add('selectbox--open');
                    L.Controller.add('select', { back: function () { closeOverlay(); data.onBack(); } }); L.Controller.toggle('select');
                }
            }
        };
        L.Controller.add('head', { toggle: function () {}, down: function () { L.Controller.toggle('content'); }, back: function () { L.Controller.toggle('content'); }, enter: function () { win.RadicalThemes.openGallery(); } });
        setupContent(); L.Controller.toggle('content'); win.appready = true;
        if (!options.test) {
            doc.addEventListener('keydown', function (e) {
                var map = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', Enter: 'enter', Escape: 'back', Backspace: 'back' };
                var action = map[e.key];
                if (action) { e.preventDefault(); L.Controller.trigger(action); }
            });
        }
        return { records: records, rows: rows, root: catalogRoot, content: content, selectRoot: selectRoot, store: store, bus: bus, trigger: trigger, event: event, makeCard: makeCard, showOverlay: showOverlay, closeOverlay: closeOverlay, switchLayout: switchLayout, active: active, controllers: controllers };
    }
    if (typeof module !== 'undefined' && module.exports) module.exports = createLampaFixture;
    else scope.createLampaFixture = createLampaFixture;
})(typeof window === 'undefined' ? this : window);
