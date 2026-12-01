/**
 * Radical Themes 3.0 — Winamp Skin Studio для Lampa (50 уникальных тем).
 *
 * Что делает:
 *  • 50 визуально уникальных тем: скины в духе раннего Winamp, переработки под
 *    популярные приложения (Netflix, Spotify, YouTube, Steam, PS5, Switch, macOS,
 *    Win98, Discord, Telegram, Apple TV+, TikTok), киберпанк, ретро-железо, арт и природа;
 *  • меняет внешний вид и форму карточек (постер, 16:9, квадрат, винил, восьмиугольник,
 *    гексагон, кинобилет, полароид, кассета, VHS, CRT, готическая арка, комикс, таро,
 *    лист, чат-пузырь, папка CAD, игральная карта, капсула, картридж);
 *  • меняет внешний вид панелей и положение кнопок (шапка, меню слева/справа/сверху/снизу,
 *    кнопки на экране фильма, бейджи карточек);
 *  • у каждой из 50 тем есть явная горизонтальная и вертикальная вариация (Авто / H / V);
 *  • процедурный звуковой движок WebAudio с профилями под каждую тему;
 *  • живые виджеты из открытых API (погода Open-Meteo, телеметрия МКС, радиостанции,
 *    новости космоса, Hacker News, GitHub Zen, телепрограмма TVMaze, факты, курсы);
 *  • собственная визуальная галерея скинов «50 Тем» с фильтрами, поиском и предпросмотром;
 *  • ES5-совместимый код, бережный режим для слабых ТВ и prefers-reduced-motion.
 */
