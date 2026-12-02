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

    var PLUGIN_VERSION = '4.2.0';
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
            } else Lampa.Controller.toggle(where);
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
    // БАЗОВЫЙ СТИЛЬ (ГАЛЕРЕЯ И ХОЛСТ)
    // =========================================================================
    function injectStyles() {
        var existing = document.getElementById(STYLE_ID);
        if (existing && existing.parentNode) existing.parentNode.removeChild(existing);
        var style = document.createElement('style');
        style.id = STYLE_ID;
        style.type = 'text/css';
        style.appendChild(document.createTextNode([
            'body.rt-canvas-active:not(.theme-nes) .wrap,body.rt-canvas-active .wrap__content,body.rt-canvas-active .head{opacity:0!important;pointer-events:none!important}',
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
            '.rt-skin-preview--default{display:flex;align-items:center;justify-content:center;color:#d5dcef;font-size:1em;font-weight:700;letter-spacing:0.15em}'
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
                        preview.className = 'rt-skin-preview rt-skin-preview--' + (id === 'default' ? 'default' : 'nes');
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
                        try { Lampa.Controller.toggle('menu'); } catch (e) {}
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
                description: 'NES-платформер: персонаж бегает между карточками, прыгает и открывает фильм ударом снизу'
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
