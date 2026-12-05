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

    var PLUGIN_VERSION = '4.3.2';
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
        // Glass of the embedded room scene on ladd/assets/tv-bg.jpg. The set
        // is shot from the left, so the tube glass is a slight trapezoid, not
        // an axis-aligned box: the film frame follows this quad (TL, TR, BR,
        // BL as fractions of the artwork, inset 6px from the inner rim).
        var GLASS = [
            [0.4773, 0.3132], [0.7923, 0.2619], [0.7976, 0.7427], [0.4735, 0.7211]
        ];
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
                var s = Math.max(W / bg.naturalWidth, H / bg.naturalHeight);
                var ox = (W - bg.naturalWidth * s) / 2;
                var oy = (H - bg.naturalHeight * s) / 2;
                var out = [];
                for (var i = 0; i < 4; i++) {
                    out.push({
                        x: ox + GLASS[i][0] * bg.naturalWidth * s,
                        y: oy + GLASS[i][1] * bg.naturalHeight * s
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
