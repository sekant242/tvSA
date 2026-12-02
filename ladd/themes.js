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

    var PLUGIN_VERSION = '4.3.0';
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
    // ТЕЛЕВИЗОР: фильм идёт на экране пузатого GoldStar в советской стенке
    // =========================================================================
    var TV_BG_DATA = 'data:image/jpeg;base64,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';
    var TV_PREVIEW_DATA = 'data:image/jpeg;base64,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';

    var TVTheme = (function () {
        var CONTROL = 'radical_themes_tv';
        // Glass of the embedded room scene, as fractions of the artwork.
        var SCREEN_X = 0.372, SCREEN_Y = 0.352, SCREEN_W = 0.234, SCREEN_H = 0.348;
        var FADE_TIME = 0.22, NOISE_TIME = 0.14, OSD_TIME = 3.2;
        var AUTO_IDLE = 45, AUTO_STEP = 12, MAX_BACKDROPS = 12;

        var host = null, mounted = false, shown = false, inputEnabled = false;
        var catalog = [], root = null, row = 0, column = 0, selected = null, previousFocus = null;
        var nativeName = 'content', nativeController = null;
        var bg = null;
        var backdrops = [], current = null, previous = null;
        var fade = 0, noiseT = 0, flashT = 0;
        var noiseFrames = [], noiseIndex = 0;
        var overlays = {};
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

        function backdropUrl(film) {
            if (!film) return '';
            var d = film.data || {};
            if (d.backdrop_path) return 'https://image.tmdb.org/t/p/w1280' + d.backdrop_path;
            try {
                if (window.Lampa && Lampa.Utils && typeof Lampa.Utils.cardImgBackground === 'function') {
                    var s = Lampa.Utils.cardImgBackground(d);
                    if (s) {
                        var m = String(s).match(/url\(['"]?([^'")]+)['"]?\)/);
                        if (m) return m[1];
                        if (/^https?:/.test(String(s))) return String(s);
                    }
                }
            } catch (e) {}
            return '';
        }

        function imageFor(film) {
            if (!film) return null;
            var url = backdropUrl(film) || film.img || '';
            if (!url) return { url: '', image: null };
            for (var i = 0; i < backdrops.length; i++) {
                if (backdrops[i].url === url) {
                    var hit = backdrops.splice(i, 1)[0];
                    backdrops.push(hit);
                    return hit;
                }
            }
            var image = new Image();
            image.src = url;
            var entry = { url: url, image: image };
            backdrops.push(entry);
            while (backdrops.length > MAX_BACKDROPS) {
                var old = backdrops.shift();
                // Never clear the art on screen; drop the next candidate instead.
                if (current && old.url === current.url) { backdrops.push(old); break; }
                if (previous && old.url === previous.url) { backdrops.push(old); break; }
                old.image.src = '';
            }
            return entry;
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
            parts.push('КАНАЛ ' + pad(row + 1));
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

        function screenRect(W, H) {
            if (bg && bg.complete && bg.naturalWidth) {
                var s = Math.max(W / bg.naturalWidth, H / bg.naturalHeight);
                var ox = (W - bg.naturalWidth * s) / 2;
                var oy = (H - bg.naturalHeight * s) / 2;
                return {
                    x: ox + SCREEN_X * bg.naturalWidth * s,
                    y: oy + SCREEN_Y * bg.naturalHeight * s,
                    w: SCREEN_W * bg.naturalWidth * s,
                    h: SCREEN_H * bg.naturalHeight * s
                };
            }
            return { x: W * 0.3, y: H * 0.28, w: W * 0.4, h: H * 0.44 };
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
            var len = catalog[row].films.length;
            if (len < 2) {
                lastInput = clock;
                osdUntil = clock + OSD_TIME;
                return;
            }
            // Channels wrap around the dial.
            column = ((column + delta) % len + len) % len;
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
            } else Lampa.Controller.toggle(where);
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
            if (!lastInput) lastInput = clock;
            if (!lastAuto) lastAuto = clock;
            // Ambient mode: the television keeps surfing on its own.
            if (inputEnabled && autoEnabled() && catalog.length && selected &&
                clock - lastInput > AUTO_IDLE && clock - lastAuto > AUTO_STEP) {
                lastAuto = clock;
                stepFilm(1);
            }
        }

        function drawOsd(ctx, r) {
            var m = Math.max(6, r.w * 0.05);
            var size = Math.max(2, Math.round(r.h / 52));
            label(ctx, 'CH ' + pad(row + 1), r.x + m, r.y + r.h * 0.055, size, '#7dffa8', 8, 'rgba(4,36,18,0.85)');
            var barH = Math.max(28, r.h * 0.3);
            ctx.save();
            ctx.globalAlpha = 0.62;
            ctx.fillStyle = '#05070a';
            ctx.fillRect(r.x, r.y + r.h - barH, r.w, barH);
            ctx.restore();
            var posterH = barH * 0.68, posterW = posterH * 0.68;
            var px = r.x + m, py = r.y + r.h - barH + (barH - posterH) / 2;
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
            var tx = px + posterW + m * 0.7;
            var titleSize = Math.max(2, Math.round(r.h / 64));
            var limit = Math.max(6, Math.floor((r.x + r.w - tx - m) / (6 * titleSize)));
            var lines = titleLines(selected ? selected.title : '', limit);
            var startY = py + Math.max(0, (posterH - (lines.length * 7 + 5) * titleSize) / 2);
            for (var i = 0; i < lines.length && i < 2; i++) {
                label(ctx, lines[i], tx, startY + i * 7 * titleSize, titleSize, '#f4f8ff', limit, 'rgba(0,0,0,0.8)');
            }
            text(ctx, metaFor(selected), tx, startY + lines.length * 7 * titleSize + titleSize, Math.max(1, titleSize - 1), '#9fd8b6', limit);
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
            var r = screenRect(env.width, env.height);
            if (bg && bg.complete && bg.naturalWidth) drawCover(ctx, bg, 0, 0, env.width, env.height);
            else {
                ctx.fillStyle = '#0b0a08';
                ctx.fillRect(0, 0, env.width, env.height);
            }
            ctx.save();
            roundRectPath(ctx, r.x, r.y, r.w, r.h, Math.min(r.w, r.h) * 0.11);
            ctx.clip();
            var painted = false;
            if (fade > 0 && previous && previous.image) {
                painted = drawCover(ctx, previous.image, r.x, r.y, r.w, r.h) || painted;
                if (current && current.image) {
                    ctx.save();
                    ctx.globalAlpha = clamp(1 - fade / FADE_TIME, 0, 1);
                    painted = drawCover(ctx, current.image, r.x, r.y, r.w, r.h) || painted;
                    ctx.restore();
                }
            } else if (current && current.image) {
                painted = drawCover(ctx, current.image, r.x, r.y, r.w, r.h);
            }
            if (!painted) {
                ctx.fillStyle = '#0d1216';
                ctx.fillRect(r.x, r.y, r.w, r.h);
                label(ctx, selected ? selected.title : '', r.x + r.w * 0.08, r.y + r.h * 0.44, Math.max(2, Math.round(r.h / 60)), '#2c3b46', 20);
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
            if (clock < osdUntil) drawOsd(ctx, r);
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
            backdrops = []; overlays = {}; textCache = {}; textKeys = [];
            noiseFrames = []; noiseIndex = 0; switches = 0;
            lastTime = null; clock = 0; lastInput = lastAuto = osdUntil = 0;
            touch = null; lastTouch = 0;
            bg = new Image();
            bg.src = TV_BG_DATA;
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
                if (enabled().name === CONTROL) Lampa.Controller.toggle(nativeName || 'content');
            } else {
                lastInput = clock;
                lastAuto = clock;
                osdUntil = clock + OSD_TIME;
            }
        }

        function unmount() {
            mounted = shown = inputEnabled = false;
            if (host) {
                host.canvas.removeEventListener('click', onClick);
                host.canvas.removeEventListener('touchstart', onTouchStart, false);
                host.canvas.removeEventListener('touchend', onTouchEnd, false);
                host.canvas.removeEventListener('touchcancel', onTouchCancel, false);
            }
            if (enabled().name === CONTROL) Lampa.Controller.toggle(nativeName || 'content');
            for (var i = 0; i < backdrops.length; i++) backdrops[i].image.src = '';
            backdrops = []; overlays = {}; textCache = {}; textKeys = [];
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
            '.rt-skin-preview--default{display:flex;align-items:center;justify-content:center;color:#d5dcef;font-size:1em;font-weight:700;letter-spacing:0.15em}',
            'body.theme-tv.rt-canvas-active.menu--open .wrap__left,body.theme-tv.rt-canvas-active.menu--open .wrap__left>.scroll{background:#171310;box-shadow:4px 0 #3f8f63}',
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
