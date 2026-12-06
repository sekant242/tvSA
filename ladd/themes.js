/**
 * Radical Themes — темы оформления Lampa (ES5, без сборки).
 * NES: карточки-блоки, бег между фильмами, прыжок-удар по OK, падение вниз.
 * Персонаж из предоставленного спрайт-листа, встроен в этот файл.
 * CanvasHost не подменяет глобальные API Lampa и уступает управление
 * меню, странице фильма, плееру, настройкам и диалогам.
 */
(function () {
    'use strict';

    if (window.__lampa_radical_themes__) return;
    window.__lampa_radical_themes__ = true;

    var PLUGIN_VERSION = '4.4.2';
    var GALLERY_COMPONENT = 'radical_themes_gallery';
    var STYLE_ID = 'lampa-radical-themes';
    var ACTIVE_KEY = 'lampa_radical_theme_active';

    var LOG_PLUGIN = 'Themes';
    var LOG_PREFIX = '[Themes]';

    function pluginLog(level, message, data) {
        try {
            var registry = window.LAMPA_LOGS;
            if (!registry) {
                registry = [];
                window.LAMPA_LOGS = registry;
            }
            registry.push({
                t: Date.now(),
                level: level,
                plugin: LOG_PLUGIN,
                text: String(message),
                data: (typeof data === 'undefined') ? null : data
            });
            while (registry.length > 2000) registry.shift();
        } catch (e) {}

        try {
            if (typeof console === 'undefined' || !console) return;
            var sink = console[level] || console.log;
            if (!sink) return;
            if (typeof data === 'undefined' || data === null) sink.call(console, LOG_PREFIX + ' ' + message);
            else sink.call(console, LOG_PREFIX + ' ' + message, data);
        } catch (e2) {}
    }

    function logInfo(message, data) { pluginLog('info', message, data); }
    function logWarn(message, data) { pluginLog('warn', message, data); }
    function logError(message, data) { pluginLog('error', message, data); }

    var ICON_HEAD =
        '<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">' +
        '<path d="M12 3a9 9 0 0 0 0 18h1.5a2.5 2.5 0 0 0 0-5H12a1 1 0 0 1-1-1 1 1 0 0 1 1-1h2.5A6.5 6.5 0 0 0 21 7.5C21 4.9 16.97 3 12 3zm-4.5 7A1.5 1.5 0 1 1 9 8.5 1.5 1.5 0 0 1 7.5 10zm3-3A1.5 1.5 0 1 1 12 5.5 1.5 1.5 0 0 1 10.5 7zm4.5 0a1.5 1.5 0 1 1 1.5-1.5A1.5 1.5 0 0 1 15 7zm-7.5 6A1.5 1.5 0 1 1 9 11.5 1.5 1.5 0 0 1 7.5 13z" fill="currentColor"/>' +
        '</svg>';

    var ICON_SETTINGS =
        '<svg width="39" height="39" viewBox="0 0 39 39" fill="none" xmlns="http://www.w3.org/2000/svg">' +
        '<rect x="2" y="2" width="16" height="16" rx="3" stroke="white" stroke-width="3"/>' +
        '<rect x="21" y="2" width="16" height="16" rx="3" stroke="white" stroke-width="3" opacity=".5"/>' +
        '<rect x="2" y="21" width="16" height="16" rx="3" stroke="white" stroke-width="3" opacity=".5"/>' +
        '<rect x="21" y="21" width="16" height="16" rx="3" fill="white"/>' +
        '</svg>';

    // =========================================================================
    // РЕЕСТР ТЕМ
    // =========================================================================
    var THEMES = {};
    var ORDER = [];

    function storageField(name, fallback) {
        try {
            if (window.Lampa && Lampa.Storage && typeof Lampa.Storage.field === 'function') {
                var v = Lampa.Storage.field(name);
                if (typeof v !== 'undefined' && v !== null && v !== '') return v;
            }
        } catch (e) {}
        try {
            if (window.Lampa && Lampa.Storage && typeof Lampa.Storage.get === 'function') {
                var g = Lampa.Storage.get(name, undefined);
                if (typeof g !== 'undefined' && g !== null && g !== '') return g;
            }
        } catch (e2) {}
        return fallback;
    }

    function setClass(node, cls, on) {
        if (!node || !node.classList) return;
        if (on && !node.classList.contains(cls)) node.classList.add(cls);
        else if (!on && node.classList.contains(cls)) node.classList.remove(cls);
    }

    // =========================================================================
    // CANVAS HOST — один цикл, кэш каталога и безопасный возврат в Lampa
    // =========================================================================
    var CanvasHost = (function () {
        var canvas = null;
        var ctx = null;
        var activeTheme = null;
        var active = false;
        var interactive = false;
        var failed = false;
        var rafId = null;
        var rafFallback = false;
        var observer = null;
        var syncTimer = null;
        var catalog = null;
        var dirty = true;
        var listeners = [];

        function controllerName() {
            try { return Lampa.Controller.enabled().name || ''; } catch (e) { return ''; }
        }

        function getRoot() {
            try {
                var a = Lampa.Activity.active();
                var node = a && a.activity && a.activity.render(true);
                if (node && !node.nodeType) node = node[0];
                // An activity can be in the process of attaching its slide.
                if (node && node.querySelectorAll) return node;
            } catch (e) {}
            return document.querySelector('.activity--active') || document.querySelector('.wrap__content');
        }

        function visible(node) {
            if (!node || node.nodeType !== 1) return false;
            // Retained dialogs/screensavers can be hidden by their parent, not
            // by the matching element itself. Their mere presence is not a lock.
            while (node && node.nodeType === 1) {
                if (node.hidden) return false;
                var s = window.getComputedStyle ? window.getComputedStyle(node) : node.style;
                // Do not test opacity: our own CSS makes native catalog content
                // transparent, but a newly inserted modal there must still win.
                if (s && (s.display === 'none' || s.visibility === 'hidden' || s.visibility === 'collapse')) return false;
                node = node.parentNode;
            }
            return true;
        }

        function hasVisible(selector, root) {
            var nodes = (root || document).querySelectorAll(selector);
            for (var i = 0; i < nodes.length; i++) {
                if (visible(nodes[i])) return true;
            }
            return false;
        }

        function isCatalogScreen(backdrop, ignoreController) {
            if (!document.body || document.hidden) return false;
            var root = getRoot();
            if (!root || !document.body.contains(root)) return false;
            try {
                var a = Lampa.Activity.active();
                if (a && (a.component === 'full' || a.component === GALLERY_COMPONENT || a.component === 'player')) return false;
            } catch (e) {}
            if (root.querySelector('.full-start, .full-start-new, .rt-gal') || !root.querySelector('.card')) return false;
            if (hasVisible('.player, .youtube-player, .search-box, .console, .screensaver') || /\bsearch--open\b/.test(document.body.className)) return false;
            if (backdrop) {
                // Leaving the card controller does not mean leaving the theme.
                // Native chrome can own input over a frozen NES catalog. Unknown
                // screens and dialogs inside theme-hidden content still fail open.
                return !!(activeTheme && activeTheme.keepVisible && activeTheme.keepVisible(controllerName()) && !hasVisible('.wrap__content .modal'));
            }
            if (/\b(settings--open|selectbox--open|menu--open|search--open)\b/.test(document.body.className)) return false;
            // Select.init() permanently appends a display:block .selectbox.
            // Its fixed content slides off screen when closed; neither DOM
            // presence nor the wrapper's computed display tells us it is open.
            // Use native state (and the body class above), never that wrapper.
            try {
                if (Lampa.Select && typeof Lampa.Select.opened === 'function' && Lampa.Select.opened() === true) return false;
            } catch (e2) {}
            if (hasVisible('.modal')) return false;
            if (!ignoreController && activeTheme && activeTheme.canDisplay && !activeTheme.canDisplay(controllerName())) return false;
            return true;
        }

        function cardData(c) {
            var te = c.querySelector('.card__title, .card-more__title');
            var ie = c.querySelector('.card__img');
            var ve = c.querySelector('.card__vote');
            var data = c.card_data || {};
            var more = c.classList.contains('card-more') || c.classList.contains('items-line__more');
            var view = c.querySelector('.card__view') || ie;
            // Layout dimensions ignore focus transforms and keep the user's
            // native Lampa card size, including portrait/landscape variants.
            var vw = view ? view.offsetWidth : 0;
            var vh = view ? view.offsetHeight : 0;
            return {
                el: c,
                title: (te ? String(te.textContent || '').trim() : '') || data.title || data.name || (more ? 'Ещё' : 'Без названия'),
                img: ie ? (ie.getAttribute('data-src') || ie.currentSrc || ie.src || '') : '',
                imageEl: ie,
                nativeWidth: vw, nativeHeight: vh,
                captionHeight: vh ? Math.max(0, c.offsetHeight - vh) : 0,
                vote: ve ? String(ve.textContent || '').trim() : '',
                data: data,
                more: more
            };
        }

        function usableCard(c) {
            return !c.hidden && !c.classList.contains('hide') && c.style.display !== 'none';
        }

        function collectCatalog(force) {
            var root = getRoot();
            if (!force && !dirty && catalog && catalog.root === root) return catalog;
            var cats = [];
            cats.root = root;
            if (root) {
                var lines = root.querySelectorAll('.items-line');
                var i, j, list, cards, title;
                for (i = 0; i < lines.length; i++) {
                    // Lampa uses visibility:hidden for distant lazy rows. They
                    // still belong to the world; only explicitly removed rows go.
                    if (lines[i].hidden || lines[i].classList.contains('hide') || lines[i].style.display === 'none') continue;
                    cards = lines[i].querySelectorAll('.card, .card-more');
                    list = [];
                    for (j = 0; j < cards.length; j++) {
                        if (usableCard(cards[j])) list.push(cardData(cards[j]));
                    }
                    if (!list.length) continue;
                    // Some versions expose "more" only in the row heading.
                    var more = lines[i].querySelector('.items-line__more');
                    if (more && !lines[i].querySelector('.card-more')) {
                        list.push({ el: more, title: 'Ещё', img: '', vote: '', more: true });
                    }
                    title = lines[i].querySelector('.items-line__title');
                    cats.push({ el: lines[i], name: title ? String(title.textContent || '').trim() : 'Категория ' + (i + 1), films: list });
                }
                // Full categories, search and favourites use a grid, not items-line.
                if (!cats.length) {
                    cards = root.querySelectorAll('.card, .card-more');
                    var top = null;
                    var row = null;
                    var fallbackCols = Math.max(2, Math.floor((window.innerWidth || 1280) / 180));
                    var measured = false;
                    try { title = Lampa.Activity.active().title; } catch (e) { title = ''; }
                    for (i = 0; i < cards.length; i++) {
                        if (!usableCard(cards[i])) continue;
                        var rect = cards[i].getBoundingClientRect();
                        // offsetTop ignores the focused card's CSS scale/lift;
                        // its visual transform must not create a phantom row.
                        var layoutTop = cards[i].offsetParent ? cards[i].offsetTop : rect.top;
                        if (rect.width > 0) measured = true;
                        if (!row || (measured ? Math.abs(layoutTop - top) > 10 : row.films.length >= fallbackCols)) {
                            row = { el: root, name: title || 'Каталог', films: [] };
                            cats.push(row);
                            top = layoutTop;
                        }
                        row.films.push(cardData(cards[i]));
                    }
                }
            }
            catalog = cats;
            dirty = false;
            return cats;
        }

        function ensureCanvas() {
            if (canvas && canvas.parentNode) return;
            canvas = document.createElement('canvas');
            canvas.id = 'rt-stage-canvas';
            canvas.className = 'rt-stage-canvas';
            canvas.setAttribute('role', 'application');
            canvas.setAttribute('aria-label', 'Каталог. Стрелки — перемещение, OK — выбор, Назад — выход.');
            try { ctx = canvas.getContext('2d'); } catch (e) { ctx = null; }
            document.body.appendChild(canvas);
        }

        function stopLoop() {
            if (rafId === null) return;
            if (rafFallback) clearTimeout(rafId);
            else if (typeof window.cancelAnimationFrame === 'function') window.cancelAnimationFrame(rafId);
            rafId = null;
        }

        function scheduleFrame() {
            if (!active || rafId !== null) return;
            rafFallback = typeof window.requestAnimationFrame !== 'function';
            rafId = rafFallback ? setTimeout(drawFrame, 33) : window.requestAnimationFrame(drawFrame);
        }

        function setInteractive(on) {
            interactive = on;
            setClass(document.body, 'rt-canvas-passive', active && !on);
            if (activeTheme && typeof activeTheme.interaction === 'function') activeTheme.interaction(on);
        }

        function setVisible(on) {
            var changed = active !== on;
            active = on;
            if (canvas) canvas.style.display = on ? 'block' : 'none';
            setClass(document.body, 'rt-canvas-active', on);
            if (!on) { stopLoop(); setInteractive(false); }
            if (changed && activeTheme && typeof activeTheme.visibility === 'function') activeTheme.visibility(on);
        }

        function fail(error) {
            failed = true;
            logError('Canvas-тема остановлена; возвращён интерфейс Lampa', { error: String(error && error.message || error) });
            try { setVisible(false); } catch (e) {}
        }

        function drawFrame(ts) {
            rafId = null;
            if (!active || !activeTheme || !ctx) return;
            var dpr = Math.min(activeTheme.pixelRatio || 2, window.devicePixelRatio || 1);
            var w = window.innerWidth || 1280;
            var h = window.innerHeight || 720;
            if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
                canvas.width = Math.round(w * dpr);
                canvas.height = Math.round(h * dpr);
            }
            ctx.save();
            try {
                if (ctx.setTransform) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
                activeTheme.render(ctx, {
                    width: w, height: h,
                    time: (typeof ts === 'number' ? ts : Date.now()) / 1000,
                    catalog: collectCatalog(), canvas: canvas, interactive: interactive
                });
            } catch (e) { fail(e); }
            ctx.restore();
            // Repaint a paused backdrop once (including resize), not a second
            // animation loop running behind native menu/dialog navigation.
            if (interactive) scheduleFrame();
        }

        function update() {
            syncTimer = null;
            if (!activeTheme || failed || !ctx) return;
            try {
                var input = isCatalogScreen(false);
                if ((!input && !isCatalogScreen(true)) || !collectCatalog().length) {
                    setVisible(false);
                    return;
                }
                setVisible(true);
                setInteractive(input);
                // Reclaim only a catalog controller, never a menu, player or dialog.
                if (input && typeof activeTheme.activate === 'function') activeTheme.activate();
                if (!input) stopLoop();
                scheduleFrame();
            } catch (e) { fail(e); }
        }

        function refresh() {
            dirty = true;
            if (!activeTheme || syncTimer !== null) return;
            syncTimer = setTimeout(update, 40);
        }

        function onVisibility() {
            if (document.hidden) setVisible(false);
            else refresh();
        }

        function subscribe(bus, type, fn) {
            if (!bus || typeof bus.follow !== 'function') return;
            bus.follow(type, fn);
            listeners.push({ bus: bus, type: type, fn: fn });
        }

        function mount(themeDef) {
            unmount();
            activeTheme = themeDef || null;
            if (!activeTheme || typeof activeTheme.render !== 'function') return;
            failed = false;
            ensureCanvas();
            // Fail open on old/disabled Canvas implementations.
            if (!ctx) { logWarn('Canvas 2D недоступен — оставлен стандартный интерфейс'); return; }
            try {
                if (typeof activeTheme.mount === 'function') activeTheme.mount({
                    canvas: canvas, collectCatalog: collectCatalog, getRoot: getRoot,
                    refresh: refresh, canShow: isCatalogScreen,
                    canResume: function () { return isCatalogScreen(false, true); },
                    isVisible: function () { return active; }
                });
                if (typeof MutationObserver === 'function') {
                    observer = new MutationObserver(function (mutations) {
                        for (var i = 0; i < mutations.length; i++) {
                            // The theme's canvas/ARIA updates are not catalog mutations.
                            if (mutations[i].target === canvas) continue;
                            refresh();
                            break;
                        }
                    });
                    observer.observe(document.body, {
                        childList: true, subtree: true, attributes: true,
                        attributeFilter: ['class', 'src', 'data-src', 'hidden']
                    });
                }
                subscribe(Lampa.Listener, 'activity', refresh);
                // Lampa can apply its card/font sizes after the window resize.
                subscribe(Lampa.Listener, 'resize_end', refresh);
                subscribe(Lampa.Controller && Lampa.Controller.listener, 'toggle', refresh);
                window.addEventListener('resize', refresh);
                document.addEventListener('visibilitychange', onVisibility);
                update();
            } catch (e) { fail(e); }
        }

        function unmount() {
            active = interactive = false;
            stopLoop();
            if (syncTimer !== null) { clearTimeout(syncTimer); syncTimer = null; }
            if (observer) { observer.disconnect(); observer = null; }
            for (var i = 0; i < listeners.length; i++) {
                var l = listeners[i];
                if (typeof l.bus.remove === 'function') l.bus.remove(l.type, l.fn);
            }
            listeners = [];
            window.removeEventListener('resize', refresh);
            document.removeEventListener('visibilitychange', onVisibility);
            if (activeTheme && typeof activeTheme.unmount === 'function') {
                try { activeTheme.unmount(); } catch (e) { logWarn('Очистка темы', { error: e.message }); }
            }
            activeTheme = null;
            catalog = null;
            dirty = true;
            failed = false;
            if (canvas) canvas.style.display = 'none';
            setClass(document.body, 'rt-canvas-active', false);
            setClass(document.body, 'rt-canvas-passive', false);
        }

        return { mount: mount, unmount: unmount, refresh: refresh, collectCatalog: collectCatalog };
    })();

    // =========================================================================
    // NES: кино-карточки как блоки, персонаж как живой курсор
    // =========================================================================
    // Small built-in 5x7 font, including Cyrillic: no web-font/CDN dependency.
    var FONT = {
        'A':'01110/10001/10001/11111/10001/10001/10001',
        'B':'11110/10001/10001/11110/10001/10001/11110',
        'C':'01111/10000/10000/10000/10000/10000/01111',
        'D':'11110/10001/10001/10001/10001/10001/11110',
        'E':'11111/10000/10000/11110/10000/10000/11111',
        'F':'11111/10000/10000/11110/10000/10000/10000',
        'G':'01111/10000/10000/10111/10001/10001/01111',
        'H':'10001/10001/10001/11111/10001/10001/10001',
        'I':'11111/00100/00100/00100/00100/00100/11111',
        'J':'00111/00010/00010/00010/10010/10010/01100',
        'K':'10001/10010/10100/11000/10100/10010/10001',
        'L':'10000/10000/10000/10000/10000/10000/11111',
        'M':'10001/11011/10101/10101/10001/10001/10001',
        'N':'10001/11001/10101/10011/10001/10001/10001',
        'O':'01110/10001/10001/10001/10001/10001/01110',
        'P':'11110/10001/10001/11110/10000/10000/10000',
        'Q':'01110/10001/10001/10001/10101/10010/01101',
        'R':'11110/10001/10001/11110/10100/10010/10001',
        'S':'01111/10000/10000/01110/00001/00001/11110',
        'T':'11111/00100/00100/00100/00100/00100/00100',
        'U':'10001/10001/10001/10001/10001/10001/01110',
        'V':'10001/10001/10001/10001/10001/01010/00100',
        'W':'10001/10001/10001/10101/10101/11011/10001',
        'X':'10001/10001/01010/00100/01010/10001/10001',
        'Y':'10001/10001/01010/00100/00100/00100/00100',
        'Z':'11111/00001/00010/00100/01000/10000/11111',
        'Б':'11111/10000/10000/11110/10001/10001/11110',
        'Г':'11111/10000/10000/10000/10000/10000/10000',
        'Д':'00110/01010/01010/01010/01010/11111/10001',
        'Ж':'10101/10101/01110/00100/01110/10101/10101',
        'З':'01110/10001/00001/00110/00001/10001/01110',
        'И':'10001/10001/10011/10101/11001/10001/10001',
        'Й':'01010/00100/10001/10011/10101/11001/10001',
        'Л':'00111/01001/01001/01001/01001/10001/10001',
        'П':'11111/10001/10001/10001/10001/10001/10001',
        'У':'10001/10001/10001/01111/00001/10001/01110',
        'Ф':'00100/01110/10101/10101/10101/01110/00100',
        'Ц':'10010/10010/10010/10010/10010/11111/00001',
        'Ч':'10001/10001/10001/01111/00001/00001/00001',
        'Ш':'10101/10101/10101/10101/10101/10101/11111',
        'Щ':'10101/10101/10101/10101/10101/11111/00001',
        'Ъ':'11000/01000/01000/01110/01001/01001/01110',
        'Ы':'10001/10001/10001/11101/10011/10011/11101',
        'Ь':'10000/10000/10000/11110/10001/10001/11110',
        'Э':'11110/00001/00001/01111/00001/00001/11110',
        'Ю':'10110/11001/11001/11001/11001/11001/10110',
        'Я':'01111/10001/10001/01111/00101/01001/10001',
        '0':'01110/10001/10011/10101/11001/10001/01110',
        '1':'00100/01100/00100/00100/00100/00100/01110',
        '2':'01110/10001/00001/00010/00100/01000/11111',
        '3':'11110/00001/00001/01110/00001/00001/11110',
        '4':'00010/00110/01010/10010/11111/00010/00010',
        '5':'11111/10000/10000/11110/00001/00001/11110',
        '6':'01110/10000/10000/11110/10001/10001/01110',
        '7':'11111/00001/00010/00100/01000/01000/01000',
        '8':'01110/10001/10001/01110/10001/10001/01110',
        '9':'01110/10001/10001/01111/00001/00001/01110',
        '?':'01110/10001/00001/00010/00100/00000/00100',
        '!':'00100/00100/00100/00100/00100/00000/00100',
        '.':'00000/00000/00000/00000/00000/00110/00110',
        ',':'00000/00000/00000/00000/00110/00100/01000',
        ':':'00000/00110/00110/00000/00110/00110/00000',
        '-':'00000/00000/00000/11111/00000/00000/00000',
        '/':'00001/00001/00010/00100/01000/10000/10000',
        '+':'00000/00100/00100/11111/00100/00100/00000',
        '×':'00000/10001/01010/00100/01010/10001/00000',
        '←':'00000/00100/01000/11111/01000/00100/00000',
        '→':'00000/00100/00010/11111/00010/00100/00000',
        '↑':'00100/01110/10101/00100/00100/00100/00100',
        '↓':'00100/00100/00100/00100/10101/01110/00100',
        ' ':'00000/00000/00000/00000/00000/00000/00000'
    };
    var aliases = { 'А':'A','В':'B','С':'C','Е':'E','Ё':'E','Н':'H','К':'K','М':'M','О':'O','Р':'P','Т':'T','Х':'X','—':'-','–':'-','«':' ', '»':' ', '"':' ', "'":' ' };
    var NESTheme = (function () {
        var CONTROL = 'radical_themes_nes';
        var LEFT = 48, CARD_TOP = 32, TOP = 72, ACTOR_GAP = 80;
        var rowLayouts = [], sceneScale = 1, layoutScale = 0;
        // 6 x 4 frames, 40 x 40 pixels. The supplied 1440 x 960 sheet was
        // reduced losslessly by 6; alpha and the original black outlines remain.
        // Regenerate the inline copy with: python3 tools/embed-nes-sprite.py
        var SPRITE_DATA = 'data:image/png;base64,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';
        var FRAMES = {
            idle: [0, 1, 2, 3, 4, 5], walk: [6, 7, 8, 9, 10, 11],
            run: [12, 13, 14, 15, 16, 17], jump: [18, 19, 20, 21, 22, 23]
        };
        var host = null, sprite = null, scene = null, paint = null;
        var catalog = [], root = null, selected = null, previousFocus = null;
        var row = 0, column = 0, wantedColumn = 0;
        var actor = { x: 0, y: 0, facing: 1 };
        var motion = null, pending = null, landing = 0;
        var cameraX = 0, cameraY = 0, lastTime = null, clock = 0;
        var width = 1138, height = 640, footerH = 40;
        var hits = [], coins = 0, mounted = false, shown = false, inputEnabled = false;
        var nativeName = 'content', nativeController = null;
        var imageCache = [], memories = [];
        var textCache = {}, textKeys = [];
        var touch = null, lastTouch = 0, lastHover = null;

        var glyphs = {};
        for (var letter in FONT) {
            if (FONT.hasOwnProperty(letter)) glyphs[letter] = FONT[letter].split('/');
        }
        for (var alias in aliases) {
            if (aliases.hasOwnProperty(alias)) glyphs[alias] = glyphs[aliases[alias]];
        }

        function clamp(n, a, b) { return Math.max(a, Math.min(b, n)); }
        function mix(a, b, p) { return a + (b - a) * p; }
        function pad(n) { return (n < 10 ? '0' : '') + n; }
        function cellAt(r, c) { return rowLayouts[r] && rowLayouts[r].cards[c]; }
        function floorAt(r) { return rowLayouts[r] ? rowLayouts[r].floor : TOP + 400; }
        function xAt(c, r) {
            var cell = cellAt(typeof r === 'number' ? r : row, c);
            return cell ? cell.x + cell.width / 2 : LEFT + 80;
        }

        function layoutCatalog(next) {
            rowLayouts = [];
            layoutScale = sceneScale;
            var top = TOP;
            for (var r = 0; r < next.length; r++) {
                var films = next[r].films;
                var fallbackW = 160, fallbackH = 240;
                for (var f = 0; f < films.length; f++) {
                    if (films[f].nativeWidth > 0 && films[f].nativeHeight > 0) {
                        fallbackW = films[f].nativeWidth;
                        fallbackH = films[f].nativeHeight;
                        break;
                    }
                }
                var line = { top: top, cards: [], height: 0, width: 0, floor: 0 };
                var x = LEFT, tallest = 0;
                for (var c = 0; c < films.length; c++) {
                    var film = films[c];
                    var pw = Math.max(1, Math.round((film.nativeWidth || fallbackW) / sceneScale));
                    var ph = Math.max(1, Math.round((film.nativeHeight || fallbackH) / sceneScale));
                    var caption = Math.max(48, Math.round((film.captionHeight || 0) / sceneScale));
                    var cell = { x: x, top: 0, width: pw + 12, height: ph + 6 + caption, posterWidth: pw, posterHeight: ph };
                    line.cards.push(cell);
                    tallest = Math.max(tallest, cell.height);
                    x += cell.width + 32;
                }
                line.width = x - 32 + LEFT;
                line.floor = top + CARD_TOP + tallest + ACTOR_GAP;
                // Align undersides, including mixed portrait/wide cards: the
                // character always has room underneath and can hit every card.
                for (c = 0; c < line.cards.length; c++) line.cards[c].top = line.floor - ACTOR_GAP - line.cards[c].height;
                line.height = line.floor + 32 - top;
                rowLayouts.push(line);
                top += line.height;
            }
        }

        function rowAtY(y) {
            var low = 0, high = rowLayouts.length - 1;
            while (low < high) {
                var mid = Math.floor((low + high) / 2);
                if (rowLayouts[mid].top + rowLayouts[mid].height < y) low = mid + 1;
                else high = mid;
            }
            return low;
        }

        function cardRect(r, c) {
            var cell = cellAt(r, c);
            if (!cell) return null;
            return {
                x: (cell.x - cameraX) * sceneScale, y: (cell.top - cameraY) * sceneScale,
                width: cell.width * sceneScale, height: cell.height * sceneScale,
                posterWidth: cell.posterWidth * sceneScale, posterHeight: cell.posterHeight * sceneScale
            };
        }

        function enabled() {
            try { return Lampa.Controller.enabled(); } catch (e) { return { name: '', controller: null }; }
        }
        function canDisplay(name) {
            if (name === CONTROL) return true;
            if (name !== 'content' && name !== 'items_line') return false;
            // Category filters can share the content controller with cards.
            // Give their native focused selector control, not an invisible
            // focus behind the scene. The NES backdrop itself stays in place.
            var page = host && host.getRoot();
            var focus = page && page.querySelector('.selector.focus');
            if (!focus) return true;
            while (focus && focus !== page) {
                if (focus.classList && (focus.classList.contains('card') || focus.classList.contains('card-more') || focus.classList.contains('items-line__more'))) return true;
                focus = focus.parentNode;
            }
            return false;
        }

        function keepVisible(name) {
            return name === CONTROL || name === 'content' || name === 'items_line' || name === 'menu' || name === 'head' || name === 'select' || name === 'modal' || name === 'settings' || name === 'settings_component';
        }

        function interaction(on) {
            var changed = inputEnabled !== on;
            inputEnabled = on;
            if (changed) lastTime = null;
            if (!on && changed) {
                cancelAction();
                remember();
                touch = lastHover = null;
            }
            var nativeUI = host && host.isVisible() && !on;
            var name = enabled().name;
            setClass(document.body, 'rt-native-head', nativeUI && name === 'head');
            setClass(document.body, 'rt-native-content', nativeUI && (name === 'content' || name === 'items_line'));
        }

        function emit(el, name) {
            if (!el) return;
            // A single native event works with both old jQuery cards and Maker.
            // Do not also click/trigger jQuery: that would open the film twice.
            var e = document.createEvent('Event');
            e.initEvent(name, false, true);
            el.dispatchEvent(e);
        }

        function remember() {
            if (!root || !selected) return;
            for (var i = memories.length - 1; i >= 0; i--) {
                if (memories[i].root === root) memories.splice(i, 1);
            }
            memories.push({ root: root, el: selected.el, wanted: wantedColumn });
            if (memories.length > 5) memories.shift();
        }

        function adoptCatalog(next) {
            if (next === catalog && layoutScale === sceneScale) return;
            var newRoot = next.root !== root;
            var oldRow = row, oldColumn = column;
            var oldX = xAt(column), oldY = floorAt(row);
            layoutCatalog(next);
            var keep = selected && selected.el;
            if (newRoot) {
                remember();
                root = next.root;
                keep = null;
                row = column = wantedColumn = 0;
                for (var m = 0; m < memories.length; m++) {
                    if (memories[m].root === root) {
                        keep = memories[m].el;
                        wantedColumn = memories[m].wanted;
                    }
                }
                motion = pending = null;
                cameraX = cameraY = 0;
            }
            catalog = next;
            if (!catalog.length) { selected = null; pending = motion = null; return; }
            var found = false;
            var focusRow = -1, focusCol = 0;
            for (var r = 0; r < catalog.length; r++) {
                for (var c = 0; c < catalog[r].films.length; c++) {
                    var el = catalog[r].films[c].el;
                    if (el === keep) { row = r; column = c; found = true; }
                    if (el.classList.contains('focus')) { focusRow = r; focusCol = c; }
                }
            }
            if (!found) {
                if (newRoot && focusRow >= 0) { row = focusRow; column = focusCol; }
                row = clamp(row, 0, catalog.length - 1);
                column = clamp(column, 0, catalog[row].films.length - 1);
                wantedColumn = column;
            }
            selected = catalog[row].films[column];
            if (newRoot || !previousFocus) previousFocus = selected.el;
            if (newRoot || !found) {
                motion = pending = null;
                actor.x = xAt(column);
                actor.y = floorAt(row);
                cameraX = Math.max(0, actor.x - width * 0.5);
                cameraY = Math.max(0, actor.y - (height - footerH - 20));
            } else if (oldRow !== row || oldColumn !== column || oldX !== xAt(column) || oldY !== floorAt(row)) {
                // Reflow/native card sizing keeps the selected element, not a
                // stale index or a motion aimed at the previous block geometry.
                cancelAction();
                cameraX = targetCameraX();
                cameraY = targetCameraY();
            }
            announce();
        }

        function announce() {
            if (!host || !selected) return;
            host.canvas.setAttribute('aria-label', 'NES. ' + selected.title + '. Ряд ' + (row + 1) + ', карточка ' + (column + 1) + '. Стрелки — бег и прыжок, OK — удар, Назад — выход.');
        }

        function takeControl() {
            if (!mounted || !shown || !host.canShow()) return;
            var e = enabled();
            if (e.name !== CONTROL && canDisplay(e.name)) {
                nativeName = e.name || 'content';
                nativeController = e.controller;
                Lampa.Controller.toggle(CONTROL);
            }
        }

        function nativeLineElement() {
            try {
                var el = nativeController.link.render(true);
                return el.nodeType ? el : el[0];
            } catch (e) { return null; }
        }

        function focusNative() {
            if (!selected || !host) return;
            // Let the real Line controller scroll to the row first. This drives
            // Lampa's lazy rows, onMore, last-focus memory and image visibility.
            // Grid controllers are not delegated: their column count can differ.
            var line = nativeLineElement();
            var current = -1;
            for (var i = 0; i < catalog.length; i++) {
                if (catalog[i].el === line) current = i;
            }
            if (line && current >= 0 && current !== row) {
                var dir = current < row ? 'down' : 'up';
                var steps = Math.min(30, Math.abs(current - row));
                for (i = 0; i < steps; i++) {
                    if (!nativeController || typeof nativeController[dir] !== 'function') break;
                    nativeController[dir]();
                    var next = enabled();
                    if (!canDisplay(next.name)) { host.refresh(); return; }
                    if (next.name !== CONTROL) {
                        nativeName = next.name;
                        nativeController = next.controller;
                    }
                }
                takeControl();
            }
            if (previousFocus && previousFocus !== selected.el) setClass(previousFocus, 'focus', false);
            // A native row toggle can focus its remembered card before we set
            // the requested column. Do not leave two focused selectors behind.
            var nativeFocus = catalog[row].el.querySelectorAll('.card.focus, .card-more.focus, .items-line__more.focus');
            for (var f = 0; f < nativeFocus.length; f++) {
                if (nativeFocus[f] !== selected.el) setClass(nativeFocus[f], 'focus', false);
            }
            setClass(selected.el, 'focus', true);
            previousFocus = selected.el;
            // Match Layer's one-shot visibility contract. Re-emitting visible
            // on every key would duplicate row actions and restart image loads.
            var reveal = [catalog[row].el, selected.el];
            for (var j = 0; j < reveal.length; j++) {
                if (!reveal[j].called_visible && reveal[j] !== root) {
                    reveal[j].called_visible = true;
                    emit(reveal[j], 'visible');
                }
            }
            emit(selected.el, 'hover:focus');
            host.refresh();
        }

        function cancelAction() {
            pending = motion = null;
            landing = 0;
            actor.x = xAt(column);
            actor.y = floorAt(row);
        }

        function choose(r, c) {
            if (!shown || !inputEnabled || pending || !catalog.length || !host.canShow()) return false;
            r = clamp(r, 0, catalog.length - 1);
            c = clamp(c, 0, catalog[r].films.length - 1);
            if (r === row && c === column) return true;
            row = r;
            column = c;
            selected = catalog[row].films[column];
            var tx = xAt(column), ty = floorAt(row);
            var distance = Math.abs(tx - actor.x);
            if (distance > 1) actor.facing = tx > actor.x ? 1 : -1;
            var airborne = Math.abs(ty - actor.y) > 6;
            motion = {
                type: airborne ? (ty > actor.y ? 'fall' : 'jump') : 'run',
                sx: actor.x, sy: actor.y, tx: tx, ty: ty, elapsed: 0,
                duration: airborne ? clamp(Math.abs(ty - actor.y) / 520, 0.38, 0.65) : clamp(distance / 680, 0.14, 0.42)
            };
            landing = 0;
            announce();
            focusNative();
            return true;
        }

        function move(direction) {
            if (!mounted || !shown || pending || !host.canShow()) return;
            adoptCatalog(host.collectCatalog());
            if (!selected) return;
            if (direction === 'left') {
                if (!column) { leave('menu'); return; }
                choose(row, column - 1);
                wantedColumn = column;
            } else if (direction === 'right') {
                choose(row, column + 1);
                wantedColumn = column;
            } else if (direction === 'up') {
                if (!row) { leave('up'); return; }
                choose(row - 1, wantedColumn);
            } else if (direction === 'down') {
                if (row < catalog.length - 1) choose(row + 1, wantedColumn);
                else {
                    // The first TV page can consist of only one lazy row.
                    // Toggling its native row scroll invokes main.onEnd/onNext.
                    if (nativeLineElement() && nativeController && typeof nativeController.down === 'function') {
                        nativeController.down();
                        takeControl();
                    }
                    focusNative();
                }
            }
        }

        function beginStrike() {
            motion = { type: 'strike', sx: actor.x, sy: floorAt(row), tx: xAt(column), ty: floorAt(row), elapsed: 0, duration: 0.62, hit: false };
        }

        function strike() {
            if (!shown || !selected || pending || !host.canShow()) return;
            pending = { el: selected.el, root: root };
            if (!motion) beginStrike(); // Otherwise run to the clicked block first.
        }

        function commitStrike() {
            var action = pending;
            pending = null; // Clear before dispatch, even if the handler throws.
            if (!action || !mounted || !shown || !host.canShow() || host.getRoot() !== action.root || !action.root.contains(action.el)) return;
            emit(action.el, 'hover:enter');
            host.refresh();
        }

        function leave(where) {
            if (!mounted) return;
            cancelAction();
            remember();
            if (where === 'back') Lampa.Activity.backward();
            else if (where === 'up') {
                // Native Up reaches a grid's filters or the main screen's head.
                Lampa.Controller.toggle(nativeName || 'content');
                var current = enabled().controller;
                if (current && typeof current.up === 'function') current.up();
                else Lampa.Controller.toggle('head');
            } else {
                Lampa.Controller.toggle(where);
                if (where === 'menu') armMenuBack();
            }
            host.refresh();
        }

        function longPress() {
            if (!shown || !selected || !inputEnabled || !host.canShow()) return;
            cancelAction();
            emit(selected.el, 'hover:long');
            host.refresh();
        }

        function strikeBump(progress) {
            return progress < 0.28 ? 0 : Math.sin(clamp((progress - 0.28) / 0.42, 0, 1) * Math.PI) * 12;
        }

        function targetCameraX() {
            var maxX = rowLayouts[row] ? Math.max(0, rowLayouts[row].width - width) : 0;
            return clamp(xAt(column) - width * 0.5, 0, maxX);
        }

        function targetCameraY() { return Math.max(0, floorAt(row) - (height - footerH - 20)); }

        function tick(dt) {
            clock += dt;
            // The native controller can change before the observer's 40ms sync.
            // Cancel immediately rather than finishing a strike behind its UI.
            if (pending && !host.canShow()) cancelAction();
            if (landing > 0) landing -= dt;
            if (motion) {
                var m = motion;
                m.elapsed += dt;
                var p = clamp(m.elapsed / m.duration, 0, 1);
                if (m.type === 'strike') {
                    // Crouch, jump into the underside, then land before opening.
                    var jump = clamp((p - 0.12) / 0.74, 0, 1);
                    var headHeight = [58, 70, 74, 74, 70, 60][Math.min(5, Math.floor(p * 6))];
                    var contactLift = ACTOR_GAP - headHeight + strikeBump(p);
                    // The raised fist meets the underside instead of passing
                    // through the poster/title. The block moves with the hit.
                    actor.y = m.sy - Math.min(Math.sin(jump * Math.PI) * 30, contactLift);
                    if (!m.hit && p >= 0.28) { m.hit = true; coins++; }
                } else {
                    var smooth = p * p * (3 - 2 * p);
                    actor.x = mix(m.sx, m.tx, smooth);
                    actor.y = mix(m.sy, m.ty, m.type === 'fall' ? p * p : smooth);
                    if (m.type === 'jump') actor.y -= Math.sin(Math.PI * p) * 54;
                }
                if (p >= 1) {
                    actor.x = m.tx; actor.y = m.ty;
                    motion = null;
                    if (m.type === 'strike') commitStrike();
                    else if (pending) beginStrike();
                    else if (m.type === 'fall' || m.type === 'jump') landing = 0.1;
                }
            }
            cameraX = mix(cameraX, targetCameraX(), Math.min(1, dt * 9));
            cameraY = mix(cameraY, targetCameraY(), Math.min(1, dt * 7));
        }

        function rect(x, y, w, h, color) {
            paint.fillStyle = color;
            paint.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
        }

        function text(value, x, y, size, color, maxChars) {
            value = String(value == null ? '' : value).toUpperCase();
            if (maxChars && value.length > maxChars) value = value.slice(0, Math.max(0, maxChars - 2)) + '..';
            if (!value) return;
            var key = '$' + color + '|' + size + '|' + value;
            var bitmap = textCache[key];
            if (!bitmap) {
                // Rasterize each label once, not thousands of pixel fillRect
                // calls per frame on a slow TV. Bound both text and poster caches.
                bitmap = document.createElement('canvas');
                bitmap.width = (value.length * 6 - 1) * size;
                bitmap.height = 7 * size;
                var ink = bitmap.getContext('2d');
                ink.fillStyle = color;
                for (var i = 0; i < value.length; i++) {
                    var g = glyphs[value.charAt(i)] || glyphs['?'];
                    for (var r = 0; r < 7; r++) {
                        for (var c = 0; c < 5; c++) {
                            if (g[r].charAt(c) === '1') ink.fillRect((i * 6 + c) * size, r * size, size, size);
                        }
                    }
                }
                textCache[key] = bitmap;
                textKeys.push(key);
                if (textKeys.length > 160) delete textCache[textKeys.shift()];
            }
            paint.drawImage(bitmap, Math.round(x), Math.round(y));
        }

        function titleLines(value, limit) {
            var str = String(value || 'Без названия').toUpperCase();
            if (str.length <= limit) return [str];
            var split = str.lastIndexOf(' ', limit);
            if (split < 1) split = limit;
            return [str.slice(0, split), str.slice(split).replace(/^\s+/, '')];
        }

        function cloud(x, y, size) {
            x = Math.round(x); y = Math.round(y);
            rect(x + size * 2, y, size * 5, size, '#d8edff');
            rect(x + size, y + size, size * 8, size * 2, '#d8edff');
            rect(x, y + size * 3, size * 10, size * 2, '#fff8ed');
            rect(x + size, y + size * 5, size * 8, size, '#d8edff');
        }

        function hill(x, y, size) {
            for (var i = 0; i < 7; i++) {
                rect(x + (6 - i) * size, y - (7 - i) * size, (i * 2 + 2) * size, size, '#50b858');
            }
            rect(x + size * 6, y - size * 5, size, size * 2, '#238d4c');
            rect(x + size * 9, y - size * 3, size, size, '#238d4c');
        }

        function platform(y, r) {
            rect(0, y, width, 24, '#6c2c18');
            rect(0, y, width, 3, '#ffe0a0');
            var offset = Math.floor(cameraX * 0.4) % 32;
            for (var x = -32 - offset; x < width + 32; x += 32) {
                rect(x + 1, y + 4, 30, 9, '#d87830');
                rect(x + 2, y + 4, 28, 2, '#f8b060');
                rect(x + 17, y + 15, 30, 8, '#c85828');
                rect(x + 18, y + 15, 28, 2, '#ef9848');
            }
            // Little level number stamped into the platform, not interactive.
            rect(10, y + 5, 25, 14, '#6c2c18');
            text(pad(r + 1), 17, y + 8, 1, '#ffe0a0');
        }

        function coin(x, y, small) {
            var s = small ? 1 : 2;
            rect(x + s * 2, y, s * 4, s * 10, '#a85418');
            rect(x + s, y + s, s * 6, s * 8, '#f8b828');
            rect(x + s * 2, y + s, s * 2, s * 7, '#fff0a0');
            rect(x + s * 5, y + s * 2, s, s * 6, '#e89018');
        }

        function poster(film) {
            if (!film.img && film.imageEl && !film.el.called_visible) {
                // The world can show a row before native scrolling reaches it.
                // Ask only visible cards to load their own source-specific art.
                film.el.called_visible = true;
                emit(film.el, 'visible');
                film.img = film.imageEl.getAttribute('data-src') || film.imageEl.currentSrc || film.imageEl.src || '';
                host.refresh();
            }
            if (!film.img) return null;
            if (film.imageEl && (film.imageEl.currentSrc || film.imageEl.src) === film.img) {
                // Reuse even an in-flight native image rather than decoding a
                // second copy of every visible poster on memory-limited TVs.
                return film.imageEl.complete && film.imageEl.naturalWidth ? film.imageEl : null;
            }
            for (var i = 0; i < imageCache.length; i++) {
                if (imageCache[i].url === film.img) {
                    var cached = imageCache.splice(i, 1)[0];
                    imageCache.push(cached);
                    return cached.image.complete && cached.image.naturalWidth ? cached.image : null;
                }
            }
            var image = new Image();
            image.src = film.img;
            imageCache.push({ url: film.img, image: image });
            // Bounded LRU: only visible blocks request posters, never the whole catalog.
            if (imageCache.length > 40) {
                var old = imageCache.shift();
                old.image.src = '';
            }
            return null;
        }

        function block(film, r, c) {
            var cell = cellAt(r, c);
            var CARD_W = cell.width, CARD_H = cell.height;
            var x = Math.round(cell.x - cameraX), y = Math.round(cell.top - cameraY);
            if (x + CARD_W < 0 || x > width || y + CARD_H < 65 || y > height - footerH) return;
            var focused = r === row && c === column;
            var bump = 0;
            var strikeProgress = motion && motion.type === 'strike' && focused ? motion.elapsed / motion.duration : 0;
            if (strikeProgress) bump = strikeBump(strikeProgress);
            y = Math.round(y - bump);
            rect(x + 4, y + 5, CARD_W, CARD_H, '#244a9a');
            rect(x, y, CARD_W, CARD_H, '#70301c');
            rect(x, y, CARD_W - 3, CARD_H - 3, focused ? '#ffec8c' : '#e89c48');
            rect(x + 3, y + 3, CARD_W - 9, CARD_H - 9, focused ? '#f8c048' : '#bd682c');
            rect(x + 6, y + 6, CARD_W - 12, CARD_H - 12, '#17233c');
            var img = poster(film);
            if (img) {
                var iw = img.naturalWidth, ih = img.naturalHeight;
                // Contain the ENTIRE source at native poster size. Never crop a
                // portrait to the old short/wide question-block thumbnail.
                var ratio = Math.min(cell.posterWidth / iw, cell.posterHeight / ih);
                var dw = iw * ratio, dh = ih * ratio;
                paint.drawImage(img, 0, 0, iw, ih, x + 6 + (cell.posterWidth - dw) / 2, y + 6 + (cell.posterHeight - dh) / 2, dw, dh);
            } else {
                rect(x + 6, y + 6, cell.posterWidth, cell.posterHeight, film.more ? '#d88c30' : '#263b60');
                text(film.more ? '→' : '?', x + CARD_W / 2 - 15, y + 6 + cell.posterHeight / 2 - 21, 6, film.more ? '#fff0b0' : '#637aa4');
            }
            var limit = Math.max(1, Math.floor((CARD_W - 16) / 12));
            var lines = titleLines(film.title, limit);
            var captionY = y + 6 + cell.posterHeight + 8;
            text(lines[0], x + 8, captionY, 2, '#fff4dc', limit);
            if (lines[1]) text(lines[1], x + 8, captionY + 16, 2, '#fff4dc', limit);
            // Four metal pixels make a poster feel like an NES question block.
            rect(x + 2, y + 2, 2, 2, '#fff4c4');
            rect(x + CARD_W - 5, y + 2, 2, 2, '#fff4c4');
            rect(x + 2, y + CARD_H - 5, 2, 2, '#70301c');
            rect(x + CARD_W - 5, y + CARD_H - 5, 2, 2, '#70301c');
            if (film.vote) {
                var vote = String(film.vote).slice(0, 4);
                rect(x + CARD_W - 60, y + 9, 50, 20, '#17233c');
                text(vote, x + CARD_W - 56, y + 12, 2, '#ffe08c', 4);
            }
            if (focused) {
                rect(x - 4, y - 4, CARD_W + 8, 2, '#fff6c4');
                rect(x - 4, y - 4, 2, CARD_H + 8, '#fff6c4');
                rect(x + CARD_W + 2, y - 4, 2, CARD_H + 8, '#fff6c4');
                rect(x - 4, y + CARD_H + 2, CARD_W + 8, 2, '#fff6c4');
                if (strikeProgress >= 0.28) {
                    var lift = (strikeProgress - 0.28) * 92;
                    coin(x + CARD_W / 2 - 8, y - 22 - lift, false);
                    text('+1', x + CARD_W / 2 + 12, y - 17 - lift, 1, '#fff4dc');
                    for (var spark = 0; spark < 4; spark++) {
                        var dx = (spark % 2 ? 1 : -1) * (12 + lift / 2);
                        var dy = spark < 2 ? -8 : 8;
                        rect(x + CARD_W / 2 + dx, y + CARD_H + dy + lift / 3, 3, 3, '#fff4b0');
                    }
                }
            }
            hits.push({ x: x - 4, y: y - 4, w: CARD_W + 8, h: CARD_H + 8, row: r, column: c });
        }

        function character() {
            var frame = FRAMES.idle[Math.floor(clock * 3) % 6];
            if (landing > 0) frame = 23;
            else if (motion) {
                var progress = motion.elapsed / motion.duration;
                if (motion.type === 'run') frame = (Math.abs(motion.tx - motion.sx) < (cellAt(row, column).width + 32) * 0.6 ? FRAMES.walk : FRAMES.run)[Math.floor(clock * 12) % 6];
                if (motion.type === 'jump') frame = progress < 0.25 ? 19 : (progress < 0.65 ? 20 : 22);
                if (motion.type === 'fall') frame = progress < 0.7 ? 21 : 22;
                if (motion.type === 'strike') frame = FRAMES.jump[Math.min(5, Math.floor(progress * 6))];
            }
            var x = Math.round(actor.x - cameraX), y = Math.round(actor.y - cameraY);
            if (!motion || motion.type === 'run') rect(x - 18, y - 2, 36, 4, '#6c4820');
            if (sprite && sprite.complete && sprite.naturalWidth) {
                paint.save();
                paint.translate(x, y);
                paint.scale(actor.facing, 1);
                paint.drawImage(sprite, (frame % 6) * 40, Math.floor(frame / 6) * 40, 40, 40, -40, -76, 80, 80);
                paint.restore();
            } else {
                // Visible cursor even on devices with disabled data: images.
                rect(x - 10, y - 42, 22, 10, '#e82820');
                rect(x - 8, y - 32, 18, 14, '#fcd0a8');
                rect(x - 10, y - 18, 20, 14, '#3868d8');
                rect(x - 12, y - 4, 12, 4, '#904c18');
                rect(x + 3, y - 4, 12, 4, '#904c18');
            }
            if (motion && motion.type === 'run') {
                rect(x - actor.facing * 28, y - 5, 4, 4, '#ffe0a0');
                rect(x - actor.facing * 36, y - 8, 3, 3, '#ffe0a0');
            }
        }

        function hud() {
            rect(0, 0, width, 64, '#101c36');
            rect(0, 62, width, 3, '#e8a44c');
            text('LAMPA', 30, 12, 3, '#fff0cc');
            text('← МЕНЮ', 30, 42, 2, '#f8c058');
            hits.push({ x: 0, y: 0, w: 158, h: 64, action: 'menu' });
            var statsX = width - (width > 530 ? 250 : 154);
            if (width > 700) {
                text('КИНОПРИКЛЮЧЕНИЕ', 176, 13, 2, '#fff0cc');
                text(selected ? selected.title : 'ВЫБЕРИ ИСТОРИЮ', 176, 39, 2, '#e8a44c', Math.floor((statsX - 196) / 12));
            }
            text('МИР', statsX, 13, 1, '#9cacc8');
            text(pad(row + 1) + '-' + pad(column + 1), statsX, 29, 2, '#fff0cc');
            if (width > 530) {
                text('МОНЕТЫ', width - 126, 13, 1, '#9cacc8');
                coin(width - 126, 28, false);
                text('×' + pad(coins), width - 102, 31, 2, '#fff0cc');
            }
            var y = height - footerH;
            rect(0, y, width, footerH, '#101c36');
            rect(0, y, width, 2, '#e8a44c');
            var controls = [
                ['←', 'БЕГ', 'left'], ['→', 'БЕГ', 'right'], ['↑', 'ПРЫЖОК', 'up'],
                ['↓', 'РЯД', 'down'], ['OK', 'УДАР', 'enter'], ['ESC', 'НАЗАД', 'back']
            ];
            var cell = width / controls.length;
            for (var i = 0; i < controls.length; i++) {
                var bx = Math.round(i * cell + 10);
                var by = y + (footerH > 40 ? 13 : 9);
                rect(bx, by, 34, 22, i === 4 ? '#e8a44c' : '#3c4b68');
                var keySize = i === 5 ? 1 : 2;
                text(controls[i][0], bx + (controls[i][0].length === 1 ? 12 : 6), by + (keySize === 1 ? 7 : 4), keySize, i === 4 ? '#101c36' : '#fff0cc');
                if (width > 700) text(controls[i][1], bx + 44, by + 4, 2, '#bbc9df');
                hits.push({ x: i * cell, y: y + 2, w: cell, h: footerH - 2, action: controls[i][2] });
            }
        }

        function render(ctx, env) {
            if (!mounted || !shown) return;
            sceneScale = Math.max(1, Math.min(3, Math.min(env.height / 640, env.width / 390)));
            var w = Math.round(env.width / sceneScale), h = Math.round(env.height / sceneScale);
            if (w !== width || h !== height || !scene) {
                width = w; height = h;
                footerH = width < 700 ? 54 : 40;
                if (!scene) scene = document.createElement('canvas');
                scene.width = width; scene.height = height;
                paint = scene.getContext('2d');
                if (!paint) throw new Error('NES: Canvas 2D недоступен');
                paint.imageSmoothingEnabled = false;
            }
            adoptCatalog(env.catalog);
            var dt = lastTime === null ? 0 : clamp(env.time - lastTime, 0, 0.05);
            lastTime = env.time;
            if (inputEnabled) tick(dt);
            else {
                cameraX = targetCameraX();
                cameraY = targetCameraY();
            }
            hits = [];
            rect(0, 0, width, height, '#5c94fc');
            // A tiny offscreen scene keeps pixel edges crisp at TV resolutions.
            paint.save();
            paint.beginPath();
            paint.rect(0, 65, width, height - footerH - 65);
            paint.clip();
            var first = rowAtY(cameraY + 65);
            var last = Math.min(catalog.length - 1, rowAtY(cameraY + height - footerH));
            for (var r = first; r <= last; r++) {
                var top = rowLayouts[r].top - Math.round(cameraY);
                var floor = floorAt(r) - Math.round(cameraY);
                if (top >= height - footerH || floor + 24 <= 65) continue;
                cloud(width * 0.55 - (cameraX * 0.15 % 200), top + 12, 6);
                cloud(width - 116 - (cameraX * 0.08 % 140), top + 47, 4);
                hill(10 - (cameraX * 0.2 % 180), floor, 10);
                hill(width - 190 - (cameraX * 0.15 % 120), floor, 8);
                rect(18, top + 1, Math.min(width - 36, 12 * Math.min(48, catalog[r].name.length) + 64), 24, '#345eb4');
                text(pad(r + 1), 26, top + 6, 2, '#ffdf90');
                text(catalog[r].name, 60, top + 6, 2, '#fff8e8', Math.min(48, Math.floor((width - 88) / 12)));
                for (var c = 0; c < catalog[r].films.length; c++) {
                    var cell = cellAt(r, c);
                    if (cell.x > cameraX + width) break;
                    if (cell.x + cell.width >= cameraX) block(catalog[r].films[c], r, c);
                }
                platform(floor, r);
            }
            // During a fall the sprite is drawn over the pass-through platforms.
            character();
            paint.restore();
            hud();
            ctx.imageSmoothingEnabled = false;
            ctx.webkitImageSmoothingEnabled = false;
            ctx.drawImage(scene, 0, 0, env.width, env.height);
        }

        function point(e) {
            var b = host.canvas.getBoundingClientRect();
            return { x: (e.clientX - b.left) * width / (b.width || 1), y: (e.clientY - b.top) * height / (b.height || 1) };
        }

        function hitAt(p) {
            for (var i = hits.length - 1; i >= 0; i--) {
                var hit = hits[i];
                if (p.x >= hit.x && p.x <= hit.x + hit.w && p.y >= hit.y && p.y <= hit.y + hit.h) return hit;
            }
            return null;
        }

        function pointerAllowed() {
            if (!shown || !host) return false;
            if (inputEnabled) return host.canShow();
            var name = enabled().name;
            return (name === 'head' || name === 'content' || name === 'items_line') && host.canResume();
        }

        function resumePointer() {
            if (!pointerAllowed()) return false;
            if (inputEnabled) return true;
            // A direct tap on the world/Down button returns from native chrome.
            // Do not trap touch users at the header or steal a dialog's focus.
            adoptCatalog(host.collectCatalog());
            if (!selected) return false;
            Lampa.Controller.toggle('content');
            var focused = root.querySelectorAll('.selector.focus');
            for (var i = 0; i < focused.length; i++) setClass(focused[i], 'focus', false);
            if (Lampa.Controller.collectionFocus) Lampa.Controller.collectionFocus(selected.el, root);
            setClass(selected.el, 'focus', true);
            interaction(true);
            takeControl();
            host.refresh();
            return host.canShow();
        }

        function activateHit(hit) {
            if (!hit || !shown || !resumePointer()) return;
            if (hit.action) {
                if (hit.action === 'enter') strike();
                else if (hit.action === 'back' || hit.action === 'menu') leave(hit.action);
                else move(hit.action);
            } else if (choose(hit.row, hit.column)) {
                wantedColumn = column;
                strike();
            }
        }

        function onClick(e) {
            if (Date.now() - lastTouch < 700 || !shown) return;
            activateHit(hitAt(point(e)));
        }

        function onHover(e) {
            if (!shown || !inputEnabled || pending || !host.canShow() || Date.now() - lastTouch < 700) return;
            var hit = hitAt(point(e));
            if (!hit || hit.action || (lastHover && lastHover.row === hit.row && lastHover.column === hit.column)) return;
            lastHover = hit;
            if (choose(hit.row, hit.column)) wantedColumn = column;
        }

        function onTouchStart(e) {
            if (!pointerAllowed() || !e.touches || e.touches.length !== 1) { touch = null; return; }
            touch = { x: e.touches[0].clientX, y: e.touches[0].clientY };
        }

        function onTouchEnd(e) {
            if (!touch || !e.changedTouches || !e.changedTouches.length) return;
            var end = e.changedTouches[0];
            var dx = end.clientX - touch.x, dy = end.clientY - touch.y;
            touch = null;
            lastTouch = Date.now();
            if (e.cancelable) e.preventDefault();
            if (!resumePointer()) return;
            if (Math.max(Math.abs(dx), Math.abs(dy)) > 28) {
                if (Math.abs(dx) > Math.abs(dy)) move(dx < 0 ? 'right' : 'left');
                else move(dy > 0 ? 'down' : 'up');
            } else activateHit(hitAt(point(end)));
        }

        function onTouchCancel() { touch = null; }

        function mount(context) {
            host = context;
            mounted = true;
            shown = inputEnabled = false;
            rowLayouts = []; sceneScale = 1; layoutScale = 0;
            catalog = []; root = null; selected = previousFocus = null;
            row = column = wantedColumn = coins = 0;
            actor.facing = 1;
            cameraX = cameraY = clock = 0;
            nativeName = 'content'; nativeController = null;
            memories = []; imageCache = []; hits = []; textCache = {}; textKeys = [];
            lastTime = lastHover = touch = null;
            lastTouch = 0;
            cancelAction();
            sprite = new Image();
            sprite.src = SPRITE_DATA;
            host.canvas.addEventListener('click', onClick);
            host.canvas.addEventListener('mousemove', onHover);
            host.canvas.addEventListener('touchstart', onTouchStart, false);
            host.canvas.addEventListener('touchend', onTouchEnd, false);
            host.canvas.addEventListener('touchcancel', onTouchCancel, false);
            Lampa.Controller.add(CONTROL, {
                invisible: true,
                toggle: function () {}, update: function () {},
                up: function () { move('up'); }, down: function () { move('down'); },
                left: function () { move('left'); }, right: function () { move('right'); },
                enter: strike, long: longPress,
                back: function () { leave('back'); }, finish: function () { leave('back'); }
            });
        }

        function activate() {
            if (!host) return;
            adoptCatalog(host.collectCatalog());
            if (enabled().name !== CONTROL) {
                // A user can change native focus while visiting filters/menu.
                for (var r = 0; r < catalog.length; r++) {
                    for (var c = 0; c < catalog[r].films.length; c++) {
                        var film = catalog[r].films[c];
                        if (film.el.classList.contains('focus') && (!selected || film.el !== selected.el)) {
                            row = r; column = wantedColumn = c; selected = film;
                            previousFocus = film.el;
                            cancelAction();
                            announce();
                        }
                    }
                }
            }
            takeControl();
        }

        function visibility(on) {
            shown = on;
            lastTime = null;
            touch = lastHover = null;
            if (!on) {
                cancelAction();
                remember();
                if (enabled().name === CONTROL) Lampa.Controller.toggle(nativeName || 'content');
            }
        }

        function unmount() {
            mounted = shown = inputEnabled = false;
            setClass(document.body, 'rt-native-head', false);
            setClass(document.body, 'rt-native-content', false);
            cancelAction();
            if (host) {
                host.canvas.removeEventListener('click', onClick);
                host.canvas.removeEventListener('mousemove', onHover);
                host.canvas.removeEventListener('touchstart', onTouchStart, false);
                host.canvas.removeEventListener('touchend', onTouchEnd, false);
                host.canvas.removeEventListener('touchcancel', onTouchCancel, false);
            }
            if (enabled().name === CONTROL) Lampa.Controller.toggle(nativeName || 'content');
            for (var i = 0; i < imageCache.length; i++) imageCache[i].image.src = '';
            imageCache = []; memories = []; hits = []; catalog = []; rowLayouts = [];
            textCache = {}; textKeys = [];
            sprite = scene = paint = root = selected = previousFocus = nativeController = host = null;
            lastTime = null;
        }

        return {
            name: 'NES · Киноприключение',
            desc: 'Каталог-платформер. Бегайте между карточками, прыгайте и выбивайте фильм ударом снизу.',
            pixelRatio: 1, preview: SPRITE_DATA,
            mount: mount, activate: activate, visibility: visibility, unmount: unmount,
            canDisplay: canDisplay, keepVisible: keepVisible, interaction: interaction, render: render,
            // Read-only screen bounds and state for diagnostics/regressions.
            getCardRect: cardRect,
            getState: function () {
                return { row: row, column: column, motion: motion ? motion.type : 'idle', x: actor.x, y: actor.y, coins: coins, title: selected ? selected.title : '', visible: shown, interactive: inputEnabled, card: cardRect(row, column) };
            }
        };
    })();

    registerTheme('nes', NESTheme);

    // =========================================================================
    // ТЕЛЕВИЗОР: фильм идёт на экране пузатого GoldStar в советской стенке
    // =========================================================================
    var TV_BG_DATA = 'data:image/jpeg;base64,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';
    var TV_PREVIEW_DATA = 'data:image/jpeg;base64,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';

    var TV_BG_V_DATA = 'data:image/jpeg;base64,/9j/2wBDAAUDBAQEAwUEBAQFBQUGBwwIBwcHBw8LCwkMEQ8SEhEPERETFhwXExQaFRERGCEYGh0dHx8fExciJCIeJBweHx7/2wBDAQUFBQcGBw4ICA4eFBEUHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh7/wAARCATwA1ADASIAAhEBAxEB/8QAHAAAAQUBAQEAAAAAAAAAAAAAAgABAwQFBgcI/8QAWBAAAQIDAwYKBgUKBAUDAwMFAgABAwQSESIyBRMhMUFCBiNRUmFicYGRsRQzcqHB8CRTgpLRBxUlNENUc6Ky4TVjk/EWJkRkwjZ0gwjS4kVVo/IXhJSz/8QAGgEAAwEBAQEAAAAAAAAAAAAAAAECAwQFBv/EACQRAQEAAgICAgMBAQEBAAAAAAABAhESIQMxMkETIlEEYRRC/9oADAMBAAIRAxEAPwD5yiOqmWPUyvt/BXHe57lVyw9yV/iN5LGOiuZh/rQ9v4rdl28lhi30qHRyregfBNE9gf2S1pnFGLX0xuGHpQscL2E4UJQmvikCABnxKTcQM2JSt6hARPgpUbNiUztXDGlR2YkFkjt4z3JPu84kreuiYbmDChONO73BRC1zxQmpGa4NxC0cWlRlj7lNE3ebaojf2eRTDoobfyoIj/zW2I4fUp79qaK/mqJGzeSTDiSZ+fy2ImwF82pQQgbr/j2KVmvihgspGe+KL6BnfF86k2Uv1Iuxk5b29rTz/wCpRPZFKCs/J7X4na3ktIHWbIY4na3ktJqiD2SRR9HB8V3pWRl9vU962Qa+SyMvfsecjH2WXpBk/HUo8rN9KHsZFIY8G1LLH60PsMqntG2Y+tOmdOtKiklYkk6RE7pJMyViATMiQp7EHBCydRp29pA2O1OgYkTJHKK1KxClb10GdxSYQSF0rUArE7smZ0kAqUmFJiSd0A7Ck4pMlagGs6yTMkkxIBUpMKdiSZ0An1JOyJ36qTkgBa4ndkmdOxUIAXFJhRW3EyFHpTMyZ0yC2d2SFkmSZ0ETtvJmZO32U7+0gGsNM4oreumf2kALJOyJkn9pADYlYnSd0AnZMydJkALsKe0EmSfWgFYCZwTpMgJ5WHcrV8Svj2P5KpCG4rzNfHsfyU3teM0GJR7rbVtcEGrjzAB9WPmsZyuF2La4GsfpU1/DHzWOfxq8fbo5Qwl6gLCW1TtFhHhIeRkEeTjnAzoUl0KjQcKJeClc25WurFtpUzOuKd21RR4tZ5oTui+lSTcY4UqN9UoWdzZFTd5eVOQXJclImYmhILw7y2YwVcaOImWDLRdw95aUlGMJrNEVXNU5Y6Vjl9CjH6PfMcSjfH6Ru2K2cAzxmJCSozsQgP0UaeT8FEVVOK3pVW7pTQo5y9I0ZwVflZUoQFVvfgq8eTzVRAtJlPSLjfaSFOYYQwqqleloOa515YcMDA6qyHSt6AWagDXFqKxTlJ9KlRzkDNAUUQ7WVH0mXxmeHY+tXok3FKqgFz+U2+ldYk8ZssrpowSGOfFVXlcmoJjAGqkuxDIQ6ZWHmsVmlWTHO3TO9apyvZ4yaU5Bjz/zYjynHhQoF68WxkM6ZyvWEt5lShjn+Njl0MnJ90rVuEARYA7u3SjOYgQAG+NWhZkRyhVURaoZKJ3EzrIL1rJ3HZctM5sBe0q2UiuSvtqyb4u1V8p4JW5v6u5eh9MK5yn6VDPpW7AbyWCz/Sofat2VooR9JnscS9T2oSbzTu3WTF93sQoYOhFkbfe0JoaAe0qyujqTs3EJnKiInbASDgXqu0cnIo2rrLuUhbvYo3bF3IKwBY+5PueCaxIW3MXahOM0cmvqV2uKJuf02KVvte73IUY0EXV4KQ2rO4ojb2vcplAhx+KExueyiB7iUUagoTtCF26uLSiaqgkw7uEtCLcTBQlILUmPWt9yEG3EbMotUTVVld/2Q5Rb6FE7B0KRqPdZYop/9SLsDzThVSyb6+J2j5LWEedhWRk5vpUTu1di2LK7mFFERWFXjWVl39ndLW613a+PztWVwhunD7XRiWSvk8b6jyt+tV9RlNJYxUWV34/BTcVRH0z3ZC6J9SFaRnoqkmdMnZFImdJnTWpCmDpJWpOloEk7JJJAkTakLIrUA7OnQ2pMjStntStTO6a6jQ2Jk6a1OkeydJ0zpNSgHtTpkmQcOyVqSToImJJiSZk46kAqk1qKxM6AVqTEk6ToBnc07Ek4pnZAM6d3TumdAK1J3NOzJOgGSRJmZAMknZk6AF0reojpSdAAzdRM/sImdNbh/BAO3spO5omTO6ABNaaJ3SZ0AyOA28hd1YhiNApU5EkPeuYn1q3CxiPQ/kq4F+Cmhtx8PFqdTVwZPcW5wH/WprDVm2s8ViRGuLa4FOfpUxc/Yt5rLyfGqx9uwkXimFZFd1KtleHWFfNfYoYUc4UTHdJ1pvDCLK3sJLj9V0zuMII1VQxQqh8u1EbHCDNU3dnTarkSXOABYSHyVeM+G/VydC0l2zs0rwpWYrqw8itSj3yOKdRbFDEeKRiAmRdVaklAAKTLETeCWWSsYIYsXMYtuhKFDCLx5YlaMAwbqzY82ErHKFSRVNo5LVnF1P6WInQlLzEKL1liR4Z1528OnV0KSAcWAFy8JPt1q+PSeTanRDMCAiNWyxUYsYhlcO9r5FoyDBFgCZ/3ZHFhgQUF3KZlr2dm/THhRzimI3lBlCH9Kh31am4MxC6o7HZHLycKLfIqoiuZSek637E0WKEqV3C2hNkyYKLHLO4tieNFzRjC3dWvYheWoqiwrujQkcp8qNxZXlnQ3MwIYVRClOzRHAzRYrdPKrGRgEaj3eRVJqIt3Q+in6LvVW2qsIUHxp8li2M/CCocI2oTlQj0lh1eaXL+nxc27YsNNqr5Ue5L+38FZf8Aqe1Vcrf9P7fwXd9MHM2cfD7VvS/4LBb14rcgCeOtNM9pr96vddrEnb7XuTt10ie+Xz3oUIG6lOjtdCNSKH8EmKhAMw83kRC3EEkNVZdicG4hTkqIjfCgd6au1SE2G8V0VGT4u5VPRUDMXtJw9emfd7UT+sQUJn+PYpXwIGGin/dSWdfalVE7DzFEdFZc61tPapi9upRF8W0KICAqN26lFe/UiB0ne/f+XTSh+wndriZ3Ttg5wl7lQOA3y7EQesQw3xI4frO5ZqEDHWWFR5T/AFKJ2D5qUHqquKPKLfQonsD5urhVm5NczjxN3S3ktcHrC8RciyMmNx8btWuI4Q70svYgreP7mWRwj9ZD7/JlsOx3ecsjhE9+D3+TJ4+xlOlaQYbvihyw3Hj7CKSuZveLSybLD8ePsKozZzIHZGyAlc9s6ZOmsT2qiMlYkk7oB0ySa1AFakmZJ9aAdK1M2tJ9aWgdJkzOk6NA7JMyZJkaPYnTs6F0kaGzu6cUKJ3SsGxJrErUmNByl7KexMxp3JA2T609qVSTOkNnZMnd0ndA2ZO6ZnTsyDJ0nbrpk7PSgHTCKdM5oB3qSd01SVSAViRN82pOSTugHsTfypWpOSAViViVqTfOpAJ9ST/dTJIB/tpXkyVSATpWdZMmd0ATNVSrTOoIDKz7KVPFJCYOsrEJuPHv8lWh4BrVkH4+H3+Sirgo4jRdW1wHKiamN3iW81iG+Ja/AwAOamOrDt7dKzz+KsfboowQq6qiHSteWIDlRETqpWbEhVwM7dp96ilomajiV6m3UuSzboxumpMwazv1Fo0rNCSO9d7NK2W9R6R4KEGOLv3ehTjlpVx2pZIlaTiEWJaURjEPaTwIfXp/FDHqC+RDdSt2cmkd/FzWWUZ+kRyOkbuhXY8YIsqR14tSrSpUnRzviq1qbTbvo8c6wG6mi36QANnirZy4niijy6kD4yvVDZosRMhxRZLjn6o7vIrr1dZZUvEGFHv3StWnCnginTUNQ+9GUvsscvo+VyL83VF0LPlohDHrMLtngtKO4TAZohu7VWOVhUEAnSOpGPXs8u/SgZH6UJnhtTzuUdyFepUE7AiwucQqaQkgjhUtOvbPd9KUEIsWPnTqva1oAVB5qFi2urxwgl4Fzk0KjJAJ1RTOkh1Iyy36OY6JoRxaguiQ7eVFJR6DzUXd1eKjKJFrrPCT+KGZhiVMUbup9Pap1v2d6c48W+N/ZpZPPkFEH2/g6w5ecKui92/Oxas1elZf2/g677HNKwm9dD+dq3ZbBuisFrk1D+dq3peqhMRKDddMbe1r5ycuqkT8/kQZ3b2iTg5pWYb6KEhRPRX4I4bXC70wYy7k8N7hd6AjO8GHC2tRFdq7lO/+6if1hJRKJrniiEcXW0pnue0iFq8SYJ2v3VM7eSjfdUlmIqt1Tl7BnbqbFE7DXX95SuKjfew60gTMSY2uYEYYBSLeQFZ8fzoRNgQk/somK4qBxUkHHV0KPndilhtfHsUaUQvR4ullF/oUTsHzTsNPvTZS/wAOidgJwqzpJuPiHXtbyWpDaqq/SsqQ9eXNtZ/ctZm/mSy9nEhNSY71TLG4R0CcHv8ABbJPfG+KxuElGcg9/wAFWAy9K0kIV4femyvcjj7DI5DGPNUWV248fYbEqjJntqQmyJMWpXEUzpm1p3TKkk+tJJMyAdJJknZAK1JJJAJJJJAOyTpMk6FGZk7Jm1p0AkkkkAnTumtROltIU7JM6a1JQnTMkzpWIEOmYkyViBs7OnTMKNFBJIXdNYjQlE/tpM6GxEzIGydJqUmTukNkkzJmT2oMmZPYm309iAViSf7vimsQDJ3dJkz60A6a1OyZ0FszukzJ2SetAKxM7JrOuiAazQE8Nh5qsi+FRM1zvUtv/wCKleMHB+bVOLDWPO0qGCNxSw248ex1NVDxsHcy2OBjD6VMGZ00wW81km/ktjgO0IpqYqw5lvNZ5/Grwn7R1kvB+ilFiljbQqMbdru0+9XTiQjpGoiFVo752OW7S3kuSRvasNNmcDNU7EUhHIALOl+KryoxaCuKeFJnjLk0JZaGO02dzvqquVVJ6YMwzUUaelaEtcgUBCvW61UymI0XRvIx1tWW9KLhQEMKlagkEvjhVdO1Uiqu85aUIoRgIGN5XYjG9iB4Ue9h6FWixaDohDUQvp6FLHL0ePXR0dCOAAUEZUiRaW6VGl2s2ccypMgEfZUUKIYx8/3KbKbkeAMXIo4UGKWbCjatZ6ZX2uQnmot7Do2Mp5cqzoPkViFBihTQexBNvx4kI3tqztlq5Kp5RcosAgHdfS2tKTL0eBfKktdnwUsWTMr4Xau1UZ2Wiwj521PGy9FZrtpucKYgFevKlAbOhEhXRVaWM85Wr4wAPjQulrRceImW1Z4Me6BYelHMnCuwt4bNLdqnOKRQKL1Quhgy8Irx9Hmly/oseaQ5a+NfLyLWmW+iy9fP+CniwAu96WURpgSvt/Bd+3PcdObC9NQ+34roZZrg3N1YFlM1D+dq6KWbD2Kkz2ImHdDY6RYK0RN5Ogfm3S9yFHfAmEh+HQnsrAaEga4XcgHBr6eENz+6bfTwmCvAg4Y8Cju3lM7YlCTBexbEoSN/hoTgwf3+CVuLqsnARTB7b+BSl7GxRvuqV2vlfUZXtUgS9hROpjUTsXV1okFELXK6kj3rqdsA+0mivR1kBD93Unh4ENl8Ue53qkkBXO+xTQ2OscKhs9lTQhvj+KnfahuWK5eQZUb9HRgHmCjbeucqHKjh+bonWAU4VZmTHqjxMNN3yWsPVPdWTkpqY8Tu8lrA51qcvYxOdym7UsjhJ/0/etmLu9ujYsbhL+xr5XVYHkrSDUU9qDLf60PsfFSyNFY7uj/ZQ5Ybjx9hVGd9M5M7Ima4mdlbOhdMyJ2TKkkmZ06ZtaAe1K1KxJ0HonZJM2tFYgjMkkkyBDWp3dO7JnZCiZJGDJWJbSBJkVielG1GZkKkSS2JET60lLYmdkbGgMyd0bMif4o2NIrErFPYIJmFGxpCwp2YlKndkrRpFYlYXMU7U407/d+dSNjirsyTCasWfZ2p2r+dqD0rUl1k7iatWf7ukbUIGlVhLmJ2EuYrNn2kg53O0diD4qzifMT0HzFYsue7sScTQOKuwmnoNT2X/inchDAgcVek+akQFzVZq5nems+fJA4q1B8xJwNWrDSZt7nbEDiquJ8xJgLmq1bVELwTMyWxxVnAuYigid66rLinBt9GxowCdHz8VI7YexIWP7ykH1fckqGBiCpSw684KFsBKWC98fnYpsUEm55U6HW1wGCudmv4beax4/q+5b35Pn+mzX8Ftfas/J8arH5Okiyuah3iEatNijNuMEBvDqtZk8d86dHcrmTYFy8OF9S5LlqNpjupoQU0wqORFMxRhBfKmnV0pTZej3+jQsZmizR7xF7kpNrt49L8nMkUcqzukrcWDXuVCsooRQgq6bLOxWZKcKEeaI7pe5Fx13Cxy+qrxIQ1kEXus2KOLDopoirceEJ83tWTNylM0PN1oxyGWP3ARo1QCGKkU5xDMxquiLWMoJtzOkKEUqMWKBAXz4q9TSNoyciMhMaqdNSsyEIyOovirErJAG/VVrVqP9HAsI6FNv0qY/aGZmBlYFBLNeZPP527ysyAoZzEe8dVT6ERypQo49icknssra1ZaZGYgbucQT8OuVw4VhscWEeCkrda38mRTmIGHtSyx49wY5b6rHKSihAztN1SQSwiO75LUn4R0XKqVlzcGgBi0U1OnjlvqlcdJ4Ecc4VyryVOPHimd27p1d6sSlIh7Xmjiws1SFI1FYi6lHdcyWPd1KDKzUwJW9+0+Csmyiyv6iVuD6xl6H0wtcu9XpQ+14aXW/LYBoMvmxYD35qH2rflt1EKJSa/dwocPmpIpX0DFv8AcgzB/KkPrE8NPZfLdQBu2G9SjBwrJBaHzpUjMFZdiVOAdlC7XCEt2xWPnSoD/adyIKhdsScaE95FDq+z1kyJnw4VM/tio7L4+0pSa+SnL2qIy9ir51qEv5bVMbYersUbtRhSBN7JJO3kk26niYy7EBA785GPVppJCYkfNRwn56e0kN/d96lBr6ih4PtKUKa7uJR9qGzhWVZldZ7EsqVfmsvYHzRu1/Hs+WSyi/6LLduBr7VeJVj5LxlRzm8lqw3K7d5belZeTrs1EDs7NWxakP1Y9rpZHiM72bwisbhGXqVrxXOiHQCyeEf7HvRj7GXpWkLpj7DoMsU58fYZTZOa/wA751KLK40Rxp5iqMmcgdGSFt5aRFC6SJCnKC3EmSSd00msSSbWkyAexEKFOyVByZCkisS3oEydkyQI2ehIXdO7J0j0FEmsSZBnbWmtT2pMgEns6ya1EyATIvYpQ2fdTs/4IB2ZM49dOydxQDP/ACohZMzInZAJnNJn9n+6TtfFEwX6e9LYF86kmG53p2TlVR5pbVCZxTM33UTufV/BNv8AmlyOE7ezypP1MW3kSBrnenIT+8nsjMPUEUmbqJOO6nb7yUyPRnb2e9C79Snu1oybCk703kwazqJm9jzSq5qSoCd0w7yVnUu+9OzX1ICydxJPcxpM/wCCBoLsnZqImKpN7P8AdOzVbt1ATONwUbP96xCD3EVVFJbqDghIL1G8ykgtfHs+CCFgLv8AnQpge+OH5ZTaYDG4V/YtvgLfmpqjFmdfeyxYtdHuW7wFuZRmP4OztZZ+S/rV4fJ1wQKYFcUaolttquSx3PZUgUnKw6MO1VYp5oCw9HSuDe3TJpSn4hzEemqkbdSOHCKBAKLWIkXioY8XOhDu0lbpU86IBAg7yu9TSZ32hhZ8KotNQkmmJei8B1CWnsRwoh3Q3SUuUBAAh9iW+zs6WMk/qt49qbKZAAdbdQSA9e6Q7qabCgLxpSdjf6qdkWKdWJNYQHeuq/kwaYBHiL8FTOJXnKlW76Tr7ask8IgqVHKpBFMoQnTS3ip5Ns7AHdVedhUx928p+130rQBhBK1nVVao4jRYvG83p0q5NBxEOgLqpRwixzGiEQjqexVKiw81Dqlc6FREOtHkQ4onQV0eVWmgFAlSrPFsUcCEZYTvc1PluaLWrtqTBhQVRjq0LMnGzsqJc3RZ+CCPGpMd4h2K3KFFjmJRQERHYp1rtW9o5MZcQHdia9KGFDz86VdVI2K1GpCONYXdip57MTRUbz/FLe/Q1I5R2pQ5abiJP+IyM93sTZb9RJ/xGu9y9Ry1yjfrUPtddBK3fBYDj9Kh9vxdb8s1QdVEKDf2qULB1PepKeMQjcQYX3b9PzqRN/KSVqTMgDGpSWUmgtUgPf7ksvSoiccXagPAXcpibF2qE6710dSnGhC7e0JImesLqEXvj3+ScN3sVp2J91Tu2K4owfj0X8vZtUWdqh4rqA2v4VKWCGo3fjKO1BUUNkoxBeTu3XQRWxI0f0gN6cGFGGCrdQF91E1F6+XwZPSftIDV1UKRnvj1VGO8pAPr+LKGmkojWdIBypZT/wALLF6sfNEb8eN/Zp1pZVb9ERC6gW+KrGJrGyYPHxKOrr07FsWblOy1ZGTiqjxKx5vkth8fdsSyPE5uPF4qtliw+EH7E+l7fFbpv6vnLE4Rv6ntLzTxLL0gye9/Fy61BldvpQ4sDKaQv0qPLX60PsN5qoyUHQFjR2IHVxFM6FG6BOAkk7MkzJ7STMk4p7UndGwFmT2JO6d3RtQUbIWdOKVSSexKxOkcpJJPd6yToMrE1qdtaTa0GTJ2dJmTMgCsTihtSZ/7IBI2Q2om5qAdm6iJq8R9jJhdPuIVrov6k7iFHWTAyd3QB2Dz0mZDZfRMw5zAKkaJutUndsN9Ji5odCZ3L73jYgCd8Xu7EmcUhf8Al7E1v8yAO0eZsTW4riBnRMNftCgHIsN+lJqUmYOZyombdw6PlkgGrElUNHn0IkiRswv86kxFhRu383kmLm/NqewZ8ZXk4ORprf5U7MlsE7FjSevevVICM07Ub3mmBuyYN6sbwoXckcP7PxQDjg5qkav+9qEcCkenD36kWnEkG+ClDdu7NaCC9xGz3x7FnTAYlRXiXT/k1CrKM1VhzDa+1cxFo/8Au7F0/wCTZj/OM1msWYbzWfl+NaeOftHcScDMVAWHYoMoQYQhUGJEc9mqQmAIS5dirnNhMHQJdlXkuGR1Wz0otCvlSNQ/FSjHMaYUUe51ohDKFAvQum1QTAhMYcSre08URx4QXghCJKrEiRYp371T2aEwQz4wIt4tivZPlxEMNW1G5E6tWJGDCEOsquWPX3ORWvSc1NDnaRFV52PCmI9IXtlqU97VfWgZKaLQVGHpVSeI/Siqp7lrSkDNXRJV5qSztR4S5VXKbK43SfJAwsx1lHlGAJ3oQVU600nMQpcKIoUkKUtHzpkV6kuTYp+9nPWkMOMcKAQEFSjlY8XmVVdXUr82EKjNXb3iqEVigVUnd1dKeKb0acMd8/7JoDkEcYtN1PAk87i3tr7FLMwjgBmvn3Kup0Xvtnx2rnR6zrWkrtW9SypyUmZnURjStjJsCkyqDoFLLKKxxUosydYmUIaVSygJhHuXhKx9i6OZkpc6S/lWTlJs0dF2nR5qMcjyxcUT100fPihy5gk/4jeSKI2G9Vp802XW4iT/AIjeS9f6cdcpc9Kh+2uglG9lc+D/AEqH7etdDJulPRSJna/jQGxKUqUJtQhYAvn7LIrLiEG+0PkkDYg+exCR47ggpQ9YPYgtO7zkYPWY14lNVAu1yJ2qCLTeuFqVo2xYVWiYy7PBLGK+kDbqcGxXtiQ7vZrSBsV29YtWaQGPfRhcpo5X2WoIV7epUsJsPes6uGjNhu3VEbX/AOymiPhvXlG74cN5tPglsiBuco4r/dsUoFcUURr9dex7UQVA7H7XYjAriZsHenhfNqpM9poOslKKiBsSlCj3cqzWM6M/gvWOnyu36IL+GPmmjAVd3maVJlcv0REu/sQbT2q8SrEyX6+J9nyWq1HW/ssrJ/r4n2fJbFmG5sdLIY0Eb9n87FicIaOL7/Nb0RvV/j0LEy+PqetV5pY+xn6RZN/pZR5bf6UPsKTJzGHNvN8shy368cOBXGWumY+6o3ZSEgNWmhdCyJ3Qqp6Ik7OnZkzMkknZJ2TinZAMmZvaRWJkA7IrE1qZmSOFZfTpxZJBmfWntSdJvigyZ0mFJP8AaQDP7SVqct1J2QDO6d3T2JMyAYfsokrP5kYug4AVILdZM3Owp2GtBw7Uf3RPgT29ToSYerdUgL01jvInbqp7PZ7U7JA/V96Zsfcjb2EjaneFARiJpO3sp7UnH8UwT17w3fnWkykHAmZv5UqZmfcSdub/ALJO2Kvu7E7U+5AN9j37EzV9X3J3a/Wk9HW5EAzEnYk7FShbe7UA9tPsprf5UQsYdZKw73WQAs/OFM5dVG/sJWb3ORAjermJ4Y9ZJ6+YihPf6ophILXFID/7oRqow7yk+yjKqGDXMJeCnbH4+SgYeL3vFThj8fJZKRE9wl135LX/AEjPc7MjZ4uuRi0UFiXUfk2i5qdnDhfUjr161n5fivxfJ2GWwixcAj+CypaCQHzfiujaNCjytYUlE1Oz61nZRl6AGLh6orjxy+m+WO+4Jp+KEAhIBK7ZaqeTzqMrnSp4t6BVXyaEsny9QFFE6SHmouoO6WeHOcaHQp5E75B82KpHLjBEAqIeqrEEooAUU8SeuhLq9qmW4e8GJRSEOFdEKs5apYr+mR8N3o5VqZIkxDGFNO10XLU0Jju7WpeVhDA96KPL1wBoHwUU/O5qONACQ7WSkZ/OmMIrqy3WnTGys4ncALw7U2R2xYR6FvTkmBR61jR5f0eau09211pjl1pncbLtFH/Wi9yA4xmdRhUimDiwgvQBvbU8pLhFgFF3uRVPSL3VmXeqAVy8OlV5yZI+Ko7U2cijBzVNNW3arUvIHdrvbXU26VJtPkyABwBJSTM2ElVCxETaEpk4UrAwiJUrIhQYsWdrilxZbdjdCmTfdXbr0uSE8ZxyGKWL3KxNysKLT7Wh7elZ5yomcQYRjSDI8kzRCeailUOx37U8p9xMv9cTF+Ip8sNXAk/423oZOb+bJssjxEn/AB38nXsfTjcm361D7VvyrfZpXP2H6VDubfHSuhlsF0NmlKBZd8N3+VObXxRPgH4oCTCBnpSZwrwoj9X3slEx96AJmwjXt6UYP6tCz4bt21SwmpMe/wA1FVDHjJV4r3y7LFZcb5XsSrmFNQdqIdV2+8XkmHe7HTs1/uTw3uEXQrZJgE6B9hTM9wexQi9wuqzMpSYqBwlTr7FnW2IDa4Kja58OzYpDf7upRPz97BZyKCsSs9wucqxYy7FahsVBX9iqxSNXAYMCcS6yFt3d+WSK742KtdISu18b/ajC8fss6ASCsbl3uU37TFsdRVpCHDfxApMs/wCERv4YWeKiiNfH2FJlv/BI3sB5p4lkwcmOWfiV4runuW0+77Kw8nN9KLsHyW47YedQpy9jEUb9nhWJwkb9X7/G1ltx7wQ/xWJwguZkC5X6dqeIyQyLbuIrUOWWDPw/YTyeO6lln14/w1UZsx2UbqS4hLeVpqN2Tiyd0k0UzpiRMyexIjAyZ2RWJxG+hUgbE9KOlJ2QNBZkrEbMk4oGgN6xJ9SP+VKxA0EE7e2KdmNJmQZkrEbt9r4JMPVQAUpWcxSMP3kmZSEbN/dFTTgwomH+bQ/R0pCJ/ZVAwNcTtjRCwJ2b5tQoDAaKw6BRuyNmJKiAYftJ2/3Rs294p3a4kaN2SsR2bvenYUgFn6id28kbAms5vO0smegjg5yZm9pSM2JJh+f90EZm6qa3+6ldM49SlAAw3MP+3Kmcdw8KKxEzJBEzc86klMKYRxVIAHZDSals+75JMxp6COnrp35u6idvxSp6l7WjQN9vuTMGLqoiANxKxGgA2rTwh8kT4B+dCYG+yhSVsCk3EDVUKS9QlkDgNxTB+PkooeAr/uU0P1nc/ks1IojVAuj/ACdN+kJqu6OYHR0WrnXwd66H8nrEeUZqgKizLdzM6jy39V+Ofs7qQlP0jUHqy1rVmZMMB4SUGSmzQZ2OakytPQBlSoOoibR0Lzr7dk1plzcKEYRAC9TqsVKUKLK1dbQ/QrkjCM5WqvbbYpjljPHzVUuuqm477jPiCY8bvEoo4zFAnnbpK68AzAlHNQaJWGdQkQlqV45RncclvJkkOYrO6RaVJPzQAGahess0lYpsmTMI4HNIW1KhHEI87zdNizvdba1ByQjnKo4EVXQmnoIgefhU0+9nU+UDOsZXNEMPUyCEcKFHKXiji7+x0pvZVLkubizVUIhqLlTzkrUGDCq0p9HnaQK7tWrOx6IHOLoReqJ6YBAHosQDK8hlHhCBCd0loSUnUBRSvCWxBOSgQoBUQrxK5lPTO4X3FGioxOoVuS1Gbx4Vkw5ekCM7pciuSMeiAVe6ll2rHr2oZVIij0lh2JTEMglYcIN5DGj1HUpZgDiwBjwqipbwdOei+1eWzUKJRHqq1Jp2XCFHEgOkSsdvFHC9Ii052Fhtd7WTTNBmNBiVNnmyO9ldacWY4vb+Lp8uP9Fld3jy+KInw/NulNlsjzEnUA058rLW7V7Dkrkg/Wofat+Xe4sBi+lQx6fiuhlmuIQsvfuUbNiFhRM5c/ZamquChQTarAme8BDUN1OX2RQs9UMkAYjcGlSw2vj2KISOge9SuV8aORTVQNl/vVaI4Vli2q0TXxubVFEHF3pC1CLXxv4UwMFBVDeJ9epOzX6+hIHud6aTg1NSnJvgogv1VqRyrp7kq0nojbD2qMsZKYxCve/ugZr5Ap0YSG4PYqxtfLsVl8FNJUqCJR7k8Z2jKgB74pG39bJC+G4kYBu8tqpKWnjxoK8pR9eW9odQjT1qbdevSpges97Uoqoc3vkFO4pMrP8AoiNvcWHm6GK4FHwU6PnWiyt/hET2A808YKwclevKund8lss3X2LGybWE0W9g1atS2xa+XsJZCCjthWFwk/Y/a81vRRBYXCP/AKf7XwSx9nl6RyT34fYhyw1Ucf4aKQuGOEtHgmy0/HjTzNitlPTLNDzkbugJ000zokIo2BUigZOzeSKyhOyCNZcRC19OBbqIUKhrtHzrSpRWJ7DJBgsBJm3t1S085M4oCNgxdnxRb6NmBNT7KAAQqTsNPkpHH5/2Tv8APagInHClT95G7f0ulbv91iAFhSJkbdTEljqE/FAAzc3vTgCNh3E7DzEBEzdRFTfq3STu3Nu8qK2pKqKzm96dm6qJm/mTs+777EgFmJGLYkgHrEidvaJO0w/ZTv8A0+Sd/wCVE7V3q1INYOHeScfLToRWX0mD8daABx5t7lZHT/Kyez8U5Nc80BGTfPQno/FJx/BKzrIB2p+WTUovl0mp+CAClJ/6kTt/v0p0ADMleR2faSdh63909hE7B82JUj1kTufs/FJucgGdkLuKOn56ExNzO/oQAJCPUJEwp/vKgkFrhI3bD2MhbB4KRvaHU2xTVQcNrhIwu+D7OhCF8Cop8rVIDf0LOKiGKx0VXdbLqPyXP+l5r+C2zkdlzBNc72XWfkpH9Nzn8D4ssvL8avxfJ3RNnbnyyrZUgVHDhUYddi1IgQpeBEM6ai1LIOYOLHEyAqh964ccXTlUzTUKVuDC2WP8sngRvTOKw6bVHAb0idv069S1Rl5eXMc0A1bbEs7J0rCW9nhQJeikhvD4qs0GFXScIta0SlgM87eqWfldosIBOFdJRKuwpSFCCeiUU4NDOq0cc1O13delZ7Tc0EcYp3S1cnuW5KQBmgrmKaibUnZYmWXpnTrRYsfOgZEOyzUyUADD6RHMbux9qM4MxAMt2Hps6UAwY80Y1VUlt2aFWypScIJqdvFtWucIKCAqbvKoQkPRQzudEaW0KhGjTE0fVJtim3ZyaX2mZKXDGOrSoxMJgOKOoSWZNSJhDxiWi11Wlp+LIBRSJDbb0p4479FctL+VodGb3R29ypHMheGm70LYhRIU7AGKFJFtZ9ixJiHCrIAxK8f5U5X7h5SAMwZVVDyciRtMS53Cujt5Vr5GAYsrTvDb/upBlc6EQe61Tb2JNxiRI0xHwjs2KTJ0lUfG1Dqp9y0ZSR9HAiM6iTHMwgvH3J3L+Dj/AF51Zh3v902XAMwk6AL1hPU3Jp0p2fD82aVWn5oDOg89c0XG0dq9lwscMkFnximcS69rWBr0rUCDFDdiXehDnw/7r3ohmhvfrXZpS2NRI9XNiciRCR7pXehQFHCv/qKe1O8UP+496NjpMULDdLlfRrQ5oL12J4KFo40eqmPeneOH1Ux4ulsJSG4NwrvQiYazGvOD3bFA8Ufqpgu90mMa/UTHii04vRG6heCgiQ8V2Jh5GUTkIH6iN4pniwr30WNq56ndMzAfNJFmq9wrqqOYfusT77omO5+rxOl63TtqNLmbK9dK9ZtRMNwbhKmZYeIieKQFi+ixPF0ratcYL+HyTZoq97xVR4n/AGsTxdIDD93LxdLdC+/sdGtQxIdYUYduJlXzlz9VLxdBFP8A7PZyomxVjNjeHpbayWZH5dlSc8P0XaieJ/2oqk9LgQhEN6rZpZEDBXg2bTVAYhBc9FG90JNEi1/qolr2JVW2lEcK6wp5NJs6WVZmEeS4gXc5YLUs9ttj6VnO5FSPoQ+DpFWd30OHtZ0S6K9q+T248qOr5LYhlfK7epWfIysUI8Q4oUiVlmnk2LQhjfK9s+dCm+zxiSLgGsVjcImoCD2F8FtO3q+xYvCTBB+15snjOzy9Ksm1J+D67U2VvXj7CUlfpxcj1J8r+vH2FX2yZlmFC6kLdQF7aqJof2ikZA730QpoomdJMw30TIEOI4uxE/ySFmL2kbfZQcDYpMe4nZqD7rUw1IMhatPT87UVnsl8O1CzfeFAE4dTYmZsJ81JrkTEX4Wp7Pvc7lQDMwp2dOzHzLyWHdqFAJ91Jh/mTs9X2RtTi3tIAWZJn56Vvzyp7yAF2+die6nb73QnsNBwzN1kTJCycf6dCVMmZLCCcU79dMyBqbqJhQu3PRNzfu9qm0E7HnEhp/sn+eVJn+bEgJmuVYvgk7bwpN/Vr0pIBWGmJO4+0k9CWgVu570n6gJ2cTTkmEbfe+ehF/Kk7UYk1nXS0BCyZyBKytJuomA2J3dC3s4fenZkArf/AMU13fClOzlzRQ2/dTBndPaKTY+5JAOz3yTM1VN7DrTF/uiF1RWiAbnepBb2eTWh3O9E3zoUZKiUHxKUB53Io2Yw3cSnD4LNcVze4us/JTdyvNHT+wbT2ky5V6M2S6n8l3+Izn/tm/qbkWfm7xX47rJ3+UqDjCAVFDstdQzADFj1QhEdHvVmWhyp1XyqRy0kUc6wwjyLitmMdExuVRyGS4oGM0far01FhSoFFMaomxlfGIMvK37tLd6xzhHOR4kUQujp7lhvld1vrjNKELKMwM0UUsNtli2WaFOwM6A1ELqtHgwCARhesJtLWbVVlYsWQnaItQwystZO9+ilQZdl6AE961kUAxCBBIDKqzUp8oy8Wfmrnq7NCOUyXF9FK7VEF9GlVMprVTce9wo00E1K5r9payMo4QpUaQGqyzRyqs0ocKHVFpvIpYiulRVpTsn0mZX7QxpyYiwMxFGkrdelEcT0WVEIULjC70oo52ar3dtmxS5SaFCCHQNRcvJ2qdrnajKRKI5RY4EWzsVbK8CX9bChYvBWwmTozVNRKaKIHku+JCXI6qXVTlNxjSs1mgzULCWtaDZPuCfP09KrBLifzYtyEBhAhhiER0PyK8r9ox76qtkwwlY5QIt2rUS0iHiCo3tSxpmUnIs1VWMSl9HQrEGZO7Ci1Q4geCysXOhTMTNBVNFs1LInp2FFiUQoVI2tp70srzZTU0MIC3rOhCcA4VIlSWrUtccekZZOMso+0hjQ64ZKVhv4MPKmLeXsuJVzQAfzrR0he6zI7Srvik5fgjRaROAUda1M7delGf8ALayRt9qpLR6J2AvFqUTiA++1O4+1sdJ9Y96ACkLqNhv+SEGw9qkZr5fOhSqQxjUeLYoHABq3rqsGN/FesUERr5ewiQX2ru3O80TjQCYhp3sT6mRNgJOpK0KN7YpHbFu6WtTdf52KR2Osu1tCmqiM4SBxw0cjqY2KsurhUNp8zY3glIEgDQBbygitf3sF1WGYKC3dCiP4JhCLVeCMWCjq2JB7F63YlZcKve1IpQ4jUY9UdaMPX9zoYb0dbu6VMLes9nkSp6MwXxURBfK/TV79KsU4fx6FGY8fvXRUHxEzXC7VHCegy7FMFVF8x1oGaoy3dD6U4oUVrkPd9yxOEjep+15rcieog7yxOEZ+pr6dHeyeKMvStJNh+dKbLL8ePsJStHs30ss+vh+wn9svpnvu9iBG/wBlC7YlSaF0duFAyMWVFozt11IzIGvo2f8A3QDs9/AnB0wuiBv5exAlE4h8+SdmuJmKrDVyWJ3b7KDO17AnduekzHzKUmf7qAd2/mZM73C7k9nXRIBf+VqRMmZ6+qlbRhvdqAcWufOpM/2U7N7SVnW2e9AJi/BN+CTez707/gjYJ2o51SelCKNn59NPQhVPb9odv9kmdCSNvuqaKX4JM/2krPvcqJn36kbB/wD7UtwbiTPiTu/soBmf7ycv6nSZ+dSlUkez/bTNjTDV1URbqD5E9xC3x5U7unZr6sbDans+ymtTuOHnKRsTNc70x4E7v934pP7CBsDf1bU7sk77qa3ndyCIsfspmIETY93UhZkALuiZ0v8AxQu/tIB7U7uhd7/N0Ok9f+yCM7Jwca+ck1+/e5Ehc1QiUfVo4ZdRBYW5yI4eDd/upqolC4HzqUwXjHsfyUQPcqU0EcPY6z0sB4KKti6j8mAV5XmsX6s2rtZcwLeS7P8AI4//ADDNVBV9F8LzLHzXWNrTxY7ydzk2B6RO0HdHz0LdyMFMMoV2oT9yiymcrJQBi0VRNlmu1R5PmYUWGUX1cSnSLry8srk7sceJ+EI0hQFN7Wyrymdl5IQEREj27bEM3GmJgMOB1JLEExKjL4YnKlOodvaqMCLQUURG6/ehyjDzsAYpANW23W/SrIZPLfi0iL6bCTZTOEcCHChXqdHYiXsWJMlCGYvYleZxhH7SiyLJHRnYt7YpsoiEICMx7FNvYk6Z0aX9InaYR8rv0WqOZkDhZyjjBFtbPqViH9HpmAi01a+RT5IjwLwFVUfvVS2J1GNInChGUKKOLa/SnjGEIyAgGII6WV/KGRK49UK6JWdKrZREIGbl6sOt9rsnLuizSgJwq/SM13fFQz82MU7g09jK5MR4QUhAvardWtPJZJi1jFIRKGWlaeu6zu71GeEOLRchXiU+T5nNAUvHO8T2Dy6Vvw5AYUSsB2WLHyjkgBiRIudpLWjnMhMLj2ty0rRfAypJZXCGoKTGmryVvJceLRmou7oZ003ClZqPReiElOqq9xzTy5j9IvXn1q0cQLpAV7Rr7VrzUsJyRD4Ms/8ANR4+zzWszlZXGxxBsP3dKjPB5LG/M0X9/jdlmxP+ZP8Av433fcvY3XFtqM99E6ynyIX7/G8GTlkb/vY3uRsbaT+rQ2msz8zHg9NjdGrQk2Rqv+qjdOpG6NtWq4o3K/XWsssif91GTNkX/uoyWy3WvWFA4dfKiEwrxjq5VjhkUb30qN7kX5jD96jJK22DOFi6nKq5RIV6/uWe9UGyKFH6xG12IDyNC/eI13Sno9rhHzDStq/3VEskwvr43inHI8D94mNfK1iKnbRqppvj4qUIg84fFZj5Fl6/1iY18rbUTZEla6PSJjttaxTTlq+cULt4fFRuQV4h1cqphkWVK96RG6bXZC+RoGLOxvFGzrQrhXrw6uVA8QOePiyp/mSVvcbGu9KEsjSt29GvdKOhtcGIHPH3JmMLw1DedrNLKp+Z5XnxvvIXyNKhjKJ0X0y3V14o88dfKykCOAxC40dXKyz/AMzSeHjvvomyLJ1/tvvpXQlrROPL5weNHp0so3jwqy42H4qkGR5MzERz17rp3yPJVkNES711PSt1cCZgB+1H7zJmjwqy42Hq5W0ql+ZpL/M++kGR5PHREp9tHQ3V+PFgeijxo3eR1hZfISzdBCVNu9yrUfI0lduRL3XdZWW5KBKx4YwgKkhte13fanjpOWzSF7d5LXUuU4ExMTQ5qERUw21dKLJ0v16uVaUsFU0W7xbd6fRSbYDZPnP3WJ4IWybP/usTwXYN6tE1XW5Ecj4ONbJk/wDusTwSHJ87+6xPBdkA1VYvHySEMW6jkXBx7ZPnP3WJ4Jfm+d/dYngutp+dKRwsPnpfQlyHBynoE7+7xE7SM7X6iJ4Lqmh88qfFMULrFVo2aE+Q/H/1zJSE5+7kk2T5z93Lt0WrpyDEdH834IGpDEH+6XI543OBIzV7iC9ydpKa+qL3LoSYOt4J2Ab1wquV0chwn9c60nNfUFeT+hTX1Re5b1oc3dQ2dQk+RXFilJTR/si9yb0Ka+qL3LecQTMOLzS5CYxiNJzX7vs5WQtJTX1Ra+Vlum3N8OVMw9Xl7k+R8YxGkJrOeq97JNIzX1ReLLaZjNJh59SOVPhGO0jNfu+zlZM0lNfVe9lsO32eS3kTPRR+Glkck8YyWk5r6r3sk0lMcz3stZmQs9+tLZ6jNGUj0Dc97IvQpjmdOtloM98bux+z/dJn6vQjY0zmk5jm+9k7ykxzPey0C/lSNriNjTPeTmOb70jko/MvdrLQZkLCmXFSaUmOZ72SaVmOYPiyuMxcz3oXq5v9mSlPUVPR5gdwdfKyXo8Xq/fZWix+qSt6ifI9Kry0W7dHxZJ5eL1dfKyt/wCyTMFeHpRyLSq0tF/y9fKk0sfV5dauJma5/wDijZ6VCl4vV8WQvAi8wfFlcpTP7KNjSp6MddV3VypPLHXu+KvOP+2hNQfW9yXIaVGlotG7r5UmlovV8Vep3KPlkz114EuQ0ovKn1dXLrTNKHew+Kvs3UJA7HzST5jSi8tF/wAtOEqfV/FWjrHdxJWGKXISIXhl8ulQftaVN/dJgPra0bPQAYhuKaXO+Ib2lrO5ALFzehKE3Hj2v5IAGe4XVXefkZ/x6c/9q39TLhSbi+913X5Fgr4QznN9FbR9ply/6PhW/g+T0h4OfyjQRVDst2JTsEQmhEaR1aW2q3NwAhceG7+KoRcoS8WIOdAhXmb36dtDOx5eFSF4SLQ7NyK9BydCigUWXK9ZoWRHg+lGUxeqDV2KxKT5wL15Fl+hspeWmpiaKBeGnXbqVkMneixyOPSWhWpGerjiR03tCtTISpHiqItlun50qbackqOUi0wBhVYn9yzcvxaKR6fcr7SgQgKirObFQ9DizVXpWINXclNClNwQ9CvFsaxRZCghMXTOmIL6OxWIRYgKm5oa3l5VHMy4QgGKB0xOVulVL9FpoRziwLxXhHkXP5Yhmf0rDVoZlZiRZoAvxSKrTp1aFPDhDlKnOkVI7OlEnHsrd9MCBJVGPNJ7da2znhgQPR4F4vcinghSYU0YtDKoEr6PTMGQlVpsV8t+0zHS1k7Kf7KYp6HVfLEA5iMJAXF7WTTDZ2qLChU02O6kk5sI4FLlVVUlP7D99KA8VcQwokKXMop3VJlgoUuYxYolyM3ksacMCAYpHVEPc5GWuM5IyvHqNc56Sx14t1GcUjgCYYViwJGjN53e9y0Y8OYEBzRcXoRcZKUu484s6nQgYcPbyqUmr3kDMvdjz9Adv/yTl7CJhpO7h1JMN9AMw3/FAA+SkwdVMLYuxBRE7p2YuYpHDCaBqaL+K2xIzQtZdqNnuF+CZhrq7U7hiv8AIgED04lFExl2KaE1y/yqKKQ13g2OgKzCnC7Dp3khb2i8kbDcxU6UA4fFvJSPSgFvNvJSs53qadWrbsWeSojdivc4tXZoQk/N6LUZ7u7yoDK+PztUxVPZQHtGgIblYbuh+VGzgAd6aK9xWlEDB1vdqTWVn/foSd/6Eb8+va3kgAhsHMqTuXH09CJ3KvudA9+Jj5H0d6D0swH9X3+SE34+J1W5vIlDpLN4h0oiYAMuxRVTQSG4NzbqQE+KgdunUpTq9pQnXm8HckKkZ749ixuFBX4NzY62XarOGG43QsbhIwfR67vyyrFGXpWyXGPB0+CmypNRZWOPo8WmsNOpVsnMddd295J8utx8Oj6v4q2aH86zu9MF7knypMF+1L3KiSB3T4lz00/zpNZv9YieKFsozWD0iJ4rPSYkcYOVaTT81vTEQR7UzT01+9F0aVns6TklqDk0GnZov28T7ydpya+tieKoZxJjPHzkcT5RfKbmv3iJ4um9Kmi/axPFUhJOJ7qXE+UXWnJj62J4pnmZr62Jy22qpb7Ke1HEtxZeamvrYni6XpEf60vvqu585O7o0e07TMx9bE5dbpelxd84n31E/wB5MzI0ab0qL9bE8UmmIuDOxPFQH89iTslobiZ5iL9bE8UzxS+tLxUKJ6fnajQStHIv2peLpxiH9bE5dbqF0k4E2eIMZlUXS+hk2cP60vFRuyZx+dCegmaKf1peKTRT55eKhdP9vzU2BOMYueXi6RRy5xe/wUTPxY+9J3D38iXE9pmjGYYy8Us8XPL7yhtTM/PIejQjjRtO0U+cXimKL1i8VE4pUhXgT4jaTOdcvF0+c9r7ygsHdw/OhO1HMRxG02cLreKfOdfvtUDn89CTvT+CXEtp871y+8maJ1i8VCxeaTujiOSd4vXLk1ulnet/MoHfqIWfCd0uXoRxPnVkoo84kmjqvbcHd/BDUaOJc6uNGv73QneOqbumf7XgjUHOrjxw+XQek0qu33U1uLq4U+EHKrLzSYpky53Kq7vhJM71o4QudWXn4vs96Z5uYrpzpeKrWp/tf2T1ByyTFHiniIvF1byOxHOiZYRt29CzxYz61K1skAF3t+GlTZo8d27WDHFeXdfkXb/mGavU1Suv7TLiIrX/AJ6V2P5JIlGXpjrSrt/My5v9PeFdPh+T2p5QYoDVHGrzWNP5NzG4PLatXJoCYXivbNKtzsIYsqQbtjrxt6r0NbjDCn0KsQwtsbWsiBD9IjlWd0WtV2WCYGOWai7bLNlimjwAAM+ICNOg2bp2rbGsrGZEiZo6Qu6WV+HHhBmYoVZwX1cqgiSWdMYudGk+lPBGiaohBnBDwVZSWbTLZXTQShTF6uktSp5REpcK4V6IpJF4vGEUKmlualDvnfxFsdYW9tlHJ0qUwBHHG9sV45IIsr7OrtQ5SmDlac0IiJbO5VJbKhnHGXGkRJ9KfG+y3PShMyM5Rzh2N0KTIYkMcpc7o8i6OOARwIfViDWs/KsdoMWiJFDFsfaiX6Lj9xTy9DM5qGGLkVebxw4QhSQty+KutJRSgEdXHE9rPyLNcI8eaoPEO3oZXBYKUMzqhBdLb0qvKmELKJV0jTrVibAJWm8QxC1ksadOER0wqiIt91eM2zt0l4QzozR0wgqpWfBETpOKPTb/ALrSksnmBjnRqEht0KtlF87HKFCpERHTqWuPXURZvugjzcIMB1ciUrPGR0n0a+1ZszFhFDhwhARIbbTt1qKExfZF2Wkxmu2dyrAZsPfagMwC7e1W6rVNZREh+D+9BlUooBI0EQiRuzuOt2sZeveo5EOev4S+6lnQvYvB1XgZQlSietjVdJqw0aAdVBRPvrK+RXH/AKEyAw3vuvodJyo3S1a7HROcLnXemIhaIH1t3+IjmOIjKrcIRs5HSs+bHUbGFeMv9TYncoXPL/URyHGiYPa18joie+VwvBRvFl/mI6A40LmU6PrHRyGjg53rpe9AQRa9757VG0aF1h/+R0DzED5NHIcRjDPmkipOgbha9KiaLK4vdW6cZmBzC8XRzpcUwgQBgLXoUjV8yrZbaqRTEAvrNfK6TR4AXOd10t05Ftqr1zC233IWAzwAXTqVPPwOt99M8xL/AC6Wz1Gg4nRQIly7E0SEZhRR5Kk01K8z3pymZWj/APJ7U90ai60EubDq7bHSaD1OnXoVIZuT5uLpdD6XJ8y7yVJbo1F5pf2fHTrQjAET/wDz0WqgU1K8weXWkM3JfVe/3snNjcaTDfGgBqHXfZKJTCzkU4ojDHW9tqzwmpKv1Q+NqtTEtCPIsxMZqmoAobot1ok3RctFBm4UU4kIMQ2e9tCmIL438Q8qysmt9Kjdo+TLXbGPZrRoTLaKEw0RL3zasjhOI8TztO3sWyDXC7PisbhO3qe9LH2MvSjk3HD7Piny768fYSyX68fnallr9avVYNC0Z2dMosaF6uqiJkLqmdh07IGJPWgtndNYnckNqBoTMSaxOk6ez0ZmNFYmckzOkBN1E7t10zOk7oAhY07MQpmIUzEgHdz5+LWnZAzpO6D2lZySZzQWp7UHsm+KJiUbund0tDY3Yk7kfNQVeaTkCNHyH1+5Jm9pNamcriY2K0z+yjbroXf7Sdn/AJWS0NwTsSZ3Sd8XYyZiS0NnckzOSeqhJkQ4K1J+d3Jk7v7KOyAzJ0nSQNkzmk7GnZK1A2TNfw3k32E6ZhRoB366vcns+daT3kmb7KAXOpT+wmsT2byNA1hc7sTu1HW0JNcMfenuo0IFmTNVg5qc0zOgjPVdStBJqTRO19ANhSL7qZ3+drpNWfWQE0o18ustWSf1d2kbfgs+WHCtOUa/D7/JTavGJLC+7p967X8kUMYuW5qqmkJV3t+0y4snuF7HxXT/AJMpj0fLcwQ3uIe1uiply+f410eO6yepRpu+OaOmltnQt/Isb0+VpIiuuuWeYgRQHiih9LbVsZByhAgQBhYSXl549O/HJpzsjCHjYQkMQdorGMgHOQopFUXg66OLFAoBEG8sWfyfVNDeEarLVGN0LGRFasKIR8YT6GZ1t5FkKIF6mq21V5LJmayiR/s7NC22pCAQYVdy61Cxx+6twyuUCI1UrCy8RQoAnL3SF9PIpoJxSqED71n5YmIpGMvzdbbe1RIqqebmp+qLFLC2pVglopgUxCqqDpWqMG4JQot0m0qOAPERKYoiI22tyq91OofJmUZiKYwooXtr9C2c6GEA7Vy0KOcvNZ0bojocuhaHpEUeNhRaoZviSuIlUcoHFhTUTjSHoTBNQpcM6eLzVXLc5x9PimhQM7Ah14VpMdRFttNlWchTUrdxa9OtZkCBFi1HhVvKErmrwKPI8a+UKvD5rXH10zvvtrZOYgkeN96xcows1OlFMOLLToVmbygUudNVQpNNDNQCE6SqRJrs7ZZpix81FOgIRUk+vaq0xEKXiZr51qbKBRYFUIMKhlJco94lrP7WOTJMb4/O1VsttxEn/EfyVuIWH52qtloeIkf4j+S9bL05XHU1TUMKqfdtWxDAeb0LFJvpUP2m810EIUsJGWXszyoFuqI5Sj7Xz8FfHqJnh14jTyxiZb/WbSCdwVg4OLD4aVEzYvBExh7v9RAA8wdvkmKGB36dikp+6mZqbqcxg3f6goHBuoHhjzFYJqt+lRm3W+CmyHuoC3cXcnZg5heKMmUTvxlFNSJIOVFT81JnH50pmItzsTu3lrRo+RrEqUSZ3L3I1BMtkwgnpHmpsPNp7U7vVdr+eRLR7p3EOYKZhG9dFK0MeIu1J6fl0aPZNDDm9OFO4jzB18iTFfJPakN0mEeaPgt6a/8AS5CJ3czDt8XWC+P55FvTt7guVwR4uFp73T0NsPJdOfido+TLZsLODc2LJyU3Hxvs+TLYsw9izrTEIMFBe/SsThNRxPfZ7luMA0XeVYnCf1cHsJGPtWU6VslNWe7dbyQ5f9fDw+r+KfJjX/C1Dl5qpqHe/Z/FVGbILGoidTuyhiK4yyMLp2QM9KTunpOxJ3QJ7UaPYmTshZ6UkDZ3TsyG1PakNw5OmZ0xJWp6Gx0p2ZNYhsSKQreoiZ0LJMyFCTsVKZ0zOgCd0mZMzpM6AJv9krCQsnapAGyTkfNTMSdyQDs6TN82pVJO6AdyStTVJn6iD2OrqJMeHv8AmxA/9KdnQYmJPahdzvJM6AcUnfCmZ/m1K3ndyEntNMxHWmtv9yZ3QEguaT3fn3oXdJ6fmxCjv7aJ33uhDakz8xCTs/tfBKw0z/BNaSAe1JCnt59WrZyoUTuXOTfavIzEACHSZFU19nZmsK3Uo3dAExdZIfvIbUmdCR2qWAPmoYVOcFW4T7/OU1cWJf59y0ZXHD9l/JU4AYuzlVyVbj4fY/kyztaYnJjCrrAy3eAZU5RjGAfsPiyxn/8AFbPAZv0pG/gu+jtZYeTuVthO3ocCN6UFJGMPRr5XULzJwjp5u8ooEQTvRRpEdTWbVFGiV1Ed0S0suLjNui12eSpopiShhUJFy8iMIoxY5VxSKnk2LkZCcmIUCiFVeWjk6Y9HMs6V4tL2vrWOfi+40xz/AK6eFHEt6lDlAIphcily6FktNZ39XGrlUE3HjwKr5atm1Rjjdr30uSWWYUKOIHVSFtrqvFmIUWaKPiqfl1ssTPDmInOK21FKxIt2i8Q6Vrw1EcnSnMgQUZqnRs5FSiRQz/FQip0WqpAylFrHO4R0I8oT2YpOFiPUs5jd6X0mnooDSBAIjZpZUos96LKiMI6h1qpFmZqL68NmhUIV6rtW2OHXbK5fxbGqaOouVXo84MrAp5vSsyJF9HgVXh2MypZ2L+sRQqEn0K+MqOWmxDypAmgzR4i0CsmcfMR6wu7e1QRxOLHzoUw6mtsSNvSIBUEVQ6HVzHSMshzMxFjw66CQZOnM1UGKr3JqIoStB7ulZwRs1HqJXJKnd23IkYDqAveiA6Kd35ZZseeMgujV0qEJ4ypuUloRxHJWZ8N3bpt7VXy436nujnvNmV125irZbwSf8dtHc69XLWnK4dv1qH2st6E/z2rAduPh9q3YbJY+mWXtYF6OspWx9yhbAJ0owc1VQOIOLrOqceErdfWFCY1qD2zmHD2fFPTvKyUJRmBUXVWIqB25m8gJqvsqRmvoHZVYJUJt/uo3YN7D8VM6Fw/mUQ0I7vak7pGKaxBToVtwbiTuPMQu5J9zEkoz4y6qa38exOXM+exA/wDTq1pgbkCeq5dUTNfp707PzexI5TsQI2e+J9Cjt6yTVV4/PQhW0wmHWXQzX/pf/wCOH/U651zOtdFH/wDSm96mHb951JSMfJY8fG+z5LaBqKbo6lkZKf6VE+z5LYJwoFRW2KGy5ujpWJwo/wCn+18FuE1we195YnCn/p/tIxPP0qZOpr7hQZf/AFof4aPJldeD/ZDl+n0qHTzPiqjKMt39pQkKsO2FQlrVRGSI2TMjNkDOtIzOklakgFUntTWJWJaGxJO6Zk9qWgSFElYiUGtRWpm1JrUHvQrU6FmTukORWpO6Z3vpOyBs7Ok7p0IoGxs6TklYmf8AmQexMntQsnbUgbFUlUhZOgz2phSSQWxWdYUmcUzVJNz0Hsk7obfimFkAfyKTv89KZmT2oOGdyDEnd0rEzsghVJOxc5DYndjS2CZ+MqxJyTMk7kmCtSZ0yT0IBM3z0J7E4RDGqgiGprHsfW3ImbWgGZ0mZGwjQRV8YLtYFmtn1vao0A9vUSSRwxrNASQh9nvVqHSooY/e1KeCNzv1qauLMtvBzt5XJZr499mnVoVWCwc9W5djrHm6bPBZWtIjJy3KtWldD+T7/F413DBd7O9lgxXq6uhbvAL/ABeIG7mS82Wfk+LXCduziTQ4M12qOOZxQvXR2WKRocK9XdLkUZPnQGkFx3TdJIQYpXsPItKWk75HMHUiloX0WH5KSamoUvixarG2rK3k1kknaXJ8X0cyEU89NVAVQVaFkQpoSMouGnZyrXliGPvjVYlx49nMpenPRc6QEVF2rSzKSUmswGElfm4VJlQF0tdnQqcy8IbgBi0rTGy9IyliVzzsAouIdjcijaLnYYkY08nQqTFcK/SPIyE4tcDGRCLKpink0JuKPotMKLUXkopYOPEip2alnQIv2UUrMnCO/VSnx/hcmhl2HcE6buhUotQQIZEech8itnE9KCg+5VosKPLgVF4S2JY/9GXfpXdhrEjq5exTZLGo4hneG1DKS8WLfMSEVdGYhQgpAfcqyy+onj9q+UbkPqiyyZmHnTEwHEyux44zBlCGoqlPAl6qebyJ49dps2pSkqRhe8FWiQ6I9B8vxW7EEBwAqxwhinfC988qcpZTTNswjVy7VUylDr9D42GNMdtb9CvGFBiqGWaBOT/9z8HXpW9ML04ZwL02HvaeXRrXThKxebsZ9awslwoUXK8EYt4SLl6XXpEzkeFClRIA2e7pWvjxuU6c2WU25gIJcxE8sR3qFciwoQnSQRE8PNXqwL3J5TKCWM9oEW9c96ZpaPdu+9TxXlcdEbxZRMUrduRvFlld6VJin9Fil+y97ITkophhp72UwHJ82Y9yNjk+bG1dCz5ZNOMrKjSUxzR92pVokrFDx5WW2fouIAieLKpHhyvMieLJzKlxkZry0XqoHgkPNVqLmtwIlXayic4X1RXulVLU6io8Ew5upR5sueKtRDhcz3qEihcz+ZPVTdIWhHzxTWUb8NFnIXW/FNxWOhPQgWE+eJaUNGK+Kkdg5nvUZuA03PejRywnHrDqTt7QoRMEzUV4NnLtS0obv1xStPqoCcObtRM4c1BcpsTN1hp17F00X/0oWG7Ah9951y7kHNK7oXTxv/SA3/2MPtxOlo5dsLJl+PGqu6B1cti2KgoHqrHyZTn43YHkthvV3vnQorbEzNh71icJ2vwewltrF4Tj+r86wvglPYy9KWSR4/Hus6fhC/0qH7GxBkis4nN1tb8EWX2pmof8NV9s4zSdQupW+DqIlUTQulSkzJ3dVtkZhSZuunSS2CpTMKdkTI2CYR3UrEm9hE7ghUgHYEnZO7p3ZB6M4JMydFZhQNBYUmZE6ZsaBomFJxxJ3fqJMgahMw8z3JECTP8AetsTs39kHoLAjoxJOyJvYQNAaF10VA/a2ogRi2JSJETAPNSIFKNCTjhvXtqDkAwhzEziF26KN8dST6kHo2bFJhC6iZxRsgaRMAc0UTiHM/2RM4p3/qZPZaR0BzEnhjuCpG5uFISNRu7VAPD6nu1JZvqI3cqPBEzfaVFoNHVHwTsI8wdXNRO1fknZvvIGgZseYk0P2UQskw81A0GgOYPb08iWaG8isRPfveDItGkVA833JAHVHwUrtfTOKNjQHhjzBJM4dQVI7fds96az7XcyCA4+yPQkII/YveaVmHF09qoCAL+DpVgBow1fBRWbng6nFsKztVE0ALgq5LV5zBsfyVaA1CtQG48a+R/JZtIAmq8Fv8AP8UiHzYb+bLCa5vXibw16F0X5O2qypMXLowHf3ssfNf1a+P26uNnTmiMQG8ztYreSpegL49qllpYMxEi9Kkg3aVwZZb6deOP2OY+jh/dYzh6VHK9Tpu2q9lISixyv8WLbEpWDLjKjFIKi1f2TxvEsu0EKWl680VQl0aul1CzFCmqQMhpfx0q1RFPORaqaNTbUoksByufDFtt81XLftFxsaMA877lVyrArppFLJDwqyrqvalbmjhUb3Io9XppJuMCagZrANVWtVpeXI7m7yLTmQmK/a+KiKXzRiVd61a80cUzZNHMZ2iktrLNnQEN3F0LpApKmrFYyjnJcDAq4Q09iWOffZ5YdObkI9B3/AHrYYoWYEyCqpZ83KUXt3YjlprNSuaIL3Sqs36Z43XtpOcLAAjebCsfKg5jm3mt0KaLN0BxQUkqoVTR3ryeOOuyyu+kWSYdVR01VdC1mhUBxqGFAzWFPHEzAkW76OY6hpiPCu103ezSsrKM5XH4q6OjSyqTNRRyv1IHhEGDCtccZGeV2sRRvis3LuOT/AI7eT6VpxaMKzcujflf4/wD4uu/fTLKOTyEP6ek6/rPivcDlxKSG5sXiWRf8ek/4jau1e9MP0Uexl1+D4uHy+3KZTyVVUUIdi5yZlzhHexdq9RgQAKqq9Uy5jhFIwqyoWueO+2eNcNMtv4VUJ+etSfh7vSs6KN9YZRolh3v90b3cCCA6mFqllcV42/RrQ62zajKGBfBALqZm81m0jMmpa/d7VnG3mukiAJLJm4N9OUssYzjAy3h8VGbUY/NWDBQxBL8FojSFx9rxSZ76J2D+6TMpPiEm9pRFjU7jQoYjl88iC0hp+bWRNWmdsJpMPUQoQNTVXhSf7SSJm8kFo7MuqiN/yhvepCz77rliI/srqYhD/wAIX/qAs6L5JVeMYeTH4+Jc5nkteEVALKyQ1+Nd2Dt06lrA1z2n7VnW2Jxro+3rsWFwn/6fsLT3st5nA6aOXasPhQ/6v2F2a0oMvTPyY1NI71r+aLhA30ofYSyY1+nEOvs5U2X/ANaH2FU9oZfN7FGWtSOoyVopnSTuhZkJOnZkPNTshB09ia1O6FSFakzJ0xoM6VlCScUAmStTt8umQCdvgndqUyTPzryAe0BSZ6QSe5iGpPagGd7/AHJ2uJJ3QCZ91EDJCxqWG382tScgAHdpvFo7X2LucjcCfoox5/OFEJmfNhop6H6VR/JtIjNZeIosIYkOBBJ7SbQJW6O9er5I40I0U4VIwno2Pa7bVUVI4Ga4NyEeSIIEuMONCa+2lia3zXFZYyeUhNFCAiiCOm3o5H6V7DlYgzkSKMW7Zmyoss7Fws+ML0qMdGP3soyuquY7jixdJm/mtUkcaY8QN2127EDPz6ehPaCdqkr1acHSZj6vagiZy6opMycH8k7JbMrfvJB89qT0XUYt974IBqd9FZ7Xin/8bPBO6VBnbrU8tiZ0V4YYpW0YLyYDZ1CSZucndzo79KTvXSgEbdbpSp5ye3F2JOSATsKYKUTNzjThf6qAFxud6BmUj60h+CNhHal9lG+Meb2JnZPYqWENzzVgHuf2UQNT56lPCe4PW6EsjiWE3EY+/VpU8HGPY/koYb8QXvU8Jr49j92hZtYgFudyP7mXV/kxqLLEx/7b4suTdzr7n8l1f5MSoyvG5uY0+LLDz/GtfFP209Dk3PMRKA29yaaExC4FKuygU1EPqy1spJmkquavMl7d9nTmzKKJkGISVqWADlafDlUzStV8zuqvMS8WEfFVVWrXcrHVlOECPWIEF33Ip1hCVIaqS81E87HIxhGd2zd2KCHDizEe9VTyok49i21cydB9WNfS60ZqGIXzwqKUCFCpAsWpHlZ+I3uhRbvJpJqdqoQRM75XdlipTx0zo3btqkkBi1iVRD0adSWVWrj4+9XJ2i+hwCrjirkzVRdWRLhFA/SAvCKuvOjzCqRxOXpUm4Rlm4WdvE+pQzUtCKPRSV1lagmEWoxCqJs6FC9dd8721XMkXHaqMMd/COhHFCAObOFdG3SrcWHCUERqJXduvoT5bHHS4V8BFZmWZmjioWIvJaElFAgG/eWVlkK5q7ybNiMb2VnSrIwwI+NvUq68OFgpp1UqKUDCnmxIY+MabW+C15RncbpQJr4qrlf/AKX+O39Lq2zgqWWWuSv8dv6XXZtnlj05XIDf8yyf8RvNe9w3+i93wXg+QGP8/Svtt5r3iA/0Uexd/wDn+LzvN7HJtQBX1zfCMhrLtXRSz4rwrm8utfLeXTfTCe3IZTYvcskhW1lMcKynA68HuXPl7bbKGxhdxKeGFxRQx6tPcrsu3lzVFnS4go4ysy+z0qURR0eaJxuLCtNyInvdVU5ijm7VeijcVWLu9ZIW7VCgAqEyFHtWci2T9QO8sub+zeLXtTlTpRcaULf76FK7JCyoTFC7UY1DEa+PerBfOj8VAdXPq8Eggov85IUbD1iTv1KelMBZ+rhSs69KT0+0nZ+f4ciAJ2XUR2/5Q53EB/WS5hxXVOFfBAv4EPX7ZJVePtz+TGMJqN9nT3MteG+G9Vp8FlZK/XY1XV8mWuIfis62kEWAe11h8KMEv2F8FvDg738lh8KcEv8AaRiWXpnZJx4tnjpQ5ff6UPsfFPkz149UG80sutTND/D+Lqmema+74KN1IWpA7qk0LoRRJrEJvZPrSsSZk7MhMxJk7JnTshRMnSSsQCTs6dkn1oBf7pc1EwpOg9AdqU+4nZJn+XQZJMKTtSnsM0wQsnZk7N9lPYXtIA2E0YFiQDRXzkYthWdGnefksj/QsoQgAs4JgbnZrax9HmvRpaDFhZIEZWqJENneztbWvM/yZT81LhOSoyESNBtaK8YDZqXZtDPavVOD+UIEeVoCKJRBtay1rR0NayqLnpxeUpaYlZWaqpz1YGwV22W2rlJ8zigMenN8vTYu8yvBmIp5QriwxEodr22bH0WdC4jL0cIWS4N3C+rl1rPOLxcrPiIzUTd2+5V2b2S71JEI4pke8WlCzEFSqMrewtWiswp3bndFiJ0AA9UdtiJ+ZhT2e11ehOzdTYgBJueXkpG3eshZuojZvLwQDMKTMCdx5iTOgEwh97pTvzOck+tML/eQejux+5IGpC5709VdxE/2UEBqftJCxkiJtzCKZriATuJ7iVvVR/b6diVqAF/b7eRCL1n3P0ImAPmxPYXyKAjJr+94pUpyIL3YlDpM6fwQEwt5KxD3RAVHBvB7lNCG4KaokFrkRWYT3x7H8lBDwErMCmsex/JY320iD9mPOo87V1H5NhD84zX8AdPJpZcvZfoxaG8l035PHoyjNCGHMja/ey5/L6ro8U1lHoMwMeEA5qL2sqgzsUjEOdodXZuAZwxoLdVKFLkOKlcPTry224cuHoudzo1WW2bVRqqMg+WUJRc1hPtdPKw4pRii13UtaLZoeTqY5HUJCWzWrsrDou0XlDhO4VWnWph9fVXds0pZWqxxinlOJmDqAMKolNx52kMI7F0J5KmsqXZWXznTZoWzkn8ns7dOaijBGy8LaVH5cMfa/wAWVcvLy5Qr0UhTTMuMxUNFRbLLV6lk7gLkuFSUXOTBWbXsW9J5ByXKgOak4I07bLXWOX+qb6V+Lrt4jJZJyiYUBKxqS22Or8twQy3FwyvivaygwgwgI9gsmYCWd/1ZU/x4vJZL8n+VgiVVw4dXerkL8m5mZFFmsWl7F6YzfZSeFRhqqU/+jI+OP8eeD+TmQDFNRCRt+T3JI4osQu9d2Y4ubYmhw/La6m+fP+q4469OIHgBkH/M7bXQHwIyIN84RFs1uu5aFco/vYq8aFUGAUvzZ/0sccf44mJwIyH9UQ1dLoInAPIhfWDTp19K62IF8fepM3zu7sTx8+e/Z3DH+Pms8GHas/LJUeh83Pt/S60zhlQSy8vN+o4v1n4OvpMfJMnneXDji5rg1/6hl/bZe9sH0Iez4LwTgy9HCGVr5W817yUSuSHsXq/5/i8bze0UtgiLn8s4yXQSuArywcqjx5X10W9MtOYnip/uo5CFnzu7yLKbX1Z4MNVNfaWWpcmm+lo8mdRC+TyhBg711bQQMxuciLKMsAyu7qWmWM0nG6rhzhX6TTFDpV6LDxdqiKGuXLGNZkzozEqcTqLTmQVCIN9Y2LnavFa53rLmaa1sR2ue0sqZb2dqZ2Kj38SZxRE/VTC18uagEA52mEAERFoZmbS7/ioosAqK6Cptsd3bbyLb4IUBl6XmDwwKongL2K1Owg/MMOv9rGiRdel9TMpyuhJuOUeEfNQmBc0vgreYovc5TBk+ahTWaiwiGhmM26r2WalWwznHEVeLUib+yv5UlRlcoxoQYbWdm6HZrFTZr6JdgD/FdRMN/wAoXMRQIf8AW65h2xLqY7f8oFcwwIf9TpU8fbByY/02Nd5vbqZatldQ4dG3RqWTkgfpUY7275MtYL5rPKtsfRYoHe/uWLwrL9XCjnLbbdEuV/JYfC5v1U/a+CeJZelLJVyP3Cll5vpQ/wAP4ulkscPc6ky+P0qD/D+KpDId/KxQu6mLdURN1kM8gkyalOns+0qSaxPYnTs2FAgbEv8AZFZubqTDzkGdxSFkTMnuAgGJkhdG33aUzN/dAMw1JmRsKTt89CD2C6kyN2DreCTMXMS2RmJJ3RAHz0pMP8vvT2DM6dJ/7p2v9Xo6EKEDfyqaWgxY5jChBnIhuzAza7XfQyjcd4V2H5L5HP5XiTR4pcGobrE+tT1acdVLZPl+DmQRkhi8YbZyO/KdmnuXPcGjmv8AiGCcLPDx18hZ7HHb3LqpuBCn8qEEcqYcBmey1mcn5dKv5ElfSIFcvO0kDOLw3Znus7WPo2Is3V7X8o5OlZoIhARQyLW7Pbay4/KnAf027+colWmwAhs7N4LsZ94GbEIsuVOpqAdrS7ORYUpwhncl0y5wIPopHYGsTBrXtt5WU2diXc082y7wYn8kXotMSXHWbaH72dZFHFj4r2XLchFiyUY4tMTPtaL6XaixeSZRlCkpooR9z9CNlcddqrB1kmDnkpGGgBTiwnhTSiZvnamZi+zajdsN3vsRO1/yQAOKdrvzqR7ldKYhudZANguniTmlSadnGsUAmD8e5Jg36ryJmTOSFGsNGxgAFXCqIrKDrdqbH09qZnv+0hsQkRN5JF8G7U7OKd39lARYsN2nUkydm6qmjhLhmc0cQiILYlrWUna+huVAQsKb2qiVgGgZgs6EQo1Y0UWU02Paz27VA9/BdQoLiCeF8dach5hkjhNV4diEpYTc9Sh7BXVLk+LClzzsWVhzA2O1Bu7C7u2h9HIkzFdwjy7Etnika+BX1PAa+Psl5KKH6gqRp1KaW9ePOsLyUVtihEb/ALVK6L8nwkeUZoBxZnb0Oueau71bG966b8ngl+dJoq6eJ/8ALUuby+q6PH8pHcyE4ZR/RZi6VutaMWVqAiDk1rPzVUeGY3uxbjtmoHcvOyur07JNue9FihBiV1Dp0K1kWGJAQEdPQpXijMRCAP7JoEsAHWCdy67Tx76SyeTJqdmilZUCIifXsZm5V33BrgNLwAGLPn6RG1uGxlo/k7yZCgZEhzFHHR3c7dtluhl1gQl53m8+Vuo68cZjN1nymT5WXCiBChwxU0WGfOV+FA80EWFfugWuxYW07ltXhQr5YqSU2ZpDyVqFD/BSMAjzduxSm5M2KFxQuIq+cLDX2qKHBL2dPY7qhMugtCpPDUk8Lc6P9ldhwt3EmIcW6WrpdBXKMyNDrp7eVM0P8NCvRId8t6nTqUbQ7+DF0I2XJVcaquqoIsK4VzkWk0OvF/boUMWHi3tSDlYZQr5ePcpghj9qzvU5h1OjaihgNGDtRje1ZXp84PCuFc2rncuiVcj/AO619zrrHAr13a65rhEHGSNYf9TycjL3v8+f7Ob/AEY/q4KVi5rKkOKN2mx16lknhBnYAhFLYy8pb/EYfcuphuY00EK93wZ2R4Pmxlr1KQmQKB7SyMqFf8lgZMypFl6RK8rsScz+JdP5JYwmLGyxveKt8EvXqjlMvwV3gp+tDiUy9q1076FVWI4tDIsrt9FTyuPraEssvcpW2XpnPblY43+cozE6FNG9eSCKywya49smaxrPiY+5ac2GKpZ7jfWVm14oYmBZM23H9y14+DAsmYbjPgstK2qFXzEANzkZfdFNT/KmTTyANJxovNhu3iuiynk39A5Poi3sxEiO2ymp1lZCh/ouMVN7Vbt1LogjhOZuXC9mMnuPJY9j2rPPe41w9OBcebyt5LsAkCnPTJgDpKFKwSe3eazSzLljC/T0su8yFclZjryIe7tTy9FjO3IZbybHmJ2D6PCKIUUGDRtJtawosAwOg7tOtvNem5Clgi5XlawLis493W9x159OevK5TU7+ac9FfavNS8WFmSihdiw2iA/RqXSRW/5Qjb30aF/U6abhV5BybFoqEAOGW3U72IsqPRwajDh+jQuzWjZyaYOSf1qJzrvktGkK1m5KIfSo2EsFmzY2haj712rRos5FnWs9ExXMF5YnClrkH7S3KcXa3ksThU9yX3dBeTKsSy9M7Ij8ePYyk4T/AK1B/h/FR5Fqz/lo6VJwjf6VD3uL+KpDIibvYozZSnuqIsfzrTiKB0Q7qZ6k7Omg7MkyTNcRMwoOEyJM6N2JSDCyelIW6lPKnb7SoHEE7uk/z2J/5filoBduolaiZ/vJ7OfT3cqagpMPVvImro8+xJkJCVFCemnrJXUVP2UHtG7f/iiZyTsydv7IvoQ438ILq/yaT8KSy3EhTBiIzAMzWvocmfQ3muYb7PinF/aEhfW2x+VR6XHtc7kb08K4R5krLHsZ9I6NGhR5MlprJs1EPNRCLN0Q9b22bVznAXhblmanZXJZwIc0WrOWuJMLa3ezYy7mfyoQHRdErbLU9nJtkZc4TTEuAjMSpDotFndviuOyrOTUU86YEIx9WnYu/wAuZNizmThnIsxBzI6bWDoZcZluJCmjEDiiQhoCzQs88l44uryLPwpjgpDCKYlEhBm35dej3LzDhaAFNVb1bstsY8eVydEKBnKd9ms1cq5GcnDmjrPDsSx3bs8tSaVwZFZu81E3tpmdaMSYaPZ2pqPwRDR1vcit/mbwQEbtTupt9GxfZ2YUzfOhAK0/upOZp7LgpxLFhHpQoz4BJOzJrfZ8EzmfMQDt7KRD5JNR+KTVb/yyEgao05v7SKG5183Xps8EcdoVY5iqmwbc5ZbVZp1bEADOeIcXwSaq9cRCwjdSZ6fggBZqUxX93Yj+yk3WNAA7VHhRjjSP7NXKjD7PRoRPYTQxuKRvapQA5UYFLCZFViML4F3eatSw3xwloLyUUJgoU8s3Hj2F5LPKtYgZ6jwYbPNl0vAET9NmqMWb/wDJc3DYqxoHazdupdb+Tb/FJy7UWZ/8ly+a/q6PF8nY5MCLL1HF7WtVqdmZjMV3REm0KO8fFYdljoJgSohjip8FwWbvbrgciwzrIyCmpaMGDxhc7U3a6pnFOEHFUitHgjCnZ/hDk+VijdKONujYz2u6zzuparGdvasgyfouTpWX5kMWcemzStVoPO5VJADqqwweS8y93bXLL6VhFRnCvq+0O5u1bPwVdod9KpmRQw6xeGhEwYvj861YAaqbl1DFEKC7kSJuSgYXOr5OkEPfo71YiB5p4Yj1i7kDkFmpNA436iNWnGupR0Yr93uTLaq4db3IBh8w/wDZXYsO57TdCgYA63909DaBhuKOOH8zK2Y873aVGYe17krDmTLiQuMJJg8rFajjXUXu7FGw+SUXt88UXC7fiy5jheI5+R/918HXXgNxcrwvG/InvelN5OvV/wA2X7D/AETeDzDJ8HO5bl4XOdl6FMZDiwgqEdi4ng81XCWVqpEhiNo5dLr3dpaFFlRubG7tC+n/AM+PLF835usnlxy0WFiDsQZwxXomUciQooEQUrisq5P9HNaZYaZzJmxIteBbPBUuPWMYGO4rWTo/o51py6P29IljrMaEOX4h0bupc/kbLFR3sQuy08rzARaaDqWty3GcZJ3oiUVueH2k9qeL6tZ1piy556VQdr6vzO9V+Cp2Vncu9qzq4pzLdRYsxVXgw6VuzmBZEw4XllTikTdZNb5qQ2uVUXeVKE/VU0RvcFgGLIxBixaRI2Z3t1aFcyY8vITswRmRCUMocNxsdid7bFl5AigOeCKFQ6IlmlaMtEqqMx4kTts22vZZ3qb3GmPTIAx9NIiASEXe55LtpUM7JRIsI4cMYUABNnexysdrWZuhcoIiceNFwjRrazE9mjSukk4kAoHo9YjGzgaefoe17fgg5EmTpkpWaGYoqKgmHvF2deeRsZXuld/H9Fl4kSmYznF2Q3Zt8m0NpXIzYBWMKkaRiPa7MiUrGpBHO8FIYcyIT9zsq+Wn/QMwH+RCb3stCQzR8G4kISHOV6nsZ20LOy6/6ImgH6uHb4siH9OcyU30qN9nT3MtmG1QRAG7dWPko/psb7PlrWyFVcTrKK0x9DZq6r26sLhd6uX+35Mt3HV1gu9OlY3C9v1fDVf8mRieXplZJbjxv7NOlLhC4elQ/wCG3m6HJTX02X3PPw/Y5OlaMsmc6Em+6jfH3IHdCL6CzdROzdZJ0gVI2KylL+lPc6yVnNQYgajrJ98Umx93vRC/z8EAqUmatO7pN9lA0cd5O7pnS+e9AIWDmJme58607snQDO18q/H8E/NTM32afendxQDuwJC33diJ3+7qTWf3QDgnZkgTt7KaoexHDx+zagtV/g9KQp/LcjKxTphx44Cb8jO7W61FhvReAmSYWQeDpZWmg+lTsO0G2hD2d76/BQxZuYjmJbpPYzNyLX4VxiA4crTxI2AFnNbZoWXk6GGf9IKkYY6GZTZ20nTsKCPgHNVYgYfc+leSZVjnCnh7tC9fkAOLwNyp1rHHs2rzWHkz0rKMOKQ8XUzd+hRcf2XL03siSFechU1VQWd2Ls2rhOFuToUnlEjhDmxJ3ucjtyL0nKHp+TcqQzhS8MocVmhg7nTY/I64P8obRfzoJnm6Sa1s29tj7W07VprXpnlduadG4qO3nfLImYUIO177Kbcq5qIm/FD/AOWxPShDWeBJnNK4lYaWgTMHNQv7CJ2r+eRJv5vgnoFYjb2KkLCCQP8AeU2FSb1nO2prOoKdvm8ma5h3kyAzAiEPnyV3J0iE0AkcWkjfNwQay0is1vbqFXWyd6FNQ81MCUSwm0hZSTO+lvhypzHZXLTMGVj5gZgIRFDtst2WqI685QYUktWG8czKVz4iI1MYamdmtd30JZUgSsKVh5oxKNnMVj2uLszp3GaEyZLiH2kgb+VSRYVB04qd5tOtC4EOMCHttUaMzsAI4fV5EIYL9PiiBvs96cCxDK4Smh7vNpULYCBTQq7u90oq8VqE1xSwGOsedpb3OggYCU0t68fteTrH7aaVIBHn4dF2k2b+67P8kVP53niO9xP/AJLiYUSmMPtt5rtvyStRlee3eJa37zrm83xrp8PyjtoxQqyilCq12NqVWDFO9UF0VfiysWvDiVYoeaCkgxLg3HZrtCZ52mnlXoH5KJX0rhLnaLsvBI9W19DLjAlwzHNLWvUfyGydGTsoTu8cQYTW8jNp81h5rrGrx6m3oMCGWJWIYX8SIIdwaN3WylCGY/BcMxZZZIYo3B3uxQgyuRmoUMIaNzx1oyglSNDw4UEd7nfYrFmHtUERsVB7dSNFKrmHzt+dKeHSicQu86xOI3O/TYkrYD6w7UzU828SkIT3Lw29yYROsquRBWgjgHW1dChPd5qsmNAD+KiNw54qkonDDeG89tnQgeHXh/upSpoHt5UDt7IqaqK0UfZKprexQvgvq1GE7uHuUT/ZqQrb5xF7hd65bhYPH5Npq/Wdfcy6oHBcxwrf6Vk/e+k/Beh/nv7NvN3i4Hg43/NEn7fz5L6AgDxHssvAeDjf80Svtt5r3+D6n55F9b/k+L5n/R1mrzI3CDpXF5fgjXgwrtorhQS5TLY3y7V05+nNtys3DEVUCutak4Fd0A8XZu1DkqVz5rCzttPSnLHFhH7K25OYOKA1ElMZIIQudCaBLnLxKaU50Vi8zU3/AIJRHud3IhIrm8mJ7idVJftmTjKpCVuZx9VVgFY2rDHg10hdqPQ3asyPk2LnyASGIQQ3I35GbX4LZO6HxVEJiYlziHCikJEBQ36RdtLLK3s9MMoHMUsnALP1iAkQ87UpYsMva7Fp5ClSMBOjby8rJZWSHjjuoHeL6UMXMQ4Yk3GPDfWrUaPcGimotGqxtO1WMrScKXC5dibeTV0LIgTAHxUW9o0O26ol3GlmqQlQcaBeGux2d30aFrZNlTmIGdGYGHDhNpqN2ts16eXoVWNBk8xDxZzS1rNbU3LpUGUY8vKzsSBITsaNK2s4GbUOWhrdDItt6h+l2YnRoEzCmINowwsawRfa/SsxjMgiQKBKq2za7O6E6K6wqzZMzs6UOIcIyij6wWdvHWqiWpkpx4yAFMSYs07AAWZ7X6XVTL1/Jc9zhhw/NBJRRCVmKzERJmtt0uVm737UeWAP815QI/qYT9GxOBgZI/Won2PJltQMZdj7FjZHYvSogez5Lctv+yHIs8mmHoMMcPsfFYXC3BB7C79S3GaikcQ2LD4WPT6Ph1Ho8EYjL0zslevh9mztQ8IP1of4fxT5Jc690tFurTrSy+IelD/DbzdXGdZZe1sQu6N3+X5FEf8AsmjKmdEKAkdvsqkHsTs1xC38yf8AlQNDEqESBn/BF87UGJnTpmJJquf7kAYX0nTA1Pmmt+eR0AmZK3qJW8/5dO70IB/m3kTuyZ364p6v90DQRb2uVP8APanZ01tPkmBWImo9mlDaiD20tnBOrWToxys9BmgxQogxG7nb8FWb2EQuYH7TJU3reVZuFOysOdCooceGxBofU/xWJDikceGN6nYyufk0nwn8g+gRfWSTu3aBO7t8WWlDyLF/OPpQhxNultNvSpuPe2kvTqMmRwl4EHIxhempYnfoJ2tZvBlysCBmpIjDdjPa/Zs7VvxpSfmJqDlEwzIjEB2ttZ3FrWsWXOgEKVGVHFHjEbtspd9CWU1WmPosvxTmuD1ZHxgti6djryaeiRYsfjSIiHldepZfiUZIoAcVi8tyiNE0SJe0ZK4+x72TvvJm5qTkq2kzOmZxTYKhxJ2JAJ3Sa8kz3LgEisRaDv7fkhZsSJnFJGxsDXfhqRqFyVzJ0MCzlWIdA7W1PpdL2W0ktJxYvV0O7W6LbF6BwE/JzC4R5LmI8WczJQDcdEOtnsa21ctKUEY4h0O2h+UG0L2v8j0MRyJlIBKkSjFbXrwvqsWnhxlvbPy5WTceP5f4OegSUvMQo4kUW1gah2dmtdrfcuZJ4uMyIiF9bu7voXpvCng9JQgkyD0j6RQbu5s9ju5Wsy5YshS96rOXYjs+rZboR5f1vR4TlN1zTxCAyITp21adGhIHI7uLb3roYmR5Ud2Jecmdq27kw5KycGbAIsSrRaz2MsblWsxYcGJFhHnYR5stLW2NoZ2e3Wiiw4sWqYizFRaLXd3dysZb8LJElFz2aOJdC1rdDO9ulE2R4V0OMp7dWjTr5FMtPTnospFhBnSpIS1Na1unU6hAetT0LdiS0wElGl4UqMYYrsAGbNWLM+hxte3SsP28Q6NmtXKz1Rw1YgN1e1V3c1YlqbqdViuwGOjB2KaX9ePYXltQQnuCpoI3x7/JY/bZmgI1jVzm7tK7P8lUT9KZUMPqWs++64+HjEKNrea638lrUZUyl7A/1OubzfCtvD8npUhMRYp0mOFWJ+FnYBHTeHUs2BNZqONH9lrtWQXDHV86F5mW49CWVjSxRYu4Q0+C92/JZJei8DZPnR3KK/e+heMwpCLFjjevE7Mzdrr6KyLJ+h5LlZUf2EEA7XZmtWHmu5IV6na4A3EYMFF/xTFzN2xJiKjFT0a1z+mIYw4VAD1mXVRxirxKIHHdqSt3VSdLBDvnUSifGRnyIopfgozIqyv4tFiKJDYKQPe1akTvTUgBgr9lO531Jmuh59iFipAvnQlaRhiL3IGeg+dUgtBM6fBRuQ/HUk54d3Z702cP32ciDkM9NBXNvemYrlXRqSIqKsJaUxFc3R0akHoEXdJQxGpqD3oor0U3+7Uo4hXy+diD0+cGevCuZ4Vvx8j/AO5byXQCdyJ2rnOFhfSpH/3LeS9DwTWcb+afq4ng0X/Msr2/F171AO4PYvA+D3/quV9v8V7vLP6v2F9Z/k+L5j/R8zxj9nyXO5XeqrCK3ZwsQAufyq9wl15Ody+UMavcF/X/AGlQyn1Vc4ItVHXPr9mnLp2TS1YLOynKBCv/AAW7AZUcuwri1uPQmVc8/tj4Jvaij4PqTxuYgi+1sWNlXyUJphrK+KhCKlHUEBRkN08ePRVUIkOzoVOLMVncER0a9Hf3q1MS8UtwlQOSLmksbxaY8tK8eIWY79Su5Hn81doK7a+vxVUpaKYEPN5f7qzk2QM796nlZkrcfs8Zl9Jcoz4RQKiq83QsYXoP2mWzGkKebrbwUEaDCi3MNOj3pcsfo9ZfbWyJEizXoIRZeXiQ4DlQJswsQta7sT7VzWUmzs7GIIQw6jd2ALaRZ31N0Lqsjy1ASeIRKtvd5KSFkcPzdGnI8W6FrM222z/bas7lMbtpx5RykpHzQZqKNXm39kxudGd/Zk9lupreRPHhFju6tD26UhOuVzFcQRF69do1PYtN77iNJfQSCS9NOPBGCLWsBHpfo0bdK0cqkB8HZoxDFAhWeLLLy96LRKwoEco3EsccXhsDBEd3tZuXRZpWnNjTwUjU/UQrfFOb+zjAyMP0qN1afJbR4MNWhYuRHqmpjsDX2LbenmioyaYoH6hjyLn+F+OX7CbyXQsue4X3Ikv9r4J4jP0p5FauP7LfFSZdgxYs0OahRC4ttTW7XUGRfXj2fFdDDGqOR80A83Vsp25E5Sa/dY2qzA6ApKa/dY33HXcVXFC53EbFx24r0Oa/dY2LmOj9Dmv3WN9x12T1fNqIvxRtPBxfos1+6xvuOnaVmv3WN9x12NtPz4orR6ynkfFx7Sk1+6xvuOk8rNH/ANLG+467BiuJP7aOQnjcm0lOXfosT7qmhZLykYVjKlSTswvobW72a10Tl+H4qNm+eh05lD4MFsnTVFWapGzntp02eKIMkzpnTSI8Y0O+bM1r28vmuhKgwv3trclrJEVIeQ9FqcsPgpyvBDLkcxCFLwc4TuNjxha2zW+lTHwI4RjV9Dh8vrgXY5EylCnYIysxFL0odT6HrBrbRa3W5PocWstZm5NOwE3OAfos1A9KIWZrRtZ7GdmJ7XbSzaGbW+tY3yZSrnixseWlwQy8NP0Uai06IwaNPapG4G5eMLkkN1m1Rg1vq2r0j84HHqzUlMERQyd7W0OzBU7vbZ/fSrEtOGFITEvVW5UbG1VWtZboZrND6bXR+WqnhxeUReCnCAD/AMNLVbjF7PB1FB4N5bOP6P6FTEt0g8QGdn6bXXqMzluQhHDCu8TC1ebsZ3JtFtvJtdtWhQyr5Ii5bH9jOGzBpjOGesLQxWaLdDWWPs7kfmo/DHnkLgpluLTRIcn7QNurapA4H8Iay+gFd0vxgaLe9eoSpHCjxIRgQiddx7tLM72k1Ophss08vIqMDKuVos7mI/B4qrSaHm3sEBrHTeuu2h9vkp/LkX4cZ9vP4nBPLwU/Q9v1gbNe1RnwXy4B0eh3rdWeC1tXSvRp+NKy4QTizErDrd2h57QEam3Ra1rDVrLRyIY5QgDP52mX0s0aHGcq2u3hdrb726dTWd6Py0/xYsP8nuTMqZImpw5qQGGMWGNhvEHWzvo0crL0nJMeXvFHOCOuxrWeyxtfYuRcYt6oLwOTPoBhYhdnJmJnZrG1jboe19Ckd80Yws+MQhcmYLXGshZ3drD0Uk29bpdH5aqeOR1+WI8rFgQ5cZoRG1rW026tOhc7NZr0oSKKJCNPLaw96zo0SX4z6QRCLM7vDN2dxcbWd7WZmIrdDWszsz8liKLAihHKFTMCVj6gAXexmYmC3E3Ns228iV8lpzHRsvHFmgIJeERDRo1eK4ucyBleLHqGV3LXvjoZ9q61jIqjhcdSxGdAw6XEXpcGe3Y9j6dOtG8eEcCJFhZUlZgYDhDd7XdqnJmHWzu1T22u1rNZqRzqbhK4R+DmVqLkqP8AqD0JHwXyyIEWagjote2OOhrV3EwQhDiF6UJZqqI7nGssZjZiMrN9uazaeRRw4gVw/pUMhtd8ZDUzO19rWscisezTY9jqvyVP444suC2VxO+EEea5Rm1tsTPwYyteuwbp2W55tb6mXVxYsUv2pQYZQ7XOkdTg+Ind7CbazNqVvIUWVmKThRRmBFyZ3tKmp7CZmfRZbs70+dHCON/4Xyzd4qDs/bMifgtlbmwddl6My6sonCWugMjQ6S5gM4v32rVZ4HpsrFix4kEszacEHYxdmZrW7iZkrnRwjzv/AIcyjXR9HErLXbONy2bFJ/wnlfDRB5fWe7tXclCyNKnGiwjiRpiXZ5g4dep7X02PZa/RpU0xlGXhBWd3Q1jWNqeyzTqte3zRzo4RwP8AwtlTny/bnNXRqU0pwdylChkBej7bbInIy6706PCgUFCKYptd3sp0WPa3TZZsQtlcKxHNEWtgZrddmh9Wp9SfOjhHPSmTsowpqHVCh8VY9rmziw2aXe1d1wT4UwOD2RZ6EV2NFMjhuDM7Fa2hnt5We38Fz01MzE1ThGGLCdD6Km0s7E7an0+C5XLM6ExNZqFFzkvCtAH5bdb9i0wzuN3EZ44326LKGWgmszFz4kUKxgA7LBFrbH0KjOz8rnyEJgY0OtjrodrXfW1j8i5+zc3Uz/L8qMsrkJJPTVKdhGdZkNQm7u+jTazognIFAjnRu2atFtluvasV3+bEPz2KBt0I5Sl84RHFHXa9ltp8jKR5+VMIgnFq0XbLWciezRp1MudpDAaJ33f9kSH06IsoQDlSzUvDg1ALG7TOlhYme2zybYudmR4+NmOMgkbuDvrdnfQ6VfzYjDqqt0tRWKHFLcwurMATSFvu8tiNvnsSto12uQi51SmgmFY9/k6qA6lhMQR4NYXSts8FKwgF+H2t5/7Lq/yc3J3KHOJh0/adcvCe+IXtbae9dJwBAxmsoYqbB/qdcvlv6ujwz9nexpaLCMd7sWnkeGZwCrL+yy4oHRXCi7OVWJCaiwOtVodefl27cbqus4KSnpnCXJ8viHPM72cjaXXu0J+ptXjv5GoJzWXok0WGBBd+93ZmXsTFTu1aFw+W96Hku0hvhBQxovU70ohBgUEyXN3Q5eVZWoxxA5XKDRQ3JVop4b6lhF/m9qmVpcRmYYelRm+KkfNDEKj4IDM+Z0oKYpSicy7T4oSIq8eJRud8jAh+WQuQ+yPYg5ilZ/a7kJPuYdG19KiM8XO+CjIwvXy1NsQfARRK/wAOV0Ffx8UDlhQOY/LIOYpHiB1tSEz65KIyw4rvJrQuVXW66D4lHLEo4h+0mc6ty7ZZ7lXeIdA1XisRIri+dIRXC53+ywOFj/SpG5+3HyZbEGJxBdn4LA4Vlx+T737YdehtT/2Xp+HH94PPf1rjMgf+q5ftZe9yl0B7GZeCcH2/5ola+Vl73KFcX1X+X4vmf9HzU8qnzhWBlB7i2ctlfurHm3uLotYa257KLVq5wTOmawiq2UWVrgkPH96ynyXZ07yX+exQZaYyD55Falhv+1YoctjcFb5Xoo5OOwV4FAeD58FbmWvkq0Vqw6vIsK0jKmHO8ooT03wxKSbUcF1jl70focedjwt6rtFVTylFPGMPwTzrrMPGIc5Z3GLxyq1HnTMMAjU+my1aGSspUwL8Aagt06tCxzj0QChZqGQ26ybSyvyAGEAZjFDJ3say1tSzyxi8cqtx8ohXXmivaNfwUDZRlaxqlS6X0IXIDMRiwhGHr5FDIHLwsoxCj0lDJrAezRbsUcZpe911OTp6VL0MwhENDRHsduh1mz2WYUXJcaXl5eIIljeprNDrWkAlfRZfNEI6InJpGxZUpMyEKBMZ2kohA7C1lvLyJZSddHHKx4v2diKSeqBMDd3NfalPCGfKi9/snk24iN9nzW+MmmVvYMowhz40cwX8WWvlN6eCkTrQYW3pVDKrH6UNYfsw/pZX8pjVwUifwIWvXidFPFz2R2+lTHsBp7lts9/uZYmR/wBamA6B77q2W62KxZ5NcPRC53fLk6VgcL/2O9r0dzLomag66qqm8Fz/AAwH1PO06e5k8Sy9M7IuMsOpvNTZfmYsvHh+jxSh1Q9Oy2x3s71Dkj1/h3oeE78dB/h/FXGVZ7ZUn/3qImbKc/X+tRFSJqEyvTPlWj+eZ/8AeonuS/Os/wDvUT3LOd0nRxhcq02ytP8A71E9yTZUn/3orvYs+o0nSuJzJofnaf8A3ovd+CZ8qz/70XuVBJsaWj5L7ZSnC/6ovcl+c5/96L3LPF0QsjiXKtEMpzv7wXZoRfnKdvfSC9yzk9qNFzrQPKU5d4+JddnazQ7O2rUtXJ3DDLkrmwOc9Khg4u0OZZog6Hd2bTpste1c07pWJcZVTOz07GZ4b5UigIiMGHTm3d9MR3IWdne876C2tq0MtDgVliYn4+Uhn5qJGrgAN6MwNQxtoFtr6mZms0djLgWdXskT0XJuVIM7L4oT26md3ba2nlZ3SuM1pePku+3sGSIcLKMkITWbjRIANazszto0i7W7NO3WrGUpKTGVlQOVGJDE21WjmXe20rGfTyu23vWJKzwQIkPKkhxkvFC2ytyd2d3ewnbaza+bo7t+WyxKxccUoMQj320t02tostXPlHVLuKkzDKX/ADfFkIQzFTO060Q2E7Gepnqt1uzP4WKYIQT8AosuZFL0O0S+7MT67NFulreyxNNzsrQQSeemC1sAaLbLNFr7X2MqkrNTkrnjKLDEjZ7GYLrM1Nji2/a21m5dKNdGt5VyZAKSGVmhhlDiuLPDZmDVqMH5W1dPeqOQchwMkwJqFCnSiekOQZ+wRGgW1advKkUWdmpWJHkg4yBG1xHd2jWM1jWO2p9L9DKlBhhIZLjFlmYhzWdN3ZncmETdtDC7bdOnRZoU96L7bGVGi/miMUCT9IjAwUQY8RyqBj0RHB8RNyKlkB8sxc2c/CGDk/MjBzAQWGKYs7WM20Wblf3qWampgZGVnZKrKWaYGIIZu4uLWPba+nRhsbV59PkwZUzz4TQjEPQbO7MTiTNa23S+ru2aUfXo/f25HLOUcvDHGalYQkMAyimBg+ctt0vY73wdrOXboZDwfiSGVMkTUemJKiLZuIcR62YntLi3fC/L2sugyz6AB1wjHiolrG1uhntsGrVo+O3Qs2bnPTznpWLCIYcKIVcQLGg1u2grW2W2ta+u1kda9F3tQyzMTEhJQZyFJlOEUR4jHEsoliLU1IaHd206dau8GZfKlBTWVL2fhs0OVhgwEI26SKxrtmzbtQxZmalY8vCl5XPRBhhGjHnHpYGsZma12tZm026e1dFkh5WPA9KhReMOy207CiNt976mf+5fQk7chlcMtjNZ+TKDMQQNnCWzA50HZ3ayx8bNbrZ1pM01+ZIfp8nKw8oUEWYF2sABbQbi72MTadDanfUrmV3GXzkWFe9Fhk1kNqiLSzsPisqRjz5SXpXo5Zy+DxJkGZog2MTm7O7aW1I9lrQMqScLKkCXl5qYjQxraO72M50vodvHVodWZeRhAAysvCEZOELOEMHZ9L6iLnFYqkCXl8oysGahTUYYImJMFrWu7NpYrLND26NOpTxRmMnHUEWqsydgdnoa2x9Ou63RqtVD/p5uAUKrOiQ6KWAHcXKzVq2W6XdUoIAHFZSmI0SIUQDg5hrGpG1qWs3n21MlMxosWP6bLxaiBmaxiZ3ZnZnYSFtI6GfVyspWn4UL9aCJBIdFmh2sa21+xGgtDHl8qGRRZXjidyr0OzM+hndtT96rTsCEceHKjCqofOUNZa72WM2nlt0oHyrCrGFKwiKJWws1jWVPbo92hZ+Wso/m7JZR4p/SIrNmRex2Mntte3S13u0p8U26jncr5fyjJ5XnJeVmKoIxDFgMLWC12tYbdI6rNDom4ZTR1Z2Slyqdy0OQ63bRr1NZo7VzEcqutU+l/NA62mMYXO7amVsuz+UgGEZZmDYLuAbSZrKnd9NrrPaPMB+12cqhckAsqkjO5W1facin+1LxThNzF4Til+Kpu59WnoRsiwcqsPFmLvGle6U7Rov1peKrsWJJn66NHyTekRdwy8U/pEU94uxQW7ydnqT0e1xiixb8KoqWd307G1ulDinR60h6LdjqnapBfDfU2HKsPFi88tfKk8eLzi5H0qFjLnXlJNzEWamimI55yIb6XZmbT2MpPdTw4xjjile2WrQyMVU7DrMi08urQ/KsqHurayN68VDWNCEXHj2t5rp/yemPpuUBMMQD/UuYgD9KHtZdP+T1vps9T9WP9S5PN8XX4Z272WloUKONZ5yttHeoosCiOQhy61NACumLMXadSCLvRa6RJefa7Jp6p+RCXzWSJyaP9rGYWfoZtPmvR3jCAfLrj/ybSwyXBCRw1RWeK/Ta72LpDirzfJlvKquO0xxcKrmQVlfpQlEC786VAcYK+cSi3Z44nKJfG7V860YRaOtVpVJjrxYtXQjAk40uK00VBFieXao2I8G9sfo5FE5bu9p7kFMVmJE+D9yTkfPxPq7WVYz8mSeIF4a+R9qNHpK5/PKhiHfr4zuf50KGI+7iK3w8U0Qr5fjpsQWkjGdA9qF3vleK9yoKx53wURRD+XT0ejmR1xL3vUTmhOIefLD3qEjMYm74JHpLVzOVVyPrJmieagMvZIbX2aU5D0+dIJ4ut+Cw+F8S/k/d45vJlowIvEF88ixOFUWv0Ondjt5MvZ8OH7yubz5zjWBwcb/miT7fJe3y7kAY7uxeF8HIn/NEv7dnmvbYMSuBD7GX0P8Al+L53/T8keUTrxrNmXHNkJhd0K7PmJqnOYPBdNZRkTjSHML3q5we9Dz/ANHEvesfKBXy7Fa4LHx/NWePtp9O+lvWXDQZZ9WlJEFY3FHlj1a1qGBHeX3qlAbwDhliTR/ioXa4sVyqk20lvgXvUMNpIMAF70M8oYLKM1RJNvIbweazjLJfMw9D6VPO0rKMvu8izVpZP82/e6HWtJmAZLzQwoZQTO218VrM2jsXOsPno6FtwJg/QoMrug5Gz2abXSulYjjZg/WigaDIHUdA+LqGYiAMcaguiq0WNC3O9ZX2ppQ5jNU5q6IWs2l9utRRJaXinUPF1votHR2KtMxYUWORCIwR0UgOpms81JHyhFoGEI1ae2zssT0e1uX4JZUn5UpiSzMQRiU0PGFjd9Opns0LIKXOVCNCiwiEip0N0PpU1M0GCKN7pa1m5O1HAOmAQlFIhN20MWjQ/K6cuk6Vsq/rV2mmgWfwZWcoGB8F4whV6gPcbqzlOQlZo40xK0wYYQxOh3d7SaxnZtarZWhHL5EjQjKqmWB7e0nT2qTpgZIb6bG7A0dy2xYqBGgenudYeSH+mzH2fJbsJ7g9j+ajJeB2wFc22P4ssHhl+xGnneTLeiPSHOEn09FqweGf/T/b+CWPsZemVkpuPK/09ibhI/Hw/wCH8XTZKe/36kuEbVTUP+G3m60jKsVRu19SuyB2V4saZJJ2T0qiIEmdJxRUnzEqCtSd09J8xPQXNUgDunYuonzR8xLNmnsHZkkhA+YSJgLmEkAWJ2alKg+akwHzE99HKkdFCI4RiUIqSF7Wfkdkwwz5pJMEXmpHtt8HOEM5knigqiS5Pa8O19Dvod261mjTay6mX4U5GPN1lm6dLNGlq6SYHsa1tjvoZtmvs8+CGXM6LEzw4vN29Ci4ytMfJlJp3uU+GWTYUCIEhCiTRWWA5hSzYbDte13LQ7PqtbktWBk7hBMfn4cozR0iVsMwg3WGG9tog2z51rBKHF5hXtOplJBhRa/VI4zQ55bewyk6EvH9KqGJKxSFjeAxUs5W2ODO1lNmjpdn5FqTECVylKxKIsOYlzZndrdFjatWlnZebcGuEJSoQ5PKJTGZG5DjA7uUAHZ6mYX0Ez27V1sv6LMUzElFlSEntthzLC4tWzMFmi8zWOzPoa17diwyx1XTjlLFoigZLzd+HLwwaxhYbCsZ20jyuqhzUWFx81F9Fl9V+6wC70u1o6LcL9jrJynOSGTaSmpjOTVjXANokQiYXtYrdAiTFY7NyLlMpZTmspUiQZuCGCGzu7Ws1lrvrd7LGtfkVcU3ySPTWmYpTUMJo4ZQypdocQBd4Z2NS+jY+u2zS/ihylJQItMrFhfQ9eZh2gxm76yJtL2bFzPBrLAlAgyE/FIaTtGJQL5xmZ6YRW625HXTNGmpUCl4sIZgYVtw9Ds7OzWM7aHa13p06dOqxRrS5ZYGXlvoUGViiUxmtARDtY2B9zsbZ/uk81FhR81JTBUiVJuzs7Mdj0izNpZruKxNMx5+LVChS+ZIXILjO5u7W2WWuz6XEm0aGfauQ4U5ZCAH5ukIucuURIjPULA71CA22uztpZ3tVY47Tllx7dZCnPU5SlYsONBJzhg+cttFndyd7bNW1+x1pRx/O8rxUxEiQyZmcK7CayyzVycupeV5Dy5P5IOJmKShm1hgbWtY9lrtyPZtZdtkrK+S5+JDL0r0crXrCIeaeGNrMzDsezRZp5zvsSuNlGOcyn/W3RCycGdmpgRpbbrdms1LHyxPUhGn50M3BhaGBtBNbbYwmNt6qy1nbU/IopnKMhJgJRZ2HEmBALWgvnTcma81r3bCF/FuhcZwjnp3KkcbhDLwgZoIO7OVmjSTtifpfoVY47pZ5yTr2qw8sz45XiZUCYKHMRTeIbsVlrvbay25ThlcEI8mNI2MxQzd3YWF2ssK1ntfS65j0WP9ViSaTmPqiWlxlYTLKOnylwvlcxmpOVjRNDC7xLAZxZnte7y26dNj2NqsXMTs/Hn5opiOY1abGBrBG19LM2xC8rMb0uXIhhS0WvBh1qpIVuVATJmf2VYeXi1kdH9k/o8X6osKE6qqToW3lY9FmPqtvQhKXi83ZysgkLOiZ/noTvAi8zYjaXimA3LtmjUyoSGalJnOhG0vF5uzlZH6NH5nvZSNVCTYU4t1tro8xMfVdCJpeKG770Gjd/wTjvCho6vf2JW8+8g5Ur4+b27WRgwpokWLFpzpEVIMzatDNqZHBYOZVtU1UqeCxYcVS2clXY49a2zwWVAbFV3LZydjh+0/k6hrFgMcO9Tp5V1H5N2qnZ4A+pHbyk65QHviuo/JoZ/nGcvCI5kNH2nXH5vjXZ4fbvDGKYXjuo2gGeZhVVFFNgazTrSn3OXjlLnTUNltBsTaWbayu8DYZz/CjJ8I8IxmN+xtK83O6lrsxm69yyUHoeTpWVD9lBANXIzKWLGr6vuUBHi5utu1Viiry/t0zHa4UW58VEUS+NIYVXKNRhUMWNSaa5is51SMQXrioDFNSvExdyqQZRaroBQlE3rt23Q9iiaLzexRk/2eSyzTYq0nSwR0/ablSKLvXrrWYlVc7+9qSI/m1Gj0sHEp5pD26kDxSrwd+nUoSibqA41ZkXdZ0JaGktdwd3SmKINf99SrPEG7+KYjhI0fFIcS5e3XsfvUTmHx71C8T2qVE8Si7i5EtDimON1R2b/YoIkWgN7W+3pURRA9/IoyIP5u9PGdix80w5i4SyctRQix5UP88dfssn9MEd0uTUqmVCqjy9GHPD/Sy+i8WPbyPLn1plZHiUcIYJc03+K9glJy4PYy8ZyY1GW4Zf5nxdeoykU7vcvX/wA/UeX5sd1qx3qiUJpn1HmoCO/zdCkjYF0XtjrTn58q4mHlU+QXpNBlF1Hk8qDurK+14+ndyE2IGOFHleYEgXMhMGNJqz6QUUFcpWK0ZqEO4ijoWwKSkZ86yhherJSzgqKEVxZ5LinPvfWSZDX59q1J91lnj7/BZrOESi6tWSCoK6hpWMT4VahRSBTlRi0ZuVM6bwqv+Zpg8EWCX21H+cKNyqnpRw8qwhv5ovcs7trNfalOwpiXmqIvJds1OjgxP91ePKUnFCgoREOux2ZQRZmQzfqiHsHUq7LUCUevfp27dLpMYlhpqttt2qsUSXxgfuUbx4W6JeSaa05NhvHnYcOhqr72W9DdKkyyVeSJgjvF6MNnZa9jLGiRK/w5Fqzf/peN/wC2F7X9t0aPFg5GH6bMdg+S24Y8SPf3rGyMX0qN2B5MtqG9zxU5Lwoxe4NHL8Vz/DNhrl73O99i3xLCXu7WXO8MH/V+07fBksfas/TOyS1Ufm09yfhF+tQ/4bfFLJTlXztvdyIsvt9Kh/w1pPTGsQxQ2KQ2QPvJxlQIxGi/7kLupBE6FWy0G8akAaEzApBak7+Etqn2ZO1PNJKHEHAhe+fuTMHXTCdhue5RG1CKG9y//dlKzfLoPSuImBoi+bqKIPGfPgnhOOHd16eVBaATc5EyRie4k9JYLvQgWaTAP2tqN4WIj3v7JS2ChSmQiHuUqk6Rs1P2hRQnqD3IYd77Ou1HVzaRSpxAbefeppcr43KUxDf+ykEPmEXQlacTzDb+LSoTEOZ8upmrzdJ3ulCEKvHUQikFdhvlh/2U0vXnLgbfcpShVYRU0vBIL50+CLRpKwYaR2K3JZYylC4jP5yGIFDYIjMbCLvpZrdVvks+PMUHSF74J4B1XsKnQ5d9NPKOVp+aqHOjBhlboghRYzu2i1tNnQsqWh0gVwSvWatn4qWOFGDvZQyh3yHnJwrd3taaF7Ijq2Ic0F2kauXR2oyANxJzp8krVmpxBTdFmUJQOce3pVoRrP32qAiP0q/u7qJSoHGjexKaBCqxoDIqxKi6Lq4JAG6injpWiwQinThp+fiqoS5Ad3dt71cjtUZUd6aHDPfLYnLYLFSKFIYcWLoU0CHTUOISRFcOi8Qk6WDDvaU9oBEhc68NmttarvAzp36hpV60Cvje6FE0KLev0+PgiUqz5iAMICO8RWpSVZ1AZiIrRd+JKqmoXsbpSgQgOqsL3gq5JntRGEe+SlEhC6VNXvUczEzVUIKiLyUQS5xb54lLS+low5pYVHFiURIdF6l9PYp4D00gYlT3WopyCJBVRup4s8lONDxEJCSqGB8whV8oYjAHnW7NaEovMHYtEyqoUbnhoVmCPU9yZxC6WHa+jWpIfV5OVRWuKzLBzwK/pZ3ay1tr6VryAjnx5unT3OsyXqKms4hUtYFr6m5GWrJNfHv0dzrOt4japdN+TZg/OM4H+QPjauWhuf8AMun/ACaN+lJ7+A39S5PN8a6fFf2d2ELO3BLC67L8mMqH5+KYu8RBfxdcpk4Bor6dK9B/JrColZqY3jNgbsZeP58tYvU8WO47MolAFiVMo1/2vihjRa6t33qlFikJ04qujUuD268cV5z66iiRdxUZibl4UOqLMQ4Y8rnYsya4S5EhUkU/DLTpYLS0Kpjlfo/1nt0gxL4nh0I2i36h71ysHhZJTF2TlZ6aIfqYDl5K7AnOEc1T6HwVykVW2JDob32LSY69scssf63XOmnvQMdzCqAZD/KNNYckSMqOzPR21djWqwHAfh/MU+kZZyPKj1BI3b3K9T+o/LjPtNFMj6uhC5/PSjH8mvCCLT6VwyEeXNyz+Gl1Yh/kphf9VwtypE9gBH8Urx/pXz4xQOIG8dPWtZRvNy4/9RDHRz2+K1Jv8lOQQlYhnlfLEaIIu7Wx2s8GZYA8BODgY4U1E6TjulLj/Tx80ym4KLlOQEL05B1/WMoHyzksP+vl/wDUZHE4D8FL36Lq7Yxut7g7wF4H+hVxeD0rEKrQ8S19HelcsYL5dRyZZfyQFVeUZf77KI+EORP/ANxg/fXpQcDOB4YeDmTf9Fn80TcFeC+7weybd/yGRzxR+e/x5WfCfId79Iy/ig/4lyNg9PgkRdK9UfgrwXo/9PZL/wD9YVWicFuC+P8A4fyaP/wMj8mP8P8AJXx88tCoK6KxsrS4gcuY70ZvJdUcGkMHIsTLsO/K3f2/wX0fjyleb5sLHI5Lb9LwaufydK9OkmuDhGmy70LzbJn+Lwfb+K9Jk4e90L0fDenneSdrEVyrRxHuKOIx1ipYvqF07YViz2olDJOGcFT5Q6nIq8i98VJxrO26rcu1xVieoBPwVmA9zCgjxd3ChJxoJFHbCmceIQGVN/LaFEH2RRT2NRw8CjKKUZ5lnGPMV+fWbFYq+9Y0zFDIqbmHsVloFz+7KopwoIPmxTkrEBwTPm+LKMYEWu8PvZPHa+q8UUtqq00tF6viyXo0Xq+LKsBYuqnck4SeLLxerq5zKIIBF/u2hRmlDKgxRD2mGAVf92W1PjRwXjAWL0Yf63WGwBWticf/AJUiUmNOYG3lxuiqxc9kVvpsa/sDp2LYs3cNLP5rGyN+uxrmwdO3VoWzVf8AFlOS8CEqsREKwuGH/T/a8mW3Ces8PjpWFwu/6f7fwSx9nlelLJbceN7c1cmlFl9uPh39z4ugyS/H9yLhB+tQ/wCG3m60jHbINqMCj3O9SGPXUTtuqkUndSjWYUiolahNcqrvWWJVMCw3Pf8A2Qm9VwOXlViUgRZg+KDOeTKw2SJgr5HDHstfySEZz5oedVqSB/nkWw+SOdFL7if80hz4ngyezZJ3KSUsI6qrvetRsjBvlELk1IgyQAXOM8WSDLJqVWsv/Fb35rDmxPv/ANk7ZIhfVF3m6oMeC9QEgMaT9r5dbY5LH6j3upBycNFPo4/LoKsaAFIDf6Ujfz1rZ/N25moaJsn/AOVD8EtQTbGhviA/FSvD8lq+gf5UP7qMZPqD4MlYqXUZA9bEnd8JbupabSpdUe5kilTDm+5Lie1Bs0R03kpdt3p18qvPLnz0szF5/tIuJcgwoYZz4IZpz/ZcjqUIEXnYelJ5c+fdLpSmI5bUDCiBvVFpfRalAjX6M0Qja1tjK2UA+cXi6F4BYM6Xiq0ie0z00YexV5ljrGKA4W5FIEE+d56kRwIuGpLiq5CgEMUKrwlqTvcPBUJW2vyKB4UX60tXKhKEYftfe6OI2meY3YVWvzTnBw0Xi3lWGEXO/ukIxefTUjiXJO7nCOkr3J02qybldu4rO5ZzBF56eiL9aXvSuKplpdpEKgqxP5o2briszjaMXtISePdvo4jktzM1SBUDUVj9iglJk4tQn89CFhL3a0FkXcEfDWnxTcqtm9J1Qt5lPCijmBM7pW2cneqTRYvV1cxCUYsBQh8vJPRyrcUArpC8WvoU8udyn7yz4cSLeuQ/jY2xOcwR03OhTqnbEzwuPugPbTs5UxmEI7pj3amUUKbigZXRvNptUVQb4bbbLUuI5LhNFulQJbVMzZ0C96qelhRTeGnX3K3LxRorheKc2jJThQqI5Qux1XivRHIA5eRWXPj+rqVhpc/Wjm6tenWyolJ4JDUW7Zt2f3UsQYA5n0eKUSoGeIzhTSW1ulWog52AW7T735VUBqUsmuC5Kthw6/FasrjHv8nWVLtcHtWpJYx7H8nWVbxShGYHTVdJ2d25XZ1135LDpyjlAi+odv5lyQX4gjRtbzXYfkxh0zs8X+TZp9t1y+b4V0eL5O2kIlQFzhfVsXfcG8qSWTcgwYVRRJg3cs3BvFa76G0LhMmsGfpMhpXsX5EpLIISsSYzsEcqVuL5wmqYbdFi8T/ROu3q+LPjjtTkpPhhlb9SyJ6HD+umzo92v3LShfk/ylNf4twjiQ6m0w5SGzN4v+C9EjwJjc4wVA7TA4oRXe1cc8n1Cvlyv25CS/JdwVG/OwpzKES20vSZl3bwaxdBI8GeDkgA+hZDyfDp1cSzvZ2utB4hBi3kJRU7nl/WV3fsYNChfq9MPoBmZvciaKWG94qqRngpQlFU7ExW3jCXORhEud6oQ4qlaJu4uxVKLiutFw3LopjjcxVWiVB7Oh9KE4ty5hSpcUkcqoETrM+hcJNzAidC7CLFp+1o7F5Fwoy/CydlGNLxYUxUJuzXH02PrZ+RPHG29N/HjI6cZwTMe5dfkl/0dD3arXXjWROEP5yyiMrKyU1EjFpso2Nrd17BImQyUGFTeGGzPo8WR5JYM5FuJFHBVh0/2QFG31CbEeES5UDw5g/2RKIUxg4sXr0jrVaLHud7qQZWaL9kXekWT5rfpHtTHT5byhK0wId3bpXLcJYVEeTHDx/wXfzg8XDw1W/BcbwwCiPk/rTL6O5e9/nt32n/AFYzi83yMNWW5fmlEbzXsEOWuCa8jyIJf8QyoXvWN5r2sxuYrtjbehe54ZuPnvNlq6Y8wxgakPAhnPXo4nqF0WaYMPKTYlXyc99WcoYPatUEjTXu+90ocbcPAPVViEyrs9websViAO6qMomO4mieorUpso4mClIMSdavqoYRXN3VYjn2UcJriVUzsoNfWZEe4XzpWnOPSd7uWabAue+1RC5GrUOqhVm528rYtcFTkrGq5+x32qufN5ysRXoVeLj7lNUQ7vOFJyox3auhMT10pF97oThbOfs96FqwwogwKSFDrThht/8AyWrNf+l4mL9WH+t1nMwVidHcr87/AOl4m7xDaPtuinGLkr9ajdgeS1CbnrHyQ/0qN2D5LZCklOSsb0TBf7lgcLfWQftLoWY6BqG8TabFgcLR/Vy9r4Ixgy9M7Jbcf3J8uvx8PeuM3TrdDk39a7k+W/Xw93i/i+hWyZpuSjtRmorSVM8jkr2TZcpqPDgBi2v0bXVFdZ+T6XCLNDFoxGw29Da0COgkuDpwIGCkdbNYk0lQu0ynFzUrSAiOhtK5t3xdZVMJRllplvJofR6abivxH/BQOXtKp44ndV3lwrwe9OcH2fHZyo3PmoHc/tcqfCDdM8GjmoHG4WG6jMjUZvuJcIN01gpjp5w9CEn6vQgJHGDYiiB8+SE4mLq/ghQm5c5HGA7xkLxaavmx0J/LdKB36vQjjC2c4oV9boTPFUTvfwVCkTf7I4w90bxS9lAMQ7yZxTO3+6OMK0WePrciYYyiZ+eP+6VvGe5ExhDzvV3UwxkLt1qUz+rT1FJAiEPmizx3lC9yJ7u9OzDv/PclqDZyiXFE8XEk1/nIW+dCJoDIzu3P7ISiJ2G57XkhZqPnYkNlnKPtJPGL4WqNxTi/PwoPdSZz8UJxfNDak/sf3TsTKJ4tXmln76B2QM2LnDof8VGjThFxJFF/l0qEvwStDF02J8QlaLzO1Jon3lC7oaur87UaCYYqWdv1KF26iTeylZAMzURn7VXahd6EJv1BU6XIu5Pj1GIGN5a0Ab9OL4LHyc3HiGKr+y25eJmgKKQcYLuxto7lHLvQuO5sc1L0QCoLEzu6ynaim5ydKuRpoiqrwlrbYqYsHWRkMVqC1xaEtdMex7fBZsEhAO9loSb8YPNsfyUVviCG9+Hh2ea7H8mR8fPXKqoLaO0nXGARVjdwuy638mZj6VOH/li1ve65fNP1dfi+TsYrwgO6JDS2tQQMpTEA+KikJW42J2dWilzKAV/EswpMg5wivPuEy9u3djtsjcOeE0mA+j5UiEOuyI9TdmldNIfljy3CjiE1KyswPQzs68pfOwgqLCXSo5cjLdqK3pWd/wA+F+ht79A/LBIEA5/JJCRa7CaxXYH5VODkXHJxh7mXgkKNXiMahssZ0cGNx/ksr/mxovF7635SuCR4wmB08n4Jf/3G4FGYj6RG+468HmzogZ2saTtbXpt7PFVYGaMxoOpL/wAuNOafQzcO+Bv70Q9zpDw84G/v5eDrwqIFy9SqUN8QHitxJT/Lj/T2+hm4d8EP3qIX2HUcX8oXA2FiixvuOvA4J0GoZg8/HT/82MS92j/lQ4GhgCYKrkB1g5f4S5D4VZkMmypQygG9ZmzM7s7aGXjsMDOaoMOLFta6z8nl+ajDRtHt1PrRl4McJtWGX7OkyTl+S4HzsTKU1JFGE2zLMFmh329i0Y/5Z5L/AKfIxXuV2XE8PWqyWQ4qY4+TrhAIAj4u5Px+HHObqvJlN9vaI35Xp8g4rJcvD5LTd1lT/wCVrhBQRwoUrD5LGtXmkWLFGV3ryUgZkF/sWs/zYz6Z83YTf5UuFcx/14w6tgAyypzhlwmi3ouVprZoY7G19CxY8OEN7e5VSm4ly4d1aY+HD+JvkremnpODT86FyXC1qo+SzH95e3wZdTNnUcPrP8FynCyvP5L/APclq7GW/hmq1/0XeLheD4V8IZfqvb4L2I8A9i8f4NP/AMxQe5ey08Qvb8Hp895u8qxZ/GmP1Clnx4/Cgi+owU6F01lGNlUKJUSzolU72w2ttCyyx3t0aei1VcmUGamyu/MUWSvWKVSNZt2+rkF+ZhVRgVyGFADh27bXezb2JkndvZUEbAVSsbgqvHwf+SQY2UFDCe4pp9r6ihYMFSVVGTO4y3e1Z5Pirq9y0Z9r/wAss0mxd9iwvs90Av7Sug1xUge+PgrwtcxdKnJpirRlXiMrETeUVns+HvU/R1E4mXNRAKmEEzt97a9qIUAIgpQbdpQO+6nC5dVSGkB8Vau5Tf8A5Xic7MN/W6qM9+8NSvT4/wDK8b+AP9bpU45/Jb/SomHADW9y1xYLvO/t0LFyUX0qNc2B4WaVsw93sfyU04OigCubbW26FgcLXuS/2/guhduuud4V/wDT/a+CMTy9M/Jrcfu6k2XGrjj1Q+Lpsmeu7m80WX/Xw+tD+Lq4y+mW5KN3Rux3UzqmdDau6/J41yGfOiF8FwrMS7z8nw8RB7Sf3oEd5liLxGPZ0Ln39vyWpll6Q/3WO3P6eT8VrPRZe0sRq7nf/ZVo6edi+jysSKdNwHfwXBzeVp+PHIjjxBq02A9je5Vsnam6B3XCenzpYpiNd67oHmpgzxRvF0g75iuYehA73N3xZcM0SYLdieLpMEctwu90bpbdnFjDd40bvSyhOPL1+th+LLkMzNcz3peizXV+KNUbjq/SYFH6xD18rJelyoft4OrlZcwMlNc8RRtIzX1vuRqlt0Bz0nX+sQ9ViiKelfrx96xWydF34peCMMmf5pI1T5NN5+V+tG70Om9Plf3gfB1ltk3/ADSTtk8etr5yWhtpvlOV5+zQ9j6VG2U5Xn+5UfzbC/zPFL81wut4o0W1x8oSvP8AcmfKMDne7Wqf5uh9bxdM0hC63inqntefKUrzy8EL5Rl+cXhqVZ8nQut4piydCu4vFLVG1ksoyt3qpnyhL88vD3Kr6DC633kz5PhXcXilqja0U/K9bwSedlz3/cqz5Pgf5nimHJw3r5eKOFG1h5qXH9r3WPoZJpuX+tH3ql6DfxkhKS65eCfEbX/SoH7wKXpUL62H95ZzyfXLwTPJReejQ20Xjy97jRSz0I/2ois15OLz/cl6NF6qWhtqPFhUYx5G0+9CxiO8Pisx4EfqoXhxeajQ213O5cLt0+9Jn5nf2rHpijuJWnzCSNsPeAT9yZn54eCx86XW96J5j2h70DbWtDClbfE+1ZLTJc4lYk3OLExVdOlLQ2tYzG582pi+Knjws0d7kZ271DEL/dF9HKs5D/xGGHXbzWvPh+kZgBwieptuhY+SC/SkMz5W+C35+JmsqTh+ydnLay5//pvPgpPCPMRLlW1QCphms6ES7myHR2qBn6/8qrJnglhYFPKkefHrM/kqZlcUkpF4+H2P5KcmsWmLD3Lp/wAn4HROUVCVgae8lykJyExLs7tK6j8n0UgOeCiqpht+8S5/LP1dXjvbvYMwUIBCY3rNPKr7FAihXRsWSEvVDrA+lacCF9CHq+Lrz7O3ZKzJmAV6jCopUqY4nhpbxVwY2dqhIHl87dSGwQzE5oj3VfgwxVU5YIVJXqkUy5hSQn3J6G0GUGrPNBh+dClyZLmAXk0nmos1e+XWhMhmodY7yVnZyopqahHTCDELcqrjep6yiigBQIkwUxTGFxYYObe0xe217W1WKrKxZjPlWFI6mfk6e1PRbbEWDSGO8q8ASCqk6qvFlLKQeMqqIuW1WokOFXzelLR7Zzn6PKkZ1Vea6P8AJg9c1EIzxGPk6w8pwhMIY3qR19i3vyduAZUEAuiUQGs8VHll4qxvZcNn+hRh/wA8fivP5kOPEr2vV8V3HDOOFExhLjB83tXNtmpgKgvbEeGaxHl7qnlOPVmQHCLNaoQKLCO782q1NQLipS8eg80ZVci6MZtz5XRwmDz/ANIuiqU/G4+7ht+KUy+dmqKlM8iV3u71epE7rejnVme/yXM8K3+lZJ/jv5MuhNyoHqu+tc3wqOqPkvDSMcvJkvF8nZ5vg4LIcYBy9L9rea9vlSA5Uexl4LIXcty+G87WL1yVjTGYEa7tjL1/FlqPCzx3VqfamOKjjvxHcgi3jHnKSKJZi53rolZXFgZTo5ndYoMlBFr6tq6/I8rCLIOWIsWXhxOLZoZu1riVr6ulc3kgL/f8VGOfLKz+KuPGStEsCnl2w9VuXU3QgJgouj89CmgQ7g/zLRml/pUMb4KdodylQRx/lQpiT7YvmxRQ8C7DgdkaQyvwhhys+JFDzZm7W2VOwO7No02W8i5k4BQrl0Vncu9K49bYU8w3qlmnjub2r55Vsz0ud7mqKUyeRzsuBAJCRi9vRbpZZ2dnIlyJwSyzlGdiQJWXhxIgQCjO2cZrBZtOvaqry8UQ/wBl6p+S4xGayxOFuyJs3favPZmFfpPEs8vbWTphHCUZwjhUkQEImz0W22PZrdbMKAVGdHNltst0q4cqM1kiV50CaB307hPY7eLMnPRSbqXg1wPmMshcmhgkMFors4O+h3sZtHiucyjK+jzsaAR1UG4WsL6bF7NwMh0zU5zczChMzNqsZ9C8t4RwTHK80BB+0LzVTH9ZU3rLUc+wc4qaX1o3h0Hjqq0q7GlQ9BGYvVEbt3WKSdkvR4Y/WDTbb0sz7UpT1VOES0MpN/y3GAP3YbfvuqsGERVEEK6Oh3bVqV/LLU5BidWVDsxIqo5bJY/So3YPkthnvjdwrKyUVc1MewPktPCdazp4xIw/Z2rA4U+rl+0/gt8BC9u+FlqwuFfqJf2j+CeIy9MnJePubzSy/wCvg/w/i6HJ1Wf7vdany4/Hw/Y+Lq2N9M8d5CiN0LOqQcV3v5P2uS/Z8XXAivQ+AQXJf2G83QUvbrcuPxCxKlsZccRC5SsUsftLbGdDKds7hMVOSJjFeZm8XZcRIypTuUYMqGKPEaG3e+tdlwtP9EF1nFvesfgBL+kcKIJHhhAcTssZ7E8ZvLSb1F6LkOFKx4gQuMEHdmN7LXsUTycLFQvQZXIwR8nCWItJe9czlSUzEchw0utsseLLe2C8uAHdwpFCAVciti8VUMlnQEoQczameH89Cd3ox7yZn5hlSPv8EjtNZ91Jh5gfBI9vYkTkntOydvJKzi6UnfrIWZI+RMwfe9yImv3R6En/ANu1IXQJaVm8mdriZnStTWEm+bEzjc6yNmTM9/BsSAHZIx5yMnQoBiZCQ3O9G+Pqpmf55EALj82oXZEzV/FIkANFzrW2IXHqI2dJsfcjYRFD/FMwqSxMTigAYQoQmO8jJ/tbH6OlKm+QILaFx+74JnGjGKmdkLfd0IPaOi4gOHhUz/dp0Pahf7PxQNoHBM4gp3UbthS0NoIsIFNkgaY4wuchcacKKQL6dDSsPbYy2N+XLnQW83WZEWrlpqgld7iX8WJ1kP8AdJTVRPktvpsO/tXSZTvZUjHzoY6fFczIU+lQaeXoXS5UhHFmqoR3syL2N0bFy3rNvL+lZsyJ0V9GxlA5FRVdU0YjOAXV0W8vKqQmG75rTJlhUkVxwdCeV/WoagYsQKWSfjx7VnWuPtoQnvj2t5rp/wAnx0HPb1QN/US5iDeMQo32vd+hdJ+TuFXNTg84G/qdZeX4urx39nZSkeKdQBubOVbDFF9CrLi6tioyUKFAv4aVPNxYvFliEtK8+ybdPKhyeJBO1kKvuw5/OgVIrOeKYhXFLssU0llGLCMYsALw4awYm09DqbLVY3UTxnCvdJKLBhHvdqzY8vFz4xc6V57X6FLDeKcfNBVTy7EcVcgRYeaiVS57dKvRSMwgjvFYpYEjzgUzQfpQ71LIuh2rnK7lYjUs+LKxZU8Y0roJuWhEYlVURIIUCFvwsPejZMmQiURyCtXiVOOUKFO1U+/Sr0kIGfV2JaOXtVmo1F891lf4Axf09L37pTMP3usbL0Axv7pPoZuRlo/k6Yw4QyvWmoHvNkspNKxvsuELZ05od0oj6+h3XPShZia6q3ctxa/TBC7TMk3vdY0EL/Gws5Uz2Na7WPsfQqwnRZ+4KdiV9VU5aCMU73erkdjCAXzYqcOPmgr+XWmMZZaOcCBCjiYDtVmK2FVXms6YiI3lGXpVeO7a3ntVcS5LeV4svJyUmfpsGIUcHNwB70MmexwLp0Ll+EkyBR8ml/nFq7GsXKzctlYZ0Y8WL0tq0NtbQtCbiHmMngWIY7+TWLXDxcfsZ+e5zTmpL/FIPOrbzXr8m1yHvaG6V42zF6VDoqqH8V69kqIXoUGvFQ2teh4o87O6q09VeFTRR4hV7SrVmKx0fZXRKz2sykUYXBeeDeMwZvFlzuSxU8aZi0RJfdOz3OoclN5rLDHjlarK7kbFP4aveppURLd+bE0LB4+SnkR+K32zdBkiGGYniIRpCSJ2tZnsd7GZ1zE8Nzvs1LekpnNSs8G9Fg5tum81qx55sN2m9460vs0nBZyhZXzsIyGiGT2t0tpWFlZq50udYz/it7IcUBjTh72YJmt7lhz7fTbnMa1ZXW1z0xplr8TtZXMlQ7gxeYBt7tHmq0YKjjKzkh/osYb3I1nS7JfYdXwEfNZLysVeOC0P3OuOymH6RiDVdGGy38jTZyuTsoQLtVo8lrWu9vcsSdhZ2diRaKRzbdmrao8mutKwtQZOhVQInWZaWQoARYGaPCTE3a7Payr5GhV5y+NNHLyurmRnoOHXuRH99iNdKxvbsuC8TNTRBV6+IXgI6F53wphDF4QxqN6M7e912GTIpys1LxSPi+NJttluvv0Llp+JCPLYxcQkbvobQ5WPo0q8tTGRnJvK1kzEKmVGFzYheStcKhD0qNRhzME9HLQNqmjwji5LE6MB69etk+W4VU7GGmkvRgazsBrVl9NPtn5BEPQowHzx0dD2pcI2oyRND/2ws33lJkQKJWY6tNviq/CIzPJ05/BGzuJFEcrktvpsTsDR3LYZ+p7lk5M/WonYHdoWu1ZgNwfx6UsjxEL3PHzWDwr9XL+0fmy3Xwbo9qweFmCV+1q7kp7PP0zMlNx/cybhHdnof8NvN0+TfX7vJpdBwj/Woe9TDbU1m11pGF9Mx3rTM6Tuk6uRBxf4r0jgMHES9z9mO1ebM/kvUOBQXIdzCA+TJyFG3ll740rJP4rSyw1Z7yzT9n4rb6H2xOGJfov2ogt5oPyYQasqTkxuhKu3eTt/dR8NS+iwQ50T4Or35LB4jKUWi8Rw4fm7p+P5Iy9PU8lQvR5L7C4LhNSc1E7V6G1zJ3d8F5zlpxOPE7X6bVt5ayxjCmXVUm/m5ytzL9UVSNlgoDP7KdnoC5iTG32UhQnZMwJhfixSYbnelZ1v7IMzD5p2dJmLn/7pN/Sgt9Dwe7uSfdSb57EnZOKxoWdN8incUqftIUTCJJrE7MmZIqaoOf0bUibr4U7shZA7MwpOk/soSb7yCIvbSJkmZC+6hRO3VTOif7P3kJIBnen3JExpMmJ/tIAX+dKYUVvkhJAO7Vb6Gz2iRe0hdkAzuW7yoXZE28gLdUgjvoWYEbpjIuYqSiNvn4IIL/TYdPL8EZ0qD/qoZ9KVW6LKr/RZPd4sv6nWZEZauUn/AEdk/sNveyyYj041ORwMowelQ/b5V1GVjOXOXij9W7dy5WX9fD9tl1XCxv0dKkO82vuXFn8o6cO8axDiXKyqvW+KqG4fe6eXsQGZ3qyxbPihH+62rPGaSGVxW8mfrQ9bCqLe2r2S/wBah3/FZ1pGnCekx9tvNdf+SyCMWanN0c2N7vdckDwqxq5W81135Kmpmp6/iAfN1z+W/q6fH7dxFlYWbIc7eH52KrnAohwAvEL3rfJXYcPeAKiShSmdjlfESXG6VaO/Ec7Yr8KThFKjMQsQtpbkVZ5TNBE9IqvYOR1NC4qmkrpciRwmhjMVDhpV/JYQMxmipq5VCVNAiFI8tingtCDigGouVK1WMHElS/ZRRKlRvMQJcON9YnnJgJUBxVEsM4hzE7fUzH7GWX01JeZ9IMt2lrWZy0K1BmYB+0s8JY4uCErkLJnEVifGJZaE2zsoSv02GdV0n0ujizPosegbwq+7QqM1FhVaNfSsTKMjMQsBXVUsvQu5NrLOE11tO3Ur3BxvRctye79LgaW/iCsyTiHAgDVvLSkIn6byaYfvsv8A/wDQUZY+hjl7Z2Ux+lZQDmzZf1OowlwAKopXtisTBVZYyh/70/cTqllCYojlRyatlqMZ3RlfSllGLc+CrykAyprC70p2CLHMaBqG1bMGEObvjToWm9M5PtV9Bhc2npQx4WaAfnayOZnYUI6PJZ83Hix445o7uhOS/aaypqUGKFBbr2LByvJFLnI4iEo7s3guofdu7WWfwlC/k3neklo7mXajKSTbhpBv0pBw7fN16ZLXgh0ci8xkv8Xh/NmlejyBUU39jLp8WWo485utN8aniuAwMJauhURicf3qzHKuBzdC3l2xZ0yNAZ0ChkJWs7M94eRu1SygwgjlmIpRIY6ndqXfQ1uhrVFMwuIGY4ukrWsrvNp12PyocmHSlrs2mB3B77VdlSrx1Dp0dKps1+9hot6FNIF5qibPFDAiV4rtjWa7db2qGgIpjCrG9YzOb2M1u3sTARUFip5PGx+xQhFpjiZCJCLtaD6bW2si+hi2pEJeSlcoBTBiRI8tSLuza2dqnZ25LPCxcrlKU46YjhdgwogwtL3ntd7H07NC6KamDmqqSESBs5BZrKYmx2Lpdm08rrL4QTRTEeRijTcoZ2suswtdZ+nX7tS593k6OtOVmJeLWNMIqoupm0vbbZZo2qzkWHmpWNnSESrsbbpa34srwQzimUWVDNxrzBHiEzCFr3jbp02W7G5XsTTkeFJzohL0lJiwwoMR2YHKy2/3la/Y6LaWhzMKBFjxI9MYc+2kGO6526GtfZtUDw87NDCgcZS9hk1mvTb3MyaMYXiuxhJ2rYrGYS2EjtqjkIRRGNFds4VrUiD2aG7dbqLv7VP+JshyElFOIEU5iGRW5twBja1md3tbXY9nvQNACFTSBU2sdj6LeV1q5LeuOUWVDjBaw4zaLBfRYzPod7PPoQ5YjDJSsaaOLm40WHYbZtrBC1mEW7dDomQ4qzxDODGHNcdm3cHr1A73n6dCyYcr9Og8Vm4hMURwfWzWPY2lWsouAQBmLxVANml6XF20t5rNgTRfnGGUUCzltG2ymyzwRctwcdVv5Cl5f0XjQGIOctMDB9L7LLOnYhn5CLn4kU4XGRQaoHe8LWWNa+x9WhbeS3KLk6YmpPMwRgGGfdzawXdnZnYHxfi6ycqF6OcaqYprfOPpe1yZ9DdKeOUuJZY9sLI0rSeUoQ0kIUsz69ruzeDLE4Rl9CnN3iB79LLq8my87NH9ChFGI7YkQIel3Zmep3fkbWuT4VjxE51ZYX2crIpRy+S2+mxOwPJa47vZ27Vk5Hf6VG7B8lsA1zdJTVYk5XBq7Fg8LcEv9v4aFvO/2tP+ywuFrXJWjr+TIh30ycnFx9NCfhE3Hw93i9va6WTm49FwhYc/D3izfxdXGOTIsTMyJ3QM33lpixp3bEvV+CDUAPYLe5l5SzXOrqXrXBZh5nI3RqZV9nF7K731mk/81i0cp+vWeTV9X3rUnKcOCoCXDrv5Mtr8mA0ZLidea8hZYPDl78qPtfBaH5P4pwoEPFTniOzwtSwusk5enquUYlOS7tVNi8/nyrMry6rKOUAiyRDVesXHzJVGS0zu6nFlzKrW3/ZZWJhVib7KiJsC7fimdvm1O6ZmQDM/MT2JCnd7hISTsnZ+qk4GiZkpQGznpwuJiROyZQnZMzdT+6NkzsjbWegv7H+yEuYjd0xP/MjY2Ekzt1EdgJnS2W/4jJNv17yJ/jyJrEzhmb7PehdhRN7I/wBkzVhfFBmQkieu9WSZ2P71iAF25+7qTOyN9aEsaWwF3/m0IHajCjTOkANzOdp+elK2lE74rvQmFAAW7cp8nTVf3RPzOd7kzOgGJlHb97ajso9rlQ1YVQCb3FBG9ZD7VO73N1V5jd7UqNt+df8AR0riqFzbyWaT4lozf+HS/tn5Ms4lGSoihNQY9rLrOE5CeRJM/nUuTG6e9r0Oupy7f4PSt+oh/B1yZz9o6fH6rlniVU4qrdTpr+8CTlXxtAjVY2hrG0NoRP8A+K0qPYiwK5k9/pUNUxwCrciNZjTuqKrFpwiOvv8Aiu1/JRCOLOzgf5Lf1OuLhYx7fiu9/I09OVJ6imnMaX0c5cvnusXX4tXJ2Zy8xLnXCJOBBeOLdWzFg50Cowrno8CL6UUK8P4LhmW3XcdGj5RCLAKBmqqH0HyJ8mkJnTFPsUTS5hUICXSr0tkqKQViOxVbIUlTR+KOvd5VPKFCHjcSfJcsZVQI94VLKSIfnHNGd1Z3KKUJ2HMTse6F0XUEOWAY4gXYt6MByplmhUctkuLMXsO1LmOO00tChQoFRndFlBAn5Uo5CdQ6bOhRzEWLCOJK01aLLU0nkr0qqm6Q6dO3xU0/+L0eWuZ0KSqe0VTmYdUAlaliiwuK5ujT8FYKQIguXdqJdHpyc5BKFA52m3zSyCdWW8njXhnoHdYbLXyhAKEBXbultKxcgAQ8IZG7/wDqEDT9tltMuWka1s08QjlHKlW7OxNnXdUIEHPxCzvKtSPDz+V8rAF4inYn9bp5OX48hopG1PetizekkhKQoQYb1iCeEBlYhVCOuzoWlNtmIFWHQsBoZzRlnS5bOSxLG7KzTHOGZwCrvEToJdosCkSC6VnY2lbkKUGFHv3hHUq87LnC42FxkMnbu0rXlPTLjZ2xza4IVjVasrhEV/Jt/wD6kvJax0iArJy//wDp9+96U7Mz+y67tFnenBS/+KQaV6NIDcHsZedyjfpSHhpGzW+vTsXo8n6ha4uPKLAFfw8litxYnF/CxU4DwvTYfpGczNrVvDZnJh2u1u1WZogou3ht0O7WPZa9mhdWHpz5M6YMKCqmI2cE7kOy5S+t7X8rE0k4V4/7KtOFQfW7FLKQ4tGdzRZu2yuy7bydqL7Eawv1qdiswjC7Sd3R47VnxIpnuiI8jaPl1MFV1PYsbbRAPFV3f3VeNEKv2X70ECIdF/k0KQwIYg50CGsGJq2stF9T9mvSnoocSCLxQ0iR6Sc7Gt5dL7VSzUvvHEEdLWaHZ/DX5qrlKYhQqc0UQisv2szMz8jWbE7xTmskFNBKxs5AiC0SOxu4OztdGxm0Oscuu2uPYpSEAmVeciCL2WMdOhm1LB4SzsIvosuZVV1xLX1O2ptK6PhvlOfmMl5PmvzXL5NglDzUB4ENxGI44jtdtOl+XR4LgDvHWeLzWUu+15dNvJ2USigPpBcYGl9lTcq1oEKVi0zUIyEdobW5dfKuTAqDEhxeS7WI0WdCVn5fJ0vKjFYYcGHButHpZhd7NOl316Usro8O2xBytIQoGEaRCwAe0Wts0u1lq4bhRlg5yP6KBiUuB26NFRcvYy3fyn5TmJrK8GVi5GHIpSsAYbywNTa72va/Q+zosXDRXv1Kce4vKuhyVlvNSsOXi1FGDQzk74dnhp2KeQeEGURmoscokO2+ANaVvJY+iy1cs700kGLydbUjnTkhmM1xdtjxLbGYm1ta3xVWTSMbuu5yBx4TEKVl5inOC8SHAdrCYnu28jdPkqGX4cKFGGThRRKIDuZ6rpM+C1tdiXCKYy5knIOTYUxNZuVn5Z4kGHBjMz0V6GOzTr06Vz0pFimBXcIvpa2xm5dCjFeV+mzCmygHEOTzmcoaC5Q3sdme22zld1znCd7mUK6qhgWcmp2tZbsllWSybm52LJDMRBpOHnHfN1Ntdm0vYuey2cWLkuajxbxRYDm76dbkyuXadRzeRmP0qN9mzwWzBroLt0rIyQX0qN2DZ4MtaEVwu7zSqseiFsWK6sPhZ6iXp5S7dTLdHB4rF4W+ol7w6y8mRj7LK9MnJ3r/AATZfH6VD9j4ulk1+PG4WzkT8IP1qH7HxVxjkyHTJ7MSZ1piypN8WXrnBn1a8jhNUYh0t5r1vg5gLvVEmnn48qFXN8Nz8VNP+vVdnP55FrfSXG8M3+lQewvNdDwWlf0JI5oLxsT+JOue4afrsEOo7+9d7wWlv0Xkkaf+mB/HT8UeOdllUMzDiy9QHvLGjOd5djwmggAVb1i42OQ/a9yrKaKelGM1agKgd1TkVxQOSlFqN7iEG66ez/exJkFsn/C1EzpnJOzoBE3kkyROB0pPSg7INmTWX/ZSf5dOg5IbHj3Un/2RM4IW/lJ1JmetB9kkYsk6BoNiTtcT+2aa1B6DvoWZGbX0zMaDC/OStFJ3+yhdqEJJ/ihahOlfQCdj56F33U5Pu9CF2uVBuoPRnbe53uQl7OxOOtIvbQYX+e1KzrpO1CF0An9tC7/d8nSNvu6E1nzyoBnH5tTO3M3kTuZ/OxBZ+KC0Z/8Ax0qtG/BWCHrqrHwEnRPbfi3slwf4j+8WWe7H7SusVWRIf8QezSCqRPu6FGS4gYb49vguiy2X/LUHquy5xvta10eVaj4NQy7Fy5/KOjD41zjMdAkfdsSZ6MCUQyKmtJ3/AJlpUY1KxrW4OzQQo8SEcKXiDHB2LONpaxn1d/kseyv4q9JXpqHiIbdGyxmUVeK9Ae+u8/JB/imUBvVZh/6lwsK/gXd/kaL9Lz299Ge377Lk8/xrq8XyelZC9IMyhRbw62/BazyIRY+dOFTsT8GJbOxyi03RbXqZdHk2DCjx80eJeVllq9PQxnXbDh5LuFxQ3tT2K1K5PogYPBta3505WSCm6RDsVDJ8aaOPWcLi/JZ5Z1eMiCDkyEN6i8ooeTYXpRRThFUOpdDDmJIDv4uz8FfgNKzUAjl6RLa+1TPJ/SyxjmpbJ0CLAKLFhVFbYCKLL5qCWaClaUnLTHpRAIlTtVjLcOFClc1TeLoRy2J05UJeEd8oQ9NrKV5Qzp9HhDDhj3W9C2IcADydu1aFKElMQqQEahOxPmNbYM1AAzEjhUkO3lsVuVkwmArw0tqfatGfliCAQRQvWWpsnyv0UaLxaUrmUxc5lPJ5xQKFRVp06FgRpAZLKmS7lJFPQNPLeZehwoghNZooVX4rmeG0D0fLeRSounlCDo2YxV+PK3KQWSSuNyXDOLwhywG8M1G/rdakCVi11xYWF7e1RcExH/jLhAHNmo39brp45wggUUcYtvJlrKxOM3I53LcMI8rmqqenpWXGlTlc3C3iXQ5QlvSAviQ1e5UZiHcGXMaog2sx+SWOdicp2w5mBSBCZlUTaOjpUMlLmQUnUQrfoph0TA3h2ss8mikYhLwqRta1+9XzTY4ir1ff5rJ4R/8A6fTVT6WWnuZasVjowYX/ABWXwger82jR/wBWWjuZewwynTiJV/0vB7l6TLQ/oomNNNmpeZwG/S8OjoXp0oPED2MrxvbnsmqThTSedhl0MWlvFW6KgxQ4eja9jLPdr/er0VuIXTjlHNlGJNkR8UHTyWpsnlFwGZCNttFr2W8vammxvkiyf9m7p09qnLLsp6a8P2ditQ2uYKVVhlhNXGiAX2lUpWihnSCmdzukUWrQ9jOTu7M2pVz/ALqQiuD7DrRLDyiZnHvqxkuYmgydOSoxSGCdMQw2OTW2Oq2Ub59ZHkxrkx/D+KjKSnLYn4a5Rmp2BkuSixfo8rKi0ELLGFy1v0vq0rkza/cpJbfCQ648Pm5kG9ywTYFnw16abuXsQsW4a6XJEWYPJcmGdKqBMlm3e16WezV36VzMMb66TIn6lB/9y/kynW/YnSlwqn5qf4Qzk7OxSjRjjPaTvbbZobu6Fjm6uZTf6dMFiqiF5uqRlQlMYvezWbq1clFH/N01LhFLN1hEoZ9Dkzu1qyWdbOQfUTW7xY/1MjW0y/xd4UT8xPx5OFFIhhysqEGC1ruwi2l9fS9qHI8/Fl5WYlxzcTQ5s7gzuOtnUOW/10vYBvcyrSBX438N1Fx+lbrVy/EkCyDk8IQkU8RnEjHqHNvZQNlmtrH28izcrCAcHolGL0b/AMkE4QjAk/4f/k6fLh/8tRv4Df1sjWly77c5kj9djdgcmjQy1ITnxnWtsWPkj9djdgcvIy24L3xr6UqcIN4eh/gsPhd6iX7T+C3nYfc6wuFvqJXd0l5MjEsvTIyXdjD1mFFwjb6VD/h/FNktuM52hvCxLhE/0qHzc38VcZX0yIjIUROhda4sr7HK+vh+2Pmy9XyE9wt3WvKpD9ag/wAQfNl6pkXB4pknnPWEqpe3SrM16y6qZvi+dC1S43he/wClBv8A7P4uvXuCsKmVyeFA3JKF/Sy8c4XFXlT/AONl7VweCkIPUgQ2/lZV4p2WUUOF/wCK4mZ+8u24XY91cRN4C7U8/ZSainEIKy7OhQOpIr393VtURN7PcyhlTPX7KViTv+CTIMD1p0zvvpNzuhAFanJM278UXtpggwImupn3aE9vz0pKxh2ZNYk32k73AUrM+NC7omb56UD/ANSAd29no1JMhZv5XTvuoAS+WQk32i7URUILUADv9r4JsVXNQO5oHdUm5aSu6dlGD4kVqBKT/wB0zsk7e10JGpUAiQ204Ex1183YhZUBfPcmYvu9KZ3v9yYuopRBPTRTXtQve6qQbyd0LNb1Uz1ovaQWoKBd+r71XmWrDErDqvEwElVSNqWp/MgjXvg+rZYSqGrUm/6BL2wfp2qqppxXdl0c2VXBce5c6TLoJh6+C5dy5/JO46MPVc2/to4ZIo3o+cH0eFGEaBZ6zZ3c9r6NiQqqiTSZnPqq5IDx8O9e/s6ph1/FXMnP9KHt+CirxXgY16F+QWEEXhLPQouEpYv62Xn4vf7/AIr0X8gTf80T3/tjfT7bLl/0fCuvw/J7iMaVk5L0eVHFrtbTarOSIgBHKKVI6FVOCF0gvVa7FbzEIYAhVeJ2s+WXj13SpJPJEWOcSaj1XnezSp5mmSgDLwrxFrfWtKFVKwKcVQaOjQsnJhQimiCapvaGtWfur30iKAFcEqxva2V+RiehzQ3hGCetNNZPjlNDmgu7H2MygnYJwjEZghIi1Papo266QGXG+IDe1PoWVwph8eNwSGzS6i4PRaZrNR4t0VrZTaViwCAzEqWexTJor7czDhGADFCLdJ9S2QyjKhKiJCWcssTZGkZeLKkUULwnoV2flJc4FVA3OjSnlRHNRXmpqOQiBXnsbsWpknJ5S8As6d7kWlAgS8WHDiwrtLN0K2cGsLpYUt76Fuqw4+SjrGYExuvb2LjvyjmJZRyGAHeCegu9nQbLrMuZROXAoQVDstXn/CozKdyTFi709C0/bZdHhmrE5W2MTgb/AOueEnVmY2n/AOR13ECDJTVNRUkOK1ta478nEtn/AMo3CSFRimYrfzuu8yrJhLnRCpq6Navy/OjD4w03k25gh0i2hlzseWvxKh92pdBk+LcI4pld1MX91PHgwJqVrCmpZy6GnDxBMjvhdHX2KKZjVXZeFTpa110sfJtccQpp0eKzp3JhysfOwgpHRarmRWPITwdVZWXCv5L/APdP5MtSJVQNR9iycu+sybhq9KfyZe7HLlenDyBfpeDh1/Fely2AQ7F5jKFTluD2/FelShcQKvGOW0z4y7VYiFcVd8aljeoHsW2Mu2NZcyN/dvM7oJN7/elMlf77EEm/H96rX7I22ge4rMIrg7yqC33VYDAr9CwdtdSmfAPsOoHc1MRUAPsOqhaYM619WMlPxE1/DVSfozisZF9ROfw1NNUy69UceqDeSxDfqLWyyNJjVvAzrHiP/NpU1WI4B9S8ulyF/h0H/wBy/ky5mE5fZXV5GgxRyXK3bxx3cW2uOhrVBsKfbj4hDTjLzVA36iuTYmEaIJ3SE3tZ9evUqjvf7lO+1QAtfwdK2sg/9V1oLf1Msdm/mWrkRiP0r+G39TWMj2SbLFPpsS7yWaehlVlRvxKPqy8lPlVzCdKoMTM/izJSAVRC/hlb4KftSOfaiBJhvZlvN0GWy/5ejBTe9GH+tlNli4EqN31Lau11WynWeRI3/tm9xsiqxYWSm+mxOwP6WW0D0mN1Y+SH+mxt7QHk34LYZ74qLVk1Cw+F+CXHpPyZbrNiuXtPmsPhedIS9zaVngyIWU6Y2TWrj9wvr12JcIn+lQf4fxTZNE6xDob4osvvx8P+H8VpGWXpkOhRE4oXWmLGpZH9al/4g+bL1fIvq15TIfr0v/EHD2svVckPxd9XPZFNPfuKrEbi7/Y3IrM1jLtVU+YtKlxHCp68rl2Cy9qyNEvl1QBvBmXinCN68rl2ivX8iRqjjXh2eTKvHZDsV+FpX7nIuNmqixbq6nhTErjrlph/NF9os6UYn3lG73+qpIqjJ1LKhJy5vYnbAkLJreog8bDP974JOydnJCyAJut+CJ2+0htMPdoRj/dBySkBc9G+NA78zCit+CFw7fza0iv81OPwTOyDM6GzFRyp3QvTvqQFy/BO5End6UzuKCoDdDb/AEp0JMg0US5T1tv+6jUhEom1KojKiBTA5+z8VCN2kN0lKBAlSxp3fn7qCL8v3IyLD2qOKVwkmkQO9/nCk7pNe8Ewsapnbuk7JJO+7hLQk7XFJmZO1XNQuk7e0nRyO6H2CTuhsUw5QuoIuAlObXFXj3Kh96rL0eN7a+Tn/QpfZfssJ1C/2VJkr/BInn9plG29zeVRWiGItpm/5eiLFdbcH/09G+bFz5+2/j9Vz7KVi+8ompRhe6qdTE43fBXcnlRHh9vwVGH/AGVzJ7Dnh3tPwUVcasJh+e1en/8A07SvpHCvKAji9EJ2f7Yry+XXqf8A9PEWLL8K56LCL/pC8KxXF/pv612+HW49hmIExJGQEJdGla2SZAKBjxeMLWzW6leEQn5LO0CReLrLKamMmniu8mxePcrXbMW3Gn5WuHLxYVIltVbLeT5eFA9KhXdViwY84U1OwyLlaxtS6CFAOLxUWohJm7ktfY/4ohlKYzFwrotZb/dQ5OhnOTo+kRSpHS7uShjy5wI8SAQkPJ0reyJkkIUCuYxE3mn0GjKymS8AmJF2qR5OFduYdq5qbihKzRDCPvXT5FmSiyUM4tSjLoaW4EI4V0IQiOhVcukfoVMviJ7LPnYqvCHKsWF9Fges5eRc7Dn5yEeIiIn7UpNjWu2tkybiwjGVmApEnWzHjQpWIR14m1LDzsDMDnwIoxYOhbAQBoEzxWb2lPiVrnMp1zRkVFWnVSuR4fQfR5XI8XCRZQhN/My9FmBCVqi07eReb/lHm/SvzSA4fzjCsb7TLXx39pDs/Wq35MgH/wDubwi/93Ea37br0WayecXKEQzAqdjvsXl3AKYOFw/4RGF0vS4v9br1iQyqE6AwipznKr8++VRh6jBy/IhApqOki5OhlgvMRZc+KquvqXcZRyQc5GztWHlWbEyZAlY9+kqdNizmXRq0nNxfRSizsKnk2O6yMozEeap/Zwx2bVtRB9IqmooCIjawB2bVhTQxTjieIbdXQyePsV4gbXB+bFj5db/Df/cnp7mWux3MO87LGy8/H5N/jno7mX0UcOV6cPKv+lIPb8XXp8o3ED2MvNJRv0pBu7fi69OkXHMDWGzlWuOnJlUZPx6mivc5uhO0aBX6r3KaJFhUeqW+Mn0yrnZt/wAU8g9+/eWpFm8mhjlatj3GTy03k4z4qTEe5mTuPe0iCggG4QxBttN3uu2xrNjqeG6sQo8rRVmKUYRoH1SdxVtEwRS3LuxXTg0Q4YlSVcNrNTuzu+rRtQ+kQgwiQ/PSonjX6qSu6tSOPQ3GRliSmoU0UIoESHEHTQ7PqdlbydAl5PJ0wE1CjZ6PDGzTSw6dOvW7tqVmay1FC4VVOrF0dPes8p4JgCqCIRC/Lbq1a1GUyVLjEXCDJMwclLzsrVOQyBwdoNrnDJtbOOvv1Lj3qro3u9dbMZciwKTAIg022Oz2Pp16lj/nUPSijlCqIntd7Gd3ezXpUap2z6QScpFjnhLVr0rtZaBAhBk0YUxEIoTO8TQ9x2e34aFzQZdhF+yiXtehlcgZRpCsAKHtsaxZ5LxkXOGXB2chR/zpJhMZQk5pzcI7M1bkz3mIRtcXbpsXFxXPOc3xXalwsnxpoixIdOCg6bLWsd9HQpYEt+dPpEWXGMR2WubM7vY2hRymM7q5hyvTiYTGZiAjURbG0u66LJMnFl5GNLmAjEmKQd3N2oFnts0dNi6CWybFE6/Rx6LAZtWzQrcxLRYsCj0WkarXZRfNj/WmPgy/jDy5kiaiysnPgIxqmeFZBiOZi4voY23Xps06nVHJUuYHGGKJZyhxZrHtZ9GtdfIBOSvqgKHoezotZ+RSzkSdmgghFCoQ0aWa17X02vrfvUfnx/qvw5OM4SZNmIASsX0eJmSgtQZtYz2PY/g6yso3ckTAc2W09F5l6OcGYII0uZlmY7s7ha1NrW6e3S/ivP8AhPBGX/OUuF0Qhu38zcivHy45XUTl4rj3XOZKAfTY1HID+5bAvVudCx8kX52N7AbehbLMPPLVpp2unl0UhhbdqxM6weGBVwJXd0k3fYy6EwDi+9vcud4Vtcl/bP4J4+yynTKybRWPY3mny8/Hw/4fxdR5Obj+d8upcutx8P8Ah/FascvTHNAzKQ1G7rTH0wWcl/4jL/xB816pkl7m7t0ryvJf+Iy/8YfNepZLwJy9gMxj92tVj3h7+xTRyC9Qq5l8GWtDjOErfpeJc5vky9HyWR5+JiHV5LzjhL/jZXOb5Mu+kpgK/a/ss+9nUmXjqO8awJl1s5ZLeWJNPcV2s7VOKome/jRm/Gc3Z2qIvnaqjK+z2Jx3kNuFO/tpCQnp91vemN0rfZSfeT2CJ+onemhJm/ukCRQYNiRMX4IWfEnBvxQ1gndMSdm+0k78/uQYXoTPguJE3zoTO/2VIOozcUbt1PehJ6LyAB6QQPR+HwROhfr9rOqCI6VG/wDUpYnP+bFE6cRYcaaFKDqMVJbR1lNOYisoQRUVtxDGdKRSs1d1Mz89E9fMQsJ/FlTI9m73pWJnZO13m9liFF+CF2Ti38yZkHo1vM7Eze2ndriF1I1Qk6gitcJTk/PUEfAnfQntq5M/wWJ2/wDkyhNlNkt/0RE+d5lEY/e1qMvTVGRXCG7ednt02tZrZbMAv+Xow9CxXWvL/wCCRuxc+ftt471WI3XRsX4MosalfNblVOjXZbbt1bE0xKH3tHZpV+WgRYRy8WKBCMXTDfRpbl0LPFWpL18PFr+e5TV4+2xBdem//T84f8UTgXr0oX9QrzGE9OBekfkBf/mucuf9EXvIVxf6vjXb4fb3/g1EomokvVxetTcKYUvmIZ71ratrKXIUsEvBzu8Wu1NOTUrHPNRaSIXurxL7ehPTOgSZzs1B9HhUiDM7kuqI80AgdJENlr9iyMkzowo5CY3S1dyvzcSFMb9OnWqTrtDlSalSOHUIlEt5FqSsQYsC4dI2alyGXHEY8MYR4cS35EYRyUOirt7kWSQRSyhIelTXFU69K6aWh5qBDAAwszKvACVlTwYtqmixIQhXVEpH3qMrsrWHl+Siwo8SdAhpsWdkiHFimNcKqHbbb/utCYOLlGPvDLg+HlTBNei0jChXRex0RSrFc5jLYhTTS7MzLqWgEFN9YRPCz4x5X1mt2dTHlgItMIjzca3U6rJOmllNoXosTO3rj968s4UShGeRyoqqypC16LLSblXfhHrjlnyu2aLdTrg+FPCMsk8KMkyoU5uOdjcQEVxK1rCarRan45ZlNQX1dsD8nLwprh/wivVVTMV7Leu69Fk5CPLzRZrEPkvO8iflKi5Z4UeiyWS5WREo2bOJ6LAYisd7Xugz6e3xXqEllWXM/R8MQlr5beXc0nx/Ffix4oSRGZ3qda5zKEYIRwTqKIRvp7ORdDOy/pEqV+7s2rmJSGMXKgwi3dXispIaWbjnFD6Pd6FlFEjwqoRQsesnWzlGRKFHzsv7tSycozUxFMYVG9pV4/8ABXg7V7nW2LJy6/0rJ9z9sfjYy1HbCYny+9ZWWW4/J5V4Yxtp1am5V9A4spNOLkxP86QfH3voXpMu3ED2LzaT/wAXg/ZXpAFcHe0MtcJtyZ6hqjrVmIVIDfVR3KvArZtUHdtXVMdMOW2ROnfrHttQZOvx6yRz7HvGPd/ZRyGNFJvgPEJ4XWTAXEIYbo0pZdvuoXLydJyue0hd7ncqiWTPuaggFcUmUHUMs44L2HZ5KclIsojWsWLXXzhW5lBrlALGjXTrxEsaPtHBc673KtkWDMLHh0me8K2YTcQsfI6PEgYQOOIXsTL0fgxL0yPcy4KTh52ahj0r0/IsGiSFcX+jL6dn+fHvacQROGJWBDmomZcly6dcnamwc+rsQZtXHZKi4p30riqFDoXmHDp6J3LHsP5svVYrfZXlfDv/ABTLHsPi7RXR/jv7Vz/6Z+rlskD9KjbvFh5La3Bw3tDLFyMX02Yu1XB8lsM+6Y3uVd+Tjx9E9ddw/n5sWBwr9RL9p+TLeJqMN6pYXC1rkvzrT8mTx9ll6Y+Tipjw+z4o+EP61D/h/F1Fk5+PG5UO21ulSZfeqaH+Hobvdasb6ZJoURoVpj6YXpYyY36Rlf4w+bL07Jz3PFeY5M/xGX/jD5r07JuAu/tTnskcYqYheCrv/MOvs5VNMEKrH8FrQ5PhM/6bidg+TLsZKLx492jwXFcJz/S8TsHyXS5OjXBq6Pgs4WTUyxEwrEmPuktGdiV4y9yyoz801ozqJnQO2LrafDYnf7qEkICONO1aYnTiyDnsxVnzUQqMsY96JBU7XE7Mm9tOKBIe6CL2EzfPanf20NMZ0JkyZ3/unF1Jk7dbpTOXtf3T/wD3IW+elAM6B/Nkb+2o3L7tvggE730JMnsQu+LsVBFEdRs6Myr3EDFfLqsi3pNuhj974KRmv9yjh/eRvcUqgtwUJDzkTECGI/3UFVdxQt10RY0zECpmZnJLrJ21JO1F1CiJhQu/2kT/AGfnYhcb5ePYhc9GZDb1k7/FNYlobMbFzNirxMBKy5KtFfF1kUb7amSv8LifO0UJde6iyU36Iid/9TIIjVH7KV9LAbVLVhXciRg6FlN89i0oT/oeNzrHXNn7a+P1WINW8jBz5iid1YgAcWqim4Dk9ps2htdlqChwVyQfj4e9pVIOsrskVEeH2pX0vD21oa9O/wDp4L/nKYqpL6I/mK8whXqudavQ/wAhkKKfCWeiwoojEgSttG0rSa3VyLi/0/Guzw/KPonK05moAjCAhq28izGlYpGMwZiI2M+tTZMjwsohRF9ZTq2Kd5f0KJWd6HtF9i8fWnfs8yQGA5oxut4oZafzVQzRjssWhLQ5OYvQgXP5cgkU6WaG6OpIX0vFKelGRndGy47rockBmJIYR4lhtP8Ao+SxqIc4OizsUcvlOdmo4hXi1KcpacdVnL9VN0OVRzMzCmpUgEtqjesZXjYo1WKGDL/QuKpLTa9iQsWTihLwBDNXrNm1QlmjgDXdq8VIMGmkq8Laav7rFncr8fQIVCL2f3T4pl0laBVNDmsI6dGhKchBFjiea7+xSZMnIXpVRmN9vBT5RjnezQ3diP8Ahq4SsxMcVWQ0+S8y/KbAGBw8yDC/zAf3svQZbL1IRIUUSGJsXm3DuJFi8NcixYtREUYNfatvBLziM7+tcb+TCH/zrD/90/fpde+zsjCAM+J0xNbcu1eCfk2MB4awav3n4uveRnpWYmogxzEadTbFp/p+SfF8Yry2W48IBCKOcGx+VVGylKxcqQYoAUOp7HThFhDOxAIRKHVoWflIoQzVyFTS+1c81V6038r5UGEeal/nQsqQMZiORRbujw0LRgycI5LPkJRCJvcsWbY5U7t0bbFeOhXhLlXTQsvLx35Pqxz8mWiL4Vm5brI5H+Mfky+gcGV6cZKuf5xgn2ea9FlzAoA9y86l3/SkPtbzdekSjhmBHdsZdPhji8t7GOMaehWox3MPmoGeFz6fBRxY4c9dNZRnzj4u9BJONaKaNDLEsrezabR9xSwjVO32e1Syxez4Kg0CfexEXu/ugcrhITK4Kjcg/wBkBSyi6glX+0JKXKKglnq5opZAM+yyI7X1qzyyIyxtBQsf9lrQC4jCscHwrVD1CwzdPjaXB2FnZ1elSd2BDXB8EAv1/wB13UCJh5q87z39npeCdLzOnczrq3lCEROx4lz303ntKO8SL8FCEROUS5dUSrRxHKheU8P2/SOVuz4ivUziry3h65/nHK1PJp8RXV/k+Tn/ANPxcpkpz9KjewPktZnub2y1Y+R4n02NVyD5MtgCpgc7S7L0a4cTmVy/0cnisHhW/ES/2/gt7fEun3Ln+FrV5nm2l2abET2WXpmZOcq8PL5Mjy36+Hd/Z/F1FI3Y/h72U2XMcPD6tvN1rtjayIiCxG7qN3WmPphfa1kv/EZf+IPmvScmlcXmuTv8Rl/4g+a9Iya9xVPYhph8XaqxviU0w18lXP2vPwVE5HhW/wClC9gfJbmTC4gexvJlicKW/SnO4sfJa+TIgZiHh1DYlE1px1mxnxF3K/MRioxLPjErRlULshdE704t5DahBWombnXtGhCzpwdByhJvnpSZ0jKtJkEL7o/FkLMpHhqOIxUIB2dSMorbiZnQqZaiWvfTs/n7lXbrqUDSsVy2ld0LFz7pJ0L7yQ2CqhAzj95E71H7KH+VUZM6A2+9aj53WUZ/06kqAxH51PdyqNiUjv8AZ+KYnLqppuJM2FET/LIW5vyyd3UnLoupuoDwX+5G/toTvgno9onxkmf4Jyb+6VoGmypEn+0mbAmtT2IG1OLfeSd7m6laoamJwQsyN3BRuPmqSRX1BFa4XuU7tz1Xi7yVE9tbJDfoSIfziZQE9+qnFboVnJH+AxOszf1KF3HGpq0TstOF/hEbsWY60YX+FxPZdc+U7b+P1WG7qT+ZRO1Z1eSIGTqUwPz1ckW4+H28qps+HsVyQe+NFOvUlZ0rGtQP5rV6L/8AT+R/8Xz3NKVJnb7QrzqGV+586V6L+QJv+aJwt70UuneZcX+m/rXb4flHuEnNQpOaKKEKro5PBbUnMhlSAVIXuR1zwP6QBAV2nbqdanBZyHOYiHlXkV3QUrHOVms1u2szp8tw4vpQnCCkbNaqZVjiGUROq6Ls+haEfKUKdDNSt4tb27FHpU/ihJSgTFRxTIqdiATzB8VVUKsyozGfIA+0r0GVCXvnCEktnpWaPOzkCigip5FNJTUxIGOdAhhlrZ7U8hNBCnSpPNifI21R5bmBz4wjIiLs0Ja7K+hZXyqcwYy8CoRLXs7kM1LQgkoYjeia3VYTG7cFTDMn86Vey0UAZfMDUdMQVuwnpkhrvaNPgsmNLys/HGqKMMhxdKiDKWajlAqqghqt2qacVcqyglHGLCu6bX0LiuHzAHCvINP1w+a9Kl56AZ3wGkdDatC87/KbR/xlkE4WEow9mtlt4fnE5/GvPeADf88w6f3n4uvbp3JRHHqhVXl4dwCih/xzBMv3l/N19ARMswhMhow6nWn+r5I8Po0tk+uPD5w6+mxKflZWLHzVHfyKGSypHixyMaR6qN5kzmqD3ta5dN6oRJ6LITQytQxIJP4WqtlGGUXKInFMadnatOfyQBnnR3uVV5eRhXosUsLaFeNZ2bfO8Irn21m5YLj5HdHPF5MrokOCrFpWflNwKPI3x9cTs3RYvoXBl6cg5UZRh0Yh/F12ktNFmB7Fw5N9NGno+K6uWcsxjFdPh9OHy+115jr+9JoqqVHRTWVIu7s1mjTrf3JORrpZLDnUacHUAMdYqVqj3VjfYGcWhW5OLfWc0OKrUox76tTVc68JqEYlJoXiDQoWK/36+hABNmoJer8EU4V/F5KKAXPw7bEsjhph6ofWWZEca1fnSWZGPneCwvdVPZxxrRh4BWXCLD1lpShBWI7qxzb+N2PBCHQFRLqIUVc1kSIISo3xFaYTQc5ef5MeWT0vHdYtxouFO8RZcOaHn/zInmQP9qsrg05NQioukHc+tM8VUCmx59Xa+lC82HPFR+NXJaixF5nw1f6blbe0fEV3kSZHnivPeGV+ayoXOC1u5xXV/mx1k5v9F3i57JDfTYnYPktoCuFRut71i5JuTsTsHyWw73Kuc+nwXZXJDxRCgSu4mWDwt/Y+27e5lvm1wt7k/BYPC5rkE94ifyZGPsZemLIevG9sUmXPXQ/4bebqOSHjxo5Gt8UeW24+H/D+LrZhl6ZcRRuiNkyvH0xvtJJv9Kg/xB816RIlc+dC80l34+H7Y+bL0eSL/fSqnsxzD31Xd8V0fnapZlr/ADvwVcn/AJdHdyq0uV4Uf4j9gVLkyNcGmrUo+FDfTf8A42+KDJeAbyU9oy9N0zuCoDIU9X2kDv1lbIz/AHUxXKfenZkJvWiAycXQ/LpO6AJ2wpxQOnFjA0FFsHuIY5XFE0Xr/FCcSreveaFmZ04so3froxei/wCCEjYRQsVPNLkTiaiLGhWN0lY0JkonNM5/3QrcSVJM6BnSd/5dnKgcoJmQuPzyJmNM5oFyhEPMUb47pbqMyQOiJ2Jv5U5ud254IBudZJnxX0WHMjsWJAT+yXQnJkL/AN+VBbKy/wCz0oWTu1/q9iZ3Qk7Y+5CTXy/FM/z2JO3PQrE7PhTOk736MXS6a32fBSszMmNvvJWfa7k33vBBWk7qvHYfxU5tc3RUEVridKNnJzU5E9qn+p1Xcr/wVuSb9A/c83VQ36veprSAd6vJXHL9FxOx1Sb50q0b/ossOrYsM/bbC9MpmRM9PtIG9pEyEJQdWpBuPh9qqQ3JWpBuPh9qL6Vh7bUJekfkDL/mieIQqIZQv6h5V5qvSvyBuf8AxRPCA4pV+68OlcH+n413eGfs9fZ481HpAL23RYt+QIJD6ORjnCa1BAlIErTMFHpItbrPyxNysWVztRZ4XdhbVoXke69DUkZk9MhHnYna6t5OmJeVgEQ1Zzk+CzZGDfzpGO2zoVqKJxZUiEKadey1OzoonbKM1QUWFhq8FabKhxYA1VVW6X02Kbg/IickJkOJ9TrZlJGXCqEcKHT2KehpmQodcApreGx2VbLkyBR5eKPM09q0Moy4CBEF2HyMsqFAqpAu6pEOglJsZg81HKkifQtKZjSslALeiWaGWSEp+lBE8OsX6FDHAPTSrO6L+5FxTL0kglFimUwZkIk+pleyhMwMwIBApKzHtVOMcIgHNXejYpZrBBw7LU9FschLxZindEveuY/KYwwOFeQQ3hjD5su1kRzs1BpAhhhZbYuH/K2Yf8ZZBpMfWD5stfD84M/hXlvAszLhrDoL/qX83Xu00AhAo3iXgnAZq+GsE/8Aufi695GDFmJq9hHYtf8AXP2R/n+K5kkAlz50QtamyhE9Hjw4o7utUI856LNCdPQnynlICAaA2avguXTZqQsqhHMYVBUkocrzkrA4r9oXIoMmTARcQ0kKrZaOAIZ0h4wnbxRjj2LOnzyD3xw1WOs3Kv61Jh1y07NStwirw3SHRp7FRykX0qT9svJfQ6eZXMQB/SMMTvYbF2sCANA9jLiGchnRLoZdIM2dArp8PUcnl+TbeDAupGMv1VhHOGgabMlvyZtOZcQvilAmBD8eVZmeqDrDrQxIizt72cjcOdhUJ4U4B4Fyxxz+0OtWsnx+eiZix0RxaQ9pRVf/ANSqDFFCx3yVck7NNGo5eJzrvyyjjEgAlnldmszh/Oi11mx3VmM6pRfm3lUWtMUsJ74rYCHQGdWJAbjxvLp4Q/Qu5YeRthFZspTEvgw8210z5Zj10fF1XjwzLqqsY0H3JTDGw7nlGxAyzHOnFd6XRRctzAn1u1ZcAaMB1JooX0fjxP8AJl/W9J5XmIvVQzeVZiFvrKlouawXUMzFOLiUzxTfpf5cte1/89x8fxdVcrxM/JRop3SOA7/zMqzvf51TMpMoMf5rL+A/9TLSYY43cTMrlO2Rk1/psT2B8mW5BfiO9YOSKjyjMewPkt2A9whu6+9TkeJW8QXv7dCwuFj8RL/a8mW4zAMAuszrC4VPxEvzr3kyMfYz9MjJzcf3cqly/wDrUP8Ah/F1Dk+rPjSd7R0I8vP9Kh/w281rGNnTLiKN3UhOo3WmPphfZ4d0x9pl6NJuvOF6HJPcG4OzyZV9iLEy4V41Ud/5fJWJmmv3qvFL5ZWTm+FX66PWhtq71UyU6u8K/Xwzu+r+KoZOfydE9pvpsQ74EidBCwc1E/3uXoVMyTO/zYmdMyEib+lM7pWpmIDQCdzSZzTW3+501o/LoBM6XWTM6Z39rEgHbGnTM3z/ALpN/MjZbEzoWfnYUndM2pBnd6typD/Une7v1IbU9DRx9X3prUz1/Pmk9H2filZVHYr9CTprer/ZM7/a2ILicnQdbmp8OBM7okGtE7185K1J/wC6FlZHQsW6gsTi/UU6UK2v7KG0Ureqk6NAz/BM5f7JWpf1JCHZ/s0+9BYPMJO5AkT3EHoifr9P9kmSZknfqCggO/8AdQTD4u1TqCYwKacbUF/0QNdW72anVU6txWqf0RD7R8nVS4H/APUhYDVmN/h3WsVW3jPcp49XoV4qtXcufPutsfTOZk4Jnff3dSTOgkwqzk4uPh9qpg6uZO9fD7dm1F9Hj7bAHXEwr0r8gUT/AJonrtX0R/6mXmdZr0T8gb/8y5Qxfqr995lw/wCn413eH5PY8o5QI5UgLd0WLPaHMTQDQNWxDMRCAyru3tTreyRRCkhwiRPrXk3p3TtTk8mxwAvdpWpkuEUWBSQEJDofpVqGWE8NOtNlXKMKVgFRiLVZ5qe6q6xVso5SOSpl5WkSSydwhIjEI8K6Wt20LDgtnaij1EJP3qeehQhkhOVq6ej+6fFO66ibEY8Ar9Oi1lkwpiKcAoWavDqdkuDs6RQCgRfWbKuR1ZyjDiwoH0cryW9dL1vtRlpsgMhjgWc1to/FVDqjzRFT/spZgZrMVxQq0a+RVpGHMTUfNQvHYnJtnlfpbloOdvANWxRz8TNAMKvjO3UrE80XJcCneLbbYsuBCz8Motd7Ti2ok0NNSUyzFlwGEIiVOjpXE/lGj5/hLkU97ON5su4yfICAVRTG9qtXDflAo/4oyOI0055tPetPD84M/hXAcA//AFrBq/efivouPBhBAzoxbwtp0r5w4Hf+rB/j6+917ScGPgEiIS7Vt/rn7I8Hx6VYsycXKN88L6ORW8nNCjzpV3hHYqszLHKnWRXiZWMnMcuedMLutc/Wmv20nY4U7xELi9qpcJ34gS6W81qtM50K4V2rRasvLsCPFgCeKmy3xRPYyfPcNw81SnS+lSvtv5K7aHWqsf4qhOt9Kle0vLoXvPMc1Fbj/ZZvNaQncHsWVHcs/wA3Qyvs9zuW2F6YeSdpCIOcmaJ7RKKjm+aZnWsrJegFcTxjo6yry5heRR8GNFyhqhniVmUKky7VULHgq+ehTwCUDTQCMk0W+qwkHW6dSIST2nScyQgVPWqUREXtJxMPgpOQRuq7715aMhkyfn6vQ4ESMIM7m7WWMzNp1qjMS0WFfMSEbbKtlra27UNJNHlvXj2rrIAfRRHo/BcnBcBMSqEdOrkXRQo/ECO9Zbr2LDyNfHTTYgsaaK/RzWWnNRhMFnZrOmRbvYjH0Mv+JZFgIOsrUWX3g3VDLQ6Tq/stZoFBjCmAiQSKl7TB8LtrsRaeM3O2O7GGO9UonNasWFKjOlCOKUSXF3vs1juzbdKil4UlRMHMBEIqOJodmvW635U5YmxQcqPtWdynmXqyXEp/dn82UhSsr+boZ58hmiiUZui5RY1j2psqD6PJRoQ3hGA7W97W6k7TxYmSv8RmOwfJlry7nxgXllZKf6bGr5g+TLUgP6zs0dyzvtcSM3EEsPhV6uX+15Mt+G/ERB3tK5/hcVyV+136GVY+xl8WPItx/cyky56+H/DbzQSTnnxoHY2xS5ZG/D52b+K0lY30x33kz6kURkLutZ6YX2Z2XoOTi4iGfQOvsZefWrvclH9Fgl/lh5MmSzHe/wC0q7v/AHUsV1DE9vpVhh8KQqzJ9DrMknWrwlGoIJ3arzeSyJQb6Psr6a8EqkTuo4F0ETlX861dY0VqToWIUT1/FIjPfNMzYksH2kzugCf57EjrQ2/hamQNHctxOzH7kxN5JWe0gaJ3SN0mdMgtGdxBPaCTfeSEf7IMzvz/AATc5L5t6Uzv52IBO4JrETJO38ye1Bdt6tM7kn+z0Jn6iINUzt5IbU70fdQ2JylYJmTF/TrSsTOwdaryS3BMaGwhpRf1Up3fdSZ0bGgO382l0ib55UTPcTO6RyBu10UJtwU/z3J3H2UqcgXcExuif1aF35wpnSt52LY6T3EnHrbPdyJtxBSBsBVpllaf71SrTD+amqxjoIt3J0MN21rfBUi+W6FemHpkoftN5KgbBvciVWjN6lPPv9Cwe5QM1/v5dqmyjT6EID0LDKfsuemWN+IN6nSzWvqbSiNqPsu7WtqfpQgZBhxJxQQ2ZXskuRzUO8I6drdCoM6u5NemPD5tqKrH21rabvS69F/INFzWXp6KeEZbT03mXnVoHfC8u7/In/j2UA/7V9ftMuL/AE9413eG6yeyZYm5edOHmA7dC15SEPoUMQulo1qhwWEOMrhVdLsr2VJyXhUgNREWxti8jLvp6GPXaeIBRQGEJU07ehY+VXP0oRxCLauRachFM8VQiTaFiZYgxZWarrulbp2pY+xkORiURyDFVosV6XhkBlAOmk9qz5CFCin+sU8i0CeBJZyKcxnIlm1VSmmZLS8f86US8W8L6+9dIMvMEA52LUuZyOZHlHOjViddEU3WdGElGU7Vj1EmWWpkhDe1E/Kst4sXJ0CHFDvdXo05LwvXxRqHUyoZSjQpjJxFRy2Wqoi+1ibjjlKAJ3rraVNJQ4UUBGXhFd1vqWZwbi/RYgc19q3MmR6ah52p0sv4rGfanlSNhl4RkJFoXB8N4NPCLIoGdXHDp72XY5TchyoNV4S5FyPDmr/iXJPNGMFnitPB84nyd4159wVenhRB/j/F17hFmx9CKn1g+9eF8FH/AOaIf8f4uvapBgi5Rv4dvIt/9c/Zn4L+ppKKM0YhMesFaOUHGFJUjd7dqq5sCnSzWEVHlMqs2HSuRtYik8pEEqUuI3t19KgLLU16osOr3rSlJaEJidOJlnZTkSz9eEbfirmkXbwtyw9a3zWdHfj5f2y19ium/qwpq0rOmy4+X9su6xl7rz65yZeuP9hrPFWme4KqTHrx3rn4qcHuc356Vrj6c+ftM7oXJM/3u5L5tT2lPDKhSOVagD2fZRnXRgRUoXK+pYbn95kDN1FIMMt8xSXpMTjWVGcp0WV2O/TqSYkmZMwFeup7TYc3/mRA/XH4oWgnuAV3q+5IWo3U4MenU8FJ04UrSZFDgidh2W6Wex2Z+VrWZHlg5cI8QAlRzJGR2WvZbsZD+TyKI5XiQIoDGhx4b2g+1mZ7bOltLt2K9leAMWdIQhEJZxms0veZtLvbyrO+22PoUThRMBweh5GhZNybDg0ODxGlheIVrs+J9vSmyLkaVmslxJ2cOagwxuM4WUiTtazvVZbp0WMs+XhVSsPd4yy19VrsnyjGjzADKnHiejwLgQ33dL2vY21Lc+xpTDJ0/FgRIsKVjFBhU1mzW2M72M+jlVoJWVlQhmWc9OGIWcljhtm2BmazS2u3sWhNxMhy+ToMLJsKciZQigOfmY0RwASZ9IgA7NWl+RU3hnF40h4zVtvPy2vtSpyJJ/KBz4QxzEGDDB3sCGFOvZo2dCHMxyD0gyzgwrB0va4ts7kUOAdd67ttsfQ7LShBFDdqiFDe42GIO1StmzcpnTgxZcRqNmF2bl0ae9UTlirib1Ntrcmpb7wQGAJwqhgibRIZvZbrZibtZPHl7kY4V2HHmmhszs9tI2u7+9lU0mysKPKXJcQEs5Y7vo2W6FUyq1MrMDi4iz3rqnh/TSEQEZgGELTfRBBn1v1ujpXKZbGj0oK6hzeg9VrO+vSijBk5J/XYnsBs6rLVln4/DyssnI/67G9gPJlsS70HX27FOSoeGWIN4vmxYPC2+EHquXky3op7lRdzMzLC4Vvcl+0vJkY+xl6ZEg18edZoUuXaM/DHmw+XpQSB0RxuVaG08lqky+/Hw+dR8VrPbK/FjRHQuyI3QrXFz0K7nIhfo6XOofVs3guGXZcHDqyXL9W1vB3TEaEUlCZKWOW6oXL7XNVkyuEbcRBxY397LBl3oW/whauSEuabe9nXPQnvpX2K14GDFsU1qqy7/dVkWA/wV1lZund0dJcxIG+dikZvZRs5ihcC96exSVfyuntS2fGAAPm1Jw5tKO3EkzpbVpG4AjcRoo+KJm53dotTJcikA4pUo3Yeelbcu3k9jURtDxe7vQuJqV3S/pRsaiFx/umcK76nZ0L89GxqICEv7qRxRP10v5ktnpFQmMcKkbqJO/M5ORHItI6fZQ2fe+ClpFM3wexHIaRMP8qVho2b7KVv3kchpDSk7KRqE1vMvdKOQ4hduveLUhJg5v8AupC//qQknsaD/VqTO3US+6k9CVo0B2+6mHr4UbumsTtGjHWhd7/cidA7czv/ABSg0F6FBEYzjiPZ5qYyQQWqmofayZyab06P0WD7fO6GVOxXZ+7Ag0cp/BZ9pbyRwH3daLKT/RRTNjFNlN+IEVhfa5eme6cf/JNbzkmZCYMHvq1k67Hh9qqM/wDdXcmtx8O5tRV4+22L3C7V3f5DoJR+FE8Afur/ANbLhGKg6d0nXof/ANP4V8K54t30Uv62XD/ov613eGftHs+ToZZNlSrPlWHMzcU4hGQj0LZyzScCkiWBOwKIGdgVU6l5WM37d+X/ABqZOyxhGOFOnQ+haUeFCnT+kYda5/JUn6RKkZBe1srMrlD/AKWKdMQXsZ0rP4cvWqGalosKaKXgBUNmjoVeSkos1HiQopkIjrtXSyEmInn7xaNaCfhX6gCmrWjY0sZMl5WTlaLtXK6hyzNy45sIRjnOjSsbKMyRRxG8Ii3iqclBOPVFCoiHD2pyfdK36BlF87NEV75dano00eThpC75qF8lxSpizRUjr6VqQp6F+bizVRUaNepkrSmP9UMnAcuYjFCkS5FbyhHzVyFiV2SzEeBUN7R70LCEWAUI4VJCle1a1OlWAMWd/iDvLjuG7EHCHJYRbpDEHzXXvGKTOqoRXHcPZjO8IclnTeKIHmtfB84nyfGvN+DD/wDNEP8Aj9+t17pKS5QpIotBZ4tXKvCOChf81wz3s/q73XuI5YOKYwiARW/+v5Mf896aMpLZqDXF9YXKsvLEaFCujejbOjpVyfj5qBnaqtC5GLNTHpsSLQV7VbyLlxx23yuovS09PwI4lFMabW0LpYoBMQBigfI7rk5WSmpy9znW00WLISojFLoVaTK8GcsI71rrLmX+lSvWM9PctG2/4v42LOj+vleq5eS9x5zmnKiP3N5rSCnNw7nb0rOievo6jK810Ia0jC+09yumkh08qkZrl4Pf4KIXvj2OpHcaExpYlRAzwD2aXQZRprHdGy3V+Ckkx66hym/Hj2MgtFJnxA4cet29ysNGIgoIYevQ9lj2uq0kH0WvrqWnjO9kWhJWYbkPkRQHM49+na72WamSmAv4r1mlNKtfHFqJvcqTYtyr3Co57+Cp5Qr9K9lmsWnDgmIXgpre3ufU6pT8OL6UVA7G8lKtAydMeizUGOOIDZ+3lZd7NTcKLKlFDNxPSoD0ubaRs0s7dOxeejDqCoOXT0rUyPlTiCkJiqkn4voex9CnKLxumlBcyAb4jQzxHZtF53sZWCljouQv2b23HtezX8NKCVc/SusLDZTo1No7rVowYcqce5nocOy0zxO5tbo2aHdZ2tJCko8rK5LKB+ZpeYmDe0Jp4hscPRYzWNY2h9OllJByXlGFEien/RRC0miR3ukVjO7NZba7oYgjCAcOcwPa1jWv82JS9BnmjqIrWexzdrLG06VPI9AgHneKhAMaIVuy0mba3ZtU0WWiyfFTW6bha1j0E281j6lEESB6aUWakpwZUXJmCWjUuxO1jX3t261Tkpo5OPDiwJiqJZZZYz6HttZ7daVyqpGm4XC9HOqIT5ymywSax7Ta3o1smhzcUQu03HNwe22ly1u3SnlzhTW9Dhxidzt00Mz22towqqMcoR1CfGWs7WsyXKndLZSU0crGmoEuUSTBrY0R3oFzd7LXd9b9DLjOEtyPNVUiWZa2jDbbpsXYx56PlKBBkJrKOZl5cCeDXpCG9rvYzNyvtXF5fc4vpRGZFTA0OfQ+taY3abNMvIzfSpj2A8mWrBcM4SycjfrUS/uDo7mWmHr/ABSzGIopEID1licKG4iXvbS8mWyT3FicKGuS97neTIw9jyemZJYx6zN5qTLfrx/ht5uo5Bqo49yky1jH+HyrX7YX4sc0zOifWhtW2LnM7Lq+DBfo6H1TJveuTdl0vBcvoRBzYj6eTQyYbUR68Cgd+uSmN1XNz5nvVShTy61eTiw6x81zYPx66bKoEeTog71jP7/Jc2UGKB1UESVDQlGA8avMCyoEeLCp+jl4Kz+cAu1DEH2mT5JmOl9i9lPV9pUXynC5/wDKk8/Ll+1S2ped8KTv16VUGal/rR8UTR4X1o/3RsLBEk9fMUIxgx1Dya07xhPB89KNhKLpyZQsQfgiqRtInxpM6Bir80mLy5UbUO8mckLGHuQ1j/ZLYSORJjJA0QUmiIB3JLc70zmF1M5gntImdM/z2IHiJniUe0jakjt1fekz/PQgch+yOlC5pgbOmfnpnPqdKByQDs+JI/ghc7/cm+2gEhd/ZSckBEhIm9vpTOozJM5oCUvYSd+conjCO/sQ58OcKAO37opP7fSo3j9cUDxh56AOI6aTvTsH2mUWdr51Su5Gl4pTQxaaRHlRs41Movcg1dZUD9haOVaeJDoK23tWbYd5LYgYbX/nwQ5R/Z7qKE3Gbyjyk+FY320npSfUnZ0zpxVJgmdXsmufpUPrOyotrV7JpcfD7WU30vH23IbYe1ej/wD0/RxhcKJ4j3pQtfLWy83gvhCsarbNdnmuw/JU5wsrznVgO2j2m5Fw/wCibxrt8N/Z7tlBvSoBU7ywPSosvxWaqh22OtbIc5CiyVJleHY6U3DhGd2F7l5V6ehJym1cIsWVlagwk2geRZ8zGhTECGUIfpFuzWgy/PGBjLwsIa1FkuHQZRTqHRayqTrdTlfpv5Nm50JWJVFEaeXWtAJk5iVGmKJVa+hc7KQzmDjV/gq4zMWVj71Iulx2Jlr23p+SikFd2pQ5Of0CP9IwrUkpyQmgGiLxlmltqhmZOFMZwz3GSvRzvtnZVnynY4y8D1O1Uhi+j1S472u1ANcWPECEYjR3WppcoUUyA7pDpt5USFatZKyhMSE6MKL6k3027OldWxwjvVjTZsXEgPp86MCvDq5dC38nScxCAoUWLUOxGWJ40+WXlYsC5FGofPkXA8L3py3ksa8MYfNdTliAcC/Tdt09K4vhRGzuW8l3bueHzWvgn7xPlv61x3BZg/4oh/x/i69xl8my58afb2rw7gw4/wDEsPD6/wCK9zizfEUwqSq5Ni2/1fJn/n+LJ4RTX/TwrwjoVaBEOKEGEcLjLenUtV3kIX6wBVEpYOUskS9yENUTZb/dc0a2bWpeWCBAHENTaexYnCSKMUxEDujZ42p8p5UmijfVwy8lUyhAGLDGKB1au9OTsWvGiYLvOsdZ00XHweqbt7lot/8Ad5rPnW+lQb97OWe517mnnVzkX9a+wy0gG4PY3is424/7C1IIUQBileGz7rsqjHKdlBDDu6Xa3wV54ELN1Hh08mtVYEWukeabl3OyvgJmFcW7D02c530alW0nlYA0Ee8PT2WKnlNqJrubQtiSb0r6PChcYTgzNbiLTrtWVlxvptGErBttsSlUmyO30KuiobSYms28qnCVMjLNQiIgtKJYD2MLWWuo+DThmCqvDXY49ra10+TIUUgjFICQkEAYcZw3wIrC0W9jWfglvRSOdm4MKu4BbLdO100sAwpoawukzs2jl0eK1puCMrNRIRBnIYWiztY9tjaHVqjJE5NSMKQgFKkMERjvENnZ4lr2v0MnscUIQaQv+rGyzV3Oso4c1Fy3mJUYhRjZmZrWaprNOvYukOFCgGMuZFMQT06GdrDfW3Jos8FyWV4w/nEjhZykLGtt5NaUuxeoCLxQFCLd5NjtrZV4oQqBijVV86bVbgRM0AxRMS1vpZnttbS2lVTYooEYUjSFunRt1MnSaeTcrwrozVQkOo2bY3KuilpuFFv1CQ2a2tdv91wAVnTzf7q7LR48r6qPTVsbU6zs20xzruIsaKd4+MHlt/BB6XHGGXNIHa3RbY76W0rnZPLxjcmB6LYej3OtiWyjKx6c1FvDrbTp7nUXFcy2nBrkaF6RLjDigzuDvUWjUzW7VQKSMjEIBCWrSVo6dGjSrMWKQYZqGNL6HaDa6CXaAARIpHntL2NbZY/LY6NHtfzVErVMTAiND0AFhE9jszs9mplTiMFdAXduzwRPOQilc0GcqttNnZmsezQyEYNyvdHW76G96UgtE7Qiv0ERFpeyzY+rsXP8IqB9Kp+pfQ2izTqXQw4g5j02vi4VrA1rWmVmhrH2NtXN5bIy9KIwpqgu9XLa6qQbZGSKfTonVANvQy1wLjx7VmZHb6bG/hh5LTqpMSxUvYnkeIHrwVj28nQsXhG/ES9WK0vJrFtRfWUj29qxuEmCX7S8lOHss/TOkG4/ByIstvfh/wAP8UEk9J84fFFlzHB/h/FbT2xvxZTqNG789Ato5yXQ8Ey4iMPXZ/Fn/Bc8tzgoX6wPsv73TDoHdQvjw/7KYsChd+enAVnlp/BRhKSG+EYeyx2Uj/7figtRewmhwZAN6N9xk5BJ86IX/wAbKFCT4exGhtJEgyR75XuWGyjKUyd1ezNoSdNZv810aGwvk7Jp837j/BR/mrJvO82U1tz2kzP/AHRoK55IybuTBCXa6A8kSW5OF0a1Zb+yEUtBVfJML992dKH818yfHX0q42NJnQFNsmxRwz48utJsnzW7OQ/F1ZSRoKz5Pnf3qDd66Ysnz/71L/fZXHe51kwo0FL0Kfr9bBu9dkmkp/62D99lZf4pna/79GzuR0EHos/zoP32TNKT/Og/fZWHb47ORC/y+jSn0FdpTKP+T4shaUn/APL8WVkhOsuryN7km56NBX9Bn+fD8WRehTnPg+LKwTfe2oW/lSCs8jO/Ww/voXkZr94h+KtJma/9lAVmkI/71D8UnydF/fYanZvvJ3dAQegF++il+bx35pTb9HvTP/SgIvzfC/eP5kX5ugb0X3onbr+73JMgG9Ak+cXvTtJyXyz6Un/pQs1e93OgDGXk/lkWalQ//oUVlKeym/vfOlPYTt6OGDy0qzKzsvCpqhFEp1KgL3KkLpXsLM3MZ+PWQU6LGZtjaVUdhw/gpHdDalaBQiCvAqk+V8e9WYH2VSyi/wBKHqss57XfSJk6FiRsPkqTs7K7ktuPh4de1Ufuq/kz18P2lN9Kx9tmwKx9/bpXZfkkL9LzlAVcRbZr32XGu2Fdx+Q5gPhLNVfur/1suLz/ABrt8Py09Flo5BUZ0y9PvsWnL5TCPSA4uWxS5TycMeBxVNSyDlykIedrp7F5mpk7peLRn8mwijw4td4tbK45ycqAhFEru1Z2SpoPWmdXSrk24zu5dFKxW1iBBEzI5UhzZeOlZcVoWfjekU1WKCHMxZWMQCVNOjWr8tBl50COLvbeVE6LKclfIcrXnItdOxl0EnJxaL54lVkgl5UKA3X0dKsT+UShQLoXtTJX9lYzjGBlaXOSmiMLtajlnCEGdKEVWy1XYjRY5jHjjUQtobkV14OdlRzt2p+yxOXRXHbM4MNXlcotN2zwXVPHhYgqqWRLMWTjqpEoZeKOPMBjHefUi3Yx6S5UKEUDjRurzzhy0IMr5NzVI8YL+9d1lUTmsnFTe0Wsy814TnF9Nyfnd2I2h+h1p4PnEeT1XH8GCr4Sww3ij/F17FJxShTogWEn0Wrxjgw5f8UQ6fr9fe69plpSaGOJRaadfYt/9U7Y+D0056VqpO72Lmxl6sqEAcvx1LrBcItypVIWTghTRRw/2XK6NMjLFVYgY3Rbl2pZLgnFCoiph9Ktz0OFFj3+MKrQ2xlDHjeigN6nVYycvRWPEge/XXs81mT7/SoP8R/JaTCFArKnX+lQ+bnPgvc+nnMUv1ruWpAaLQQQjIqm0tss5FlkNc13fLLYl3IYFBHSNmhu1H0zy9r2UImTvSocXJcrGgwxAWiQ4kRjJz0VO2rQ/ImiMYGJEdWlqH2O1mp1UzsIYAhmKpjPVtGrexhs1WNt22qzBGKFVJZwjvWa7R06UUmpJQArEKxEicb+phtfRbYsLhEP6enIQTQzQhGJmjBbTFZn1tatIy/RESLSWwXd32vZpZYZQut2WW6u5GN+zrf4ETXocb0rNQ4gwojE4RGtEm2s/QvQuCWRcm5UmpqPFysOSRCVKLBAz0vEJ9A6bLunXa7s2x1w3AYZcsoy8nNRYcGDMRhhnEd7BBn2v0Nbat6UGEJxs6GeEWIGsfRazvY7JWqxxQ5Gkgi5egy87FEYIcZGzjuN1md3Zn5XbUopuNJDHEJCViQxtKx3N3Kx3exuS1m8V17Tcrk45iQilL5clcoygHGdncChkwkwszvpFxd2tZndnZlyU7L+jnms7DKILvcZ2fQza7eRLZ6SxIphJZiKFMOuqG7ta9r7WXGRwmAMiq2vb4611GVopHA9KophjD4kWs0C2hm0d652JMEe7u261WNRljaz4gYb290/NiGZi10gOEdHJy6UUXO82kVEKdsTxqeAJb2LlZ1M4moRIq+b0I3iF1UuhqpSY67/AHJCJjeA6S6NDsgeJFu4exHDeKfNFPcNs5JyjUeamAzhCz2HYz29Dq1MRpXPw87diaNDaLOTQ6w8nQoRRy9Izgw6dyzS7vq07FpT45NzEmEl6UMwNrTJxmGgmZ2pps6O1TZFS1ty0WVoIoQjmxC17Ga3RrdczP5Qmo8evO5sbbAhs9jN4bV0cvEyJCyXOQp2QmIkY4LtLGERhaGbWaXazSy5hhrxnDEbdX9+RKSHduh4I5Mlcow40XKk+MvKy7M5scRmJ3e2ykXdremx1g5ZMC9IoDi8yTBos0M7WLa4KwMjTE0Uvlc4kMSDiTCyxjtay23xWLl6EEL0iFCIiHMlpdqbWt12IvtWMZWTP12Nf3A8mWmxYqwvf2WXkovpsS7uB5LTqMTiV06lOasTlu9j6Vi8I34uD2ktq2inre51icIv2eEtJWd7JYex5PTMkGOvvbW6LLL8fD/h/ihk2DPXMOhFlp+Ph/w2W0+TnvxZboXTuyF3W7ArVscGD+lRA50PydljureSY2anYZbpXH70B2O5dUTt+OzwUcOLQpHe/WnKKTvzSvWdCF3/AJtHeiKjm1bUL/1e50wF3wpibCkkTdZAA2PHSmdgSIfs7U1oUYvs27EA5tvISpvd6di64+KFy9nWgBd/aSt6w+CZ0kA71VlfFM+pO/2fnakzmloBL2ExF+CVJUd9qd6+YkAs/wDZJ3C74J35h4U9n9kBbyFDko+V5WFlEqZc4lkR7bGssexuhrV0eVMlBMQM1MSuTcnkUSiC8C21gZ8VrPY+jY65B/6tahjQAPEPmpuNtVjZGxLyErClZyFSUSJY9BmbM9rWW0Mz6dutaElkfJwHmJq8JTQZiIZtaYOBPY7Nsd26Fxryw14b2zWnzIhzvF0tVfLF3P5skDzIzEgIxsyZvDB3HSztYz/7qnF4PyEWBnYEWJDImc2K1iBtOhtK5loYdbxdFQH2e10+N/qLYnytClZediSUqExnIB0xDM2cS0Nbob8VXTPc3O1EXMThU2JNZThS+e5J2P2tKZE9PW8EzNhTumd0An9n+Z01un5+bUVN8q+1CzoBnqveDIWr9lG6Z3+ehAC7ddJ05NvJ7EABX0Tv/ukLJnx91qID/Y7kzv1PZSa+dXVTu6egTbqZ3JM7cy98ExFcSoGFVZYSVCcOuOrjxLnWWbFxks/tVJnTshZSC8LMFUBZy1qHt0M21NJwfmK9k2nPQzPlVAHV3Jr8ePapvpePtsPgx08i638kEzmstzhhd+jPp177LkSfDvdC6j8k1H53mgLD6M9v3mXL5pvGuzxdZR7Vk6aGPAvxb3IhyjD9IlYg4i8ly8pNgGURGEdIjr6V1EKYgUFWVIkvMuPGu7luMiUDNSVBxb1vKtDJE9xhS5n/AHTlkuVi1GBYunUs14foc6NJ4X5daLJUzcXstNfG5Tyq9IMPoo0d6x8tT0xMHDAQGmzW2l1NkOav8bhFvFK49Kxym2pOxgAK87eSOYGYlRILxCqOVHhR8AlVaigSxyUSHSfFm2mpRIvbQlvSItPN+dKmm56FCjw4RxRIi2WrMyjlT0XiJXETWO7bFgzctMFTFKKRRO3Urxw/qMs9O3KalyC9ep71kRz/AEiOawluKDgtCixQiHFK7q/Fa7Q5eVvni5XUWcbpUu5tJJRIt4aMXuXAflGhiGV5Ggab7Po7V12VMt+i+qxW7FwnDeaizWUZEju1O3mtvDLzlRnZquS4LD/zRD3qY7+a9YitOhVFM6RHU3QvKeCtIcJYZH9f3a163lHKAGGYhe5b/wCjvJl4esQSk5XAK9TTtV/JWUM6fo9ecJZMKSCLAKoyh8rIeDwDK5UKqqmh2Z/iuayNpa13/Wi3VhcJc7WJXqbW7NatZWnShBEKXIare9YZ5QmJoKDw6PNVjj9llk80d8PsYVROHXNS/WiE/ZYz61cMvV18xVYs5OwD+ixRh9FDPy8q9f24LU2TMlZLxz8/KjE5jRH0dtjLZgS/BoMc7LkI8kQ/wXOvlfLn713MDfgnbLGXP3rowMncaW46YJTgld42DrttrifBkYhwcAyMJiCOvWZ6uXUuZHLWXMHpnuZG+XcvfvnuZTcaOc/joYr8HDARKag5vXQMYm02a9AooMtwVroz8v8A65//AGrmPz1lz969zJPlvLf710YGRxOZT+OuCW4Lidyag90cv/t6FZedyGYEJzUvTTZ659NlunS2tcX+e8s700P3GRtlnLJVceO3cb8EuNVMo685rI1A/TIN239s72vb0qGbmskzUcopzsrUWuiJS1mnQuTfLOWf3gdfMZM2WMs7kUfuMiYlc46iJFySQZr0qXzf8btsUDS2QSuelS93/OfSuf8Azzln68fuMk2WMrfWj9xkXGiZx0ByuQTuHMS/+umaR4PXvpEH/XXPPlbKxU34dP8ADZG2Vcr8+Hq+rZLjf6rlP43Xyfwf+vg/66H0LIn18Gkf89YjZWyvz4fJ6tuRI8qZW/y7v+Wyehyn8bBSOQ/3iDV/7nQiaUyQP/US/T9JWJ+c8s/5ZVf5bISyjlQgwQ8X1bJcf+lufx0YDk2ujPy9I6uOZXZqfkJqBKwopZPH0OG8MDB2EjZ3d7Sdtb9K5H84ZX5kP/RZG2UMr3rsH/Rb8Ecf+nLP46eJMSGYp9Kl82TWeuZUSh5LwelSvLbnmWDEyllTeGHr1ZkVF+c8pc2D/oj+CJBcp/HRG+S7oelQxEXttaM2v8FRy/HhTBxooRRiVQDbHU+tZLZUn/8ALvf5LJRp+fmIBS5hDpNnZ+LZu7QnoblR5N/Wo27xY2eDLUNqAEvF1mZOCKEeIUUBHQzdzLTiFcLsU5DEopBRg7PxWHl5qs32l5LbNrg83S34LF4Qt6ntLyRh7GfpmSTceXd5ost+vh+x+KGTfjxru9KLLjUx4fsdq2nyc9n6swkDujtQMy3c5M6dkyTIDo8nzgzEGssQtY7fFWgi+VneuXgRjhHWC15WcCKHW5EvRxqtF+DJ3fcPD86VmtH/AJXUjTNKexpd+wScArvVcWL2W63t5G6VTKY/m0C7bLdqtZ6FdAbtNjC3YnKSwNA4AHtfSSTnivKJ4iRkmDG/n0IHLnU9GhtOqxO7/OpA7h87UwYRM8EKqltgau1MzBzR6dGroViUjgEqUIjIanJ3blfZqVAYn0ocV61n7G1JdBYoG9dHwQuI80fBkVuJC783sQDOI80fDUhpHmiWlG78xOz8/wAEA1I9X3prvM80T8zoQsKNAFg8zvtdPSPM97pQ8Y1RaRtsJ+RuhMRhn4kITzgg+h+VABSHM/mdK5zf5nRzDjLmPGjGq03NieOwQs2edhxM7uNrHUpAHby5ULuHW8XtTm4ZiJFKKIkOoH02ooFMUIhlFGHSFezS/wCCAidt34umYB+XdPLcbTeERLW/IhA684FdVD2MXLyKgJmrD4JM1+4Hmn6tIpreZu6O1SDMPU6U3/kiYqcaZ3w9bWgGpD7VnxTFV1exInw9nxTPe6qewezFf2aULN7PfyJnbF2pEkDWjzUi1J7uNC5DQKAanqESduoSare+WQuaAN3+ymsQFEpqUZxuYlaFh/uj0bVDFMVC8U+egKJR7SVuwOLEudbYq7vvEkb1JnTmIIHRWIGuI3ZKgY+wruS348e1UGV/JHrx+eVRV4+2qD14e9dT+SkM7luYH/IJrW9plygYx7V2P5JLmW5gv8gv6mXN5fjXX4vk7mPAhSs0JkJEO12V5piBOAIQqhIdTvyKKJOZ04kKi7q7FWyU9E1SPevPt26716XpSZKXMYREVJPY6nypFzscRzVMMA1ttdZ2U4tE0OHXsWsUzLx4Awq6tDfOhK9diXfTIgcbUFSRTlICAhe5WQm2aMgopWnISgRQG74p7mimPaGWnI5U3exapTpeiiExCvFq71SeIQTVF0RDUrLkAB6RHvfhsWdnbSde1KLAKEYxSvVadOtk8wxwqYtVQk1nQoY7x5o8dMO3Qr83CCYlYcvC3dquIqlJ5Qiyp5qFhJ9K6d6Y8r4aVyEyOaw4hVnI+VIufzRlUKMsN9w8ctdLGUZAvShP1g6Oxctw3AQncnjeqra3xXczs1naQGkVwv5QD/SMjzrW81Xh+Ug8mtVyXB7/AB4R3ijWe9epjkuLCjjMCdQjpduVeT5BP/mGHfvZ/Z2r1iLlY5eOI7q1/wBHyR4dcWmEaVwkBQy6U5S4GBRYVJaNiyp2YOalc7TeHkVeDOzEuFYF3LmmP215GCWpCJHj1VE7tZas84QgdQldt+Kv5RinNQBPCRPhVZsnxzpPm2eauXU7TZ28oJzu9mlVYrnXWrFv8oMq8R79dC9bFw5DZr+PZapGpO5h2j2qEBNTh6gle0cUY1GdfNtZGwjztupAzhuVVcieC1d47qnKnMVhgw71TXlCQgHsqy7gVIDd8lXihi7VnvtproDhVSFd61rNisAFweqDv4qEIR1je/srJiVGP3bEXIpjULMFdfu1p6fvFpdJoZ1l1dKkMbnzqTmSbgGIAncK7p+fNLNAIESeG9wecNrOpcUCJVTq0IuR44mERoG7sZ9ichHdwlrQBghmPMRs5V9b4I2qQDwxEMeF0btUFe9t7UEUL5U9DqdsEQR3rH9yjkvHE4QxwBeKxn1fimMR5n+6kgtRUd7YgKr3pWqsmkrQ6IA+CMQ+yXSorBEKR5Wd1PuVqVailOuGfp6NPiq1AmBFzVYijXHKnod1CY3Il66RsyvemetopiFRT2/BIAv97+SljgZnivCze5BBE6xDFpTlKQTNiPobv0MiprAhr2O6ZnoidUn91mhTwxCgjw6H1pZVUJmHi7nzYsHhJ+z7X8mW6x34Pb8FhcJBuQe0/gjD2Xkn6suR9f8APLsR5bxw/YfzUMo98e5T5be/DHqfFbT5ML8WS7IGUwsaWbNbbc3Go7ErFK0NNSjkONR3k7MXsqZoaTQvaS2ONIJmOO/V2q9DaKYVANWhUXl4q1siXbhd/jo80Sy09VXHOid6EV21OMb8eRbjytysVVeB1OjStOCbVIZtE03Tv7LVYiSUIv2Q+CgOQhc33ujiXIfpydpwPgqjyfXLsTPLmOE9lmlkap7XxjQuf29KZiHHUJFy6PBZ7Q4ub3fxQO0x8ulqhquQ89Ez/wCyyGKKPO8U7RZj/MTDYZO3tCsZpiLv1U/OhJ52L1uRAa/tf2QO4/Ox+RZLzsXnkl6cXOUhqs9W6lmwGqgKatJaNay3nj8uXvS9OLndCOw0ihhuUjtQm2EqcOhv7Ms8Z8qMaTzx89LVC8Y13SwoKN2m7YqJTpJPNlQibC8w0BQI0jaiEAGqkKfis70o73YhaZJEoajUUUJrfZWZ6SdHWSCZ56YaTOIb6e3rrM9IOhJ4x7iA0nihev7Hb3smKICzM4d7rNYhcjQGg8Qb1/YgKMqTsSFxLnoC4UwCFphVmA+enEUBIcfztQFEr+daQQjKIIABERah1u6tBkjKR00SUbwsS2FQjQmRLRfIeVBvnJEI2W6XZSwuDuUSqpCHrZsbfBEsVqsYnSdbf/DU/RVxfv6VLD4LTRVVTEMaXs8NvmluFxrn7ErF0cPg0NF6fhjo08tqmhcGJL9rlQdbam2bdaLnD41y9icWXWwuDuSaCrnSqs8LH6EL8H8kfv5Dra2z36VNzxp8K5R2V/JHrxWzE4MSu5lke+Db5Os+NJhkvKEOEEzDmqxd9AONNj6nZ0Wyzo8cbPa3Afdp2rsvyS3MqTB0VcS+jvZcZAO/Du7dPgu0/JA/6RnOdmPiy5fNP1rq8V/aPQI/pFdQy4js7VPISmaMosW7V7lLAGq/HMqR1IJ+ahFAKndbnLz9V2dRg5TIfSiEDq+CtZIKFCCosXSsyCHpEfv1q6cGgMWHZ2K7OtIl7bku4x49ZBdWhDeFnKQu/FZUgBnJVwqhLamaXi0VHFva2WWvpr6QcJWi11wju9CpzcxF9Chwqr21KfKKGOrvVOFMHnxzo1U7Fpjiyyyu2tkubzsDMFdLlRTTzEA6YUW8WxVJWJCKaI80QlsViCdcfOkWFFx7Ey3DyLxc/VHvc5RsIem1wgLsQzNVZHXVyWInKm+B1KoUaUiBzVRldo1LkfykNRleTCqrQuyyXjunibSuL/KixBleTu06EvF81+T4uT4Nf49D/jfFepzcMADOxbxbF5Xwcf8AT0H+N8V6XlGIUU1r/o9s/F8VvI8KuARlFGktTJnACneqKDJBAdVW6KrxZima9y5tNfppRDgV0BSrMR80A1mKzYGarE+coMtQ4t0wqptbzZHHdVt4k+Uj+o6NaH84HX6jt0rJeci80UvTovNFezxeVc612n7gj6P/ADNtTvlA/qPeyyPT4vNh+CZ5+LzYfg6riX5K2Wyif1HvZJspXP1fbyrG/OEXmQ/B0myhF5kPwSuJfkbzZVMccv8AzonyqVf6rs5W8VgfnCL9VD8HS/OUX6qH4e5L8cqp5a3nynhH0X3omyuf7r/OsB8oxfqofgk+UIv1UPwdL8Z/mrc/Ol+r0UvFO+Vav+lL76wfzjF5kPwdL0+LzIfg6fCF+VutlTF9FLxRFlOoKMxEHvZYb5Ri3eKh7E75Ri/VQ7vajhBPI3IeVOLhhmCKm3b2pNlT/ty27VhtlEvqofbpTfnCL9VD8HRwgvkrdfKn/alya21Ixyr/AJBauf4LAfKMXmQ/el6fF+qh/ddLhDnlsdMOWf8AtS5NbJFlgaP1UruvS2n50rmwynF+qg+Dp/zlF+qh8mp1P44r8rePLIfupeLIDy5hDMRPFrbFgnPn9VD8HURT0X6qH4adCqeOJvlrohyqB3zgRKvbZG+Uhw+jlTrdnJti5x8oH9VD5dT7EhylF+qh+Do/HDnmdCeVQ/dy1crKH84gH7KJrtaw2WK+Uov1UPwdNEyif1UPwRwF8zcLKt+vMFTY21kb5VGj9XiauVlzvp5/VQ/B075Ri8yH4Oi+PZTzOlDKkK7xUS7pZtCo5ZmRnQhjChENLk79NvYs0Mol9VB1dK6jg1Al4sMZ2amIMMiayGDQ3ezp0KcseM20xy5dMWQyROlezVPJbYz+9Sz+SJyOY8VTSFmtl2BjKlf9Ph/6Z/BlEYSv7/B/0z/BY8897024Yya240MgTW+jbg/F5668Alb36Rh/6Zv5p3CV/f4f+gSV8nk/gmGDlGyJQd+rV7075G+HKuqcJX9/H/RdCUKB+/w/9Ekc8/scMHMtkuFvZzwdJsmwveuiOFK/v8P7hIHgyv75D+4TJzPO/Q4YMV8nSu6KaHJZqPWAFTt7FtjCgfvkHl3vwUwDL3Sz8v8AzfgnM853orhhVGCMkeOaKH7YOpXlsmxf/wBZgj7cF/grtErvzUvTyXvwUZy8gX7eTIuln6ehdGP+iz3HPl/nl9VnxckwP2WXJEtfPb4Ku+ScVOVsnlTp9c7d2lloHIyH1sn4u3joUZSElvRZXuiOrn+iX6R/57/WcWS5rdnZMtuiO3xUb5KnzqDOwy16owOtIsnyH1sP/UdB+bcm/Xj/AKjp/nn8H4KzTyRP3ezlB+7WoiyRlL6guXUz+S03yVJ7s6PL650T5Nl8XpUMf/mR+aJ/DkxnyXP/ALqX3Ez5NnP3eJ9xbP5thfvo8vrk/oI0F9MH/WR+XEvw5MMsnTlfqong6ApGYD9kXg63nkf+/HV9Y6ieTL98/wD5HR+bEfhyYjyExzC8HSeRmPqvc62WlIv77/8AyOm9CP8AfC/1HR+XE/xZMT0KL9V7k3oUXm+5bzyZ/v5ducTFLRf30vvo/LiX4smC8jF5nuTPJRbtz3LceTi/vn86H0KYo/Wrvtp/kxH4smK8lF5qXoMXmrYeTi/vXvTPJxd2a96XPEfjyY7SUWjB7tiXoUXm+5avocx+9e9L0GL+9e90fkxH48mU0iXW5dSf0KLzC9y1WyfF/ePe6B8nF+8F4o/JiXDJmehRaMKTyJLT/Nv+eX3kz5O50UuTGj8kPhWc8qf3dCZ5P5tWiWTQ+tL77J/zZCoxl99H5IX48mb6L82oXluuI/aWi+TIXyaTZMDq/wCoj8kP8WTNKFh40dnIk8P/ADRWk2Sh/wAv/UbYn/NUL/L/ANRkvyQ/xZKGSooS+VIJkQ0i9lvay7eFPDdqO7o5bVyb5JCv9n/qK9DhRRD9YhlyC72spuUpzGxv5cmpeBKwY8KKJVbNrPZ0rBiZai3qCpq12WaVBPQ48W5VB7M47NpWeUnH58vd66WoO108oxS3y8VF6ad6+oYeT45ftZcftKUMkxS/6qGKXRyU3pfXFMM2ZHcxK1DyFC358fFmVqHkOSDHOf8A8jKbljFTHKqDTh8/pTPOnz1sBkfIw44sMu2M6uQJDIf/AGfe9vmoyzxn02nit+3Pek4SrqIlXaUnI8+MWFKxokMWstYHsXey8HJEKmiLIiWzSytPHlb1E7J0/wARmWV89x9RtP8APjfdcZJ5HyiQVZoYdL6GN2t9y6L8m7R8m5XnIU1CKGWY0bWfS21SlNwKyD0qV7c8zMr2TJ6ShVEU7J8lmeb4KLnln1Yr8eGPcrqHypFooPsZZ8UopHvDp1cqrSc3JRY+ahTUvEInuAx2u63oWaKVg4c4L2P/AHWNnE9bR5PglXXmqdHipYELPxy3fnUtQBzVNKhmHGEBRbol5rPdq5jJEjzA5OgUFSWjUqb5WGLcIaRJ1lGZx79Za9XQjaDC9FKKF0hVTGSJuV301MowjiwBIR/2WJOxaI4xRGkR0OtvI03nZXNYiFQ5VhQjgUiI1FtROrorNzanKRoUW/WI6EUowDVFOLV1VmQ2zV0wu22VKxCGi5iHZYr1LNonTXaJL7t4jbUqcy1zNV0xLU0OKEnxpXuToVURix45TFBUk+JLWle3SZKm4ErAHOlVE+C4/wDKTHCPlGVi7uinxXTSMpcqK9V7lyXDthGPK0br/FGEnJWV/Wuf4Mt+noPNz3xXpWVaYsQQDi9HivNODhD+e4JHizzL0yMNd/m7VXnv7bT4p0rQohS8AudqQHLHnyMt5Rm5RY/OEXU4RDrWTSjhh6Oedin2K0czAmgoExu2eaw5+ZKYmhlxO7tsU5wggANJjs0KuKOTweMEL0WGdfHE+rZZy2qq7p31JM5L2Hl7C+tM7I3TOyC0ZMzp0kAzOlvpOyTKok6SSSegdnSZCLo7VN6BmZJJO2pJR0zMnSsQDpP/ACpOPs+KViATN1E9qF2NaWScn+mQCMzp02A6NDbNIvaUZOtObyVNS+5UPKyonCThVC7p2XTlkyAUqIRYV4WZrdT6lkTcgMKo4REI7LdNqNwlQYUU74wiIexPmIv1ReC3cjQ68lw7pFpLl0aUppqfjrUXLXSpNsLMnzCHuSCWOKdAYh5VeiOApZOb6VE7vnQnMhxUBl5gT9VE6V2OSX/REvi26O91kxX6hcm1XMnABypEZRMdgtXZZoSuW2mE41q50iPrWIKsW8qwQKzxxOXG/KucmpmOEeIIx4l13Zr78qnW2mWWnVs4mZGXjpT0/iuH9Mmv3qN990Xp01+9Rvvun+NH5ncMXPCq9tZJ6Rv0+a4dp6a/eo333TjPzn71G++6PxH+Z2Dlu0lSlbvYdHNdce09O/vEb77pNOTX7xG8XT/GPzOvduuXKkTnzivWWLkXnJ396jffdCU7OfvUb77pcC/K7G08fSidi3+1cY0/OfvUb77omyjOfvUbxR+On+afx1ztz6rvdqTUj1vFta5Ucoz/AO9RvF07z87+9RvF0uA/M6rMmf7X+X8E7wa9/byfOhcp+cp396jeLoXyhO/vUb77p/jv9H5Y6kyzVzutsTcUd26XT87Vynp87+8RPFO2UJz6+Il+MfmdXmAPCVOnRodIoRYuL19i5Z8pzn18RJ8qz/7wXuRwo/NP46coPMPChcYt0+LLlXMvlWf/AHgvcl+dJ0v+oLwZPgPyx1IdfD86k9grlmynPl+3LwZG+VJ/6/3MlwH5Y6YqUFt8bq5v85z/AO8e5kiynP8A7x7mT4F+R0TCAo2Nc1+cpz63+Vk/5znfrdvIyOJ83SuVSfBzbzLmfzpO/Wj9xkTZVncFY/cZHE/yOioubpeaZgDDSue/Oc79aPgyccqzn1vuZHEvyugaHV1fiybNUYd7Z0LnmypOfW+5khynO1+t9zaUcR+R0JQhQEJrBfKc59bh6GT/AJzmud/KyOJ843DbqVIHb7PmsRsozXO9zJPlCa5/uZHFPNtOPM+f7JMPOASWK+UJr63D0Mk2Uprnj4MjiOcbLhc97/FO4D9UPisZsoTXPHwS/OM1zh7LGRxPm1TYLtwvBGABzfJY75RmudybE7ZSmuePgyOJc2q9HNSegDq/BZP5wmud7mTNPzB73uZPQ5th3TOdCx3n4/PHwSafj88fBGhzjYEh3kLuFBXSLyWS8/Nc8fBO+UJrnjq5FPA/yNNhCv37E7xC+CySyhHu3h8EvzhH6vgnxH5GvDI6N2q3Rak5VGslp6Y6vgj9NmOryatiXCK/K0pj4KMWVeDFmIscRu3uhTUxer4I6hcrW3wNKvhLIiXPJtHsuvSwrlY5Hu67Fwn5MpCXmMqTExNVZyTYYkF2exmd7We2zW1i9BhxIVZAeItDLg/0a5dOvw74r8vMgUqUW9+Cyjmyjzu8MMcLLWkgzUAgxCWmyxYkIw9KiAXLs2LHGRrlamKNmjw8YWFuVTSwxTDOzHFjqsVV3mIUfOjC6GfoRT5xd46Sst7U+PabZocqRy86Ry4VD5rVPOxQIDhU1aVl5AL0iOVW6tWZikNytRkrFQmJOsB62vtVM4IQo4wgPDrdX52PXm4QXatqzJ2N6KfGhifQ6rG30jJYmZaKYDcqWpJN9FGFSI/HpVSSmvSAEBP+yuO9zrWJ5bnR4d9op2OcKmXhYi29C47hvdOVEivWrcaKRztEWro6Fz/D86JqXv3k/HP2gyvVYuRiP84w7uE+913+TJs4p+jxd7UuCyJfyvBw6/xXcwII58aMS0807Z+OtN2hQjoDESpz1IXALjD0MyUT1irRK/zjnebyrHFtUUlJx4U1nYt3t2ppt4pxsRa27NbK1MxzinzU0SMIgMIA4zRpftV7qNR4EbJmZE7Jl6zzCTEydC7pQqZC7omSTSSFtSe1MyqASZk6Z0wlmHgHTmIUSGNLW1nVaW19SB0Lp31qaDsnZM6d0jhNqSajnpPqRMmNihhFi3AAi0O91nfQ2t+xCyMIhj6oyErLHsezQ+tkDpGGxdbkqWzUlDAsQta7dL61zuSpf0jKMMDG6N8+xl2L1DAwDet09uxFEZ0ydceqnD8NqxSfP5RhhTSJGze/StOfi5qARbxaP7qlkCGEXKIlzGIu/YlBXRRQqgFzSd1z2VWCFAKkL1tjabe9dFMtRAEOhcvlkrntG+lIVr8Hc7+bxohVaC0aOVWpuIdHqCHRpVfg4/6Lh/a81NMni9zVdqjKdrxuoxp4ouOmnosTZAH9KEO9o7E8+/3u1NkAv0vE7tKuTore2zNDMXiph09vImlhP0KssVfL0bbFYnYgUEInD6b6ry0X6KQCN2trbNOxTGkvaxBorvF/fTqXITjcfE9t/Ndaz8ePwXIzZcfE9t/NPEs0EIa1ZCAHN2KCEdCtQpmjGqu0Y6+0cWFCEMH9lLDlw5qGLFqqH51qaBMDXgK66XejlxG0uH1CKFKwiiFXCu6FP6UPNRwD4wotJU2D8VHat4o/RJX6pVo8vL7g00rXzoUYC1cioTMaFeuFUjuJ3jVaSkIUxVVVdfW2xrFHHkaTHmkdlrqR5k4BxACqk6fey1J2HTKjFowuLv42K7lYUkrNeUhAY3S12Pq0q40jCO8cAtWxmRz51BgIaXbS/anlHO8AGVXboRMjmMUY0rA+oid6jgSsIwHiiLXq7dSuTBxa8dXOTSpGEAaT3n80S0+MQehQv3WJ26VXjy1ZjCAc2RPoWs5mUAjzvdb0LNM+PhmV6+yN3ZXGIvzdcIiijdUZyQBvkXYy6B4xCdyBD5LbNNqpTefDHd8OVHKjhGQEnFinxQEQqYMmxcREI99qvZNcDzwkJXbH0K+JS4eql6qR33t092xFyomDFOUzUCsaiLa9mhlRist2bKLFgFhhjqsbRpWJGFEuyymojtTu6AWRs/U2K2eySSckRhQd06h5bElQzthSdkualagxM/PQsisSd0FoySe1IfxQJCf20rPL570mSZkGTMkyQtUnwILRkmTvrSf7KBonfnpU/intTOg9ETpWhX860n613pSZkAm+8PxTJMye1BaMkkk6DMPNTPdS9tKxBGZ0diZhRC38yBDKQHvpgFSAJV/OpCotyTGGUYdB5zTrbZbboV02oAahvdyrZNb6VDubzK2LYh7dfeoyax1f5NImajZQ6wQ26dZLrxiQvSq+5cj+TuDnY89RdLNhp73XSxBjjUG6PKvP8slyrq8dsxjoREzCqEVQk3es2Zhh63CWvTtVSWylFDBu4lN6T6fVSGFY8bGnKWKzzsxFjiI7r+KtnDizE6NeFRQSEDv01KxBEhj1je6VVpSNKUloUuFIgIkSCO/2uXxSGaCjHxliy3yhFhXDASIi0dGlRq1dykaMxBztJbyyOEMOKNNd7pVxwmo9JGVNWxtFijn5cgpDOlE7elVOqi9xn5AeKBxKL2hb8sUUIHGjSsaTcpKarPe3kp+fmBj0526T6LP7Kspy7LG8VuZYQmhiju61x/5Qjqmpcucu2lSEwGsR5VxP5SHH02Xo9yrxT9oWd6ZWQX/SkH216PkyBVnCrwrzjIYfpeDvX/xXpkOYCEGaAO11Xn96Lxf0+UDCBTXyLHjTwxTo96bKkyUWJRXVssTQcmYS52zas8ZJ7Xld1ZlvpXFV3tiCKEeFHzVFV5tPek0KLAO7iV+RgkN6LvcqLRI+fHdJOTX0hXqPL2EnQorU1ioGTEiZMgqZkm/lJM28md1WyGk+tC1adnSsoPYnZNanSoJ09ia1O2pB7K1FYmSckapHtSZ0LOjETOmne0M3S6elbb3BWXuRI/Pexuxta2J8qAoO7VZ8UWSpXMSsOFipax/iq2VIt/CN1TVSMHLMa/RzVZ4IDx8aL0CDd76VkTkTOmRLoOCUI/Qquebv3MnPSftr5Ri8RRd7fFcflUq82K6ieO5E6rOuTny4/wBlTPZ302sgDCLJw504g6XZrOS1HPwYV064g9oa0/B4ooZLugJDaWxtdqkm4sXfhCPbZrdLL2rH0xJoA5xasVmtS5BoDKhGeGzv2IZpz/yehHweP9KEd2qxterYnPQvttTUKVorpLVyshkwhZgs1d4xtZNyKzNHFw1QabNGlulQSzmUAq6S4xtXZ0KMVz2kD/z19q5Ca9dE9t/NdgL3+/p5Fx856+J7b+arEZxFDYt34K7BaL7uhVIIVgrkKD11WV0zmN+gMEWu/ht06uVHK52v2vxUkWHmr1V61tiOBL37sW9t16EtwcaaIEczv1XVOEOLRvVXfiiOXi0etw9upWZSAcXODXsHTt1uptKY5JAaaoH+yoTUGarLF4a1qS0lFAxv0iOp9PihmZYyOvO7LNqXI5jkxZ+CRR8OEIb+O1a06VWS418agez3t/dTSuTIs1AKKB3SYR27rvark3kquAQVUjFdnfXostTyvo8cbFPKtPoo82wfeqkvRXfw6bEeVXzXo8CuqmkdO3UjAObiRL0tRmQETTSr8R9sm96lm2pO/wB2pDJtVAwb5JwLFJ+i4qR08nxWTO1UVc17VskPEYR7z8VkTrcQXij7K+muL1gJc6x1BlKGddRGPhSyLJxV5Og4tVjv2WqWdECC522sz6X70r7OemdJvRNCHPazvZaMNgz41DV2rKPio8Mua7W9i1T+bEfRxDPDRVdpq1N8VhTA4vFdDHCuAXFU6bXe1+6y1Ys41+vd0pz2nKbZ++nJOdw0ytgTIuv7kKepCoSJNalYgxWJWpJnZAJv5UmqSZknJAJ6071pxZJ3QDb6RJJCgHZM7findMzoBM6dkmv4EmQDM6dkwp3uoBMk4p2+WSdAC+NNaiESTMgE6F3RW9f3Jnf+ZBWHTsyZquqpAQIMGRQmDOCkzFRuqSEx9VC4t5Ob6VD9tlYNv5fxVeQ/WoeLW3IrDdceX4rPJpi7H8msQBmp6reAG97rtZyEVFwKqtq874FsZR5qm7oHzdei5Mj1StJ4tTLz/L1k7fH3jphRIRQs5WGLUlkeZzRlX8PBamV4YXb961Ypww9K6o+9Eu4jKavSaNEKLHrw6dS2MmzcKY4qmkllRAhEFyEX4ppN4sCPWd0RbxSslOZVJl2Lmpq6RDo0squSzrj1xai5FPGaFNZyKeIfermTJeEQDFK7TsS3JNDW8mrBAwCvdLUhthRbt34rPyhlM6xl5fd0WrMY5qVjjMRVMx2u5a6a0/JnRXV/ZZMeQL1udq0rbgTAzkDGopyWOF1k5dFlNzcUCmxCBSGIWXIcNYudmpUq9jea6iZcKCuctrrjOEkaqPL3Lo/it/HO9scqPI5fpSDu312szOYRDEK4jI7D+dJciKobbdGmxl2sKT9KPOid0daPL7PD0OUlc/NZ0hurYzBwqTqw+5DLwhl8PIqWVcoV1QoWIlhe621qNIyhHDLCRe+1VhnQhHmot3kWHCOPCv1F2bFIUOLMGMWKZbLLO1HEpn/Hi7oU5PfTP8V6rzdESB3RkgdOJpJmdK1MzqpCpyTMJpOySchE7pnSZ0nTA2ToHRC6Vg2e1JkNqViUAxZOY0nSaC1JnVATutPg5AzuUYdY3YVsR+7UstiJdXwSgUSRRzulFe7bzW1JXo422fiMdJF71zmW41AF7TstPKsXNR4dO6D8ut7feufyyZ3QPFZa/a6itGRFK+usyVECVkoML/LterZbpdcrLw87Hhwt4zZvF11seVqqv0iLPaqvpGPtSObOLnKt1nfxdYMyVcdasemFAiUfNixTxpYzs76dbweeF+a4edGqpy1PY+tSZSzF24Q/b0qHINf5og9peaadckr7OXpmTrwjwiV3pQZIYfziV67Y2ja+lkcyNCjyU36RLsbzZMr7dHNRZc/2WzpZDImBQIlA0jWNvg/KoJt1Lkx+JiYcY+TrORrjd1YdvPQuNmscTtLzXaOV/wBzeK42d9fE9svNPBecRy77i1JUAwUVUrNlGuda1a0tXQlmjH0rz9eGjaytyYGZjcuqGbqIKz5R81pSAqN9KSRYNAe9R5OY/Som7cHzdXo278soMmt9NjX9gebogajNcFUJ1rmDatVhKjGWFZs57ZXUWBeyI1GS4Zdc/N1Od4CT5EuZLh7w2lo73U0RvxRkI5TLMHj4J9dvNFD9hT5Za+Ptj5qMMYqsfSbO1CaYxPD77U0j6kv4j/BTTjX0EmNyJ/EfyZVAsEB+ixAulp0X7LLOhZM+3EFu6Fr2VwPZ16vHSsvKGAsOp/BL7K+kvB06pKIHMP3Oy0oj8QOEh0s1ru/ksPg0ZZ+NC5wW+DroQGsCvXdVldnmjL2eF3GFPBxZdnvZaEvECLAhlzgbxbWqc6wUFRUiyMf0Uh5hu3c6c9Ce2hH9QV8qiBunSz9GxY+UWw3VsM1WACLsbWs+fhmNVQU9GhTvtVjDitzlG7KxNNvquy1xc+U1RJ3Qs6K1O9FKe1K1Jk5JDkZ3ToU9v3kK2TpNqSbUk2pAEk6ZO6AVv2UkmdIqkAmxprfaTs9fVQi6D0Jqk97Gmd7iTugju3nqSZ0zY0/2kA9pprEmJJkAnZM1zdvIqkLMg9E+6mTobUJox5qOGX4IBxqYUCDZt7wUsBv5m8FGDfj3qSF/VrQuRbkm4+Heu2spjb46bdel1HKjfHtaxG79ft9+pZZNcXTcBgzs1MCO8wfHWu8doUrA9nauE/J3FEJqarMdQ/FdRlOYKaqhB6tcPlx/Z14ZSY9LTTMCaj0VVEKoZQxqDJuT4ufzplTTqsWsEoFd+9ttUXo+PIpN87AGk7w61DlcRPNwq+1SxIsrAu4fcnmCheikXgkNGMYQQBGjFrdVcoTmYAYUI8XkrEjGGLApIrypZVYBjwxMcKc/6LNTo0s9wot2oWVhpj0qAQRQvFyKEXhZwhK6JNoQjfpGF8+Cq3SZNiydECVneNqpLUt2Yj1guemrkSHzt5aEPKMKjNU1Epym+xjlroM0MLjKb1TLgOE8PNR4IHi0+a9BhypzF/dJcPw9g5qdgh0a1r4b3os8ftXyIVc9BCm9br8V6bkyVogVmdJLzTIAB+cYO9q2r0oYlwb2zUjzez8WkeVo2albvYsWTcCMosW8Qq/MzUKYql4vd2qjIRAAyhEs8Z0Mst1JDMose+N3V/dWDaLAppvCTt8FXGEVeO7sVh4oBAGFvVN5sinjHiDvfQ2It9NYvTeeA0BOjJ0DurxZ0zJ0mSVESSSViAFkndJJAJOyTJMgCdOgZ06AJk7OkydhQDgJmYiIXisbvddrBb0WShwIQYbG6bFzvBuWzuURO7TCav7T6l10zLwooDCEhEhZrXtdTlVYxQjRIUUCuVUtrfY65bKUUzjlUt6bP0eVjdZ37FzMwdRqJ3V5VcyBCzuVIPNC0/BluTEagIlVV57KlS4HAOfjTB7rMDcml9K2MqxawoCn8VWV0WMc/lN4WYubyxjdauViviFI3W81lEyeBZOr4PUfmiH2l5op32alFwe/wuD1jPzU06xKLexPTJmsCDJX+IxN64pJl7m6hySQ/nEvYT2GtMUc3YiyX6iJ7Y+Tpo7XEWTn4iIPXHZ0Ok0w9rVeHvbVyWLkp310TtLzddWz3B9p9C5Sbfj4naXmlGmYJT+61oT3KllSWAri15aggoU5+0Y+gR24ge0fNaUoXzYs2buwO9vNaEg+7SNOxRfSmhEwCZCoMm/rUb2Q83Vh3uKvkxvpUx2B5unA3IpcQPYsiOZ1ktWJXRhu9qx5t/NFDeyENeSIdPKf9To5kSoVTg9Gi/m6HCrpEjKx31a+lXZvd40e9mToc7l7AJHyj5soAas7/wA+Kky3FI6Q67bNeltSFnADEywi/InPRVUmmvkKilcET2/gykykxjHrpKktNr26W0qLJjHFCNRz9vYqhLglQBH8Fkz7XIlPI+tbzwaZWJhKprbWsdtWjvWJONXK+OrsQV9M7IUSjKMHrO4+Lf7LpSDOnQZZsfnlXIQCzRiXNdn8HXZVVnWO82htGpPJPjrLn5cRMqKvvfgquRTpmokLnN72WnlEKMZ3ia3ZrfsWPCLNZRhnu1t70sVXqull3v4qbnZbZsVOfAwMutp1NoZ+xW82Yn1rdCDKEI/qiHRYzkdqz+2v05iaCgyhd6prVyjDGsfessmvrbGubOGTs6FmTirsQdkTOhZIUrAJJNb1EklHtwp7UzJ7UDkTJMmZ07MgSnTM6T40rUGLcTWobE7Og9nbnp2dDaiYuYCC2dknupnPmJO+FAIU7umZuant6qAd0zOWJE7dRDZvYSQdMVHzypM2LqpJRHQmnFlLDcFECmh8xCokDAPWdTw2Ci+oQbF7lPCatKrxW5bHDu7WQxC+e9HLCWfh9azu0oItXMw/3UVo3OBb8fNU1XWF/NdTLFFix6YQkIkuZ4CMGfmh3SAPN12RRoEvAohXoi4/L8m2E6QtN+ixyhfFaEnPekXRGkhWG8EjMjvXnvdClYo8mYmOG1ZWSxpLY2Z+RhTUCjDE5VSjQDlZXNFFqp+bFpwZgIsqJDiLWq2U4FUDHe2KN6rSzcUskQiix7hUiOtT5XlotedG8IsswXigYiBU6bHfZ2rQgR6qhKPnNlXL4q/tE9aUIcxf40btq1QiwIUAihQrxKtEyYJ3uckcQ4VMIAwp3VKSxHEaLHqOj7XIrknJcRUWJSSIGH2lpBDDeU26Vjj91VkiihUJBTyLivyj/rsvc2LrsoTJQsOHauK4bxqo8uV3vV+L5J8npTyLR6bDrq2LtIFdfremxchkNq8owetTqXenJBuleWnlvaMIyZor9e8KeKcKireRTrFLnSY1Km0Su8W7sUYjKarRgQBiwBPOkPaieLAhXMRaNPeqrzn0W4KGWi5/GFJC6VhzJ5C/MQm6P/dRuy9FwfSMkNqIkDstIindM7p7CTsCZBdk7CpBhIqRSuQRMyTsprBSalLkELMkwqZ3+dCMX3d3XqVTsKzMaSmcr9XclZ5oAElKMMC3EUCARxxhDvOzJXIR0HBSW+ilFP8Aavy7G1K7NFFCkYR1D8LVNKQghStAh0Mq81jxYfK1ZZVrj1Gdl2PcGFQI1aXXPG99aGWY+djkXd3LMtvqsJ0i11XBqX/RxGN0jN37mUs2JV0c3pU+ToWakoMvVsa3ZpfWoZ0qDiXhuvrUZVePpzmVCM45YddngqDsrc0VRkqz6lrj6RfbqMhf4RBubT81LOPhv9zbfBRZA/wuH9vzRTizvs56Zs1gwVIci/4oXsslNvvpZEf9KF2fPmnPVH215hq9+nxSye/ERO1vJ0o74u9NIYIna3kpjTD2nFqt7auYj4y7X810rv5/guZjYy7X804vI8kw0d61oT3BpDvWRKLXlhuYqR5FGftOKOdI82NXPHzWjJVUFf7vnYs6fa4PaPmrkm1SX0posVy+d2xR5Nf6bGv7A83UrPcFBkpvpsbsHzdEoas21crjKqxtqx4jV1V1eK247XO5Y821Hiihu8HWE8iCJCNIufRY9qnjgGYuy93t06Nqq8HHoyOPtn5qSbrMBrPl7GbSihzeW3hemweaLjq06e9HEcqMI9GhRZTrI4f8ZvNHMHQF26JaFU9FUeWDLMDWQ0lp0N0KlktzzEbdvtbZr1Kzln1EGF86GVbJBUBMdrdOixOFemgAnmLnGUvpaux2WRGYqIlfT2LXgiBAXc+tmdlkzb3CvcupH2VYROuolIlclBLFcb3a9a5Y/WEuhyEVeTh5wm4dzrS+kYXtoTg8RzarD2curQsCeh0dXRatoyIoFFRXXssWTPtcE1EaZOgA/SIIxd0gZ+90UwwnAIBpIsb2Np0a7bfJUchRasnCPMdwfsV54lygRvDb09qzy6q8e8WHlSHixare9YsRdHOQgECpvVN0LAmWKugt3UtMKx8kRJPqTMlatmR0mSdJAEkya1IXSuIEO8nZkFqK1SDshtT2pm1oArUn/mStSZ0AySVqd2QDpM6bcSdAO7p0rEmdBwmp3UushfUjZ0HyKxPSmckzMaByPYmd0kLugVILKUf5VE2BWAuoOJITKaFvKOG5KaEOIqxGnZypVritQXDPji3db7dvcgitc3btvbtRSnr4fahP8fNZ7XHQ8BBM481TSJUBp73W/ScKaId5Y35OqPSpzd4sLLe11txYVc6Qia4/Jf2dGPxSQ3ijVReqQHE4gq91SMBQrhFiVWdi1Q80A3RxKJOzt6PIT0WEdA4bVvTEMzgV14m8Fy8CEQn9pb0rN50M1FKktSMsRjl9VE8rFC8NJdqrgGYj1kteHKgdzO1dCrTcsQ0qfS9fcWWjhRWGKyxVpohhQK6eMtVaYmcwFzwVT0vP+tTk2WVkbEnFilTzVdjzBnK4by5+AUWBHG/UJbFrvEOKFKWU0eN3GXMnFLF2LmOG8Kg5fsXZzFEKBfp1964/h4YHHl+bY618Xtlmp5AKmdg0cor0KDDiiedMipXnmQSEMqQa92nyXpEeYAoFI3uxPy+x4/SlMR5eLNZoryrTcGFh3lHmIufrFWDgBC+kRTqJROlWbQwpGKdJ7vIgm4Ho51Qu9WAyjxlwaRTRZwYtwg5EdlqPG3QGykdRuvRjgqI0wNWkSTLVmshDq38PKmcTveaUI7lC0JM4Q07xalGV0qTbKIvaQsS7KVKFRSBl2WM6smVIcUFRclDKsdWbpVwrVnuESlCXnTwy8YvsOuwGTypPnxQlDp5tjWq8+Q8ohAz8Uhutqr0qLnJ6VjhbHDDk6fo/VyHbpsbzQFLmF0jpq2dK6soMwR0BCKra9r2aO1VjyKRcbFiwRqfTqt7UpnscXN+j9ersU0GWvrZmIeTpW4UXOF1NOlZ83My5eqTltLWlaKYhhFXuD0MpiaKYPcaxuS11kxTMsS6zg5J5qVh84uMfZr1KrCntqG+ap6u1YmU43rC5zszaVrTsQQC4d4tDNr1rm8sRf2WFZX20vUZM2dR3k0lDzs1BDnG3mo4jrQ4OQq8qQ72FiP3aFrJ0z911IHcI+asrKr0hE+eVahQ4VdN7Vb827FiZWicWPtfis77a+ox4pVqElLFdRYlpj6ZW9us4PS5RclwaTvXvNTZRljH6suVrFHwcjRYWS4ZwuUm96Ocm5o6q6auzWscpdtcdaZE3D55iPc6Lg9Dqy1T0bduhBPRopfglkAzHK5FvC2vuT1dUutx009IZq/VDKrkd29ypS8CgCvD3P0a1JPzs0cMgMip7lXlCilDKurW3koxl+2s1sdPz3rmpnGXtP5rqLcPzpt1rl5p75dr+a0nsUMm/mtmUdYctu+0tqVc/5lOc7Rj6RZQ/8h81Yky+bVDPt5j5qWUqxh869KX0tquR+5SZFf6VMYdQ+bquL3BVjIX69Gpu6BxdrpbDWm2uXe3WsWYK+V34/LrZm2i0fs9XI6x52vePDyNYlUtng9mvzJBzt0iM7NTbXUs3DhUbwj3KrkSX9KyDD5wRD19rposfNBmotRDsduXvTqmLlNoQnDv1VRBfY+3oTR3DHi0ttTZTe/D9seTVapTa4XNVT0mqM9EMwpMButZtUeRyzpzA0c3k1aUc6Ps7HUWRa/TZjFTYNXinC20abmIhp0aLFkzjYu9bBxChVDCLkfVbp5FkTUUyxHy6NCYyYUTGS2ODhHRGhey/msmNjJXcgxCGdo54O3gtL6ZY39myY1h62HTtbboVCbHiOd+C0Xc6yABEiKzpVOZhRQAq7tXSs2tguCsTjpiXLeatm7Nfmt2FGzWcLo7Fy+SIgQMtweaT0P3suqiwYRnnSAah0Wa1Of8AVYXrTOMawK9V2cr9K56dC+XeusmoBwjvlVo0aG8NC5zKoXy8UsL2Wc2ybUk5jfTLojnJ+untQundkwTMndMzpyZAM6VvUSFO6VgOyTOaTJ0tUGZIWTOyTMjQJ07prEmdPQGyVqTPcSb4KQVqd2TMyJ2QcC6Takz3EbpUhM3VFCTGia+kzphHeTuyJ9aZ91ASB8dSmD57FCBc5WIY/j/ZKtJEkN7nxUkBRwxw+XQpod+q6lVyrMKnPw6atiE/i/TtRy/rx7WTO9/x81DSNzgkRD6UQXdAYe110UQgMxOFVVYsn8n8AZg5wSDcDzdbry2amiXF5Pk6cZ+qInjlTvFtdPAlCMyvw+kbdSmKKFBXhErFi0Rc5EKshIttqJNll02jlhCkRqLldZmUyPP0BdpUslNxYEAs7e5OVWYsMZyBnQ9Yn69pur6V8kRY4mUWsiEdjut2CcWYCunZaqOTpQYUDjcS1RiwoQDXSOhRld3prjLJ25maIvSiHm+CUpCrPOnhFaGUocKY9VSPK6qhJ1QCoIk8cuk5Y9iyZECLlEgrqEdS3AcRw7yx8iQghGVd0ulaEWNQdHTrSyVj1FXKcKo8V3kXJcNGvy9C6PK5kJiQVU7bFy/C6JX6P2K/H7Z5o8kfrUOsdg+S7XJjxbxYuhcRkRjOdh372jyXe5PbNGVQbE/LRgqTrxbxGdPYqMo8WKZVHUPStSdEyquqnk6CUIyrFKXo7DE2aqujqtVXPGR9+tWozxQj1QhK7o8bVelZAMwJRRppZlO9FxeNHQoYilNlBFuL0sY4aFhPmomhHzCV3Jt4FqQoNSdyTwYIQb9F6pWYEKaGmjd5NK3mlIRbokSmhSAbim3apiz5KYjwr1JF3fOlXxysQYoReCnOSMwoop6W0P7kwZPmtyKX22tR2eoGFluawQhzf2LbEzZTypF/6iMXub3K/DkZjmwSLwQxpTKmGFmYPSzWuouNqplpRivNGFZEXTestVaZGVK9MTl7ka11dh5EjmZHNRyidGplpwMlyULDJCXTrTmIuTjokHF6LKxI2naKzTCKR3xp6OToXacJYceEAgB5uGewGstXNmMKFufP4q50zym0WTpE4s1DExu63q5G1rtoDUbvLZ0M1qwMi1RYkSPhp4sOTpWtMRThHzaWsf4pZZaGOKKaIKxw3W8/iuUynFrMuaTu+hbc/EogRCLeXMxyxKce6rK6QljW1wUhVTRRexvFYjLpeDIUSVVOJ3fyZa5dRnjN1szJjxkUy3KG7bNa5nKp1ngwrcny4insZlzk+XHl4LKTtrlelE0CIkLLaemNdZwef9ECfSXmhnr95ScHG/REPtLzQzzdZZ321npkxse93IchkX50LsdSTTeSgyK36ULoZ056qfuOhmMCGRwRPabydNHc83fCkUco2Ldvj5LNrj7G7bl0tq5mZbjIna9viupZr49l7SuWnMZdr+aePtWUQy/xWvKPTT1mWPLvT1tK1JIuf2MjP2jEU69wu1vNTSXsfzKtOvxHh5qzIOo30tpO3EEeEdfarGQn+lRuwfiqzjubova/S/Ip8iP9NmOwfikUbcdh9yxcoMH2rehbBjcrWNOjfIO9BNvgj/hF76w/NU55sUKiqmI9j7dKucEG/QpUfXEq+UoZRTrG6Nul7dFqFa6c9lC6Y+2PmysHXWVzlsUOVaAMcVNrdltrKaM9Qd+q3YrxTWfPkRHu3e61DkJ/psxu6B9zqWeFQZD/AF2N/DbzThfbXuGZYqRbY7Not6dix5tyvc2122LWZjM9662ix2bV2rLn/XxN7S/SiHWBGbjy7VJIHROwS67IJj15IAe+tvph6rrib2qbdLtydCrT0Ma7gEOjarMM64AxecDeShnWM6TzVI9tutZVv9MCbemOJDdssfwXaQYmdgQ4/PZjbXtZcflMd5dHwajZ3JAjiIHeHp5NiWc3iWF1lpfmwqCsBu07NmnaueywO+a6J6ClSDmvp02WN2MsadAswV3xWeNaZRzUdr6jdWJveVddOPpy5TVOzp31JMkqIzpOlYkzIB21JrUrUmdAK1K1MiZANaitTWJMyATukzprU9iWwdiT2prEwpA7kkxJ3TOyNgVXMStr5yZk9iQE8Sq5RsZmQmRidJpmZM7JgdSTl1UmGrdEUySko1XVYB/JVYWNW4TeaVOJ2cufs5EcP2EAb3OUsNRbWkWJb9aEelulJ6/PzSgNx487R4J3frYfxU1rHU/k8L6VObvFh5uuhy2xAFYcl51x3A2YOFOxKN4At8XXZRWIwIDvVLk8s1lt0Y3pkAR0DFWlKZqLVUF5VIsGaG6A3R1JZOM4U1xvy6naPV7RzsuARxC8rMrAi7t2nYnyhFCscI6VNJF/Z0d6VjJsUSOe/wBiUyOdCCFd3aqeVYsU/wCyGViRQpCLvbUtdbVvvS7VC9Veq1KdiCAdNOJVYsSFK8aZXuS3TasiZypHKPXhp1MjjaLnpvRWCKdcIM3EVQIxlHzUXEO1RyUWYmoBRcJKSTlqTriniT0N/a3FpKBSY1ci43hqFJwQw6NS7GPNQoW+PQuK4cxxix4NPI6vxz9kZ2aVsjxKJ2GYcreS7OJlEiOGICIrhckv+kYfay7KfGFdovRLFXknaMLV6DNX+cKu1AUCsFzTRoogVxaGSJgjlSqLb3ss7Gky7acKHWdR00qlledKFxQXR5VaGPCgXDWTlcgOOJhe1eaWM37Fv8eVk1xRBAixTurRkpCLOYAKkdb2OtvJ2QjAxMQL2zayx+xl3XyTFyTDkxpGWjwMcIi6R06VoC9G6Q7cLrrIGRYt0K9mxrUI5Ml5gyhQsojEibQaxrNSy/O0nhrnAjhzqfFloykQSATrFaUfIoSoFFmCiEJOzWs3jr0WLVydk2FMAOahFSW12ZhezkRP9GIvhrCGLC54pQ4we9dWXB6FFxS5CPRZaqrcF5WLVmjjdOhmZvFXP9GNRfDkyIUfCH/irARKlfPgrJiAn6YQ9lpPbyWMocl5EA44wp30yTz5M0sZ2NXbbbbZbT3rSebCpvhyV3MFPBOEt0+BsLdnI3fY+lRHwazUAooZUGkWfWDO3Q2hP82JfiycdwuIKIdHTrXGTR1nmoQ3i1dq9LyxwbjzkAac3G1WO0TN69mlcfGhQAyiUrLwIY+ju+cdnrdy2NbyJTOZXoXC4zs8hCOXgQ4Q7llr2bdNrqKcjEMMus6uu1MCv50sseYjAZlvCOtTlRIq5Uj3M0GEbP7rFiErU7EqNVCda4RGV7JnXYZLE4GToYBzBZ+/S65GXDOx4Yc52ZdsLiNId/cyM6fjk2pZRi7oXb3eucmCrMu1bWUYl8j5reawohEpxh51G7oWxp7EzMtWTqsgP+i4Yb17Vt0qxNQYomVVI1bHNlV4PfqQ/adu21bE9BhUYRqsttXPle2+M6c1NwzH/dlDkj/ESK7q5exX5+GNfVsdZ+Tg+ml2J43qlY32hHFATrpEuX++xMDZoKQKq+1rt2K7xXoo3btjaO5VYuavUVFp16tiiVpAtjxrm5t78TtfzXSQta5uca/E7X83V4+zy9K0BlfhHf8ADx/BUJV76vDuknl7ZYpp0joG5yWqeRK/gve73KrMvxA9ynkmMPgovpUbFXECeH8U2SHMZqaMdwBfzUQRLlNA0i6eQiUenc4oI2N3ulIKuvPxc2J8XSTWNpf3qgcWYMyGLhst0ctvkrQwIoBTRUOvW23YqUUTA6ju0tZpdtmxUl13BVv+Wom6WcPT3Mniwx9CzRneHHr0W6u9BwS43INH+cenwRTbBROF/mN7mUNY5LKjlgO6QxG72d9Dqwb3FXy2N+HFr2s3vZTxKaCrxK56RfanOvc3dWtVsil+kIl79ns6HU83gUGRmpyoX8N/Nk4m/TZFxE/2epsezTr0LJm2rOJeHatZnITKnk5GfRb0rKnb8cj6X7/BNVYMx68lGWpSzLceSidaz0wvt02SoleTofVtF+5TTAhmMYjtse1yfo7FQ4OxOIiDzXZ+59a0XvhQFV23U+jTrfSsrO2+PcYs9eBXuCUYqJiB2H+KqTTe0o+DcXNZUEOfaP4J63NJ9ZR1wMV6FepJrdFmtlQnApAgPkss1q+D4QpEu3Uqk7eMsPdYsI2rlJ0aTJU1qZVh36+csyxdOF6cufs7JMkzp7FaQJ7U9icmStAWZOScGT2VJBHYjpRMPPUkOXixfVQokTsFFpxXdE6vBkmculFEYI843bRZ2K/CyGEK9Hj5yHZqBrHd+/YjY0wrEYQYsXAJF2Mt+XkIGbzoQIdQlYwmVpeCliBLxYBZ0YkEQ1W6Gtfks2JGxoOTop4jhwe17X9ylPIk5jgCMwPKDtb4OrUXJZV8VHxNbe0P26NiCEU/L0nURDy2v8EtiRmR5ePL3IsKJDLrtZ5qOk11kHLcfN5qdhQ40PmRGZ1IUDIk/hlYkvEL6vSKnnpWtuOcaMadhXQzuQc1el5oS6Dax1iE5DUN27oTmUo46R0nuUpWI2TC3mqGjUpnH2Ub/Lp2QNGFqearUHBXzvNQXuapIT3x+bFIixBrr81NDbzdQwmU8C9D73RWmKeA9Ucaj/2UUVzNTQnrMauVmUR73WZ/NZLanBdgCaiGZYQHTyaXXVCdfGwpiqlcnwXCuJNB1G83XSZKhceQ0YVj5PbXFpSEznYlB7ygnyhQpoipq/FC7Uzo0XVdmpYItUXoWG9VfuMI2KKZHX/ZWIMegBDO07ED7w4UUKWCKGG6tLYiexlMwq+cSvxYglAGKGKzUs6HLQqxHEVq0mAAC/8A2SsVGLFEzPOxS26GVaaYTjjurRmTzse6F21V8pwRGmge1XGdX8mTQiAwAxWqTKAmd8Dpp2MsWEeaiCYYlrSk7CmKgvVF71GWPe1Y5bmmO1cWOI1FdWPwpH6VD9hdVGgANR09PauZyjD9PyxDgZ2HBIbG4x6W0vr7Fph7LKGyTAryjLgA8YbizWuzNp1aXXVSpV4hvarexVJrgz6BHgxYuV8lzA2NogzLG9jO2jQy1Qhy9Fy9o2Ml5L2rCdC9H+1UoYP0fOEYUjsZQHGjwjKir+yneaCOAwjDbp7VEFUo+fmL53R2KJmAaa6qrW5LG0qzPzICYwgw2KGBFCu+G1tfaq2mrcpAzXqhERHW1lnktGCNdwxiCNtjWNbauOlMv5cvfSoffDZWwy9l796h/wCmyu+HKlPLjHZPIzEWVKFLlmyJnsd2crLVYlMkysCVGX9FpILCdmhva78tq5KBwl4ShTTNQ/8ARZWG4T8KP32H/ois7/nyXPPi7XNy8WB6OWcpNnZ7Ib29jKWAMqMDNQiiFQ1OgNWjbauBjcI+FEUCAp0aeiCzaE0rlrhDAgDChTlMMdTZtn80T/Nkf58XZxZKaCPDGBFjFDikTxzOwyZtgi2xnUnoEfiQl4Qy8OE7uYMxVGzamt2MuSbhBwj/AH8bun1I/gpR4S8KP32He18QP4Kv/PkX5sXVQBn4U1EixaShkwtBhgD3G2vVyq/k8po4Awo8AiiabXBmpbXY+nTqXDvwl4UfvsP/AEA+LIx4ScLa/wBfh/8A+sH4J/8AnyH58f47WLCnxycULNFORtbG1gPts0PyLIGWDJs1DlwixCiRWeLMnGbS5szWMzNoZuhliPwj4W4PT4f+gH4LK4S5Y4Qx8nEc1O1COjRBYX09iX/nyg/Pj/Fbh5wuOBnJDJ0WmJqiRGO1mbazLkMiRbhRcVT2vbtZv91n5QCqrqta7vtdQS05FhAIBeEX0MurHCY49OXPO5ZOnjz40dyxp44VBEF0tPeoynRi013StUE9ErCkSq7ETH+janFNRKYJeKW6SnCRikGFacpEccsvo+RIWdyjB6r2+DLp2vBEMDG6z7Vh5Og+hx/SJgCIaXpss18ulWjnYG6WL3eCnKzL0eONx9qk8eIsXfqWVEdXp3HQBZzRsZVWl4p/siTx1PZWW+kDpMyvQsnxearMPJpp88YJ4sq1Mg1hJQzpEh06NHKrk4cX6oh6NigkAGFKwwOmoXe1tT63QThQiviWHptWV7u1yWdKc8cU90Rp0fNqr5EhnFyiQV3rNfJpRTLhvF39yLIUQAyhEMrokFjPY9mtOdSnrbcjNFEBASEh1vqdV2YooEZDTebkbY6tTJSt3jdmnSyowzCiJQdQ1j2anURciVjpzd3Zo8Vzc2V+J2v8V0VtVN3o965qbO+Xa/mtMRlekMu6vi/VG7yKhLLQlyw07qeXTLH0GOJFfwj/AHVuQJVJs6wU0mYCo+jjTHNUJ8nPXNTFyoSAWfTstdQhGDcD3KbI7/pGIZjdobR3pTo/bUOBLkA0Xe9U5uFLjUAhtZ7fgtVylaOt88izZuJCOqjlStFje4IkA5EK7+3L4KWONErEvjUbub8nQqvA4v0XEoEvXlb7layjEoDAWtLSvpymWAwnRtHR3qwTiUD50KvleJUY7t9vNlomRiHqhLta3yV47RWRNvCrHeEWt2aXVXJD1ZXKjFQ7Wd7K7PxzouQhHu+dCzskH+l712oC08iqQWtyNLxQO9CIasPSqE1BO9dp16X0LTmoEWKYmEUS5LTss8Vn5RgjRfjjd70G5ucamOVSgdWJ1uPLeUC0nphl7aWQDomiHng/uW3FM4oUURLvSzNZyrnclFTlGD7dniuriykXqiJaLXNlGXtr470xpkMXN18qyAI4E6J4aTZ/euijwZWFVVHEi5AWBOiIRy6yMaM59u1Jq4FYjdJmfxVSZvglkePnclwT5rUv0u1uhTcbghBe22DasrNVtjdxgZZh3K7yxHXV5aliKSIzIRLYz63XKuy28fpz+Sdk2pPYkzLq+CnBOLlfJ/p5kQwbXEACxiKzW9rqsspjNpmO65VmTw4UWLdhCUQuRmd16FL8FJOVMc7KxCIdsR7W92haAQAhAIQoUMRFrLgMze5YXz4xtPDdPP5bIc/F/YZvpiOwrUlODG9Hmu4Gs811hwg3Bp5bHt80UOFfu3tnI/g6jLzW+lTxyKGR8k5LkDqOTGYqazjNJN0t0qzO5KkJydhhJGUnBs0uZ6GdtljK28A+aVSEoBB1u5ZfkquEZsfg3NFlQoUrFGJovvpcPc6wzkYslNRIEUCGJCd3sZntbv1Lp4pZrAZQ4nLbZ5IGy56OBCcUSq1u41F2aVtj5GWXjYEOZOLT6RFglDJrGA2sLxbYihEN6FC9IjELaG0EHcoZqPKlNFFCVzhE+22zwSPKMxRd4seQNCv8ifxrUOT+hVURJUq9LV2u/TrTAcKFScWYiRKd1mZh96olMEYXj8dKhKL5qeVq5hI1pmdhRafo8O7qr0uqsSbPDWI7bljMqLxqAp6fc+1V484IXK6tWhkcbT3IuRIxb6wpkzz8TtdWIkxFi+qGntULQTI73etMZxRld+kTGpXevd5FKMt9pSNDo8FWykQjfTs2LrdCnEATuApbGqg+wSdxJG4InC/3Mg+I4BCW8pgHmU4nfXsVeENCsg3M/FFVimgX449vKgtRwn+lQ+aLtqQxf5VnpbU4LMRzUxu8WPm66yQhBRnasK5zgSP02Y/gtr7V083EzQFThXN5b+2m2M62zJ+aIZqsN3V+KvyseLFDjTER81hRSz8fvVwTiwoYwt1LjNFLdrcaEEU/w2q3LMVFABT2p4TUyolQoosaKIV0qJ700mOu1KfjejxxIaelFPztyGAHi0qrNEJY+9VzcYpjzRZa4yVnllpqQoudC5SShmI5AFMUKqtSgkqoVRV3UTvncd5Gu076NAghHCIddJDpTyZZoyO6gczwgHRoRQ2qj0KsvRYztpwIpxauK2LieFwEGW7l3Q2rRy8i77JwHmCqpu/BcTw1/wAbG/sFLxe2mUmleXEAmh7W+XXWZ+KMAaKRGxnXLAP0qHc5F00e8A1lhZGfdLHpJLmcXElDYQjkBIsnYExAZRyPdFQoUKCJHxqsNDlypucnIogjbgBV0rOnsoxYR00U6WbT2p6t6ibpiyU1JHvEP/wu/ktAJiQD/qB/0CWWAj1e3QpKzHmro51nPE2JKdyXFqrjlD2aYBfBSvO5Lro9IiduYexYwRSTtHNHKj8cdBDmcl0Vemj2Zg/gylKNkjH+cYd3Zm4n4Lns8fM8HSGOSOVPhG2+UckD/wBVE7oJoHyrIAdyLGL/AOEtCxXifikEU6/Z0o50+EdVAncjFjylDEqdTwYj/BTNM5G//d5f/RifBlyWfMd7d06kmmT+66XK/wBH446x5vJH/wC7S/bmYuj3JposhzUqUKLleCUOy8LQ4rO9mzSOtcv6Qf4pose5vcliVyv9Ewn8c7OykeOZUQMzDF3obo2W260cjkwa+NAiL3LUJz3ryaEV/D0pXPLSp48Z2OHk+BR6qH7k0SAI7g3exWqh4vD3cihiP1CUTbSSfxSej+zN+KawKPnV3I3wVDVr0oXH56FSakgQwi3Spp5LbUbyEAf2UPl1JpZgAx/FXGcPNK7NSeFLhTTCHwZkmD+GKmigozbdqRtVmOugMPs1W8tiF7mMu5O7Dz/d+Kd2hdb3KkJAgQo4Xwq7WsUcSTlw/ZDeVuVe5+0Lk1ak0RhPq9ye08VMZSV5g1Wq3L5qvNUXexkNnPMeyxHLY/drU5ZVeOA40vC+qGrsZQRxEYFIwhHS1uhmV826qpzJeaeNTljpWHB3rlJt+Pidr+brq3Erv9uToXKTTVR4na/mt8HN5AQCVsI0LmqrBhkW6rMKXPmqstIxxpTMYSC55KaUjQrvVZJ5b2lMEqp3Fcalaal+f3aVPkWdhQp0ji3Ro0OTO9tjqu0rxeFWJaBiu1KbYJjWtMZVlTwRR8FVm5uXOAN+8T7GURQeqhOEV0KKVO18a1uDOVZWVkokKLMZkiiEeln1OzcinylliFFh8VNQy6rOsmVl6oHN1pRpSjB8E9wuNUcozBRac1eG0b763fb3KzEmBzdXGCViE4GHtbsRnAuJzKFwrMmYkUj7tr61DIwyhZQzpYbHts6VqHA5yeFKlnyqD/ZPnD/HUcaYhVjQEbp0aPeq0xGOLT9HLX0LQOUD7XahOWuYkc4Px1hxpY4sar1Y2aE/olO95LVOAR4fnxSGXPfRzP8AGy/R81SXN09K2HmZeFfi1RCJrX06kIQAI6ChF0qwUsPV6OxLnB+OxRjZShf9PJ3i5WWTNPHmIlWaJb8WCAh/sqxQ/wDKLVy6PBOZ6K+O32vcESiwpWNCoEiE6mY7LLHZX5mezVQHOQ4Ph8FnycOsCEvwUZyML6oS2Jcpb2qY2TUVZ2egXqIsSYItWjR32rGaGRbq6GLJwgwwhq5dDKHN0XKdqfPXpN8dy9skJaLzelepfk9L/lqDC3hiG3vXBuNe4XvWxweyxHyRUHo5RJc3tdm1s/KyjLLlNHj4+Pb0oCuUGPtKGNIyUfdzZcraFm5N4QSE1DHNTAiWqg7pe9agxgMFjcV8kLZAOL+rxRIeR7q5+fjQJOOQTEURiA9ljaX9y6p4phAKkyHRhXmeXz/SJV3St2d+ntRMdjk14vCMIVIwoRF0uqcfLk1MVXxh9n91hFG6uzu0KI5mmqoruzYqnjHPS9HmCi44t7pdVjiqic+G7eKzYo3jx4uCFTVyrSePSLlL6XDjj91QnNQhMrw6tLfgq7S8eLiLu1KSFIc8VUxkT3QFOcwCItSG2OXVV0JQRUjwx3ak9yHMb9qOYLfIi2KQZcbt0e1XLIXM+exM7/h3JbHFDmQw/FRsAdYR+CtGwFSKBxH7SJT0hZgScQ91qlKHh96RN938E9jSu4ikL3Pm1SFQeMEzQx+6nNI0jH+lPjxipKOf3JU/Z1d6Y1TM3O+ehTQN4elMzfLa+xM4pWqkq3AeqONzC7bEJ3DHD8umlDvjzhf4JO1e6hTV4MRc1NRjo/Z2Wd62JuaKLhAqVg5BL6VE9j4rpIEuUfc4tcvk97a470rywfZpVl4cWLSXN1LRhyowgzVPa6CJDzHsrPlvpcx17SQIo5gQi0ik9B3QMSFc7NxIsxHrHCrEGJFl6Sr6HT4/Y5LU/ChDVc7VmxoWapLCJLVmIXpsDFdJVswdGaqqp0WunLpGWO0ED1ZU3qkwMYb+JFEgxYQUjhLeULCX2lc0zvXQ3Gk0LRqI4mG6jZ80FZnVESlAMjKsU76PGNeWi0wMV49K4jhkVeW/sh5LqTA8wQVUrkOE1f50GrkHyU+L2vO9NCE1c1D7rFvRIRGd/kWDDo9Kh9y6h4YFA7ksvZydKgOd5V2eax7qvOFEAj3tSExuJTtNWZB6A9pUsuQQi0lCG8JNbqUMKJFvFRUI4danhR4pYx5EF7jl2H50upLnzoVcSFGxlz6vwWm23FYanmox9gvNVhfm/wB1JWjZaSs48357k70c3zUbF5JxLqFd7EtnpMxD8EmFROYc3ktUgxKDwXehMaO4omEeYgznGf2fUjGIHV8HUlxqQAw4byI4I0IBOj/Z0RROr7nSpzFAcMetybEIwj6vutsRGfzZypmf7qatDcLg9XpQnBO7h1eaNj6qJyw4tmxLaogKCXM8PND6NFPml9pWbfa9yB2DmRPcl2WkUKXITHztVloJUXKfxUY3b1ETwZTQi9rwS3RqAiwOryanVd4P4bdSvxXw3S9yhivcwEnujUUngmPWFNmCu0CrAkCTGHw1J7M8uB3U5wy6qlhFhRFVztqOSNKjhRTzk8IL9VCsu3s3ulKG/s+KW1SaGzH8soIstncZ3bVbdh9oibuRM3NBHLQs2zWkIXW1aHt1Ki+S5UObV0k63bFXceMT/JUcMd7ZzSMD6oe1takCUhV00XS22K27dX5707Ge4OyxFzquGKu0tLhzeT5dO0pC6qsuRXaB+fxTj16vBLnT4RUzMIP9vxUkCGPNvKw5wt6r7jpMQfLOlzo4z+IzbqIDhVXVOThXvauRDczmAtuv+6ORahS8EBClKLA6/vU8CjrfhoSNh63JqVTJPGfxQYOf4NpRs1IYbqmOGA7/ALkzMKrZaVnHqeaaFdNTGH+/QkEOmorpdmtLYoTUURrnVVqwFGQgWH4J7HG6UTh1HvduhM0K/wC9XCACpuihYAvbo6U9lxQw2v14tCK0esOlSAA7pI82HyyOQ0qxS/soHAq+7pWgUIL34Jwhj1tXNT5DSrL3AoMVIRBzFYCEO5V4JGAUb3glchpQjuB83XzVXtL37GsWhFhwt2r3KBgBHKFxQs5V1AtGSACgc7S+tVnEOt4K3KFQGOno0J8hliUeQEk8vFyjJ0+jzRDTbxZ3m96tMY7ilBw5uxG/4zsSS/CeOAUTUqVWq2Hpb3rlcqx5qPNEYypUlyuy6OLLBiwrLjAInj2py6LjthvLT8XmiPQnHJZbxe9bRMHs7HQuI7hq5mOE+2bCyeIbw9im9GEQrovK5T10rK99K2qmMioIHQIUbUzArTNQGMdvShf7Jau5Isoru514MKT1fFTPjKoO9KkEy1VcjxXEL183p1K27VBfTMELmlyI2ciownveNqchLm9ysOAF7KCkQ53IgXFAwFzEnYOcrDN1MKTDVVWCC0qGG4ms8lZcADAk6C4obPJM0Prly7FaGGB4OVE0EE7locKqsJdZKiL1lpBK527RTo6e5WYGSTovfFTfLFzx5VhwAOEdZjSOnTypMVVI0kujhZKCu8WHotWjCkoELDCqp5WZRfPJFzw5ViZGlotcQzhEI5tmZ3ay110eTJn0fijNNQV3d6NihiSvH1Hh5Vjc+XtdwuLoGjwjCtZmUYhxzKFCK6Ot/goYsCKEqR1U/gq8kRDUVanHHV2Vy30T0jVViFFDHOwKkzwxLjS8ERRc0BAI09C02jSxk2MAhmiMRRzbX7u9tZV8mgEwFRhUVqumQ4KBGlRb2uSs+PGOXAoRXuRRSkUZioDukKlnQMr9Y/gqUgYDlEuaS1x9M8p2doNce8eHlWlLw6Ar96aYhCUfdTzrfRbqWV30eOOlUosWYj0Durl+E4/pQauQfiuqgMeYIhxbCXKZcerKg1Heup+P3oZellnpjj2suvkjGKA+C483+lD2tqXUZOYAAj5uxLMRZjQgwLMyidFwMStPGKiIfgq8qQHUcUKiJTjRRyr5qSI1WeYw3SEbVbPNReKUFVNyi6O3vVypsYIyMfnQf9YUYSMxX+xvf5wrKGUj80fHYnGTi9XxWnCCZZNccnx+dB/1hTtk+P8A5Ov64VklLzHNHxSaBH5sPxRxxVyybHoUwO5B/wBRkvQpj6qH3RGWQMtMc2H4pNLxb10afbdHGDdbDyM1R6qmrrt0Jxk4/wBVs57LFeBMcwfFG0tMcwfvulxn9HPJsehTX1BeLIwlJr6gvFlitLzHM/nT+jTHN/mRxg55NtpWa/dy8WSOBOfUFq6FhvAj3bheKJoUxe4ovFHGDnk1hlZr6otfRpS9FnKy4iJy7FktCj8z3pPCmOYXinqDlk2HgzX1UTwR5ma+qJYrQ5o71BeKIQmOZE8VPGDlk1Xl5j93ieCQwJj93ieCzRGa5pffQt6VQV2J9905jD5ZNIYEf6iJ4I2hRR/ZRPB1k/SuZE++jb0rmxPvo4QcsmqQRfqi1ciiKFF+qiXXa26s8zmv8777oGOaveuvdd0cYXPJpvBL6qJ4OmCHFvcVEvdDqg3poBjjcuN0QFNc+N990rjD5ZL9EX6qJd6HREEX6ovB+VZjvO82N/qOncp3/O++6OMHLJpvDi0YC8HSBjHcK70Os+qaoqqjXW57qEZuYPDFiF9t0TCD8lbbEQbpfcdPUXMLwdYrHOHUfHFyX3+dqdjnb3rvvunwg/JWuxHzSq7EBuf1RVculZbRJz/O++6IIs7XjjD3ulwg51diPF5pXeh0nKLzC96oPGnb1+Y1cqTzU7z5jxR+ODlWgzH8sidj55eCzHmZznxvFO03Oc6Mj8cPnWkzn1vB0wkXW1rOadnOfGTFNThVX43QjhBfJWtV9lM5LLeamhpvRvBMc7Mc6J1rnuR+OF+StiGdAJzIVjPNzHPieCf0ya50TwRxPna0nL2ULF1lnNNR71+IP2E7Tcf60vBVqJuVXGLF4IwdUHmYv7wXLqSacmPrejUp4nMq0Ge4oju+yqjTkUv2opFNnR62pHGH+TpMXtj47EreuKgeaL633IRm4v1qrgnnVkTPnoiijzyFVCm4p/tfhqRnOHgqHwZLjBySlF/BEMShV2mS+tH3J3mz5wo4QclxotxMcVVCm/8ANFC00X1sNHCHzWCiXN3Wgc/Z8FEc2fOh+7Yl6Z/B9yOEHMTkjCJSq7ThF9X4Mm9KL/L8GT4xNyX2j9ch2qWHNiOPlWaM2f8Ak+DJ/Sf4PgyOJbjaadhULPmIkIqi/BVWmj/y/BkLzBXQ4vVyMnqHLpKz171Kd2vqFpk+r4MiaZi8wfusjQ5JmY+Z32phExqwlVq0qJ52KFOHwZM87F/y6tGxkcRySMEXmD4snzcXmD95RvPH/l7NjI/TovPHwZRqnuU7QC5o+KdoEXmj4qN56Pzxu2cid8oTFFV3wZPVHR3gxeZh6Ungxce9rfShHKMx1deqxkbZQi9X7jI1RuHaBFLc96TwYoYhqFM+UI/+Xq5jJjyhNf5f3GRqi3EngxT3UzwY/MTfnKY5sP7jIvznMcyH9xHY/UQQJj6or2lM0CLnCuFr18iL86TH+X9xkL5UmOZD/wBNkay/py4rEORMj81cgSID/dZv55j4aYP+mnfLs19VL3dHq1Nwyv2qZYxtgwezTtUrVe1yNpXPPl6aG56PKl/8af8AP07+7yv+n/dZ/hy/qvzT+OiaJ/29VPajzh/VYn5FzgcIJr93l/8ATf8AFL/iCc3JeX/0/wC6Pw0/zR0kKIYVXFI5mR+yuYbhFO105qV7c2mLhLP/AFUryepSnhy/ovmxsdLHI4sAhwqlKBRGoLd96zclZbjznpBxwgiIWWMAU2u9q0AI5i/hV8bj1WNylu41JeLCz9NH4KtMwzmDKgKdKqhGKXOnF3qzJzlIFVu8qnVgl2vykD0eAIXatagiROPUEbKe7ReJk4sB00ERVY9Gp+RLj9q5GmWrAgESIuRZkvXCmhrC9bqXSQ4VGBY+WhzUcSTmX0Wc+10xv+CeaIKKDqqVEMoUSudMKqVHLT4zWCke1PX9La1KxLhQot0R+da5PhIw/ncaA5q7M4YGHN+K4vhOX6XHmjSr8ftOS3/1UPuXUSwXK8NS5hh+lD3LpTimMCjdsSym6qXSGbmYQ7/coBO4Jjva1kxI1ccrtWnWr2T4h0ZqLhRx1E8u1iauhnRMelPCiYe5RRoAxcStS0OFd6tiBuuUHKMev1Ur/psnbKUf6qX1W+rZZ7JmKrwdb6Z7rRh5Vin/ANPK/wCmlEynF/d5f/TVCG/2U0V6ftJzGHu6aJ5Sij/08vq+rZM2U4v1Uv8AcsVGK/k/kgC9hSkHOtB8qxbvES/3HRDlWL9RL/cdZbuYUh0+5E7n5I4w+VaL5XLfl5fkwOnbKcX93l9fMdZruP8AsibAPxT1C3WnDygZxP1WX8HS/OR/usv91/xVGX/FIMfzypahzK6XmyiVH6vL3n5HRlPlX+rwfB1ns/EYtvapWLmAlZD5VdHKH/bwfej9O/7eH7/xWd+0Lu06lLVh623ZqS1D5dLDzx/u8G8/ShefxcRB12bVVJ8O7pbUo4j1eOqmxPjBcq0Qnqv+lh+9C2UL/wCqw6u11TdRg/HlvJ8YXOr0Wf8A8iH4ukE2FFZQId3TZpVKJ7HvTw/Vl2N5paTzrR/OAfuo/fdEE4H7qPi6zxxkSkhufzalZFzKtJpwP3f3uhebH6jC/K6qQmxXtrJyRqL5ByvN0SRZoaSLbbst0ss/JUzx4gVW2z4KbLL/AEUu7Us3Jn61D7Vcx6Y5Zfs6RpkPqi189MU4FZcQV3Q9/wB6rA6EyxdrLPTSVoDOQv3ctXPQHOQvqolVvKyo23xpqGpFFC/XvabfxT4ltaeZhH+yiffZC8xCowFr5VXsv+CB8CeoNrDzcL6qJ4omm4Qfsi8Vnm2HF/fvRMOELyfGFyrQGYgH+yieKmGNCHdLxVGE38To0qcGU2RUqzn4XMieLIGjQq/2niyCy+on9f4paJaCLCu+s18rJ89CrovdmhVYb4e1C/613o47VtMczCKr1l1J5iEFPrPcqgvi7bPe6dkaK5LTTcI92IgOPCrwFrVeE2JCf/ld8FUibVj0iEeDOdOhkzxR/wAzwZVBu/Pz0JVfZvJ8S51daNC/zPBkniwut4MqgOF5ODX6u+xIbT56/vfcRPFhb1XgqxFf5w/FMRXE9K2uPGhFzvBCxwh+10Oq0HGSJ3v0kloSp2KF7Xc6MhEwEe/aqzEe6pQLjy7EKKKMIPws2oXEP72IjGukDDpTM5XrvQkkbDC+WScYVf8AZMzUYd5kD4y7GRKeiEIRnTX/ACMhMIA7/wDImhOgM8RdyC0mFoXV8NaQjCvYVGBV30700btRI1QmEYXVvdClzcr1fuqsz4VINYH7SDiZ4Ur1fBAwSfM/k0ILbl9Rm3z8EtCpyeQDcEuih9alhPk2u+A3uo+1ZZlWY821Sb6LBy01xbJPNH7jpW5I5g/cdZTEKR7vOt5ehLifP/jU/Q3NH7jpOWRuYP3HWQ+MTTO6OP8A0XP/AI2HfI1GDowOhcsjc3+R1lNf6tOm3sTXPijiXP8A41XLI3N/kdSC2RMVA/cfWsNsZKSG3EDiT40+X/Gu7ZD6vg6F4eQeqPcSyxve0oj3uxLiLl/xsuGQeeP8yTDkHnDe9pYX2fe6a0qx6rXdaJinn/xvMGQefDq+0k4ZB50PxJYLex73Scr6fH/o5/8AG68PIJXM7DHvPwThCyD9bD26zJYEbdxVW8qQv7XijiVz/wCOg9HyH9bD8XSiQMglBIc7BqJn0s76HWHDc6yv7Ez11le7ktHM9/S/kaAH0rNFUIxGZnbbYzrchRuIujeFY3BkQ9Fmq/rG8nV0ol+7dFK+yiwLZ06zMRp2KeWhjFvlhUIAFCQRM1UFd3YpsVLpHlFxGONHKtGSwZ3CqktLhFO+p52Lmvo8LEl76ESRspX6YW7rUE+XpUCre2oJQQAL9NVulG1NZQt0tSJJD7VZL1BDiHanEIUDCFIlpSGEcKPSBU1KwEsZKqmGjTtFIhyLmuERVZUh/ZW7Py+aAYviy57LkUYuUYZ0bBVYJq+7ceP2fJaseIdFFeyxZRFx8P7Pky1oUkcW8pvtev4GRlioqMFonBoASpFSysAggUEgniKECm3dPjo0SHVAKjFYs8I9JiB3dKAZya6uLarbwQi0lvaNSetJ24kMfelDbF3pMV8biFn83W+mWhDrFNEf7qFnop7HSIq1WjEb4rnzYhDe7E5uaAHxX6e5EBydE73/AATG/knd6/BOQEKO1RC/PUjN89CLjsJ5b1aTtXH7nTQHGjqpG1/uWd9noqhvXOTzUjvi7VDVWETu81K29896BjBm9NPYjd/VqMmoRNgEkRWkZYB7WQm+JIyCjept+KaLTRX0pwrEjYx5uhRswVkpGe+O9qQHejl86Ey0OLTQmhMF5O+BNDfFRTqSo0MGGsj6E4PfK5ToTCXkjhtfK/sSUcXvinNsSYG64pO/PxWoPSvlf9VidrLNya30qH3v7loZZfiC7lnSH61D7fgrx9Mb8m1CIaE+/wB7+SQYCu3tKkhwTOoxppBrTd3ZrGfbpUNYF2vjh1Jja+q8eagBNUBeEdFttulvgnaLWaerC5SjsOtJ34hM0TzTMfPG6kNnd8PN1pMSY3w/NiK0aE6lMzgpnfFzlWZxVmrF2MoyaQjam7329CAsddNNzEji+3VoZRs99NQIZYbm8nN+P70YYIe7p8UEV+PwbUy2aG1EQqecmDe70nK/gQgVFXa6CpQnTRWud6ccfsoTdETQEWHm8vSnckzPTd3UhLyV7KCtKgUUJy+0gEuL9lED4i6FNPYXdMyJ3C92W9CHmohpYbXy+eRMb3y7bLehOLEHW5ELuBfFGxKIWw3uRHVxheCAXqpxa0Y36t0Sf50KaraYGv8AchfAnHH3alG70B3OlDObnWhKusuxJmv/ADqQkXrO1MtihMFF2qpQn8VKF4KOnsUUVvvW+KcKkDFRUlbV5onUbti6qAlhvcRW4e5QwnOuk72i1TQn6o6kCVILXPZdRndNEz+aGPVXuog2gN6TG782qR8fco4uNE79QdSCt7O5X/ZStv8AufvSOn3JhI0WAVlHW6U0W54+aVX2R8U0ZzoLu8EgGz+VnRPuoYdVA4dSZnrAcNSsDbeRgXEKIfWF2qUHuX8KVBP6v4qKK9z55VITV04VFEfFVTs0pbO+jPvX9iF3vj3p3e4XagP7vehBM+78ExFfTNu9VPvj7/FUR4rAkG95bUje/wCSZn397apMbV+yKcyxeCF2viiMd7nI0I0+DjXJgKbpRGt8FoTggNNCrcEBhGEwB88e/QttpQbx4tKxy9tcZuKYFVTd/uoZmvPiCnnJYhvgaiiFWAnvCl7GtNCXgUBWCpzzZqaE68SGSnosU6cIj71HPxM7Hv3aUSHvocRyx+CTnhLCSkgBCKBVWV3sUUCGUU690diNaL6FEMyMT+e1a4uBQBpJYU7G9HwJellFOGIYdCdm4nHLV0uT45+7WuTy6FOUYYdDLsXhhdM+TxXK8JnrypD7BT8d70eWP2nf1483R26mXWSvqBPCK5MxCse7yWzKTUUDzVSMps/TQnp+FCp99ihaME0AmGFZc2+dj4FfyXAijA5vIlrU2ne7pSnwMI6OWms1SJdCuzlYhfCrRoWZLuMU790qviql3O03HVZThJc+Xu9KJochz4P332qu+XZrmQ/uMjbL019VD1cxl0aRySDBkOfBH7bpNBkq/WwdejjFA2XJr6qH/psk+WI/7vB/02Ro9pYkCTu0RYNXtpglpX62Dy+sZRvlqL+7w/uMnDLcX91g/cZGi2keWkq/Ww9n7RkTykr9bD/1GUL5ai/usH7jI/z0f7rB/wBNktVU0f0aV54/6zIxk5XBnYfL65lF+ev+1g/cZJ8s/wDZwdXMZPVFsWoMnK3qYsP/AFGTvKyv1sO7/mMqoZb/AOyg/cZO2WQr/UIP3GU6p8ppOUnK0YxvckRkYScvdvj/AKzalVbK4/uUH7jJ2yvCCn6HD+4yXEtrvo0v1eT1jIxkpfq8tmc2qk2VoX7lD+4yNsrQrv0CHd04GS0cyWYkhL5se1rL6jKQheb41G+V4H7hD+4yZ8qy/wC4QdXMZPie0oSMKv7Oh3Ntib83wiq7/wBoyi/Okr+5Q73IGpIMpyv7lDq9hOQtpzkoVGMqfbZM2Tw5/wDO2lQFlSBuSUP7rKKenROVGiVhw62x2Na3glouSJ48IJooUIruq19r/gpYTXyFZUX9a7mWjL/+KdmhjdpgYqx3dKd3xB0ph3fbSKi9iUr2pZWf6KqOTv1qH2q9lVvovgqWTP1qH2rSemFv7NqH/Uq09MRQlc0ADetd3+CsQ3v3y7fFMQBRRu2us51W+tzTAADG8rUJ741VXrFoRYAkY9VtSrtCoP7avltnx01gycFFVcTY+pnQjk/rxLz8ikaLAhZzO5wiF9hvZq1KNp6S/wAz77qdK3IkfJ/OOJq5iMMnXPWxNfIo/TpD/Ow8905Tshd9d9909dCWJWkL5XyKroRvKdctVmpQPOyH+Z4uiGckMHHeLqbFTKJXksN4vB0LyXH4i1czQgedkP8AM5Mbpoc3J3r0QadlbomJ8oP0K4N4rr8xC8mWfLFy4E/pcndvxP8AUdI5uTr9bE5dER0aLcCUmVZXsTa7EISRUFxpeCb06S+tjfedIpuS/eI333QNwLSZ/W/yOnKSqCjO9OBMM7J/WxPvujaak/rYn30SC2IXky5/8iTyZhTexDZqdT+kypYJiJ4smaNK/vUS70sn2XGI/Qz53uSeWPOYx1cx1M0aV/eolXaykOPK5uj0qJ4skNRRzBUbv3HSaWK7fHwfpVt5iX+vie5M8xA+viVD2IPpA0As3i80LSx4buvkdWhm4VH60XuQvMD9eWHkZA6QDCi11Vd1jpNDP2tPgpc8P7wWvmsihxYRf9QQ9yKNQAw4omhKBFouqYowfvWzkTNFCj9aLXbqSAXgRa92r3oHgRb2HW6naMP71i0akhiwv3rb860HpWzMUN4dXvdAcA7u8Q9KtsYfvQ/c5ELkH7wP3E01XGFFo3fNC8GL1e5Wgcb3Hjd6nQgM8PHj9xAV2gRbtzoL8UQQouGlTEYfWj9xM0T/ADR18x0FKYhilTdw2beRBFCKRjUGHpUzn/nj9x05F/mw6ux0KU4kIzP2UihkR4OjWpjqruRYfg+lKqnfh3uq+tPSdd7Qmxnu00v42Jf7KYvah+DoXbrw/B0zRCB83s7Ex/a1N4s6lajnw/B0ne/u+9u9LRbRNVzC1akwsVAiMLkt0KZm68HxdFTvVQbvS6RoRA6yLNF4JxAhCmgtfT3KfODnMUHk1umeo/2sMu90FUbsVFZAXQookOKUMuKL5dWTq50OntdAxVRMQj3unobVzA71wlG8OLzS9yslVz4evldE2D9n4p6KqzQ4tYlSSRhFrHiiuq01eO7r5XQTEU4QV3au1PRK0Qr/ALPuSAQPH8+KqQjKuJUd4titQsF1Kwb6FdSjvzEne+nKk6quTo1qRF7IDxfpBwrtJt5LfkpiKAcaXisjgu4Zicq57WeCnmpg6KA7FnljvJpjdRttHhTXsjr1KhlKgLojsVSQmPR8fgrZTAzWAMKnjo+W4oSEWg7wU1LRjZqLu4VROHFI6y3fBWKjCnmp2FOvZ5QgEyA93lU8Us1h3trKrFKFRgvIgihQInhS0ewEPpB1nTSpYEOEJj2pOOduQgq+CN5WkBv3kv8Ag00wgBRf3tXQuM4Vw6ctiPQK6gpr0eANfIuRy9M+kZUhl7Pmr8c7GVaEccPaytAxS8f5dVorcf3t8Foz8Gi9zkt9jKI4cYPSqz8FoBPDd3aljs1PWJI4pxQoTuO0S6b5vCihjurMjStB1wgu26+9VYcSKG/SrEkcfeKobdqNWC5ONeD1SSaFhU4esHtTWfPeujHtnpEwe0nIMN/3qQd5CTYT3k9AJw1GAX8asWYqulA3so0AND9rxQuPteKnfm9qFn+6iBGwdcvFE0LrF4uiFsP4o3c0U4AIfteLonhYcWrlRhT1iRfgggjC9rxTEHWLxU1m/XsRG1VNzYp+zxiHN1HjLxTu3tauVSjjL52I98exKr49K2bw4r3S6Ah6xa7Nanfd+dqZh4zvtT2nQXAtwy8UIiVdOdLx1KwbBWKjZqz+eVIaNAA6xqMi7X0I5/1EOjp7tKOE19DlNvosPs2dqBpnRH4/uZacqd9ZZ+v+y3l0LSgVlucny6rL0MViGVPinN8XNtQDep7UZuG9it96zWqZW/VfBUMnP9Kh+0r2U/1UucLsqEg30qH2q8fTKz9myD0H4JycKMF61DB+bU7ti7VDWHduP7mTC99E+MaORkNl9AySzr8RG6z/AAWIR5qksWhvN1sT96BEpp1t5LHj7uHUPmrxZ5JoTVgOEabNikIOdT4MnlsAgpiSt7OImh393wUjwT54/cVhhvjfTuxXruFLa1U4OExp8NFqDN+z4MrlNynpQuKIFQIVe8I6eYykaXv7vgymZSG1/wAEVMqk0Er2HraELQ75YbvQ3crRBf3vxTuP3tqZ7UyEur4MkL+z4KeI3H+CFhC986VJImH2bz8icxOvd8FMAhWk7Afiq0e0DD1R8EnhF/lqWzq7UQhfEKbv+ykRC8IxwU+CTBcviKsE1KQhcqQNVAYdUfehYepD8HVmK1wrmKzwSYb/AHMnBVYm6o3e3YnaGdGAfep2a4SIMAopo2hnzYdVnSmYT5g+9WwHqcrqMcCQVnDqDrTEG8NJfaVsBxdrIIofiiCqtFzDi6XQ0lzP5nVl2QU3xV9JqMRLmDy63SpPmCXe6ns8uxOLcZ3OynoTaq7lzf53RM8X5d1MQ3+5IBS2EFp3rvfU6K/zNnK6nYcQdNqMww9qFSKZ3fdtdE7Ra/frfwU0UUVichWK7ieL/wA3TMJ9artdW3C5T1UNl/7KZqzEfWvdLpPWPO5dam9mnpTxMF3lS0Fev+J4o84V6urxUjB5JnHF2slotoHiV87xRA+K7ELvR/Z5WTgNzm6dSBsFftauVMUQrvrPcrBh5KI92nlThIjiRf8AM5EGdMfrPFSmycwxd3kq0VoYDnF51NnKpJ0IXosMxDE3L4qSRa54+SHKDUysHnWMmGeL8ercJ/tCTKoHr1ZCjeqq1qaUSC/MTt6zuQjgu3U8Kq9Ve7VJxo8HYZnAmqasbeS0SACpCuolS4ORs1AnOcRts6FoygXCikoyva5OkEeFzt1KUjBCj9UkJuRRKulNMCNA85L2N6a0KHWBdZVnl4o9YbFFKTZhApLErbTBiovSpqqEwNECrpSlSGLSMXEinRjnDv4bdXbtVXNnCvq56RZquhks1LgWEi2IZiIIX1DIFxAn5qtlaOWAR71Gt1pvpUm42fj0DhFYWVQAMow/s2rfk4JmBF86Fi5canKkP7PetMb3pFjVmCviXS3ky13LPwLu97lizD37/Ky2snOEKJEEu51FaVXeWMDpPwVaKNM0N3ZqWpNRL/ks6O8XP10KsazsgKCI66VfkBEuqQoJVyMKlcg0c1LKjUcCOMe1N+z7044xKpK1dMQZ0ne4l1Uz4Lh+KW7tKRiQPjRM3wQvzU90GZjTfZ96JmTM34pwE33Ubfy/OlC18K+mxEyDgwSIhTDvJ2S2ejvvKXm3btijsqqUhPcFB4mht/MpC3exAD30RN+Km1UC7XBvJhLiy7bO1ObXBQOPO5Pepiakd6jEQ3UAFfTuN+uvZp0oYbX/AGdquCJobjWNP4IMpN9FHs+KMHOseshyg/0Ud2pkvsX0oP6+vesHyV+A18b16zSqBX4/cPktCXxp5UsKkh7vtsi/+5DDbD7ae2mrvWa1XKjn6LEubW0qhk/9ah/OxXcp35Uu5UsmN9Kh9vwWs+LLL5NYCrwosNVwtiEHRW/e2fgs20g3fjxu7G3Unu4BSfdKu9YydxAzKqpIUM76mJ7XwWRFou72gVrTzcREo5fgseK+H7KvFnkuQWop7FMxXPP3KCCdXOp+dSnd7m6O1m8FNETA6l34lzYoRe+Knd75B0IayAYbnvQF7VPIifqKN/7MiCwTPXSe8iivfK5iJk0Ibgoov4JWp1DRWrMQrQE18u1HFe/zkMW5SaNlpGdw6uxCxYu1FFxkCCFze1OET4/iiPdr+e1NDYDP2UTo2CZ8Xl4KRmFQtR9q3SpWRYeIjQvTR3W+9PFe+k7XB5yFyFEf2fNkLlfv/BkRt1cTpomPwQimsuF3Igp56F2xdykHd8kqIkIh5xan8lGLXCDFqRF7SZ97DqbUlVUz73tICcKyxakRvi7UNt8uxkQiZ6fssyC3jy5wsifBdxEox3t0rVWwK24KNvZvIWJCLnWigTt1E0J8SRNQaaHju7yBoTMpLcKj/aUc2xHbfFByo4jXB3tLp3G4KR+r6tuxMNwEJoze/V0N3qMt68pHLc3bFFhQRm3e5GbDeubUH4tpRRBxXt/pQoDRLlHTYjdvP4IAG54p33r+1CbT081GCB9Xe3kiDewoB7a/ZUZtfFSE/Ow2aFC+MUKDYmiN7WpEaAnw9YVW05LcsNzd26tmhRZTp9Fh1hsaxSSHqPHyUWU/1WH2MgmeGNWgegMSqwvWK1Da4PalSgi3U9mL4Jn5+6id8Xcma1kY/Xc0jZbDRSIKIQ9qxcjw6s9c31pGBQgunSscvk0nxPChxSqoCkbdL8iUwGaCiqok8CYikBQu+pDCgnFjiUUkb0V9LEgIEavGNxQQACEeO6pI+Co+5RvdPHUiIgqOojqpWbPRjGJTXdWiESERjivLPyjLFnyv9KrH32WXa9LxeIh/+KkmxqVPJoAQXywvoWhcK55oymqeN3FGXeLCqACEhL3LGy5eypD511bzy1+oN59KwsvDTlGH9lPC9itGZx+HwWrAh0XlkzeMe1aJxKVFXaOdjiIFUVJbFlPHOLTf/wBk01F9Ij0+Knl8nnd5q0xkk7Y3dvS3k56zprTzsaLCj0Z0dmhOMEJW+KqGxxY9SXunbqacyz4TSf20Llh6tic97tZbRmNr8Qb+6mLAkD3x7U7BcJUCb4JPcxJBup2e/wCylkAAkWMUh3kidGIO3tpy/qbQhZ8KTOnldCDhtc3b3Kn30guBdKpNv11qNqEDj87FIVF3zQc7rNsRO4AYjV0o2MUkPGXciN7+HY6jhuNY4vx0qQ3vpVW0UWi7cqQG32tPgjMupd0KMn+7anjE0RV1kmC6lvkmBr+NaSDaxCpzg87+yGf/AFUexKDVnxJLKP6rD7FP2q3pRejP3i2Mr0t7HKs+J6/ubyWhB9jotRUYJxroHtRPTh6UIFhp5U7tiUNdqOUX+i3j+bVTyc/Hw+34K5lJ/oqpZPf6VD7fgtJ8WOXyaxYB7WsUlt9RN+D+GtOzlXfWbSUZl6vm2fFOTX8aa0OLqHC/xTxCv+KRnyg30WJXy/BY0bd7GW1NnXAiAfd4LGjPcEegVeKMlmX9WPYrDj5KvB3asOhTu/nZYlfYicMGFTCJ1l2Mq4f1MrDPx/cyTSE43BUNl/nEjev3IHxjf2aUQU9tId6OMVRxPnkUT+p72UkX1ncyQAb/AATm98Ux1GA300Vr437yJCBForucnQhDn13rHRRvWdyEH/BVIVKFvUpzcuak2Mh7E8R6EVIWe53sjbH1S80DGG/8upGe+mePs7tXv3kmcfchJ7nzyInLc6GSq9nNvJCTni6WRHTerUb4O9kiyOY3FIz4fnYhiud3+ZOD9elGignairsZJ3H3JH6su7lTG9zH/sp0pHFfDi5UHOUjlfUbFiVaTRD6sfZSHAVFPinf1ajB7hUcqRid8PY6ZnTwyRe3hH5ZMQKZivjh7kQ4EAPh7UGkG/zURtch863lQM1PsozeoBMOXoQARMBdqTdRKLgLuTMXW6Ek1I44e+xBZcoppLzRvdAd7QgquJkFnuYNqRb3a1qTPf72TxCuF2sg9hZvtJMW9zUw4yE+21FViRsjM4UDzU4vVUaZ3opJGLneQIG2gEDVXVJ93UoncruHUhRG2FM+DD5JfY2pFdp+dqcuk1NKYKa9r3e5RZRf6LD3tSkkWuF3+SbKfqIfYyafpng9RkrQKpC9hWW6qLBiP7Cdm5pbNKEk7lh71JtHIBeuDFUfwWsEIKKjAljZEYzCMVdNJtb0rcr4gb4rPP2vH0ihjQGG9apgE+ZSoDimMS6N1WGMzC5dUmqTBFX+CgGLFI6CK6OpSZRK5cxdCjk4ZFvVKp6Tq7XZaAaaYgnXjU8C4CJqIt3e7VO9K0y41EILtWct081x/FKDM1GI4djq5My1XtKuMGkxVcpS46rSwBiXM8IHH86Q+wfNbk3Fwh71zuV3+mw+7zRhOztaE21/HyK1Fi4g3dSpTj3+rarcAatzC6PR5BgNfG5tWw7EED3qsQQrpnUJKw8eFFCi9dSt2mdMqamosW5QilTw13dKEw48iw9qnlqPfoV9aZ3uuTdrhe1apHdR872UY7q0ILth7UVvz0piwD3JO2JWCYupeSJw9yTJPjU5A+/3Jj9nYk9yJWO8kV5EAGdFb91C7YU7N91VlOgndw9yYSOsj6LEzNUmBvurOK0kF+YiNwOnd2oGe/3JybCjQFDe+pI3rC+dijB74qWI5hUiiANrmLkUbvf6tqI3uISLzVYilELEgh4+doSJ8SEHw+CoLML13zyJsovxA9ieAXHjc6E+UbsqOG8yj7O+mcb3/uq/BcPxWe78f3Mr8J8V6r5ZPL0nFYB8Pak7H7W1ntQs+Eun4Jz+KhpFXKb8RuiqeTX+lQ+34K5lX1CpZO/WofatMfiyy9tRq/ntRMQhe3h7ExY/BJv/ACWa0lVwe1ki9f4oWwc6l382TmhQpv1ETDs1bNCx5jd7BWvHfiI1/E/wWVHe53N5q8UZLMtgHsUwsdY31BLkFFGLUymsrSvsRJDoouqdnMT+yyqh89qt83svKWkND9v++hQxWCu5y+CMW8/cgMvNAsNaV4aVKbX+5vJRs9wu38FJGO/3IKGivQEP55EMd749qcn9XdqEkomMerpQNAi48KFmqq6qeMV+6mF/5lUKkxAcTB70or3EgfFztfvTP91FILY8G1SVc1Rfsx7VKzmgYnJxOlPVh93ihZF7HL7kqoTPfIOlA28nd+PK7Vp1pm/8kh7CbjdHpRA+HvQOQ1iibdQWktfXLVZ2pOybcTEyFAN+ehbeTnj80zfy+boTRsKBmEQ6ycvgkzfj2IPRNcwXtGlOKQF1diI/aQAP/Kk70e0iYqodCjsrQYgvbvapTa4Paom+7t5bUdh0DzbdG1AI97tZRs9/q6tSOK+Ld0sohpr5yCTu1zudAT3O5OBXPFDEe4NFOxANb/W2mxHEfF3IGwYNqT4C7UJALipGfF3KFsZAHajbexf7IgM2BGA4kBf1WWKRk9AVh87YoixiVCkHAPWdRG/mkoicKCuXkxvh7Ej9WhOhCKsyOD72juUeVW4iH2MjkvURPaezwdDlJ6JUQoxMyuiKAuef5ysg/wBkVVhOGfJTt91PRQbumfd9lNbf9pE96mq7o2JU2lwecqI3t6fBaTw/aWPk4vRYEa/DiVHua9TKZ5v2ljlj20x1pr5mLdTtDK8sp5sutd6ULzZ9bsU8arcXjhHXhHXtUkISHBSsp5v2kvS05jU/9asfOxQpuj2a0MAYsI666u1ZfpXXTjOdZHGn03vSLlNI1dqgixbhYalj+m0XfmxM84nxLcaBMd06xvLHyz/iMHu81badHDuiyzZ2JnZ6H3eaeM7K6a82NWbpIdbdC0pSOAbgrKmMFdSgab9rvU62q6bk3M527hUQzBBuCsgp1M8197s9yONK6204553mijgRqaaxHZpWO82iCavji2J6pajNfmV1ESXNxakza0gbzW0ZEbinYjrKlCb/AD0p2/3VUDB0gffvIYScWU30DnVdTM/spE+FM7ddOHozsPx1ogdM7+SdqkyGz4uxNDHFvJNvdiUJGlCd/JEzYbyH9mSdnwoSdnvj2o4pVmV0tSjBr49qliMF7uUWKkC+AbuxC2Mb6eLu04d5A7YU8AFqr3anD7qAWub17SiB7ipKWX9ePb8Ep+9AHFq0+KeBjhp8p+oHsUfap6Z7tRH7m8legF5Ki+PubyVuCyrKFisQ3w9qOy5gQhu+1dTu5UFVzlmpUyk/0XwVTJzfSofb8Fcyh+ql2sqeT/1qH2/Ba4/Fnfk1WL8GSZr9fekOC/y8iTPXgu6dqybHdqYHz0Iie/gJAbAQEPzrRvjFBaKbHiInb8GWVFbDzdC1Zl7kbt+CzYrDQPVsV4ll6TQnOjqqd3/lDsVeA3lap2LyU0pOhgNzH2KyLhvYrPgq4YPnkU4Dh7EmkA3wfyUUVwrG5ybUZD9rv2KInQdG7Be51uh/91JEbD2MoW+6pBegxDFoQjYi/Z+0hi0I+agiFfwoPaGK51pC9IJouNKGNxVik7Pu9KT/AGUNoV/3Tm1PWToOL+yjHd+eRRv/AEowq+zpSKdE+PvUgbyjJ+phTi5IXKdt4kwV0XKbyQPciVdKTCHuSgxI2w+ScGvjUge5SHR5qQPvUtaigZoT/qTvgHnWJ+b1m0pGB71VfKgZ7nO0/BOxXB7Uma53oBOPWTNc3sT/AATu+FC177L+KCOL4UjeoMXvSUQtUdN1UWxU11IRfnf7KyDXBVePjUmnJ8PY6fcG9tZAxXB7EReo9nuRAE3xdrKIcZKQ3uFcwoGepFgTC32tHcgidfdTt6ne+WQbnsugHd7mJMeAr3IkzXCRG1wruKzShKMWC9cK6mF+ZyJftCT2c/k1IAWYt8VI0PF5IN/vUoNiT2Ie3iKaNvmoYjD/ADKwzBm1Dv8AikdDbcJMb3x7GRG9zdHQmP8ApTkTU0pTmCo5St09CjyiX0WHzbGUko3EF2l5KPKD/RYfYys5OqpC9Z4lPaoA9eSnalPeihwfD2IgfFfQh1UTtcJTRalkiDjN3SymzoYK0OToYHnO34Kw0sF5RVRE0Xf3bEJGpWlwS9FEL/xRs0ecBNWKsNLQvmxJ5UPnYiUSKjOG+mrpu4hU7wRQvADOUI5Azx4UXNgcKGNLWaNvakZiFOFSPKB9r4J/Rw+yWhLkWldyDniqceg5qHTyt5rSaVGvv5VQm4dM6I9LJy9ncWrMNcx1KmxYrwq5GC4qnoynHI7DMQ73gmJxCkx3ehCcHmJwgme+q2nRqhu861SA8KtCMunGUv3KtbIthM5nRM+HtQtjv002IrcN7wWmvtBN/Lak+8lFfzTk9NXamDCkDpgKtOyLOjgjwJmfEmsuf2Qu9KJCE7Vb6dn+0KYXv4vvIrA9yARtcTwnQv1+RExYex0KO711J2a+PYmd+qmer51qdlBixVipTLF3KOG99HEbFe5FNVDmSBnw86zlSNqcG8hd8PZ3qsBlIjZqg/ujbAo2fi+ajH1apCSXxj3+SLKD/RR7EMtWBjfSnW+ijh1LP7VFFx4/7LeSuQC9nUqZFx/cyuQvsitKWKdt2/tROQUJoTBQPaiLB7LrOqVJ5uILtVWQ/WoatTv6r3qpk/8AWYaqfFnfk1GYfnlQs41/3RM2LnF+Kaway7lDZIz+s7E5YB7EwCNBYbzJOdwf6kAc2XERPnYsqK/k23oWnO/qpYejwWVHe4Pd5MrxTlrS1CbDu7VKJX+5QQyuCpxcur7lAlGzBQphK+PYoIT3CU7EN25sQqUBbvf5KIy8mUje3yu3YozfDhQVFDfFVyo2oUY+0jIvV9joI7tfFMz1GPz5ome+NzYoje/+CAiiIrRooQvjLmpwVT0ITPXeowojfi8KAP8AydGeDEgGZ0Y/0qId33qQGvlzUFCi48N6xE3zyKM23fnQndh3N2x/xQYg9RV0JMe5QlZcwDr2JnYLqFY3Rye/3M3uUgb3YPkobVIxFe5pWMpotPEbyRFu9iYuv+KTvfx7EoYCY6BuoWooxJGVYDQCZv5kyJ/vVJCSB3ruc1khcurypyFaJiKv2tCjb14le1p2Rw2Ou+OH5tTKp4m6XzYoTcCqRxHDrKIvglpR6sNO6jZrmGnUoRUm4jRfQoroAL2aUjelABVXCTNOzXEDOjf1Y39ij3PBSEgPfJNF+HkluY9vzqSZwveCcShcsSTt5MmfHztliO3n8iNA1vGKQaBqQM4/ZRA41pKGWAVGbjWKMnuCoopYUfaQEVxOT+f4Jj9gkx/G1XIS1K3oBXKdJW+CDKA/RYPYilN6/tLR3IJ/1EG/sRYc9M+F69T76gFqTUo/FGSYmFOzjQVW6mh/7JzwXryZ1JLRDHOUbz7OxSvHLrJZNglFzlA7/wAFceWi4bqxyykrTHG6UXje0KHPF1lbeWL7qTyx4+hHPE+OSq8cq0zzXtK0coVHtJFKRS/ZYddmpkcsS45KzxsPN1pmjXy+e5WRlovNq7dSE5YjvbyOWI45Iij4cQpDG89SmeWi3ruxQwxquU3tqe8aX7QYTB83aq0Y87OwyLlZXwgHzLyrRxpjjc5EpZ9L1V2cceb71QeMavxSEwVV4EXmqcbJ7Ky/Su8ZI5o9ylTPLxfqvck8AuYN1XyxTxyRPNEZ1FyM2j51o4c55p3lz+qRBLdVFyxPjky25qMed02dCBkUPe7WWzEUV6kxb3zYkdV7d+KZ2QAgpHZA1fPUjPSlThxveCiIVK5X+5REScFJhUjKMMY9iN3xdlqVLZom6nhv1+5NESB8KYG71B3pxxjd2IGf570bY97VypWBLAFE7YlGGMaMNmn4o3JRl0rH0UUUETr8mhKPXz0zvX7NirEZUF4/ZRs9IKO24Kkf209lBwcY0fOhBPjxA4tSKC4Z8aaqtO90JTr0QKec21T9nFNxv9zeSugO50cqpuR5/ubYrYufuVZFjpLD3d4eTpRH+05trf3Qg3wRNcq62xZmqT/qMaqyPr4fb2KxP1ZjvVWS9fD7VrPizvya0QqD/DlQn7HSk7X0zkXwWemmz1H5p3oAB/FKFj807NxIpDdSRhrlYntcvQsqLu/Z8lpxX+il2v0W6FmROvyCrxK1NCwYFOzeSgg00YLylhulZ2c9JAbr8rqYHop7FCH2VMTjR4aVNOUnejwe3QgJ7ncnJ6D6pNY6RsNCAbfidikfGPsIC/ac6xFZSY+wg4cBO92KM3v9yMSvl2KI8dXQgWI/2nVSJJiSN7m6qSQPWAo3wIGcE74KBClA2TPfvmpYZKCGpBxj1lIgTpI0gMq/H3ITfjBPpTu+LsdASE/Ee0nLGPYyAGuCict7uVK2JxRA9z7bKMm+bdikZ7nVrbySs0NkZUnE+diVt+7yN5IDqIy9pE7nnO7QkNgdrgphfEhLd+dqcXxXFUg2Z38kAP5I3K/1RZ0DU+5Um1LDfnKR/l1HB9ipGR8zkUUI4pX0xkA9bSmt6qUVqObrTxgtIMHejs6yiAt3pUp4PtIvVVL0Rvz+hAD30Z71/ayAG804adsHVUTYCRm/zYhZ8SVST4C7WdIqay6zM6TdXk0p2a/9lPQRk9++nJkxlfSFqjH57lOgQjfH5ZSW/aq28ijYvPUjfH3aUtgZvcHCoTI6xuKW9QPy6hN8Jdqc9nQlgxpG1Bik7JRN3EOpWlalLsDq3vJQ5REMxBLesbbyqSW9QXNveShnrkCGGLQ3cgfSmOMlOP2dSrw/X/aVgPWEjXaZUgsYJP1hxJQ2BI69xPR7a+QMEx7beSvsPPBZ3B7BMe23ktU23Ohlx+T5Ozx/GIXH7NOvpSs6qmEg5glos07OnRtUZCs2mkLtTSkNd6gyHZ2o3GuIncFRAZiDcSYT5mJSC3XJEzbqkIqDwGqExD9HjjHHCT6VpOJoIoZ0KSwqsctVOU3AQnqCoVQyhDD0oexlZljzRlLn9jpUWUf1ofZZXPab3iR/grTsqRkdY9rLTzfV2cqWR4o7a+b4IDGvdUubpTi9wlG1aQPDP2UcMb+6pmH+lEDEFPN0I2enGWI2wF3IEQsu954zQi6I359KFn69XciAKO3zQNQid0UCLqqN3Rj6wVGbogSDqFOxcxCKdn6yASf2UNvMRAV9AEyd/Xj2IBqoI/BEOPuQEkN6KTBG7YvFRgifHipSslOXRpl0NuHsRRC6/utQs3lrSk0WV2bCAoze4onwD2oi9X3o0EkJr4pp67AHeqbtTwMY9X3oZ9/osO5it+KWuzl6VTfj+5vJWwVNsfc3krgNi5qeScalB7nenLGSAW+FiO32fB1Ei4rZRYcwXcqkj+tQ+1W54eJL3KtINx8PtWs+LO/JpE9+9yqJ/wCa1HELful+KBr/AMUmqaC/GYNjoHwYeRJn9ntT7neswnmP1Uu11kTG72CtWbfiIiy474ewVeKck8JrncpWe54KCA9wqlNzfxTOJALjN1GznQXao4SlhtcLtU5A7thvIIj4fnaiPdvUqM7xipOCIqzJSMV/uZRjvI3x9zJ6ViYHxdyifevI2wF1lE+9hLXZ7k5BkQvfqxITZO1fVTG33rUISAkdNHO+CFxuVV06U5lSF356UaBhH56UYOXOUZFf52pED30tAomP3pMWLwSJirxoSL2kwldsPayF97nVpM43UiKhEBOw19yISuF1XZRs/mpQ3r+1uhOiDN8Xu8NSYmw9ngkWNMOOm9qdQZjb1fzyIGYfnUiN7goAc1QIivkh3+5M7YriZn8k4mpYWtEf8uxBCLEkftqdGQOhjunGpDFe+rxmgVimfANxQNjxKV3vj2dKWQhy9X3oUibzTNVWpxNO7XO5QtQjJ7mKn4qJ3uJyENmxIhorHsQOWLsTi+Hm2JwAPd70QoH3aflk78zv8EwI3pRDjLuURP1e1St8GuqbDEe6oz3b1KkfBX91Rm1VKNC1GXxRRCw9qCI4UXUnLDdTkQswMBXed5KGfKFmBo6FLLUlA6163wUU/dgQ+xk1X0pw8feynhPiVcMd01PDRUYpWatMRfLp2wXULv1/dpRtVjWyFEAQje23ktBowms7IcLOw41+m+2rsV9pTrkuTya5duvx74zQmiwqKE9QqH0XmmXuTNAPnEo6XvJO7imY6t4bu7Yojh0ftS9yhNwvfSCVTHablr2tOfUTsay3jl1u1AUwQ76f4y/LGw8UNxIvmxZATMVG8zMAj8dP8sXZsDux94dLKpNHnY4lTiZkbTUUlRJxGapr5FWONTlnL6Wna/D7WWsxLFivhv8AIroFzY44UssdljlpctQM9KhGFMH+1QvCmK/W7FHGNOV+ltiFPDe/hVN4UWivOooUKPd43ebl5UWQpcnLPjG8iEkDsiFrneu/TiHF3UDtcRmgRAFsfcnGu8mannox+CYE5YSQc7tTtzUPOUgTOnZ7/cgareTtfxoBzZEFxC789OH8qATIxx+yhArmItae5z0AYOnfH9lAD1GSJ92/8ukCPH9lCz/esScr/uStw9jpgTUlDTk3EeCCrDvCiejf3kCDhYx7Ep1qpUfH58Uhe/eSm24gVH2c9KLvf8FbhvT5qs7cf4eSsC6rJOKYG4v2ulEzeSiHeUj+rHsU6XEE+/EEqsj6+H2qzPvxBdqqyL8fD9paY/Fnb+zRKmgakIuABva0ZbqHcWbQbfBIRud+hCL3BRMxbuG3vS0IOY9RE7VmRt3u8lpTPqCulrWXEfD3LSJtWxTiJIIZXFK5hz0hjRhjwqZnrAvnSooTX0YNipO7t0bVmoorXB7vBCW78/OpPE+CZ2QIIXC9c22I7Q+Hco2oIO9JsZEg5TtgJRnQIXA7UTONBKMt1ULSsPcCrRpQ/tBRMyZnxIITb1zEmb4JE9wexDSqSZ2RB6vrFrQu6KE9xSBPj7nQ/sySIj9mnQnsxdZktKSNgTPupnfiKelkmE1UxBixqS3EonZSYau1krCkE7fe1obb/wAU5OPyyYXxdiOKgRb++hF/JHFwIWx9yNJoWck7tfSfGV7YmJr40pyEKG99ObeaUJ08S94pdKMGOvuQm1+hG2At1Ru1/wCKcKnBr+BHbfQBj96O4UQbtOjxRYRifzTVDWmN95CzXy5o60pie0z4FGxczeRjgwIARqmVWJFVh9lDbfLs5E4dbkT0WzU4U74/FJnvint8uRKQzuNVPYjF749ij+1s2IhK/wByATPc71GT4VI7jmO9A+AbqcgtRuW7iG1JqknbF2pze+qSnl6Ody+Shn34iGPQyngUUXPLoVefbiIfYyUG1UHvkphfCoBf4KYN352JlimZiTGmDBiSN8SmxdbeQG4iN7beS0rDrWZwd9RE9tvJacQ6AqPdXFn8nb4/hKF3EQrMrvkqUeaquQvFRRoxx/Z2D8UAsrmEjLLyfwBuR71RaEv90TtVuJN8FrGNtqNmQu99GT8+lCKaadEyYEbsftIOQja53bFlzz0To7upahvh8LOlZmUXP00ar2hrFWJVPGimdNdOxTsqbtfG8rzXkspD3QsRhhi09CkhTkUcdJIHZAbKdSjllGnLzsIsd1WYTwjO7F2rEH2UcIir5upTfHGmPlv2xLU4prU7Od7uXSwHEb+WxBaCkJ76G1ARsiYkJJ2QBu99C940TYEBfzIBGnZ0zukzoA3f5sRC6jvIoaAVmLtTt7CZnxdqdyQBgWK6nZt3d1oR3kbkgAMUndMe93JW/NKAEcCMcCB8FxO73O9kBLDa+KecwD88qGE9/Annn4gfnlU67OKpOecVmE9Sqvj8FZhOqsLGJYbog3fYQBvbqPm9inSlefbiFUk/Xj2q3OvxHgqkn68e1Xj8WV+TUfAJko3Lmoie4IUbUAupaisw9qTHTV2oWfCib/yZSE016iJ2/BZZt5fFak2/0WJu6fwWTEfyVxGSxBa4jZkELBdvKQf6nSsPH0lB+PUgOYGXvUAvfUwti+bVGlEb4ULkHvRE3khd8KNAY+r70NuK/SmDAXantuFf28iJBsnekBQRHwo4zeSifGPYnoUQt+OJCCSQF1E+KSN+ckz9ZOToX3feyqYgx1JwZNzvFKG6LINpHdO13wQOWHtR1KdAT+rFCb/BJ3uCk7fj3o2obtTu1VO/ci3Psso3Rw97uRsSndAxXKumxI0m3Q7ESCnisowr59SKKo4aoE28mdr4knK/USZ8YoSkhpFu9qYKkrFCodmuKNsaNqqLwoGe+PNTxFGzdbYjtwoAT/tB7EraOjm9zvUbF82a0Rl5oWe/u6k8f+pGRhQWLYhZEeAu5CxYecqBqursdE1Nfcha74On/Dx0oGzRXvo4bX0ERJEihuKTNfG8gNutUjZ7/cjQEzlQSF3uCnLAO7pQl16SvICN35ppmejrJ7cSVuFCU8s1QF87FFOjxA3sLMpYDXC5unyUU9VmB7G+XSkCoLDWpRdQC19WAf8AmTGOhs2FNEYftJDjLwSNkqdbXB1+Ije23krc+eGFztazsilFEI2aEce17NimOIZRxrER0PttXJlj+zqxy/TRnarfTomFM9CtjoJNcHqpndF1OahcesjZaROya0ETt9pJxv4VZaO7YbqNMzp4j8XV0pSnoxF5almz7fSh3tC1mhjm/fas+LCmIs0JjCItmhrfLanjRxVDe+PatAFVmZaYhRxEpeIJa6XB2dWodYYxuknlZS1YJy/m0JiEPd5InGm74diZm/mQCtRg19CzI23UqemG7ombEk8M+aSLNxeYS22x2EnD5sTNuoogFzS1IRYrt3CjY2FnqRAyZxIdzpT3+YgrRCgTsxpnZGz2Fnv96L7KZmTW9UkCX+idlKzqNnROQbqFGamtO+6gYkmK4golckdlxRsVSe3+ZkGM3A6g6ELpjfF2JOdCUAGe5j2o3wc5ROVwUTlUCYSBjH+6U16jx800P2k00/ED3pa7TtXPH4eSsiqz4/BWIbKqeKWw0bkdCjDeRs9xJaCda51VWlPXj2q1PvxCqS3rx7VU9Mb8mk73BqxIRwJP8UxP8VnGxmfCjF1GF+6pB/mRoJZ39VidqyyoJas4/wBFidvwWVFe+riMlmApLbnkoIRcxSs+LtRRikH1ikE7+FQYDEVLDfF1UtLSOVQChidRJ/ggfB/dCSFr9NSTPcTC9/eScTwJHscZq6RwoHx9yaKyZyxdiKNnsoBNDbF2pmNJiGj7SeyERcXdFAONMToWPmoCVmMUzOFaTFVVewoXf+VkBK7J3G4he+A0bqQIoEzp3bChhtfJNbh+dqWgciPnI23t3QyiNHbfLsRYBRHvj1k1oXk7jzg8HQ3b3VS0o5vi7k0J6quqyRt5IWTScsHggMb9yqpHYGDeQvjJPYHDcqBTtvX8SYU1tID70AZV4MShGtSE/wAFC1d7tQVSi+LsTuRVjzRZAzo3egx6zIMD4O9MzpndJnCv56EFU7+r72QO5In9WXtMo3dGjE32bzJjpo62jUmYsPzsSdgu9axAKM/P5dae38EMR7g9qd3wo2JSNvJHbf7mUZ+2jb/xRQfcTWVglUhqud6NihtvihFx9pO7gmJ+YjZbTQMBd/kgnfUD2Mjlyud7+Simy4iH2MglWG19WAf7KgB76mHUgQYPSk5XEgq5iVmIOanVNTITXI3tt5KM4tOUSE+iz3KbIDVQJjdvt5KrlyHRGGOFXIXwXNreVjol/WNKE9YVbyIqhWfJzJet3dTt8VpjeCsbwkllNJRF/KKBhUzt5IHa/wByWwB7t0cJeaD7JKV3Q2/aT2QBRsycW61NKJmQNI4A0xKsQ2rpeDUPIhZUhxfzuWS5gS0RHbOAz8rs6wHFZs568d1Tcbl6q8cuP09N4by0/NZuLFy9wfygOmw4bZqJZ2WfFcJNwx+thkXIGlZBxItYhe16leAUTC4/YyzmXqHdqvBRn/ZWHFRRFeNZ2I2/pRgV/wBpJryIWwqqWqovCi/us14MpGhxf3Wc+4yzfTpr62J4ovT5r94iXel1vpjcmg4kAeomvuMmo/yprl9WypPlCa+tieKZp+a+tieKWoNtAqPqpr/TQ/YmP9NVPzlNfWl95F+c5360kaEyTWdSY/0UL0f53fBUDZRnPrSQvlCa+tJGj5JyaF/mf6bp+K633HVf84zXPJF+cZrno0fKJXeFzy2bjo+K+t/kdQNlGa56f84zXPRobidyl+eP3HRA8vz4PLgdQjlOa+bEmylH6vgyBuJXzXPg+DoiKFRig/ddRPlWY/FO+VYvMw7NCNHMhu8L62CXc6Z3hXgOLB8HQPlOLzBvdiZ8pFe4ofBtFmpGhckoHL8+X96TtC50v71COUj+qh/dbSnbKJcweyxkaG1iiX58uNW3Ss+ZGkKMVNqt/nP/ACoPgyqTcbO36aehtSCulZ3v+CnBlA7X/BTg19OjFKDX+5G7oBfEaMsGMeVLa1ebc6LyrS2MalZmvUEq0t68VU9Mr8mi9JodzuSFz96ZsHcspGpNcRs1KiZv5nZSO/8AK9ioDmfUROt/ZVYUqUe9uq1FIKKCLFodOMWVCkaPNk9oyCEiIhvKVpMeaXinCLK3ruHpdJpmS5heLoEhNLQt8IilaXhc0uRA0eT+XdO0aS63i6S4kaUHml3oDlh5hIijwK6qyHlat0s/K84vvugULy0Lml/dP6KFeCJ46E7RZXnFy43TvHlfrS++6EgOXhFfoiciApSF/mKRosv9bE++6TzED62J990BGUoF3EkUoOG94InjwPrYnimaNL/WxPFLYAUiF29E8E7SAf5ngylzsL94ieLJ89Czf6xGT2ETycLnxMXIyYpKFzongymeMN2mLEvdmpO8Uay4+IPgjdCuEoFBes8E7So86Je6FM0QP3iJ4MlnA/eongyXYRvKBz4ngk8kPOieClI74/Songydy/7gunQibPSv6GPPLXyImlh55eClZ/8AuOzQncg+vHpuJ7p6Vigj/mXehJ4AXcWzYp//APIGn2ExPhvj4P4pdhA0DFeLahaBfxbFP7EWH9x0zCdfrR+46Owh9Hqwlh6EmleteUz1/Wj4OyTuXPHwdPSUQwSoxj4JNAK9xvuUo1fWw/BM5Hzofg6WlIs0XP8ANAMC/jU9p86H91J6/wDJJUlCMIrw3byIoJHTfwqZn/g3knc/8lIKzwC5w60vRzzlVYqZyL/LT385+z96JSqF4RYbtOtC8E/a71acr/7MtCCLXzIfins1doR8z3pnGLzLqnarmD4p3Y+aPigIDhxS3fJIYUXm+9SlXXgHxdO7nzR8XRotIXgkW5T3p8zF/lU1pcwfF0zY681/Og4jeEXN9+tC8CLRguqZnO9xX86a/wA3+dCUDy8Uv90LwYte6rRP/lfzpolXM96D0igtTd6bfco5l+IEehlNE6sKku21QzT3BGjYglYXUzPc5qgBTXaEHEgECLrB70MJufhTxEDbXyI9yN1j+CtzEDOgUIlRyIVyJza9PgtWpcmdsy3HZhJce3LmxycfNHVSJe5aMpNleopKHrs2qxleU9IgF9YOllhOMWTMRLea1bTWc/6xyvG6dPAiwo4VBu7m1kzjiGnpWJAmK71VMQdTstCFlAqPpAfbBRlho5ZU5Xuqhdi6qkZxO9CIYg9D7ULsp9HozD1/7OiapJhouly2on1o2ROyy5tuPGpaZsdHdo0rPm8fcqw9lkhFqzGvnLShss6Fj79C0oQlzfejKliW5hQOPUUpdVA1aUqrEQt/dGzdWlKy+jFvtItTpzAiKVgoha/Vup6fxXS5+ICZEwp2FFag9BsTOKdkTf7ILiBxuVdKYWRJmQriZx+6npTsnsRsYwLskwpWI2a4gcQs6RDzRSdup7lI7IOYgcaQScFJSndsN1EPSI4aanqYmRuPGEm/2RC4onEETsCTjc70bjcQNIXFG4mk2NE7IGjMIKSy4mb4J2b+ZBwbfaTs9YUfOhM73E4th7EginG4jwtVaW9ePtKzMvxBdZ2VaW9eParnpF+S+LYuskz3EwDT4p2a4pamqRjTjJAzImqo3vep0kxgNaiMS5xKZ2vpHgp+CYsV3b2fBOw8+nUiMUmRsoBxwo2Eudt5EmHCpGas79XQiGCw6/Z6ExMVY3vcpnqzhdbTqdAQ+170wEXLncuxK+Vy74Ig3ruLVoRCJ8zZZtQAvXX3KG9h6Vaf4KER4z3pQI2qr3UnYuqpHDF1u1JsAphG9eJJ2NSCOL3a0Lsd1CbAsKFwPniprPLpQMP9taIJAsVzd1pxr5ikYL/dyJha/h9yVP7ATX//AMk7ufVHapDbCiIU1oXcqBPySZzUjjf6uvbrTiGK4SCgL96qro0prS62rl1KSi5h2pMKUGkTEYc7xTOZ/LupnGoB6qFgrTIDl82umaKe9V22uiIEAILQniReeXik5nv1eKd73OTkNAXAQNBYyvYvnYkJRecSdh+dKTtSjQ0TEdGIk7uXOLlT80t1Gw+SNKiFyPnFqTBGO8NRKSM2FCDYhPyRpNhNEI94taaKZ7xkpQFATI0NI3jF1kqy63gns4z/AHSfHRe1dKBqmzp/LJ89F59NKTtfH+6KlA7C8YucneL/AJpfPakw309iB2Zoh84k+dPnF4MmJuomEQNBdkUeLz0mjRb19O7YfwSpqQNheMaYyrxImHc+CEhwoECGNSukLX+5JxQNCBjTk33k0JKIyDs6aeRoUcwiZoxEa9rW7FeKFHo9fD+4o+DQ/RY38Tk6FpmNfhyLk8mWstOzx4/rGY4TQ/tRL7DqpMyJR6vpEPFqpdbLCXs9yEqvlkp5LPR3GXpzMXJ0WBeAhLsQwpmi6VQrpCEub2aFWmpCFHC8F7qstMfNvrKM74temZCcw42EZCWtnB7Fpy2Uy/6yFDmBsxBdNvDQsyPk2PA9QRF0WOq4zBhdiwi8FpxmXpMtx9upgBITtPos6MOIWjNx7j+OpPMZPnJUKosCIMPn6xfvbQudhEB3vgtfJGWZqQDNQpiMMMtjE7t4PoWWWGlSw5t1/PUqEyN9dCWV5WYCqYydLzHLQDwjfvHRb3KzCHgROhXNHl7JcTT+wCPDbwpf3KZv+FcZ/XJAC0ITYez5ddAHBzg9MBVIcNcnkWwJqWiwS94u3vRf8LxQqzWXOD8xS25Os1v3rE7aJjr7YTt1UFH4rYPIs5CMuNk4lO8E0Dt7nVaLk6YhHSRy/L68VMyPizna/WjClWDl81fizEqI/wARn8lE5Sv71DIuQAd/JlXsrNP/2Q==';

    // «Назад» при открытом из темы главном меню. Штатный Lampa: «Назад» в
    // боковом меню уходит по истории активностей (или ничего не делает на
    // корневом экране), поэтому меню не закрывалось и управление «терялось».
    // Пока меню открыто темой, «Назад» закрывает меню и возвращает управление.
    var menuBackArmed = false, menuBackOrig = null;

    function mainMenuOpened() {
        try {
            if (Lampa.Menu && typeof Lampa.Menu.opened === 'function') return !!Lampa.Menu.opened();
        } catch (e) {}
        try {
            return !!(document.body && document.body.classList && document.body.classList.contains('menu--open'));
        } catch (e2) { return false; }
    }

    function closeMainMenu() {
        try {
            if (Lampa.Menu && typeof Lampa.Menu.close === 'function') { Lampa.Menu.close(); return; }
        } catch (e) {}
        try { Lampa.Controller.toggle('content'); } catch (e2) {}
    }

    function menuBackPress() {
        var opened = mainMenuOpened();
        disarmMenuBack();
        if (!opened) return false;
        closeMainMenu();
        return true;
    }

    function armMenuBack() {
        if (menuBackArmed) return;
        menuBackArmed = true;
        try {
            menuBackOrig = Lampa.Controller.back || null;
            Lampa.Controller.back = function () {
                if (menuBackPress()) return;
                if (menuBackOrig) return menuBackOrig.apply(Lampa.Controller, arguments);
                try { Lampa.Activity.backward(); } catch (e) {}
            };
        } catch (e) {}
        try {
            if (Lampa.Activity && typeof Lampa.Activity.call === 'function') {
                Lampa.Activity.call(function () {
                    if (menuBackPress()) return;
                    if (menuBackOrig) return menuBackOrig.apply(Lampa.Controller, arguments);
                    try { Lampa.Activity.backward(); } catch (e) {}
                });
            }
        } catch (e2) {}
    }

    function disarmMenuBack() {
        if (!menuBackArmed) return;
        menuBackArmed = false;
        try {
            if (menuBackOrig) Lampa.Controller.back = menuBackOrig;
        } catch (e) {}
        menuBackOrig = null;
    }

    var TVTheme = (function () {
        var CONTROL = 'radical_themes_tv';
        // Glass of the embedded room scenes. The sets are shot from the left,
        // so the tube glass is a slight trapezoid, not an axis-aligned box:
        // the film frame follows the quad (TL, TR, BR, BL as fractions of the
        // artwork, inset from the inner rim). GLASS is the landscape scene
        // ladd/assets/tv-bg.jpg, GLASS_V the portrait ladd/assets/tv-bg-v.jpg.
        var GLASS = [
            [0.4773, 0.3132], [0.7923, 0.2619], [0.7976, 0.7427], [0.4735, 0.7211]
        ];
        var GLASS_V = [
            [0.3911, 0.3978], [0.7170, 0.3902], [0.7170, 0.5609], [0.3742, 0.5570]
        ];
        var FADE_TIME = 0.22, NOISE_TIME = 0.14, OSD_TIME = 3.2;
        var AUTO_IDLE = 45, AUTO_STEP = 12, MAX_BACKDROPS = 12;

        var host = null, mounted = false, shown = false, inputEnabled = false;
        var catalog = [], root = null, row = 0, column = 0, selected = null, previousFocus = null;
        var nativeName = 'content', nativeController = null;
        var bg = null, bgVertical = false;
        var backdrops = [], current = null, previous = null;
        var fade = 0, noiseT = 0, flashT = 0;
        var noiseFrames = [], noiseIndex = 0;
        var overlays = {};
        var roomLayer = null, roomKey = '';
        var textCache = {}, textKeys = [];
        var audioCtx = null;
        var lastTime = null, clock = 0, lastInput = 0, lastAuto = 0, osdUntil = 0;
        var switches = 0, lastW = 0, lastH = 0;
        var touch = null, lastTouch = 0;

        // Same 5x7 font as the NES scene: titles and OSD digits without CDN fonts.
        var glyphs = {};
        (function () {
            for (var letter in FONT) {
                if (FONT.hasOwnProperty(letter)) glyphs[letter] = FONT[letter].split('/');
            }
            for (var alias in aliases) {
                if (aliases.hasOwnProperty(alias)) glyphs[alias] = glyphs[aliases[alias]];
            }
        })();

        function clamp(n, a, b) { return Math.max(a, Math.min(b, n)); }
        function pad(n) { return (n < 10 ? '0' : '') + n; }

        function enabled() {
            try { return Lampa.Controller.enabled(); } catch (e) { return { name: '', controller: null }; }
        }

        function emit(el, name) {
            if (!el) return;
            var e = document.createEvent('Event');
            e.initEvent(name, false, true);
            el.dispatchEvent(e);
        }

        function effectsOn() {
            var v = storageField('radical_tv_effects', true);
            return v !== false && v !== 'false' && v !== 0 && v !== '0';
        }

        function autoEnabled() {
            var v = storageField('radical_tv_auto', false);
            return v === true || v === 'true' || v === 1 || v === '1';
        }

        function text(paint, value, x, y, size, color, maxChars) {
            value = String(value == null ? '' : value).toUpperCase();
            if (maxChars && value.length > maxChars) value = value.slice(0, Math.max(0, maxChars - 2)) + '..';
            if (!value) return;
            var key = '$' + color + '|' + size + '|' + value;
            var bitmap = textCache[key];
            if (!bitmap) {
                bitmap = document.createElement('canvas');
                bitmap.width = (value.length * 6 - 1) * size;
                bitmap.height = 7 * size;
                var ink = bitmap.getContext('2d');
                if (!ink) return;
                ink.fillStyle = color;
                for (var i = 0; i < value.length; i++) {
                    var g = glyphs[value.charAt(i)] || glyphs['?'];
                    for (var r = 0; r < 7; r++) {
                        for (var c = 0; c < 5; c++) {
                            if (g[r].charAt(c) === '1') ink.fillRect((i * 6 + c) * size, r * size, size, size);
                        }
                    }
                }
                textCache[key] = bitmap;
                textKeys.push(key);
                if (textKeys.length > 160) delete textCache[textKeys.shift()];
            }
            paint.drawImage(bitmap, Math.round(x), Math.round(y));
        }

        function label(paint, value, x, y, size, color, maxChars, glow) {
            if (glow) text(paint, value, x + size, y + size, size, glow, maxChars);
            text(paint, value, x, y, size, color, maxChars);
        }

        function titleLines(value, limit) {
            var str = String(value || 'Без названия').toUpperCase();
            if (str.length <= limit) return [str];
            var split = str.lastIndexOf(' ', limit);
            if (split < 1) split = limit;
            return [str.slice(0, split), str.slice(split).replace(/^\s+/, '')];
        }

        function drawCover(paint, img, x, y, w, h) {
            if (!img || !img.complete || !img.naturalWidth) return false;
            var s = Math.max(w / img.naturalWidth, h / img.naturalHeight);
            var dw = img.naturalWidth * s, dh = img.naturalHeight * s;
            paint.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
            return true;
        }

        // The "no signal" title must fit inside the glass: the glyph cell is
        // 6x7 px per step, and the label keeps 8% margins on both sides.
        function fallbackLabel(paint, r) {
            var size = Math.max(2, Math.round(r.h / 60));
            var limit = Math.max(4, Math.floor(r.w * 0.84 / (6 * size)));
            var lines = titleLines(selected ? selected.title : '', limit);
            var top = r.y + r.h * 0.44 - (lines.length - 1) * 3.5 * size;
            for (var i = 0; i < lines.length; i++) {
                label(paint, lines[i], r.x + r.w * 0.08, top + i * 7 * size, size, '#2c3b46', limit);
            }
        }

        function backdropUrls(film) {
            var out = [];
            function push(u) {
                if (!u) return;
                u = String(u);
                if (u.indexOf('url(') !== -1) {
                    var m = u.match(/url\(['"]?([^'")]+)['"]?\)/);
                    u = m ? m[1] : '';
                }
                if (u && out.indexOf(u) === -1) out.push(u);
            }
            if (!film) return out;
            var d = film.data || {};
            // Lampa rewrites image hosts through its mirror; the raw tmdb
            // domain is often unreachable, so the mirrored URL comes first.
            try {
                if (window.Lampa && Lampa.Utils && typeof Lampa.Utils.cardImgBackground === 'function') {
                    push(Lampa.Utils.cardImgBackground(d));
                }
            } catch (e) {}
            if (d.backdrop_path) push('https://image.tmdb.org/t/p/w1280' + d.backdrop_path);
            // The poster (already mirrored by Lampa for the card) is the
            // last resort before the title label.
            push(film.img || '');
            return out;
        }

        function entryFailed(entry) {
            if (!entry) return true;
            if (entry.failed) return true;
            return !!(entry.image && entry.image.complete && !entry.image.naturalWidth);
        }

        function imageFor(film) {
            if (!film) return null;
            var list = backdropUrls(film);
            for (var u = 0; u < list.length; u++) {
                var url = list[u], i, hit;
                for (i = 0; i < backdrops.length; i++) {
                    if (backdrops[i].url === url) {
                        hit = backdrops.splice(i, 1)[0];
                        backdrops.push(hit);
                        if (entryFailed(hit)) continue;
                        return hit;
                    }
                }
                var entry = { url: url, image: new Image(), failed: false };
                entry.image.onerror = (function (e) {
                    return function () { e.failed = true; };
                })(entry);
                entry.image.src = url;
                backdrops.push(entry);
                while (backdrops.length > MAX_BACKDROPS) {
                    var old = backdrops.shift();
                    // Never clear the art on screen; drop the next candidate instead.
                    if (current && old.url === current.url) { backdrops.push(old); break; }
                    if (previous && old.url === previous.url) { backdrops.push(old); break; }
                    old.image.src = '';
                }
                if (entryFailed(entry)) continue;
                return entry;
            }
            return null;
        }

        function posterImage(film) {
            if (!film || !film.img) return null;
            var entry = imageFor({ img: film.img, data: {} });
            return entry && entry.image && entry.image.complete && entry.image.naturalWidth ? entry.image : null;
        }

        function metaFor(film) {
            if (!film) return '';
            var d = film.data || {};
            var date = d.release_date || d.first_air_date || '';
            var parts = [];
            if (date) parts.push(String(date).slice(0, 4));
            if (film.vote) parts.push('* ' + film.vote);
            // The channel is already announced by the CH label above.
            return parts.join('  ·  ');
        }

        function roundRectPath(paint, x, y, w, h, r) {
            paint.beginPath();
            if (typeof paint.arc !== 'function' || typeof paint.moveTo !== 'function') {
                paint.rect(x, y, w, h);
                return;
            }
            r = Math.min(r, w / 2, h / 2);
            paint.moveTo(x + r, y);
            paint.arc(x + w - r, y + r, r, -Math.PI / 2, 0);
            paint.arc(x + w - r, y + h - r, r, 0, Math.PI / 2);
            paint.arc(x + r, y + h - r, r, Math.PI / 2, Math.PI);
            paint.arc(x + r, y + r, r, Math.PI, Math.PI * 1.5);
            if (typeof paint.closePath === 'function') paint.closePath();
        }

        function glassQuad(W, H) {
            if (bg && bg.complete && bg.naturalWidth) {
                var gl = bgVertical ? GLASS_V : GLASS;
                var s = Math.max(W / bg.naturalWidth, H / bg.naturalHeight);
                var ox = (W - bg.naturalWidth * s) / 2;
                var oy = (H - bg.naturalHeight * s) / 2;
                var out = [];
                for (var i = 0; i < 4; i++) {
                    out.push({
                        x: ox + gl[i][0] * bg.naturalWidth * s,
                        y: oy + gl[i][1] * bg.naturalHeight * s
                    });
                }
                return out;
            }
            return [
                { x: W * 0.3, y: H * 0.28 }, { x: W * 0.7, y: H * 0.28 },
                { x: W * 0.7, y: H * 0.72 }, { x: W * 0.3, y: H * 0.72 }
            ];
        }

        function quadBox(q) {
            var minX = q[0].x, maxX = q[0].x, minY = q[0].y, maxY = q[0].y;
            for (var i = 1; i < q.length; i++) {
                if (q[i].x < minX) minX = q[i].x;
                if (q[i].x > maxX) maxX = q[i].x;
                if (q[i].y < minY) minY = q[i].y;
                if (q[i].y > maxY) maxY = q[i].y;
            }
            return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
        }

        // y of the (nearly straight) edge a->b at horizontal position x.
        function edgeYAt(a, b, x) {
            if (b.x === a.x) return (a.y + b.y) / 2;
            return a.y + (b.y - a.y) * (x - a.x) / (b.x - a.x);
        }

        function trimPoint(A, B, t) {
            var dx = B.x - A.x, dy = B.y - A.y;
            var L = Math.sqrt(dx * dx + dy * dy) || 1;
            t = Math.min(t, L * 0.45);
            return { x: A.x + dx / L * t, y: A.y + dy / L * t };
        }

        // Rounded quad path; falls back to the bounding box when the context
        // has no path verbs (the test double).
        function quadPath(paint, q, radius) {
            paint.beginPath();
            if (typeof paint.moveTo !== 'function' || typeof paint.lineTo !== 'function') {
                var b = quadBox(q);
                paint.rect(b.x, b.y, b.w, b.h);
                return;
            }
            var n = q.length;
            for (var i = 0; i < n; i++) {
                var A = q[i], P = q[(i + n - 1) % n], N = q[(i + 1) % n];
                var s = trimPoint(A, P, radius), e = trimPoint(A, N, radius);
                if (i === 0) paint.moveTo(s.x, s.y);
                else paint.lineTo(s.x, s.y);
                if (typeof paint.quadraticCurveTo === 'function') paint.quadraticCurveTo(A.x, A.y, e.x, e.y);
                else paint.lineTo(e.x, e.y);
            }
            if (typeof paint.closePath === 'function') paint.closePath();
        }

        // Uniform inward offset of a convex quad (edge offset + intersect).
        function insetQuad(q, k) {
            var n = q.length, cx = 0, cy = 0, i;
            for (i = 0; i < n; i++) { cx += q[i].x; cy += q[i].y; }
            cx /= n; cy /= n;
            var edges = [];
            for (i = 0; i < n; i++) {
                var A = q[i], B = q[(i + 1) % n];
                var dx = B.x - A.x, dy = B.y - A.y;
                var L = Math.sqrt(dx * dx + dy * dy) || 1;
                var ux = dx / L, uy = dy / L, nx = -uy, ny = ux;
                if (nx * (cx - A.x) + ny * (cy - A.y) < 0) { nx = -nx; ny = -ny; }
                edges.push({ px: A.x + nx * k, py: A.y + ny * k, ux: ux, uy: uy });
            }
            var out = [];
            for (i = 0; i < n; i++) {
                var E1 = edges[(i + n - 1) % n], E2 = edges[i];
                var det = E1.ux * E2.uy - E1.uy * E2.ux;
                if (Math.abs(det) < 1e-9) { out.push({ x: E2.px, y: E2.py }); continue; }
                var t = ((E2.px - E1.px) * E2.uy - (E2.py - E1.py) * E2.ux) / det;
                out.push({ x: E1.px + t * E1.ux, y: E1.py + t * E1.uy });
            }
            return out;
        }

        function screenRect(W, H) {
            return quadBox(glassQuad(W, H));
        }

        function overlayCanvas(kind, build) {
            var w = Math.max(8, Math.round(lastW)), h = Math.max(8, Math.round(lastH));
            var r = screenRect(lastW, lastH);
            var key = kind + Math.round(r.w) + 'x' + Math.round(r.h);
            if (overlays[key]) return overlays[key];
            var keys = [], k;
            for (k in overlays) {
                if (overlays.hasOwnProperty(k)) keys.push(k);
            }
            if (keys.length > 6) delete overlays[keys[0]];
            var cv = document.createElement('canvas');
            cv.width = Math.max(8, Math.round(r.w));
            cv.height = Math.max(8, Math.round(r.h));
            var c = cv.getContext('2d');
            if (!c) return null;
            build(c, cv.width, cv.height);
            overlays[key] = cv;
            return cv;
        }

        function buildScan(c, w, h) {
            c.fillStyle = 'rgba(20,60,45,0.05)';
            c.fillRect(0, 0, w, h);
            c.fillStyle = 'rgba(0,0,0,0.30)';
            for (var y = 0; y < h; y += 3) c.fillRect(0, y, w, 1);
        }

        function buildVignette(c, w, h) {
            if (typeof c.createRadialGradient === 'function') {
                var g = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.32, w / 2, h / 2, Math.max(w, h) * 0.78);
                g.addColorStop(0, 'rgba(0,0,0,0)');
                g.addColorStop(0.72, 'rgba(0,0,0,0.10)');
                g.addColorStop(1, 'rgba(0,0,0,0.52)');
                c.fillStyle = g;
                c.fillRect(0, 0, w, h);
                return;
            }
            for (var i = 1; i <= 8; i++) {
                c.fillStyle = 'rgba(0,0,0,' + (0.045 * i) + ')';
                var inset = Math.round(Math.min(w, h) * 0.028 * (8 - i));
                c.fillRect(0, 0, w, Math.max(1, inset));
                c.fillRect(0, h - Math.max(1, inset), w, inset);
                c.fillRect(0, 0, Math.max(1, inset), h);
                c.fillRect(w - Math.max(1, inset), 0, inset, h);
            }
        }

        function ensureNoise() {
            if (noiseFrames.length) return;
            for (var f = 0; f < 2; f++) {
                var cv = document.createElement('canvas');
                cv.width = 96;
                cv.height = 64;
                var c = cv.getContext('2d');
                if (!c) return;
                for (var y = 0; y < 64; y++) {
                    for (var x = 0; x < 96; x++) {
                        var v = Math.floor(Math.random() * 256);
                        c.fillStyle = 'rgb(' + v + ',' + v + ',' + v + ')';
                        c.fillRect(x, y, 1, 1);
                    }
                }
                noiseFrames.push(cv);
            }
        }

        function clickSound() {
            try {
                var AC = window.AudioContext || window.webkitAudioContext;
                if (!AC) return;
                if (!audioCtx) audioCtx = new AC();
                if (audioCtx.state === 'suspended') audioCtx.resume();
                var t = audioCtx.currentTime;
                var osc = audioCtx.createOscillator();
                var gain = audioCtx.createGain();
                osc.type = 'square';
                osc.frequency.setValueAtTime(110, t);
                gain.gain.setValueAtTime(0.05, t);
                gain.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
                osc.connect(gain);
                gain.connect(audioCtx.destination);
                osc.start(t);
                osc.stop(t + 0.05);
            } catch (e) {}
        }

        function announce() {
            if (!host || !selected) return;
            host.canvas.setAttribute('aria-label', 'Телевизор. ' + selected.title + '. Канал ' + pad(row + 1) + ', фильм ' + (column + 1) + '. Стрелки — каналы, OK — открыть, Назад — выход.');
        }

        function tune(noisy) {
            if (!selected) return;
            var next = imageFor(selected);
            if (current && next && current.url !== next.url) {
                previous = current;
                fade = FADE_TIME;
            }
            current = next;
            // Warm the neighbours so the next flip is instant.
            var len = catalog[row] ? catalog[row].films.length : 0;
            if (len > 1) imageFor(catalog[row].films[(column + 1) % len]);
            if (len > 2) imageFor(catalog[row].films[(column - 1 + len) % len]);
            if (noisy) {
                switches++;
                lastInput = clock;
                if (effectsOn()) {
                    noiseT = NOISE_TIME;
                    ensureNoise();
                    clickSound();
                }
                osdUntil = clock + OSD_TIME;
            }
            announce();
        }

        function select(r, c, noisy) {
            row = clamp(r, 0, catalog.length - 1);
            column = clamp(c, 0, Math.max(0, catalog[row].films.length - 1));
            selected = catalog[row].films[column] || null;
            focusNative();
            tune(noisy !== false);
        }

        function stepFilm(delta) {
            if (!mounted || !shown || !inputEnabled || !catalog.length || !host.canShow()) return;
            adoptCatalog(host.collectCatalog());
            if (!selected) return;
            // Lampa convention: Left on the first card opens the menu.
            if (delta < 0 && column === 0) {
                lastInput = clock;
                leave('menu');
                return;
            }
            var len = catalog[row].films.length;
            var next = clamp(column + delta, 0, len - 1);
            if (next === column) {
                lastInput = clock;
                osdUntil = clock + OSD_TIME;
                return;
            }
            column = next;
            select(row, column, true);
        }

        function stepRow(delta) {
            if (!mounted || !shown || !inputEnabled || !catalog.length || !host.canShow()) return;
            adoptCatalog(host.collectCatalog());
            if (!selected) return;
            var r = row + delta;
            if (r < 0) { leave('up'); return; }
            if (r >= catalog.length) {
                // The first page can hold one lazy row: nudge the native line.
                if (nativeLineElement() && nativeController && typeof nativeController.down === 'function') {
                    nativeController.down();
                    takeControl();
                }
                focusNative();
                return;
            }
            select(r, Math.min(column, catalog[r].films.length - 1), true);
        }

        function openFilm() {
            if (!shown || !selected || !host.canShow()) return;
            flashT = 0.12;
            lastInput = clock;
            emit(selected.el, 'hover:enter');
            host.refresh();
        }

        function longPress() {
            if (!shown || !selected || !host.canShow()) return;
            emit(selected.el, 'hover:long');
            host.refresh();
        }

        function leave(where) {
            if (!mounted) return;
            if (where === 'back') Lampa.Activity.backward();
            else if (where === 'up') {
                Lampa.Controller.toggle(nativeName || 'content');
                var ctrl = enabled().controller;
                if (ctrl && typeof ctrl.up === 'function') ctrl.up();
                else Lampa.Controller.toggle('head');
            } else {
                Lampa.Controller.toggle(where);
                if (where === 'menu') armMenuBack();
            }
            host.refresh();
        }

        function takeControl() {
            if (!mounted || !shown || !host.canShow()) return;
            var e = enabled();
            if (e.name !== CONTROL && canDisplay(e.name)) {
                nativeName = e.name || 'content';
                nativeController = e.controller;
                Lampa.Controller.toggle(CONTROL);
            }
        }

        function nativeLineElement() {
            try {
                var el = nativeController.link.render(true);
                return el.nodeType ? el : el[0];
            } catch (e) { return null; }
        }

        function focusNative() {
            if (!selected || !host) return;
            // Let the real Line controller scroll to the row first. This drives
            // Lampa's lazy rows, onMore, last-focus memory and image visibility.
            var line = nativeLineElement();
            var currentRow = -1;
            for (var i = 0; i < catalog.length; i++) {
                if (catalog[i].el === line) currentRow = i;
            }
            if (line && currentRow >= 0 && currentRow !== row) {
                var dir = currentRow < row ? 'down' : 'up';
                var steps = Math.min(30, Math.abs(currentRow - row));
                for (i = 0; i < steps; i++) {
                    if (!nativeController || typeof nativeController[dir] !== 'function') break;
                    nativeController[dir]();
                    var next = enabled();
                    if (!canDisplay(next.name)) { host.refresh(); return; }
                    if (next.name !== CONTROL) {
                        nativeName = next.name;
                        nativeController = next.controller;
                    }
                }
                takeControl();
            }
            if (previousFocus && previousFocus !== selected.el) setClass(previousFocus, 'focus', false);
            var nativeFocus = catalog[row].el.querySelectorAll('.card.focus, .card-more.focus, .items-line__more.focus');
            for (var f = 0; f < nativeFocus.length; f++) {
                if (nativeFocus[f] !== selected.el) setClass(nativeFocus[f], 'focus', false);
            }
            setClass(selected.el, 'focus', true);
            previousFocus = selected.el;
            var reveal = [catalog[row].el, selected.el];
            for (var j = 0; j < reveal.length; j++) {
                if (!reveal[j].called_visible && reveal[j] !== root) {
                    reveal[j].called_visible = true;
                    emit(reveal[j], 'visible');
                }
            }
            emit(selected.el, 'hover:focus');
            host.refresh();
        }

        function canDisplay(name) {
            if (name === CONTROL) return true;
            if (name !== 'content' && name !== 'items_line') return false;
            var page = host && host.getRoot();
            var focus = page && page.querySelector('.selector.focus');
            if (!focus) return true;
            while (focus && focus !== page) {
                if (focus.classList && (focus.classList.contains('card') || focus.classList.contains('card-more') || focus.classList.contains('items-line__more'))) return true;
                focus = focus.parentNode;
            }
            return false;
        }

        function keepVisible(name) {
            return name === CONTROL || name === 'content' || name === 'items_line' || name === 'menu' || name === 'head' || name === 'select' || name === 'modal' || name === 'settings' || name === 'settings_component';
        }

        function interaction(on) {
            var changed = inputEnabled !== on;
            inputEnabled = on;
            if (changed) lastTime = null;
            if (!on && changed) touch = null;
            if (on) disarmMenuBack();
            var nativeUI = host && host.isVisible() && !on;
            var name = enabled().name;
            setClass(document.body, 'rt-native-head', nativeUI && name === 'head');
            setClass(document.body, 'rt-native-content', nativeUI && (name === 'content' || name === 'items_line'));
        }

        function adoptCatalog(next) {
            if (next === catalog) return;
            var newRoot = next.root !== root;
            var keep = selected && selected.el;
            catalog = next;
            if (newRoot) {
                root = next.root;
                keep = null;
                row = column = 0;
            }
            if (!catalog.length) { selected = null; current = previous = null; fade = 0; return; }
            var found = false;
            var focusRow = -1, focusCol = 0;
            for (var r = 0; r < catalog.length; r++) {
                for (var c = 0; c < catalog[r].films.length; c++) {
                    var el = catalog[r].films[c].el;
                    if (el === keep) { row = r; column = c; found = true; }
                    if (el.classList.contains('focus')) { focusRow = r; focusCol = c; }
                }
            }
            if (!found) {
                if (newRoot && focusRow >= 0) { row = focusRow; column = focusCol; }
                row = clamp(row, 0, catalog.length - 1);
                column = clamp(column, 0, Math.max(0, catalog[row].films.length - 1));
            }
            selected = catalog[row].films[column] || null;
            if (found) {
                // Same film after a reflow: keep the tuned channel on screen.
                var keepEntry = imageFor(selected);
                if (!current || current.url !== keepEntry.url) {
                    if (current) previous = current;
                    current = keepEntry;
                    fade = 0;
                }
            } else {
                current = imageFor(selected);
                previous = null;
                fade = 0;
                osdUntil = clock + OSD_TIME;
            }
            announce();
        }

        function tick(dt) {
            if (fade > 0) {
                fade -= dt;
                if (fade <= 0) { fade = 0; previous = null; }
            }
            if (noiseT > 0) noiseT -= dt;
            if (flashT > 0) flashT -= dt;
            // If the tuned backdrop failed to load, advance down the
            // fallback chain (mirror -> tmdb -> poster) on the next frame.
            if (selected && entryFailed(current)) {
                var retry = imageFor(selected);
                if (retry !== current) {
                    previous = null;
                    current = retry;
                    fade = 0;
                }
            }
            if (!lastInput) lastInput = clock;
            if (!lastAuto) lastAuto = clock;
            // Ambient mode: the television keeps surfing on its own.
            if (inputEnabled && autoEnabled() && catalog.length && selected &&
                clock - lastInput > AUTO_IDLE && clock - lastAuto > AUTO_STEP) {
                lastAuto = clock;
                stepFilm(1);
            }
        }

        function drawOsd(ctx, r, q) {
            var m = Math.max(6, r.w * 0.05);
            // Nothing on the OSD may ever touch the bezel: the whole block
            // is clipped to the rounded glass quad.
            ctx.save();
            quadPath(ctx, q, Math.min(r.w, r.h) * 0.10);
            ctx.clip();
            var size = Math.max(2, Math.round(r.h / 52));
            var chY = edgeYAt(q[0], q[1], r.x + m) + r.h * 0.055;
            label(ctx, 'CH ' + pad(row + 1), r.x + m, chY, size, '#7dffa8', 8, 'rgba(4,36,18,0.85)');
            var barH = Math.max(28, r.h * 0.3);
            var posterH = barH * 0.68, posterW = posterH * 0.68;
            var px = r.x + m, tx = px + posterW + m * 0.7;
            // The glass floor slopes: anchor the block to the rim under it.
            var floorY = edgeYAt(q[3], q[2], px) - m;
            var py = floorY - (barH + posterH) / 2;
            var titleSize = Math.max(2, Math.round(r.h / 64));
            var metaSize = Math.max(1, titleSize - 3);
            var limit = Math.max(6, Math.floor((r.x + r.w - tx - m) / (6 * titleSize)));
            var lines = titleLines(selected ? selected.title : '', limit);
            // Keep the title+meta block above the glass floor even when the
            // title wraps to two lines.
            var blockH = lines.length * 7 * titleSize + titleSize + 7 * metaSize;
            var startY = Math.min(py, floorY - blockH);
            if (startY < chY + 8 * size) {
                lines = [lines[0]];
                blockH = 7 * titleSize + titleSize + 7 * metaSize;
                startY = Math.min(py, floorY - blockH);
            }
            // The dark band hugs the block instead of a fixed height.
            ctx.save();
            ctx.globalAlpha = 0.62;
            ctx.fillStyle = '#05070a';
            ctx.fillRect(r.x, Math.min(py, startY) - m * 0.5, r.w, r.h - Math.min(py, startY) + m * 0.5);
            ctx.restore();
            var img = posterImage(selected);
            if (img) {
                ctx.save();
                roundRectPath(ctx, px, py, posterW, posterH, Math.min(posterW, posterH) * 0.06);
                ctx.clip();
                drawCover(ctx, img, px, py, posterW, posterH);
                ctx.restore();
            } else {
                ctx.fillStyle = '#22303c';
                ctx.fillRect(px, py, posterW, posterH);
            }
            ctx.fillStyle = 'rgba(255,255,255,0.35)';
            ctx.fillRect(px, py, posterW, 1);
            ctx.fillRect(px, py + posterH - 1, posterW, 1);
            ctx.fillRect(px, py, 1, posterH);
            ctx.fillRect(px + posterW - 1, py, 1, posterH);
            for (var i = 0; i < lines.length; i++) {
                label(ctx, lines[i], tx, startY + i * 7 * titleSize, titleSize, '#f4f8ff', limit, 'rgba(0,0,0,0.8)');
            }
            var metaLimit = Math.max(6, Math.floor((r.x + r.w - tx - m) / (6 * metaSize)));
            text(ctx, metaFor(selected), tx, startY + lines.length * 7 * titleSize + titleSize, metaSize, '#9fd8b6', metaLimit);
            ctx.restore();
        }

        function paintPicture(ctx, rect) {
            var painted = false;
            if (fade > 0 && previous && previous.image) {
                painted = drawCover(ctx, previous.image, rect.x, rect.y, rect.w, rect.h) || painted;
                if (current && current.image) {
                    ctx.save();
                    ctx.globalAlpha = clamp(1 - fade / FADE_TIME, 0, 1);
                    painted = drawCover(ctx, current.image, rect.x, rect.y, rect.w, rect.h) || painted;
                    ctx.restore();
                }
            } else if (current && current.image) {
                painted = drawCover(ctx, current.image, rect.x, rect.y, rect.w, rect.h);
            }
            return painted;
        }

        function maskedRoom(W, H, q) {
            var key = Math.round(W) + 'x' + Math.round(H) + '|';
            for (var k = 0; k < q.length; k++) key += Math.round(q[k].x) + ',' + Math.round(q[k].y) + ';';
            key += '|' + (bg && bg.complete && bg.naturalWidth ? '1' : '0');
            if (roomKey === key && roomLayer) return roomLayer;
            var cv = document.createElement('canvas');
            cv.width = Math.max(8, Math.round(W));
            cv.height = Math.max(8, Math.round(H));
            var c = cv.getContext('2d');
            if (!c || typeof c.globalCompositeOperation !== 'string' || typeof c.fill !== 'function') return null;
            drawCover(c, bg, 0, 0, W, H);
            // Punch the glass out with a feathered edge. The film frame is
            // drawn BEHIND this layer and only shows through the hole, so it
            // can never touch the bezel at any viewport aspect. The hole
            // follows the tilted glass quad, not an axis-aligned box.
            var box = quadBox(q);
            var radius = Math.min(box.w, box.h) * 0.10;
            c.globalCompositeOperation = 'destination-out';
            for (var i = 0; i <= 5; i++) {
                c.fillStyle = 'rgba(0,0,0,' + (i === 5 ? 1 : 0.25) + ')';
                quadPath(c, insetQuad(q, i * 1.5), Math.max(2, radius - i * 1.5));
                c.fill();
            }
            c.globalCompositeOperation = 'source-over';
            roomLayer = cv;
            roomKey = key;
            return roomLayer;
        }

        function render(ctx, env) {
            if (!mounted || !shown) return;
            adoptCatalog(env.catalog);
            var dt = lastTime === null ? 0 : clamp(env.time - lastTime, 0, 0.05);
            lastTime = env.time;
            clock += dt;
            lastW = env.width;
            lastH = env.height;
            tick(dt);
            // Portrait viewports switch to the vertical room scene.
            var wantV = env.height > env.width;
            if (wantV !== bgVertical) {
                bgVertical = wantV;
                bg = new Image();
                bg.src = wantV ? TV_BG_V_DATA : TV_BG_DATA;
                roomLayer = null;
                roomKey = '';
            }
            var q = glassQuad(env.width, env.height);
            var r = screenRect(env.width, env.height);
            var room = (bg && bg.complete && bg.naturalWidth) ? maskedRoom(env.width, env.height, q) : null;
            if (room) {
                // The film frame stands BEHIND the television: the room art
                // with the punched glass lies over it, hiding the picture
                // edges under the bezel on every viewport size.
                var pad = Math.max(6, Math.min(r.w, r.h) * 0.035);
                var p = { x: r.x - pad, y: r.y - pad, w: r.w + pad * 2, h: r.h + pad * 2 };
                if (!paintPicture(ctx, p)) {
                    ctx.fillStyle = '#0d1216';
                    ctx.fillRect(p.x, p.y, p.w, p.h);
                    fallbackLabel(ctx, r);
                }
                ctx.drawImage(room, 0, 0, env.width, env.height);
            } else {
                if (bg && bg.complete && bg.naturalWidth) drawCover(ctx, bg, 0, 0, env.width, env.height);
                else {
                    ctx.fillStyle = '#0b0a08';
                    ctx.fillRect(0, 0, env.width, env.height);
                }
            }
            ctx.save();
            quadPath(ctx, q, Math.min(r.w, r.h) * 0.10);
            ctx.clip();
            if (!room && !paintPicture(ctx, r)) {
                ctx.fillStyle = '#0d1216';
                ctx.fillRect(r.x, r.y, r.w, r.h);
                fallbackLabel(ctx, r);
            }
            if (effectsOn()) {
                var scan = overlayCanvas('scan', buildScan);
                if (scan) ctx.drawImage(scan, r.x, r.y, r.w, r.h);
                var vig = overlayCanvas('vig', buildVignette);
                if (vig) ctx.drawImage(vig, r.x, r.y, r.w, r.h);
                if (noiseT > 0 && noiseFrames.length) {
                    noiseIndex = (noiseIndex + 1) % noiseFrames.length;
                    ctx.save();
                    ctx.globalAlpha = 0.35 * clamp(noiseT / NOISE_TIME, 0, 1);
                    ctx.drawImage(noiseFrames[noiseIndex], r.x, r.y, r.w, r.h);
                    ctx.restore();
                    ctx.save();
                    ctx.globalAlpha = 0.1;
                    ctx.fillStyle = '#ffffff';
                    ctx.fillRect(r.x, r.y + ((clock * 0.55) % 1) * r.h, r.w, Math.max(2, r.h * 0.05));
                    ctx.restore();
                }
            }
            if (flashT > 0) {
                ctx.save();
                ctx.globalAlpha = clamp(flashT / 0.12, 0, 1) * 0.55;
                ctx.fillStyle = '#e8f4ff';
                ctx.fillRect(r.x, r.y, r.w, r.h);
                ctx.restore();
            }
            ctx.restore();
            if (clock < osdUntil) drawOsd(ctx, r, q);
        }

        function pointerAllowed() {
            if (!shown || !host) return false;
            if (inputEnabled) return host.canShow();
            var name = enabled().name;
            return (name === 'head' || name === 'content' || name === 'items_line') && host.canResume();
        }

        function resumePointer() {
            if (!pointerAllowed()) return false;
            if (inputEnabled) return true;
            adoptCatalog(host.collectCatalog());
            if (!selected) return false;
            Lampa.Controller.toggle('content');
            var focused = root.querySelectorAll('.selector.focus');
            for (var i = 0; i < focused.length; i++) setClass(focused[i], 'focus', false);
            if (Lampa.Controller.collectionFocus) Lampa.Controller.collectionFocus(selected.el, root);
            setClass(selected.el, 'focus', true);
            interaction(true);
            takeControl();
            host.refresh();
            return host.canShow();
        }

        function tapZone(x, width) {
            if (x < width / 3) stepFilm(-1);
            else if (x > width * 2 / 3) stepFilm(1);
            else openFilm();
        }

        function onClick(e) {
            if (Date.now() - lastTouch < 700 || !shown) return;
            if (!resumePointer()) return;
            var b = host.canvas.getBoundingClientRect();
            tapZone(e.clientX - b.left, b.width || 1);
        }

        function onTouchStart(e) {
            if (!e.touches || e.touches.length !== 1) { touch = null; return; }
            touch = { x: e.touches[0].clientX, y: e.touches[0].clientY };
        }

        function onTouchEnd(e) {
            if (!touch || !e.changedTouches || !e.changedTouches.length) return;
            var end = e.changedTouches[0];
            var dx = end.clientX - touch.x, dy = end.clientY - touch.y;
            touch = null;
            lastTouch = Date.now();
            if (e.cancelable) e.preventDefault();
            if (!resumePointer()) return;
            if (Math.max(Math.abs(dx), Math.abs(dy)) > 28) {
                if (Math.abs(dx) > Math.abs(dy)) stepFilm(dx < 0 ? 1 : -1);
                else stepRow(dy > 0 ? 1 : -1);
            } else {
                var b = host.canvas.getBoundingClientRect();
                tapZone(end.clientX - b.left, b.width || 1);
            }
        }

        function onTouchCancel() { touch = null; }

        function mount(context) {
            host = context;
            mounted = true;
            shown = inputEnabled = false;
            catalog = []; root = null; row = column = 0; selected = previousFocus = null;
            nativeName = 'content'; nativeController = null;
            current = previous = null; fade = noiseT = flashT = 0;
            backdrops = []; overlays = {}; textCache = {}; textKeys = []; roomLayer = null; roomKey = '';
            noiseFrames = []; noiseIndex = 0; switches = 0;
            lastTime = null; clock = 0; lastInput = lastAuto = osdUntil = 0;
            touch = null; lastTouch = 0;
            bgVertical = typeof window !== 'undefined' && window.innerHeight > window.innerWidth;
            bg = new Image();
            bg.src = bgVertical ? TV_BG_V_DATA : TV_BG_DATA;
            host.canvas.addEventListener('click', onClick);
            host.canvas.addEventListener('touchstart', onTouchStart, false);
            host.canvas.addEventListener('touchend', onTouchEnd, false);
            host.canvas.addEventListener('touchcancel', onTouchCancel, false);
            Lampa.Controller.add(CONTROL, {
                invisible: true,
                toggle: function () {}, update: function () {},
                up: function () { stepRow(-1); }, down: function () { stepRow(1); },
                left: function () { stepFilm(-1); }, right: function () { stepFilm(1); },
                enter: openFilm, long: longPress,
                back: function () { leave('back'); }, finish: function () { leave('back'); }
            });
        }

        function activate() {
            if (!host) return;
            adoptCatalog(host.collectCatalog());
            takeControl();
        }

        function visibility(on) {
            shown = on;
            lastTime = null;
            touch = null;
            if (!on) {
                osdUntil = 0;
                disarmMenuBack();
                if (enabled().name === CONTROL) Lampa.Controller.toggle(nativeName || 'content');
            } else {
                lastInput = clock;
                lastAuto = clock;
                osdUntil = clock + OSD_TIME;
            }
        }

        function unmount() {
            disarmMenuBack();
            mounted = shown = inputEnabled = false;
            if (host) {
                host.canvas.removeEventListener('click', onClick);
                host.canvas.removeEventListener('touchstart', onTouchStart, false);
                host.canvas.removeEventListener('touchend', onTouchEnd, false);
                host.canvas.removeEventListener('touchcancel', onTouchCancel, false);
            }
            if (enabled().name === CONTROL) Lampa.Controller.toggle(nativeName || 'content');
            for (var i = 0; i < backdrops.length; i++) backdrops[i].image.src = '';
            backdrops = []; overlays = {}; textCache = {}; textKeys = []; roomLayer = null; roomKey = '';
            noiseFrames = [];
            if (bg) bg.src = '';
            bg = null;
            catalog = []; root = null; selected = previousFocus = null;
            current = previous = null;
            nativeController = host = null;
            lastTime = null;
        }

        return {
            name: 'Телевизор',
            desc: 'Пузатый GoldStar в советской стенке. Переключайте фильмы как каналы.',
            pixelRatio: 1, preview: TV_PREVIEW_DATA,
            mount: mount, activate: activate, visibility: visibility, unmount: unmount,
            canDisplay: canDisplay, keepVisible: keepVisible, interaction: interaction, render: render,
            getCardRect: function () { return screenRect(lastW || 1, lastH || 1); },
            getState: function () {
                return {
                    row: row, column: column, channel: pad(row + 1),
                    title: selected ? selected.title : '',
                    visible: shown, interactive: inputEnabled,
                    osd: !!shown && clock < osdUntil,
                    switching: noiseT > 0,
                    backdrop: current ? current.url : '',
                    vertical: bgVertical,
                    switches: switches
                };
            }
        };
    })();

    registerTheme('tv', TVTheme);

    // =========================================================================
    // БАЗОВЫЙ СТИЛЬ (ГАЛЕРЕЯ И ХОЛСТ)
    // =========================================================================
    function injectStyles() {
        var existing = document.getElementById(STYLE_ID);
        if (existing && existing.parentNode) existing.parentNode.removeChild(existing);
        var style = document.createElement('style');
        style.id = STYLE_ID;
        style.type = 'text/css';
        style.appendChild(document.createTextNode([
            'body.rt-canvas-active:not(.theme-nes):not(.theme-tv) .wrap,body.rt-canvas-active .wrap__content,body.rt-canvas-active .head{opacity:0!important;pointer-events:none!important}',
            'body.theme-nes.rt-canvas-active .wrap{z-index:46!important;pointer-events:none!important;background:transparent!important}',
            'body.theme-nes.rt-canvas-active .wrap__content *{pointer-events:none!important}',
            'body.theme-nes.rt-canvas-active .wrap__left{opacity:0!important;pointer-events:none!important}',
            'body.theme-nes.rt-canvas-active.menu--open .wrap__left{opacity:1!important;pointer-events:auto!important;background:#101c36;box-shadow:4px 0 #e8a44c}',
            'body.theme-nes.rt-canvas-active.menu--open .wrap__left>.scroll{background:#101c36;box-shadow:4px 0 #e8a44c}',
            'body.rt-native-head.rt-canvas-active .head{opacity:1!important;pointer-events:auto!important;z-index:47!important;background:#101c36;border-bottom:3px solid #e8a44c}',
            'body.rt-native-content.rt-canvas-active .wrap__content{opacity:1!important;pointer-events:none!important}',
            'body.rt-native-content.rt-canvas-active .wrap__content .selector{pointer-events:auto!important}',
            'body.rt-native-content.rt-canvas-active .wrap__content .card,body.rt-native-content.rt-canvas-active .wrap__content .card-more,body.rt-native-content.rt-canvas-active .wrap__content .items-line{opacity:0!important;pointer-events:none!important}',
            'body.theme-nes.rt-canvas-active .menu__item,body.rt-native-head .head__action,body.rt-native-content .simple-button,body.rt-native-content .category-filter{border-radius:0!important}',
            'body.theme-nes.rt-canvas-active .menu__item.focus,body.rt-native-head .head__action.focus,body.rt-native-content .simple-button.focus,body.rt-native-content .category-filter.focus{background:#f8c058!important;color:#101c36!important;box-shadow:0 0 0 2px #fff0cc}',
            '.rt-stage-canvas{position:fixed;left:0;top:0;width:100vw;height:100vh;z-index:45;display:none;touch-action:none;image-rendering:pixelated;image-rendering:crisp-edges}',
            'body.rt-canvas-passive .rt-stage-canvas{pointer-events:none!important}',
            'body.rt-native-head.rt-canvas-passive .rt-stage-canvas,body.rt-native-content.rt-canvas-passive .rt-stage-canvas{pointer-events:auto!important}',
            '.rt-gal{display:flex;flex-direction:column;height:100%;width:100%;box-sizing:border-box;padding:1.4em;overflow:hidden}',
            '.rt-gal__head{display:flex;align-items:baseline;gap:0.8em;flex-wrap:wrap;margin-bottom:0.8em}',
            '.rt-gal__title{font-size:1.5em;font-weight:700}',
            '.rt-gal__sub{font-size:0.85em;opacity:0.7}',
            '.rt-gal__empty{margin:2em 0;padding:1.6em;border-radius:0.9em;border:1px dashed rgba(255,255,255,0.28);background:rgba(255,255,255,0.04);line-height:1.5;max-width:44em}',
            '.rt-gal__grid{flex:1;min-height:0;overflow-y:auto;display:grid;grid-template-columns:repeat(auto-fill,minmax(14em,1fr));gap:0.8em;align-content:start}',
            '.rt-skin-card{display:flex;flex-direction:column;gap:0.4em;padding:0.75em;border-radius:0.9em;background:rgba(255,255,255,0.06);border:0.16em solid transparent;cursor:pointer;position:relative}',
            '.rt-skin-card.focus{border-color:#a77bff;background:rgba(255,255,255,0.12)}',
            '.rt-skin-card--active::after{content:"✓ АКТИВНА";position:absolute;top:0.5em;right:0.5em;font-size:0.65em;font-weight:800;padding:0.18em 0.5em;border-radius:999px;background:#a77bff;color:#000}',
            '.rt-skin-card__name{font-size:0.98em;font-weight:700}',
            '.rt-skin-card__desc{font-size:0.78em;opacity:0.72;line-height:1.3}',
            '.rt-skin-preview{height:9em;position:relative;overflow:hidden;background:#182336;border-radius:0.4em;margin-bottom:0.4em}',
            '.rt-skin-preview--nes{background:#5c94fc;border-bottom:1em solid #c85828;border-radius:0;image-rendering:pixelated}',
            '.rt-skin-preview__block{position:absolute;top:1em;left:22%;width:2em;height:2em;border:3px solid #ffe0a0;background:#e89c48;color:#70301c;text-align:center;font:bold 1.3em/2em monospace;box-shadow:3px 3px #70301c}',
            '.rt-skin-preview__block+.rt-skin-preview__block{left:65%}',
            '.rt-skin-preview__hero{position:absolute;width:80px;height:80px;bottom:0;left:20%;background-size:480px 320px;image-rendering:pixelated}',
            '.rt-skin-preview--default{display:flex;align-items:center;justify-content:center;color:#d5dcef;font-size:1em;font-weight:700;letter-spacing:0.15em}',
            'body.theme-tv.rt-canvas-active .wrap{z-index:46!important;pointer-events:none!important;background:transparent!important}',
            'body.theme-tv.rt-canvas-active .wrap__content *{pointer-events:none!important}',
            'body.theme-tv.rt-canvas-active .wrap__left{opacity:0!important;pointer-events:none!important}',
            'body.theme-tv.rt-canvas-active.menu--open .wrap__left{opacity:1!important;pointer-events:auto!important;background:#171310;box-shadow:4px 0 #3f8f63}',
            'body.theme-tv.rt-canvas-active.menu--open .wrap__left>.scroll{background:#171310;box-shadow:4px 0 #3f8f63}',
            'body.theme-tv.rt-native-head.rt-canvas-active .head{background:#171310;border-bottom:3px solid #3f8f63}',
            'body.theme-tv.rt-canvas-active .menu__item,body.theme-tv.rt-canvas-active .head__action,body.theme-tv.rt-canvas-active .simple-button,body.theme-tv.rt-canvas-active .category-filter{border-radius:0!important}',
            'body.theme-tv.rt-canvas-active .menu__item.focus,body.theme-tv.rt-canvas-active .head__action.focus,body.theme-tv.rt-canvas-active .simple-button.focus,body.theme-tv.rt-canvas-active .category-filter.focus{background:#3f8f63!important;color:#0c0f0a!important;box-shadow:0 0 0 2px #bfe8cf}',
            '.rt-skin-preview--tv{background:#0b0a08;border-radius:0.4em}',
            '.rt-skin-preview--tv .rt-skin-preview__block{display:none}',
            '.rt-skin-preview--tv .rt-skin-preview__hero{left:0;bottom:0;width:100%;height:100%;background-size:cover;background-position:center;image-rendering:auto}'
        ].join('\n')));
        (document.head || document.documentElement).appendChild(style);
    }

    // =========================================================================
    // ПРИМЕНЕНИЕ / СБРОС / РЕГИСТРАЦИЯ ТЕМ
    // =========================================================================
    function getSavedTheme() {
        var stored = storageField('radical_theme', 'default');
        if (stored && THEMES[stored]) return stored;
        try {
            var fromLocal = localStorage.getItem(ACTIVE_KEY);
            if (fromLocal && THEMES[fromLocal]) return fromLocal;
        } catch (e) {}
        return 'default';
    }

    function resetTheme(silent) {
        CanvasHost.unmount();
        if (document.body) {
            document.body.className = (document.body.className || '').split(/\s+/).filter(function (c) {
                return c && c.indexOf('theme-') !== 0 && c !== 'rt-on' && c !== 'rt-canvas-active';
            }).join(' ');
            document.body.removeAttribute('data-rt-theme');
        }
        try { localStorage.removeItem(ACTIVE_KEY); } catch (e) {}
        try { Lampa.Storage.set('radical_theme', 'default', true); } catch (e2) {}
        try {
            if (typeof $ !== 'undefined') $('.settings-param[data-name="radical_theme"] .settings-param__value').text('Стандартная Lampa');
        } catch (e3) {}
        if (!silent) {
            try { Lampa.Noty.show('Оформление сброшено'); } catch (e4) {}
        }
    }

    function applyTheme(id, silent) {
        if (!id || id === 'default' || !THEMES[id]) {
            resetTheme(silent !== false);
            return;
        }
        var t = THEMES[id];
        if (!document.body) return;

        var classes = (document.body.className || '').split(/\s+/).filter(function (c) {
            return c && c.indexOf('theme-') !== 0 && c !== 'rt-on' && c !== 'rt-canvas-active';
        });
        classes.push('rt-on');
        classes.push('theme-' + id);
        document.body.className = classes.join(' ');
        document.body.setAttribute('data-rt-theme', id);

        try { localStorage.setItem(ACTIVE_KEY, id); } catch (e) {}
        try { Lampa.Storage.set('radical_theme', id, true); } catch (e2) {}

        CanvasHost.mount(t);

        try {
            if (typeof $ !== 'undefined') $('.settings-param[data-name="radical_theme"] .settings-param__value').text(t.name || id);
        } catch (e3) {}
        try { Lampa.Listener.send('theme_pack_changed', { theme: id }); } catch (e4) {}

        if (!silent) {
            var notice = 'Тема: ' + (t.name || id);
            try {
                if (Lampa.Activity.active().component === GALLERY_COMPONENT) notice += '. Нажмите «Назад», чтобы увидеть каталог.';
            } catch (e5) {}
            try { Lampa.Noty.show(notice); } catch (e6) {}
            logInfo('Тема применена', { theme: id });
        }
    }

    function refresh() {
        applyTheme(getSavedTheme(), true);
    }

    function registerTheme(id, def) {
        if (!id || !def) return;
        if (!THEMES[id]) ORDER.push(id);
        THEMES[id] = def;
    }

    // =========================================================================
    // ГАЛЕРЕЯ ТЕМ
    // =========================================================================
    function ThemeGalleryComponent() {
        var _this = this;
        var html = document.createElement('div');
        var gridEl = document.createElement('div');
        var cards = [];
        var focusIdx = 0;

        function setFocus(i) {
            if (!cards.length) return;
            if (i < 0) i = 0;
            if (i >= cards.length) i = cards.length - 1;
            for (var k = 0; k < cards.length; k++) cards[k].classList.remove('focus');
            focusIdx = i;
            cards[i].classList.add('focus');
            if (gridEl.clientHeight) {
                var item = cards[i].getBoundingClientRect();
                var view = gridEl.getBoundingClientRect();
                if (item.top < view.top) gridEl.scrollTop += item.top - view.top;
                else if (item.bottom > view.bottom) gridEl.scrollTop += item.bottom - view.bottom;
            }
        }

        function renderGrid() {
            gridEl.innerHTML = '';
            cards = [];
            var activeId = getSavedTheme();

            var ids = ORDER.concat(['default']);
            for (var i = 0; i < ids.length; i++) {
                (function (id) {
                    var t = id === 'default' ? { name: 'Стандартная Lampa', desc: 'Обычный каталог без игровой сцены.' } : THEMES[id];
                    var card = document.createElement('div');
                    card.className = 'rt-skin-card' + (id === activeId ? ' rt-skin-card--active' : '');
                    card.setAttribute('role', 'button');
                    card.setAttribute('aria-label', t.name);
                    if (t.preview || id === 'default') {
                        var preview = document.createElement('div');
                        preview.className = 'rt-skin-preview rt-skin-preview--' + (id === 'default' ? 'default' : id);
                        preview.setAttribute('aria-hidden', 'true');
                        if (t.preview) {
                            preview.innerHTML = '<span class="rt-skin-preview__block">?</span><span class="rt-skin-preview__block">?</span><span class="rt-skin-preview__hero"></span>';
                            preview.lastChild.style.backgroundImage = 'url("' + t.preview + '")';
                        } else preview.textContent = 'LAMPA';
                        card.appendChild(preview);
                    }

                    var n = document.createElement('div');
                    n.className = 'rt-skin-card__name';
                    n.textContent = t.name || id;

                    var d = document.createElement('div');
                    d.className = 'rt-skin-card__desc';
                    d.textContent = t.desc || '';

                    card.appendChild(n);
                    card.appendChild(d);

                    var onSelect = function () {
                        applyTheme(id, false);
                        renderGrid();
                    };
                    card.addEventListener('click', onSelect);
                    card.addEventListener('hover:enter', onSelect);

                    gridEl.appendChild(card);
                    cards.push(card);
                })(ids[i]);
            }
            setFocus(Math.max(0, ids.indexOf(activeId)));
        }

        this.create = function () {
            html.className = 'rt-gal';
            var head = document.createElement('div');
            head.className = 'rt-gal__head';

            var title = document.createElement('div');
            title.className = 'rt-gal__title';
            title.textContent = '🎨 Темы (' + ORDER.length + ')';

            var sub = document.createElement('div');
            sub.className = 'rt-gal__sub';
            sub.textContent = 'Выберите тему. Нажмите «Назад», чтобы вернуться в каталог.';

            head.appendChild(title);
            head.appendChild(sub);
            gridEl.className = 'rt-gal__grid';

            html.appendChild(head);
            html.appendChild(gridEl);
            renderGrid();

            _this.activity.loader(false);
            _this.activity.toggle();
        };

        this.start = function () {
            Lampa.Controller.add(GALLERY_COMPONENT, {
                toggle: function () { Lampa.Controller.collectionSet(html); setFocus(focusIdx); },
                up: function () { setFocus(focusIdx - 1); },
                down: function () { setFocus(focusIdx + 1); },
                left: function () {
                    if (focusIdx === 0 || !cards.length) {
                        try { Lampa.Controller.toggle('menu'); armMenuBack(); } catch (e) {}
                    } else setFocus(focusIdx - 1);
                },
                right: function () { setFocus(focusIdx + 1); },
                enter: function () { if (cards[focusIdx]) cards[focusIdx].click(); },
                back: function () { Lampa.Activity.backward(); }
            });
            Lampa.Controller.toggle(GALLERY_COMPONENT);
        };

        this.pause = function () {};
        this.stop = function () {};
        this.render = function (js) { return js ? html : (window.$ ? $(html) : html); };
        this.destroy = function () { if (html.parentNode) html.parentNode.removeChild(html); };
    }

    function openGallery() {
        try {
            Lampa.Activity.push({ url: '', title: 'Темы', component: GALLERY_COMPONENT, page: 1 });
        } catch (e) {
            openQuickThemeSelect();
        }
    }

    function openQuickThemeSelect() {
        var current = getSavedTheme();
        var prevController = 'content';
        try {
            if (Lampa.Controller.enabled() && Lampa.Controller.enabled().name) prevController = Lampa.Controller.enabled().name;
        } catch (e) {}

        var items = [{
            title: (current === 'default' ? '✓ ' : '') + 'Стандартная Lampa',
            descr: 'Оформление по умолчанию',
            themeId: 'default'
        }];

        for (var i = 0; i < ORDER.length; i++) {
            var id = ORDER[i];
            items.push({
                title: (id === current ? '✓ ' : '') + (THEMES[id].name || id),
                descr: THEMES[id].desc || '',
                themeId: id
            });
        }

        if (Lampa.Select && typeof Lampa.Select.show === 'function') {
            Lampa.Select.show({
                title: 'Темы (' + ORDER.length + ')',
                items: items,
                onSelect: function (item) {
                    applyTheme(item.themeId, false);
                    // Apply/reset unmounted the old controller while Select
                    // owned focus. Resume native content so even a reselected
                    // NES theme can capture the actual row controller again.
                    var restore = prevController === 'radical_themes_nes' ? 'content' : prevController;
                    try { Lampa.Controller.toggle(restore); } catch (e2) {}
                },
                onBack: function () {
                    try { Lampa.Controller.toggle(prevController); } catch (e3) {}
                }
            });
        }
    }

    // =========================================================================
    // НАСТРОЙКИ И ИНИЦИАЛИЗАЦИЯ LAMPA
    // =========================================================================
    function syncHeadIcon() {
        if (!window.Lampa || !Lampa.Head || typeof Lampa.Head.addIcon !== 'function') return;
        if (!window.__lampa_themes_head_icon__) {
            try {
                window.__lampa_themes_head_icon__ = Lampa.Head.addIcon(ICON_HEAD, openGallery);
            } catch (e) {}
        }
    }

    function registerSettings() {
        Lampa.SettingsApi.addComponent({
            component: 'radical_themes',
            name: 'Темы',
            icon: ICON_SETTINGS
        });

        Lampa.SettingsApi.addParam({
            component: 'radical_themes',
            param: { name: 'radical_theme', type: 'button' },
            field: { name: 'Выбрать тему', description: 'Открыть список доступных тем (' + ORDER.length + ')' },
            onChange: openGallery
        });

        Lampa.SettingsApi.addParam({
            component: 'radical_themes',
            param: { name: 'radical_theme_reset', type: 'button' },
            field: { name: 'Сбросить оформление', description: 'Возвращает стандартный вид Lampa' },
            onChange: function () { resetTheme(false); }
        });

        Lampa.SettingsApi.addParam({
            component: 'radical_themes',
            param: { name: 'radical_tv_effects', type: 'trigger', 'default': true },
            field: { name: 'Эффекты кинескопа', description: 'Скан-линии, помехи и щелчок при переключении канала (тема «Телевизор»)' }
        });

        Lampa.SettingsApi.addParam({
            component: 'radical_themes',
            param: { name: 'radical_tv_auto', type: 'trigger', 'default': false },
            field: { name: 'Автосмена каналов', description: 'Через 45 секунд бездействия телевизор сам переключает фильмы (тема «Телевизор»)' }
        });
    }

    function tryAddMenu() {
        if (window.__lampa_themes_menu__) return true;
        if (!window.Lampa || !Lampa.Menu || typeof Lampa.Menu.addButton !== 'function') return false;
        Lampa.Menu.addButton(ICON_HEAD, 'Темы', openGallery);
        window.__lampa_themes_menu__ = true;
        return true;
    }

    function waitForLampa(cb) {
        if (typeof Lampa !== 'undefined' && Lampa.SettingsApi && Lampa.Storage && Lampa.Listener) return cb();
        setTimeout(function () { waitForLampa(cb); }, 200);
    }

    function init() {
        if (Lampa.Manifest) {
            Lampa.Manifest.plugins = {
                type: 'other',
                version: PLUGIN_VERSION,
                name: 'Radical Themes',
                description: 'Темы: NES-платформер и телевизор GoldStar в советской стенке — переключайте фильмы как каналы'
            };
        }

        try {
            injectStyles();
            registerSettings();
            if (Lampa.Component && typeof Lampa.Component.add === 'function') {
                Lampa.Component.add(GALLERY_COMPONENT, ThemeGalleryComponent);
            }
        } catch (e0) {
            logError('Ошибка инициализации тем', { error: e0.message });
        }

        var onReady = function () {
            refresh();
            syncHeadIcon();
            if (!tryAddMenu()) {
                var tries = 0;
                var tm = setInterval(function () {
                    if (tryAddMenu() || ++tries > 20) clearInterval(tm);
                }, 400);
            }
        };

        if (window.appready) onReady();
        else Lampa.Listener.follow('app', function (e) { if (e && e.type === 'ready') onReady(); });

        logInfo('Темы запущены', { version: PLUGIN_VERSION, themes: ORDER.length });
    }

    window.RadicalThemes = {
        register: registerTheme,
        apply: applyTheme,
        refresh: refresh,
        reset: resetTheme,
        list: function () { return ORDER.slice(); },
        current: getSavedTheme,
        openGallery: openGallery,
        openQuick: openQuickThemeSelect,
        getThemeMeta: function (id) { return THEMES[id] || null; },
        host: CanvasHost,
        version: PLUGIN_VERSION
    };

    waitForLampa(init);
})();
