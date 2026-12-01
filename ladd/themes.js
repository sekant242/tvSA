/**
 * Radical Themes — чистый каркас плагина тем Lampa (ES5).
 *
 * Все старые темы удалены. Каркас предоставляет:
 *  • подключение к Lampa (Manifest, SettingsApi, Head, Menu, DevLog);
 *  • пустой реестр тем + RadicalThemes.register(id, def) для добавления новых;
 *  • встроенный компонент галереи тем (radical_themes_gallery) и быстрый выбор;
 *  • чистый полноэкранный <canvas>-хост (CanvasHost) с авто-скрытием на страницах
 *    фильма/плеера/настроек/модалок и доступом к каталогу фильмов.
 */
(function () {
    'use strict';

    if (window.__lampa_radical_themes__) return;
    window.__lampa_radical_themes__ = true;

    var PLUGIN_VERSION = '4.0.0';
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
    // РЕЕСТР ТЕМ (ПУСТОЙ ЧИСТЫЙ КАРКАС)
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
        if (on) node.classList.add(cls);
        else node.classList.remove(cls);
    }

    // =========================================================================
    // ХОСТ CANVAS (готовый чистый лист для будущих тем)
    // =========================================================================
    var CanvasHost = (function () {
        var canvas = null;
        var ctx = null;
        var activeTheme = null;
        var active = false;
        var rafId = null;
        var observer = null;
        var syncTimer = null;

        function isCatalogScreen() {
            if (!document.body) return false;
            if (document.querySelector('.wrap__content .full-start, .wrap__content .full-start-new, .wrap__content .rt-gal, .player, .settings')) return false;
            if (document.querySelector('.modal, .selectbox')) return false;
            var cards = document.querySelectorAll('.wrap__content .card, .items-line .card');
            return cards && cards.length > 0;
        }

        function collectCatalog() {
            var cats = [];
            var lines = document.querySelectorAll('.wrap__content .items-line');
            for (var i = 0; i < lines.length; i++) {
                var cards = lines[i].querySelectorAll('.card');
                if (!cards.length) continue;
                var tNode = lines[i].querySelector('.items-line__title');
                var catName = tNode ? String(tNode.textContent || '').trim() : ('Категория ' + (i + 1));
                var list = [];
                for (var j = 0; j < cards.length; j++) {
                    var c = cards[j];
                    var te = c.querySelector('.card__title');
                    var ie = c.querySelector('.card__img');
                    var ve = c.querySelector('.card__vote');
                    list.push({
                        el: c,
                        title: te ? String(te.textContent || '').trim() : '',
                        img: ie ? (ie.currentSrc || ie.src || ie.getAttribute('data-src') || '') : '',
                        vote: ve ? String(ve.textContent || '').trim() : ''
                    });
                }
                cats.push({ name: catName, films: list });
            }
            return cats;
        }

        function ensureCanvas() {
            if (canvas && canvas.parentNode) return canvas;
            canvas = document.createElement('canvas');
            canvas.id = 'rt-stage-canvas';
            canvas.className = 'rt-stage-canvas';
            try { ctx = canvas.getContext('2d'); } catch (e) { ctx = null; }
            document.body.appendChild(canvas);
            return canvas;
        }

        function stopLoop() {
            if (rafId && typeof cancelAnimationFrame === 'function') {
                cancelAnimationFrame(rafId);
                rafId = null;
            }
        }

        function drawFrame(ts) {
            if (!active || !activeTheme || typeof activeTheme.render !== 'function' || !canvas || !ctx) {
                rafId = null;
                return;
            }
            var dpr = Math.min(2, window.devicePixelRatio || 1);
            var w = window.innerWidth || 1280;
            var h = window.innerHeight || 720;
            if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
                canvas.width = Math.round(w * dpr);
                canvas.height = Math.round(h * dpr);
            }
            ctx.save();
            if (ctx.setTransform) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            activeTheme.render(ctx, {
                width: w,
                height: h,
                time: (ts || Date.now()) / 1000,
                catalog: collectCatalog(),
                canvas: canvas
            });
            ctx.restore();
            if (typeof requestAnimationFrame === 'function') rafId = requestAnimationFrame(drawFrame);
        }

        function update() {
            if (!activeTheme || typeof activeTheme.render !== 'function' || !isCatalogScreen()) {
                active = false;
                stopLoop();
                if (canvas) canvas.style.display = 'none';
                setClass(document.body, 'rt-canvas-active', false);
                return;
            }
            ensureCanvas();
            active = true;
            canvas.style.display = 'block';
            setClass(document.body, 'rt-canvas-active', true);
            if (!rafId && typeof requestAnimationFrame === 'function') rafId = requestAnimationFrame(drawFrame);
            else drawFrame(Date.now());
        }

        function mount(themeDef) {
            unmount();
            activeTheme = themeDef || null;
            if (!activeTheme) return;
            if (typeof activeTheme.mount === 'function') activeTheme.mount({ collectCatalog: collectCatalog });
            update();
            if (!observer && typeof MutationObserver === 'function' && document.body) {
                observer = new MutationObserver(function () {
                    if (syncTimer) return;
                    syncTimer = setTimeout(function () {
                        syncTimer = null;
                        update();
                    }, 120);
                });
                observer.observe(document.body, { childList: true, subtree: true });
            }
        }

        function unmount() {
            active = false;
            stopLoop();
            if (syncTimer) { clearTimeout(syncTimer); syncTimer = null; }
            if (observer) { try { observer.disconnect(); } catch (e) {} observer = null; }
            if (activeTheme && typeof activeTheme.unmount === 'function') {
                try { activeTheme.unmount(); } catch (e2) {}
            }
            activeTheme = null;
            if (canvas) canvas.style.display = 'none';
            setClass(document.body, 'rt-canvas-active', false);
        }

        return { mount: mount, unmount: unmount, refresh: update, collectCatalog: collectCatalog };
    })();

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
            'body.rt-canvas-active .wrap,body.rt-canvas-active .head{opacity:0.02!important;pointer-events:none!important}',
            '.rt-stage-canvas{position:fixed;left:0;top:0;width:100vw;height:100vh;z-index:45;display:none;touch-action:none}',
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
            '.rt-skin-card__desc{font-size:0.78em;opacity:0.72;line-height:1.3}'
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
            try { Lampa.Noty.show('Тема: ' + (t.name || id)); } catch (e5) {}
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
    // ГАЛЕРЕЯ ТЕМ (ЧИСТОЕ СОСТОЯНИЕ И СПИСОК)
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
        }

        function renderGrid() {
            gridEl.innerHTML = '';
            cards = [];
            var activeId = getSavedTheme();

            if (!ORDER.length) {
                var empty = document.createElement('div');
                empty.className = 'rt-gal__empty';
                empty.textContent = 'Темы очищены. Зарегистрируйте новую тему через RadicalThemes.register(id, { name, desc, mount, render, unmount }).';
                gridEl.appendChild(empty);
                return;
            }

            for (var i = 0; i < ORDER.length; i++) {
                (function (id) {
                    var t = THEMES[id];
                    var card = document.createElement('div');
                    card.className = 'rt-skin-card' + (id === activeId ? ' rt-skin-card--active' : '');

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
                })(ORDER[i]);
            }
            setFocus(0);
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
            sub.textContent = ORDER.length ? 'Выберите тему' : 'Список тем очищен — готов чистый Canvas-каркас';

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
                    try { Lampa.Controller.toggle(prevController); } catch (e2) {}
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
                description: 'Чистый каркас плагина тем с Canvas-хостом (темы очищены)'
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

        try {
            Lampa.Listener.follow('activity', function () { setTimeout(CanvasHost.refresh, 60); });
        } catch (e1) {}

        logInfo('Каркас тем запущен', { version: PLUGIN_VERSION, themes: ORDER.length });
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