(function () {
    'use strict';

    if (window.__lampa_radical_themes__) return;
    window.__lampa_radical_themes__ = true;

    var PLUGIN_VERSION = '3.0.0';
    var GALLERY_COMPONENT = 'radical_themes_gallery';
    var STYLE_ID = 'lampa-radical-themes';
    var ACTIVE_KEY = 'lampa_radical_theme_active';
    var VAR_PREFIX = '--rt-';

    /* ── Определение базового URL для сгенерированных текстур тем ── */
    var ASSET_BASE = 'https://sekant242.github.io/tvSA/ladd/assets/themes/';
    try {
        var curScript = document.currentScript;
        if (curScript && curScript.src) {
            var idx = curScript.src.lastIndexOf('/');
            if (idx >= 0) ASSET_BASE = curScript.src.slice(0, idx + 1) + 'assets/themes/';
        }
    } catch (eSrc) {}

    /* ── Журнал: пишем и в консоль, и в общий буфер window.LAMPA_LOGS ── */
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

    /* ── Иконки ── */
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

    /* ── Вспомогательные функции ── */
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

    function hexToRgba(hex, alpha) {
        var m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex || '');
        if (!m) return 'rgba(255,255,255,' + alpha + ')';
        return 'rgba(' + parseInt(m[1], 16) + ',' + parseInt(m[2], 16) + ',' + parseInt(m[3], 16) + ',' + alpha + ')';
    }

    function escapeHtml(str) {
        return String(str == null ? '' : str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function svgBg(svg) {
        return 'url("data:image/svg+xml;utf8,' + encodeURIComponent(svg) + '")';
    }

    function assetUrl(file) {
        return 'url("' + ASSET_BASE + file + '")';
    }

    function isWeakDevice() {
        try {
            if (document.body && (document.body.classList.contains('platform--orsay') || document.body.classList.contains('platform--netcast'))) return true;
            if (window.Lampa && Lampa.Platform) {
                if (typeof Lampa.Platform.is === 'function' && (Lampa.Platform.is('orsay') || Lampa.Platform.is('netcast'))) return true;
            }
        } catch (e) {}
        return false;
    }

    /* ── Встроенные SVG-текстуры для мгновенной загрузки без внешних запросов ── */
    var PATTERNS = {
        carbon: svgBg('<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><rect width="16" height="16" fill="#13161c"/><path d="M0 0h8v8H0zm8 8h8v8H8z" fill="#1a1f28"/><path d="M8 0h8v4H8zM0 8h8v4H0z" fill="#0d1015" opacity="0.6"/></svg>'),
        halftone: svgBg('<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14"><rect width="14" height="14" fill="#f5f3ea"/><circle cx="3" cy="3" r="1.4" fill="#141414" opacity="0.12"/><circle cx="10" cy="10" r="1.4" fill="#141414" opacity="0.12"/></svg>'),
        blueprint: svgBg('<svg xmlns="http://www.w3.org/2000/svg" width="60" height="60"><rect width="60" height="60" fill="#092954"/><path d="M12 0v60M24 0v60M36 0v60M48 0v60M0 12h60M0 24h60M0 36h60M0 48h60" stroke="#38bdf8" stroke-width="0.4" opacity="0.2"/><path d="M60 0H0v60" fill="none" stroke="#7dd3fc" stroke-width="1" opacity="0.42"/></svg>'),
        chalk: svgBg('<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"><rect width="80" height="80" fill="#1b241f"/><circle cx="14" cy="22" r="1" fill="#fff" opacity="0.06"/><circle cx="62" cy="48" r="1.2" fill="#fff" opacity="0.05"/><path d="M5 70Q40 66 75 72" stroke="#fff" stroke-width="0.6" opacity="0.04" fill="none"/></svg>'),
        felt: svgBg('<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24"><rect width="24" height="24" fill="#09301e"/><path d="M12 2l4 10-4 10-4-10z" fill="#0f472d" opacity="0.45"/></svg>'),
        newsprint: svgBg('<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><rect width="40" height="40" fill="#ebe2cc"/><path d="M0 19h40M19 0v40" stroke="#1f1b16" stroke-width="0.3" opacity="0.08"/></svg>'),
        win98: svgBg('<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4"><rect width="4" height="4" fill="#008080"/><rect width="2" height="2" fill="#007373" opacity="0.35"/></svg>'),
        bauhaus: svgBg('<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120"><rect width="120" height="120" fill="#f3ede0"/><circle cx="24" cy="24" r="18" fill="#d92b2b" opacity="0.14"/><rect x="76" y="14" width="28" height="28" fill="#1d4ed8" opacity="0.14"/><polygon points="20,104 46,66 70,104" fill="#f2b705" opacity="0.2"/></svg>'),
        tarot: svgBg('<svg xmlns="http://www.w3.org/2000/svg" width="90" height="90"><rect width="90" height="90" fill="#0f0a19"/><circle cx="45" cy="45" r="26" fill="none" stroke="#d4af37" stroke-width="0.5" opacity="0.22"/><path d="M45 8v74M8 45h74" stroke="#d4af37" stroke-width="0.4" opacity="0.15"/><circle cx="15" cy="15" r="1.2" fill="#f5d77f" opacity="0.5"/><circle cx="75" cy="22" r="1" fill="#f5d77f" opacity="0.4"/></svg>'),
        sonar: svgBg('<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"><rect width="80" height="80" fill="#03101c"/><circle cx="40" cy="40" r="38" fill="none" stroke="#00f5d4" stroke-width="0.5" opacity="0.15"/><circle cx="40" cy="40" r="20" fill="none" stroke="#00f5d4" stroke-width="0.5" opacity="0.12"/><path d="M40 0v80M0 40h80" stroke="#00f5d4" stroke-width="0.4" opacity="0.1"/></svg>'),
        crtGrille: svgBg('<svg xmlns="http://www.w3.org/2000/svg" width="6" height="4"><rect width="2" height="4" fill="rgba(255,60,60,0.06)"/><rect x="2" width="2" height="4" fill="rgba(60,255,90,0.06)"/><rect x="4" width="2" height="4" fill="rgba(60,140,255,0.06)"/></svg>'),
        notebook: svgBg('<svg xmlns="http://www.w3.org/2000/svg" width="40" height="24"><rect width="40" height="24" fill="#17202b"/><path d="M0 23h40" stroke="#4ea8ff" stroke-width="0.5" opacity="0.1"/></svg>'),
        gameboy: svgBg('<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><rect width="8" height="8" fill="#1c2a12"/><rect width="4" height="4" fill="#233616" opacity="0.45"/><rect x="4" y="4" width="4" height="4" fill="#233616" opacity="0.45"/></svg>')
    };

    /* ── Настройки опций тонкой доводки ── */
    var ACCENTS = {
        auto:  { name: '🎨 Как в теме', color: '' },
        white: { name: '⚪ Белый',      color: '#ffffff' },
        mint:  { name: '🟢 Мятный',     color: '#4ee1a0' },
        sky:   { name: '🔵 Голубой',    color: '#4ea8ff' },
        violet:{ name: '🟣 Фиолетовый', color: '#a77bff' },
        amber: { name: '🟡 Янтарный',   color: '#ffc24b' },
        coral: { name: '🔴 Коралловый', color: '#ff6b6b' },
        rose:  { name: '🌸 Розовый',    color: '#ff7ad1' }
    };

    var RADIUS = {
        sharp:  { name: 'Острые углы', value: '0.2em' },
        normal: { name: 'Обычные',     value: '0.9em' },
        soft:   { name: 'Мягкие',      value: '1.5em' },
        round:  { name: 'Круглые',     value: '2.4em' }
    };

    var SIZES = {
        compact: { name: 'Мелкие постеры',  value: '0.88' },
        normal:  { name: 'Обычные',         value: '1' },
        large:   { name: 'Крупные постеры', value: '1.12' }
    };

    var CATEGORIES = {
        all:    'Все (50)',
        retro:  '🎧 Winamp & Ретро',
        apps:   '📱 Приложения',
        cyber:  '⚡ Кибер & Sci-Fi',
        art:    '🎨 Арт & Бумага',
        cinema: '🎬 Кино & Природа'
    };

    var SHAPE_LABELS = {
        poster: 'Постер 2:3', wide: 'Кино 16:9', square: 'Квадрат 1:1', vinyl: 'Винил',
        octagon: 'Октагон', hexagon: 'Гексагон', ticket: 'Билет', polaroid: 'Полароид',
        cassette: 'Кассета', vhs: 'VHS', crt: 'CRT ТВ', arch: 'Арка',
        gothic: 'Готика', comic: 'Комикс', tarot: 'Таро', leaf: 'Лист',
        bubble: 'Чат-пузырь', folder: 'Чертеж', playing: 'Карта', capsule: 'Капсула',
        gamepad: 'Картридж'
    };

    // =========================================================================
    // 50 УНИКАЛЬНЫХ ТЕМ (Winamp-философия: каждая тема = свой мир)
    // =========================================================================
    var THEMES = {

        /* ── 1–10: WINAMP И РЕТРО-ЖЕЛЕЗО ── */
        winamp_classic: {
            name: '🎧 Winamp 2.9 Classic',
            cat: 'retro',
            desc: 'Культовый скин Winamp: тёмная сталь, зелёный LCD-экран, эквалайзер и радио-тикер',
            sound: 'winamp',
            fx: 'eq',
            api: 'radio',
            asset: 'winamp_metal.jpg',
            vars: { accent: '#00ff55', accent2: '#ffb800', bg: '#15181e', panel: '#222630', cardBg: '#101318', text: '#d8ffe4', radius: '0.2em', ring: '0.22em', glow: '0 0 1.2em rgba(0,255,85,0.55)', title: '0 1px 2px #000', font: 'Consolas, "Courier New", monospace' },
            h: { shape: 'cassette', menu: 'top', head: 'winbar', btns: 'grid', badges: 'top-left' },
            v: { shape: 'square', menu: 'bottom', head: 'reversed', btns: 'column', badges: 'side-strip' },
            css: [
                'body.theme-winamp_classic .head,body.theme-winamp_classic .menu,body.theme-winamp_classic .modal__content,body.theme-winamp_classic .settings__content{border:2px solid #495062!important;box-shadow:inset 1px 1px 0 #667085,inset -1px -1px 0 #0b0d12!important;background-color:#20242d!important}',
                'body.theme-winamp_classic .head__title,body.theme-winamp_classic .head__time{color:#00ff55!important;background:#08100a;padding:0.15em 0.6em;border:1px inset #3b4252;font-family:monospace;letter-spacing:0.08em}',
                'body.theme-winamp_classic .card__view{border:2px solid #3c4252;box-shadow:inset 1px 1px 0 #5b6378,inset -2px -2px 0 #090b0f}',
                'body.theme-winamp_classic .card__title{background:#09110b;color:#00ff55;border:1px solid #1f3d28;padding:0.25em 0.4em;margin-top:0.35em;font-size:0.95em}',
                'body.theme-winamp_classic .items-line__title{color:#ffc84d;text-transform:uppercase;letter-spacing:0.12em;border-left:4px solid #00ff55;padding-left:0.5em}',
                'body.theme-winamp_classic.rt-orient-v .card__title{font-size:0.88em;text-align:center}'
            ]
        },

        winamp_gold: {
            name: '👑 Winamp MMD3 Chrome',
            cat: 'retro',
            desc: 'Скин-легенда MMD3: полированный хром и золото, скошенные углы и плавающий док',
            sound: 'winamp_chrome',
            fx: 'eq',
            api: 'none',
            asset: 'winamp_gold.jpg',
            vars: { accent: '#ffd25a', accent2: '#a8b8d0', bg: '#13151a', panel: '#262932', cardBg: '#191b22', text: '#fff3d1', radius: '0.4em', ring: '0.24em', glow: '0 0 1.4em rgba(255,210,90,0.55)', title: '0 2px 4px #000', font: 'Trebuchet MS, sans-serif' },
            h: { shape: 'octagon', menu: 'pill', head: 'centered', btns: 'pill', badges: 'floating' },
            v: { shape: 'poster', menu: 'top', head: 'compact', btns: 'reverse', badges: 'bottom-bar' },
            css: [
                'body.theme-winamp_gold .head,body.theme-winamp_gold .menu{background:linear-gradient(135deg,#353944 0%,#191c23 50%,#2c2618 100%)!important;border:1px solid rgba(255,210,90,0.45)!important}',
                'body.theme-winamp_gold .card__view{box-shadow:0 0.7em 1.6em rgba(0,0,0,0.65),inset 0 0 0 2px rgba(255,210,90,0.45)}',
                'body.theme-winamp_gold .items-line__title{background:linear-gradient(90deg,#ffd25a,#fff2c2);-webkit-background-clip:text;background-clip:text;color:transparent;font-weight:800}'
            ]
        },

        winamp_alien: {
            name: '👽 Winamp Bio-Alien',
            cat: 'retro',
            desc: 'Биомеханический скин: хитиновые пластины, изумрудные вены и органические карточки',
            sound: 'alien',
            fx: 'sonar',
            api: 'none',
            asset: 'winamp_alien.jpg',
            vars: { accent: '#36ff9b', accent2: '#9eff36', bg: '#070c09', panel: '#101a14', cardBg: '#0c140f', text: '#caffdf', radius: '1.6em 0.3em 1.6em 0.3em', ring: '0.26em', glow: '0 0 1.8em rgba(54,255,155,0.65)', title: '0 0 8px rgba(54,255,155,0.6)', font: 'Verdana, sans-serif' },
            h: { shape: 'leaf', menu: 'right', head: 'reversed', btns: 'reverse', badges: 'side-strip' },
            v: { shape: 'gothic', menu: 'bottom', head: 'bottom', btns: 'column', badges: 'top-left' },
            css: [
                'body.theme-winamp_alien .head,body.theme-winamp_alien .menu{border:2px solid #1d4d34!important;box-shadow:inset 0 0 1.4em rgba(54,255,155,0.18)!important;background:linear-gradient(160deg,#0c1711,#15281e)!important}',
                'body.theme-winamp_alien .card__view{border:2px solid rgba(54,255,155,0.32);background:#08110c}',
                'body.theme-winamp_alien .card.focus .card__view{transform:scale(1.04) skewX(-1deg)}'
            ]
        },

        cassette_walkman: {
            name: '📼 Walkman TPS-L2',
            cat: 'retro',
            desc: 'Металлик 80-х с оранжевой кнопкой: карточки-кассеты и щелчки механических клавиш',
            sound: 'cassette',
            fx: 'eq',
            api: 'radio',
            vars: { accent: '#ff6a1a', accent2: '#3f8cff', bg: '#151d29', panel: '#243144', cardBg: '#1a2330', text: '#f4f7fb', radius: '0.5em', ring: '0.24em', glow: '0 0 1.2em rgba(255,106,26,0.55)', title: '0 1px 4px rgba(0,0,0,0.8)', font: 'Arial, sans-serif' },
            h: { shape: 'cassette', menu: 'left', head: 'classic', btns: 'row', badges: 'bottom-bar' },
            v: { shape: 'wide', menu: 'bottom', head: 'compact', btns: 'grid', badges: 'top-left' },
            css: [
                'body.theme-cassette_walkman .head{background:linear-gradient(90deg,#1f3554 0%,#355075 60%,#b84b14 100%)!important;border-bottom:3px solid #ff6a1a!important}',
                'body.theme-cassette_walkman .card__view::before{content:"";position:absolute;top:7%;left:18%;right:18%;height:16%;border-radius:0.4em;background:rgba(12,16,24,0.65);border:1px solid rgba(255,255,255,0.28);z-index:3;pointer-events:none}',
                'body.theme-cassette_walkman .card__title{background:#f0ece1;color:#1b1f26;padding:0.25em 0.5em;border-radius:0.25em;font-weight:700;text-shadow:none!important}'
            ]
        },

        vhs_club: {
            name: '📼 Видеосалон 1991',
            cat: 'retro',
            desc: 'Прокат VHS: жёлтые наклейки на обложках, трекинг CRT и расписание эфира из TVMaze',
            sound: 'vhs',
            fx: 'scanlines',
            api: 'tvmaze',
            vars: { accent: '#ffe600', accent2: '#ff2e63', bg: '#14101a', panel: '#21182c', cardBg: '#181220', text: '#fffbe0', radius: '0.25em', ring: '0.26em', glow: '0 0 1.4em rgba(255,230,0,0.5)', title: '2px 2px 0 #ff2e63', font: 'Impact, "Arial Black", sans-serif' },
            h: { shape: 'vhs', menu: 'left', head: 'winbar', btns: 'row', badges: 'top-left' },
            v: { shape: 'poster', menu: 'top', head: 'reversed', btns: 'column', badges: 'bottom-bar' },
            css: [
                'body.theme-vhs_club .card__view{border-top:0.5em solid #ffe600;border-bottom:0.4em solid #222;box-shadow:0 0.6em 1.2em rgba(0,0,0,0.75)}',
                'body.theme-vhs_club .card__vote{background:#ffe600!important;color:#111!important;font-weight:900!important;border-radius:0.15em!important;transform:rotate(-4deg)}',
                'body.theme-vhs_club .head__title{font-family:monospace;color:#fff;text-shadow:2px 0 #ff2e63,-2px 0 #00f0ff}'
            ]
        },

        gameboy_dmg: {
            name: '👾 Game Boy DMG-01',
            cat: 'retro',
            desc: '4 оттенка оливкового ЖК-экрана, пиксельные рамки, картриджи и чиптюн 8-бит',
            sound: 'chiptune8bit',
            fx: 'none',
            api: 'none',
            vars: { accent: '#9bbc0f', accent2: '#8b1d41', bg: '#1b2610', panel: '#30421b', cardBg: '#0f380f', text: '#cadc9f', radius: '0.15em', ring: '0.28em', glow: 'none', title: '2px 2px 0 #0f380f', font: '"Courier New", monospace' },
            h: { shape: 'gamepad', menu: 'top', head: 'compact', btns: 'grid', badges: 'top-left' },
            v: { shape: 'square', menu: 'bottom', head: 'classic', btns: 'column', badges: 'bottom-bar' },
            css: [
                'body.theme-gameboy_dmg .background{background:' + PATTERNS.gameboy + '!important}',
                'body.theme-gameboy_dmg .card__img{filter:sepia(0.6) hue-rotate(42deg) saturate(1.4) contrast(1.15)}',
                'body.theme-gameboy_dmg .card.focus .card__img{filter:contrast(1.1)}',
                'body.theme-gameboy_dmg .head,body.theme-gameboy_dmg .menu{background:#4f524a!important;border:4px solid #8b1d41!important;color:#fff!important}',
                'body.theme-gameboy_dmg .card__view{border:4px solid #306230;background:#8bac0f}'
            ]
        },

        crt_trinitron: {
            name: '📺 Sony Trinitron CRT',
            cat: 'retro',
            desc: 'Кинескоп с RGB-решёткой, выпуклое стекло и зелёный канал OSD в углу экрана',
            sound: 'crt',
            fx: 'scanlines',
            api: 'tvmaze',
            vars: { accent: '#4dff6b', accent2: '#cfd8dc', bg: '#0b0c0e', panel: '#1d2024', cardBg: '#090a0c', text: '#e3f9e7', radius: '1.1em', ring: '0.24em', glow: '0 0 1.4em rgba(77,255,107,0.45)', title: '0 0 6px rgba(77,255,107,0.6)', font: 'Consolas, monospace' },
            h: { shape: 'crt', menu: 'right', head: 'reversed', btns: 'row', badges: 'top-left' },
            v: { shape: 'crt', menu: 'bottom', head: 'classic', btns: 'column', badges: 'minimal' },
            css: [
                'body.theme-crt_trinitron .background::after{content:"";position:absolute;left:0;top:0;right:0;bottom:0;background:' + PATTERNS.crtGrille + ';box-shadow:inset 0 0 12vw rgba(0,0,0,0.85);pointer-events:none}',
                'body.theme-crt_trinitron .card__view{border:0.45em solid #2b2f36;box-shadow:inset 0 0 1.2em rgba(0,0,0,0.9),0 0.5em 1.2em rgba(0,0,0,0.6)}',
                'body.theme-crt_trinitron .head__time{color:#4dff6b!important;font-family:monospace;font-size:1.3em;text-shadow:0 0 8px #4dff6b}'
            ]
        },

        ipod_2004: {
            name: '⚪ iPod Classic 2004',
            cat: 'retro',
            desc: 'Белый глянец и полированный хром, голубоватый ЖК-экран и звук Click Wheel',
            sound: 'clickwheel',
            fx: 'none',
            api: 'radio',
            vars: { accent: '#3d7eff', accent2: '#d9dde3', bg: '#cfd5dd', panel: '#f3f5f8', cardBg: '#dce6f2', text: '#161b22', radius: '0.7em', ring: '0.24em', glow: '0 0 1em rgba(61,126,255,0.45)', title: 'none', font: '"Helvetica Neue", Arial, sans-serif' },
            h: { shape: 'square', menu: 'left', head: 'centered', btns: 'row', badges: 'bottom-bar' },
            v: { shape: 'poster', menu: 'bottom', head: 'compact', btns: 'column', badges: 'top-left' },
            css: [
                'body.theme-ipod_2004,body.theme-ipod_2004 .activity__body{color:#161b22!important}',
                'body.theme-ipod_2004 .background{background:linear-gradient(145deg,#eef1f5 0%,#cfd5de 100%)!important}',
                'body.theme-ipod_2004 .head,body.theme-ipod_2004 .menu,body.theme-ipod_2004 .modal__content,body.theme-ipod_2004 .settings__content{background:rgba(255,255,255,0.92)!important;color:#111!important;border:1px solid #b8c1cc!important;box-shadow:0 0.8em 2em rgba(0,0,0,0.12)!important}',
                'body.theme-ipod_2004 .card__title,body.theme-ipod_2004 .items-line__title,body.theme-ipod_2004 .menu__item,body.theme-ipod_2004 .head__title,body.theme-ipod_2004 .head__time{color:#161b22!important}',
                'body.theme-ipod_2004 .card__view{border:3px solid #fff;box-shadow:0 0.6em 1.4em rgba(20,30,50,0.18)}'
            ]
        },

        pipboy_3000: {
            name: '☢️ Pip-Boy 3000',
            cat: 'retro',
            desc: 'Терминал Vault-Tec: фосфорный зелёный, [скобки], сканлайны, клик Гейгера и погода снаружи',
            sound: 'pipboy',
            fx: 'scanlines',
            api: 'weather',
            asset: 'pipboy_metal.jpg',
            vars: { accent: '#1aff5e', accent2: '#b2ff59', bg: '#051108', panel: '#0a1f0f', cardBg: '#06170a', text: '#24ff6a', radius: '0.2em', ring: '0.22em', glow: '0 0 1.4em rgba(26,255,94,0.65)', title: '0 0 8px rgba(26,255,94,0.8)', font: 'Consolas, monospace' },
            h: { shape: 'octagon', menu: 'top', head: 'winbar', btns: 'grid', badges: 'side-strip' },
            v: { shape: 'folder', menu: 'bottom', head: 'compact', btns: 'column', badges: 'top-left' },
            css: [
                'body.theme-pipboy_3000 .head,body.theme-pipboy_3000 .menu,body.theme-pipboy_3000 .modal__content,body.theme-pipboy_3000 .settings__content{background:rgba(5,20,9,0.92)!important;border:2px solid #1aff5e!important;box-shadow:0 0 1.4em rgba(26,255,94,0.22)!important}',
                'body.theme-pipboy_3000 .card__img{filter:grayscale(1) sepia(1) hue-rotate(70deg) saturate(2.5) contrast(1.15)}',
                'body.theme-pipboy_3000 .card.focus .card__img{filter:contrast(1.1) saturate(1.1)}',
                'body.theme-pipboy_3000 .items-line__title{color:#1aff5e;font-family:monospace;text-transform:uppercase;letter-spacing:0.12em;border-bottom:2px solid #1aff5e;padding-bottom:0.25em}',
                'body.theme-pipboy_3000 .items-line__title::before{content:"[ "}',
                'body.theme-pipboy_3000 .items-line__title::after{content:" ]"}'
            ]
        },

        synth_mpc: {
            name: '🎛 Akai MPC Studio',
            cat: 'retro',
            desc: 'Драм-машина: резиновые пэды с нижней LED-полосой, транспорт-панель и студийные клики',
            sound: 'drumpad',
            fx: 'eq',
            api: 'none',
            vars: { accent: '#ff5522', accent2: '#00e5ff', bg: '#16171a', panel: '#222429', cardBg: '#2b2e35', text: '#eceff4', radius: '0.45em', ring: '0.24em', glow: '0 0 1.5em rgba(255,85,34,0.65)', title: 'none', font: 'Arial, sans-serif' },
            h: { shape: 'square', menu: 'right', head: 'winbar', btns: 'grid', badges: 'bottom-bar' },
            v: { shape: 'gamepad', menu: 'top', head: 'bottom', btns: 'row', badges: 'top-left' },
            css: [
                'body.theme-synth_mpc .background{background:' + PATTERNS.carbon + '!important}',
                'body.theme-synth_mpc .card__view{border:3px solid #353942;border-bottom:0.55em solid #4d5360;box-shadow:0 0.5em 0 #0c0d10}',
                'body.theme-synth_mpc .card.focus .card__view{border-bottom-color:#ff5522!important;transform:translateY(2px)}',
                'body.theme-synth_mpc .menu__item.focus,body.theme-synth_mpc .menu__item.active{background:rgba(255,85,34,0.2)!important;border-left:4px solid #ff5522}'
            ]
        },

        /* ── 11–22: ПЕРЕРАБОТКА ПОД ДРУГИЕ ПРИЛОЖЕНИЯ ── */
        app_netflix: {
            name: '🎬 Netflix Cinema',
            cat: 'apps',
            desc: 'Переработка под Netflix: верхнее меню, широкие 16:9 карточки, алый акцент и лента N',
            sound: 'netflix',
            fx: 'none',
            api: 'none',
            vars: { accent: '#e50914', accent2: '#ffffff', bg: '#141414', panel: '#181818', cardBg: '#1f1f1f', text: '#ffffff', radius: '0.35em', ring: '0.2em', glow: '0 0.8em 2em rgba(0,0,0,0.9)', title: '0 2px 6px #000', font: '"Helvetica Neue", Arial, sans-serif' },
            h: { shape: 'wide', menu: 'top', head: 'classic', btns: 'row', badges: 'top-left' },
            v: { shape: 'poster', menu: 'bottom', head: 'centered', btns: 'column', badges: 'bottom-bar' },
            css: [
                'body.theme-app_netflix .background{background:radial-gradient(circle at 20% 0%,#2c0709 0%,#141414 48%)!important}',
                'body.theme-app_netflix .card.focus{transform:scale(1.08)!important;z-index:8}',
                'body.theme-app_netflix .card__view::before{content:"N";position:absolute;top:0.35em;left:0.4em;z-index:4;font-weight:900;font-size:1.1em;color:#e50914;text-shadow:0 2px 4px rgba(0,0,0,0.9);pointer-events:none}',
                'body.theme-app_netflix .head{background:linear-gradient(180deg,rgba(10,10,10,0.95),rgba(20,20,20,0.65))!important}'
            ]
        },

        app_spotify: {
            name: '🟢 Spotify Stage',
            cat: 'apps',
            desc: 'Переработка под Spotify: квадратные обложки 1:1, круглая кнопка Play и капсульные пилюли',
            sound: 'softpop',
            fx: 'eq',
            api: 'radio',
            vars: { accent: '#1db954', accent2: '#1ed760', bg: '#121212', panel: '#181818', cardBg: '#242424', text: '#ffffff', radius: '0.6em', ring: '0.2em', glow: '0 0 1.4em rgba(29,185,84,0.45)', title: 'none', font: '"Circular", "Segoe UI", sans-serif' },
            h: { shape: 'square', menu: 'left', head: 'centered', btns: 'pill', badges: 'floating' },
            v: { shape: 'square', menu: 'bottom', head: 'compact', btns: 'column', badges: 'bottom-bar' },
            css: [
                'body.theme-app_spotify .background{background:linear-gradient(180deg,#1a3324 0%,#121212 38%)!important}',
                'body.theme-app_spotify .card{background:#181818;padding:0.55em;border-radius:0.75em;transition:background 0.2s ease}',
                'body.theme-app_spotify .card.focus{background:#282828}',
                'body.theme-app_spotify .card.focus .card__view::before{content:"▶";position:absolute;right:0.5em;bottom:0.5em;width:2.3em;height:2.3em;border-radius:50%;background:#1db954;color:#000;display:flex;align-items:center;justify-content:center;font-weight:900;z-index:5;box-shadow:0 0.4em 1em rgba(0,0,0,0.6)}',
                'body.theme-app_spotify .menu__item{border-radius:999px!important}'
            ]
        },

        app_youtube: {
            name: '▶️ YouTube Dark',
            cat: 'apps',
            desc: 'Переработка под YouTube: превью 16:9, красная полоса просмотра внизу и поиск в центре',
            sound: 'click_crisp',
            fx: 'none',
            api: 'none',
            vars: { accent: '#ff0033', accent2: '#3ea6ff', bg: '#0f0f0f', panel: '#181818', cardBg: '#212121', text: '#f1f1f1', radius: '0.75em', ring: '0.18em', glow: '0 0 1em rgba(255,0,51,0.35)', title: 'none', font: 'Roboto, Arial, sans-serif' },
            h: { shape: 'wide', menu: 'rail', head: 'centered', btns: 'row', badges: 'bottom-bar' },
            v: { shape: 'wide', menu: 'bottom', head: 'classic', btns: 'column', badges: 'bottom-bar' },
            css: [
                'body.theme-app_youtube .card__view::before{content:"";position:absolute;left:0;bottom:0;width:62%;height:0.24em;background:#ff0033;z-index:5;pointer-events:none}',
                'body.theme-app_youtube .head__body{border-bottom:1px solid rgba(255,255,255,0.09)}',
                'body.theme-app_youtube .menu{background:#0f0f0f!important;border-right:1px solid rgba(255,255,255,0.08)!important}'
            ]
        },

        app_steam: {
            name: '🎮 Steam Big Picture',
            cat: 'apps',
            desc: 'Переработка под Steam Deck / Big Picture: глубокий флотский синий, капсулы и светящаяся рамка',
            sound: 'steam',
            fx: 'none',
            api: 'none',
            vars: { accent: '#66c0f4', accent2: '#1a9fff', bg: '#0e141b', panel: '#17212e', cardBg: '#1b2838', text: '#e5f2ff', radius: '0.45em', ring: '0.24em', glow: '0 0 1.6em rgba(102,192,244,0.6)', title: '0 2px 6px rgba(0,0,0,0.9)', font: 'Arial, sans-serif' },
            h: { shape: 'capsule', menu: 'top', head: 'classic', btns: 'row', badges: 'bottom-bar' },
            v: { shape: 'poster', menu: 'bottom', head: 'reversed', btns: 'grid', badges: 'top-left' },
            css: [
                'body.theme-app_steam .background{background:radial-gradient(ellipse at top,#1f354d 0%,#0e141b 65%)!important}',
                'body.theme-app_steam .head,body.theme-app_steam .menu{background:rgba(20,30,43,0.92)!important;border-bottom:1px solid rgba(102,192,244,0.22)!important}',
                'body.theme-app_steam .card.focus .card__view{box-shadow:0 1em 2.2em rgba(0,0,0,0.85)}'
            ]
        },

        app_ps5: {
            name: '🎮 PlayStation 5 XMB',
            cat: 'apps',
            desc: 'Консоль нового поколения: парящие стеклянные плитки, ледяное свечение и плавный сдвиг',
            sound: 'ps5',
            fx: 'stars',
            api: 'none',
            vars: { accent: '#00a2ff', accent2: '#ffffff', bg: '#090d16', panel: 'rgba(255,255,255,0.08)', cardBg: '#131b2b', text: '#ffffff', radius: '1.15em', ring: '0.22em', glow: '0 0 1.8em rgba(0,162,255,0.6)', title: '0 2px 8px rgba(0,0,0,0.8)', font: '"Segoe UI", sans-serif' },
            h: { shape: 'square', menu: 'top', head: 'centered', btns: 'pill', badges: 'minimal' },
            v: { shape: 'wide', menu: 'bottom', head: 'compact', btns: 'column', badges: 'floating' },
            css: [
                'body.theme-app_ps5 .background{background:radial-gradient(circle at 75% 15%,#132a4f 0%,#080c14 60%)!important}',
                'body.theme-app_ps5 .card__view{box-shadow:0 0.8em 2em rgba(0,0,0,0.5),inset 0 1px 0 rgba(255,255,255,0.28)}',
                'body.theme-app_ps5 .menu__item{border-radius:999px!important;background:rgba(255,255,255,0.06)}'
            ]
        },

        app_switch: {
            name: '🕹 Nintendo Switch',
            cat: 'apps',
            desc: 'Неоновые Joy-Con акценты: бирюзовый и красный, чистые квадратные плитки и упругий фокус',
            sound: 'switch',
            fx: 'none',
            api: 'none',
            vars: { accent: '#0ab9e6', accent2: '#ff3c28', bg: '#22242a', panel: '#2d3038', cardBg: '#32353e', text: '#ffffff', radius: '0.5em', ring: '0.28em', glow: '0 0 1.3em rgba(10,185,230,0.55)', title: 'none', font: 'Arial, sans-serif' },
            h: { shape: 'square', menu: 'bottom', head: 'compact', btns: 'row', badges: 'minimal' },
            v: { shape: 'square', menu: 'top', head: 'reversed', btns: 'grid', badges: 'top-left' },
            css: [
                'body.theme-app_switch .head{border-top:4px solid #ff3c28;border-bottom:2px solid #0ab9e6;background:#2a2d35!important}',
                'body.theme-app_switch .menu{background:#1c1e24!important;border-top:2px solid rgba(255,255,255,0.1)!important}',
                'body.theme-app_switch .card.focus{transform:translateY(-0.35em) scale(1.05)!important}'
            ]
        },

        app_macos_aqua: {
            name: '🍏 macOS Aqua Glass',
            cat: 'apps',
            desc: 'Окна macOS с «светофором» 🔴🟡🟢, матовым стеклом и синим гелевым выделением',
            sound: 'macos',
            fx: 'none',
            api: 'none',
            vars: { accent: '#0a84ff', accent2: '#64d2ff', bg: '#161b24', panel: 'rgba(34,40,52,0.82)', cardBg: '#232936', text: '#f5f7fa', radius: '0.95em', ring: '0.22em', glow: '0 0.6em 1.8em rgba(10,132,255,0.45)', title: '0 1px 4px rgba(0,0,0,0.6)', font: '-apple-system, BlinkMacSystemFont, sans-serif' },
            h: { shape: 'poster', menu: 'pill', head: 'winbar', btns: 'pill', badges: 'floating' },
            v: { shape: 'square', menu: 'bottom', head: 'winbar', btns: 'column', badges: 'bottom-bar' },
            css: [
                'body.theme-app_macos_aqua .background{background:linear-gradient(135deg,#1d2b4f 0%,#1b1f33 50%,#2d1b3d 100%)!important}',
                'body.theme-app_macos_aqua .head__body::before,body.theme-app_macos_aqua .modal__title::before{content:"● ● ●";letter-spacing:0.25em;font-size:0.75em;margin-right:0.9em;background:linear-gradient(90deg,#ff5f56 0%,#ff5f56 32%,#ffbd2e 33%,#ffbd2e 65%,#27c93f 66%);-webkit-background-clip:text;background-clip:text;color:transparent}',
                'body.theme-app_macos_aqua .head,body.theme-app_macos_aqua .menu,body.theme-app_macos_aqua .modal__content{border:1px solid rgba(255,255,255,0.18)!important;box-shadow:0 1em 2.5em rgba(0,0,0,0.45)!important}'
            ]
        },

        app_win98: {
            name: '🪟 Windows 98 Classic',
            cat: 'apps',
            desc: 'Рабочий стол #008080, серые 3D-окна с синим заголовком и нижняя панель задач «Пуск»',
            sound: 'win98',
            fx: 'none',
            api: 'none',
            vars: { accent: '#000080', accent2: '#1084d0', bg: '#008080', panel: '#c0c0c0', cardBg: '#c0c0c0', text: '#000000', radius: '0px', ring: '0.2em', glow: 'none', title: 'none', font: 'Tahoma, "MS Sans Serif", sans-serif' },
            h: { shape: 'poster', menu: 'bottom', head: 'winbar', btns: 'grid', badges: 'top-left' },
            v: { shape: 'square', menu: 'bottom', head: 'classic', btns: 'column', badges: 'bottom-bar' },
            css: [
                'body.theme-app_win98 .background{background:' + PATTERNS.win98 + '!important}',
                'body.theme-app_win98 .head,body.theme-app_win98 .menu,body.theme-app_win98 .modal__content,body.theme-app_win98 .settings__content,body.theme-app_win98 .selectbox__content{background:#c0c0c0!important;color:#000!important;border-top:2px solid #fff!important;border-left:2px solid #fff!important;border-right:2px solid #404040!important;border-bottom:2px solid #404040!important;box-shadow:none!important}',
                'body.theme-app_win98 .head__body{background:linear-gradient(90deg,#000080,#1084d0);color:#fff!important;padding:0.25em 0.6em}',
                'body.theme-app_win98 .head__title,body.theme-app_win98 .head__time{color:#fff!important}',
                'body.theme-app_win98 .card__view{background:#c0c0c0;padding:4px;border-top:2px solid #fff;border-left:2px solid #fff;border-right:2px solid #404040;border-bottom:2px solid #404040}',
                'body.theme-app_win98 .card__title,body.theme-app_win98 .menu__item,body.theme-app_win98 .items-line__title{color:#111!important;background:#c0c0c0;padding:0.15em 0.35em}',
                'body.theme-app_win98 .menu__item.focus,body.theme-app_win98 .menu__item.active{background:#000080!important;color:#fff!important}'
            ]
        },

        app_discord: {
            name: '💬 Discord Nitro',
            cat: 'apps',
            desc: 'Панель серверов слева, карточки-эмбеды с боковой полосой Blurple и зелёным статусом',
            sound: 'discord',
            fx: 'none',
            api: 'none',
            vars: { accent: '#5865f2', accent2: '#23a55a', bg: '#313338', panel: '#2b2d31', cardBg: '#232428', text: '#f2f3f5', radius: '0.65em', ring: '0.22em', glow: '0 0 1.2em rgba(88,101,242,0.5)', title: 'none', font: '"gg sans", Arial, sans-serif' },
            h: { shape: 'poster', menu: 'rail', head: 'classic', btns: 'row', badges: 'side-strip' },
            v: { shape: 'wide', menu: 'bottom', head: 'compact', btns: 'column', badges: 'bottom-bar' },
            css: [
                'body.theme-app_discord .menu{background:#1e1f22!important}',
                'body.theme-app_discord .menu__item{border-radius:50%!important;transition:border-radius 0.2s ease}',
                'body.theme-app_discord .menu__item.focus,body.theme-app_discord .menu__item.active{border-radius:1em!important;background:#5865f2!important}',
                'body.theme-app_discord .card{background:#2b2d31;border-left:4px solid #5865f2;border-radius:0.5em;padding:0.4em}',
                'body.theme-app_discord .card__view::after{box-shadow:inset 0 0 0 1px rgba(255,255,255,0.08)}'
            ]
        },

        app_telegram: {
            name: '✈️ Telegram Night',
            cat: 'apps',
            desc: 'Ночной чат: карточки как сообщения с уголком, небесные кнопки и мягкие уведомления',
            sound: 'telegram',
            fx: 'none',
            api: 'none',
            vars: { accent: '#5288c1', accent2: '#6ab2f2', bg: '#0e1621', panel: '#17212b', cardBg: '#182533', text: '#f5f5f5', radius: '1.15em 1.15em 1.15em 0.2em', ring: '0.2em', glow: '0 0 1.2em rgba(106,178,242,0.4)', title: 'none', font: 'system-ui, sans-serif' },
            h: { shape: 'bubble', menu: 'left', head: 'reversed', btns: 'pill', badges: 'bottom-bar' },
            v: { shape: 'bubble', menu: 'bottom', head: 'classic', btns: 'column', badges: 'floating' },
            css: [
                'body.theme-app_telegram .background{background:' + PATTERNS.notebook + '!important}',
                'body.theme-app_telegram .card{background:#182533;padding:0.45em;border-radius:1.2em 1.2em 1.2em 0.2em;box-shadow:0 0.4em 1em rgba(0,0,0,0.35)}',
                'body.theme-app_telegram .card.focus{background:#2b5278}',
                'body.theme-app_telegram .head,body.theme-app_telegram .menu{background:#17212b!important;border-color:#232e3c!important}'
            ]
        },

        app_appletv: {
            name: '🍎 Apple TV+ Spatial',
            cat: 'apps',
            desc: 'Пространственное стекло VisionOS: парящая шапка-капсула и широкие постеры со свечением',
            sound: 'zen',
            fx: 'none',
            api: 'none',
            vars: { accent: '#ffffff', accent2: '#a8c8ff', bg: '#0c0d10', panel: 'rgba(255,255,255,0.1)', cardBg: '#181a20', text: '#ffffff', radius: '1.1em', ring: '0.2em', glow: '0 0.8em 2.4em rgba(255,255,255,0.28)', title: '0 2px 10px rgba(0,0,0,0.75)', font: '-apple-system, sans-serif' },
            h: { shape: 'wide', menu: 'top', head: 'compact', btns: 'pill', badges: 'minimal' },
            v: { shape: 'poster', menu: 'bottom', head: 'centered', btns: 'column', badges: 'minimal' },
            css: [
                'body.theme-app_appletv .head{background:rgba(255,255,255,0.09)!important;border:1px solid rgba(255,255,255,0.24)!important;border-radius:999px!important;margin:0.6em auto!important;max-width:92%!important}',
                'body.theme-app_appletv .card__view{box-shadow:inset 0 1px 0 rgba(255,255,255,0.3),0 1em 2.2em rgba(0,0,0,0.65)}',
                'body.theme-app_appletv .card__title{text-align:center;font-weight:500}'
            ]
        },

        app_tiktok: {
            name: '🎵 TikTok Neon Split',
            cat: 'apps',
            desc: 'Чёрный фон, двойной хроматический сдвиг циан + маджента и правая колонка действий',
            sound: 'pop_snap',
            fx: 'none',
            api: 'none',
            vars: { accent: '#fe2c55', accent2: '#25f4ee', bg: '#000000', panel: '#121212', cardBg: '#0b0b0b', text: '#ffffff', radius: '0.9em', ring: '0.22em', glow: '-4px 0 0 #25f4ee,4px 0 0 #fe2c55', title: '-1px 0 #25f4ee,1px 0 #fe2c55', font: 'Arial, sans-serif' },
            h: { shape: 'poster', menu: 'right', head: 'centered', btns: 'column', badges: 'side-strip' },
            v: { shape: 'tarot', menu: 'bottom', head: 'compact', btns: 'column', badges: 'floating' },
            css: [
                'body.theme-app_tiktok .card.focus .card__view{box-shadow:-0.35em -0.15em 0 #25f4ee,0.35em 0.15em 0 #fe2c55!important}',
                'body.theme-app_tiktok .head,body.theme-app_tiktok .menu{background:#050505!important;border-color:rgba(255,255,255,0.12)!important}'
            ]
        },

        /* ── 23–32: КИБЕРПАНК, SCI-FI И HUD ── */
        cyber_netrunner: {
            name: '⚡ Cyberpunk Netrunner',
            cat: 'cyber',
            desc: 'Найт-Сити 2077: кислотный жёлтый, скошенные октагоны, правый рельс меню и лента Hacker News',
            sound: 'cyber',
            fx: 'rain',
            api: 'hn',
            asset: 'cyber_rain.jpg',
            vars: { accent: '#fcee0a', accent2: '#ff003c', bg: '#08090e', panel: '#121420', cardBg: '#0d0f18', text: '#fcee0a', radius: '0px', ring: '0.22em', glow: '0 0 1.4em rgba(252,238,10,0.65)', title: '2px 0 #ff003c', font: 'Consolas, monospace' },
            h: { shape: 'octagon', menu: 'right', head: 'reversed', btns: 'reverse', badges: 'side-strip' },
            v: { shape: 'hexagon', menu: 'top', head: 'compact', btns: 'grid', badges: 'top-left' },
            css: [
                'body.theme-cyber_netrunner .head,body.theme-cyber_netrunner .menu{background:rgba(12,14,22,0.9)!important;border-bottom:2px solid #fcee0a!important;border-left:3px solid #ff003c!important}',
                'body.theme-cyber_netrunner .items-line__title{color:#fcee0a;text-transform:uppercase;letter-spacing:0.14em;border-left:5px solid #ff003c;padding-left:0.6em}',
                'body.theme-cyber_netrunner .card__title{color:#00f0ff;font-family:monospace;text-transform:uppercase}'
            ]
        },

        matrix_terminal: {
            name: '🟩 Matrix Code Rain',
            cat: 'cyber',
            desc: 'Дождь зелёного кода на канвасе, моноширинные рамки терминала и цитаты GitHub Zen',
            sound: 'terminal',
            fx: 'matrix',
            api: 'ghzen',
            vars: { accent: '#00ff41', accent2: '#008f11', bg: '#000802', panel: '#031206', cardBg: '#020c04', text: '#00ff41', radius: '0.15em', ring: '0.2em', glow: '0 0 1.4em rgba(0,255,65,0.65)', title: '0 0 8px #00ff41', font: '"Courier New", monospace' },
            h: { shape: 'folder', menu: 'left', head: 'winbar', btns: 'grid', badges: 'top-left' },
            v: { shape: 'poster', menu: 'top', head: 'compact', btns: 'column', badges: 'bottom-bar' },
            css: [
                'body.theme-matrix_terminal .card__img{filter:brightness(0.86) contrast(1.15) hue-rotate(45deg) saturate(1.1)}',
                'body.theme-matrix_terminal .card.focus .card__img{filter:none}',
                'body.theme-matrix_terminal .card__view{border:1px solid #00ff41}',
                'body.theme-matrix_terminal .head,body.theme-matrix_terminal .menu,body.theme-matrix_terminal .modal__content{background:rgba(0,12,3,0.9)!important;border:1px solid #00ff41!important}'
            ]
        },

        nasa_mission: {
            name: '🚀 NASA Mission Control',
            cat: 'cyber',
            desc: 'ЦУП Хьюстон: орбитальная карта, живые координаты МКС из API и телеметрия на картах',
            sound: 'telemetry',
            fx: 'stars',
            api: 'iss',
            asset: 'nasa_space.jpg',
            vars: { accent: '#ff6b1a', accent2: '#38bdf8', bg: '#050a12', panel: '#0b1524', cardBg: '#09111e', text: '#e2f1ff', radius: '0.3em', ring: '0.2em', glow: '0 0 1.4em rgba(56,189,248,0.55)', title: 'none', font: 'Consolas, monospace' },
            h: { shape: 'octagon', menu: 'top', head: 'classic', btns: 'grid', badges: 'top-left' },
            v: { shape: 'wide', menu: 'bottom', head: 'reversed', btns: 'column', badges: 'side-strip' },
            css: [
                'body.theme-nasa_mission .head,body.theme-nasa_mission .menu{border:1px solid rgba(56,189,248,0.3)!important;background:rgba(7,15,28,0.88)!important}',
                'body.theme-nasa_mission .card__view{border:1px solid rgba(56,189,248,0.4);box-shadow:0 0 0 1px rgba(255,107,26,0.2)}',
                'body.theme-nasa_mission .items-line__title{color:#38bdf8;font-family:monospace;letter-spacing:0.12em}'
            ]
        },

        lcars_trek: {
            name: '🖖 Starfleet LCARS',
            cat: 'cyber',
            desc: 'Интерфейс Энтерпрайза: изогнутые оранжево-лавандовые панели-локти и капсульные кнопки',
            sound: 'lcars',
            fx: 'stars',
            api: 'space',
            vars: { accent: '#ff9900', accent2: '#cc99cc', bg: '#000000', panel: '#14111a', cardBg: '#0c0c10', text: '#ffcf86', radius: '1.6em 0.3em 1.6em 0.3em', ring: '0.24em', glow: '0 0 1.2em rgba(255,153,0,0.5)', title: 'none', font: '"Arial Narrow", Impact, sans-serif' },
            h: { shape: 'capsule', menu: 'left', head: 'classic', btns: 'pill', badges: 'side-strip' },
            v: { shape: 'wide', menu: 'top', head: 'reversed', btns: 'column', badges: 'top-left' },
            css: [
                'body.theme-lcars_trek .head{background:#000!important;border-bottom:0.55em solid #ff9900!important;border-left:1.6em solid #cc99cc!important;border-bottom-left-radius:2em!important}',
                'body.theme-lcars_trek .menu{background:#000!important;border-right:0.5em solid #9999ff!important}',
                'body.theme-lcars_trek .menu__item{background:#ff9900!important;color:#000!important;border-radius:999px!important;font-weight:700;text-transform:uppercase;margin:0.25em 0.4em}',
                'body.theme-lcars_trek .menu__item.focus{background:#99ccff!important}'
            ]
        },

        steampunk_brass: {
            name: '⚙️ Steampunk Brasswork',
            cat: 'cyber',
            desc: 'Красное дерево и клёпаная латунь, арочные рамки, давление/ветер из API и тиканье часов',
            sound: 'clockwork',
            fx: 'embers',
            api: 'weather',
            asset: 'steampunk_brass.jpg',
            vars: { accent: '#e0a94f', accent2: '#b85d27', bg: '#160e09', panel: '#24170f', cardBg: '#1d120b', text: '#f6dfb4', radius: '1.4em 1.4em 0.3em 0.3em', ring: '0.28em', glow: '0 0 1.4em rgba(224,169,79,0.55)', title: '0 2px 4px #000', font: 'Georgia, serif' },
            h: { shape: 'arch', menu: 'left', head: 'winbar', btns: 'row', badges: 'bottom-bar' },
            v: { shape: 'gothic', menu: 'bottom', head: 'centered', btns: 'column', badges: 'top-left' },
            css: [
                'body.theme-steampunk_brass .head,body.theme-steampunk_brass .menu,body.theme-steampunk_brass .modal__content{background:rgba(30,18,10,0.92)!important;border:3px double #c8913a!important}',
                'body.theme-steampunk_brass .card__view{border:3px solid #b88130;box-shadow:inset 0 0 0 2px #422914,0 0.8em 1.8em rgba(0,0,0,0.8)}',
                'body.theme-steampunk_brass .card__img{filter:sepia(0.24) contrast(1.06)}'
            ]
        },

        dune_arrakis: {
            name: '🏜 Arrakis Spice Sand',
            cat: 'cyber',
            desc: 'Пески Арракиса: монолитные карточки из базальта и золота и синее свечение специи',
            sound: 'desert',
            fx: 'none',
            api: 'none',
            asset: 'dune_arrakis.jpg',
            vars: { accent: '#38b6ff', accent2: '#e59a3c', bg: '#181009', panel: '#261a10', cardBg: '#1e140c', text: '#f7dec0', radius: '0.15em', ring: '0.2em', glow: '0 0 1.6em rgba(56,182,255,0.65)', title: '0 2px 6px #000', font: 'Georgia, serif' },
            h: { shape: 'tarot', menu: 'right', head: 'centered', btns: 'reverse', badges: 'minimal' },
            v: { shape: 'poster', menu: 'top', head: 'classic', btns: 'column', badges: 'bottom-bar' },
            css: [
                'body.theme-dune_arrakis .card__view{border:1px solid rgba(229,154,60,0.45)}',
                'body.theme-dune_arrakis .items-line__title{color:#e59a3c;letter-spacing:0.2em;text-transform:uppercase;font-weight:400}',
                'body.theme-dune_arrakis .card__vote{color:#38b6ff!important;text-shadow:0 0 8px #38b6ff}'
            ]
        },

        blueprint_cad: {
            name: '📐 AutoCAD Blueprint',
            cat: 'cyber',
            desc: 'Синька инженера: миллиметровая сетка, векторные контуры, папки-чертежи и координаты',
            sound: 'drafting',
            fx: 'none',
            api: 'none',
            vars: { accent: '#ffffff', accent2: '#7dd3fc', bg: '#092954', panel: '#0d366e', cardBg: '#0a2e5c', text: '#e0f2fe', radius: '0px', ring: '0.18em', glow: '0 0 0 2px #7dd3fc', title: 'none', font: 'Consolas, monospace' },
            h: { shape: 'folder', menu: 'top', head: 'classic', btns: 'grid', badges: 'top-left' },
            v: { shape: 'poster', menu: 'left', head: 'reversed', btns: 'column', badges: 'side-strip' },
            css: [
                'body.theme-blueprint_cad .background{background:' + PATTERNS.blueprint + '!important}',
                'body.theme-blueprint_cad .card__view{border:1.5px dashed rgba(255,255,255,0.72);background:rgba(9,41,84,0.65)}',
                'body.theme-blueprint_cad .card__img{opacity:0.86;filter:saturate(0.4) contrast(1.1)}',
                'body.theme-blueprint_cad .card.focus .card__img{opacity:1;filter:none}',
                'body.theme-blueprint_cad .head,body.theme-blueprint_cad .menu{background:rgba(9,41,84,0.9)!important;border:1px solid rgba(125,211,252,0.55)!important}'
            ]
        },

        synthwave_84: {
            name: '🌴 Outrun Synthwave 84',
            cat: 'cyber',
            desc: 'Неоновый закат и лазерная сетка 80-х, хромированные рамки и пульсирующий синт-бас',
            sound: 'synthwave',
            fx: 'stars',
            api: 'radio',
            asset: 'synthwave_84.jpg',
            vars: { accent: '#ff2a85', accent2: '#00f6ff', bg: '#120624', panel: '#1f0b3d', cardBg: '#17082e', text: '#ffd6f2', radius: '0.45em', ring: '0.26em', glow: '0 0 1.6em rgba(255,42,133,0.75),0 0 2.4em rgba(0,246,255,0.4)', title: '0 0 8px #ff2a85', font: '"Trebuchet MS", sans-serif' },
            h: { shape: 'wide', menu: 'bottom', head: 'centered', btns: 'pill', badges: 'floating' },
            v: { shape: 'poster', menu: 'top', head: 'compact', btns: 'column', badges: 'bottom-bar' },
            css: [
                'body.theme-synthwave_84 .head{background:linear-gradient(90deg,rgba(255,42,133,0.28),rgba(0,246,255,0.22))!important;border-bottom:2px solid #00f6ff!important}',
                'body.theme-synthwave_84 .card__view{border:2px solid #00f6ff;box-shadow:0 0.6em 1.4em rgba(255,42,133,0.35)}',
                'body.theme-synthwave_84 .items-line__title{background:linear-gradient(90deg,#ff9e00,#ff2a85,#00f6ff);-webkit-background-clip:text;background-clip:text;color:transparent;font-style:italic;font-weight:800}'
            ]
        },

        portal_aperture: {
            name: '🧪 Aperture Science Lab',
            cat: 'cyber',
            desc: 'Стерильная камера испытаний: белый пластик, сине-оранжевые кольца порталов и клиника',
            sound: 'portal',
            fx: 'none',
            api: 'none',
            vars: { accent: '#00a2ff', accent2: '#ff7700', bg: '#e6ebf0', panel: '#ffffff', cardBg: '#d8dfe6', text: '#1a2026', radius: '0.3em', ring: '0.26em', glow: '0 0 1.4em rgba(0,162,255,0.55)', title: 'none', font: '"Helvetica Neue", Arial, sans-serif' },
            h: { shape: 'square', menu: 'left', head: 'classic', btns: 'grid', badges: 'top-left' },
            v: { shape: 'poster', menu: 'top', head: 'reversed', btns: 'column', badges: 'side-strip' },
            css: [
                'body.theme-portal_aperture,body.theme-portal_aperture .activity__body{color:#1a2026!important}',
                'body.theme-portal_aperture .background{background:linear-gradient(180deg,#f5f7fa,#dce3ea)!important}',
                'body.theme-portal_aperture .head,body.theme-portal_aperture .menu,body.theme-portal_aperture .modal__content,body.theme-portal_aperture .settings__content{background:#ffffff!important;color:#1a2026!important;border:2px solid #b8c4d0!important}',
                'body.theme-portal_aperture .card__title,body.theme-portal_aperture .items-line__title,body.theme-portal_aperture .menu__item,body.theme-portal_aperture .head__title,body.theme-portal_aperture .head__time{color:#1a2026!important}',
                'body.theme-portal_aperture .card.focus .card__view::after{border-color:#ff7700!important;box-shadow:0 0 0 3px #00a2ff!important}'
            ]
        },

        hologram_hud: {
            name: '💠 Holographic Prism',
            cat: 'cyber',
            desc: 'Голографические проекции: полупрозрачные гексагоны, угловые прицелы и сканер',
            sound: 'telemetry',
            fx: 'sonar',
            api: 'iss',
            vars: { accent: '#00f0ff', accent2: '#7c3aed', bg: '#040a14', panel: 'rgba(0,240,255,0.08)', cardBg: 'rgba(0,240,255,0.06)', text: '#c2fbff', radius: '0.5em', ring: '0.2em', glow: '0 0 1.8em rgba(0,240,255,0.65)', title: '0 0 10px rgba(0,240,255,0.75)', font: 'Consolas, monospace' },
            h: { shape: 'hexagon', menu: 'pill', head: 'compact', btns: 'pill', badges: 'floating' },
            v: { shape: 'octagon', menu: 'right', head: 'reversed', btns: 'column', badges: 'top-left' },
            css: [
                'body.theme-hologram_hud .background{background:radial-gradient(circle at 50% 40%,#07233b 0%,#03070e 70%)!important}',
                'body.theme-hologram_hud .card__img{opacity:0.82;filter:saturate(1.2) contrast(1.08)}',
                'body.theme-hologram_hud .card.focus .card__img{opacity:1}',
                'body.theme-hologram_hud .head,body.theme-hologram_hud .menu{border:1px solid rgba(0,240,255,0.45)!important;box-shadow:0 0 1.5em rgba(0,240,255,0.18)!important}'
            ]
        },

        /* ── 33–42: АРТ, БУМАГА И КУЛЬТУРА ── */
        polaroid_studio: {
            name: '📸 Polaroid Instax',
            cat: 'art',
            desc: 'Карточки-фотоснимки в белых рамках с подписью на нижнем поле и лёгким наклоном',
            sound: 'shutter',
            fx: 'none',
            api: 'none',
            asset: 'polaroid_cork.jpg',
            vars: { accent: '#ff7043', accent2: '#ffd54f', bg: '#2b2119', panel: '#f7f4ec', cardBg: '#ffffff', text: '#241c15', radius: '0.2em', ring: '0.24em', glow: '0 1em 2.2em rgba(0,0,0,0.6)', title: 'none', font: '"Comic Sans MS", "Bradley Hand", cursive, sans-serif' },
            h: { shape: 'polaroid', menu: 'top', head: 'compact', btns: 'row', badges: 'top-left' },
            v: { shape: 'polaroid', menu: 'bottom', head: 'classic', btns: 'column', badges: 'minimal' },
            css: [
                'body.theme-polaroid_studio .card{background:#fdfbf6;padding:0.55em 0.55em 1.25em;border-radius:0.2em;box-shadow:0 0.7em 1.6em rgba(0,0,0,0.55);transform:rotate(-1.2deg);transition:transform 0.25s ease}',
                'body.theme-polaroid_studio .card:nth-child(even){transform:rotate(1.4deg)}',
                'body.theme-polaroid_studio .card.focus{transform:rotate(0deg) scale(1.06)!important;z-index:6}',
                'body.theme-polaroid_studio .card__title{color:#211a14!important;text-align:center;margin-top:0.45em;font-weight:700}',
                'body.theme-polaroid_studio .head,body.theme-polaroid_studio .menu{background:rgba(36,26,18,0.9)!important;border-bottom:2px solid #ff7043!important}'
            ]
        },

        manga_ink: {
            name: '🇯🇵 Manga / Comic Ink',
            cat: 'art',
            desc: 'Чёрная тушь, скринтон-точки, скошенные панели комиксов и взрывной фокус',
            sound: 'page_turn',
            fx: 'none',
            api: 'none',
            vars: { accent: '#ff2e2e', accent2: '#111111', bg: '#f5f3ea', panel: '#ffffff', cardBg: '#ffffff', text: '#111111', radius: '0px', ring: '0.28em', glow: '6px 6px 0 #111111', title: 'none', font: 'Impact, "Arial Black", sans-serif' },
            h: { shape: 'comic', menu: 'right', head: 'winbar', btns: 'grid', badges: 'top-left' },
            v: { shape: 'poster', menu: 'top', head: 'reversed', btns: 'column', badges: 'side-strip' },
            css: [
                'body.theme-manga_ink,body.theme-manga_ink .activity__body{color:#111111!important}',
                'body.theme-manga_ink .background{background:' + PATTERNS.halftone + '!important}',
                'body.theme-manga_ink .head,body.theme-manga_ink .menu,body.theme-manga_ink .modal__content,body.theme-manga_ink .settings__content{background:#fff!important;color:#111!important;border:3px solid #111!important;box-shadow:5px 5px 0 #111!important}',
                'body.theme-manga_ink .card__title,body.theme-manga_ink .items-line__title,body.theme-manga_ink .menu__item,body.theme-manga_ink .head__title,body.theme-manga_ink .head__time{color:#111!important}',
                'body.theme-manga_ink .card__view{border:3px solid #111;box-shadow:4px 4px 0 #111}',
                'body.theme-manga_ink .card__img{filter:grayscale(0.85) contrast(1.35)}',
                'body.theme-manga_ink .card.focus .card__img{filter:none}'
            ]
        },

        art_deco_gatsby: {
            name: '✨ Art Deco 1925',
            cat: 'art',
            desc: 'Золотой век Гэтсби: веерный орнамент, изумрудно-чёрный фон и арочные рамки',
            sound: 'orchestra',
            fx: 'none',
            api: 'none',
            asset: 'art_deco_gatsby.jpg',
            vars: { accent: '#e5c158', accent2: '#1d4d3e', bg: '#09120f', panel: '#10201a', cardBg: '#0c1814', text: '#f6e7b8', radius: '1.6em 1.6em 0.15em 0.15em', ring: '0.22em', glow: '0 0 1.4em rgba(229,193,88,0.55)', title: '0 2px 6px #000', font: 'Georgia, "Times New Roman", serif' },
            h: { shape: 'arch', menu: 'top', head: 'centered', btns: 'pill', badges: 'bottom-bar' },
            v: { shape: 'tarot', menu: 'bottom', head: 'classic', btns: 'column', badges: 'minimal' },
            css: [
                'body.theme-art_deco_gatsby .head,body.theme-art_deco_gatsby .menu,body.theme-art_deco_gatsby .modal__content{background:rgba(10,20,16,0.92)!important;border:2px solid #e5c158!important;outline:1px solid rgba(229,193,88,0.35);outline-offset:4px}',
                'body.theme-art_deco_gatsby .card__view{border:2px solid #d4af37;box-shadow:inset 0 0 0 3px #0b1612}',
                'body.theme-art_deco_gatsby .items-line__title{color:#e5c158;text-align:center;letter-spacing:0.22em;text-transform:uppercase}'
            ]
        },

        ukiyoe_wave: {
            name: '🌊 Ukiyo-e Woodblock',
            cat: 'art',
            desc: 'Японская гравюра на бумаге васи: индиго, алая печать ханко и звук бамбука',
            sound: 'bamboo',
            fx: 'none',
            api: 'none',
            asset: 'ukiyoe_washi.jpg',
            vars: { accent: '#c1292e', accent2: '#1d3557', bg: '#efe4cc', panel: '#e6d8ba', cardBg: '#f6eedb', text: '#1d2735', radius: '0.25em', ring: '0.24em', glow: '0 0.6em 1.6em rgba(29,53,87,0.3)', title: 'none', font: 'Georgia, serif' },
            h: { shape: 'playing', menu: 'right', head: 'reversed', btns: 'row', badges: 'side-strip' },
            v: { shape: 'tarot', menu: 'left', head: 'classic', btns: 'column', badges: 'top-left' },
            css: [
                'body.theme-ukiyoe_wave,body.theme-ukiyoe_wave .activity__body{color:#1d2735!important}',
                'body.theme-ukiyoe_wave .head,body.theme-ukiyoe_wave .menu,body.theme-ukiyoe_wave .modal__content,body.theme-ukiyoe_wave .settings__content{background:rgba(244,235,216,0.94)!important;color:#1d2735!important;border:2px solid #1d3557!important}',
                'body.theme-ukiyoe_wave .card__title,body.theme-ukiyoe_wave .items-line__title,body.theme-ukiyoe_wave .menu__item,body.theme-ukiyoe_wave .head__title,body.theme-ukiyoe_wave .head__time{color:#1d2735!important}',
                'body.theme-ukiyoe_wave .card__view{border:2px solid #1d3557;box-shadow:5px 5px 0 rgba(29,53,87,0.28)}',
                'body.theme-ukiyoe_wave .card__vote{background:#c1292e!important;color:#fff!important;border-radius:0.15em!important}'
            ]
        },

        vintage_newspaper: {
            name: '📰 The Cinema Times',
            cat: 'art',
            desc: 'Утренняя газета: газетная бумага, типографика с засечками, печатная машинка и факты API',
            sound: 'typewriter',
            fx: 'none',
            api: 'facts',
            vars: { accent: '#9e2a2b', accent2: '#1a1815', bg: '#e8dfc8', panel: '#dfd4b8', cardBg: '#f2ead7', text: '#1a1815', radius: '0px', ring: '0.2em', glow: 'none', title: 'none', font: '"Times New Roman", Georgia, serif' },
            h: { shape: 'poster', menu: 'top', head: 'centered', btns: 'grid', badges: 'bottom-bar' },
            v: { shape: 'wide', menu: 'bottom', head: 'classic', btns: 'column', badges: 'top-left' },
            css: [
                'body.theme-vintage_newspaper,body.theme-vintage_newspaper .activity__body{color:#1a1815!important}',
                'body.theme-vintage_newspaper .background{background:' + PATTERNS.newsprint + '!important}',
                'body.theme-vintage_newspaper .head,body.theme-vintage_newspaper .menu,body.theme-vintage_newspaper .modal__content,body.theme-vintage_newspaper .settings__content{background:#e8dfc8!important;color:#1a1815!important;border-top:3px double #1a1815!important;border-bottom:3px double #1a1815!important}',
                'body.theme-vintage_newspaper .card__title,body.theme-vintage_newspaper .items-line__title,body.theme-vintage_newspaper .menu__item,body.theme-vintage_newspaper .head__title,body.theme-vintage_newspaper .head__time{color:#1a1815!important}',
                'body.theme-vintage_newspaper .card__img{filter:grayscale(0.75) sepia(0.25) contrast(1.1)}',
                'body.theme-vintage_newspaper .card.focus .card__img{filter:sepia(0.1)}',
                'body.theme-vintage_newspaper .card__view{border:1px solid #1a1815}'
            ]
        },

        stained_glass: {
            name: '⛪ Gothic Stained Glass',
            cat: 'art',
            desc: 'Соборный витраж: стрельчатые готические арки, свинцовые переплёты и органный аккорд',
            sound: 'organ',
            fx: 'none',
            api: 'none',
            asset: 'stained_glass.jpg',
            vars: { accent: '#ff4d6d', accent2: '#38bdf8', bg: '#0c0814', panel: '#150f24', cardBg: '#110c1c', text: '#f3e8ff', radius: '50% 50% 0.25em 0.25em', ring: '0.26em', glow: '0 0 1.8em rgba(255,77,109,0.65)', title: '0 2px 8px #000', font: 'Georgia, serif' },
            h: { shape: 'gothic', menu: 'left', head: 'centered', btns: 'row', badges: 'minimal' },
            v: { shape: 'arch', menu: 'top', head: 'classic', btns: 'column', badges: 'floating' },
            css: [
                'body.theme-stained_glass .card__view{border:4px solid #09070d;box-shadow:0 0 0 1px rgba(255,255,255,0.18),0 0.8em 2em rgba(0,0,0,0.85)}',
                'body.theme-stained_glass .head,body.theme-stained_glass .menu{background:rgba(16,10,28,0.9)!important;border-bottom:3px solid #9333ea!important}'
            ]
        },

        tarot_arcana: {
            name: '🔮 Arcane Tarot Deck',
            cat: 'art',
            desc: 'Мистическая колода: высокие карты Таро с двойной золотой рамкой и созвездиями',
            sound: 'mystic',
            fx: 'stars',
            api: 'none',
            vars: { accent: '#d4af37', accent2: '#a855f7', bg: '#0f0a19', panel: '#181029', cardBg: '#130c21', text: '#f6e7c1', radius: '0.65em', ring: '0.2em', glow: '0 0 1.6em rgba(212,175,55,0.6)', title: '0 0 8px rgba(212,175,55,0.6)', font: 'Georgia, serif' },
            h: { shape: 'tarot', menu: 'right', head: 'centered', btns: 'pill', badges: 'bottom-bar' },
            v: { shape: 'tarot', menu: 'bottom', head: 'compact', btns: 'column', badges: 'minimal' },
            css: [
                'body.theme-tarot_arcana .background{background:' + PATTERNS.tarot + '!important}',
                'body.theme-tarot_arcana .card{background:#150e24;padding:0.4em;border:2px solid #d4af37;border-radius:0.75em}',
                'body.theme-tarot_arcana .card__view{border:1px solid rgba(212,175,55,0.6)}',
                'body.theme-tarot_arcana .card__title{text-align:center;color:#f6e7c1;text-transform:uppercase;letter-spacing:0.08em;font-size:0.95em}'
            ]
        },

        bauhaus_grid: {
            name: '🟥 Bauhaus 1923',
            cat: 'art',
            desc: 'Немецкий конструктивизм: красный, синий и жёлтый на кремовом без теней и градиентов',
            sound: 'woodblock',
            fx: 'none',
            api: 'none',
            vars: { accent: '#d92b2b', accent2: '#1d4ed8', bg: '#f3ede0', panel: '#ebe3d3', cardBg: '#ffffff', text: '#111111', radius: '0px', ring: '0.32em', glow: 'none', title: 'none', font: '"Futura", "Century Gothic", Arial, sans-serif' },
            h: { shape: 'square', menu: 'left', head: 'reversed', btns: 'grid', badges: 'top-left' },
            v: { shape: 'vinyl', menu: 'top', head: 'classic', btns: 'row', badges: 'bottom-bar' },
            css: [
                'body.theme-bauhaus_grid,body.theme-bauhaus_grid .activity__body{color:#111111!important}',
                'body.theme-bauhaus_grid .background{background:' + PATTERNS.bauhaus + '!important}',
                'body.theme-bauhaus_grid .head{background:#f2b705!important;color:#111!important;border-bottom:4px solid #111!important}',
                'body.theme-bauhaus_grid .menu{background:#1d4ed8!important;border-right:4px solid #111!important}',
                'body.theme-bauhaus_grid .menu__item{color:#fff!important}',
                'body.theme-bauhaus_grid .card__title,body.theme-bauhaus_grid .items-line__title,body.theme-bauhaus_grid .head__title,body.theme-bauhaus_grid .head__time{color:#111!important}',
                'body.theme-bauhaus_grid .card__view{border:3px solid #111;box-shadow:none!important}'
            ]
        },

        watercolor_pastel: {
            name: '🎨 Aquarelle Canvas',
            cat: 'art',
            desc: 'Пастельная акварель на хлопковой бумаге: нежные асимметричные формы и тихий дзен',
            sound: 'zen',
            fx: 'none',
            api: 'none',
            asset: 'watercolor_paper.jpg',
            vars: { accent: '#e07a9b', accent2: '#7fb3d5', bg: '#f9f4ee', panel: '#ffffff', cardBg: '#fdfaf6', text: '#3b3340', radius: '1.8em 0.6em 1.8em 0.6em', ring: '0.22em', glow: '0 0.7em 1.8em rgba(224,122,155,0.3)', title: 'none', font: 'Georgia, serif' },
            h: { shape: 'leaf', menu: 'pill', head: 'compact', btns: 'pill', badges: 'floating' },
            v: { shape: 'bubble', menu: 'bottom', head: 'centered', btns: 'column', badges: 'minimal' },
            css: [
                'body.theme-watercolor_pastel,body.theme-watercolor_pastel .activity__body{color:#3b3340!important}',
                'body.theme-watercolor_pastel .background{background:radial-gradient(circle at 15% 20%,rgba(255,194,209,0.45),transparent 45%),radial-gradient(circle at 85% 25%,rgba(167,219,245,0.45),transparent 45%),radial-gradient(circle at 50% 85%,rgba(186,238,213,0.45),transparent 50%),#faf5ef!important}',
                'body.theme-watercolor_pastel .head,body.theme-watercolor_pastel .menu,body.theme-watercolor_pastel .modal__content,body.theme-watercolor_pastel .settings__content{background:rgba(255,255,255,0.86)!important;color:#3b3340!important;border:1px solid rgba(224,122,155,0.3)!important}',
                'body.theme-watercolor_pastel .card__title,body.theme-watercolor_pastel .items-line__title,body.theme-watercolor_pastel .menu__item,body.theme-watercolor_pastel .head__title,body.theme-watercolor_pastel .head__time{color:#3b3340!important}',
                'body.theme-watercolor_pastel .card__view{box-shadow:0 0.8em 1.8em rgba(120,90,110,0.16)}'
            ]
        },

        chalkboard_cafe: {
            name: '🖍 Bistro Chalkboard',
            cat: 'art',
            desc: 'Грифельная доска кафе: меловые пунктирные рамки, тёплое меню и скрип мелка',
            sound: 'chalk',
            fx: 'none',
            api: 'facts',
            vars: { accent: '#ffe082', accent2: '#ff8a80', bg: '#1b241f', panel: '#222d27', cardBg: '#1d2721', text: '#f4f1e6', radius: '0.6em', ring: '0.2em', glow: '0 0 1em rgba(255,224,130,0.35)', title: '1px 1px 0 rgba(0,0,0,0.7)', font: '"Comic Sans MS", cursive, sans-serif' },
            h: { shape: 'poster', menu: 'left', head: 'centered', btns: 'row', badges: 'bottom-bar' },
            v: { shape: 'polaroid', menu: 'bottom', head: 'classic', btns: 'column', badges: 'top-left' },
            css: [
                'body.theme-chalkboard_cafe .background{background:' + PATTERNS.chalk + '!important}',
                'body.theme-chalkboard_cafe .card__view{border:2px dashed rgba(255,255,255,0.55);padding:0.25em;background:rgba(255,255,255,0.03)}',
                'body.theme-chalkboard_cafe .head,body.theme-chalkboard_cafe .menu{background:rgba(27,36,31,0.92)!important;border-bottom:2px dashed rgba(255,224,130,0.5)!important}'
            ]
        },

        /* ── 43–50: КИНО, НУАР, ПРИРОДА И АТМОСФЕРА ── */
        cinema_ticket: {
            name: '🎟 Premiere Ticket Stub',
            cat: 'cinema',
            desc: 'Бордовый бархат и золотые лампочки шатра: карточки в форме перфорированных билетов',
            sound: 'projector',
            fx: 'none',
            api: 'tvmaze',
            vars: { accent: '#f5c518', accent2: '#e11d48', bg: '#1f060d', panel: '#300a15', cardBg: '#270811', text: '#fff5d6', radius: '0.5em', ring: '0.24em', glow: '0 0 1.4em rgba(245,197,24,0.55)', title: '0 2px 6px #000', font: 'Georgia, serif' },
            h: { shape: 'ticket', menu: 'top', head: 'centered', btns: 'pill', badges: 'side-strip' },
            v: { shape: 'ticket', menu: 'bottom', head: 'winbar', btns: 'column', badges: 'bottom-bar' },
            css: [
                'body.theme-cinema_ticket .background{background:radial-gradient(circle at 50% 0%,#4a0d1e 0%,#18040a 70%)!important}',
                'body.theme-cinema_ticket .head{border-bottom:3px dotted #f5c518!important;border-top:3px dotted #f5c518!important}',
                'body.theme-cinema_ticket .card__view{border:2px dashed rgba(245,197,24,0.65);box-shadow:0 0.8em 1.8em rgba(0,0,0,0.65)}'
            ]
        },

        crimson_noir: {
            name: '🕶 Sin City Crimson',
            cat: 'cinema',
            desc: 'Агрессивный нуар: чёрно-белый контраст, где кричит только алый красный — цвет возвращается в фокусе',
            sound: 'noir',
            fx: 'rain',
            api: 'none',
            vars: { accent: '#e60026', accent2: '#ffffff', bg: '#050505', panel: '#111111', cardBg: '#0a0a0a', text: '#ffffff', radius: '0.2em', ring: '0.26em', glow: '0 0 1.6em rgba(230,0,38,0.75)', title: '0 2px 10px #000', font: 'Impact, Arial, sans-serif' },
            h: { shape: 'poster', menu: 'right', head: 'reversed', btns: 'reverse', badges: 'top-left' },
            v: { shape: 'wide', menu: 'left', head: 'bottom', btns: 'column', badges: 'minimal' },
            css: [
                'body.theme-crimson_noir .card__img{filter:grayscale(1) contrast(1.45) brightness(0.82)}',
                'body.theme-crimson_noir .card.focus .card__img,body.theme-crimson_noir .card.hover .card__img{filter:contrast(1.1)}',
                'body.theme-crimson_noir .card__vote{background:#e60026!important;color:#fff!important}',
                'body.theme-crimson_noir .items-line__title{text-transform:uppercase;letter-spacing:0.14em;border-left:5px solid #e60026;padding-left:0.5em}'
            ]
        },

        tokyo_rain: {
            name: '🌧 Tokyo Midnight Rain',
            cat: 'cinema',
            desc: 'Ночной дождь в Сибуе: влажные отражения боке, неоновый дождь и живая погода Open-Meteo',
            sound: 'rain',
            fx: 'rain',
            api: 'weather',
            asset: 'cyber_rain.jpg',
            vars: { accent: '#38bdf8', accent2: '#f472b6', bg: '#080c14', panel: 'rgba(14,22,36,0.82)', cardBg: '#0d1524', text: '#e0f2fe', radius: '0.9em', ring: '0.22em', glow: '0 0 1.5em rgba(56,189,248,0.55)', title: '0 2px 8px rgba(0,0,0,0.9)', font: 'system-ui, sans-serif' },
            h: { shape: 'wide', menu: 'left', head: 'classic', btns: 'row', badges: 'floating' },
            v: { shape: 'poster', menu: 'bottom', head: 'compact', btns: 'column', badges: 'bottom-bar' },
            css: [
                'body.theme-tokyo_rain .card__view{box-shadow:0 0.9em 2em rgba(0,0,0,0.7),inset 0 1px 0 rgba(255,255,255,0.28)}',
                'body.theme-tokyo_rain .head,body.theme-tokyo_rain .menu{border-color:rgba(244,114,182,0.3)!important}'
            ]
        },

        solarpunk_garden: {
            name: '🌿 Solarpunk Greenhouse',
            cat: 'cinema',
            desc: 'Оранжерея будущего: изумруд, медовое солнце, карточки в форме листа и дневная погода',
            sound: 'nature',
            fx: 'none',
            api: 'weather',
            asset: 'solarpunk_leaves.jpg',
            vars: { accent: '#52e596', accent2: '#ffd166', bg: '#0f1f17', panel: '#182f23', cardBg: '#14281d', text: '#e9fff1', radius: '1.8em 0.35em 1.8em 0.35em', ring: '0.22em', glow: '0 0 1.4em rgba(82,229,150,0.45)', title: '0 2px 6px rgba(0,0,0,0.75)', font: 'Trebuchet MS, sans-serif' },
            h: { shape: 'leaf', menu: 'pill', head: 'centered', btns: 'pill', badges: 'floating' },
            v: { shape: 'leaf', menu: 'bottom', head: 'compact', btns: 'column', badges: 'bottom-bar' },
            css: [
                'body.theme-solarpunk_garden .background{background:radial-gradient(circle at 25% 15%,rgba(255,209,102,0.18),transparent 45%),radial-gradient(circle at 80% 80%,rgba(82,229,150,0.18),transparent 50%),#0e1d15!important}',
                'body.theme-solarpunk_garden .card__view{border:2px solid rgba(82,229,150,0.38)}',
                'body.theme-solarpunk_garden .head,body.theme-solarpunk_garden .menu{background:rgba(20,40,29,0.88)!important;border:1px solid rgba(255,209,102,0.35)!important}'
            ]
        },

        deep_abyss: {
            name: '🌊 Abyssal Submarine',
            cat: 'cinema',
            desc: 'Глубоководный батискаф: круглые иллюминаторы-винил, бирюзовый сонар и гидроакустика',
            sound: 'sonar',
            fx: 'sonar',
            api: 'none',
            vars: { accent: '#00f5d4', accent2: '#00bbf9', bg: '#030c17', panel: '#06182b', cardBg: '#041221', text: '#cafbf4', radius: '50%', ring: '0.26em', glow: '0 0 1.8em rgba(0,245,212,0.55)', title: '0 2px 8px #000', font: 'Consolas, monospace' },
            h: { shape: 'vinyl', menu: 'left', head: 'compact', btns: 'pill', badges: 'bottom-bar' },
            v: { shape: 'vinyl', menu: 'bottom', head: 'reversed', btns: 'column', badges: 'minimal' },
            css: [
                'body.theme-deep_abyss .background{background:' + PATTERNS.sonar + '!important}',
                'body.theme-deep_abyss .card__view{border:5px solid #0e2c47;box-shadow:inset 0 0 1.4em rgba(0,0,0,0.85),0 0.6em 1.4em rgba(0,0,0,0.7)}',
                'body.theme-deep_abyss .card__title{text-align:center}'
            ]
        },

        casino_vegas: {
            name: '♠️ Velvet Casino Royale',
            cat: 'cinema',
            desc: 'Изумрудное сукно Монте-Карло: игральные карты, золотые фишки и огни Лас-Вегаса',
            sound: 'casino',
            fx: 'none',
            api: 'crypto',
            vars: { accent: '#ffd700', accent2: '#e11d48', bg: '#082618', panel: '#0d3824', cardBg: '#f9f6ee', text: '#fff8db', radius: '0.7em', ring: '0.24em', glow: '0 0 1.6em rgba(255,215,0,0.6)', title: '0 2px 6px #000', font: 'Georgia, serif' },
            h: { shape: 'playing', menu: 'top', head: 'centered', btns: 'row', badges: 'top-left' },
            v: { shape: 'playing', menu: 'bottom', head: 'winbar', btns: 'grid', badges: 'floating' },
            css: [
                'body.theme-casino_vegas .background{background:' + PATTERNS.felt + '!important}',
                'body.theme-casino_vegas .card{background:#faf6eb;padding:0.45em;border-radius:0.8em;box-shadow:0 0.8em 1.8em rgba(0,0,0,0.6)}',
                'body.theme-casino_vegas .card__title{color:#18181b!important;text-align:center;font-weight:700;text-shadow:none!important}',
                'body.theme-casino_vegas .card__vote{background:#e11d48!important;color:#fff!important;border-radius:50%!important;border:2px dashed #ffd700!important}'
            ]
        },

        lava_magma: {
            name: '🌋 Obsidian Magma',
            cat: 'cinema',
            desc: 'Расколотый вулканический обсидиан: раскалённые магмовые жилы и восходящие искры',
            sound: 'ember',
            fx: 'embers',
            api: 'none',
            asset: 'lava_obsidian.jpg',
            vars: { accent: '#ff5500', accent2: '#ffb700', bg: '#0e0706', panel: '#1b0d0a', cardBg: '#140907', text: '#ffe2cc', radius: '0.45em', ring: '0.26em', glow: '0 0 1.8em rgba(255,85,0,0.8)', title: '0 0 10px rgba(255,100,0,0.8)', font: 'Arial, sans-serif' },
            h: { shape: 'octagon', menu: 'right', head: 'classic', btns: 'reverse', badges: 'side-strip' },
            v: { shape: 'poster', menu: 'bottom', head: 'reversed', btns: 'column', badges: 'top-left' },
            css: [
                'body.theme-lava_magma .background{background:radial-gradient(circle at 50% 95%,rgba(255,85,0,0.35),transparent 55%),radial-gradient(circle at 15% 25%,rgba(180,30,0,0.25),transparent 45%),#0c0605!important}',
                'body.theme-lava_magma .card__view{border:2px solid rgba(255,85,0,0.55);box-shadow:0 0 1.2em rgba(255,60,0,0.3)}',
                'body.theme-lava_magma .head,body.theme-lava_magma .menu{border-color:#ff5500!important;background:rgba(20,8,6,0.92)!important}'
            ]
        },

        nordic_aurora: {
            name: '❄️ Nordic Frost & Aurora',
            cat: 'cinema',
            desc: 'Ледяное стекло Скандинавии: северное сияние, падающий снег и температура из Open-Meteo',
            sound: 'ice',
            fx: 'snow',
            api: 'weather',
            vars: { accent: '#7af0ff', accent2: '#a78bfa', bg: '#09131e', panel: 'rgba(18,34,52,0.82)', cardBg: '#102032', text: '#e6f9ff', radius: '1.1em', ring: '0.22em', glow: '0 0 1.7em rgba(122,240,255,0.65)', title: '0 2px 8px rgba(0,0,0,0.8)', font: '"Segoe UI", sans-serif' },
            h: { shape: 'poster', menu: 'left', head: 'compact', btns: 'pill', badges: 'floating' },
            v: { shape: 'square', menu: 'top', head: 'centered', btns: 'column', badges: 'bottom-bar' },
            css: [
                'body.theme-nordic_aurora .background{background:linear-gradient(155deg,#071626 0%,#0f293a 45%,#1c1836 100%)!important}',
                'body.theme-nordic_aurora .head{border-bottom:2px solid transparent;background:linear-gradient(90deg,rgba(122,240,255,0.22),rgba(167,139,250,0.22))!important}',
                'body.theme-nordic_aurora .card__view{border:1px solid rgba(200,245,255,0.35);box-shadow:inset 0 0 1em rgba(122,240,255,0.12),0 0.8em 1.8em rgba(0,0,0,0.5)}',
                'body.theme-nordic_aurora .items-line__title{background:linear-gradient(90deg,#7af0ff,#a78bfa);-webkit-background-clip:text;background-clip:text;color:transparent}'
            ]
        }
    };

    var ORDER = [
        /* Retro & Winamp (10) */
        'winamp_classic', 'winamp_gold', 'winamp_alien', 'cassette_walkman', 'vhs_club',
        'gameboy_dmg', 'crt_trinitron', 'ipod_2004', 'pipboy_3000', 'synth_mpc',
        /* Apps (12) */
        'app_netflix', 'app_spotify', 'app_youtube', 'app_steam', 'app_ps5', 'app_switch',
        'app_macos_aqua', 'app_win98', 'app_discord', 'app_telegram', 'app_appletv', 'app_tiktok',
        /* Cyber & Sci-Fi (10) */
        'cyber_netrunner', 'matrix_terminal', 'nasa_mission', 'lcars_trek', 'steampunk_brass',
        'dune_arrakis', 'blueprint_cad', 'synthwave_84', 'portal_aperture', 'hologram_hud',
        /* Art & Paper (10) */
        'polaroid_studio', 'manga_ink', 'art_deco_gatsby', 'ukiyoe_wave', 'vintage_newspaper',
        'stained_glass', 'tarot_arcana', 'bauhaus_grid', 'watercolor_pastel', 'chalkboard_cafe',
        /* Cinema & Nature (8) */
        'cinema_ticket', 'crimson_noir', 'tokyo_rain', 'solarpunk_garden', 'deep_abyss',
        'casino_vegas', 'lava_magma', 'nordic_aurora'
    ];

    // =========================================================================
    // ЗВУКОВОЙ ДВИЖОК WEBAUDIO (процедурный синтезатор под скины)
    // =========================================================================
    var SoundEngine = (function () {
        var ctx = null;
        var lastFocusAt = 0;

        var PROFILES = {
            winamp:        { type: 'square',   f1: 660,  f2: 880,  sel: [523, 659, 784], back: 330, dur: 0.045 },
            winamp_chrome: { type: 'triangle', f1: 740,  f2: 1110, sel: [587, 880, 1174], back: 370, dur: 0.05 },
            alien:         { type: 'sine',     f1: 280,  f2: 520,  sel: [220, 330, 660], back: 160, dur: 0.07 },
            cassette:      { type: 'triangle', f1: 180,  f2: 120,  sel: [240, 320], back: 140, dur: 0.05, noise: true },
            vhs:           { type: 'sawtooth', f1: 140,  f2: 220,  sel: [190, 290], back: 110, dur: 0.055, noise: true },
            chiptune8bit:  { type: 'square',   f1: 988,  f2: 1319, sel: [659, 988, 1319], back: 392, dur: 0.04 },
            crt:           { type: 'sine',     f1: 420,  f2: 440,  sel: [520, 260], back: 180, dur: 0.05, noise: true },
            clickwheel:    { type: 'sine',     f1: 1400, f2: 900,  sel: [1100, 1450], back: 650, dur: 0.022 },
            pipboy:        { type: 'square',   f1: 1150, f2: 820,  sel: [920, 1240], back: 460, dur: 0.032, noise: true },
            drumpad:       { type: 'sine',     f1: 160,  f2: 75,   sel: [220, 110, 440], back: 110, dur: 0.065 },
            netflix:       { type: 'sine',     f1: 220,  f2: 330,  sel: [220, 293, 440], back: 196, dur: 0.075 },
            softpop:       { type: 'sine',     f1: 520,  f2: 680,  sel: [523, 659], back: 392, dur: 0.04 },
            click_crisp:   { type: 'triangle', f1: 920,  f2: 720,  sel: [784, 1046], back: 480, dur: 0.028 },
            steam:         { type: 'sine',     f1: 440,  f2: 554,  sel: [440, 554, 659], back: 330, dur: 0.05 },
            ps5:           { type: 'sine',     f1: 587,  f2: 880,  sel: [587, 740, 1174], back: 440, dur: 0.08 },
            'switch':      { type: 'triangle', f1: 1200, f2: 1600, sel: [880, 1320], back: 520, dur: 0.03 },
            macos:         { type: 'sine',     f1: 720,  f2: 960,  sel: [660, 880], back: 480, dur: 0.045 },
            win98:         { type: 'triangle', f1: 500,  f2: 650,  sel: [523, 659, 784, 1046], back: 349, dur: 0.05 },
            discord:       { type: 'sine',     f1: 493,  f2: 659,  sel: [523, 784], back: 392, dur: 0.045 },
            telegram:      { type: 'sine',     f1: 698,  f2: 932,  sel: [698, 1046], back: 523, dur: 0.038 },
            zen:           { type: 'sine',     f1: 528,  f2: 792,  sel: [528, 660, 792], back: 396, dur: 0.09 },
            pop_snap:      { type: 'triangle', f1: 840,  f2: 1260, sel: [700, 1100], back: 420, dur: 0.03 },
            cyber:         { type: 'sawtooth', f1: 880,  f2: 1480, sel: [660, 990, 1320], back: 280, dur: 0.045 },
            terminal:      { type: 'square',   f1: 1320, f2: 1050, sel: [880, 1320], back: 440, dur: 0.025 },
            telemetry:     { type: 'sine',     f1: 2475, f2: 2524, sel: [1800, 2475], back: 1200, dur: 0.04 },
            lcars:         { type: 'sine',     f1: 980,  f2: 1280, sel: [880, 1180, 1480], back: 540, dur: 0.05 },
            clockwork:     { type: 'triangle', f1: 1600, f2: 1100, sel: [1200, 1800], back: 750, dur: 0.022, noise: true },
            desert:        { type: 'sine',     f1: 293,  f2: 349,  sel: [293, 440], back: 220, dur: 0.09 },
            drafting:      { type: 'triangle', f1: 1050, f2: 1050, sel: [900, 1200], back: 600, dur: 0.025 },
            synthwave:     { type: 'sawtooth', f1: 330,  f2: 495,  sel: [330, 440, 660], back: 220, dur: 0.065 },
            portal:        { type: 'sine',     f1: 620,  f2: 940,  sel: [523, 784, 1046], back: 370, dur: 0.055 },
            shutter:       { type: 'triangle', f1: 1500, f2: 400,  sel: [1400, 600], back: 500, dur: 0.03, noise: true },
            page_turn:     { type: 'sine',     f1: 360,  f2: 520,  sel: [440, 660], back: 310, dur: 0.04, noise: true },
            orchestra:     { type: 'triangle', f1: 440,  f2: 554,  sel: [440, 554, 659, 880], back: 330, dur: 0.09 },
            bamboo:        { type: 'sine',     f1: 480,  f2: 640,  sel: [587, 880], back: 392, dur: 0.065 },
            typewriter:    { type: 'square',   f1: 1450, f2: 620,  sel: [1100, 1500], back: 520, dur: 0.022, noise: true },
            organ:         { type: 'sawtooth', f1: 220,  f2: 277,  sel: [220, 277, 330, 440], back: 165, dur: 0.11 },
            mystic:        { type: 'sine',     f1: 698,  f2: 1046, sel: [523, 784, 1174], back: 392, dur: 0.095 },
            woodblock:     { type: 'sine',     f1: 760,  f2: 760,  sel: [760, 1020], back: 510, dur: 0.035 },
            chalk:         { type: 'triangle', f1: 920,  f2: 780,  sel: [740, 960], back: 520, dur: 0.03, noise: true },
            projector:     { type: 'square',   f1: 260,  f2: 180,  sel: [330, 440], back: 200, dur: 0.04, noise: true },
            noir:          { type: 'sine',     f1: 261,  f2: 311,  sel: [261, 311, 392], back: 196, dur: 0.1 },
            rain:          { type: 'sine',     f1: 640,  f2: 860,  sel: [587, 880], back: 440, dur: 0.075, noise: true },
            nature:        { type: 'sine',     f1: 587,  f2: 880,  sel: [523, 659, 784], back: 392, dur: 0.085 },
            sonar:         { type: 'sine',     f1: 1180, f2: 1180, sel: [1180, 1570], back: 780, dur: 0.11 },
            casino:        { type: 'triangle', f1: 1850, f2: 2200, sel: [1500, 2000, 2500], back: 950, dur: 0.028 },
            ember:         { type: 'sawtooth', f1: 190,  f2: 260,  sel: [220, 330], back: 145, dur: 0.07, noise: true },
            ice:           { type: 'sine',     f1: 1568, f2: 2093, sel: [1319, 1760, 2093], back: 988, dur: 0.08 }
        };

        function getCtx() {
            if (ctx) {
                if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
                    try { ctx.resume(); } catch (e) {}
                }
                return ctx;
            }
            var AC = window.AudioContext || window.webkitAudioContext;
            if (!AC) return null;
            try { ctx = new AC(); } catch (e2) { return null; }
            return ctx;
        }

        function isEnabled() {
            return readFlag('radical_theme_sound', true);
        }

        function getVolume() {
            var v = storageField('radical_theme_sound_vol', 'medium');
            if (v === 'low') return 0.06;
            if (v === 'high') return 0.22;
            return 0.12;
        }

        function tone(freqStart, freqEnd, type, dur, vol, delay) {
            var c = getCtx();
            if (!c) return;
            try {
                var t0 = c.currentTime + (delay || 0);
                var osc = c.createOscillator();
                var gain = c.createGain();
                osc.type = type || 'sine';
                osc.frequency.setValueAtTime(Math.max(40, freqStart), t0);
                if (freqEnd && freqEnd !== freqStart) {
                    osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), t0 + dur);
                }
                gain.gain.setValueAtTime(0.0001, t0);
                gain.gain.linearRampToValueAtTime(vol, t0 + 0.006);
                gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
                osc.connect(gain);
                gain.connect(c.destination);
                osc.start(t0);
                osc.stop(t0 + dur + 0.01);
            } catch (e) {}
        }

        function noiseTick(vol, dur) {
            var c = getCtx();
            if (!c) return;
            try {
                var len = Math.max(64, Math.floor(c.sampleRate * Math.min(0.04, dur)));
                var buf = c.createBuffer(1, len, c.sampleRate);
                var data = buf.getChannelData(0);
                for (var i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
                var src = c.createBufferSource();
                var gain = c.createGain();
                src.buffer = buf;
                gain.gain.setValueAtTime(vol * 0.45, c.currentTime);
                src.connect(gain);
                gain.connect(c.destination);
                src.start();
            } catch (e) {}
        }

        function play(kind, themeId) {
            if (!isEnabled()) return;
            var t = THEMES[themeId || getSavedTheme()] || THEMES.winamp_classic;
            var p = PROFILES[t.sound] || PROFILES.winamp;
            var vol = getVolume();

            if (kind === 'focus') {
                var now = Date.now();
                if (now - lastFocusAt < 45) return;
                lastFocusAt = now;
                tone(p.f1, p.f2, p.type, p.dur, vol * 0.6, 0);
                if (p.noise) noiseTick(vol * 0.5, p.dur);
            } else if (kind === 'select') {
                tone(p.f2, p.f2 * 1.25, p.type, p.dur * 1.4, vol, 0);
                if (p.noise) noiseTick(vol * 0.7, p.dur);
            } else if (kind === 'back') {
                tone(p.f1, p.back, p.type, p.dur * 1.4, vol * 0.8, 0);
            } else if (kind === 'switch') {
                var notes = p.sel || [440, 554, 659];
                for (var i = 0; i < notes.length; i++) {
                    tone(notes[i], notes[i], p.type, p.dur * 1.7, vol * 0.85, i * 0.055);
                }
            }
        }

        function unlock() {
            getCtx();
        }

        return { play: play, unlock: unlock };
    })();

    // =========================================================================
    // ЖИВЫЕ ВИДЖЕТЫ ОТКРЫТЫХ API + HUD-ПАНЕЛЬ
    // =========================================================================
    var ApiHudEngine = (function () {
        var cache = {};
        var TTL = 10 * 60 * 1000;
        var hudEl = null;
        var eqTimer = null;
        var activeThemeId = null;

        var FALLBACKS = {
            radio:   '📻 RADIO: SomaFM Groove Salad · 128 kbps',
            tvmaze:  '📺 ON AIR: Evening Cinema Block · HD',
            weather: '🌤 METEO: +18°C · Clear Sky · Wind 3.2 m/s',
            hn:      '⚡ NETFEED: Show HN: Retro Winamp UI Engine v3',
            ghzen:   '💻 ZEN: Keep it logically awesome.',
            iss:     '🛰 ISS ORBIT: 51.6°N 38.9°E · 420 km · 27,580 km/h',
            facts:   '🗞 FACT: First public cinema screening took place in 1895.',
            space:   '🚀 SPACE: Deep Space Network Telemetry Nominal',
            crypto:  '♠️ TICKER: BTC $96,420 · GOLD $2,640 · TABLES OPEN'
        };

        function httpGetJson(url, cb) {
            if (typeof fetch === 'function') {
                var done = false;
                var timer = setTimeout(function () {
                    if (!done) { done = true; cb(null); }
                }, 5000);

                fetch(url, { mode: 'cors' }).then(function (r) {
                    if (!r.ok) throw new Error('HTTP ' + r.status);
                    return r.json();
                }).then(function (data) {
                    clearTimeout(timer);
                    if (!done) { done = true; cb(data); }
                }).catch(function () {
                    clearTimeout(timer);
                    if (!done) { done = true; cb(null); }
                });
                return;
            }

            try {
                var xhr = new XMLHttpRequest();
                xhr.open('GET', url, true);
                xhr.timeout = 5000;
                xhr.onreadystatechange = function () {
                    if (xhr.readyState === 4) {
                        if (xhr.status >= 200 && xhr.status < 300) {
                            try { cb(JSON.parse(xhr.responseText)); } catch (e) { cb(null); }
                        } else cb(null);
                    }
                };
                xhr.onerror = function () { cb(null); };
                xhr.send();
            } catch (e2) { cb(null); }
        }

        function fetchApiText(kind, cb) {
            var now = Date.now();
            if (cache[kind] && (now - cache[kind].t) < TTL) {
                return cb(cache[kind].text);
            }

            var save = function (txt) {
                var out = txt || FALLBACKS[kind] || '';
                cache[kind] = { t: Date.now(), text: out };
                cb(out);
            };

            if (kind === 'weather') {
                httpGetJson('https://api.open-meteo.com/v1/forecast?latitude=55.75&longitude=37.62&current_weather=true', function (d) {
                    if (d && d.current_weather) {
                        var cw = d.current_weather;
                        return save('🌤 ' + cw.temperature + '°C · WIND ' + cw.windspeed + ' km/h');
                    }
                    save(null);
                });
            } else if (kind === 'iss') {
                httpGetJson('https://api.wheretheiss.at/v1/satellites/25544', function (d) {
                    if (d && typeof d.latitude === 'number') {
                        return save('🛰 ISS ' + d.latitude.toFixed(1) + '°, ' + d.longitude.toFixed(1) + '° · ' + Math.round(d.altitude) + ' km · ' + Math.round(d.velocity) + ' km/h');
                    }
                    save(null);
                });
            } else if (kind === 'space') {
                httpGetJson('https://api.spaceflightnewsapi.net/v4/articles/?limit=1', function (d) {
                    if (d && d.results && d.results[0] && d.results[0].title) {
                        return save('🚀 ' + String(d.results[0].title).slice(0, 62));
                    }
                    save(null);
                });
            } else if (kind === 'hn') {
                httpGetJson('https://hacker-news.firebaseio.com/v0/topstories.json', function (ids) {
                    if (ids && ids.length) {
                        httpGetJson('https://hacker-news.firebaseio.com/v0/item/' + ids[0] + '.json', function (item) {
                            if (item && item.title) return save('⚡ HN: ' + String(item.title).slice(0, 60));
                            save(null);
                        });
                    } else save(null);
                });
            } else if (kind === 'ghzen') {
                if (typeof fetch === 'function') {
                    fetch('https://api.github.com/zen').then(function (r) { return r.ok ? r.text() : ''; }).then(function (txt) {
                        save(txt ? ('💻 ' + txt.slice(0, 60)) : null);
                    }).catch(function () { save(null); });
                } else save(null);
            } else if (kind === 'facts') {
                httpGetJson('https://uselessfacts.jsph.pl/api/v2/facts/random?language=en', function (d) {
                    if (d && d.text) return save('🗞 ' + String(d.text).slice(0, 68));
                    save(null);
                });
            } else if (kind === 'radio') {
                httpGetJson('https://de1.api.radio-browser.info/json/stations/topvote/1', function (d) {
                    if (d && d[0] && d[0].name) return save('📻 LIVE: ' + String(d[0].name).slice(0, 38) + (d[0].bitrate ? (' · ' + d[0].bitrate + 'k') : ''));
                    save(null);
                });
            } else if (kind === 'tvmaze') {
                httpGetJson('https://api.tvmaze.com/schedule?country=US', function (d) {
                    if (d && d.length && d[0].show && d[0].show.name) {
                        return save('📺 ON AIR: ' + String(d[0].show.name).slice(0, 40) + (d[0].airtime ? (' (' + d[0].airtime + ')') : ''));
                    }
                    save(null);
                });
            } else if (kind === 'crypto') {
                httpGetJson('https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum&vs_currencies=usd', function (d) {
                    if (d && d.bitcoin && d.bitcoin.usd) {
                        return save('♠️ BTC $' + d.bitcoin.usd + (d.ethereum ? (' · ETH $' + d.ethereum.usd) : ''));
                    }
                    save(null);
                });
            } else {
                save(null);
            }
        }

        function ensureHud() {
            if (hudEl && hudEl.parentNode) return hudEl;
            if (!document.body) return null;
            hudEl = document.createElement('div');
            hudEl.id = 'rt-hud-bar';
            hudEl.className = 'rt-hud-bar';

            var eqSpan = document.createElement('span');
            eqSpan.className = 'rt-hud__eq';
            eqSpan.setAttribute('aria-hidden', 'true');
            for (var b = 0; b < 6; b++) eqSpan.appendChild(document.createElement('i'));

            var badgeSpan = document.createElement('span');
            badgeSpan.className = 'rt-hud__badge';

            var textSpan = document.createElement('span');
            textSpan.className = 'rt-hud__text';

            hudEl.appendChild(eqSpan);
            hudEl.appendChild(badgeSpan);
            hudEl.appendChild(textSpan);
            document.body.appendChild(hudEl);
            return hudEl;
        }

        function stopEq() {
            if (eqTimer) { clearInterval(eqTimer); eqTimer = null; }
        }

        function startEq(el) {
            stopEq();
            if (isWeakDevice() || !readFlag('radical_theme_anim', true)) return;
            var bars = el.querySelectorAll('.rt-hud__eq i');
            if (!bars.length) return;
            eqTimer = setInterval(function () {
                for (var i = 0; i < bars.length; i++) {
                    bars[i].style.height = (20 + Math.floor(Math.random() * 80)) + '%';
                }
            }, 180);
        }

        function update(themeId, orient) {
            activeThemeId = themeId;
            var t = THEMES[themeId];
            if (!t) return;

            var useApi = readFlag('radical_theme_api', true);
            var hasEq = t.fx === 'eq';
            var hasApi = useApi && t.api && t.api !== 'none';

            if (!hasEq && !hasApi) {
                stopEq();
                if (hudEl) hudEl.style.display = 'none';
                return;
            }

            var el = ensureHud();
            if (!el) return;
            el.style.display = 'flex';
            el.setAttribute('data-orient', orient || 'h');

            var eqNode = el.querySelector('.rt-hud__eq');
            var badgeNode = el.querySelector('.rt-hud__badge');
            var textNode = el.querySelector('.rt-hud__text');

            if (eqNode) eqNode.style.display = hasEq ? 'inline-flex' : 'none';
            if (hasEq) startEq(el);
            else stopEq();

            if (badgeNode) badgeNode.textContent = (orient === 'v' ? '📱 V' : '🖥 H') + ' · ' + t.name.split(' ')[0];

            if (hasApi) {
                if (textNode) textNode.textContent = FALLBACKS[t.api] || '';
                fetchApiText(t.api, function (txt) {
                    if (activeThemeId !== themeId) return;
                    if (textNode) textNode.textContent = txt;
                });
            } else if (textNode) {
                textNode.textContent = t.name;
            }
        }

        return { update: update, stop: stopEq };
    })();

    // =========================================================================
    // ЛЁГКИЙ CANVAS FX-СЛОЙ (Matrix / Stars / Rain / Embers / Snow / Sonar)
    // =========================================================================
    var CanvasFX = (function () {
        var canvas = null;
        var ctx = null;
        var timer = null;
        var mode = 'none';
        var state = [];

        function ensureCanvas() {
            if (canvas && canvas.parentNode) return canvas;
            if (!document.body) return null;
            canvas = document.createElement('canvas');
            canvas.id = 'rt-fx-canvas';
            canvas.style.cssText = 'position:fixed;left:0;top:0;width:100%;height:100%;pointer-events:none;z-index:1;opacity:0.35;';
            document.body.insertBefore(canvas, document.body.firstChild);
            ctx = canvas.getContext('2d');
            resize();
            window.addEventListener('resize', resize);
            return canvas;
        }

        function resize() {
            if (!canvas) return;
            canvas.width = Math.max(320, Math.floor(window.innerWidth / 2));
            canvas.height = Math.max(240, Math.floor(window.innerHeight / 2));
            initParticles();
        }

        function initParticles() {
            state = [];
            if (!canvas) return;
            var w = canvas.width, h = canvas.height;
            if (mode === 'matrix') {
                var cols = Math.floor(w / 14);
                for (var i = 0; i < cols; i++) state.push(Math.random() * h);
            } else if (mode === 'stars' || mode === 'snow' || mode === 'rain' || mode === 'embers') {
                var count = mode === 'rain' ? 45 : 35;
                for (var j = 0; j < count; j++) {
                    state.push({
                        x: Math.random() * w,
                        y: Math.random() * h,
                        v: 0.8 + Math.random() * 2.4,
                        r: 1 + Math.random() * 2
                    });
                }
            } else if (mode === 'sonar') {
                state = [0];
            }
        }

        function tick() {
            if (!ctx || !canvas) return;
            var w = canvas.width, h = canvas.height;

            if (mode === 'matrix') {
                ctx.fillStyle = 'rgba(0,8,2,0.14)';
                ctx.fillRect(0, 0, w, h);
                ctx.fillStyle = '#00ff41';
                ctx.font = '12px monospace';
                var chars = '01アイウエオカキクABCDEF';
                for (var i = 0; i < state.length; i++) {
                    var ch = chars.charAt(Math.floor(Math.random() * chars.length));
                    ctx.fillText(ch, i * 14, state[i]);
                    state[i] = state[i] > h && Math.random() > 0.96 ? 0 : state[i] + 13;
                }
            } else if (mode === 'stars') {
                ctx.clearRect(0, 0, w, h);
                ctx.fillStyle = '#ffffff';
                for (var s = 0; s < state.length; s++) {
                    var p = state[s];
                    ctx.globalAlpha = 0.35 + (p.r / 4);
                    ctx.fillRect(p.x, p.y, p.r, p.r);
                    p.x -= p.v * 0.2;
                    if (p.x < 0) p.x = w;
                }
                ctx.globalAlpha = 1;
            } else if (mode === 'rain') {
                ctx.clearRect(0, 0, w, h);
                ctx.strokeStyle = 'rgba(100,210,255,0.55)';
                ctx.lineWidth = 1;
                for (var r = 0; r < state.length; r++) {
                    var rp = state[r];
                    ctx.beginPath();
                    ctx.moveTo(rp.x, rp.y);
                    ctx.lineTo(rp.x - 2, rp.y + 10);
                    ctx.stroke();
                    rp.y += rp.v * 4.5;
                    rp.x -= 0.8;
                    if (rp.y > h) { rp.y = -10; rp.x = Math.random() * w; }
                }
            } else if (mode === 'embers') {
                ctx.clearRect(0, 0, w, h);
                for (var e = 0; e < state.length; e++) {
                    var ep = state[e];
                    ctx.fillStyle = e % 2 === 0 ? '#ff6a00' : '#ffd000';
                    ctx.fillRect(ep.x, ep.y, ep.r, ep.r);
                    ep.y -= ep.v * 1.4;
                    ep.x += Math.sin(ep.y * 0.05) * 0.6;
                    if (ep.y < 0) { ep.y = h; ep.x = Math.random() * w; }
                }
            } else if (mode === 'snow') {
                ctx.clearRect(0, 0, w, h);
                ctx.fillStyle = '#dff7ff';
                for (var sn = 0; sn < state.length; sn++) {
                    var sp = state[sn];
                    ctx.beginPath();
                    ctx.arc(sp.x, sp.y, sp.r, 0, Math.PI * 2);
                    ctx.fill();
                    sp.y += sp.v * 0.9;
                    sp.x += Math.sin(sp.y * 0.03) * 0.4;
                    if (sp.y > h) { sp.y = 0; sp.x = Math.random() * w; }
                }
            } else if (mode === 'sonar') {
                ctx.clearRect(0, 0, w, h);
                var cx = w * 0.82, cy = h * 0.25, rad = Math.min(w, h) * 0.22;
                ctx.strokeStyle = 'rgba(0,245,212,0.35)';
                ctx.beginPath();
                ctx.arc(cx, cy, rad, 0, Math.PI * 2);
                ctx.stroke();
                var ang = state[0];
                ctx.beginPath();
                ctx.moveTo(cx, cy);
                ctx.lineTo(cx + Math.cos(ang) * rad, cy + Math.sin(ang) * rad);
                ctx.stroke();
                state[0] = (ang + 0.08) % (Math.PI * 2);
            }
        }

        function setMode(nextMode) {
            if (timer) { clearInterval(timer); timer = null; }
            mode = nextMode || 'none';
            var animOn = readFlag('radical_theme_anim', true);
            var supported = mode === 'matrix' || mode === 'stars' || mode === 'rain' || mode === 'embers' || mode === 'snow' || mode === 'sonar';

            if (!supported || !animOn || isWeakDevice()) {
                if (canvas) canvas.style.display = 'none';
                return;
            }

            if (!ensureCanvas()) return;
            canvas.style.display = 'block';
            initParticles();
            timer = setInterval(tick, 65);
        }

        return { setMode: setMode };
    })();

    // =========================================================================
    // БАЗОВЫЙ CSS + ДВИЖОК ФОРМ, ПАНЕЛЕЙ, КНОПОК И H/V ВАРИАЦИЙ
    // =========================================================================
    function baseCSS() {
        return [
            ':root{' + VAR_PREFIX + 'accent:#00ff55;' + VAR_PREFIX + 'accent2:#ffffff;' + VAR_PREFIX + 'bg:#14161a;' + VAR_PREFIX + 'panel:#1e222a;',
            '  ' + VAR_PREFIX + 'cardBg:#15181e;' + VAR_PREFIX + 'text:#ffffff;' + VAR_PREFIX + 'radius:0.9em;' + VAR_PREFIX + 'ring:0.24em;',
            '  ' + VAR_PREFIX + 'glow:0 0 1.2em rgba(255,255,255,0.22);' + VAR_PREFIX + 'title:0 0.15em 0.5em rgba(0,0,0,0.85);' + VAR_PREFIX + 'size:1;',
            '  ' + VAR_PREFIX + 'card-ratio:150%;' + VAR_PREFIX + 'font:inherit}',

            'body.rt-on{font-family:var(' + VAR_PREFIX + 'font)}',
            'body.rt-on .card{font-size:calc(1em * var(' + VAR_PREFIX + 'size))}',
            'body.rt-on .card__view{padding-bottom:var(' + VAR_PREFIX + 'card-ratio)!important;background-color:var(' + VAR_PREFIX + 'cardBg);position:relative;overflow:hidden}',
            'body.rt-on .card__img,body.rt-on .card__filter,body.rt-on .card__view{border-radius:var(' + VAR_PREFIX + 'radius)!important}',
            'body.rt-on .card__title{text-shadow:var(' + VAR_PREFIX + 'title)}',
            'body.rt-on .card.focus .card__view::after,body.rt-on .card.hover .card__view::after{',
            '  border:var(' + VAR_PREFIX + 'ring) solid var(' + VAR_PREFIX + 'accent)!important;',
            '  border-radius:calc(var(' + VAR_PREFIX + 'radius) + 0.35em)!important;',
            '  box-shadow:var(' + VAR_PREFIX + 'glow)!important}',
            'body.rt-on .simple-button.focus,body.rt-on .button.focus,body.rt-on .selector.focus,body.rt-on .full-start__button.focus{color:var(' + VAR_PREFIX + 'accent);border-color:var(' + VAR_PREFIX + 'accent)}',

            /* ── 21 ФОРМА КАРТОЧЕК (data-rt-shape) ── */
            'body[data-rt-shape="poster"]{--rt-card-ratio:150%}',
            'body[data-rt-shape="wide"]{--rt-card-ratio:56.25%}',
            'body[data-rt-shape="square"]{--rt-card-ratio:100%}',
            'body[data-rt-shape="crt"]{--rt-card-ratio:75%}',
            'body[data-rt-shape="cassette"]{--rt-card-ratio:64%}',
            'body[data-rt-shape="vhs"]{--rt-card-ratio:165%}',
            'body[data-rt-shape="polaroid"]{--rt-card-ratio:108%}',
            'body[data-rt-shape="tarot"]{--rt-card-ratio:172%}',
            'body[data-rt-shape="playing"]{--rt-card-ratio:142%}',
            'body[data-rt-shape="capsule"]{--rt-card-ratio:68%;--rt-radius:2.2em}',
            'body[data-rt-shape="gamepad"]{--rt-card-ratio:112%}',
            'body[data-rt-shape="folder"]{--rt-card-ratio:132%}',
            'body[data-rt-shape="folder"] .card__view{clip-path:polygon(0 8%,42% 8%,48% 0,100% 0,100% 100%,0 100%)}',

            /* Винил: круг + центральное отверстие */
            'body[data-rt-shape="vinyl"]{--rt-card-ratio:100%}',
            'body[data-rt-shape="vinyl"] .card__view,body[data-rt-shape="vinyl"] .card__img{border-radius:50%!important}',
            'body[data-rt-shape="vinyl"] .card__view::before{content:"";position:absolute;left:50%;top:50%;width:18%;height:18%;transform:translate(-50%,-50%);border-radius:50%;background:var(--rt-bg);border:3px solid var(--rt-accent);z-index:4;pointer-events:none}',

            /* Октагон и Гексагон */
            'body[data-rt-shape="octagon"] .card__view{clip-path:polygon(12% 0,88% 0,100% 10%,100% 90%,88% 100%,12% 100%,0 90%,0 10%)}',
            'body[data-rt-shape="octagon"] .card.focus .card__view{filter:drop-shadow(0 0 10px var(--rt-accent))}',
            'body[data-rt-shape="hexagon"]{--rt-card-ratio:115%}',
            'body[data-rt-shape="hexagon"] .card__view{clip-path:polygon(50% 0,100% 22%,100% 78%,50% 100%,0 78%,0 22%)}',
            'body[data-rt-shape="hexagon"] .card.focus .card__view{filter:drop-shadow(0 0 10px var(--rt-accent))}',

            /* Билет с боковыми вырезами */
            'body[data-rt-shape="ticket"]{--rt-card-ratio:138%}',
            'body[data-rt-shape="ticket"] .card__view{clip-path:polygon(0 0,100% 0,100% 42%,92% 50%,100% 58%,100% 100%,0 100%,0 58%,8% 50%,0 42%)}',

            /* Арка и Готика */
            'body[data-rt-shape="arch"] .card__view,body[data-rt-shape="arch"] .card__img{border-radius:50% 50% 0.4em 0.4em!important}',
            'body[data-rt-shape="gothic"]{--rt-card-ratio:158%}',
            'body[data-rt-shape="gothic"] .card__view{clip-path:polygon(50% 0,88% 14%,100% 34%,100% 100%,0 100%,0 34%,12% 14%)}',

            /* Комикс-панель */
            'body[data-rt-shape="comic"] .card__view{clip-path:polygon(4% 0,100% 2%,96% 100%,0 98%)}',

            /* Органический лист и чат-пузырь */
            'body[data-rt-shape="leaf"] .card__view,body[data-rt-shape="leaf"] .card__img{border-radius:2.2em 0.35em 2.2em 0.35em!important}',
            'body[data-rt-shape="bubble"] .card__view,body[data-rt-shape="bubble"] .card__img{border-radius:1.4em 1.4em 1.4em 0.2em!important}',

            /* ── ПОЛОЖЕНИЕ МЕНЮ (data-rt-menu) ── */
            '@media (min-width:768px){',
            '  body[data-rt-menu="right"] .wrap{display:flex;flex-direction:row-reverse}',
            '  body[data-rt-menu="top"] .wrap{display:flex;flex-direction:column}',
            '  body[data-rt-menu="top"] .wrap__left{width:100%!important;height:auto!important;flex:0 0 auto}',
            '  body[data-rt-menu="top"] .menu__list{display:flex!important;flex-direction:row;overflow-x:auto;gap:0.4em;padding:0.35em 1em}',
            '  body[data-rt-menu="top"] .menu__item{flex:0 0 auto;padding:0.45em 0.9em!important}',
            '  body[data-rt-menu="bottom"] .wrap{display:flex;flex-direction:column-reverse}',
            '  body[data-rt-menu="bottom"] .wrap__left{width:100%!important;height:auto!important;flex:0 0 auto}',
            '  body[data-rt-menu="bottom"] .menu__list{display:flex!important;flex-direction:row;justify-content:center;overflow-x:auto;gap:0.45em;padding:0.4em 1em}',
            '  body[data-rt-menu="bottom"] .menu__item{flex:0 0 auto;padding:0.45em 0.9em!important}',
            '  body[data-rt-menu="rail"] .wrap__left{width:4.4em!important}',
            '  body[data-rt-menu="rail"] .menu__text{display:none!important}',
            '  body[data-rt-menu="pill"] .menu{margin:0.7em;border-radius:1.6em;border:1px solid var(--rt-accent);overflow:hidden}',
            '}',

            /* ── ПОЛОЖЕНИЕ ШАПКИ И КНОПОК (data-rt-head / data-rt-btns) ── */
            'body[data-rt-head="reversed"] .head__body{flex-direction:row-reverse}',
            'body[data-rt-head="centered"] .head__body{justify-content:center;gap:1.5em}',
            'body[data-rt-head="compact"] .head{max-width:94%;margin:0.45em auto;border-radius:999px;border:1px solid rgba(255,255,255,0.2)}',
            'body[data-rt-head="bottom"] .head{top:auto!important;bottom:0!important;border-top:2px solid var(--rt-accent)}',
            'body[data-rt-head="winbar"] .head__body{justify-content:space-between;padding:0.35em 0.9em}',

            'body[data-rt-btns="reverse"] .full-start__buttons,body[data-rt-btns="reverse"] .full-start-new__buttons{display:flex!important;flex-direction:row-reverse;justify-content:flex-end;flex-wrap:wrap}',
            'body[data-rt-btns="column"] .full-start__buttons,body[data-rt-btns="column"] .full-start-new__buttons{display:flex!important;flex-direction:column;align-items:stretch;max-width:22em;gap:0.45em}',
            'body[data-rt-btns="grid"] .full-start__buttons,body[data-rt-btns="grid"] .full-start-new__buttons{display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr));gap:0.55em}',
            'body[data-rt-btns="pill"] .full-start__button,body[data-rt-btns="pill"] .full-start-new__button{border-radius:999px!important;padding:0.55em 1.2em!important}',

            /* ── БЕЙДЖИ КАРТОЧЕК (data-rt-badges) ── */
            'body[data-rt-badges="top-left"] .card__vote{left:0.4em;right:auto!important;top:0.4em;bottom:auto!important}',
            'body[data-rt-badges="bottom-bar"] .card__vote{left:0.4em;right:auto!important;bottom:0.4em;top:auto!important}',
            'body[data-rt-badges="side-strip"] .card__vote{right:0.25em;top:50%;transform:translateY(-50%) rotate(-90deg)}',
            'body[data-rt-badges="floating"] .card__vote{border-radius:999px!important;padding:0.2em 0.55em!important}',
            'body[data-rt-badges="minimal"] .card__vote,body[data-rt-badges="minimal"] .card__age{opacity:0;transition:opacity 0.2s ease}',
            'body[data-rt-badges="minimal"] .card.focus .card__vote,body[data-rt-badges="minimal"] .card.focus .card__age{opacity:1}',

            /* ── ГОРИЗОНТАЛЬНАЯ vs ВЕРТИКАЛЬНАЯ ВАРИАЦИЯ ── */
            'body.rt-orient-h .items-line__body .scroll__content{gap:0.75em}',
            'body.rt-orient-v .head__body{padding:0.35em 0.65em!important;flex-wrap:wrap;gap:0.35em}',
            'body.rt-orient-v .items-line__head{flex-direction:column;align-items:flex-start;gap:0.25em;border-left:3px solid var(--rt-accent);padding-left:0.55em}',
            'body.rt-orient-v .full-start,body.rt-orient-v .full-start-new{flex-direction:column!important;align-items:center!important;text-align:center}',
            'body.rt-orient-v .card__title{font-size:0.95em!important;line-height:1.25}',

            /* ── HUD-ПОЛОСА И ЭКВАЛАЙЗЕР ── */
            '.rt-hud-bar{position:fixed;right:1.2em;bottom:1em;z-index:35;display:none;align-items:center;gap:0.55em;padding:0.38em 0.85em;border-radius:999px;background:rgba(12,15,22,0.82);border:1px solid var(--rt-accent);color:var(--rt-text);font-size:0.76em;pointer-events:none;box-shadow:0 0.4em 1.2em rgba(0,0,0,0.45);max-width:70vw;white-space:nowrap;overflow:hidden}',
            '.rt-hud-bar[data-orient="v"]{left:50%;right:auto;transform:translateX(-50%);bottom:0.65em;max-width:92vw;font-size:0.7em}',
            '.rt-hud__badge{font-weight:700;color:var(--rt-accent)}',
            '.rt-hud__text{overflow:hidden;text-overflow:ellipsis;opacity:0.9}',
            '.rt-hud__eq{display:inline-flex;align-items:flex-end;gap:2px;height:1em}',
            '.rt-hud__eq i{display:block;width:3px;height:50%;background:var(--rt-accent);border-radius:1px;transition:height 0.14s linear}',

            /* ── ГАЛЕРЕЯ 50 ТЕМ ── */
            '.rt-gal{display:flex;flex-direction:column;height:100%;width:100%;box-sizing:border-box;padding:1.1em 1.4em;overflow:hidden}',
            '.rt-gal__head{display:flex;align-items:baseline;gap:0.8em;flex-wrap:wrap;margin-bottom:0.6em}',
            '.rt-gal__title{font-size:1.55em;font-weight:700}',
            '.rt-gal__sub{font-size:0.84em;opacity:0.68}',
            '.rt-gal__bar{display:flex;gap:0.45em;flex-wrap:wrap;margin-bottom:0.75em}',
            '.rt-gal__chip{padding:0.38em 0.85em;border-radius:999px;background:rgba(255,255,255,0.08);font-size:0.8em;cursor:pointer;border:0.14em solid transparent;white-space:nowrap}',
            '.rt-gal__chip--active{background:rgba(255,255,255,0.18);font-weight:700}',
            '.rt-gal__chip.focus{border-color:var(--rt-accent);background:rgba(255,255,255,0.22);transform:scale(1.03)}',
            '.rt-gal__grid{flex:1;min-height:0;overflow-y:auto;display:grid;grid-template-columns:repeat(auto-fill,minmax(14.5em,1fr));gap:0.8em;padding-right:0.35em;align-content:start}',
            '.rt-skin-card{display:flex;flex-direction:column;gap:0.45em;padding:0.65em;border-radius:0.9em;background:rgba(255,255,255,0.06);border:0.16em solid transparent;cursor:pointer;position:relative;transition:transform 0.16s ease,border-color 0.16s ease}',
            '.rt-skin-card.focus{border-color:var(--rt-accent);transform:scale(1.03);background:rgba(255,255,255,0.12)}',
            '.rt-skin-card--active::after{content:"✓ АКТИВНА";position:absolute;top:0.5em;right:0.5em;font-size:0.64em;font-weight:800;padding:0.18em 0.5em;border-radius:999px;background:var(--rt-accent);color:#000}',
            '.rt-skin-preview{height:5.4em;border-radius:0.6em;padding:0.45em;display:flex;flex-direction:column;justify-content:space-between;overflow:hidden;position:relative}',
            '.rt-skin-preview__bar{height:0.65em;border-radius:0.25em;width:72%;opacity:0.85}',
            '.rt-skin-preview__shapes{display:flex;gap:0.4em;align-items:flex-end}',
            '.rt-skin-preview__box{width:2.3em;height:2.7em;border-radius:0.3em;border:2px solid currentColor}',
            '.rt-skin-card__name{font-size:0.92em;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
            '.rt-skin-card__desc{font-size:0.74em;opacity:0.68;line-height:1.28;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}',
            '.rt-skin-card__tags{display:flex;gap:0.35em;flex-wrap:wrap;font-size:0.66em;opacity:0.75}',
            '.rt-skin-tag{padding:0.12em 0.45em;border-radius:0.35em;background:rgba(255,255,255,0.1)}',

            /* мини-силуэты всех 21 форм карточек в галерее */
            '.rt-skin-preview__box--vinyl{border-radius:50%!important}',
            '.rt-skin-preview__box--wide{width:3.2em!important;height:1.85em!important}',
            '.rt-skin-preview__box--square{width:2.35em!important;height:2.35em!important}',
            '.rt-skin-preview__box--octagon{clip-path:polygon(16% 0,84% 0,100% 16%,100% 84%,84% 100%,16% 100%,0 84%,0 16%)}',
            '.rt-skin-preview__box--hexagon{clip-path:polygon(50% 0,100% 24%,100% 76%,50% 100%,0 76%,0 24%)}',
            '.rt-skin-preview__box--ticket{clip-path:polygon(0 0,100% 0,100% 40%,88% 50%,100% 60%,100% 100%,0 100%,0 60%,12% 50%,0 40%)}',
            '.rt-skin-preview__box--arch{border-radius:50% 50% 0.25em 0.25em!important}',
            '.rt-skin-preview__box--gothic{clip-path:polygon(50% 0,90% 20%,100% 42%,100% 100%,0 100%,0 42%,10% 20%)}',
            '.rt-skin-preview__box--comic{clip-path:polygon(8% 0,100% 4%,92% 100%,0 96%)}',
            '.rt-skin-preview__box--leaf{border-radius:1.1em 0.15em 1.1em 0.15em!important}',
            '.rt-skin-preview__box--bubble{border-radius:0.75em 0.75em 0.75em 0.1em!important}',
            '.rt-skin-preview__box--folder{clip-path:polygon(0 16%,44% 16%,52% 0,100% 0,100% 100%,0 100%)}',
            '.rt-skin-preview__box--polaroid{border-bottom-width:0.55em!important;background:#fff!important}',
            '.rt-skin-preview__box--capsule{width:3em!important;height:2em!important;border-radius:999px!important}',
            '.rt-skin-preview__box--cassette{width:3em!important;height:2em!important}',

            /* единый скин панелей Lampa под переменные активной темы */
            'body.rt-on .navigation-bar,body.rt-on .settings__content,body.rt-on .modal__content,body.rt-on .selectbox__content,body.rt-on .player-panel{',
            '  background-color:var(' + VAR_PREFIX + 'panel);color:var(' + VAR_PREFIX + 'text);border-color:var(' + VAR_PREFIX + 'accent)}',
            'body.rt-on .navigation-bar__item.active,body.rt-on .navigation-bar__item.focus{color:var(' + VAR_PREFIX + 'accent)}',
            'body.rt-on .menu__item.focus,body.rt-on .menu__item.active{color:var(' + VAR_PREFIX + 'accent)}',
            'body.rt-on .head__action.focus{color:var(' + VAR_PREFIX + 'accent);box-shadow:var(' + VAR_PREFIX + 'glow)}',
            'body.rt-on .full-start__poster img,body.rt-on .full-start-new__poster img{border-radius:var(' + VAR_PREFIX + 'radius)!important;border:2px solid var(' + VAR_PREFIX + 'accent)}',

            /* ── АДАПТИВ И АНИМАЦИИ ── */
            'body.rt-anim .card{transition:transform 0.22s ease,opacity 0.2s ease}',
            'body.rt-anim .card__img{transition:filter 0.3s ease,box-shadow 0.3s ease}',
            '@media (max-width:600px){.rt-gal__grid{grid-template-columns:repeat(auto-fill,minmax(11.5em,1fr))}}',
            '@media (prefers-reduced-motion:reduce){body.rt-on *,body.rt-on *::before,body.rt-on *::after{transition:none!important;animation:none!important}}',
            'body.platform--orsay .rt-hud__eq i,body.platform--netcast .rt-hud__eq i{transition:none!important}'
        ].join('\n');
    }

    function buildCSS() {
        var out = ['/* ===== Radical Themes 3.0 (50 Winamp-grade Skins) ===== */', baseCSS(), ''];
        for (var i = 0; i < ORDER.length; i++) {
            var id = ORDER[i];
            var t = THEMES[id];
            var parts = [];
            if (t.asset) {
                parts.push('body.theme-' + id + ' .background{background-image:' + assetUrl(t.asset) + '!important;background-size:cover!important;background-position:center!important}');
            }
            if (t.css && t.css.length) parts = parts.concat(t.css);
            if (parts.length) out.push('/* --- ' + id + ' --- */', parts.join('\n'), '');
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
    // ПРИМЕНЕНИЕ ТЕМЫ И ОРИЕНТАЦИИ
    // =========================================================================
    function getSavedTheme() {
        var stored = storageField('radical_theme', null);
        if (typeof stored === 'string' && THEMES[stored]) return stored;
        try {
            var fromLocal = localStorage.getItem(ACTIVE_KEY);
            if (fromLocal && THEMES[fromLocal]) return fromLocal;
        } catch (e2) {}
        return 'winamp_classic';
    }

    function resolveOrientation() {
        var pref = storageField('radical_theme_orientation', 'auto');
        if (pref === 'horizontal' || pref === 'h') return 'h';
        if (pref === 'vertical' || pref === 'v') return 'v';
        var w = window.innerWidth || 1280;
        var h = window.innerHeight || 720;
        return w >= h ? 'h' : 'v';
    }

    function setVar(name, value) {
        var root = document.documentElement;
        if (!root || !root.style) return;
        if (value === null || typeof value === 'undefined' || value === '') root.style.removeProperty(VAR_PREFIX + name);
        else root.style.setProperty(VAR_PREFIX + name, value);
    }

    function applyVars(themeId) {
        var t = THEMES[themeId] || THEMES.winamp_classic;
        var vars = t.vars || {};

        setVar('accent', vars.accent || '#ffffff');
        setVar('accent2', vars.accent2 || '#ffffff');
        setVar('bg', vars.bg || '#14161a');
        setVar('panel', vars.panel || '#1e222a');
        setVar('cardBg', vars.cardBg || '#15181e');
        setVar('text', vars.text || '#ffffff');
        setVar('radius', vars.radius || '1em');
        setVar('ring', vars.ring || '0.24em');
        setVar('glow', vars.glow || 'none');
        setVar('title', vars.title || 'none');
        setVar('size', vars.size || '1');
        setVar('font', vars.font || 'inherit');

        var accent = storageField('radical_theme_accent', 'auto');
        if (accent && accent !== 'auto' && ACCENTS[accent] && ACCENTS[accent].color) {
            setVar('accent', ACCENTS[accent].color);
            setVar('glow', '0 0 1.4em ' + hexToRgba(ACCENTS[accent].color, 0.55));
        }

        var radius = storageField('radical_theme_radius', 'theme');
        if (radius && radius !== 'theme' && RADIUS[radius]) setVar('radius', RADIUS[radius].value);

        var size = storageField('radical_theme_size', 'theme');
        if (size && size !== 'theme' && SIZES[size]) setVar('size', SIZES[size].value);
    }

    function applyTheme(id, silent) {
        if (!THEMES[id]) id = 'winamp_classic';
        if (!document.body) return;

        var orient = resolveOrientation();
        var t = THEMES[id];
        var layout = orient === 'v' ? (t.v || t.h) : (t.h || t.v);

        var classes = (document.body.className || '').split(/\s+/).filter(function (c) {
            return c && c.indexOf('theme-') !== 0 && c !== 'rt-on' && c !== 'rt-anim' && c !== 'rt-orient-h' && c !== 'rt-orient-v';
        });

        classes.push('rt-on');
        classes.push('rt-orient-' + orient);
        if (readFlag('radical_theme_anim', true)) classes.push('rt-anim');
        classes.push('theme-' + id);

        document.body.className = classes.join(' ');
        document.body.setAttribute('data-rt-theme', id);
        document.body.setAttribute('data-rt-orient', orient);
        document.body.setAttribute('data-rt-shape', layout.shape || 'poster');
        document.body.setAttribute('data-rt-menu', layout.menu || 'left');
        document.body.setAttribute('data-rt-head', layout.head || 'classic');
        document.body.setAttribute('data-rt-btns', layout.btns || 'row');
        document.body.setAttribute('data-rt-badges', layout.badges || 'default');

        applyVars(id);
        CanvasFX.setMode(t.fx || 'none');
        ApiHudEngine.update(id, orient);

        try { localStorage.setItem(ACTIVE_KEY, id); } catch (e) {}
        try { Lampa.Storage.set('radical_theme', id, true); } catch (e2) {}

        try {
            if (typeof $ !== 'undefined') {
                $('.settings-param[data-name="radical_theme"] .settings-param__value').text(t.name);
            }
        } catch (e3) {}

        try { Lampa.Listener.send('theme_pack_changed', { theme: id, orient: orient }); } catch (e4) {}

        if (!silent) {
            SoundEngine.play('switch', id);
            try { Lampa.Noty.show('Скин: ' + t.name + ' (' + (orient === 'v' ? 'Вертикаль' : 'Горизонталь') + ')'); } catch (e5) {}
            logInfo('Тема применена', { theme: id, orient: orient, shape: layout.shape, menu: layout.menu });
        } else {
            logDebug('Тема применена (тихо)', { theme: id, orient: orient });
        }
    }

    function refresh() {
        applyTheme(getSavedTheme(), true);
    }

    function setOrientation(mode) {
        var val = (mode === 'v' || mode === 'vertical') ? 'vertical' : ((mode === 'h' || mode === 'horizontal') ? 'horizontal' : 'auto');
        try { Lampa.Storage.set('radical_theme_orientation', val, true); } catch (e) {}
        applyTheme(getSavedTheme(), false);
    }

    // =========================================================================
    // ГАЛЕРЕЯ 50 ТЕМ (собственный экран с индексной навигацией)
    // =========================================================================
    function IndexNav(items, cols) {
        this.items = items || [];
        this.cols = cols || 1;
        this.index = -1;
    }

    IndexNav.prototype.focus = function (i, silent) {
        if (!this.items.length) return -1;
        if (i < 0) i = 0;
        if (i > this.items.length - 1) i = this.items.length - 1;
        for (var k = 0; k < this.items.length; k++) {
            if (this.items[k] && this.items[k].classList) this.items[k].classList.remove('focus');
        }
        this.index = i;
        var el = this.items[i];
        if (!el) return -1;
        el.classList.add('focus');
        if (!silent) {
            SoundEngine.play('focus');
            try { el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch (e) {}
        }
        return i;
    };

    IndexNav.prototype.move = function (dir) {
        var n = this.items.length;
        if (!n) return -1;
        var i = this.index < 0 ? 0 : this.index;
        var cols = Math.max(1, this.cols | 0);
        var next = i;
        if (dir === 'left') { if (i % cols === 0) return -1; next = i - 1; }
        else if (dir === 'right') { if (i % cols === cols - 1 || i === n - 1) return -1; next = i + 1; }
        else if (dir === 'up') { if (i - cols < 0) return -1; next = i - cols; }
        else if (dir === 'down') { if (i + cols > n - 1) return -1; next = i + cols; }
        return this.focus(next);
    };

    IndexNav.prototype.current = function () {
        return this.index >= 0 ? this.items[this.index] : null;
    };

    function estimateGridCols(gridEl) {
        if (!gridEl || !gridEl.children || !gridEl.children.length) return 3;
        var firstTop = gridEl.children[0].offsetTop;
        var cols = 0;
        for (var i = 0; i < gridEl.children.length; i++) {
            if (Math.abs(gridEl.children[i].offsetTop - firstTop) < 8) cols++;
            else break;
        }
        return Math.max(1, cols);
    }

    function ThemeGalleryComponent() {
        var _this = this;
        var html = document.createElement('div');
        var subEl = document.createElement('div');
        var barEl = document.createElement('div');
        var gridEl = document.createElement('div');

        var barNav = new IndexNav([], 1);
        var cardNav = new IndexNav([], 3);
        var zone = 'cards';
        var catFilter = 'all';
        var searchStr = '';

        function updateSub() {
            var cur = getSavedTheme();
            var t = THEMES[cur] || THEMES.winamp_classic;
            var orient = resolveOrientation() === 'v' ? 'Вертикаль' : 'Горизонталь';
            subEl.textContent = 'Активна: ' + t.name + ' · Вид: ' + orient + ' · Всего скинов: ' + ORDER.length;
        }

        function buildBar() {
            barEl.innerHTML = '';
            var items = [];

            function addChip(label, active, action) {
                var c = document.createElement('div');
                c.className = 'rt-gal__chip' + (active ? ' rt-gal__chip--active' : '');
                c.textContent = label;
                c.addEventListener('click', action);
                c.addEventListener('hover:enter', action);
                barEl.appendChild(c);
                items.push(c);
            }

            for (var catKey in CATEGORIES) {
                if (Object.prototype.hasOwnProperty.call(CATEGORIES, catKey)) {
                    (function (k) {
                        addChip(CATEGORIES[k], catFilter === k, function () {
                            catFilter = k;
                            buildBar();
                            buildGrid();
                            SoundEngine.play('select');
                        });
                    })(catKey);
                }
            }

            var orientPref = storageField('radical_theme_orientation', 'auto');
            var orientTitle = orientPref === 'vertical' ? '📱 Вид: Вертикаль' : (orientPref === 'horizontal' ? '🖥 Вид: Горизонт' : '📐 Вид: Авто');
            addChip(orientTitle, false, function () {
                var next = orientPref === 'auto' ? 'horizontal' : (orientPref === 'horizontal' ? 'vertical' : 'auto');
                setOrientation(next);
                buildBar();
                updateSub();
            });

            addChip('🎲 Случайный', false, function () {
                var rnd = ORDER[Math.floor(Math.random() * ORDER.length)];
                applyTheme(rnd);
                buildGrid();
                updateSub();
            });

            addChip(readFlag('radical_theme_sound', true) ? '🔊 Звук: Вкл' : '🔇 Звук: Выкл', false, function () {
                var cur = readFlag('radical_theme_sound', true);
                try { Lampa.Storage.set('radical_theme_sound', !cur, true); } catch (e) {}
                buildBar();
            });

            addChip(searchStr ? ('🔍 ' + searchStr + ' ×') : '🔍 Поиск', !!searchStr, function () {
                if (searchStr) { searchStr = ''; buildBar(); buildGrid(); return; }
                var applyQuery = function (q) {
                    searchStr = String(q || '').trim();
                    buildBar();
                    buildGrid();
                };
                if (window.Lampa && Lampa.Input && typeof Lampa.Input.edit === 'function') {
                    Lampa.Input.edit({ title: 'Поиск среди 50 тем', value: '', free: true, nosave: true }, function (v) {
                        applyQuery(v);
                        try { Lampa.Controller.toggle(GALLERY_COMPONENT); } catch (e) {}
                    });
                } else {
                    applyQuery(window.prompt ? window.prompt('Поиск темы:', '') : '');
                }
            });

            barNav = new IndexNav(items, items.length || 1);
        }

        function matches(id) {
            var t = THEMES[id];
            if (catFilter !== 'all' && t.cat !== catFilter) return false;
            if (searchStr) {
                var hay = (t.name + ' ' + t.desc + ' ' + id).toLowerCase();
                if (hay.indexOf(searchStr.toLowerCase()) < 0) return false;
            }
            return true;
        }

        function buildGrid() {
            gridEl.innerHTML = '';
            var items = [];
            var activeId = getSavedTheme();
            var orient = resolveOrientation();

            for (var i = 0; i < ORDER.length; i++) {
                (function (id) {
                    if (!matches(id)) return;
                    var t = THEMES[id];
                    var lay = orient === 'v' ? t.v : t.h;
                    var v = t.vars || {};

                    var card = document.createElement('div');
                    card.className = 'rt-skin-card' + (id === activeId ? ' rt-skin-card--active' : '');
                    card.setAttribute('data-theme-id', id);

                    var prev = document.createElement('div');
                    prev.className = 'rt-skin-preview';
                    if (t.asset) {
                        prev.style.backgroundImage = 'linear-gradient(180deg,rgba(0,0,0,0.25),rgba(0,0,0,0.65)),' + assetUrl(t.asset);
                        prev.style.backgroundSize = 'cover';
                        prev.style.backgroundPosition = 'center';
                    } else {
                        prev.style.background = v.bg || '#14161a';
                    }
                    prev.style.color = v.accent || '#fff';
                    prev.style.border = '1px solid ' + (v.accent || '#fff');

                    var bar = document.createElement('div');
                    bar.className = 'rt-skin-preview__bar';
                    bar.style.background = v.accent || '#fff';
                    prev.appendChild(bar);

                    var shapes = document.createElement('div');
                    shapes.className = 'rt-skin-preview__shapes';
                    for (var s = 0; s < 3; s++) {
                        var box = document.createElement('div');
                        box.className = 'rt-skin-preview__box rt-skin-preview__box--' + (lay.shape || 'poster');
                        box.style.background = v.panel || '#222';
                        box.style.borderColor = s === 0 ? (v.accent || '#fff') : (v.accent2 || '#888');
                        shapes.appendChild(box);
                    }
                    prev.appendChild(shapes);

                    var nameEl = document.createElement('div');
                    nameEl.className = 'rt-skin-card__name';
                    nameEl.textContent = t.name;

                    var descEl = document.createElement('div');
                    descEl.className = 'rt-skin-card__desc';
                    descEl.textContent = t.desc;

                    var tagsEl = document.createElement('div');
                    tagsEl.className = 'rt-skin-card__tags';
                    var tagsHtml = '<span class="rt-skin-tag">' + escapeHtml(SHAPE_LABELS[lay.shape] || lay.shape) + '</span>' +
                        '<span class="rt-skin-tag">Меню: ' + escapeHtml(lay.menu) + '</span>';
                    if (t.api && t.api !== 'none') tagsHtml += '<span class="rt-skin-tag">🌐 API</span>';
                    if (t.asset) tagsHtml += '<span class="rt-skin-tag">🖼 Арт</span>';
                    tagsEl.innerHTML = tagsHtml;

                    card.appendChild(prev);
                    card.appendChild(nameEl);
                    card.appendChild(descEl);
                    card.appendChild(tagsEl);

                    var onChoose = function () {
                        applyTheme(id);
                        buildGrid();
                        updateSub();
                    };
                    card.addEventListener('click', onChoose);
                    card.addEventListener('hover:enter', onChoose);

                    gridEl.appendChild(card);
                    items.push(card);
                })(ORDER[i]);
            }

            setTimeout(function () { cardNav.cols = estimateGridCols(gridEl); }, 20);
            cardNav = new IndexNav(items, estimateGridCols(gridEl));
            if (zone === 'cards' && items.length) cardNav.focus(0, true);
        }

        function toBar() {
            zone = 'bar';
            var f = gridEl.querySelectorAll('.focus');
            for (var i = 0; i < f.length; i++) f[i].classList.remove('focus');
            barNav.focus(barNav.index < 0 ? 0 : barNav.index, true);
        }

        function toCards() {
            zone = 'cards';
            var f = barEl.querySelectorAll('.focus');
            for (var i = 0; i < f.length; i++) f[i].classList.remove('focus');
            cardNav.cols = estimateGridCols(gridEl);
            cardNav.focus(cardNav.index < 0 ? 0 : cardNav.index, true);
        }

        this.create = function () {
            html.className = 'rt-gal';
            var head = document.createElement('div');
            head.className = 'rt-gal__head';

            var title = document.createElement('div');
            title.className = 'rt-gal__title';
            title.textContent = '🎨 Мастерская скинов — 50 тем';

            subEl.className = 'rt-gal__sub';
            updateSub();

            head.appendChild(title);
            head.appendChild(subEl);

            barEl.className = 'rt-gal__bar';
            gridEl.className = 'rt-gal__grid';

            html.appendChild(head);
            html.appendChild(barEl);
            html.appendChild(gridEl);

            buildBar();
            buildGrid();
            toCards();

            _this.activity.loader(false);
            _this.activity.toggle();
        };

        this.start = function () {
            Lampa.Controller.add(GALLERY_COMPONENT, {
                toggle: function () {
                    if (zone === 'bar') barNav.focus(barNav.index < 0 ? 0 : barNav.index, true);
                    else cardNav.focus(cardNav.index < 0 ? 0 : cardNav.index, true);
                },
                update: function () {},
                up: function () {
                    if (zone === 'bar') return;
                    cardNav.cols = estimateGridCols(gridEl);
                    if (cardNav.move('up') < 0) toBar();
                },
                down: function () {
                    if (zone === 'bar') { toCards(); return; }
                    cardNav.cols = estimateGridCols(gridEl);
                    cardNav.move('down');
                },
                left: function () {
                    if (zone === 'bar') { if (barNav.move('left') < 0) try { Lampa.Controller.toggle('menu'); } catch (e) {} return; }
                    if (cardNav.move('left') < 0) try { Lampa.Controller.toggle('menu'); } catch (e2) {}
                },
                right: function () {
                    if (zone === 'bar') barNav.move('right');
                    else cardNav.move('right');
                },
                enter: function () {
                    var el = zone === 'bar' ? barNav.current() : cardNav.current();
                    if (el) el.click();
                },
                back: function () {
                    SoundEngine.play('back');
                    Lampa.Activity.backward();
                }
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
            Lampa.Activity.push({ url: '', title: '50 Тем', component: GALLERY_COMPONENT, page: 1 });
        } catch (e) {
            openQuickThemeSelect();
        }
    }

    // =========================================================================
    // БЫСТРЫЙ СПИСОК И ИКОНКА В ШАПКЕ
    // =========================================================================
    function openQuickThemeSelect() {
        var current = getSavedTheme();
        var prevController = 'content';
        try {
            if (Lampa.Controller.enabled() && Lampa.Controller.enabled().name) prevController = Lampa.Controller.enabled().name;
        } catch (e) {}

        var items = [{
            title: '🎨 Открыть визуальную галерею (50 скинов)',
            descr: 'Фильтры, предпросмотр форм карточек, ориентация и звуки',
            openGallery: true
        }];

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
            title: 'Оформление · 50 скинов',
            items: items,
            onSelect: function (item) {
                if (item.openGallery) { openGallery(); return; }
                applyTheme(item.themeId);
                try { Lampa.Controller.toggle(prevController); } catch (e2) {}
            },
            onBack: function () {
                SoundEngine.play('back');
                applyTheme(restore, true);
                try { Lampa.Controller.toggle(prevController); } catch (e3) {}
            }
        });
    }

    var headIconEl = null;

    function setHeadIcon(show) {
        if (show && !headIconEl && window.Lampa && Lampa.Head && typeof Lampa.Head.addIcon === 'function') {
            try {
                headIconEl = Lampa.Head.addIcon(ICON_HEAD, openGallery);
            } catch (e) {}
        }
        if (headIconEl && headIconEl.css) headIconEl.css('display', show ? '' : 'none');
    }

    function syncHeadIcon() {
        setHeadIcon(readFlag('radical_theme_head_icon', true));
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
            icon: ICON_SETTINGS,
            name: 'Оформление (50 тем)',
            after: 'interface'
        });

        Lampa.SettingsApi.addParam({
            component: 'radical_themes',
            param: { name: 'radical_theme_open_gallery', type: 'button' },
            field: {
                name: '🎨 Открыть галерею 50 скинов',
                description: 'Визуальный каталог тем с фильтрами, формами карточек и случайным выбором'
            },
            onChange: function () { openGallery(); }
        });

        Lampa.SettingsApi.addParam({
            component: 'radical_themes',
            param: { name: 'radical_theme', type: 'select', values: themeValues, 'default': 'winamp_classic' },
            field: {
                name: 'Активная тема (из 50)',
                description: 'Меняет карточки, панели, кнопки, фоны, звуки и виджеты'
            },
            onChange: function (value) { applyTheme(value); }
        });

        Lampa.SettingsApi.addParam({
            component: 'radical_themes',
            param: {
                name: 'radical_theme_orientation',
                type: 'select',
                values: { auto: '📐 Авто (по экрану)', horizontal: '🖥 Горизонтальная вариация', vertical: '📱 Вертикальная вариация' },
                'default': 'auto'
            },
            field: {
                name: 'Ориентация интерфейса',
                description: 'У каждой темы своя горизонтальная и вертикальная перестройка панелей и карточек'
            },
            onChange: function () { applyTheme(getSavedTheme()); }
        });

        Lampa.SettingsApi.addParam({
            component: 'radical_themes',
            param: { type: 'title' },
            field: { name: 'Звуки и живые виджеты' }
        });

        Lampa.SettingsApi.addParam({
            component: 'radical_themes',
            param: { name: 'radical_theme_sound', type: 'trigger', 'default': true },
            field: {
                name: 'Звуки скинов (WebAudio)',
                description: 'Уникальные звуковые эффекты при навигации и смене тем'
            }
        });

        Lampa.SettingsApi.addParam({
            component: 'radical_themes',
            param: {
                name: 'radical_theme_sound_vol',
                type: 'select',
                values: { low: 'Тихо', medium: 'Средне', high: 'Громко' },
                'default': 'medium'
            },
            field: { name: 'Громкость звуков', description: 'Уровень громкости синтезатора интерфейса' }
        });

        Lampa.SettingsApi.addParam({
            component: 'radical_themes',
            param: { name: 'radical_theme_api', type: 'trigger', 'default': true },
            field: {
                name: 'Живые виджеты (Открытые API)',
                description: 'Погода, телеметрия МКС, радио, новости, факты и эфир в HUD-строке'
            },
            onChange: function () { refresh(); }
        });

        Lampa.SettingsApi.addParam({
            component: 'radical_themes',
            param: { type: 'title' },
            field: { name: 'Тонкая настройка' }
        });

        Lampa.SettingsApi.addParam({
            component: 'radical_themes',
            param: { name: 'radical_theme_accent', type: 'select', values: selectValues(ACCENTS, false), 'default': 'auto' },
            field: { name: 'Цвет выделения', description: 'Переопределяет цвет рамки и свечения поверх выбранной темы' },
            onChange: function () { refresh(); }
        });

        Lampa.SettingsApi.addParam({
            component: 'radical_themes',
            param: { name: 'radical_theme_radius', type: 'select', values: selectValues(RADIUS, true, 'Как в теме'), 'default': 'theme' },
            field: { name: 'Углы постеров', description: 'Принудительное скругление углов карточек' },
            onChange: function () { refresh(); }
        });

        Lampa.SettingsApi.addParam({
            component: 'radical_themes',
            param: { name: 'radical_theme_size', type: 'select', values: selectValues(SIZES, true, 'Как в теме'), 'default': 'theme' },
            field: { name: 'Размер постеров', description: 'Масштаб карточек в рядах и сетках' },
            onChange: function () { refresh(); }
        });

        Lampa.SettingsApi.addParam({
            component: 'radical_themes',
            param: { name: 'radical_theme_anim', type: 'trigger', 'default': true },
            field: { name: 'Анимации и Canvas-эффекты', description: 'Матрица, дождь, снег, звёзды, эквалайзер и плавные переходы' },
            onChange: function () { refresh(); }
        });

        Lampa.SettingsApi.addParam({
            component: 'radical_themes',
            param: { name: 'radical_theme_head_icon', type: 'trigger', 'default': true },
            field: { name: 'Кнопка тем в шапке', description: 'Быстрый переход к галерее 50 тем прямо из верхней панели' },
            onChange: function (value) { setHeadIcon(value === true || value === 'true'); }
        });

        Lampa.SettingsApi.addParam({
            component: 'radical_themes',
            param: { type: 'title' },
            field: { name: 'Сброс' }
        });

        Lampa.SettingsApi.addParam({
            component: 'radical_themes',
            param: { name: 'radical_theme_reset', type: 'button' },
            field: { name: 'Вернуть стандартную Lampa', description: 'Отключает скин, эффекты и HUD-панель' },
            onChange: function () {
                document.body.className = (document.body.className || '').split(/\s+/).filter(function (c) {
                    return c && c.indexOf('theme-') !== 0 && c !== 'rt-on' && c !== 'rt-anim' && c !== 'rt-orient-h' && c !== 'rt-orient-v';
                }).join(' ');
                ['data-rt-theme', 'data-rt-orient', 'data-rt-shape', 'data-rt-menu', 'data-rt-head', 'data-rt-btns', 'data-rt-badges'].forEach(function (a) {
                    document.body.removeAttribute(a);
                });
                ['accent', 'accent2', 'bg', 'panel', 'cardBg', 'text', 'radius', 'ring', 'glow', 'title', 'size', 'font'].forEach(function (v) { setVar(v, null); });
                CanvasFX.setMode('none');
                ApiHudEngine.stop();
                var hud = document.getElementById('rt-hud-bar');
                if (hud) hud.style.display = 'none';
                try { localStorage.removeItem(ACTIVE_KEY); } catch (e) {}
                try { Lampa.Noty.show('Оформление сброшено'); } catch (e2) {}
            }
        });
    }

    // =========================================================================
    // ПОДПИСКИ НА ЗВУКИ, РЕСАЙЗ И СТАРТ
    // =========================================================================
    function hasInteractiveAncestor(el) {
        var classes = ['selector', 'card', 'menu__item', 'head__action', 'full-start__button', 'full-start-new__button', 'rt-skin-card', 'rt-gal__chip'];
        var cur = el;
        var depth = 0;
        while (cur && cur.nodeType === 1 && depth < 6) {
            if (cur.classList) {
                for (var i = 0; i < classes.length; i++) {
                    if (cur.classList.contains(classes[i])) return true;
                }
            }
            cur = cur.parentNode;
            depth++;
        }
        return false;
    }

    function bindGlobalInteractionSounds() {
        var unlockOnce = function () { SoundEngine.unlock(); };
        document.addEventListener('pointerdown', unlockOnce, true);
        document.addEventListener('keydown', function (ev) {
            SoundEngine.unlock();
            var k = ev.keyCode;
            if (k === 37 || k === 38 || k === 39 || k === 40) SoundEngine.play('focus');
            else if (k === 13) SoundEngine.play('select');
            else if (k === 27 || k === 8) SoundEngine.play('back');
        }, true);
        document.addEventListener('click', function (ev) {
            var target = ev.target;
            if (!target) return;
            if (hasInteractiveAncestor(target)) SoundEngine.play('select');
        }, true);
    }

    function tryAddMenu() {
        if (window.__lampa_themes_menu__) return true;
        if (!window.Lampa || !Lampa.Menu || typeof Lampa.Menu.addButton !== 'function') return false;
        Lampa.Menu.addButton(ICON_HEAD, '50 Тем', openGallery);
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
                name: 'Radical Themes 3.0',
                description: '50 уникальных скинов в духе Winamp: формы карточек, панели, H/V вариации, звуки и открытые API'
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
            bindGlobalInteractionSounds();
            if (!tryAddMenu()) {
                var tries = 0;
                var tm = setInterval(function () {
                    if (tryAddMenu() || ++tries > 20) clearInterval(tm);
                }, 400);
            }
        };

        if (window.appready) onReady();
        else Lampa.Listener.follow('app', function (e) { if (e && e.type === 'ready') onReady(); });

        window.addEventListener('resize', function () {
            if (storageField('radical_theme_orientation', 'auto') === 'auto') refresh();
        });

        try {
            Lampa.Listener.follow('settings', function (e) {
                if (e && e.name && e.name.indexOf('radical_theme') === 0) refresh();
            });
        } catch (e6) {}

        logInfo('Плагин тем запущен', { version: PLUGIN_VERSION, themes: ORDER.length, active: getSavedTheme() });
        try { Lampa.Noty.show('Темы: загружено ' + ORDER.length + ' уникальных скинов'); } catch (e7) {}
    }

    window.RadicalThemes = {
        apply: applyTheme,
        refresh: refresh,
        list: function () { return ORDER.slice(); },
        current: getSavedTheme,
        orientation: resolveOrientation,
        setOrientation: setOrientation,
        openGallery: openGallery,
        openQuick: openQuickThemeSelect,
        playSound: SoundEngine.play,
        getThemeMeta: function (id) { return THEMES[id] || null; },
        version: PLUGIN_VERSION
    };

    waitForLampa(init);
})();
