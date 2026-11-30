/**
 * Radical Themes 2.0 — оформление Lampa для любых устройств.
 *
 * Что делает:
 *  • 10 готовых тем, собранных на CSS-переменных (акцент, радиус, свечение, плотность);
 *  • аккуратный, но заметный фокус вместо стандартной белой рамки;
 *  • адаптивность: на телефоне/планшете уменьшаются радиусы и свечение,
 *    на ТВ отключаются тяжёлые эффекты (blur/анимации);
 *  • уважает prefers-reduced-motion;
 *  • настройки с человеческими названиями + кнопка быстрого переключения в шапке.
 *
 * Всё оформление живёт в одном <style> и меняется мгновенно, без перезагрузки.
 */
(function () {
    'use strict';

    if (window.__lampa_radical_themes__) return;
    window.__lampa_radical_themes__ = true;

    var PLUGIN_VERSION = '2.0.1';

    /* ── Журнал: пишем и в консоль, и в общий буфер window.LAMPA_LOGS,
     * чтобы DevLog мог показывать записи только этого плагина ── */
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

    function logDebug(message, data) { pluginLog('debug', message, data); }
    function logInfo(message, data) { pluginLog('info', message, data); }
    function logWarn(message, data) { pluginLog('warn', message, data); }
    function logError(message, data) { pluginLog('error', message, data); }

    var STYLE_ID = 'lampa-radical-themes';
    var ACTIVE_KEY = 'lampa_radical_theme_active';
    var VAR_PREFIX = '--rt-';

    var ICON_HEAD =
        '<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">' +
        '<path d="M12 3a9 9 0 0 0 0 18h1.5a2.5 2.5 0 0 0 0-5H12a1 1 0 0 1-1-1 1 1 0 0 1 1-1h2.5A6.5 6.5 0 0 0 21 7.5C21 4.9 16.97 3 12 3zm-4.5 7A1.5 1.5 0 1 1 9 8.5 1.5 1.5 0 0 1 7.5 10zm3-3A1.5 1.5 0 1 1 12 5.5 1.5 1.5 0 0 1 10.5 7zm4.5 0a1.5 1.5 0 1 1 1.5-1.5A1.5 1.5 0 0 1 15 7zm-7.5 6A1.5 1.5 0 1 1 9 11.5 1.5 1.5 0 0 1 7.5 13z" fill="currentColor"/>' +
        '</svg>';

    // =========================================================================
    // ПАЛИТРА АКЦЕНТОВ
    // =========================================================================
    var ACCENTS = {
        auto:  { name: '🎨 Как в теме',  color: '' },
        white: { name: '⚪ Белый',        color: '#ffffff' },
        mint:  { name: '🟢 Мятный',       color: '#4ee1a0' },
        sky:   { name: '🔵 Голубой',      color: '#4ea8ff' },
        violet:{ name: '🟣 Фиолетовый',   color: '#a77bff' },
        amber: { name: '🟡 Янтарный',     color: '#ffc24b' },
        coral: { name: '🔴 Коралловый',   color: '#ff6b6b' },
        rose:  { name: '🌸 Розовый',      color: '#ff7ad1' }
    };

    var RADIUS = {
        sharp:  { name: 'Острые углы',  value: '0.35em' },
        normal: { name: 'Обычные',      value: '1em' },
        soft:   { name: 'Мягкие',       value: '1.5em' },
        round:  { name: 'Круглые',      value: '2.2em' }
    };

    var SIZES = {
        compact: { name: 'Мелкие постеры', value: '0.92' },
        normal:  { name: 'Обычные',        value: '1' },
        large:   { name: 'Крупные постеры', value: '1.12' }
    };

    // =========================================================================
    // ТЕМЫ
    //  vars      — значения CSS-переменных (применяются на :root)
    //  css       — дополнительные правила под .theme-<id>
    // =========================================================================
    var THEMES = {

        classic: {
            name: '🎬 Классика',
            desc: 'Аккуратная Lampa: ровные углы, мягкая тень, белая рамка фокуса',
            vars: { accent: '#ffffff', radius: '1em', ring: '0.26em', glow: '0 0 1.2em rgba(255,255,255,0.22)', title: '0 0.15em 0.5em rgba(0,0,0,0.85)' },
            css: []
        },

        glass: {
            name: '🫧 Стекло',
            desc: 'Полупрозрачные панели и мягкое размытие под карточкой',
            vars: { accent: '#8fd8ff', radius: '1.4em', ring: '0.24em', glow: '0 0 1.6em rgba(143,216,255,0.45)', title: '0 0.15em 0.6em rgba(0,0,0,0.9)' },
            css: [
                '.theme-glass .card__view{background:rgba(255,255,255,0.05)}',
                '.theme-glass .card__img{box-shadow:inset 0 0 0 1px rgba(255,255,255,0.16),0 0.6em 1.6em rgba(0,0,0,0.45)}',
                '.theme-glass .card__title{background:rgba(10,14,20,0.35);border-radius:0.6em;padding:0.15em 0.35em;margin:0 -0.35em}',
                '.theme-glass .items-line__title{letter-spacing:0.02em}'
            ]
        },

        neon: {
            name: '💜 Неон',
            desc: 'Яркая светящаяся рамка на выбранной карточке и градиент внизу постера',
            vars: { accent: '#ff5cf0', radius: '1.1em', ring: '0.3em', glow: '0 0 1.4em rgba(255,92,240,0.85),0 0 2.6em rgba(120,90,255,0.45)', title: '0 0.15em 0.6em rgba(0,0,0,0.95)' },
            css: [
                '.theme-neon .card__img::after{content:"";position:absolute;left:0;right:0;bottom:0;height:45%;',
                '    background:linear-gradient(to top,rgba(20,0,30,0.85),transparent);border-radius:inherit;pointer-events:none}',
                '.theme-neon .card.focus .card__img,.theme-neon .card.hover .card__img{box-shadow:0 0 1.8em rgba(255,92,240,0.55)}',
                '.theme-neon .items-line__title{color:#ffd9ff;text-shadow:0 0 0.8em rgba(255,92,240,0.5)}'
            ]
        },

        cinema: {
            name: '🎥 Кинотеатр',
            desc: 'Виньетка по краям экрана и глубокие тени — как в зале',
            vars: { accent: '#ffd479', radius: '0.8em', ring: '0.24em', glow: '0 0 1.4em rgba(255,212,121,0.35)', title: '0 0.15em 0.6em rgba(0,0,0,0.95)' },
            css: [
                'body.theme-cinema .background::after{content:"";position:absolute;left:0;top:0;right:0;bottom:0;pointer-events:none;',
                '    box-shadow:inset 0 0 18vw 6vw rgba(0,0,0,0.75);border-radius:inherit}',
                'body.theme-cinema .card__img{box-shadow:0 1em 2.2em rgba(0,0,0,0.55)}',
                'body.theme-cinema .items-line__title{text-transform:uppercase;letter-spacing:0.08em;font-size:0.95em;opacity:0.75}'
            ]
        },

        minimal: {
            name: '⬜ Минимализм',
            desc: 'Тонкие рамки, никаких теней — максимум воздуха и постеров',
            vars: { accent: '#ffffff', radius: '0.5em', ring: '0.14em', glow: 'none', title: 'none' },
            css: [
                '.theme-minimal .card__img{box-shadow:none}',
                '.theme-minimal .card__title{font-weight:400;opacity:0.85}',
                '.theme-minimal .card.focus .card__title,.theme-minimal .card.hover .card__title{opacity:1;font-weight:600}',
                '.theme-minimal .items-line__title{font-weight:400;opacity:0.6;font-size:1em;text-transform:uppercase;letter-spacing:0.1em}'
            ]
        },

        soft: {
            name: '☁️ Мягкая',
            desc: 'Пастельный акцент, большие скругления и тёплые тени',
            vars: { accent: '#ffc2d1', radius: '1.9em', ring: '0.22em', glow: '0 0 1.8em rgba(255,194,209,0.4)', title: '0 0.1em 0.5em rgba(38,20,30,0.9)' },
            css: [
                '.theme-soft .card__img{box-shadow:0 1.2em 2.4em rgba(60,30,50,0.35)}',
                '.theme-soft .card.focus{transform:scale(1.05)}',
                '.theme-soft .items-line__title{color:#ffe6ef}'
            ]
        },

        poster: {
            name: '🖼 Стена постеров',
            desc: 'Плотная сетка, постеры почти без подписей — листать приятнее',
            vars: { accent: '#66e0ff', radius: '0.7em', ring: '0.2em', glow: '0 0 1.1em rgba(102,224,255,0.4)', title: '0 0.15em 0.5em rgba(0,0,0,0.9)', size: '0.9' },
            css: [
                '.theme-poster .card__title{font-size:1.05em;max-height:2.4em;-webkit-line-clamp:2;opacity:0.75}',
                '.theme-poster .card.focus .card__title,.theme-poster .card.hover .card__title{opacity:1}',
                '.theme-poster .card__age{display:none}',
                '.theme-poster .items-line__body .scroll__content{padding:0 0.6em}'
            ]
        },

        noir: {
            name: '🎞 Нуар',
            desc: 'Чёрно-белые постеры; цвет возвращается только выбранной карточке',
            vars: { accent: '#e6e6e6', radius: '0.9em', ring: '0.24em', glow: '0 0 1.3em rgba(255,255,255,0.3)', title: '0 0.15em 0.6em rgba(0,0,0,0.95)' },
            css: [
                '.theme-noir .card__img{filter:grayscale(1) contrast(1.06) brightness(0.92);transition:filter 0.35s ease}',
                '.theme-noir .card.focus .card__img,.theme-noir .card.hover .card__img{filter:none}'
            ]
        },

        retro: {
            name: '📺 Ретро-ТВ',
            desc: 'Тёплые цвета, лёгкое зерно и сканлайны — как на старом телевизоре',
            vars: { accent: '#ffb347', radius: '0.6em', ring: '0.26em', glow: '0 0 1.2em rgba(255,179,71,0.5)', title: '0 0.15em 0.5em rgba(0,0,0,0.95)' },
            css: [
                '.theme-retro .card__img{filter:sepia(0.28) saturate(1.15) contrast(1.03)}',
                '.theme-retro .card__img::after{content:"";position:absolute;left:0;top:0;right:0;bottom:0;border-radius:inherit;pointer-events:none;',
                '    background:repeating-linear-gradient(to bottom,rgba(0,0,0,0.16) 0 1px,transparent 1px 3px);opacity:0.55}',
                '.theme-retro .items-line__title{color:#ffd9a3;text-transform:uppercase;letter-spacing:0.06em}'
            ]
        },

        aurora: {
            name: '🌌 Аврора',
            desc: 'Живое переливающееся свечение вокруг выбранной карточки',
            vars: { accent: '#7af0ff', radius: '1.2em', ring: '0.26em', glow: '0 0 1.6em rgba(122,240,255,0.6)', title: '0 0.15em 0.6em rgba(0,0,0,0.9)' },
            css: [
                '@keyframes rt-aurora{0%{box-shadow:0 0 1.4em 0.1em rgba(255,92,240,0.75)}',
                '    33%{box-shadow:0 0 1.6em 0.15em rgba(122,240,255,0.75)}',
                '    66%{box-shadow:0 0 1.6em 0.15em rgba(255,214,102,0.7)}',
                '    100%{box-shadow:0 0 1.4em 0.1em rgba(255,92,240,0.75)}}',
                '.theme-aurora .card.focus .card__view::after,.theme-aurora .card.hover .card__view::after{border-color:rgba(255,255,255,0.85)!important;',
                '    animation:rt-aurora 4.5s linear infinite}',
                '.theme-aurora .items-line__title{background:linear-gradient(90deg,#7af0ff,#ff7ad1);-webkit-background-clip:text;background-clip:text;color:transparent}'
            ]
        }
    };

    var ORDER = ['classic', 'glass', 'neon', 'cinema', 'minimal', 'soft', 'poster', 'noir', 'retro', 'aurora'];

    // =========================================================================
    // CSS
    // =========================================================================
    function baseCSS() {
        return [
            /* переменные по умолчанию */
            ':root{' + VAR_PREFIX + 'accent:#ffffff;' + VAR_PREFIX + 'radius:1em;' + VAR_PREFIX + 'ring:0.26em;',
            '  ' + VAR_PREFIX + 'glow:0 0 1.2em rgba(255,255,255,0.22);' + VAR_PREFIX + 'title:0 0.15em 0.5em rgba(0,0,0,0.85);',
            '  ' + VAR_PREFIX + 'size:1;' + VAR_PREFIX + 'gap:0.2em}',
            'body.rt-on .card{font-size:calc(1em * var(' + VAR_PREFIX + 'size))}',
            'body.rt-on .card__img,body.rt-on .card__filter,body.rt-on .card__view{border-radius:var(' + VAR_PREFIX + 'radius)!important}',
            'body.rt-on .card__title{text-shadow:var(' + VAR_PREFIX + 'title)}',
            /* фокус: акцентная рамка вместо белой */
            'body.rt-on .card.focus .card__view::after,body.rt-on .card.hover .card__view::after{',
            '  border:var(' + VAR_PREFIX + 'ring) solid var(' + VAR_PREFIX + 'accent)!important;',
            '  border-radius:calc(var(' + VAR_PREFIX + 'radius) + 0.5em)!important;',
            '  box-shadow:var(' + VAR_PREFIX + 'glow)!important;',
            '  transition:box-shadow 0.25s ease,border-color 0.25s ease}',
            'body.rt-on .card.hover .card__view::after{opacity:0.85}',
            /* списки/строки: акцент в кнопках и заголовках */
            'body.rt-on .simple-button.focus,body.rt-on .button.focus,body.rt-on .selector.focus{color:var(' + VAR_PREFIX + 'accent)}',
            'body.rt-on .items-line__title{transition:color 0.25s ease}',
            /* анимации включаются только по настройке */
            'body.rt-on .card,body.rt-on .card__img,body.rt-on .card__title{transition:none}',
            'body.rt-anim .card{transition:transform 0.22s ease,opacity 0.2s ease}',
            'body.rt-anim .card__img{transition:filter 0.35s ease,box-shadow 0.3s ease,border-radius 0.3s ease}',
            'body.rt-anim .card.focus{will-change:transform}',
            /* адаптивность: телефоны и планшеты */
            '@media (max-width:900px){',
            '  :root{' + VAR_PREFIX + 'ring:0.2em;' + VAR_PREFIX + 'radius:1em;' + VAR_PREFIX + 'glow:0 0 0.9em rgba(255,255,255,0.18)}',
            '  body.rt-on .card__title{font-size:1.15em}',
            '}',
            '@media (max-width:600px){',
            '  :root{' + VAR_PREFIX + 'ring:0.16em;' + VAR_PREFIX + 'radius:0.85em}',
            '  body.rt-on .card__title{font-size:1.05em;max-height:2.4em;-webkit-line-clamp:2;line-clamp:2}',
            '  body.rt-on .items-line__title{font-size:1.15em}',
            '}',
            /* планшеты: чуть крупнее акцент */
            '@media (min-width:601px) and (max-width:1200px){body.rt-on .card__title{font-size:1.2em}}',
            /* уважение к системной настройке «меньше движения» */
            '@media (prefers-reduced-motion:reduce){',
            '  body.rt-on .card,body.rt-on .card__img,body.rt-on .card__view::after{transition:none!important;animation:none!important}',
            '}',
            /* экономим ресурсы слабых ТВ: без тяжёлых фильтров и анимаций */
            'body.platform--orsay .card,body.platform--netcast .card{will-change:auto}',
            'body.platform--orsay .theme-aurora .card.focus .card__view::after{animation:none!important}'
        ].join('\n');
    }

    function themeCSS(id) {
        var t = THEMES[id];
        return t ? t.css.join('\n') : '';
    }

    function buildCSS() {
        var out = ['/* ===== Radical Themes 2.0 ===== */', baseCSS(), ''];
        for (var i = 0; i < ORDER.length; i++) {
            var id = ORDER[i];
            var css = themeCSS(id);
            if (css) out.push('/* --- ' + id + ' --- */', css, '');
        }
        return out.join('\n');
    }

    function injectStyles() {
        var existing = document.getElementById(STYLE_ID);
        if (existing && existing.parentNode) existing.parentNode.removeChild(existing);

        var style = document.createElement('style');
        style.id = STYLE_ID;
        style.type = 'text/css';
        style.appendChild(document.createTextNode(buildCSS()));
        (document.head || document.documentElement).appendChild(style);
    }

    // =========================================================================
    // ПРИМЕНЕНИЕ
    // =========================================================================
    // Lampa хранит trigger-настройки строками «true»/«false» — читаем надёжно
    function readFlag(name, def) {
        var v = null;

        try {
            if (window.Lampa && Lampa.Storage && typeof Lampa.Storage.get === 'function') v = Lampa.Storage.get(name, undefined);
        } catch (e) {}

        if (v === null || typeof v === 'undefined' || v === '') return def;
        if (v === true || v === 'true' || v === 1 || v === '1') return true;
        if (v === false || v === 'false' || v === 0 || v === '0') return false;

        return def;
    }

    function storageField(name, fallback) {
        try {
            if (window.Lampa && Lampa.Storage && typeof Lampa.Storage.field === 'function') {
                var v = Lampa.Storage.field(name);
                if (typeof v !== 'undefined' && v !== null) return v;
            }
        } catch (e) {}
        return fallback;
    }

    function getSavedTheme() {
        var stored = null;
        try { stored = storageField('radical_theme', null); } catch (e) {}
        if (typeof stored === 'string' && THEMES[stored]) return stored;
        if (typeof stored === 'string' && stored) {
            logWarn('Неизвестная тема в настройках: «' + stored + '» — берём classic', { known: ORDER.join(',') });
        }
        try {
            var fromLocal = localStorage.getItem(ACTIVE_KEY);
            if (fromLocal && THEMES[fromLocal]) return fromLocal;
        } catch (e2) {}
        return 'classic';
    }

    function setVar(name, value) {
        var root = document.documentElement;
        if (!root || !root.style) return;
        if (value === null || typeof value === 'undefined' || value === '') root.style.removeProperty(VAR_PREFIX + name);
        else root.style.setProperty(VAR_PREFIX + name, value);
    }

    function applyVars(themeId) {
        var t = THEMES[themeId] || THEMES.classic;
        var vars = t.vars || {};

        // 1. значения темы
        setVar('accent', vars.accent || '#ffffff');
        setVar('radius', vars.radius || '1em');
        setVar('ring', vars.ring || '0.26em');
        setVar('glow', vars.glow || 'none');
        setVar('title', vars.title || 'none');
        setVar('size', vars.size || '1');

        // 2. пользовательские настройки поверх темы
        var accent = storageField('radical_theme_accent', 'auto');
        if (accent && accent !== 'auto' && ACCENTS[accent] && ACCENTS[accent].color) {
            setVar('accent', ACCENTS[accent].color);
            setVar('glow', '0 0 1.4em ' + hexToRgba(ACCENTS[accent].color, 0.5));
        }

        var radius = storageField('radical_theme_radius', 'theme');
        if (radius && radius !== 'theme' && RADIUS[radius]) setVar('radius', RADIUS[radius].value);

        var size = storageField('radical_theme_size', 'theme');
        if (size && size !== 'theme' && SIZES[size]) setVar('size', SIZES[size].value);
    }

    function hexToRgba(hex, alpha) {
        var m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex || '');
        if (!m) return 'rgba(255,255,255,' + alpha + ')';
        return 'rgba(' + parseInt(m[1], 16) + ',' + parseInt(m[2], 16) + ',' + parseInt(m[3], 16) + ',' + alpha + ')';
    }

    function applyTheme(id, silent) {
        if (!THEMES[id]) id = 'classic';
        if (!document.body) return;

        var classes = (document.body.className || '').split(/\s+/).filter(function (c) {
            return c && c.indexOf('theme-') !== 0;
        });

        // не даём накопиться служебным классам
        classes = classes.filter(function (c) { return c !== 'rt-on' && c !== 'rt-anim'; });

        classes.push('rt-on');
        var anim = readFlag('radical_theme_anim', true);
        if (anim) classes.push('rt-anim');

        if (silent) logDebug('Тема применена (тихо)', { theme: id, anim: anim });
        else logInfo('Тема применена', { theme: id, name: THEMES[id].name, anim: anim });
        if (id !== 'classic') classes.push('theme-' + id);
        document.body.className = classes.join(' ');

        applyVars(id);

        try { localStorage.setItem(ACTIVE_KEY, id); } catch (e) {}
        try { Lampa.Storage.set('radical_theme', id, true); } catch (e2) {}

        // обновим подпись параметра в настройках, если он открыт
        try {
            if (typeof $ !== 'undefined') {
                $('.settings-param[data-name="radical_theme"] .settings-param__value').text(THEMES[id].name);
            }
        } catch (e3) {}

        try { Lampa.Listener.send('theme_pack_changed', { theme: id }); } catch (e4) {}

        if (!silent) {
            try { Lampa.Noty.show('Тема: ' + THEMES[id].name); } catch (e5) {}
        }
    }

    function refresh() {
        applyTheme(getSavedTheme(), true);
    }

    // =========================================================================
    // БЫСТРОЕ ПЕРЕКЛЮЧЕНИЕ
    // =========================================================================
    function openQuickThemeSelect() {
        var current = getSavedTheme();
        var prevController = 'content';
        try {
            if (Lampa.Controller.enabled() && Lampa.Controller.enabled().name) prevController = Lampa.Controller.enabled().name;
        } catch (e) {}

        logInfo('Открыт быстрый выбор темы', { current: current, themes: ORDER.length });

        var items = [];
        for (var i = 0; i < ORDER.length; i++) {
            var id = ORDER[i];
            items.push({
                title: (id === current ? '✓ ' : '') + THEMES[id].name,
                descr: THEMES[id].desc,
                themeId: id
            });
        }

        var restore = current;

        Lampa.Select.show({
            title: 'Тема оформления',
            items: items,
            onSelect: function (item) {
                logInfo('Тема выбрана из быстрого меню: ' + item.themeId);
                applyTheme(item.themeId);
                try { Lampa.Controller.toggle(prevController); } catch (e2) {}
            },
            onBack: function () {
                applyTheme(restore, true);
                try { Lampa.Controller.toggle(prevController); } catch (e3) {}
            }
        });

    }

    var headIconEl = null;

    function setHeadIcon(show) {
        if (show && !headIconEl && window.Lampa && Lampa.Head && typeof Lampa.Head.addIcon === 'function') {
            try {
                headIconEl = Lampa.Head.addIcon(ICON_HEAD, openQuickThemeSelect);
                logDebug('Иконка тем добавлена в шапку');
            } catch (e) {
                logWarn('Не удалось добавить иконку в шапку', { error: e.message });
            }
        }
        if (headIconEl && headIconEl.css) headIconEl.css('display', show ? '' : 'none');
    }

    function syncHeadIcon() {
        var show = readFlag('radical_theme_head_icon', false);
        logDebug('Кнопка тем в шапке: ' + (show ? 'вкл' : 'выкл'));
        setHeadIcon(show);
    }

    // =========================================================================
    // НАСТРОЙКИ
    // =========================================================================
    function selectValues(map, withThemeOption, themeOptionName) {
        var values = {};
        if (withThemeOption) values.theme = themeOptionName || 'Как в теме';
        for (var id in map) {
            if (Object.prototype.hasOwnProperty.call(map, id)) values[id] = map[id].name;
        }
        return values;
    }

    function registerSettings() {
        var themeValues = {};
        for (var i = 0; i < ORDER.length; i++) themeValues[ORDER[i]] = THEMES[ORDER[i]].name;

        Lampa.SettingsApi.addComponent({
            component: 'radical_themes',
            icon: '<svg width="39" height="39" viewBox="0 0 39 39" fill="none" xmlns="http://www.w3.org/2000/svg">'
                + '<rect x="2" y="2" width="16" height="16" rx="3" stroke="white" stroke-width="3"/>'
                + '<rect x="21" y="2" width="16" height="16" rx="3" stroke="white" stroke-width="3" opacity=".5"/>'
                + '<rect x="2" y="21" width="16" height="16" rx="3" stroke="white" stroke-width="3" opacity=".5"/>'
                + '<rect x="21" y="21" width="16" height="16" rx="3" fill="white"/>'
                + '</svg>',
            name: 'Оформление',
            after: 'interface'
        });

        // --- тема ---
        Lampa.SettingsApi.addParam({
            component: 'radical_themes',
            param: {
                name: 'radical_theme',
                type: 'select',
                values: themeValues,
                'default': 'classic'
            },
            field: {
                name: 'Тема',
                description: 'Меняет вид карточек и фокуса. Применяется сразу, без перезагрузки.'
            },
            onChange: function (value) {
                logInfo('Смена темы из настроек', { theme: value });
                applyTheme(value);
            }
        });

        Lampa.SettingsApi.addParam({
            component: 'radical_themes',
            param: { type: 'title' },
            field: { name: 'Тонкая настройка' }
        });

        // --- акцент ---
        Lampa.SettingsApi.addParam({
            component: 'radical_themes',
            param: {
                name: 'radical_theme_accent',
                type: 'select',
                values: selectValues(ACCENTS, false),
                'default': 'auto'
            },
            field: {
                name: 'Цвет выделения',
                description: 'Обводка выбранной карточки и свечение. «Как в теме» — цвет из выбранной темы.'
            },
            onChange: function (value) {
                logInfo('Изменён цвет выделения: ' + value);
                refresh();
            }
        });

        // --- радиус ---
        Lampa.SettingsApi.addParam({
            component: 'radical_themes',
            param: {
                name: 'radical_theme_radius',
                type: 'select',
                values: selectValues(RADIUS, true, 'Как в теме'),
                'default': 'theme'
            },
            field: {
                name: 'Углы постеров',
                description: 'От острых до почти круглых. На телефоне углы автоматически чуть меньше.'
            },
            onChange: function (value) {
                logInfo('Изменены углы постеров: ' + value);
                refresh();
            }
        });

        // --- размер ---
        Lampa.SettingsApi.addParam({
            component: 'radical_themes',
            param: {
                name: 'radical_theme_size',
                type: 'select',
                values: selectValues(SIZES, true, 'Как в теме'),
                'default': 'theme'
            },
            field: {
                name: 'Размер постеров',
                description: 'Подстраивается под экран: на телефоне всё равно останется читаемым.'
            },
            onChange: function (value) {
                logInfo('Изменён размер постеров: ' + value);
                refresh();
            }
        });

        // --- анимации ---
        Lampa.SettingsApi.addParam({
            component: 'radical_themes',
            param: {
                name: 'radical_theme_anim',
                type: 'trigger',
                'default': true
            },
            field: {
                name: 'Плавные анимации',
                description: 'Выключите на слабом ТВ или при болезненной чувствительности к движению'
            },
            onChange: function (value) {
                logInfo('Анимации: ' + (value === true || value === 'true' ? 'включены' : 'выключены'));
                refresh();
            }
        });

        // --- иконка в шапке ---
        Lampa.SettingsApi.addParam({
            component: 'radical_themes',
            param: {
                name: 'radical_theme_head_icon',
                type: 'trigger',
                'default': false
            },
            field: {
                name: 'Кнопка тем в шапке',
                description: 'Быстрое переключение тем прямо из верхней панели'
            },
            onChange: function (value) {
                var show = value === true || value === 'true';
                logInfo('Кнопка тем в шапке: ' + (show ? 'включена' : 'выключена'));
                setHeadIcon(show);
            }
        });

        // --- сброс ---
        Lampa.SettingsApi.addParam({
            component: 'radical_themes',
            param: { type: 'title' },
            field: { name: 'Сброс' }
        });

        Lampa.SettingsApi.addParam({
            component: 'radical_themes',
            param: { name: 'radical_theme_reset', type: 'button' },
            field: {
                name: 'Вернуть стандартную Lampa',
                description: 'Убирает все изменения оформления'
            },
            onChange: function () {
                document.body.className = (document.body.className || '').split(/\s+/).filter(function (c) {
                    return c && c.indexOf('theme-') !== 0 && c !== 'rt-on' && c !== 'rt-anim';
                }).join(' ');

                ['accent', 'radius', 'ring', 'glow', 'title', 'size', 'gap'].forEach(function (v) { setVar(v, null); });

                logWarn('Оформление сброшено к стандартной Lampa');
                try { localStorage.removeItem(ACTIVE_KEY); } catch (e) {}
                try { Lampa.Storage.set('radical_theme', 'classic', true); } catch (e2) {}
                try { Lampa.Noty.show('Оформление сброшено'); } catch (e3) {}
            }
        });

        applyTheme(getSavedTheme(), true);
    }

    // =========================================================================
    // СТАРТ
    // =========================================================================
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
                description: '10 тем оформления с тонкой настройкой для ТВ, компьютера и телефона'
            };
        }

        try {
            injectStyles();
            registerSettings();
        } catch (e0) {
            logError('Ошибка регистрации настроек оформления', { error: e0.message });
        }

        var onReady = function () {
            refresh();
            syncHeadIcon();
        };

        if (window.appready) onReady();
        else Lampa.Listener.follow('app', function (e) { if (e.type === 'ready') onReady(); });

        // смена настроек из другого плагина/экрана
        try {
            Lampa.Listener.follow('settings', function (e) {
                if (e && e.name && e.name.indexOf('radical_theme') === 0) {
                    logDebug('Настройка изменена извне: ' + e.name);
                    refresh();
                }
            });
        } catch (e6) {}

        logInfo('Плагин запущен', { version: PLUGIN_VERSION, themes: ORDER.length, theme: getSavedTheme() });
        try { Lampa.Noty.show('Оформление: ' + ORDER.length + ' тем доступно'); } catch (e7) {}
    }

    // публичный мини-API (пригодится другим плагинам)
    window.RadicalThemes = {
        apply: applyTheme,
        refresh: refresh,
        list: function () { return ORDER.slice(); },
        current: getSavedTheme,
        version: PLUGIN_VERSION
    };

    waitForLampa(init);
})();
