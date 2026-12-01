/**
 * Телефон / Планшет + WAP-браузер для Lampa (v2.1.0)
 *
 * • Автоопределение устройства при открытии: на вертикальных экранах
 *   открывается вертикальный смартфон, на горизонтальных (ТВ, монитор, планшет) —
 *   широкий горизонтальный дисплей планшета.
 * • Раздельные настройки оформления: «Цветовые темы» (6 палитр) и
 *   «Устройства» (Авто, Планшет, Смартфон, Кнопочный ретро, КПК / Palmtop).
 * • Закладки WAP-браузера работают прямо внутри интерфейса телефона/планшета
 *   (добавление, редактирование, переименование, зеркала, сортировка, удаление).
 * • Стандартные приложения: WAP-браузер, Закладки, Игры (все 20 игр Games20),
 *   Калькулятор, Заметки, Секундомер, Календарь, Фонарик, Темы и устройства.
 */
(function () {
    'use strict';

    if (window.__lampa_wap_plugin__) return;
    window.__lampa_wap_plugin__ = true;

    var PLUGIN_VERSION = '2.1.0';

    /* ── Журнал: пишем и в консоль, и в общий буфер window.LAMPA_LOGS,
     * чтобы DevLog мог показывать записи только этого плагина ── */
    var LOG_PLUGIN = 'WAP';
    var LOG_PREFIX = '[WAP]';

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

    var SCREEN_PHONE = 'wap_phone';
    var SCREEN_HOME = 'wap_home';
    var SCREEN_PAGE = 'wap_page';
    var STYLE_ID = 'lampa-wap-styles';
    var GAMES_FALLBACK_URL = 'https://sekant242.github.io/tvSA/ladd/games.js';

    var K = {
        bookmarks: 'wap_bookmarks',
        visits: 'wap_visits',
        proxy: 'wap_proxy',
        proxyCustom: 'wap_proxy_custom',
        start: 'wap_start',
        theme: 'wap_phone_theme',
        device: 'wap_phone_device',
        carrier: 'wap_phone_carrier',
        notes: 'wap_phone_notes',
        gamesRecords: 'games20_records'
    };

    // Определяем базовый URL для автоподгрузки соседнего ladd/games.js
    function detectGamesPluginUrl() {
        try {
            var scripts = document.getElementsByTagName('script');
            for (var i = scripts.length - 1; i >= 0; i--) {
                var src = scripts[i] && scripts[i].src ? String(scripts[i].src) : '';
                if (/\/wap\.js(?:[?#]|$)/i.test(src)) {
                    return src.replace(/\/wap\.js([?#].*)?$/i, '/games.js');
                }
            }
        } catch (e) {}
        return GAMES_FALLBACK_URL;
    }

    var GAMES_SCRIPT_URL = detectGamesPluginUrl();

    // =========================================================================
    // СПИСОК ИГР ИЗ ПЛАГИНА GAMES20 (ladd/games.js)
    // =========================================================================
    var GAMES20_CATALOG = [
        { id: 'tetris',    title: 'Тетрис',          emoji: '🧱', desc: 'классические падающие фигуры' },
        { id: 'g2048',     title: '2048',            emoji: '🔢', desc: 'сложи плитку 2048' },
        { id: 'snake',     title: 'Змейка',          emoji: '🐍', desc: 'культовая змейка Nokia' },
        { id: 'arkanoid',  title: 'Арканоид',        emoji: '🏓', desc: 'отбивай мяч и ломай блоки' },
        { id: 'pong',      title: 'Пинг-понг',       emoji: '🎾', desc: 'теннис против компьютера' },
        { id: 'flappy',    title: 'Flappy',          emoji: '🐤', desc: 'пролети между трубами' },
        { id: 'memory',    title: 'Найди пару',      emoji: '🃏', desc: 'тренировка памяти' },
        { id: 'ttt',       title: 'Крестики-нолики', emoji: '❌', desc: 'классика 3×3' },
        { id: 'simon',     title: 'Саймон',          emoji: '🎵', desc: 'повтори последовательность' },
        { id: 'reaction',  title: 'Реакция',         emoji: '⚡', desc: 'проверь скорость ответа' },
        { id: 'whack',     title: 'Ударь крота',     emoji: '🐹', desc: 'успей нажать на крота' },
        { id: 'mines',     title: 'Сапёр',           emoji: '💣', desc: 'разминируй поле' },
        { id: 'invaders',  title: 'Космо-защита',    emoji: '👾', desc: 'отбей атаку пришельцев' },
        { id: 'asteroids', title: 'Астероиды',       emoji: '☄️', desc: 'корабль в поясе астероидов' },
        { id: 'sokoban',   title: 'Сокобан',         emoji: '📦', desc: 'расставь ящики по местам' },
        { id: 'pacman',    title: 'Пакман',          emoji: '🟡', desc: 'лабиринт и привидения' },
        { id: 'bricks2',   title: 'Разрушитель',     emoji: '💥', desc: 'кирпичи и бонусы' },
        { id: 'clicker',   title: 'Тир',             emoji: '🎯', desc: 'стрельба по мишеням' },
        { id: 'stack',     title: 'Башня',           emoji: '🏗', desc: 'ставь блоки ровно' },
        { id: 'guess',     title: 'Угадай число',    emoji: '🔮', desc: 'угадай за минимум попыток' }
    ];

    // Цветовые темы (независимы от выбранного устройства/корпуса)
    var PHONE_THEMES = [
        { id: 'nokia',   name: 'Классический синий',  emoji: '💙', desc: 'глубокий синий градиент и голубой акцент' },
        { id: 'walkman', name: 'Оранжевый неон',      emoji: '🧡', desc: 'тёмный уголь и яркий янтарно-оранжевый' },
        { id: 'matrix',  name: 'Зелёная матрица',     emoji: '💚', desc: 'тёмно-изумрудный экран и неоновый зелёный' },
        { id: 'silver',  name: 'Графит / Серебро',    emoji: '🩶', desc: 'строгий тёмно-серый металлик' },
        { id: 'sunset',  name: 'Закат / Фиолетовый',  emoji: '💜', desc: 'фиолетово-малиновый градиент' },
        { id: 'light',   name: 'Светлый дневной',     emoji: '🤍', desc: 'чистый светлый экран для дневного режима' }
    ];

    // Корпуса / типы устройств (независимы от цветовой темы)
    var PHONE_DEVICES = [
        {
            id: 'auto',
            name: 'Авто по экрану',
            emoji: '📐',
            orientation: 'auto',
            desc: 'вертикальный смартфон на портретных экранах, планшет на горизонтальных'
        },
        {
            id: 'tablet',
            name: 'Планшет (горизонтальный)',
            emoji: '📟',
            orientation: 'landscape',
            desc: 'широкий горизонтальный дисплей, тонкие рамки, сетка 5×2 и 2 колонки'
        },
        {
            id: 'smartphone',
            name: 'Смартфон (вертикальный)',
            emoji: '📱',
            orientation: 'portrait',
            desc: 'современный вертикальный корпус с островком камеры и полосой жестов'
        },
        {
            id: 'nokia',
            name: 'Кнопочный ретро (вертикальный)',
            emoji: '☎️',
            orientation: 'portrait',
            desc: 'классический корпус 2006 года: динамик, LED и зелёная/красная клавиши'
        },
        {
            id: 'cyber',
            name: 'КПК / Palmtop (горизонтальный)',
            emoji: '💻',
            orientation: 'landscape',
            desc: 'широкий ретро-КПК с металлическими рамками и индикатором сети'
        }
    ];

    // =========================================================================
    // КАТАЛОГ ЖИВЫХ СТАРЫХ WAP-САЙТОВ (ИГРЫ, КАРТИНКИ, ПОРТАЛЫ И ЗЕРКАЛА)
    // =========================================================================
    var CATALOG = [
        // ── Игры (Java / J2ME / Symbian / WAP) ──
        {
            url: 'https://oldfag.top/downloads/',
            mirrors: ['https://oldfag.top/'],
            name: 'Oldfag — Java-игры',
            cat: 'Игры',
            emoji: '🕹',
            note: '8500+ Java и Symbian игр со скриншотами'
        },
        {
            url: 'https://sefan.ru/loads/?l=games&new&lan=ru&style=2',
            mirrors: ['https://sefan.ru/loads.php?lan=ru&style=2', 'https://sefan.ru/'],
            name: 'Sefan.RU — Java-игры',
            cat: 'Игры',
            emoji: '🎮',
            note: '7000+ Java-игр по экранам (с 2007)'
        },
        {
            url: 'http://dedomil.net/games/',
            mirrors: ['http://dedomil.net/games/top/page/1', 'http://dedomil.net/games/latest'],
            name: 'Dedomil — Архив игр',
            cat: 'Игры',
            emoji: '👾',
            note: 'легендарный архив JAR/JAD с 2003 года'
        },
        {
            url: 'https://mobile.phoneky.com/games/',
            mirrors: ['https://phoneky.com/games/'],
            name: 'Phoneky — Java-игры',
            cat: 'Игры',
            emoji: '📱',
            note: 'каталог J2ME-игр с превью и рейтингом'
        },
        {
            url: 'https://series40.kiev.ua/',
            mirrors: ['https://series40.kiev.ua/java_games/'],
            name: 'Series40 — Игры Nokia',
            cat: 'Игры',
            emoji: '📟',
            note: 'Java-игры 240×320, 128×160 и темы Nokia'
        },
        {
            url: 'https://www.mobiles24.co/downloads/free-mobile-games',
            mirrors: ['https://www.mobiles24.co/'],
            name: 'Mobiles24 — Java-игры',
            cat: 'Игры',
            emoji: '🎲',
            note: '20 000+ классических игр с 2006 года'
        },
        {
            url: 'https://andrew-lviv.net/downloads2/ru_java-games_games.php',
            mirrors: ['https://andrew-lviv.net/ru/', 'https://andrew-lviv.net/'],
            name: 'Andrew-Lviv — Игры',
            cat: 'Игры',
            emoji: '⚔️',
            note: '28 000+ Java-игр по жанрам (с 2007)'
        },
        {
            url: 'https://seclub.org/main/games/',
            mirrors: ['https://seclub.org/'],
            name: 'SEclub — Онлайн-игры',
            cat: 'Игры',
            emoji: '🛡',
            note: 'WAP-игры портала Sony Ericsson с 2003'
        },
        {
            url: 'https://www.java-ware.net/',
            name: 'Java-Ware — Игры и JAR',
            cat: 'Игры',
            emoji: '☕',
            note: 'Java-игры, Opera Mini и JAR-программы'
        },
        {
            url: 'https://waptrick.com/en/game/',
            mirrors: ['https://waptrick.com/', 'https://waptrick.one/', 'https://waptrick.net/'],
            name: 'Waptrick — Игры',
            cat: 'Игры',
            emoji: '🎯',
            note: 'классический WAP-каталог игр (зеркала)'
        },

        // ── Картинки, обои и GIF-анимации ──
        {
            url: 'https://sefan.ru/loads/?l=oboi&lan=ru&style=2',
            mirrors: ['https://sefan.ru/loads/?l=anim&lan=ru&style=2', 'https://sefan.ru/loads.php?lan=ru&style=2'],
            name: 'Sefan.RU — Картинки',
            cat: 'Картинки',
            emoji: '🖼',
            note: '1 млн+ обоев 128×160, 240×320 и экранов'
        },
        {
            url: 'https://sefan.ru/loads/?l=anim&lan=ru&style=2',
            mirrors: ['https://sefan.ru/loads/?l=oboi&lan=ru&style=2'],
            name: 'Sefan.RU — Анимации',
            cat: 'Картинки',
            emoji: '✨',
            note: 'GIF-анимации и заставки для телефона'
        },
        {
            url: 'https://phoneky.com/wallpapers/',
            mirrors: ['https://mobile.phoneky.com/games/'],
            name: 'Phoneky — Обои',
            cat: 'Картинки',
            emoji: '🎨',
            note: 'тысячи мобильных обоев с превью'
        },
        {
            url: 'https://www.mobiles24.co/downloads/wallpapers',
            mirrors: ['https://www.mobiles24.co/'],
            name: 'Mobiles24 — Обои',
            cat: 'Картинки',
            emoji: '🌄',
            note: '13 500+ мобильных обоев и заставок'
        },
        {
            url: 'https://andrew-lviv.net/downloads2/ru_pictures_index.php',
            mirrors: ['https://andrew-lviv.net/downloads2/ru_animations_index.php', 'https://andrew-lviv.net/ru/'],
            name: 'Andrew-Lviv — Картинки',
            cat: 'Картинки',
            emoji: '📸',
            note: '41 000+ картинок и 16 000+ анимаций'
        },
        {
            url: 'https://series40.kiev.ua/pic/',
            mirrors: ['https://series40.kiev.ua/pic2/', 'https://series40.kiev.ua/'],
            name: 'Series40 — Картинки',
            cat: 'Картинки',
            emoji: '🌺',
            note: 'картинки, заставки 240×320 и темы'
        },
        {
            url: 'https://f.sasisa.cc/foto/',
            mirrors: ['https://m.sasisa.cc/foto/', 'https://m.sasisa.cc/'],
            name: 'Sasisa — Фотоальбомы',
            cat: 'Картинки',
            emoji: '📷',
            note: 'зеркало Foto.SaSiSa.Ru — альбомы с 2005'
        },
        {
            url: 'https://waptrick.com/en/photos_wallpapers/',
            mirrors: ['https://waptrick.com/', 'https://waptrick.one/', 'https://waptrick.net/'],
            name: 'Waptrick — Обои и фото',
            cat: 'Картинки',
            emoji: '🌅',
            note: 'обои, анимации и галерея (зеркала)'
        },

        // ── Легендарные WAP-порталы и каталоги (с зеркалами) ──
        {
            url: 'https://spaces.im/',
            name: 'Spaces (spaces.im)',
            cat: 'Порталы',
            emoji: '🌌',
            note: 'зеркало Spaces.ru — обменник, фото, игры'
        },
        {
            url: 'https://m.sasisa.cc/',
            mirrors: ['https://f.sasisa.cc/foto/'],
            name: 'Sasisa (m.sasisa.cc)',
            cat: 'Порталы',
            emoji: '🔥',
            note: 'зеркало wap.sasisa.ru (2005–2026)'
        },
        {
            url: 'https://my.anwap.love/',
            mirrors: ['https://mm.anwap.media/', 'https://anwap.film/'],
            name: 'AnWap (my.anwap.love)',
            cat: 'Порталы',
            emoji: '🎬',
            note: 'зеркало AnWap — загрузки, игры, фото'
        },
        {
            url: 'https://seclub.org/',
            mirrors: ['https://seclub.org/main/games/'],
            name: 'SEclub.org',
            cat: 'Порталы',
            emoji: '💬',
            note: 'легенда Sony Ericsson: чат, форум, игры'
        },
        {
            url: 'https://dimonvideo.ru/',
            name: 'DimonVideo',
            cat: 'Порталы',
            emoji: '📼',
            note: 'мобильные игры, программы и обменник'
        },
        {
            url: 'https://video.2yxa.mobi/',
            name: '2yxa (2уха)',
            cat: 'Порталы',
            emoji: '🎧',
            note: 'легендарный «2уха»: видео, музыка, файлы'
        },
        {
            url: 'https://mobtop.com/',
            name: 'MobTop — Топ WAP',
            cat: 'Порталы',
            emoji: '🏆',
            note: 'живой рейтинг 100 мобильных WAP-сайтов'
        },
        {
            url: 'https://annimon.com/',
            name: 'aNNiMON',
            cat: 'Порталы',
            emoji: '💻',
            note: 'старое сообщество мобильной Java'
        },

        // ── Поиск ──
        {
            url: 'http://frogfind.com/',
            name: 'FrogFind!',
            cat: 'Поиск',
            emoji: '🐸',
            note: 'ретро-поисковик для старых браузеров'
        },
        {
            url: 'https://lite.duckduckgo.com/lite/',
            name: 'DuckDuckGo Lite',
            cat: 'Поиск',
            emoji: '🔎',
            note: 'лёгкий поиск без тяжёлых скриптов'
        }
    ];

    var STARTER_BOOKMARKS = [
        'https://oldfag.top/downloads/',
        'https://sefan.ru/loads/?l=oboi&lan=ru&style=2',
        'https://spaces.im/',
        'https://m.sasisa.cc/'
    ];

    // =========================================================================
    // ХРАНИЛИЩЕ И УТИЛИТЫ
    // =========================================================================
    function store(name, def) {
        try {
            if (window.Lampa && Lampa.Storage && typeof Lampa.Storage.get === 'function') {
                var v = Lampa.Storage.get(name, def);
                if (typeof v === 'undefined' || v === null) return def;
                return v;
            }
        } catch (e) {}
        return def;
    }

    function field(name, def) {
        try {
            if (window.Lampa && Lampa.Storage && typeof Lampa.Storage.field === 'function') {
                var v = Lampa.Storage.field(name);
                if (typeof v !== 'undefined' && v !== null && v !== '') return v;
            }
        } catch (e) {}
        return def;
    }

    function save(name, value) {
        try {
            if (window.Lampa && Lampa.Storage && typeof Lampa.Storage.set === 'function') {
                Lampa.Storage.set(name, value);
                return;
            }
        } catch (e) {}
        try { localStorage.setItem(name, JSON.stringify(value)); } catch (e2) {}
    }

    function noty(text) {
        try { Lampa.Noty.show(text); } catch (e) { logDebug('Уведомление без Noty: ' + text); }
    }

    function esc(s) {
        return String(s === null || typeof s === 'undefined' ? '' : s)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    function jsString(s) {
        return '"' + String(s === null || typeof s === 'undefined' ? '' : s)
            .replace(/\\/g, '\\\\')
            .replace(/"/g, '\\"')
            .replace(/\r/g, '\\r')
            .replace(/\n/g, '\\n')
            .replace(/</g, '\\u003c')
            .replace(/>/g, '\\u003e')
            .replace(/\u2028/g, '\\u2028')
            .replace(/\u2029/g, '\\u2029') + '"';
    }

    function hostOf(url) {
        var m = /^(?:[a-z]+:)?\/\/([^/:?#]+)/i.exec(String(url || ''));
        return (m ? m[1] : String(url || '')).replace(/^www\./i, '');
    }

    function normalizeUrl(raw) {
        var u = String(raw || '').trim();
        if (!u) return '';
        if (!/^https?:\/\//i.test(u)) u = 'https://' + u;
        return u;
    }

    function pad2(n) {
        var x = parseInt(n, 10) || 0;
        return x < 10 ? ('0' + x) : String(x);
    }

    function findCatalogSite(url) {
        var target = String(url || '');
        for (var i = 0; i < CATALOG.length; i++) {
            if (CATALOG[i].url === target) return CATALOG[i];
        }
        for (var j = 0; j < CATALOG.length; j++) {
            if (CATALOG[j].mirrors && CATALOG[j].mirrors.indexOf(target) >= 0) return CATALOG[j];
        }
        return null;
    }

    function openExternalUrl(url) {
        if (!url || !/^https?:\/\//i.test(String(url))) return false;
        try {
            if (
                window.Lampa
                && Lampa.Platform
                && typeof Lampa.Platform.is === 'function'
                && Lampa.Platform.is('android')
                && typeof window.AndroidJS !== 'undefined'
                && typeof window.AndroidJS.openBrowser === 'function'
            ) {
                window.AndroidJS.openBrowser(url);
                return true;
            }
        } catch (e) {}

        try {
            var w = window.open(url, '_blank', 'noopener,noreferrer');
            if (w) return true;
        } catch (e2) {}

        noty('Откройте вручную: ' + url);
        return false;
    }

    // =========================================================================
    // ДАННЫЕ ТЕЛЕФОНА: ТЕМЫ, ОПЕРАТОР, ЗАМЕТКИ, ИНТЕГРАЦИЯ С GAMES20
    // =========================================================================
    function phoneTheme() {
        var v = store(K.theme, 'nokia');
        for (var i = 0; i < PHONE_THEMES.length; i++) {
            if (PHONE_THEMES[i].id === v) return v;
        }
        return 'nokia';
    }

    function setPhoneTheme(id) {
        save(K.theme, id);
    }

    function detectAutoDevice() {
        var w = 0;
        var h = 0;
        try {
            w = window.innerWidth || (document.documentElement && document.documentElement.clientWidth) || 0;
            h = window.innerHeight || (document.documentElement && document.documentElement.clientHeight) || 0;
        } catch (e) {}

        if (w > 0 && h > 0) {
            return (h > w) ? 'smartphone' : 'tablet';
        }

        try {
            if (window.Lampa && Lampa.Platform && typeof Lampa.Platform.screen === 'function') {
                if (Lampa.Platform.screen('mobile')) return 'smartphone';
            }
        } catch (e2) {}

        return 'tablet';
    }

    function phoneDevice() {
        var v = store(K.device, 'auto');
        for (var i = 0; i < PHONE_DEVICES.length; i++) {
            if (PHONE_DEVICES[i].id === v) return v;
        }
        return 'auto';
    }

    function setPhoneDevice(id) {
        save(K.device, id);
    }

    function resolvedDevice() {
        var pref = phoneDevice();
        return pref === 'auto' ? detectAutoDevice() : pref;
    }

    function isHorizontalDevice(devId) {
        var d = devId || resolvedDevice();
        return d === 'tablet' || d === 'cyber';
    }

    function deviceLabel(devId) {
        var target = devId || resolvedDevice();
        for (var i = 0; i < PHONE_DEVICES.length; i++) {
            if (PHONE_DEVICES[i].id === target) return PHONE_DEVICES[i].name;
        }
        return target;
    }

    function phoneCarrier() {
        var v = String(store(K.carrier, 'tvSA') || '').trim();
        return v ? v.substring(0, 16) : 'tvSA';
    }

    function setPhoneCarrier(name) {
        var clean = String(name || '').trim().substring(0, 16) || 'tvSA';
        save(K.carrier, clean);
        return clean;
    }

    function phoneNotes() {
        var list = store(K.notes, []);
        if (!list || !list.length) return [];
        var out = [];
        for (var i = 0; i < list.length; i++) {
            var n = list[i];
            if (n && typeof n.text === 'string' && n.text.trim()) {
                out.push({
                    id: String(n.id || ('n_' + i)),
                    text: n.text.trim(),
                    updatedAt: parseInt(n.updatedAt, 10) || 0
                });
            }
        }
        return out;
    }

    function savePhoneNotes(list) {
        save(K.notes, list || []);
    }

    function addPhoneNote(text) {
        var clean = String(text || '').trim();
        if (!clean) return false;
        var list = phoneNotes();
        list.unshift({
            id: 'note_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
            text: clean,
            updatedAt: Date.now()
        });
        savePhoneNotes(list);
        logInfo('Заметка сохранена', { total: list.length });
        return true;
    }

    function updatePhoneNote(id, text) {
        var clean = String(text || '').trim();
        if (!clean) return false;
        var list = phoneNotes();
        for (var i = 0; i < list.length; i++) {
            if (list[i].id === id) {
                list[i].text = clean;
                list[i].updatedAt = Date.now();
                savePhoneNotes(list);
                return true;
            }
        }
        return false;
    }

    function deletePhoneNote(id) {
        var list = phoneNotes();
        var next = [];
        for (var i = 0; i < list.length; i++) {
            if (list[i].id !== id) next.push(list[i]);
        }
        if (next.length === list.length) return false;
        savePhoneNotes(next);
        return true;
    }

    function readGamesRecords() {
        var map = store(K.gamesRecords, {});
        if (!map || typeof map !== 'object') return {};
        return map;
    }

    function isGames20Loaded() {
        return !!window.__lampa_games20_plugin__;
    }

    var gamesLoadInFlight = false;
    var gamesLoadCallbacks = [];

    function ensureGames20Loaded(cb) {
        if (isGames20Loaded()) {
            cb(true);
            return;
        }

        gamesLoadCallbacks.push(cb);
        if (gamesLoadInFlight) return;
        gamesLoadInFlight = true;

        function finish(ok) {
            gamesLoadInFlight = false;
            var list = gamesLoadCallbacks.slice(0);
            gamesLoadCallbacks = [];
            for (var i = 0; i < list.length; i++) {
                try { list[i](ok); } catch (e) {}
            }
        }

        function waitUntilReady(attemptsLeft) {
            if (isGames20Loaded()) {
                logInfo('Плагин Games20 успешно подгружен');
                finish(true);
                return;
            }
            if (attemptsLeft <= 0) {
                logWarn('Таймаут ожидания инициализации Games20');
                finish(false);
                return;
            }
            setTimeout(function () { waitUntilReady(attemptsLeft - 1); }, 150);
        }

        logInfo('Автоподгрузка плагина Games20', { url: GAMES_SCRIPT_URL });
        noty('Загружаю модуль игр Games20…');

        try {
            if (window.Lampa && Lampa.Utils && typeof Lampa.Utils.putScriptAsync === 'function') {
                Lampa.Utils.putScriptAsync([GAMES_SCRIPT_URL], function () {
                    waitUntilReady(35);
                });
                return;
            }
        } catch (e) {}

        try {
            var s = document.createElement('script');
            s.type = 'text/javascript';
            s.async = true;
            s.src = GAMES_SCRIPT_URL;
            s.onload = function () { waitUntilReady(35); };
            s.onerror = function () {
                logError('Не удалось загрузить Games20', { url: GAMES_SCRIPT_URL });
                finish(false);
            };
            (document.head || document.documentElement).appendChild(s);
        } catch (e2) {
            logError('Ошибка создания script для Games20', { error: e2.message });
            finish(false);
        }
    }

    function launchGame20(game) {
        if (!game || !game.id) return;
        ensureGames20Loaded(function (ok) {
            if (!ok) {
                noty('Не удалось загрузить плагин Games20 — установите его в Магазине tvSA');
                return;
            }
            logInfo('Запуск игры из телефона', { id: game.id, title: game.title });
            try {
                Lampa.Activity.push({
                    url: '',
                    title: game.title,
                    component: 'games20_play',
                    game_id: game.id
                });
            } catch (e) {
                logError('Не удалось запустить игру', { id: game.id, error: e.message });
                noty('Не удалось запустить игру');
            }
        });
    }

    function openGames20FullList() {
        ensureGames20Loaded(function (ok) {
            if (!ok) {
                noty('Не удалось загрузить плагин Games20');
                return;
            }
            try {
                Lampa.Activity.push({
                    url: '',
                    title: 'Игры',
                    component: 'games20_list'
                });
            } catch (e) { noty('Не удалось открыть список игр'); }
        });
    }

    // =========================================================================
    // ЗАКЛАДКИ (метаданные, редактирование, сортировка, зеркала)
    // =========================================================================
    function normalizeBookmark(raw) {
        if (!raw || !raw.url) return null;
        var url = String(raw.url).trim();
        if (!url) return null;

        var catSite = findCatalogSite(url);
        var mirrors = (raw.mirrors && raw.mirrors.length)
            ? raw.mirrors.slice(0)
            : (catSite && catSite.mirrors ? catSite.mirrors.slice(0) : []);

        return {
            url: url,
            name: String(raw.name || (catSite && catSite.name) || hostOf(url)).trim(),
            note: String(raw.note || (catSite && catSite.note) || hostOf(url)).trim(),
            emoji: String(raw.emoji || (catSite && catSite.emoji) || '⭐'),
            mirrors: mirrors,
            addedAt: parseInt(raw.addedAt, 10) || 0
        };
    }

    function bookmarks() {
        var list = store(K.bookmarks, null);
        if (!list || !list.length) return [];
        var out = [];
        for (var i = 0; i < list.length; i++) {
            var item = normalizeBookmark(list[i]);
            if (item) out.push(item);
        }
        return out;
    }

    function saveBookmarks(list) {
        var clean = [];
        for (var i = 0; i < list.length; i++) {
            var item = normalizeBookmark(list[i]);
            if (item) clean.push(item);
        }
        save(K.bookmarks, clean);
    }

    function findBookmarkIndex(list, url) {
        for (var i = 0; i < list.length; i++) {
            if (list[i].url === url) return i;
        }
        return -1;
    }

    function isBookmarked(url) {
        return findBookmarkIndex(bookmarks(), url) >= 0;
    }

    function addBookmark(site, silent) {
        if (!site || !site.url) return false;
        var list = bookmarks();
        var url = normalizeUrl(site.url);
        if (!url) return false;

        var idx = findBookmarkIndex(list, url);
        if (idx >= 0) {
            if (!silent) noty('Уже в закладках');
            return false;
        }

        var item = normalizeBookmark({
            url: url,
            name: site.name || hostOf(url),
            note: site.note || '',
            emoji: site.emoji || '',
            mirrors: site.mirrors || [],
            addedAt: Date.now()
        });

        list.unshift(item);
        saveBookmarks(list);
        logInfo('Закладка добавлена', { name: item.name, host: hostOf(item.url), total: list.length });
        if (!silent) noty('Добавлено в закладки: ' + item.name);
        return true;
    }

    function removeBookmark(url, silent) {
        var list = bookmarks();
        var idx = findBookmarkIndex(list, url);
        if (idx < 0) return false;
        var removed = list.splice(idx, 1)[0];
        saveBookmarks(list);
        logInfo('Закладка удалена', { name: removed.name, host: hostOf(removed.url), total: list.length });
        if (!silent) noty('Удалено из закладок');
        return true;
    }

    function updateBookmark(oldUrl, patch) {
        var list = bookmarks();
        var idx = findBookmarkIndex(list, oldUrl);
        if (idx < 0) return false;
        var cur = list[idx];
        var nextUrl = patch.url ? normalizeUrl(patch.url) : cur.url;
        if (!nextUrl) return false;

        list[idx] = normalizeBookmark({
            url: nextUrl,
            name: typeof patch.name === 'string' && patch.name.trim() ? patch.name.trim() : cur.name,
            note: typeof patch.note === 'string' ? patch.note.trim() : (nextUrl !== cur.url ? hostOf(nextUrl) : cur.note),
            emoji: patch.emoji || cur.emoji,
            mirrors: patch.mirrors || (nextUrl !== cur.url ? [] : cur.mirrors),
            addedAt: cur.addedAt || Date.now()
        });

        saveBookmarks(list);
        logInfo('Закладка изменена', { name: list[idx].name, host: hostOf(list[idx].url) });
        return true;
    }

    function moveBookmark(url, delta) {
        var list = bookmarks();
        var idx = findBookmarkIndex(list, url);
        if (idx < 0) return false;
        var target = idx + (delta | 0);
        if (target < 0 || target >= list.length || target === idx) return false;

        var item = list.splice(idx, 1)[0];
        list.splice(target, 0, item);
        saveBookmarks(list);
        logDebug('Порядок закладок изменён', { name: item.name, from: idx, to: target });
        return true;
    }

    function toggleBookmark(site) {
        if (!site || !site.url) return false;
        if (isBookmarked(site.url)) {
            removeBookmark(site.url, false);
            return false;
        }
        return addBookmark(site, false);
    }

    function addStarterBookmarks() {
        var added = 0;
        for (var i = STARTER_BOOKMARKS.length - 1; i >= 0; i--) {
            var site = findCatalogSite(STARTER_BOOKMARKS[i]);
            if (site && addBookmark(site, true)) added++;
        }
        if (added > 0) noty('Добавлено закладок: ' + added);
        else noty('Все стартовые закладки уже добавлены');
        return added;
    }

    function visits() { return store(K.visits, {}) || {}; }

    function countVisit(url) {
        var map = visits();
        map[url] = (parseInt(map[url], 10) || 0) + 1;
        save(K.visits, map);
    }

    function topSites(limit) {
        var map = visits();
        var list = [];
        var seen = {};

        for (var i = 0; i < CATALOG.length; i++) {
            var s = CATALOG[i];
            var n = parseInt(map[s.url], 10) || 0;
            list.push({
                url: s.url,
                mirrors: s.mirrors ? s.mirrors.slice(0) : [],
                name: s.name,
                cat: s.cat,
                emoji: s.emoji,
                note: s.note,
                count: n
            });
            seen[s.url] = true;
        }

        var marks = bookmarks();
        for (var b = 0; b < marks.length; b++) {
            if (seen[marks[b].url]) continue;
            list.push({
                url: marks[b].url,
                mirrors: marks[b].mirrors ? marks[b].mirrors.slice(0) : [],
                name: marks[b].name || hostOf(marks[b].url),
                cat: 'Закладки',
                emoji: marks[b].emoji || '⭐',
                note: marks[b].note || hostOf(marks[b].url),
                count: parseInt(map[marks[b].url], 10) || 0
            });
        }

        list.sort(function (a, b2) {
            if (b2.count !== a.count) return b2.count - a.count;
            return 0;
        });

        return list.slice(0, limit || 12);
    }

    // =========================================================================
    // ПРОКСИ И ЗАГРУЗКА СТРАНИЦ
    // =========================================================================
    function hasAndroidNative() {
        try {
            return !!(
                window.Lampa
                && Lampa.Reguest
                && Lampa.Platform
                && typeof Lampa.Platform.is === 'function'
                && Lampa.Platform.is('android')
                && typeof window.AndroidJS !== 'undefined'
                && typeof window.AndroidJS.httpReq === 'function'
            );
        } catch (e) {
            return false;
        }
    }

    function decodeBase64Text(b64, contentType) {
        var bin = '';
        try { bin = atob(String(b64 || '').replace(/\s+/g, '')); } catch (e) { return ''; }

        var charsetMatch = /charset\s*=\s*["']?([a-z0-9._-]+)/i.exec(String(contentType || ''));
        var charset = charsetMatch ? charsetMatch[1].toLowerCase() : 'utf-8';

        if (typeof TextDecoder === 'function' && typeof Uint8Array === 'function') {
            try {
                var bytes = new Uint8Array(bin.length);
                for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
                return new TextDecoder(charset).decode(bytes);
            } catch (e2) {
                try {
                    var bytesUtf = new Uint8Array(bin.length);
                    for (var j = 0; j < bin.length; j++) bytesUtf[j] = bin.charCodeAt(j);
                    return new TextDecoder('utf-8').decode(bytesUtf);
                } catch (e3) {}
            }
        }

        try { return decodeURIComponent(escape(bin)); } catch (e4) { return bin; }
    }

    function unwrapAllOrigins(text) {
        var raw = String(text || '');
        var trimmed = raw.replace(/^\s+/, '');

        if (trimmed.charAt(0) === '{') {
            try {
                var parsed = JSON.parse(raw);
                if (parsed && typeof parsed === 'object' && ('contents' in parsed || 'status' in parsed)) {
                    var st = parsed.status || {};
                    var code = parseInt(st.http_code, 10) || 0;
                    var body = parsed.contents;

                    if (body === null || typeof body === 'undefined') {
                        return { ok: false, reason: code ? ('HTTP ' + code) : 'пустой ответ' };
                    }

                    body = String(body);

                    if (/^data:[^,]*;base64,/i.test(body)) {
                        var header = body.slice(0, body.indexOf(','));
                        var b64 = body.slice(body.indexOf(',') + 1);
                        var decoded = decodeBase64Text(b64, st.content_type || header);
                        if (decoded) body = decoded;
                    }

                    if (code >= 400 && body.replace(/\s+/g, '').length < 300) {
                        return { ok: false, reason: 'HTTP ' + code };
                    }

                    if (!body.replace(/\s+/g, '')) {
                        return { ok: false, reason: 'пустой ответ' };
                    }

                    return { ok: true, text: body, finalUrl: st.url || '' };
                }
            } catch (e) {}
        }

        if (!trimmed) return { ok: false, reason: 'пустой ответ' };
        return { ok: true, text: raw, finalUrl: '' };
    }

    var PROXIES = {
        'native': {
            name: 'Android (напрямую)',
            timeout: 12000,
            build: function (u) { return u; }
        },
        allorigins: {
            name: 'AllOrigins',
            timeout: 12000,
            build: function (u) { return 'https://api.allorigins.win/get?url=' + encodeURIComponent(u); },
            unwrap: unwrapAllOrigins
        },
        corslol: {
            name: 'CORS.lol',
            timeout: 10000,
            build: function (u) { return 'https://api.cors.lol/?url=' + encodeURIComponent(u); }
        },
        codetabs: {
            name: 'CodeTabs',
            timeout: 10000,
            build: function (u) { return 'https://api.codetabs.com/v1/proxy?quest=' + encodeURIComponent(u); }
        },
        direct: {
            name: 'Напрямую',
            timeout: 8000,
            build: function (u) { return u; }
        }
    };

    var AUTO_ORDER = ['allorigins', 'corslol', 'codetabs', 'direct'];
    var proxyMemory = '';

    function proxyMode() {
        var v = field(K.proxy, 'auto');

        if (typeof v === 'string' && PROXIES[v]) return v;
        if (typeof v === 'string' && v === 'custom') return 'custom';
        if (typeof v === 'string' && /^https?:\/\//i.test(v)) return 'custom';

        return 'auto';
    }

    function proxyCustomPrefix() {
        var custom = field(K.proxyCustom, '');
        custom = String(custom === null || typeof custom === 'undefined' ? '' : custom).trim();

        if (custom) return custom;

        var old = field(K.proxy, '');
        if (typeof old === 'string' && /^https?:\/\//i.test(old)) return old;

        return '';
    }

    function buildProxyUrl(id, url) {
        if (id === 'custom') {
            var prefix = proxyCustomPrefix();
            if (!prefix) return url;
            if (prefix.indexOf('{url}') >= 0) return prefix.split('{url}').join(encodeURIComponent(url));
            return prefix.replace(/\/+$/, '') + '/' + url;
        }

        var proxy = PROXIES[id];
        return proxy ? proxy.build(url) : url;
    }

    function proxyQueue() {
        var pm = proxyMode();

        if (pm === 'custom') return ['custom'];
        if (pm !== 'auto') return [pm];

        var queue = AUTO_ORDER.slice(0);
        if (hasAndroidNative()) queue.unshift('native');

        if (proxyMemory && queue.indexOf(proxyMemory) > 0) {
            queue = [proxyMemory].concat(queue.filter(function (id) { return id !== proxyMemory; }));
        }
        return queue;
    }

    // =========================================================================
    // HTTP
    // =========================================================================
    function nativeGet(url, opts, cb) {
        opts = opts || {};
        var finished = false;
        var timer = null;
        var net = null;

        function done(err, status, text) {
            if (finished) return;
            finished = true;
            if (timer) { clearTimeout(timer); timer = null; }
            try { if (net && typeof net.clear === 'function') net.clear(); } catch (e) {}
            try { cb(err, status, text); } catch (e2) { logError('Ошибка в обработчике native WAP', { host: hostOf(url), error: e2.message }); }
        }

        if (!hasAndroidNative()) {
            done(new Error('native unavailable'), 0, '');
            return { abort: function () {} };
        }

        try {
            net = new Lampa.Reguest();
            var ms = opts.timeout || 12000;
            if (typeof net.timeout === 'function') net.timeout(ms);

            timer = setTimeout(function () {
                done(new Error('timeout'), 0, '');
            }, ms + 1500);

            net.native(
                url,
                function (data) {
                    var str = typeof data === 'string' ? data : (data ? JSON.stringify(data) : '');
                    done(null, str ? 200 : 0, str);
                },
                function (err) {
                    var status = (err && (err.status || err.decode_code)) || 0;
                    var msg = (err && (err.decode_error || err.responseText || err.message)) || 'native error';
                    done(new Error(String(msg)), status, '');
                },
                false,
                { dataType: 'text', timeout: ms }
            );
        } catch (e3) {
            done(e3, 0, '');
        }

        return {
            abort: function () {
                finished = true;
                if (timer) { clearTimeout(timer); timer = null; }
                try { if (net && typeof net.clear === 'function') net.clear(); } catch (e4) {}
            }
        };
    }

    function httpGet(url, opts, cb) {
        opts = opts || {};
        if (typeof window.__wap_loader__ === 'function') {
            try { return window.__wap_loader__(url, opts, cb); } catch (e) { return cb(e, 0, ''); }
        }

        if (opts.useNative) {
            return nativeGet(url, opts, cb);
        }

        var xhr = new XMLHttpRequest();
        var finished = false;

        function done(err, status, text) {
            if (finished) return;
            finished = true;
            try { cb(err, status, text); } catch (e) { logError('Ошибка в обработчике ответа WAP', { host: hostOf(url), error: e.message }); }
        }

        try {
            xhr.open('GET', url, true);
            xhr.timeout = opts.timeout || 12000;
            xhr.responseType = 'text';
        } catch (e2) { return cb(e2, 0, ''); }

        xhr.onload = function () { done(null, xhr.status, xhr.responseText || ''); };
        xhr.onerror = function () { done(new Error('network'), 0, ''); };
        xhr.ontimeout = function () { done(new Error('timeout'), 0, ''); };

        try { xhr.send(); } catch (e3) { done(e3, 0, ''); }

        return xhr;
    }

    function fetchThroughChain(url, ok, fail) {
        var queue = proxyQueue();
        var tried = [];
        var cancelled = false;
        var currentReq = null;

        function attempt(index) {
            if (cancelled) return;

            if (index >= queue.length) {
                return fail('Проверены: ' + (tried.join(', ') || '—') + '.');
            }

            var id = queue[index];
            var proxy = PROXIES[id];
            var label = id === 'custom' ? 'свой прокси' : (proxy ? proxy.name : id);
            var target = buildProxyUrl(id, url);
            var timeout = (proxy && proxy.timeout) || 12000;
            var started = Date.now();

            logDebug('Загрузка через ' + label, { host: hostOf(url) });

            currentReq = httpGet(target, { timeout: timeout, useNative: id === 'native', proxyId: id }, function (err, status, text) {
                if (cancelled) return;
                currentReq = null;

                if (!err && status && status < 400 && text) {
                    var body = text;
                    var finalUrl = url;

                    if (proxy && typeof proxy.unwrap === 'function') {
                        var unwrapped = proxy.unwrap(text);
                        if (!unwrapped.ok) {
                            logWarn('Ответ отклонён (' + label + ')', {
                                host: hostOf(url),
                                reason: unwrapped.reason,
                                ms: Date.now() - started
                            });
                            tried.push(label + ' (' + unwrapped.reason + ')');
                            attempt(index + 1);
                            return;
                        }
                        body = unwrapped.text;
                        if (unwrapped.finalUrl && /^https?:\/\//i.test(unwrapped.finalUrl)) {
                            finalUrl = unwrapped.finalUrl;
                        }
                    } else if (!String(body).replace(/\s+/g, '')) {
                        tried.push(label + ' (пустой ответ)');
                        attempt(index + 1);
                        return;
                    }

                    if (PROXIES[id]) proxyMemory = id;
                    logInfo('Страница получена', {
                        host: hostOf(url),
                        via: label,
                        status: status,
                        bytes: body.length,
                        ms: Date.now() - started
                    });
                    return ok(body, label, finalUrl);
                }

                logWarn('Загрузка не удалась через ' + label, {
                    host: hostOf(url),
                    status: status,
                    error: err && err.message,
                    ms: Date.now() - started
                });

                tried.push(label + (err ? (err.message === 'timeout' ? ' (таймаут)' : ' (нет ответа)') : ' (' + status + ')'));
                attempt(index + 1);
            });
        }

        attempt(0);

        return {
            abort: function () {
                cancelled = true;
                try { if (currentReq && typeof currentReq.abort === 'function') currentReq.abort(); } catch (e) {}
                currentReq = null;
            }
        };
    }

    // =========================================================================
    // ПОДГОТОВКА ВИЗУАЛЬНОЙ HTML-СТРАНИЦЫ ДЛЯ БЕЗОПАСНОГО ВСТРОЕННОГО ОКНА
    // =========================================================================
    function decodeEntities(text) {
        return String(text || '')
            .replace(/&nbsp;/g, ' ')
            .replace(/&amp;/g, '&')
            .replace(/&quot;/g, '"')
            .replace(/&#39;|&apos;/g, "'")
            .replace(/&lt;/g, '<')
            .replace(/&gt;/g, '>')
            .replace(/&mdash;/g, '—')
            .replace(/&ndash;/g, '–')
            .replace(/&hellip;/g, '…')
            .replace(/&laquo;/g, '«')
            .replace(/&raquo;/g, '»')
            .replace(/&#x([0-9a-f]+);/gi, function (m, hex) {
                var code = parseInt(hex, 16);
                return isNaN(code) ? m : String.fromCharCode(code);
            })
            .replace(/&#(\d+);/g, function (m, code) {
                var n = parseInt(code, 10);
                return isNaN(n) ? m : String.fromCharCode(n);
            });
    }

    function extractHtmlTitle(html) {
        var m = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(String(html || ''));
        if (!m) return '';
        return decodeEntities(m[1].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim().substring(0, 120);
    }

    function frameBridgeScript(token, baseUrl) {
        return '<script data-wap-bridge="1">(function(){'
            + 'var T=' + jsString(token) + ',B=' + jsString(baseUrl) + ';'
            + 'var focusIdx=-1,focusEl=null;'
            + 'function abs(u){'
            + '  if(!u)return "";'
            + '  var h=String(u).replace(/^\\s+|\\s+$/g,"");'
            + '  if(!h||h.charAt(0)==="#"||/^(javascript:|mailto:|tel:|data:|blob:)/i.test(h))return "";'
            + '  try{var a=document.createElement("a");a.href=h;return a.href||"";}catch(e){return h;}'
            + '}'
            + 'function nav(u,t){'
            + '  if(!u||!/^https?:\\/\\//i.test(u))return;'
            + '  try{window.parent.postMessage({wapNav:T,url:u,title:String(t||"").slice(0,120)},"*");}catch(e){}'
            + '}'
            + 'function reportTop(){'
            + '  var y=window.pageYOffset||(document.documentElement&&document.documentElement.scrollTop)||(document.body&&document.body.scrollTop)||0;'
            + '  try{window.parent.postMessage({wapScrollState:T,atTop:y<=4,hasFocus:!!focusEl,focusIdx:focusIdx},"*");}catch(e){}'
            + '}'
            + 'function clickables(){'
            + '  var list=document.querySelectorAll("a[href],input[type=text],input[type=search],input[type=submit],button");'
            + '  var out=[];'
            + '  for(var i=0;i<list.length;i++){'
            + '    var el=list[i];'
            + '    if(el.tagName==="A"){'
            + '      var r=el.getAttribute("href")||"";'
            + '      if(!r||r.charAt(0)==="#"||/^(javascript:|mailto:|tel:)/i.test(r))continue;'
            + '    }'
            + '    if(el.offsetWidth===0&&el.offsetHeight===0)continue;'
            + '    out.push(el);'
            + '  }'
            + '  return out;'
            + '}'
            + 'function setFocus(idx){'
            + '  var items=clickables();'
            + '  if(focusEl&&focusEl.classList)focusEl.classList.remove("wap-remote-focus");'
            + '  if(!items.length||idx<0){focusIdx=-1;focusEl=null;reportTop();return false;}'
            + '  if(idx>=items.length)idx=items.length-1;'
            + '  focusIdx=idx;focusEl=items[idx];'
            + '  if(focusEl.classList)focusEl.classList.add("wap-remote-focus");'
            + '  try{focusEl.scrollIntoView({block:"center",inline:"nearest"});}catch(e){try{focusEl.scrollIntoView(false);}catch(e2){}}'
            + '  reportTop();return true;'
            + '}'
            + 'function submitForm(f){'
            + '  var act=abs(f.getAttribute("action")||B)||B;'
            + '  var parts=[],els=f.elements||[];'
            + '  for(var i=0;i<els.length;i++){'
            + '    var c=els[i];'
            + '    if(!c.name||c.disabled)continue;'
            + '    var tp=String(c.type||"").toLowerCase();'
            + '    if((tp==="checkbox"||tp==="radio")&&!c.checked)continue;'
            + '    if(tp==="submit"||tp==="button"||tp==="reset"||tp==="file")continue;'
            + '    parts.push(encodeURIComponent(c.name)+"="+encodeURIComponent(c.value||""));'
            + '  }'
            + '  var sep=act.indexOf("?")>=0?"&":"?";'
            + '  nav(parts.length?(act+sep+parts.join("&")):act,document.title||"");'
            + '}'
            + 'function activateEl(el){'
            + '  if(!el)return false;'
            + '  if(el.tagName==="A"){'
            + '    var href=abs(el.getAttribute("href")||"");'
            + '    if(!href)return false;'
            + '    var img=el.querySelector?el.querySelector("img[alt]"):null;'
            + '    var txt=(el.textContent||el.innerText||(img&&img.getAttribute("alt"))||"").replace(/\\s+/g," ").replace(/^\\s+|\\s+$/g,"");'
            + '    nav(href,txt);return true;'
            + '  }'
            + '  if(el.tagName==="INPUT"&&(el.type==="text"||el.type==="search"||!el.type)){'
            + '    try{window.parent.postMessage({wapInput:T,name:el.name||"",value:el.value||"",placeholder:el.placeholder||""},"*");}catch(e){}'
            + '    return true;'
            + '  }'
            + '  if(el.form){submitForm(el.form);return true;}'
            + '  return false;'
            + '}'
            + 'document.addEventListener("click",function(ev){'
            + '  var el=ev.target;'
            + '  while(el&&el.nodeType===1&&el.tagName!=="A")el=el.parentNode;'
            + '  if(!el||el.tagName!=="A")return;'
            + '  var raw=el.getAttribute("href")||"";'
            + '  if(raw.charAt(0)==="#")return;'
            + '  var href=abs(raw);'
            + '  if(!href)return;'
            + '  ev.preventDefault();'
            + '  activateEl(el);'
            + '},true);'
            + 'document.addEventListener("submit",function(ev){'
            + '  var f=ev.target;'
            + '  if(!f||f.tagName!=="FORM")return;'
            + '  ev.preventDefault();'
            + '  submitForm(f);'
            + '},true);'
            + 'window.addEventListener("message",function(ev){'
            + '  var d=ev&&ev.data;'
            + '  if(!d)return;'
            + '  if(d.wapScroll===T){'
            + '    try{window.scrollBy(0,Number(d.dy)||0);}catch(e){}'
            + '    reportTop();return;'
            + '  }'
            + '  if(d.wapStep===T){'
            + '    var dir=Number(d.dir)||1;'
            + '    var items=clickables();'
            + '    if(!items.length){try{window.scrollBy(0,dir*180);}catch(e){}reportTop();return;}'
            + '    if(dir<0&&focusIdx<=0){'
            + '      setFocus(-1);'
            + '      try{window.parent.postMessage({wapTopBar:T},"*");}catch(e){}'
            + '      return;'
            + '    }'
            + '    setFocus(focusIdx<0?0:(focusIdx+dir));return;'
            + '  }'
            + '  if(d.wapEnter===T){'
            + '    if(!activateEl(focusEl)){'
            + '      try{window.parent.postMessage({wapNeedMenu:T},"*");}catch(e){}'
            + '    }'
            + '    return;'
            + '  }'
            + '  if(d.wapDigit===T){'
            + '    var items2=clickables();'
            + '    var k=(Number(d.num)||1)-1;'
            + '    if(items2[k])activateEl(items2[k]);'
            + '    return;'
            + '  }'
            + '  if(d.wapFillInput===T&&focusEl&&focusEl.tagName==="INPUT"){'
            + '    focusEl.value=String(d.value||"");'
            + '    if(focusEl.form)submitForm(focusEl.form);'
            + '    return;'
            + '  }'
            + '  if(d.wapClearFocus===T){setFocus(-1);}'
            + '},false);'
            + 'window.addEventListener("scroll",reportTop,false);'
            + '})();</script>';
    }

    function prepareFrameHtml(raw, baseUrl, fallbackTitle, token) {
        var text = String(raw || '');
        var isHtml = /<html|<body|<!doctype|<head|<title\b|<table|<div\b|<p[\s>]|<a\b|<img\b|<h[1-6][\s>]/i.test(text);

        var html = text;
        if (!isHtml) {
            html = '<!doctype html><html><head><meta charset="utf-8"><title>' + esc(fallbackTitle || hostOf(baseUrl)) + '</title>'
                + '<style>body{font-family:sans-serif;background:#fff;color:#111;margin:16px}pre{white-space:pre-wrap;font-family:ui-monospace,Consolas,monospace;font-size:14px;line-height:1.45;background:#f5f6f8;padding:12px;border-radius:8px}</style>'
                + '</head><body><pre>' + esc(text) + '</pre></body></html>';
        }

        html = html
            .replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, '')
            .replace(/<script\b[^>]*\/?>/gi, '')
            .replace(/<\/?noscript\b[^>]*>/gi, '')
            .replace(/<iframe\b[^>]*>[\s\S]*?<\/iframe\s*>/gi, '')
            .replace(/<iframe\b[^>]*\/?>/gi, '')
            .replace(/<object\b[^>]*>[\s\S]*?<\/object\s*>/gi, '')
            .replace(/<embed\b[^>]*\/?>/gi, '')
            .replace(/<base\b[^>]*>/gi, '')
            .replace(/<meta\b[^>]*http-equiv\s*=\s*["']?(?:content-security-policy|x-frame-options|refresh)["']?[^>]*>/gi, '');

        html = html.replace(/<([a-z][a-z0-9-]*)\b([^>]*)>/gi, function (whole, tag, attrs) {
            if (!attrs) return whole;
            var cleaned = attrs
                .replace(/\s+on[a-z]+\s*=\s*"[^"]*"/gi, '')
                .replace(/\s+on[a-z]+\s*=\s*'[^']*'/gi, '')
                .replace(/\s+on[a-z]+\s*=\s*[^\s"'>]+/gi, '')
                .replace(/\s+target\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'>]+)/gi, '')
                .replace(/\b(href|action|formaction)\s*=\s*"\s*(?:javascript|vbscript):[^"]*"/gi, '$1="#"')
                .replace(/\b(href|action|formaction)\s*=\s*'\s*(?:javascript|vbscript):[^']*'/gi, '$1=\'#\'')
                .replace(/\b(href|action|formaction)\s*=\s*(?:javascript|vbscript):[^\s"'>]+/gi, '$1="#"');
            return '<' + tag + cleaned + '>';
        });

        var headInject = '<meta charset="utf-8">'
            + '<meta name="referrer" content="no-referrer">'
            + '<meta name="viewport" content="width=device-width,initial-scale=1">'
            + '<base href="' + esc(baseUrl) + '">'
            + '<style data-wap-base="1">'
            + 'html,body{max-width:100%;overflow-x:hidden;word-wrap:break-word;box-sizing:border-box}'
            + 'body{background:#fff;color:#111;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;line-height:1.45;margin:10px}'
            + 'img,video,table,pre{max-width:100%;height:auto}a{cursor:pointer}'
            + '.wap-remote-focus{outline:3px solid #22c55e !important;outline-offset:2px !important;background:rgba(34,197,94,0.18) !important;border-radius:4px !important}'
            + '</style>';

        if (/<head\b[^>]*>/i.test(html)) {
            html = html.replace(/<head\b[^>]*>/i, function (m) { return m + headInject; });
        } else if (/<html\b[^>]*>/i.test(html)) {
            html = html.replace(/<html\b[^>]*>/i, function (m) { return m + '<head>' + headInject + '</head>'; });
        } else {
            html = '<!doctype html><html><head>' + headInject + '</head><body>' + html + '</body></html>';
        }

        var bridge = frameBridgeScript(token || 'wap', baseUrl);
        if (/<\/body\s*>/i.test(html)) {
            html = html.replace(/<\/body\s*>/i, bridge + '</body>');
        } else if (/<\/html\s*>/i.test(html)) {
            html = html.replace(/<\/html\s*>/i, bridge + '</html>');
        } else {
            html += bridge;
        }

        return html;
    }

    // =========================================================================
    // СТИЛИ (ЛАУНЧЕР ТЕЛЕФОНА + СТАНДАРТНЫЕ ПРИЛОЖЕНИЯ + WAP-БРАУЗЕР)
    // =========================================================================
    function baseCSS() {
        return [
            /* ── Общие экраны WAP ── */
            '.wap-screen{display:flex;flex-direction:column;height:100%;width:100%;box-sizing:border-box;padding:1.1em 1.3em;overflow:hidden}',
            '.wap-head{display:flex;align-items:baseline;gap:0.9em;flex-wrap:wrap;margin-bottom:0.65em}',
            '.wap-title{font-size:1.45em;font-weight:600}',
            '.wap-sub{font-size:0.8em;opacity:0.58}',
            '.wap-hint{font-size:0.76em;opacity:0.45;margin-left:auto}',
            '.wap-chips{display:flex;gap:0.4em;flex-wrap:wrap;margin-bottom:0.65em}',
            '.wap-chip{padding:0.35em 0.8em;border-radius:2em;background:rgba(255,255,255,0.07);font-size:0.82em;cursor:pointer;border:0.12em solid transparent}',
            '.wap-chip--active{background:rgba(255,255,255,0.16);font-weight:600}',
            '.wap-chip.focus{background:rgba(255,255,255,0.22);border-color:var(--wap-accent,#fff)}',
            '.wap-actions{display:flex;gap:0.45em;flex-wrap:wrap;margin-bottom:0.65em}',
            '.wap-tiles{display:flex;flex-wrap:wrap;align-content:flex-start;overflow-y:auto;flex:1;min-height:0}',
            '.wap-tile{position:relative;width:calc(25% - 0.7em);margin:0.35em;box-sizing:border-box;padding:0.8em;border-radius:1em;',
            '  background:rgba(255,255,255,0.06);border:0.14em solid transparent;cursor:pointer;',
            '  transition:transform 0.15s ease,background 0.15s ease,border-color 0.15s ease}',
            '.wap-tile.focus{background:rgba(255,255,255,0.15);border-color:var(--wap-accent,#fff);transform:scale(1.04)}',
            '.wap-tile__num{position:absolute;top:0.4em;right:0.55em;font-size:0.72em;opacity:0.45}',
            '.wap-tile__emoji{font-size:1.7em;line-height:1.1}',
            '.wap-tile__name{margin-top:0.4em;font-size:0.92em;line-height:1.25;font-weight:500}',
            '.wap-tile__note{font-size:0.73em;opacity:0.55;margin-top:0.22em;line-height:1.25;overflow:hidden;text-overflow:ellipsis}',
            '.wap-tile__badges{position:absolute;bottom:0.4em;right:0.55em;font-size:0.78em;opacity:0.85;display:flex;gap:0.25em}',
            '.wap-empty{padding:1.5em 0.5em;opacity:0.65;line-height:1.5;max-width:40em}',
            '.wap-frame{border:0;width:100%;flex:1;min-height:0;border-radius:0.8em;background:#fff}',
            '.wap-notice{padding:1em 1.2em;border-radius:0.8em;background:rgba(255,255,255,0.07);margin-bottom:0.8em;font-size:0.9em;line-height:1.45}',
            '.wap-bar{display:flex;gap:0.4em;flex-wrap:wrap;margin-bottom:0.6em}',
            '.wap-btn{padding:0.42em 0.9em;border-radius:0.7em;background:rgba(255,255,255,0.08);font-size:0.82em;cursor:pointer;border:0.12em solid transparent}',
            '.wap-btn--accent{background:rgba(78,225,160,0.16)}',
            '.wap-btn.focus{background:rgba(255,255,255,0.2);border-color:var(--wap-accent,#fff)}',
            '.wap-err-actions{display:flex;flex-direction:column;gap:0.4em;max-width:34em}',

            /* ── Оболочка устройства (Устройства: Планшет / Смартфон / Кнопочный / КПК) ── */
            '.wph-wrap{display:flex;align-items:center;justify-content:center;width:100%;height:100%;box-sizing:border-box;padding:0.75em 1.1em;overflow:hidden}',
            '.wph-chassis{display:flex;flex-direction:column;width:min(31em,94vw);height:min(92vh,47em);max-height:100%;',
            '  background:linear-gradient(165deg,#2b303a 0%,#181b22 48%,#111319 100%);',
            '  border-radius:2em;padding:0.75em 0.85em 0.65em;box-sizing:border-box;',
            '  border:0.14em solid rgba(255,255,255,0.16);box-shadow:0 1.4em 3.6em rgba(0,0,0,0.65),inset 0 0.08em 0 rgba(255,255,255,0.2);',
            '  transition:width 0.2s ease,height 0.2s ease,border-radius 0.2s ease}',

            /* Горизонтальный планшет */
            '.wph-chassis[data-device="tablet"]{flex-direction:row;align-items:stretch;width:min(62em,95vw);height:min(88vh,40em);',
            '  border-radius:1.65em;padding:0.7em 0.9em;background:linear-gradient(145deg,#22262e 0%,#14171d 55%,#0e1015 100%)}',
            '.wph-chassis[data-device="tablet"] .wph-top{flex-direction:column;justify-content:center;padding:0 0.6em 0 0.1em;gap:0.7em}',
            '.wph-chassis[data-device="tablet"] .wph-speaker{width:0.55em;height:0.55em;border-radius:50%;background:radial-gradient(circle,#38bdf8 15%,#0b1320 65%)}',
            '.wph-chassis[data-device="tablet"] .wph-led{display:none}',
            '.wph-chassis[data-device="tablet"] .wph-brand{display:none}',
            '.wph-chassis[data-device="tablet"] .wph-hwbar{flex-direction:column;justify-content:center;padding:0 0.1em 0 0.6em;gap:0.5em}',
            '.wph-chassis[data-device="tablet"] .wph-hw-call,.wph-chassis[data-device="tablet"] .wph-hw-end{display:none}',
            '.wph-chassis[data-device="tablet"] .wph-hw-dpad{width:0.35em;height:4.4em;padding:0;border-radius:0.4em;font-size:0;background:rgba(255,255,255,0.25);border:0}',

            /* Горизонтальный КПК / Palmtop */
            '.wph-chassis[data-device="cyber"]{flex-direction:row;align-items:stretch;width:min(58em,95vw);height:min(86vh,39em);',
            '  border-radius:1.25em;padding:0.75em 0.95em;background:linear-gradient(150deg,#3d4452 0%,#242934 52%,#171b22 100%);',
            '  border-color:rgba(148,163,184,0.35)}',
            '.wph-chassis[data-device="cyber"] .wph-top{flex-direction:column;justify-content:space-between;padding:0.5em 0.65em 0.5em 0.1em}',
            '.wph-chassis[data-device="cyber"] .wph-speaker{width:0.38em;height:3.8em;border-radius:0.25em}',
            '.wph-chassis[data-device="cyber"] .wph-brand{position:static;writing-mode:vertical-rl;transform:rotate(180deg);letter-spacing:0.24em}',
            '.wph-chassis[data-device="cyber"] .wph-hwbar{flex-direction:column;justify-content:center;padding:0 0.1em 0 0.65em;gap:0.75em}',
            '.wph-chassis[data-device="cyber"] .wph-hw-call,.wph-chassis[data-device="cyber"] .wph-hw-end{width:0.65em;height:2.2em}',
            '.wph-chassis[data-device="cyber"] .wph-hw-dpad{padding:0.55em 0.32em;border-radius:0.8em;font-size:0.65em;writing-mode:vertical-rl}',

            /* Современный вертикальный смартфон */
            '.wph-chassis[data-device="smartphone"]{width:min(28.5em,94vw);height:min(92vh,48em);border-radius:2.35em;padding:0.65em 0.65em 0.55em;',
            '  background:linear-gradient(170deg,#1e222b 0%,#12151c 60%,#0c0e13 100%)}',
            '.wph-chassis[data-device="smartphone"] .wph-top{padding:0.15em 0 0.45em}',
            '.wph-chassis[data-device="smartphone"] .wph-led,.wph-chassis[data-device="smartphone"] .wph-brand{display:none}',
            '.wph-chassis[data-device="smartphone"] .wph-speaker{width:4.4em;height:0.68em;border-radius:1em;background:#05070b;border-color:rgba(255,255,255,0.08)}',
            '.wph-chassis[data-device="smartphone"] .wph-hwbar{justify-content:center;padding:0.45em 0 0.08em}',
            '.wph-chassis[data-device="smartphone"] .wph-hw-call,.wph-chassis[data-device="smartphone"] .wph-hw-end{display:none}',
            '.wph-chassis[data-device="smartphone"] .wph-hw-dpad{width:6.8em;height:0.3em;padding:0;font-size:0;border:0;background:rgba(255,255,255,0.38)}',

            /* Классический кнопочный ретро-телефон */
            '.wph-chassis[data-device="nokia"]{width:min(32em,94vw);height:min(92vh,46em);border-radius:2em;padding:0.75em 0.9em 0.7em}',

            '.wph-top{display:flex;align-items:center;justify-content:center;gap:0.8em;padding:0.1em 0 0.55em;position:relative;flex-shrink:0}',
            '.wph-led{width:0.45em;height:0.45em;border-radius:50%;background:#4ee1a0;box-shadow:0 0 0.6em #4ee1a0}',
            '.wph-speaker{width:5.4em;height:0.38em;border-radius:0.3em;background:rgba(0,0,0,0.6);border:0.06em solid rgba(255,255,255,0.12)}',
            '.wph-brand{font-size:0.68em;letter-spacing:0.22em;text-transform:uppercase;opacity:0.55;font-weight:700;position:absolute;right:0.6em}',

            /* ── LCD-экран и Цветовые темы (независимы от устройства) ── */
            '.wph-lcd{display:flex;flex-direction:column;flex:1;min-width:0;min-height:0;border-radius:1.05em;overflow:hidden;',
            '  border:0.16em solid rgba(0,0,0,0.65);box-shadow:inset 0 0 1.2em rgba(0,0,0,0.45);position:relative;color:#fff;',
            '  --wph-accent:#5ec8ff;--wph-card:rgba(255,255,255,0.1);--wph-card-focus:rgba(94,200,255,0.28)}',
            '.wph-lcd[data-theme="nokia"]{background:linear-gradient(175deg,#13427e 0%,#0b2852 52%,#081936 100%);--wph-accent:#63d2ff}',
            '.wph-lcd[data-theme="walkman"]{background:linear-gradient(175deg,#2a190c 0%,#18100a 52%,#0e0a08 100%);--wph-accent:#ff8a24;--wph-card-focus:rgba(255,138,36,0.3)}',
            '.wph-lcd[data-theme="matrix"]{background:linear-gradient(175deg,#0b2919 0%,#061a10 55%,#04110a 100%);color:#d2ffdf;--wph-accent:#4ee1a0;--wph-card-focus:rgba(78,225,160,0.26)}',
            '.wph-lcd[data-theme="silver"]{background:linear-gradient(175deg,#2d333d 0%,#1d2128 55%,#13161b 100%);--wph-accent:#d9e2ef;--wph-card-focus:rgba(217,226,239,0.22)}',
            '.wph-lcd[data-theme="sunset"]{background:linear-gradient(175deg,#4d1b5c 0%,#2b1342 52%,#170d2b 100%);--wph-accent:#ff79c6;--wph-card-focus:rgba(255,121,198,0.28)}',
            '.wph-lcd[data-theme="light"]{background:linear-gradient(175deg,#eef3fb 0%,#e2eaf6 55%,#d7e2f2 100%);color:#132033;',
            '  --wph-accent:#1d6ff2;--wph-card:rgba(19,32,51,0.08);--wph-card-focus:rgba(29,111,242,0.22)}',
            '.wph-lcd[data-theme="light"] .wph-status{background:rgba(19,32,51,0.12)}',
            '.wph-lcd[data-theme="light"] .wph-appbar{background:rgba(19,32,51,0.07);border-bottom-color:rgba(19,32,51,0.12)}',
            '.wph-lcd[data-theme="light"] .wph-softkeys{background:rgba(19,32,51,0.12);border-top-color:rgba(19,32,51,0.14)}',
            '.wph-lcd[data-theme="light"] .wph-pill{background:rgba(19,32,51,0.09)}',
            '.wph-lcd[data-theme="light"] .wph-calc-disp,.wph-lcd[data-theme="light"] .wph-sw-box{background:rgba(19,32,51,0.1)}',
            '.wph-lcd[data-theme="light"] .wph-icon__badge{background:rgba(19,32,51,0.14)}',
            '.wph-lcd[data-theme="light"] .wph-calc-key--eq{color:#fff}',

            /* Статус-бар телефона */
            '.wph-status{display:flex;align-items:center;gap:0.55em;padding:0.38em 0.8em;background:rgba(0,0,0,0.36);font-size:0.78em;font-weight:600;flex-shrink:0}',
            '.wph-sig{display:inline-flex;align-items:flex-end;gap:0.12em;height:0.85em}',
            '.wph-sig i{display:block;width:0.18em;background:var(--wph-accent);border-radius:0.06em}',
            '.wph-sig i:nth-child(1){height:28%}.wph-sig i:nth-child(2){height:50%}.wph-sig i:nth-child(3){height:75%}.wph-sig i:nth-child(4){height:100%}',
            '.wph-net{padding:0.06em 0.34em;border-radius:0.25em;background:rgba(255,255,255,0.14);font-size:0.82em;letter-spacing:0.04em}',
            '.wph-carrier{opacity:0.9;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
            '.wph-clock{margin-left:auto;font-variant-numeric:tabular-nums;font-size:1.05em}',
            '.wph-bat{display:inline-flex;align-items:center;gap:0.22em;opacity:0.9}',
            '.wph-bat-box{display:inline-flex;align-items:center;width:1.4em;height:0.72em;border:0.1em solid currentColor;border-radius:0.16em;padding:0.08em;box-sizing:border-box;position:relative}',
            '.wph-bat-box:after{content:"";position:absolute;right:-0.24em;top:22%;width:0.14em;height:56%;background:currentColor;border-radius:0 0.08em 0.08em 0}',
            '.wph-bat-fill{width:85%;height:100%;background:var(--wph-accent);border-radius:0.06em}',

            /* Шапка приложения внутри LCD */
            '.wph-appbar{display:flex;align-items:center;justify-content:space-between;gap:0.6em;padding:0.45em 0.85em;background:rgba(0,0,0,0.2);border-bottom:0.07em solid rgba(255,255,255,0.1);flex-shrink:0}',
            '.wph-appbar__title{font-size:0.96em;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
            '.wph-appbar__meta{font-size:0.76em;opacity:0.72;white-space:nowrap}',

            /* Рабочая область LCD */
            '.wph-view{flex:1;min-height:0;overflow-y:auto;padding:0.65em 0.75em;box-sizing:border-box;display:flex;flex-direction:column}',

            /* Меню 3×3 (Главный экран телефона) */
            '.wph-home-clock{display:flex;align-items:baseline;justify-content:space-between;padding:0.25em 0.45em 0.55em;border-bottom:0.06em solid rgba(255,255,255,0.1);margin-bottom:0.55em;flex-shrink:0}',
            '.wph-home-time{font-size:1.8em;font-weight:700;letter-spacing:0.04em;font-variant-numeric:tabular-nums}',
            '.wph-home-date{font-size:0.8em;opacity:0.78;text-align:right}',
            '.wph-grid{display:flex;flex-wrap:wrap;align-content:flex-start;flex:1}',
            '.wph-icon{position:relative;width:calc(33.333% - 0.5em);margin:0.25em;padding:0.75em 0.4em;box-sizing:border-box;',
            '  border-radius:0.85em;background:var(--wph-card);border:0.14em solid transparent;cursor:pointer;',
            '  display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;',
            '  transition:transform 0.14s ease,background 0.14s ease,border-color 0.14s ease}',
            '.wph-icon.focus{background:var(--wph-card-focus);border-color:var(--wph-accent);transform:scale(1.04)}',
            '.wph-icon__num{position:absolute;top:0.3em;left:0.45em;font-size:0.68em;opacity:0.48;font-weight:600}',
            '.wph-icon__badge{position:absolute;top:0.28em;right:0.4em;font-size:0.66em;padding:0.08em 0.38em;border-radius:1em;background:rgba(0,0,0,0.42);color:var(--wph-accent);font-weight:600}',
            '.wph-icon__glyph{font-size:2em;line-height:1.15}',
            '.wph-icon__label{margin-top:0.35em;font-size:0.82em;font-weight:600;line-height:1.15}',

            /* Горизонтальный режим (Планшет / КПК): сетка меню 5 колонок + списки в 2 колонки */
            '.wph-chassis[data-orient="landscape"] .wph-icon{width:calc(20% - 0.5em);padding:0.95em 0.45em}',
            '.wph-chassis[data-orient="landscape"] .wph-list--cols2{flex-direction:row;flex-wrap:wrap;gap:0}',
            '.wph-chassis[data-orient="landscape"] .wph-list--cols2 .wph-row{width:calc(50% - 0.4em);margin:0.2em}',

            /* Вкладки внутри приложений (Цветовые темы / Устройства, действия закладок) */
            '.wph-tabs{display:flex;gap:0.38em;flex-wrap:wrap;margin-bottom:0.55em;flex-shrink:0}',
            '.wph-tab{flex:1;min-width:6.5em;text-align:center;padding:0.46em 0.65em;border-radius:0.65em;',
            '  background:var(--wph-card);border:0.13em solid transparent;font-size:0.82em;font-weight:600;cursor:pointer}',
            '.wph-tab--active{background:rgba(255,255,255,0.2);color:var(--wph-accent)}',
            '.wph-tab.focus{background:var(--wph-card-focus);border-color:var(--wph-accent)}',

            /* Списки внутри приложений (Игры, Закладки, Заметки, Темы) */
            '.wph-pill{padding:0.48em 0.7em;border-radius:0.65em;background:rgba(0,0,0,0.28);font-size:0.78em;margin-bottom:0.55em;line-height:1.35;flex-shrink:0}',
            '.wph-list{display:flex;flex-direction:column;gap:0.38em}',
            '.wph-row{display:flex;align-items:center;gap:0.65em;padding:0.58em 0.75em;border-radius:0.72em;',
            '  background:var(--wph-card);border:0.13em solid transparent;cursor:pointer;box-sizing:border-box}',
            '.wph-row.focus{background:var(--wph-card-focus);border-color:var(--wph-accent)}',
            '.wph-row__num{font-size:0.72em;opacity:0.5;width:1.4em;text-align:center;flex-shrink:0}',
            '.wph-row__ico{font-size:1.35em;line-height:1;flex-shrink:0}',
            '.wph-row__main{flex:1;min-width:0}',
            '.wph-row__title{font-size:0.9em;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
            '.wph-row__sub{font-size:0.74em;opacity:0.68;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:0.1em}',
            '.wph-row__right{font-size:0.78em;font-weight:600;color:var(--wph-accent);white-space:nowrap;flex-shrink:0}',

            /* Калькулятор */
            '.wph-calc-disp{background:rgba(0,0,0,0.42);border-radius:0.7em;padding:0.65em 0.85em;margin-bottom:0.6em;text-align:right;border:0.08em solid rgba(255,255,255,0.12);flex-shrink:0}',
            '.wph-calc-expr{font-size:0.8em;opacity:0.62;min-height:1.2em;font-variant-numeric:tabular-nums;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
            '.wph-calc-val{font-size:1.85em;font-weight:700;font-variant-numeric:tabular-nums;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;margin-top:0.08em}',
            '.wph-calc-grid{display:flex;flex-wrap:wrap;flex:1;align-content:stretch}',
            '.wph-calc-key{width:calc(25% - 0.36em);margin:0.18em;padding:0.62em 0.2em;border-radius:0.65em;box-sizing:border-box;',
            '  background:var(--wph-card);border:0.13em solid transparent;cursor:pointer;display:flex;align-items:center;justify-content:center;',
            '  font-size:1.05em;font-weight:600}',
            '.wph-calc-key--op{background:rgba(255,255,255,0.17);color:var(--wph-accent)}',
            '.wph-calc-key--eq{background:var(--wph-accent);color:#0b1320}',
            '.wph-calc-key.focus{background:var(--wph-card-focus);border-color:#fff;color:#fff;transform:scale(1.04)}',

            /* Секундомер */
            '.wph-sw-box{text-align:center;padding:1em 0.6em;background:rgba(0,0,0,0.34);border-radius:0.8em;margin-bottom:0.65em;flex-shrink:0}',
            '.wph-sw-time{font-size:2.4em;font-weight:700;font-family:ui-monospace,Consolas,monospace;font-variant-numeric:tabular-nums;letter-spacing:0.05em}',
            '.wph-sw-state{font-size:0.78em;opacity:0.68;margin-top:0.25em}',
            '.wph-sw-btns{display:flex;gap:0.4em;margin-bottom:0.65em;flex-shrink:0}',
            '.wph-sw-btn{flex:1;text-align:center;padding:0.62em 0.4em;border-radius:0.65em;background:var(--wph-card);border:0.13em solid transparent;font-size:0.85em;font-weight:600;cursor:pointer}',
            '.wph-sw-btn.focus{background:var(--wph-card-focus);border-color:var(--wph-accent)}',
            '.wph-sw-laps{display:flex;flex-direction:column;gap:0.3em;overflow-y:auto;flex:1;min-height:0}',
            '.wph-sw-lap{display:flex;justify-content:space-between;padding:0.4em 0.7em;border-radius:0.5em;background:rgba(0,0,0,0.22);font-size:0.82em;font-family:ui-monospace,Consolas,monospace}',

            /* Календарь */
            '.wph-cal-nav{display:flex;gap:0.4em;margin-bottom:0.55em;flex-shrink:0}',
            '.wph-cal-head{font-size:1.02em;font-weight:700;text-align:center;margin-bottom:0.45em;text-transform:capitalize;flex-shrink:0}',
            '.wph-cal-grid{display:grid;grid-template-columns:repeat(7,1fr);gap:0.22em;text-align:center}',
            '.wph-cal-dow{font-size:0.72em;opacity:0.65;padding:0.25em 0;font-weight:600}',
            '.wph-cal-cell{padding:0.48em 0.1em;border-radius:0.45em;font-size:0.84em;background:rgba(255,255,255,0.06)}',
            '.wph-cal-cell--empty{background:transparent}',
            '.wph-cal-cell--wknd{color:#ff9e9e}',
            '.wph-cal-cell--today{background:var(--wph-accent);color:#0b1320;font-weight:700}',

            /* Фонарик */
            '.wph-torch{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;border-radius:0.75em;padding:1em;text-align:center;transition:background 0.15s ease}',
            '.wph-torch__title{font-size:1.25em;font-weight:700;padding:0.35em 0.8em;border-radius:0.6em;background:rgba(0,0,0,0.45);color:#fff}',
            '.wph-torch__hint{font-size:0.8em;margin-top:0.6em;padding:0.3em 0.75em;border-radius:0.5em;background:rgba(0,0,0,0.45);color:#fff}',

            /* Софт-клавиши внутри LCD + нижняя аппаратная планка */
            '.wph-softkeys{display:flex;align-items:center;justify-content:space-between;padding:0.42em 0.85em;background:rgba(0,0,0,0.44);border-top:0.07em solid rgba(255,255,255,0.12);font-size:0.78em;font-weight:600;flex-shrink:0}',
            '.wph-softkeys__btn{cursor:pointer;opacity:0.9}',
            '.wph-softkeys__ok{color:var(--wph-accent);letter-spacing:0.03em}',
            '.wph-hwbar{display:flex;align-items:center;justify-content:space-between;gap:0.6em;padding:0.55em 0.6em 0.1em;flex-shrink:0}',
            '.wph-hw-call{width:2.4em;height:0.55em;border-radius:0.4em;background:#22c55e;opacity:0.75}',
            '.wph-hw-end{width:2.4em;height:0.55em;border-radius:0.4em;background:#ef4444;opacity:0.75}',
            '.wph-hw-dpad{padding:0.22em 1.1em;border-radius:1.2em;background:rgba(255,255,255,0.08);border:0.1em solid rgba(255,255,255,0.18);font-size:0.72em;opacity:0.75;letter-spacing:0.06em}',

            '@media (max-width:1100px){.wap-tile{width:calc(33.33% - 0.7em)}}',
            '@media (max-width:700px){',
            '  .wap-screen{padding:0.8em}',
            '  .wap-tile{width:calc(50% - 0.7em)}',
            '  .wap-hint{display:none}',
            '  .wph-chassis{width:100%;height:100%;border-radius:1.2em;padding:0.45em}',
            '}',
            '@media (prefers-reduced-motion:reduce){.wap-tile,.wph-icon,.wph-calc-key{transition:none}}'
        ].join('\n');
    }

    function injectStyles() {
        if (document.getElementById(STYLE_ID)) return;
        var style = document.createElement('style');
        style.id = STYLE_ID;
        style.type = 'text/css';
        style.appendChild(document.createTextNode(baseCSS()));
        (document.head || document.documentElement).appendChild(style);
    }

    // =========================================================================
    // НАВИГАТОР ПО ИНДЕКСАМ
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
            try { el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch (e) {
                try { el.scrollIntoView(false); } catch (e2) {}
            }
        }
        return i;
    };

    IndexNav.prototype.move = function (dir) {
        var n = this.items.length;
        if (!n) return -1;

        var i = this.index < 0 ? 0 : this.index;
        var cols = Math.max(1, this.cols | 0);
        var next = i;

        if (dir === 'left') {
            if (i % cols === 0) return -1;
            next = i - 1;
        } else if (dir === 'right') {
            if (i % cols === cols - 1 || i === n - 1) return -1;
            next = i + 1;
        } else if (dir === 'up') {
            if (i - cols < 0) return -1;
            next = i - cols;
        } else if (dir === 'down') {
            if (i + cols > n - 1) return -1;
            next = i + cols;
        }

        return this.focus(next);
    };

    IndexNav.prototype.current = function () {
        return this.index >= 0 ? this.items[this.index] : null;
    };

    // =========================================================================
    // ЛОГИКА КАЛЬКУЛЯТОРА (ОТДЕЛЬНО ДЛЯ НАДЁЖНОСТИ И ТЕСТОВ)
    // =========================================================================
    function createCalcState() {
        return {
            display: '0',
            acc: null,
            op: null,
            fresh: true,
            expr: ''
        };
    }

    function formatCalcNum(num) {
        if (!isFinite(num) || isNaN(num)) return 'Ошибка';
        var rounded = parseFloat(Number(num).toPrecision(12));
        var str = String(rounded);
        if (str.length > 14) str = rounded.toExponential(6);
        return str;
    }

    function calcApplyOp(a, b, op) {
        if (op === '+') return a + b;
        if (op === '-') return a - b;
        if (op === '*') return a * b;
        if (op === '/') return b === 0 ? NaN : (a / b);
        return b;
    }

    function calcOpSymbol(op) {
        if (op === '*') return '×';
        if (op === '/') return '÷';
        if (op === '-') return '−';
        return op || '';
    }

    function calcPress(state, key) {
        if (key === 'C') {
            state.display = '0';
            state.acc = null;
            state.op = null;
            state.fresh = true;
            state.expr = '';
            return state;
        }

        if (state.display === 'Ошибка') {
            state.display = '0';
            state.acc = null;
            state.op = null;
            state.fresh = true;
            state.expr = '';
        }

        if (/^[0-9]$/.test(key)) {
            if (state.fresh || state.display === '0') {
                state.display = key;
                state.fresh = false;
            } else if (state.display.length < 14) {
                state.display += key;
            }
            return state;
        }

        if (key === '.') {
            if (state.fresh) {
                state.display = '0.';
                state.fresh = false;
            } else if (state.display.indexOf('.') < 0) {
                state.display += '.';
            }
            return state;
        }

        if (key === 'BS') {
            if (state.fresh) return state;
            if (state.display.length <= 1 || (state.display.length === 2 && state.display.charAt(0) === '-')) {
                state.display = '0';
                state.fresh = true;
            } else {
                state.display = state.display.slice(0, -1);
            }
            return state;
        }

        if (key === 'NEG') {
            var nNeg = parseFloat(state.display);
            if (!isNaN(nNeg) && nNeg !== 0) {
                state.display = formatCalcNum(-nNeg);
            }
            return state;
        }

        if (key === '%') {
            var nPct = parseFloat(state.display);
            if (!isNaN(nPct)) {
                var pctVal = (state.acc !== null && (state.op === '+' || state.op === '-'))
                    ? (state.acc * nPct / 100)
                    : (nPct / 100);
                state.display = formatCalcNum(pctVal);
                state.fresh = true;
            }
            return state;
        }

        if (key === '+' || key === '-' || key === '*' || key === '/') {
            var cur = parseFloat(state.display);
            if (isNaN(cur)) cur = 0;

            if (state.op && !state.fresh && state.acc !== null) {
                var res = calcApplyOp(state.acc, cur, state.op);
                state.display = formatCalcNum(res);
                state.acc = isFinite(res) ? res : null;
            } else {
                state.acc = cur;
            }

            state.op = state.acc !== null ? key : null;
            state.expr = state.acc !== null ? (formatCalcNum(state.acc) + ' ' + calcOpSymbol(key)) : '';
            state.fresh = true;
            return state;
        }

        if (key === '=') {
            if (state.op && state.acc !== null) {
                var rhs = parseFloat(state.display);
                if (isNaN(rhs)) rhs = 0;
                state.expr = formatCalcNum(state.acc) + ' ' + calcOpSymbol(state.op) + ' ' + formatCalcNum(rhs) + ' =';
                var eqRes = calcApplyOp(state.acc, rhs, state.op);
                state.display = formatCalcNum(eqRes);
                state.acc = null;
                state.op = null;
                state.fresh = true;
            }
            return state;
        }

        return state;
    }

    // =========================================================================
    // ЭКРАН: ЛАУНЧЕР МОБИЛЬНОГО ТЕЛЕФОНА (Меню 3×3 + Приложения + Игры + WAP)
    // =========================================================================
    var MONTHS_RU = [
        'январь', 'февраль', 'март', 'апрель', 'май', 'июнь',
        'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь'
    ];
    var MONTHS_GEN = [
        'января', 'февраля', 'марта', 'апреля', 'мая', 'июня',
        'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'
    ];
    var DAYS_RU = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];

    function WapPhoneComponent(object) {
        var _this = this;
        var root = document.createElement('div');
        var chassis = document.createElement('div');
        var lcd = document.createElement('div');
        var carrierEl = document.createElement('div');
        var statusClockEl = document.createElement('div');
        var appTitleEl = document.createElement('div');
        var appMetaEl = document.createElement('div');
        var viewBox = document.createElement('div');
        var softLeftEl = document.createElement('div');
        var softOkEl = document.createElement('div');
        var softRightEl = document.createElement('div');
        var homeTimeEl = null;
        var homeDateEl = null;

        var activeApp = (object && object.app) ? object.app : 'home';
        var nav = new IndexNav([], 3);
        var topNav = new IndexNav([], 1);
        var subZone = 'main'; // 'top' | 'main' для приложений с верхней панелью вкладок/кнопок
        var themeTab = 'colors'; // 'colors' | 'devices'
        var homeIndex = 0;
        var destroyed = false;
        var lastResolvedDev = resolvedDevice();

        // Таймеры и состояния встроенных приложений
        var clockTimer = null;
        var calcState = createCalcState();
        var swRunning = false;
        var swElapsed = 0;
        var swStartedAt = 0;
        var swLaps = [];
        var swTimer = null;
        var swTimeEl = null;
        var swStateEl = null;
        var calYear = new Date().getFullYear();
        var calMonth = new Date().getMonth();
        var torchIdx = 0;
        var sosTimer = null;
        var sosOn = true;
        var noteItems = [];
        var bookmarkItems = [];

        var TORCH_MODES = [
            { name: 'Белый фонарик',  bg: '#ffffff' },
            { name: 'Тёплый свет',    bg: '#ffe5a3' },
            { name: 'Красный ночник', bg: '#dc2626' },
            { name: 'Синий свет',     bg: '#2563eb' },
            { name: 'SOS-маяк',       bg: '#ffffff', blink: true }
        ];

        function clearAppTimers() {
            if (swTimer) { clearInterval(swTimer); swTimer = null; }
            if (sosTimer) { clearInterval(sosTimer); sosTimer = null; }
        }

        function formatClock() {
            var d = new Date();
            return pad2(d.getHours()) + ':' + pad2(d.getMinutes());
        }

        function formatDateFull() {
            var d = new Date();
            return DAYS_RU[d.getDay()] + ', ' + d.getDate() + ' ' + MONTHS_GEN[d.getMonth()] + ' ' + d.getFullYear();
        }

        function updateClockUi() {
            var t = formatClock();
            statusClockEl.textContent = t;
            if (homeTimeEl) homeTimeEl.textContent = t;
            if (homeDateEl) homeDateEl.textContent = formatDateFull();
        }

        function setHeader(title, meta) {
            appTitleEl.textContent = title || '';
            appMetaEl.textContent = meta || '';
        }

        function setSoftKeys(leftTxt, okTxt, rightTxt) {
            softLeftEl.textContent = leftTxt || '';
            softOkEl.textContent = okTxt || 'Выбрать';
            softRightEl.textContent = rightTxt || 'Назад';
        }

        function applyThemeAttr() {
            var dev = resolvedDevice();
            var orient = isHorizontalDevice(dev) ? 'landscape' : 'portrait';
            lastResolvedDev = dev;
            chassis.setAttribute('data-device', dev);
            chassis.setAttribute('data-orient', orient);
            lcd.setAttribute('data-theme', phoneTheme());
            carrierEl.textContent = phoneCarrier();
        }

        function clearPhoneFocus() {
            var els = viewBox.querySelectorAll('.focus');
            for (var i = 0; i < els.length; i++) els[i].classList.remove('focus');
        }

        function focusSubZone(nextZone, idx) {
            clearPhoneFocus();
            if (nextZone === 'top' && topNav.items.length) {
                subZone = 'top';
                topNav.focus(typeof idx === 'number' ? idx : (topNav.index < 0 ? 0 : topNav.index), true);
            } else if (nav.items.length) {
                subZone = 'main';
                nav.focus(typeof idx === 'number' ? idx : (nav.index < 0 ? 0 : nav.index), true);
            } else if (topNav.items.length) {
                subZone = 'top';
                topNav.focus(0, true);
            }
        }

        // ── Приложение 0: Главное меню (3×3 вертикально / 5×2 на планшете) ──
        function renderHomeApp() {
            clearAppTimers();
            activeApp = 'home';
            subZone = 'main';
            topNav = new IndexNav([], 1);
            viewBox.innerHTML = '';

            var dev = resolvedDevice();
            var wide = isHorizontalDevice(dev);
            setHeader(wide ? '📟 Экран планшета' : '📱 Меню телефона', (wide ? 'горизонтальный' : 'вертикальный') + ' · 1–9');
            setSoftKeys('Темы / Вид', 'Открыть', 'Выход');

            var clockBar = document.createElement('div');
            clockBar.className = 'wph-home-clock';

            homeTimeEl = document.createElement('div');
            homeTimeEl.className = 'wph-home-time';
            homeTimeEl.textContent = formatClock();

            homeDateEl = document.createElement('div');
            homeDateEl.className = 'wph-home-date';
            homeDateEl.textContent = formatDateFull();

            clockBar.appendChild(homeTimeEl);
            clockBar.appendChild(homeDateEl);
            viewBox.appendChild(clockBar);

            var marksCount = bookmarks().length;
            var notesCount = phoneNotes().length;

            var apps = [
                {
                    id: 'wap', label: 'WAP-браузер', emoji: '🌐', badge: String(CATALOG.length),
                    run: function () { openWapBrowser('catalog'); }
                },
                {
                    id: 'marks', label: 'Закладки', emoji: '⭐', badge: marksCount ? String(marksCount) : '',
                    run: function () { renderBookmarksApp(); }
                },
                {
                    id: 'games', label: 'Игры', emoji: '🎮', badge: String(GAMES20_CATALOG.length),
                    run: function () { renderGamesApp(); }
                },
                {
                    id: 'calc', label: 'Калькулятор', emoji: '🧮', badge: '',
                    run: function () { renderCalcApp(); }
                },
                {
                    id: 'notes', label: 'Заметки', emoji: '📝', badge: notesCount ? String(notesCount) : '',
                    run: function () { renderNotesApp(); }
                },
                {
                    id: 'stopwatch', label: 'Секундомер', emoji: '⏱', badge: swRunning ? '▶' : '',
                    run: function () { renderStopwatchApp(); }
                },
                {
                    id: 'calendar', label: 'Календарь', emoji: '📅', badge: String(new Date().getDate()),
                    run: function () { renderCalendarApp(); }
                },
                {
                    id: 'torch', label: 'Фонарик', emoji: '🔦', badge: '',
                    run: function () { renderTorchApp(); }
                },
                {
                    id: 'themes', label: 'Темы и вид', emoji: '🎨', badge: '',
                    run: function () { renderThemesApp(); }
                }
            ];

            var grid = document.createElement('div');
            grid.className = 'wph-grid';
            var items = [];

            for (var i = 0; i < apps.length; i++) {
                (function (app, idx) {
                    var tile = document.createElement('div');
                    tile.className = 'wph-icon';
                    tile.innerHTML = ''
                        + '<div class="wph-icon__num">' + (idx + 1) + '</div>'
                        + (app.badge ? ('<div class="wph-icon__badge">' + esc(app.badge) + '</div>') : '')
                        + '<div class="wph-icon__glyph">' + app.emoji + '</div>'
                        + '<div class="wph-icon__label">' + esc(app.label) + '</div>';

                    tile.addEventListener('click', function () {
                        homeIndex = idx;
                        app.run();
                    });
                    tile.addEventListener('hover:enter', function () {
                        homeIndex = idx;
                        app.run();
                    });

                    grid.appendChild(tile);
                    items.push(tile);
                })(apps[i], i);
            }

            viewBox.appendChild(grid);
            nav = new IndexNav(items, wide ? 5 : 3);
            nav.focus(homeIndex, true);
        }

        // ── Приложение 0b: Закладки браузера ВНУТРИ интерфейса телефона/планшета ──
        function askAddPhoneBookmark() {
            try {
                Lampa.Input.edit({ title: 'Адрес сайта для закладки', value: 'https://', free: true, nosave: true }, function (rawUrl) {
                    var clean = normalizeUrl(rawUrl);
                    if (!clean || clean === 'https://') {
                        try { Lampa.Controller.toggle(SCREEN_PHONE); } catch (e) {}
                        return;
                    }
                    Lampa.Input.edit({ title: 'Название закладки', value: hostOf(clean), free: true, nosave: true }, function (rawName) {
                        addBookmark({ url: clean, name: (rawName && String(rawName).trim()) || hostOf(clean) });
                        renderBookmarksApp();
                        try { Lampa.Controller.toggle(SCREEN_PHONE); } catch (e2) {}
                    });
                });
            } catch (e) { noty('Ввод недоступен'); }
        }

        function askOpenUrlFromPhone() {
            try {
                Lampa.Input.edit({ title: 'Открыть адрес (URL)', value: 'https://', free: true, nosave: true }, function (rawUrl) {
                    var clean = normalizeUrl(rawUrl);
                    if (clean && clean !== 'https://') {
                        openSite({ url: clean, name: hostOf(clean) });
                        return;
                    }
                    try { Lampa.Controller.toggle(SCREEN_PHONE); } catch (e) {}
                });
            } catch (e) { noty('Ввод недоступен'); }
        }

        function phoneBookmarkMenu(bm) {
            var mirrors = [bm.url].concat(bm.mirrors || []);
            var items = [
                { title: '▶ Открыть в браузере', action: 'open' }
            ];
            if (mirrors.length > 1) items.push({ title: '🔀 Выбрать зеркало (' + mirrors.length + ')', action: 'mirrors' });
            items.push({ title: '✏️ Переименовать', action: 'rename' });
            items.push({ title: '🔗 Изменить адрес', action: 'edit_url' });
            items.push({ title: '⬆ Поднять выше', action: 'up' });
            items.push({ title: '⬇ Опустить ниже', action: 'down' });
            items.push({ title: '🌐 Внешний браузер', action: 'ext' });
            items.push({ title: '🗑 Удалить закладку', action: 'del' });

            try {
                Lampa.Select.show({
                    title: '⭐ ' + (bm.name || hostOf(bm.url)),
                    items: items,
                    onSelect: function (item) {
                        if (item.action === 'open') { openSite(bm); return; }
                        if (item.action === 'mirrors' && mirrors.length > 1) {
                            var mItems = [];
                            for (var k = 0; k < mirrors.length; k++) {
                                mItems.push({ title: (k === 0 ? '★ ' : '🔀 ') + hostOf(mirrors[k]), url: mirrors[k] });
                            }
                            Lampa.Select.show({
                                title: 'Зеркала · ' + (bm.name || hostOf(bm.url)),
                                items: mItems,
                                onSelect: function (mi) { openSite({ url: mi.url, name: bm.name, emoji: bm.emoji, note: bm.note, mirrors: bm.mirrors }); },
                                onBack: function () { try { Lampa.Controller.toggle(SCREEN_PHONE); } catch (e) {} }
                            });
                            return;
                        }
                        if (item.action === 'rename') {
                            Lampa.Input.edit({ title: 'Новое название', value: bm.name || '', free: true, nosave: true }, function (v) {
                                if (v && String(v).trim()) { updateBookmark(bm.url, { name: String(v).trim() }); renderBookmarksApp(); }
                                try { Lampa.Controller.toggle(SCREEN_PHONE); } catch (e) {}
                            });
                            return;
                        }
                        if (item.action === 'edit_url') {
                            Lampa.Input.edit({ title: 'Новый адрес', value: bm.url || 'https://', free: true, nosave: true }, function (v) {
                                var next = normalizeUrl(v);
                                if (next && next !== 'https://') { updateBookmark(bm.url, { url: next }); renderBookmarksApp(); }
                                try { Lampa.Controller.toggle(SCREEN_PHONE); } catch (e) {}
                            });
                            return;
                        }
                        if (item.action === 'up') { moveBookmark(bm.url, -1); renderBookmarksApp(); }
                        if (item.action === 'down') { moveBookmark(bm.url, 1); renderBookmarksApp(); }
                        if (item.action === 'ext') openExternalUrl(bm.url);
                        if (item.action === 'del') { removeBookmark(bm.url); noty('Закладка удалена'); renderBookmarksApp(); }
                        try { Lampa.Controller.toggle(SCREEN_PHONE); } catch (e) {}
                    },
                    onBack: function () { try { Lampa.Controller.toggle(SCREEN_PHONE); } catch (e) {} }
                });
            } catch (e) {}
        }

        function renderBookmarksApp(preferTop) {
            clearAppTimers();
            homeTimeEl = null;
            homeDateEl = null;
            activeApp = 'bookmarks';
            viewBox.innerHTML = '';

            var wide = isHorizontalDevice();
            bookmarkItems = bookmarks();
            setHeader('⭐ Закладки браузера', bookmarkItems.length + ' шт. · удерж. OK — ред.');
            setSoftKeys('+ Добавить', 'Открыть', 'Меню');

            // Верхние кнопки управления закладками внутри телефона
            var bar = document.createElement('div');
            bar.className = 'wph-tabs';
            var actDefs = [
                { label: '➕ Добавить', fn: askAddPhoneBookmark },
                { label: '🌐 Открыть адрес', fn: askOpenUrlFromPhone },
                {
                    label: '✨ Подборка WAP',
                    fn: function () {
                        var added = addStarterBookmarks();
                        noty(added ? ('Добавлено: ' + added) : 'Стартовые сайты уже есть');
                        renderBookmarksApp(false);
                    }
                }
            ];
            var topEls = [];
            for (var a = 0; a < actDefs.length; a++) {
                (function (def) {
                    var btn = document.createElement('div');
                    btn.className = 'wph-tab';
                    btn.textContent = def.label;
                    btn.addEventListener('click', def.fn);
                    btn.addEventListener('hover:enter', def.fn);
                    bar.appendChild(btn);
                    topEls.push(btn);
                })(actDefs[a]);
            }
            viewBox.appendChild(bar);
            topNav = new IndexNav(topEls, topEls.length);

            if (!bookmarkItems.length) {
                var empty = document.createElement('div');
                empty.className = 'wph-pill';
                empty.textContent = 'Закладок пока нет. Нажмите «➕ Добавить», «✨ Подборка WAP» или отметьте ☆ на любом сайте в WAP-браузере.';
                viewBox.appendChild(empty);
                nav = new IndexNav([], 1);
                focusSubZone('top', 0);
                return;
            }

            var listEl = document.createElement('div');
            listEl.className = 'wph-list' + (wide ? ' wph-list--cols2' : '');
            var items = [];

            for (var i = 0; i < bookmarkItems.length; i++) {
                (function (bm, idx) {
                    var hasMirrors = !!(bm.mirrors && bm.mirrors.length);
                    var row = document.createElement('div');
                    row.className = 'wph-row';
                    row.setAttribute('data-bm-idx', String(idx));
                    row.innerHTML = ''
                        + '<div class="wph-row__num">' + (idx < 9 ? (idx + 1) : '') + '</div>'
                        + '<div class="wph-row__ico">' + (bm.emoji || '⭐') + '</div>'
                        + '<div class="wph-row__main">'
                        + '  <div class="wph-row__title">' + esc(bm.name || hostOf(bm.url)) + '</div>'
                        + '  <div class="wph-row__sub">' + esc(hostOf(bm.url) + (bm.note && bm.note !== hostOf(bm.url) ? (' · ' + bm.note) : '')) + '</div>'
                        + '</div>'
                        + '<div class="wph-row__right">' + (hasMirrors ? '🔀 ▶' : '▶') + '</div>';

                    row.addEventListener('click', function () { openSite(bm); });
                    row.addEventListener('hover:enter', function () { openSite(bm); });
                    row.addEventListener('contextmenu', function (ev) {
                        if (ev && ev.preventDefault) ev.preventDefault();
                        phoneBookmarkMenu(bm);
                    });

                    listEl.appendChild(row);
                    items.push(row);
                })(bookmarkItems[i], i);
            }

            viewBox.appendChild(listEl);
            nav = new IndexNav(items, wide ? 2 : 1);
            focusSubZone(preferTop ? 'top' : 'main', 0);
        }

        // ── Приложение 1: Игры (интеграция с ladd/games.js) ──
        function renderGamesApp() {
            clearAppTimers();
            homeTimeEl = null;
            homeDateEl = null;
            activeApp = 'games';
            subZone = 'main';
            topNav = new IndexNav([], 1);
            viewBox.innerHTML = '';

            var wide = isHorizontalDevice();
            var records = readGamesRecords();
            var loaded = isGames20Loaded();
            setHeader('🎮 Игры (Games20)', GAMES20_CATALOG.length + ' игр');
            setSoftKeys('Список Games20', 'Играть', 'Меню');

            var pill = document.createElement('div');
            pill.className = 'wph-pill';
            pill.textContent = loaded
                ? '✓ Модуль Games20 подключён — выберите игру (цифры 1–9 для быстрого старта).'
                : '📥 Модуль Games20 будет подгружен автоматически при запуске любой игры.';
            viewBox.appendChild(pill);

            var listEl = document.createElement('div');
            listEl.className = 'wph-list' + (wide ? ' wph-list--cols2' : '');
            var items = [];

            for (var i = 0; i < GAMES20_CATALOG.length; i++) {
                (function (g, idx) {
                    var best = parseInt(records[g.id], 10) || 0;
                    var row = document.createElement('div');
                    row.className = 'wph-row';
                    row.innerHTML = ''
                        + '<div class="wph-row__num">' + (idx < 9 ? (idx + 1) : '') + '</div>'
                        + '<div class="wph-row__ico">' + g.emoji + '</div>'
                        + '<div class="wph-row__main">'
                        + '  <div class="wph-row__title">' + esc(g.title) + '</div>'
                        + '  <div class="wph-row__sub">' + esc(g.desc) + '</div>'
                        + '</div>'
                        + '<div class="wph-row__right">' + (best > 0 ? ('🏆 ' + best) : '▶') + '</div>';

                    row.addEventListener('click', function () { launchGame20(g); });
                    row.addEventListener('hover:enter', function () { launchGame20(g); });

                    listEl.appendChild(row);
                    items.push(row);
                })(GAMES20_CATALOG[i], i);
            }

            var fullRow = document.createElement('div');
            fullRow.className = 'wph-row';
            fullRow.innerHTML = ''
                + '<div class="wph-row__num"></div>'
                + '<div class="wph-row__ico">📋</div>'
                + '<div class="wph-row__main">'
                + '  <div class="wph-row__title">Полный экран Games20</div>'
                + '  <div class="wph-row__sub">открыть стандартную витрину плагина games.js</div>'
                + '</div>'
                + '<div class="wph-row__right">↗</div>';
            fullRow.addEventListener('click', openGames20FullList);
            fullRow.addEventListener('hover:enter', openGames20FullList);
            listEl.appendChild(fullRow);
            items.push(fullRow);

            viewBox.appendChild(listEl);
            nav = new IndexNav(items, wide ? 2 : 1);
            nav.focus(0, true);
        }

        // ── Приложение 2: Калькулятор ──
        var calcExprEl = null;
        var calcValEl = null;

        function updateCalcScreen() {
            if (calcExprEl) calcExprEl.textContent = calcState.expr || ' ';
            if (calcValEl) calcValEl.textContent = calcState.display;
        }

        function renderCalcApp() {
            clearAppTimers();
            homeTimeEl = null;
            homeDateEl = null;
            activeApp = 'calc';
            subZone = 'main';
            topNav = new IndexNav([], 1);
            viewBox.innerHTML = '';
            setHeader('🧮 Калькулятор', 'цифры 0–9 с пульта');
            setSoftKeys('Сброс C', 'Нажать', 'Меню');

            var disp = document.createElement('div');
            disp.className = 'wph-calc-disp';
            calcExprEl = document.createElement('div');
            calcExprEl.className = 'wph-calc-expr';
            calcValEl = document.createElement('div');
            calcValEl.className = 'wph-calc-val';
            disp.appendChild(calcExprEl);
            disp.appendChild(calcValEl);
            viewBox.appendChild(disp);

            var keys = [
                { k: 'C',   lbl: 'C',  cls: 'wph-calc-key--op' },
                { k: 'BS',  lbl: '⌫',  cls: 'wph-calc-key--op' },
                { k: '%',   lbl: '%',  cls: 'wph-calc-key--op' },
                { k: '/',   lbl: '÷',  cls: 'wph-calc-key--op' },
                { k: '7',   lbl: '7',  cls: '' },
                { k: '8',   lbl: '8',  cls: '' },
                { k: '9',   lbl: '9',  cls: '' },
                { k: '*',   lbl: '×',  cls: 'wph-calc-key--op' },
                { k: '4',   lbl: '4',  cls: '' },
                { k: '5',   lbl: '5',  cls: '' },
                { k: '6',   lbl: '6',  cls: '' },
                { k: '-',   lbl: '−',  cls: 'wph-calc-key--op' },
                { k: '1',   lbl: '1',  cls: '' },
                { k: '2',   lbl: '2',  cls: '' },
                { k: '3',   lbl: '3',  cls: '' },
                { k: '+',   lbl: '+',  cls: 'wph-calc-key--op' },
                { k: 'NEG', lbl: '±',  cls: 'wph-calc-key--op' },
                { k: '0',   lbl: '0',  cls: '' },
                { k: '.',   lbl: '.',  cls: '' },
                { k: '=',   lbl: '=',  cls: 'wph-calc-key--eq' }
            ];

            var grid = document.createElement('div');
            grid.className = 'wph-calc-grid';
            var items = [];

            for (var i = 0; i < keys.length; i++) {
                (function (def) {
                    var btn = document.createElement('div');
                    btn.className = 'wph-calc-key' + (def.cls ? (' ' + def.cls) : '');
                    btn.textContent = def.lbl;
                    btn.addEventListener('click', function () {
                        calcPress(calcState, def.k);
                        updateCalcScreen();
                    });
                    btn.addEventListener('hover:enter', function () {
                        calcPress(calcState, def.k);
                        updateCalcScreen();
                    });
                    grid.appendChild(btn);
                    items.push(btn);
                })(keys[i]);
            }

            viewBox.appendChild(grid);
            updateCalcScreen();

            nav = new IndexNav(items, 4);
            nav.focus(4, true); // фокус на «7»
        }

        // ── Приложение 3: Заметки ──
        function askNewNote() {
            try {
                Lampa.Input.edit({ title: 'Новая заметка', value: '', free: true, nosave: true }, function (v) {
                    if (v && String(v).trim()) {
                        addPhoneNote(String(v).trim());
                        noty('Заметка сохранена');
                        renderNotesApp();
                    }
                    try { Lampa.Controller.toggle(SCREEN_PHONE); } catch (e) {}
                });
            } catch (e) { noty('Ввод недоступен'); }
        }

        function askEditNote(note) {
            try {
                Lampa.Input.edit({ title: 'Редактировать заметку', value: note.text, free: true, nosave: true }, function (v) {
                    if (v && String(v).trim()) {
                        updatePhoneNote(note.id, String(v).trim());
                        noty('Заметка обновлена');
                        renderNotesApp();
                    }
                    try { Lampa.Controller.toggle(SCREEN_PHONE); } catch (e) {}
                });
            } catch (e) { noty('Ввод недоступен'); }
        }

        function noteMenu(note) {
            try {
                Lampa.Select.show({
                    title: note.text.substring(0, 32),
                    items: [
                        { title: '✏️ Редактировать', action: 'edit' },
                        { title: '🗑 Удалить заметку', action: 'del' }
                    ],
                    onSelect: function (item) {
                        if (item.action === 'edit') { askEditNote(note); return; }
                        if (item.action === 'del') {
                            deletePhoneNote(note.id);
                            noty('Заметка удалена');
                            renderNotesApp();
                        }
                        try { Lampa.Controller.toggle(SCREEN_PHONE); } catch (e) {}
                    },
                    onBack: function () { try { Lampa.Controller.toggle(SCREEN_PHONE); } catch (e) {} }
                });
            } catch (e) {}
        }

        function renderNotesApp() {
            clearAppTimers();
            homeTimeEl = null;
            homeDateEl = null;
            activeApp = 'notes';
            subZone = 'main';
            topNav = new IndexNav([], 1);
            viewBox.innerHTML = '';

            noteItems = phoneNotes();
            setHeader('📝 Заметки', noteItems.length + ' шт.');
            setSoftKeys('Новая', 'Изменить', 'Меню');

            var listEl = document.createElement('div');
            listEl.className = 'wph-list';
            var items = [];

            var addRow = document.createElement('div');
            addRow.className = 'wph-row';
            addRow.innerHTML = ''
                + '<div class="wph-row__ico">➕</div>'
                + '<div class="wph-row__main">'
                + '  <div class="wph-row__title">Создать новую заметку</div>'
                + '  <div class="wph-row__sub">сохраняется в памяти телефона</div>'
                + '</div>';
            addRow.addEventListener('click', askNewNote);
            addRow.addEventListener('hover:enter', askNewNote);
            listEl.appendChild(addRow);
            items.push(addRow);

            if (!noteItems.length) {
                var pill = document.createElement('div');
                pill.className = 'wph-pill';
                pill.textContent = 'Список заметок пуст. Нажмите «Создать новую заметку».';
                viewBox.appendChild(pill);
            } else {
                for (var i = 0; i < noteItems.length; i++) {
                    (function (note, idx) {
                        var dt = note.updatedAt ? new Date(note.updatedAt) : null;
                        var stamp = dt ? (pad2(dt.getDate()) + '.' + pad2(dt.getMonth() + 1) + ' ' + pad2(dt.getHours()) + ':' + pad2(dt.getMinutes())) : '';
                        var row = document.createElement('div');
                        row.className = 'wph-row';
                        row.setAttribute('data-note-idx', String(idx));
                        row.innerHTML = ''
                            + '<div class="wph-row__ico">📄</div>'
                            + '<div class="wph-row__main">'
                            + '  <div class="wph-row__title">' + esc(note.text) + '</div>'
                            + '  <div class="wph-row__sub">' + esc(stamp || 'удерж. OK — удалить') + '</div>'
                            + '</div>';
                        row.addEventListener('click', function () { askEditNote(note); });
                        row.addEventListener('hover:enter', function () { askEditNote(note); });
                        row.addEventListener('contextmenu', function (ev) {
                            if (ev && ev.preventDefault) ev.preventDefault();
                            noteMenu(note);
                        });
                        listEl.appendChild(row);
                        items.push(row);
                    })(noteItems[i], i);
                }
            }

            viewBox.appendChild(listEl);
            nav = new IndexNav(items, 1);
            nav.focus(0, true);
        }

        // ── Приложение 4: Секундомер ──
        function currentSwMs() {
            return swRunning ? (swElapsed + (Date.now() - swStartedAt)) : swElapsed;
        }

        function formatSw(ms) {
            var totalTenths = Math.floor(Math.max(0, ms) / 100);
            var tenths = totalTenths % 10;
            var totalSec = Math.floor(totalTenths / 10);
            var sec = totalSec % 60;
            var min = Math.floor(totalSec / 60);
            return pad2(min) + ':' + pad2(sec) + '.' + tenths;
        }

        function updateSwReadout() {
            if (swTimeEl) swTimeEl.textContent = formatSw(currentSwMs());
            if (swStateEl) swStateEl.textContent = swRunning ? 'Идёт отсчёт…' : (swElapsed > 0 ? 'Пауза' : 'Готов к запуску');
        }

        function renderStopwatchApp() {
            clearAppTimers();
            homeTimeEl = null;
            homeDateEl = null;
            activeApp = 'stopwatch';
            subZone = 'main';
            topNav = new IndexNav([], 1);
            viewBox.innerHTML = '';
            setHeader('⏱ Секундомер', swLaps.length ? ('кругов: ' + swLaps.length) : 'точность 0.1 с');
            setSoftKeys('Сброс', swRunning ? 'Пауза' : 'Старт', 'Меню');

            var box = document.createElement('div');
            box.className = 'wph-sw-box';
            swTimeEl = document.createElement('div');
            swTimeEl.className = 'wph-sw-time';
            swStateEl = document.createElement('div');
            swStateEl.className = 'wph-sw-state';
            box.appendChild(swTimeEl);
            box.appendChild(swStateEl);
            viewBox.appendChild(box);

            var btnsBox = document.createElement('div');
            btnsBox.className = 'wph-sw-btns';
            var items = [];

            function addBtn(label, fn) {
                var b = document.createElement('div');
                b.className = 'wph-sw-btn';
                b.textContent = label;
                b.addEventListener('click', fn);
                b.addEventListener('hover:enter', fn);
                btnsBox.appendChild(b);
                items.push(b);
            }

            addBtn(swRunning ? '⏸ Пауза' : '▶ Старт', function () {
                if (swRunning) {
                    swElapsed = currentSwMs();
                    swRunning = false;
                } else {
                    swStartedAt = Date.now();
                    swRunning = true;
                }
                renderStopwatchApp();
            });

            addBtn('🏁 Круг', function () {
                var t = currentSwMs();
                if (t <= 0) return;
                swLaps.unshift(formatSw(t));
                if (swLaps.length > 20) swLaps.pop();
                renderStopwatchApp();
            });

            addBtn('↺ Сброс', function () {
                swRunning = false;
                swElapsed = 0;
                swStartedAt = 0;
                swLaps = [];
                renderStopwatchApp();
            });

            viewBox.appendChild(btnsBox);

            var lapsEl = document.createElement('div');
            lapsEl.className = 'wph-sw-laps';
            for (var i = 0; i < swLaps.length; i++) {
                var row = document.createElement('div');
                row.className = 'wph-sw-lap';
                row.innerHTML = '<span>Круг #' + (swLaps.length - i) + '</span><span>' + esc(swLaps[i]) + '</span>';
                lapsEl.appendChild(row);
            }
            viewBox.appendChild(lapsEl);

            updateSwReadout();
            if (swRunning) {
                swTimer = setInterval(updateSwReadout, 100);
            }

            nav = new IndexNav(items, 3);
            nav.focus(0, true);
        }

        // ── Приложение 5: Календарь ──
        function renderCalendarApp() {
            clearAppTimers();
            homeTimeEl = null;
            homeDateEl = null;
            activeApp = 'calendar';
            subZone = 'main';
            topNav = new IndexNav([], 1);
            viewBox.innerHTML = '';
            setHeader('📅 Календарь', calYear + ' г.');
            setSoftKeys('Сегодня', 'Выбрать', 'Меню');

            var navRow = document.createElement('div');
            navRow.className = 'wph-cal-nav';
            var items = [];

            function addNavBtn(label, fn) {
                var b = document.createElement('div');
                b.className = 'wph-sw-btn';
                b.textContent = label;
                b.addEventListener('click', fn);
                b.addEventListener('hover:enter', fn);
                navRow.appendChild(b);
                items.push(b);
            }

            addNavBtn('◀ Пред.', function () {
                calMonth--;
                if (calMonth < 0) { calMonth = 11; calYear--; }
                renderCalendarApp();
            });
            addNavBtn('Сегодня', function () {
                var now = new Date();
                calYear = now.getFullYear();
                calMonth = now.getMonth();
                renderCalendarApp();
            });
            addNavBtn('След. ▶', function () {
                calMonth++;
                if (calMonth > 11) { calMonth = 0; calYear++; }
                renderCalendarApp();
            });

            viewBox.appendChild(navRow);

            var head = document.createElement('div');
            head.className = 'wph-cal-head';
            head.textContent = MONTHS_RU[calMonth] + ' ' + calYear;
            viewBox.appendChild(head);

            var grid = document.createElement('div');
            grid.className = 'wph-cal-grid';
            var dows = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
            for (var d = 0; d < 7; d++) {
                var dow = document.createElement('div');
                dow.className = 'wph-cal-dow';
                dow.textContent = dows[d];
                grid.appendChild(dow);
            }

            var first = new Date(calYear, calMonth, 1);
            var offset = (first.getDay() + 6) % 7; // Пн = 0
            var daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
            var today = new Date();

            for (var e = 0; e < offset; e++) {
                var empty = document.createElement('div');
                empty.className = 'wph-cal-cell wph-cal-cell--empty';
                grid.appendChild(empty);
            }

            for (var day = 1; day <= daysInMonth; day++) {
                var cell = document.createElement('div');
                var col = (offset + day - 1) % 7;
                var isToday = (calYear === today.getFullYear() && calMonth === today.getMonth() && day === today.getDate());
                cell.className = 'wph-cal-cell'
                    + (col >= 5 ? ' wph-cal-cell--wknd' : '')
                    + (isToday ? ' wph-cal-cell--today' : '');
                cell.textContent = String(day);
                grid.appendChild(cell);
            }

            viewBox.appendChild(grid);
            nav = new IndexNav(items, 3);
            nav.focus(1, true);
        }

        // ── Приложение 6: Экран-фонарик ──
        function renderTorchApp() {
            clearAppTimers();
            homeTimeEl = null;
            homeDateEl = null;
            activeApp = 'torch';
            subZone = 'main';
            topNav = new IndexNav([], 1);
            viewBox.innerHTML = '';

            var mode = TORCH_MODES[torchIdx % TORCH_MODES.length];
            setHeader('🔦 Фонарик', (torchIdx + 1) + ' / ' + TORCH_MODES.length);
            setSoftKeys('Режим', 'Сменить цвет', 'Выкл');

            var panel = document.createElement('div');
            panel.className = 'wph-torch';
            panel.style.background = mode.bg;
            panel.innerHTML = ''
                + '<div class="wph-torch__title">' + esc(mode.name) + '</div>'
                + '<div class="wph-torch__hint">OK или ← / → — переключить режим</div>';

            panel.addEventListener('click', function () {
                torchIdx = (torchIdx + 1) % TORCH_MODES.length;
                renderTorchApp();
            });
            viewBox.appendChild(panel);

            if (mode.blink) {
                sosOn = true;
                sosTimer = setInterval(function () {
                    sosOn = !sosOn;
                    panel.style.background = sosOn ? '#ffffff' : '#111111';
                }, 380);
            }

            nav = new IndexNav([], 1);
        }

        // ── Приложение 7: Темы и устройства (разделено на Цветовые темы и Устройства) ──
        function renderThemesApp(tabOverride, preferTop) {
            clearAppTimers();
            homeTimeEl = null;
            homeDateEl = null;
            activeApp = 'themes';
            if (tabOverride === 'colors' || tabOverride === 'devices') themeTab = tabOverride;
            viewBox.innerHTML = '';

            var curTheme = phoneTheme();
            var curDevPref = phoneDevice();
            var curDevResolved = resolvedDevice();
            var wide = isHorizontalDevice(curDevResolved);
            var recCount = Object.keys(readGamesRecords()).length;

            setHeader('🎨 Темы и устройства', 'v' + PLUGIN_VERSION);
            setSoftKeys(themeTab === 'colors' ? 'Устройства' : 'Цвета', 'Применить', 'Меню');

            // Верхние вкладки: «Цветовые темы» и «Устройства»
            var tabsBar = document.createElement('div');
            tabsBar.className = 'wph-tabs';
            var tabDefs = [
                { id: 'colors',  label: '🎨 Цветовые темы' },
                { id: 'devices', label: '📱 Устройства' }
            ];
            var tabEls = [];
            for (var t = 0; t < tabDefs.length; t++) {
                (function (td) {
                    var tabEl = document.createElement('div');
                    tabEl.className = 'wph-tab' + (themeTab === td.id ? ' wph-tab--active' : '');
                    tabEl.textContent = td.label;
                    tabEl.addEventListener('click', function () { renderThemesApp(td.id, false); });
                    tabEl.addEventListener('hover:enter', function () { renderThemesApp(td.id, false); });
                    tabsBar.appendChild(tabEl);
                    tabEls.push(tabEl);
                })(tabDefs[t]);
            }
            viewBox.appendChild(tabsBar);
            topNav = new IndexNav(tabEls, tabEls.length);

            var info = document.createElement('div');
            info.className = 'wph-pill';
            info.textContent = 'Корпус: ' + deviceLabel(curDevResolved)
                + (curDevPref === 'auto' ? ' (авто)' : '')
                + ' · Память: ' + bookmarks().length + ' закл., '
                + phoneNotes().length + ' заметок, '
                + recCount + ' рекордов';
            viewBox.appendChild(info);

            var listEl = document.createElement('div');
            listEl.className = 'wph-list' + (wide ? ' wph-list--cols2' : '');
            var items = [];

            if (themeTab === 'devices') {
                var autoTarget = detectAutoDevice();
                for (var d = 0; d < PHONE_DEVICES.length; d++) {
                    (function (dev) {
                        var active = dev.id === curDevPref;
                        var subTxt = dev.id === 'auto'
                            ? ('сейчас определено: ' + deviceLabel(autoTarget))
                            : dev.desc;
                        var row = document.createElement('div');
                        row.className = 'wph-row';
                        row.innerHTML = ''
                            + '<div class="wph-row__ico">' + dev.emoji + '</div>'
                            + '<div class="wph-row__main">'
                            + '  <div class="wph-row__title">' + esc(dev.name) + '</div>'
                            + '  <div class="wph-row__sub">' + esc(subTxt) + '</div>'
                            + '</div>'
                            + '<div class="wph-row__right">' + (active ? '✓' : '') + '</div>';
                        var applyDev = function () {
                            setPhoneDevice(dev.id);
                            applyThemeAttr();
                            noty('Устройство: ' + dev.name);
                            renderThemesApp('devices', false);
                        };
                        row.addEventListener('click', applyDev);
                        row.addEventListener('hover:enter', applyDev);
                        listEl.appendChild(row);
                        items.push(row);
                    })(PHONE_DEVICES[d]);
                }
            } else {
                for (var i = 0; i < PHONE_THEMES.length; i++) {
                    (function (th) {
                        var active = th.id === curTheme;
                        var row = document.createElement('div');
                        row.className = 'wph-row';
                        row.innerHTML = ''
                            + '<div class="wph-row__ico">' + th.emoji + '</div>'
                            + '<div class="wph-row__main">'
                            + '  <div class="wph-row__title">' + esc(th.name) + '</div>'
                            + '  <div class="wph-row__sub">' + esc(th.desc) + '</div>'
                            + '</div>'
                            + '<div class="wph-row__right">' + (active ? '✓' : '') + '</div>';
                        var applyCol = function () {
                            setPhoneTheme(th.id);
                            applyThemeAttr();
                            noty('Цвет: ' + th.name);
                            renderThemesApp('colors', false);
                        };
                        row.addEventListener('click', applyCol);
                        row.addEventListener('hover:enter', applyCol);
                        listEl.appendChild(row);
                        items.push(row);
                    })(PHONE_THEMES[i]);
                }

                var carrierRow = document.createElement('div');
                carrierRow.className = 'wph-row';
                carrierRow.innerHTML = ''
                    + '<div class="wph-row__ico">📡</div>'
                    + '<div class="wph-row__main">'
                    + '  <div class="wph-row__title">Имя оператора: ' + esc(phoneCarrier()) + '</div>'
                    + '  <div class="wph-row__sub">отображается в статус-баре</div>'
                    + '</div>'
                    + '<div class="wph-row__right">✏️</div>';
                carrierRow.addEventListener('click', function () {
                    try {
                        Lampa.Input.edit({ title: 'Имя оператора', value: phoneCarrier(), free: true, nosave: true }, function (v) {
                            if (v && String(v).trim()) {
                                setPhoneCarrier(v);
                                applyThemeAttr();
                                renderThemesApp('colors', false);
                            }
                            try { Lampa.Controller.toggle(SCREEN_PHONE); } catch (e) {}
                        });
                    } catch (e) { noty('Ввод недоступен'); }
                });
                listEl.appendChild(carrierRow);
                items.push(carrierRow);

                var proxyRow = document.createElement('div');
                proxyRow.className = 'wph-row';
                proxyRow.innerHTML = ''
                    + '<div class="wph-row__ico">🔌</div>'
                    + '<div class="wph-row__main">'
                    + '  <div class="wph-row__title">Проверить WAP-подключение</div>'
                    + '  <div class="wph-row__sub">способ: ' + esc(proxyMode()) + '</div>'
                    + '</div>'
                    + '<div class="wph-row__right">▶</div>';
                proxyRow.addEventListener('click', function () { testConnection(); });
                listEl.appendChild(proxyRow);
                items.push(proxyRow);
            }

            viewBox.appendChild(listEl);
            nav = new IndexNav(items, wide ? 2 : 1);
            focusSubZone(preferTop ? 'top' : 'main', preferTop ? (themeTab === 'devices' ? 1 : 0) : 0);
        }

        function openAppByName(name) {
            if (name === 'bookmarks' || name === 'marks') renderBookmarksApp();
            else if (name === 'games') renderGamesApp();
            else if (name === 'calc') renderCalcApp();
            else if (name === 'notes') renderNotesApp();
            else if (name === 'stopwatch') renderStopwatchApp();
            else if (name === 'calendar') renderCalendarApp();
            else if (name === 'torch') renderTorchApp();
            else if (name === 'themes') renderThemesApp();
            else renderHomeApp();
        }

        function handleLeftSoftKey() {
            if (activeApp === 'home') renderThemesApp();
            else if (activeApp === 'bookmarks') askAddPhoneBookmark();
            else if (activeApp === 'games') openGames20FullList();
            else if (activeApp === 'calc') { calcPress(calcState, 'C'); updateCalcScreen(); }
            else if (activeApp === 'notes') askNewNote();
            else if (activeApp === 'stopwatch') { swRunning = false; swElapsed = 0; swLaps = []; renderStopwatchApp(); }
            else if (activeApp === 'calendar') { var n = new Date(); calYear = n.getFullYear(); calMonth = n.getMonth(); renderCalendarApp(); }
            else if (activeApp === 'torch') { torchIdx = (torchIdx + 1) % TORCH_MODES.length; renderTorchApp(); }
            else if (activeApp === 'themes') { renderThemesApp(themeTab === 'colors' ? 'devices' : 'colors', false); }
        }

        function handleBack() {
            if (subZone === 'top' && nav.items.length) {
                focusSubZone('main', nav.index < 0 ? 0 : nav.index);
                return;
            }
            if (activeApp !== 'home') {
                renderHomeApp();
                return;
            }
            Lampa.Activity.backward();
        }

        function controller() {
            return {
                toggle: function () {
                    focusSubZone(subZone);
                },
                update: function () {},
                up: function () {
                    if (activeApp === 'torch') { torchIdx = (torchIdx + TORCH_MODES.length - 1) % TORCH_MODES.length; renderTorchApp(); return; }
                    if (subZone === 'top') return;
                    if (nav.move('up') < 0 && topNav.items.length) {
                        focusSubZone('top', topNav.index < 0 ? 0 : topNav.index);
                    }
                },
                down: function () {
                    if (activeApp === 'torch') { torchIdx = (torchIdx + 1) % TORCH_MODES.length; renderTorchApp(); return; }
                    if (subZone === 'top') {
                        if (nav.items.length) focusSubZone('main', nav.index < 0 ? 0 : nav.index);
                        return;
                    }
                    nav.move('down');
                },
                left: function () {
                    if (activeApp === 'torch') { torchIdx = (torchIdx + TORCH_MODES.length - 1) % TORCH_MODES.length; renderTorchApp(); return; }
                    if (subZone === 'top') { topNav.move('left'); return; }
                    if (nav.move('left') < 0 && activeApp === 'home') {
                        try { Lampa.Controller.toggle('menu'); } catch (e) {}
                    }
                },
                right: function () {
                    if (activeApp === 'torch') { torchIdx = (torchIdx + 1) % TORCH_MODES.length; renderTorchApp(); return; }
                    if (subZone === 'top') { topNav.move('right'); return; }
                    nav.move('right');
                },
                enter: function () {
                    if (activeApp === 'torch') { torchIdx = (torchIdx + 1) % TORCH_MODES.length; renderTorchApp(); return; }
                    var el = subZone === 'top' ? topNav.current() : nav.current();
                    if (el) el.click();
                },
                long: function () {
                    if (activeApp === 'bookmarks' && subZone === 'main') {
                        var bmEl = nav.current();
                        if (!bmEl) return;
                        var bmIdx = bmEl.getAttribute ? bmEl.getAttribute('data-bm-idx') : null;
                        if (bmIdx !== null && bmIdx !== '') {
                            var bm = bookmarkItems[parseInt(bmIdx, 10)];
                            if (bm) phoneBookmarkMenu(bm);
                        }
                    } else if (activeApp === 'notes') {
                        var el = nav.current();
                        if (!el) return;
                        var idxAttr = el.getAttribute ? el.getAttribute('data-note-idx') : null;
                        if (idxAttr !== null && idxAttr !== '') {
                            var note = noteItems[parseInt(idxAttr, 10)];
                            if (note) noteMenu(note);
                        }
                    } else if (activeApp === 'home') {
                        renderThemesApp();
                    }
                },
                back: function () { handleBack(); }
            };
        }

        function onResize() {
            if (destroyed || phoneDevice() !== 'auto') return;
            var nextDev = resolvedDevice();
            if (nextDev !== lastResolvedDev) {
                applyThemeAttr();
                if (activeApp === 'home') renderHomeApp();
                else if (activeApp === 'bookmarks') renderBookmarksApp();
                else if (activeApp === 'games') renderGamesApp();
                else if (activeApp === 'themes') renderThemesApp();
            }
        }

        this.create = function () {
            logInfo('Открыт лаунчер устройства', {
                app: activeApp,
                theme: phoneTheme(),
                devicePref: phoneDevice(),
                deviceResolved: resolvedDevice()
            });
            injectStyles();

            root.className = 'wph-wrap';

            chassis.className = 'wph-chassis';

            var top = document.createElement('div');
            top.className = 'wph-top';
            top.innerHTML = '<div class="wph-led"></div><div class="wph-speaker"></div><div class="wph-brand">tvSA</div>';

            lcd.className = 'wph-lcd';
            applyThemeAttr();

            // Статус-бар телефона
            var status = document.createElement('div');
            status.className = 'wph-status';

            var sig = document.createElement('div');
            sig.className = 'wph-sig';
            sig.innerHTML = '<i></i><i></i><i></i><i></i>';

            var net = document.createElement('div');
            net.className = 'wph-net';
            net.textContent = 'EDGE';

            carrierEl.className = 'wph-carrier';
            carrierEl.textContent = phoneCarrier();

            statusClockEl.className = 'wph-clock';
            statusClockEl.textContent = formatClock();

            var bat = document.createElement('div');
            bat.className = 'wph-bat';
            bat.innerHTML = '<span class="wph-bat-box"><span class="wph-bat-fill"></span></span><span>96%</span>';

            status.appendChild(sig);
            status.appendChild(net);
            status.appendChild(carrierEl);
            status.appendChild(statusClockEl);
            status.appendChild(bat);

            // Шапка активного приложения
            var appbar = document.createElement('div');
            appbar.className = 'wph-appbar';
            appTitleEl.className = 'wph-appbar__title';
            appMetaEl.className = 'wph-appbar__meta';
            appbar.appendChild(appTitleEl);
            appbar.appendChild(appMetaEl);

            // Основная область экрана
            viewBox.className = 'wph-view';

            // Нижняя строка софт-клавиш
            var softkeys = document.createElement('div');
            softkeys.className = 'wph-softkeys';
            softLeftEl.className = 'wph-softkeys__btn';
            softOkEl.className = 'wph-softkeys__ok';
            softRightEl.className = 'wph-softkeys__btn';
            softLeftEl.addEventListener('click', handleLeftSoftKey);
            softRightEl.addEventListener('click', handleBack);
            softkeys.appendChild(softLeftEl);
            softkeys.appendChild(softOkEl);
            softkeys.appendChild(softRightEl);

            lcd.appendChild(status);
            lcd.appendChild(appbar);
            lcd.appendChild(viewBox);
            lcd.appendChild(softkeys);

            // Декоративная аппаратная полоска внизу корпуса
            var hwbar = document.createElement('div');
            hwbar.className = 'wph-hwbar';
            hwbar.innerHTML = '<div class="wph-hw-call"></div><div class="wph-hw-dpad">◀ ▲ OK ▼ ▶</div><div class="wph-hw-end"></div>';

            chassis.appendChild(top);
            chassis.appendChild(lcd);
            chassis.appendChild(hwbar);
            root.appendChild(chassis);

            openAppByName(activeApp);
            clockTimer = setInterval(updateClockUi, 15000);
            try {
                window.addEventListener('resize', onResize, false);
                window.addEventListener('orientationchange', onResize, false);
            } catch (e) {}

            _this.activity.loader(false);
            _this.activity.toggle();
        };

        this.start = function () {
            Lampa.Controller.add(SCREEN_PHONE, controller());
            Lampa.Controller.toggle(SCREEN_PHONE);

            // Обновляем корпус/ориентацию, закладки, бейджи и рекорды при возврате
            applyThemeAttr();
            updateClockUi();
            if (activeApp === 'home') renderHomeApp();
            else if (activeApp === 'bookmarks') renderBookmarksApp();
            else if (activeApp === 'games') renderGamesApp();

            bindDigits(function (n, rawDigit) {
                if (activeApp === 'calc') {
                    calcPress(calcState, String(rawDigit));
                    updateCalcScreen();
                    return true;
                }
                if (activeApp === 'home' && n >= 1 && n <= nav.items.length) {
                    nav.items[n - 1].click();
                    return true;
                }
                if (activeApp === 'bookmarks' && n >= 1 && n <= 9 && n <= bookmarkItems.length) {
                    openSite(bookmarkItems[n - 1]);
                    return true;
                }
                if (activeApp === 'games' && n >= 1 && n <= 9 && n <= GAMES20_CATALOG.length) {
                    launchGame20(GAMES20_CATALOG[n - 1]);
                    return true;
                }
                return false;
            });
        };

        this.pause = function () {};
        this.stop = function () { unbindDigits(); };
        this.render = function (js) { return js ? root : (window.$ ? $(root) : root); };
        this.destroy = function () {
            destroyed = true;
            clearAppTimers();
            if (clockTimer) { clearInterval(clockTimer); clockTimer = null; }
            try {
                window.removeEventListener('resize', onResize, false);
                window.removeEventListener('orientationchange', onResize, false);
            } catch (e) {}
            unbindDigits();
            if (root.parentNode) root.parentNode.removeChild(root);
        };
    }

    // =========================================================================
    // ЭКРАН: WAP-БРАУЗЕР (Игры / Картинки / Порталы / Закладки / Топ / Поиск)
    // =========================================================================
    var lastHomeTab = 'catalog';

    function WapHomeComponent(object) {
        var _this = this;
        var html = document.createElement('div');
        var chipsBox = document.createElement('div');
        var actionsBox = document.createElement('div');
        var tilesBox = document.createElement('div');
        var subLine = document.createElement('div');
        var chipNav = new IndexNav([], 7);
        var actionNav = new IndexNav([], 4);
        var nav = new IndexNav([], 4);
        var zone = 'tiles';
        var tab = object && object.tab ? object.tab : lastHomeTab;
        var sites = [];

        function columns() {
            try {
                if (Lampa.Platform && Lampa.Platform.screen) {
                    if (Lampa.Platform.screen('mobile')) return 2;
                    if (Lampa.Platform.screen('tablet')) return 3;
                }
            } catch (e) {}
            return 4;
        }

        function listFor(tabName) {
            if (tabName === 'marks') return bookmarks();
            if (tabName === 'top') return topSites(16);
            if (tabName === 'search') return [];

            var catMap = {
                games: 'Игры',
                pics: 'Картинки',
                portals: 'Порталы'
            };
            var wantCat = catMap[tabName] || '';
            var out = [];
            for (var i = 0; i < CATALOG.length; i++) {
                if (!wantCat || CATALOG[i].cat === wantCat) out.push(CATALOG[i]);
            }
            return out;
        }

        function buildChips() {
            var prevIdx = chipNav.index;
            chipsBox.innerHTML = '';
            var markCount = bookmarks().length;
            var defs = [
                { id: 'catalog', label: '🌐 Все' },
                { id: 'games', label: '🎮 Игры' },
                { id: 'pics', label: '🖼 Картинки' },
                { id: 'portals', label: '📡 Порталы' },
                { id: 'marks', label: '⭐ Закладки' + (markCount ? (' (' + markCount + ')') : '') },
                { id: 'top', label: '🔥 Топ' },
                { id: 'search', label: '🔎 Поиск' }
            ];
            var items = [];

            for (var i = 0; i < defs.length; i++) {
                (function (def) {
                    var el = document.createElement('div');
                    el.className = 'wap-chip' + (tab === def.id ? ' wap-chip--active' : '');
                    el.textContent = def.label;
                    el.addEventListener('click', function () { setTab(def.id); });
                    el.addEventListener('hover:enter', function () { setTab(def.id); });
                    chipsBox.appendChild(el);
                    items.push(el);
                })(defs[i]);
            }

            chipNav = new IndexNav(items, defs.length);
            var idx = 0;
            for (var j = 0; j < defs.length; j++) if (defs[j].id === tab) idx = j;
            if (zone === 'chips') chipNav.focus(prevIdx >= 0 ? prevIdx : idx, true);
            else chipNav.index = idx;
        }

        function buildActions() {
            actionsBox.innerHTML = '';
            var btns = [];

            function addAction(label, cls, fn) {
                var el = document.createElement('div');
                el.className = 'wap-btn' + (cls ? (' ' + cls) : '');
                el.textContent = label;
                el.addEventListener('click', fn);
                el.addEventListener('hover:enter', fn);
                actionsBox.appendChild(el);
                btns.push(el);
            }

            if (tab === 'marks') {
                addAction('➕ Добавить закладку', 'wap-btn--accent', askAddBookmark);
                addAction('🌐 Открыть адрес', '', askOpenUrl);
                addAction('✨ Стартовая подборка WAP', '', function () {
                    addStarterBookmarks();
                    refreshView(true);
                });
            } else if (tab === 'search') {
                addAction('🔎 Поиск DuckDuckGo Lite…', 'wap-btn--accent', function () { askSearch('ddg'); });
                addAction('🐸 Поиск FrogFind (ретро)…', '', function () { askSearch('frog'); });
                addAction('🌐 Открыть любой адрес…', '', askOpenUrl);
            }

            actionsBox.style.display = btns.length ? '' : 'none';
            actionNav = new IndexNav(btns, btns.length || 1);
        }

        function buildTiles() {
            tilesBox.innerHTML = '';
            sites = listFor(tab);
            var items = [];

            if (tab === 'search') {
                var notice = document.createElement('div');
                notice.className = 'wap-notice';
                notice.innerHTML = '<b>Поиск и ввод адреса</b><br>'
                    + 'Выберите поисковик выше или откройте любую ссылку напрямую — страница откроется '
                    + 'во встроенном окне с картинками и без ошибки ERR_BLOCKED_BY_RESPONSE.';
                tilesBox.appendChild(notice);
                nav = new IndexNav([], 1);
                return;
            }

            if (!sites.length) {
                var empty = document.createElement('div');
                empty.className = 'wap-empty';
                empty.textContent = tab === 'marks'
                    ? 'Закладок пока нет. Нажмите «➕ Добавить закладку» или «✨ Стартовая подборка WAP», либо удерживайте OK на любом сайте в каталоге.'
                    : 'В этом разделе пока пусто.';
                tilesBox.appendChild(empty);
                nav = new IndexNav([], columns());
                return;
            }

            for (var i = 0; i < sites.length; i++) {
                (function (site, index) {
                    var el = document.createElement('div');
                    el.className = 'wap-tile';
                    el.setAttribute('data-index', String(index));

                    var hasMirrors = site.mirrors && site.mirrors.length > 0;
                    var badges = '';
                    if (hasMirrors) badges += '<span title="Есть зеркала">🔀</span>';
                    if (tab !== 'marks' && isBookmarked(site.url)) badges += '<span>⭐</span>';

                    el.innerHTML = ''
                        + '<div class="wap-tile__num">' + (index < 9 ? (index + 1) : '') + '</div>'
                        + '<div class="wap-tile__emoji">' + esc(site.emoji || '🌐') + '</div>'
                        + '<div class="wap-tile__name">' + esc(site.name || hostOf(site.url)) + '</div>'
                        + '<div class="wap-tile__note">' + esc(site.note || hostOf(site.url)) + '</div>'
                        + (badges ? ('<div class="wap-tile__badges">' + badges + '</div>') : '');

                    el.addEventListener('click', function () { openSite(site); });
                    el.addEventListener('hover:enter', function () { openSite(site); });
                    el.addEventListener('contextmenu', function (ev) {
                        if (ev && ev.preventDefault) ev.preventDefault();
                        siteMenu(site);
                    });

                    tilesBox.appendChild(el);
                    items.push(el);
                })(sites[i], i);
            }

            nav = new IndexNav(items, columns());
        }

        function clearAllFocus() {
            var boxes = [chipsBox, actionsBox, tilesBox];
            for (var b = 0; b < boxes.length; b++) {
                var els = boxes[b].querySelectorAll('.focus');
                for (var i = 0; i < els.length; i++) els[i].classList.remove('focus');
            }
        }

        function toChips() {
            zone = 'chips';
            clearAllFocus();
            chipNav.focus(chipNav.index < 0 ? 0 : chipNav.index, true);
        }

        function toActions() {
            if (!actionNav.items.length) return toTiles();
            zone = 'actions';
            clearAllFocus();
            actionNav.focus(actionNav.index < 0 ? 0 : actionNav.index, true);
        }

        function toTiles() {
            if (!nav.items.length) {
                if (actionNav.items.length) return toActions();
                return toChips();
            }
            zone = 'tiles';
            clearAllFocus();
            nav.focus(nav.index < 0 ? 0 : nav.index, true);
        }

        function refreshView(focusContent) {
            buildChips();
            buildActions();
            buildTiles();

            if (focusContent === false) {
                toChips();
            } else if (nav.items.length) {
                toTiles();
            } else if (actionNav.items.length) {
                toActions();
            } else {
                toChips();
            }
        }

        function setTab(name, focusContent) {
            tab = name;
            lastHomeTab = name;
            nav.index = 0;
            actionNav.index = 0;
            refreshView(focusContent);
        }

        function askSearch(engine) {
            try {
                var title = engine === 'frog' ? 'Поиск в FrogFind' : 'Поиск в DuckDuckGo Lite';
                Lampa.Input.edit({ title: title, value: '', free: true, nosave: true }, function (value) {
                    if (!value) return;
                    var q = encodeURIComponent(String(value).trim());
                    var u = engine === 'frog'
                        ? ('http://frogfind.com/?q=' + q)
                        : ('https://lite.duckduckgo.com/lite/?q=' + q);
                    openSite({ url: u, name: 'Поиск: ' + value });
                });
            } catch (e) { noty('Ввод недоступен'); }
        }

        function askOpenUrl() {
            try {
                Lampa.Input.edit({ title: 'Открыть адрес сайта', value: 'https://', free: true, nosave: true }, function (value) {
                    var u = normalizeUrl(value);
                    if (!u || u === 'https://') return;
                    openSite({ url: u, name: hostOf(u) });
                });
            } catch (e) { noty('Ввод недоступен'); }
        }

        function askAddBookmark() {
            try {
                Lampa.Input.edit({ title: 'Адрес для закладки', value: 'https://', free: true, nosave: true }, function (urlVal) {
                    var u = normalizeUrl(urlVal);
                    if (!u || u === 'https://') return;
                    var defName = hostOf(u);
                    try {
                        Lampa.Input.edit({ title: 'Название закладки', value: defName, free: true, nosave: true }, function (nameVal) {
                            var nm = String(nameVal || '').trim() || defName;
                            addBookmark({ url: u, name: nm, note: hostOf(u), emoji: '⭐' });
                            refreshView(true);
                        });
                    } catch (e2) {
                        addBookmark({ url: u, name: defName, note: hostOf(u), emoji: '⭐' });
                        refreshView(true);
                    }
                });
            } catch (e) { noty('Ввод недоступен'); }
        }

        function openMirrorSelect(site, backCtrl) {
            var all = [site.url].concat(site.mirrors || []);
            var items = [];
            for (var i = 0; i < all.length; i++) {
                items.push({
                    title: (i === 0 ? '★ Основной: ' : '🔀 Зеркало ' + i + ': ') + hostOf(all[i]),
                    url: all[i]
                });
            }
            try {
                Lampa.Select.show({
                    title: 'Зеркала · ' + (site.name || hostOf(site.url)),
                    items: items,
                    onSelect: function (item) {
                        var rest = all.filter(function (u) { return u !== item.url; });
                        openSite({ url: item.url, name: site.name, emoji: site.emoji, note: site.note, mirrors: rest });
                    },
                    onBack: function () {
                        try { Lampa.Controller.toggle(backCtrl); } catch (e) {}
                    }
                });
            } catch (e) { noty('Меню недоступно'); }
        }

        function siteMenu(site) {
            var inMarks = tab === 'marks';
            var marksList = inMarks ? bookmarks() : [];
            var markIdx = inMarks ? findBookmarkIndex(marksList, site.url) : -1;
            var hasMirrors = site.mirrors && site.mirrors.length > 0;
            var items = [
                { title: '▶ Открыть', action: 'open' }
            ];

            if (hasMirrors) {
                items.push({ title: '🔀 Выбрать зеркало (' + (site.mirrors.length + 1) + ')', action: 'mirrors' });
            }

            if (inMarks && markIdx >= 0) {
                items.push({ title: '✏️ Переименовать', action: 'rename' });
                items.push({ title: '🔗 Изменить адрес', action: 'edit_url' });
                if (markIdx > 0) items.push({ title: '⬆ Поднять выше', action: 'move_up' });
                if (markIdx < marksList.length - 1) items.push({ title: '⬇ Опустить ниже', action: 'move_down' });
                items.push({ title: '🗑 Удалить из закладок', action: 'remove' });
            } else {
                items.push({
                    title: isBookmarked(site.url) ? '✖ Убрать из закладок' : '⭐ В закладки',
                    action: 'mark'
                });
            }

            items.push({ title: '🌐 Открыть во внешнем браузере', action: 'external' });
            items.push({ title: 'ℹ️ ' + hostOf(site.url), action: 'none' });

            try {
                var backCtrl = (Lampa.Controller.enabled() && Lampa.Controller.enabled().name) || SCREEN_HOME;
                Lampa.Select.show({
                    title: site.name || hostOf(site.url),
                    items: items,
                    onSelect: function (item) {
                        if (item.action === 'open') { openSite(site); return; }
                        if (item.action === 'mirrors') { openMirrorSelect(site, backCtrl); return; }
                        if (item.action === 'mark') { toggleBookmark(site); refreshView(true); }
                        if (item.action === 'remove') { removeBookmark(site.url); refreshView(true); }
                        if (item.action === 'move_up') { moveBookmark(site.url, -1); refreshView(true); }
                        if (item.action === 'move_down') { moveBookmark(site.url, 1); refreshView(true); }
                        if (item.action === 'external') { openExternalUrl(site.url); }
                        if (item.action === 'rename') {
                            try {
                                Lampa.Input.edit({ title: 'Новое название', value: site.name || '', free: true, nosave: true }, function (v) {
                                    if (v && String(v).trim()) {
                                        updateBookmark(site.url, { name: String(v).trim() });
                                        noty('Переименовано');
                                        refreshView(true);
                                    }
                                    try { Lampa.Controller.toggle(backCtrl); } catch (e) {}
                                });
                            } catch (e2) { noty('Ввод недоступен'); }
                            return;
                        }
                        if (item.action === 'edit_url') {
                            try {
                                Lampa.Input.edit({ title: 'Новый адрес', value: site.url, free: true, nosave: true }, function (v) {
                                    var nu = normalizeUrl(v);
                                    if (nu && nu !== 'https://') {
                                        updateBookmark(site.url, { url: nu });
                                        noty('Адрес обновлён');
                                        refreshView(true);
                                    }
                                    try { Lampa.Controller.toggle(backCtrl); } catch (e) {}
                                });
                            } catch (e3) { noty('Ввод недоступен'); }
                            return;
                        }
                        try { Lampa.Controller.toggle(backCtrl); } catch (e) {}
                    },
                    onBack: function () {
                        try { Lampa.Controller.toggle(backCtrl); } catch (e) {}
                    }
                });
            } catch (e) { noty('Меню недоступно'); }
        }

        function controller() {
            return {
                toggle: function () {
                    if (zone === 'chips') chipNav.focus(chipNav.index < 0 ? 0 : chipNav.index, true);
                    else if (zone === 'actions') actionNav.focus(actionNav.index < 0 ? 0 : actionNav.index, true);
                    else if (nav.items.length) nav.focus(nav.index < 0 ? 0 : nav.index, true);
                    else if (actionNav.items.length) toActions();
                    else toChips();
                },
                update: function () {},
                up: function () {
                    if (zone === 'chips') return;
                    if (zone === 'actions') { toChips(); return; }
                    if (nav.move('up') < 0) {
                        if (actionNav.items.length) toActions();
                        else toChips();
                    }
                },
                down: function () {
                    if (zone === 'chips') {
                        if (actionNav.items.length) toActions();
                        else toTiles();
                        return;
                    }
                    if (zone === 'actions') {
                        if (nav.items.length) toTiles();
                        return;
                    }
                    nav.move('down');
                },
                left: function () {
                    if (zone === 'chips') {
                        if (chipNav.move('left') < 0) { try { Lampa.Controller.toggle('menu'); } catch (e) {} }
                        return;
                    }
                    if (zone === 'actions') {
                        if (actionNav.move('left') < 0) { try { Lampa.Controller.toggle('menu'); } catch (e) {} }
                        return;
                    }
                    if (nav.move('left') < 0) { try { Lampa.Controller.toggle('menu'); } catch (e) {} }
                },
                right: function () {
                    if (zone === 'chips') { chipNav.move('right'); return; }
                    if (zone === 'actions') { actionNav.move('right'); return; }
                    nav.move('right');
                },
                enter: function () {
                    var el = zone === 'chips'
                        ? chipNav.current()
                        : (zone === 'actions' ? actionNav.current() : nav.current());
                    if (el) el.click();
                },
                long: function () {
                    if (zone !== 'tiles') return;
                    var el = nav.current();
                    if (!el) return;
                    var idxAttr = el.getAttribute ? el.getAttribute('data-index') : null;
                    if (idxAttr === null || idxAttr === '') return;
                    var site = sites[parseInt(idxAttr, 10)];
                    if (site) siteMenu(site);
                },
                back: function () {
                    if (zone === 'chips' && (nav.items.length || actionNav.items.length)) {
                        toTiles();
                        return;
                    }
                    Lampa.Activity.backward();
                }
            };
        }

        this.create = function () {
            logInfo('Открыт экран WAP-браузера', { tab: tab });
            injectStyles();

            html.className = 'wap-screen';

            var head = document.createElement('div');
            head.className = 'wap-head';

            var title = document.createElement('div');
            title.className = 'wap-title';
            title.textContent = 'WAP-браузер';

            subLine.className = 'wap-sub';
            subLine.textContent = 'старые WAP-сайты с картинками и играми · цифры 1–9';

            var hint = document.createElement('div');
            hint.className = 'wap-hint';
            hint.textContent = 'OK — открыть · удерживайте OK — меню / зеркала / закладки';

            head.appendChild(title);
            head.appendChild(subLine);
            head.appendChild(hint);

            chipsBox.className = 'wap-chips';
            actionsBox.className = 'wap-actions';
            tilesBox.className = 'wap-tiles';

            html.appendChild(head);
            html.appendChild(chipsBox);
            html.appendChild(actionsBox);
            html.appendChild(tilesBox);

            refreshView(true);

            _this.activity.loader(false);
            _this.activity.toggle();
        };

        this.start = function () {
            Lampa.Controller.add(SCREEN_HOME, controller());
            Lampa.Controller.toggle(SCREEN_HOME);

            bindDigits(function (n) {
                if (zone !== 'tiles') return false;
                if (n < 1 || n > sites.length) return false;
                var site = sites[n - 1];
                if (!site) return false;
                openSite(site);
                return true;
            });
        };

        this.pause = function () {};
        this.stop = function () { unbindDigits(); };
        this.render = function (js) { return js ? html : (window.$ ? $(html) : html); };
        this.destroy = function () {
            unbindDigits();
            if (html.parentNode) html.parentNode.removeChild(html);
        };
    }

    // =========================================================================
    // ЦИФРЫ (0–9)
    // =========================================================================
    var digitHandler = null;
    var digitListener = null;

    function bindDigits(cb) {
        unbindDigits();
        digitHandler = cb;

        try {
            if (!Lampa.Keypad || !Lampa.Keypad.listener || typeof Lampa.Keypad.listener.follow !== 'function') return;

            digitListener = function (e) {
                if (!e || e.code === undefined) return;
                var code = e.code;

                if (code >= 48 && code <= 57) {
                    var raw = code - 48;
                    var n = raw === 0 ? 10 : raw;
                    if (digitHandler) digitHandler(n, raw);
                }
            };

            Lampa.Keypad.listener.follow('keydown', digitListener);
        } catch (err) {}
    }

    function unbindDigits() {
        try {
            if (digitListener && Lampa.Keypad && Lampa.Keypad.listener && typeof Lampa.Keypad.listener.remove === 'function') {
                Lampa.Keypad.listener.remove('keydown', digitListener);
            }
        } catch (e) {}
        digitListener = null;
        digitHandler = null;
    }

    // =========================================================================
    // ОТКРЫТИЕ САЙТА (ТОЛЬКО ВИЗУАЛЬНОЕ БЕЗОПАСНОЕ ОКНО)
    // =========================================================================
    function openSite(site) {
        if (!site || !site.url) {
            logWarn('openSite вызван без адреса');
            return;
        }

        var url = normalizeUrl(site.url);
        if (!url) return;

        var catSite = findCatalogSite(url);
        var mirrors = (site.mirrors && site.mirrors.length)
            ? site.mirrors.slice(0)
            : (catSite && catSite.mirrors ? catSite.mirrors.slice(0) : []);

        logInfo('Открытие сайта', { name: site.name || hostOf(url), host: hostOf(url), mirrors: mirrors.length });
        countVisit(url);

        try {
            Lampa.Activity.push({
                url: url,
                title: site.name || hostOf(url),
                component: SCREEN_PAGE,
                wap_name: site.name || hostOf(url),
                wap_emoji: site.emoji || (catSite && catSite.emoji) || '',
                wap_note: site.note || (catSite && catSite.note) || '',
                wap_mirrors: mirrors,
                page: 1
            });
        } catch (e2) {
            logError('Не удалось открыть сайт', { host: hostOf(url), error: e2.message });
            noty('Не удалось открыть');
        }
    }

    // =========================================================================
    // ЭКРАН: СТРАНИЦА (БЕЗОПАСНОЕ ВСТРОЕННОЕ ОКНО С КАРТИНКАМИ И ЗЕРКАЛАМИ)
    // =========================================================================
    var frameSeq = 0;

    function WapPageComponent(object) {
        var _this = this;
        var url = object.url || '';
        var name = object.wap_name || object.title || hostOf(url);
        var siteEmoji = object.wap_emoji || '';
        var siteNote = object.wap_note || '';
        var siteMirrors = (object.wap_mirrors && object.wap_mirrors.length) ? object.wap_mirrors.slice(0) : [];

        var html = document.createElement('div');
        var bar = document.createElement('div');
        var subLine = document.createElement('div');
        var bodyBox = document.createElement('div');
        var frameEl = null;
        var errNav = new IndexNav([], 1);
        var barNav = new IndexNav([], 6);
        var pageHistory = [];
        var pageUrl = url;
        var pageTitle = name;
        var titleEl = null;
        var loadGen = 0;
        var activeReq = null;
        var destroyed = false;
        var zone = 'frame';
        var contentZone = 'frame';
        var frameToken = 'wap_' + (++frameSeq) + '_' + Math.floor(Math.random() * 1e9);

        function allMirrors() {
            var list = [pageUrl];
            for (var i = 0; i < siteMirrors.length; i++) {
                if (siteMirrors[i] && list.indexOf(siteMirrors[i]) < 0) list.push(siteMirrors[i]);
            }
            return list;
        }

        function setSub(text) { subLine.textContent = text || ''; }

        function abortActive() {
            if (activeReq && typeof activeReq.abort === 'function') {
                try { activeReq.abort(); } catch (e) {}
            }
            activeReq = null;
        }

        function clearFocus(box) {
            if (!box || !box.querySelectorAll) return;
            var els = box.querySelectorAll('.focus');
            for (var i = 0; i < els.length; i++) els[i].classList.remove('focus');
        }

        function sendToFrame(msg) {
            try {
                if (frameEl && frameEl.contentWindow) frameEl.contentWindow.postMessage(msg, '*');
            } catch (e) {}
        }

        function toBar() {
            zone = 'bar';
            clearFocus(bodyBox);
            sendToFrame({ wapClearFocus: frameToken });
            if (barNav.items.length) barNav.focus(barNav.index < 0 ? 0 : barNav.index, true);
        }

        function toContent() {
            zone = contentZone;
            clearFocus(bar);
            if (zone === 'error' && errNav.items.length) {
                errNav.focus(errNav.index < 0 ? 0 : errNav.index, true);
            }
        }

        function buildBar() {
            var prevIdx = barNav.index;
            bar.innerHTML = '';
            var marked = isBookmarked(pageUrl);
            var defs = [
                { label: '⬅ Назад', action: back },
                { label: '🔄 Обновить', action: reload },
                {
                    label: marked ? '★ В закладках' : '☆ В закладки',
                    action: function () {
                        toggleBookmark({
                            url: pageUrl,
                            name: pageTitle,
                            note: siteNote || hostOf(pageUrl),
                            emoji: siteEmoji || '⭐',
                            mirrors: siteMirrors
                        });
                        buildBar();
                    }
                }
            ];

            if (siteMirrors.length > 0) {
                defs.push({ label: '🔀 Зеркала (' + allMirrors().length + ')', action: openMirrorPicker });
            }

            defs.push({ label: '🌐 Адрес', action: askUrl });
            defs.push({ label: '🏠 Домой', action: function () { Lampa.Activity.backward(); } });

            var btns = [];
            for (var i = 0; i < defs.length; i++) {
                (function (def) {
                    var el = document.createElement('div');
                    el.className = 'wap-btn';
                    el.textContent = def.label;
                    el.addEventListener('click', function () { def.action(); });
                    el.addEventListener('hover:enter', function () { def.action(); });
                    bar.appendChild(el);
                    btns.push(el);
                })(defs[i]);
            }

            barNav = new IndexNav(btns, btns.length);
            if (zone === 'bar') barNav.focus(prevIdx >= 0 ? prevIdx : 0, true);
        }

        function back() {
            if (pageHistory.length) {
                var prev = pageHistory.pop();
                logDebug('Возврат в истории', { to: hostOf(prev.url), left: pageHistory.length });
                pageUrl = prev.url;
                pageTitle = prev.title;
                if (titleEl) titleEl.textContent = pageTitle;
                buildBar();
                renderFrame();
                return;
            }
            Lampa.Activity.backward();
        }

        function reload() {
            logDebug('Перезагрузка страницы', { host: hostOf(pageUrl) });
            renderFrame();
        }

        function goTo(link) {
            if (!link || !link.url) return;
            var nextUrl = normalizeUrl(link.url);
            if (!nextUrl) return;
            logInfo('Переход по ссылке', { title: link.title || hostOf(nextUrl), host: hostOf(nextUrl) });
            pageHistory.push({ url: pageUrl, title: pageTitle });
            pageUrl = nextUrl;
            pageTitle = link.title || hostOf(nextUrl);
            if (titleEl) titleEl.textContent = pageTitle;
            setSub(hostOf(pageUrl));
            buildBar();
            renderFrame();
        }

        function switchToMirror(mirrorUrl) {
            if (!mirrorUrl || mirrorUrl === pageUrl) return;
            var prev = pageUrl;
            if (siteMirrors.indexOf(prev) < 0) siteMirrors.push(prev);
            siteMirrors = siteMirrors.filter(function (u) { return u !== mirrorUrl; });
            pageUrl = mirrorUrl;
            buildBar();
            renderFrame(true);
        }

        function openMirrorPicker() {
            var list = allMirrors();
            var items = [];
            for (var i = 0; i < list.length; i++) {
                items.push({
                    title: (list[i] === pageUrl ? '✓ ' : '🔀 ') + hostOf(list[i]),
                    url: list[i]
                });
            }
            try {
                Lampa.Select.show({
                    title: 'Зеркала · ' + pageTitle,
                    items: items,
                    onSelect: function (item) {
                        if (item.url !== pageUrl) switchToMirror(item.url);
                        try { Lampa.Controller.toggle(SCREEN_PAGE); } catch (e) {}
                    },
                    onBack: function () { try { Lampa.Controller.toggle(SCREEN_PAGE); } catch (e) {} }
                });
            } catch (e) { noty('Меню недоступно'); }
        }

        function onFrameMessage(ev) {
            if (destroyed || !ev || !ev.data) return;
            if (frameEl && frameEl.contentWindow && ev.source !== frameEl.contentWindow) return;

            var d = ev.data;
            if (d.wapScrollState === frameToken) return;

            if (d.wapTopBar === frameToken) {
                toBar();
                return;
            }

            if (d.wapNeedMenu === frameToken) {
                openPageMenu();
                return;
            }

            if (d.wapInput === frameToken) {
                try {
                    Lampa.Input.edit({
                        title: d.placeholder || 'Введите текст',
                        value: d.value || '',
                        free: true,
                        nosave: true
                    }, function (val) {
                        if (typeof val === 'string') {
                            sendToFrame({ wapFillInput: frameToken, value: val });
                        }
                        try { Lampa.Controller.toggle(SCREEN_PAGE); } catch (e) {}
                    });
                } catch (e) { noty('Ввод недоступен'); }
                return;
            }

            if (d.wapNav === frameToken) {
                var nextUrl = String(d.url || '').trim();
                if (!/^https?:\/\//i.test(nextUrl)) return;
                goTo({ url: nextUrl, title: d.title || hostOf(nextUrl) });
            }
        }

        function writeFrameDocument(iframe, docHtml) {
            if ('srcdoc' in iframe) {
                iframe.setAttribute('sandbox', 'allow-scripts allow-forms');
                iframe.removeAttribute('src');
                iframe.srcdoc = docHtml;
                return;
            }

            iframe.removeAttribute('sandbox');
            iframe.src = 'about:blank';
            setTimeout(function () {
                if (destroyed) return;
                try {
                    var doc = iframe.contentDocument || (iframe.contentWindow && iframe.contentWindow.document);
                    if (doc) {
                        doc.open();
                        doc.write(docHtml);
                        doc.close();
                    }
                } catch (e) {
                    logWarn('Не удалось записать документ во встроенное окно', { error: e.message });
                }
            }, 30);
        }

        function renderFrame(noAutoMirror) {
            abortActive();
            var myGen = ++loadGen;
            var candidates = [pageUrl];
            if (!noAutoMirror && siteMirrors.length) {
                for (var m = 0; m < siteMirrors.length; m++) {
                    if (siteMirrors[m] && candidates.indexOf(siteMirrors[m]) < 0) candidates.push(siteMirrors[m]);
                }
            }

            contentZone = 'frame';
            if (zone !== 'bar') zone = 'frame';

            bodyBox.innerHTML = '';
            var waitEl = document.createElement('div');
            waitEl.className = 'wap-notice';
            waitEl.textContent = 'Загрузка: ' + hostOf(pageUrl) + '…';
            bodyBox.appendChild(waitEl);
            setSub('Загрузка: ' + hostOf(pageUrl));

            var errors = [];

            function tryCandidate(idx) {
                if (destroyed || myGen !== loadGen) return;

                if (idx >= candidates.length) {
                    showLoadError(errors.join(' '));
                    return;
                }

                var target = candidates[idx];
                if (idx > 0) {
                    logInfo('Автопереключение на зеркало', { from: hostOf(pageUrl), to: hostOf(target) });
                    waitEl.textContent = 'Основной недоступен — пробую зеркало: ' + hostOf(target) + '…';
                    setSub('Зеркало: ' + hostOf(target));
                }

                activeReq = fetchThroughChain(
                    target,
                    function (raw, viaLabel, finalUrl) {
                        if (destroyed || myGen !== loadGen) return;

                        if (target !== pageUrl) {
                            var old = pageUrl;
                            pageUrl = target;
                            if (siteMirrors.indexOf(old) < 0) siteMirrors.push(old);
                            siteMirrors = siteMirrors.filter(function (u) { return u !== target; });
                            buildBar();
                        }

                        var base = finalUrl || target;
                        var t = extractHtmlTitle(raw);
                        if (t) {
                            pageTitle = t;
                            if (titleEl) titleEl.textContent = pageTitle;
                            _this.activity.title = pageTitle;
                        }

                        var docHtml = prepareFrameHtml(raw, base, pageTitle, frameToken);

                        bodyBox.innerHTML = '';
                        frameEl = document.createElement('iframe');
                        frameEl.className = 'wap-frame';
                        frameEl.setAttribute('referrerpolicy', 'no-referrer');
                        bodyBox.appendChild(frameEl);
                        writeFrameDocument(frameEl, docHtml);

                        logInfo('Страница открыта (srcdoc)', { host: hostOf(base), via: viaLabel, bytes: docHtml.length });
                        setSub(hostOf(base) + ' · ' + viaLabel + ' · ↑↓ ссылки · ←→ прокрутка · удерж. OK — меню');
                    },
                    function (details) {
                        if (destroyed || myGen !== loadGen) return;
                        errors.push(hostOf(target) + ': ' + details);
                        tryCandidate(idx + 1);
                    }
                );
            }

            tryCandidate(0);
        }

        function showLoadError(details) {
            logWarn('Страница не загрузилась', { host: hostOf(pageUrl), details: details });
            contentZone = 'error';
            if (zone !== 'bar') zone = 'error';
            bodyBox.innerHTML = '';

            var notice = document.createElement('div');
            notice.className = 'wap-notice';
            notice.innerHTML = '<b>' + esc(pageTitle) + '</b><br>'
                + 'Не удалось загрузить страницу. ' + esc(details) + '<br><br>'
                + 'Попробуйте повторить, выбрать зеркало, сменить способ загрузки в настройках '
                + '(Настройки → Телефон и WAP → «Как получать страницы») или открыть сайт во внешнем браузере.';
            bodyBox.appendChild(notice);

            var box = document.createElement('div');
            box.className = 'wap-err-actions';
            var btns = [];

            function addBtn(label, fn) {
                var b = document.createElement('div');
                b.className = 'wap-btn';
                b.textContent = label;
                b.addEventListener('click', fn);
                b.addEventListener('hover:enter', fn);
                box.appendChild(b);
                btns.push(b);
            }

            addBtn('🔄 Попробовать снова', function () { renderFrame(); });

            for (var i = 0; i < siteMirrors.length && i < 3; i++) {
                (function (mUrl) {
                    addBtn('🔀 Открыть зеркало: ' + hostOf(mUrl), function () { switchToMirror(mUrl); });
                })(siteMirrors[i]);
            }

            addBtn('🔗 Открыть во внешнем браузере', function () { openExternalUrl(pageUrl); });
            addBtn('🌐 Прямой iframe (если сайт разрешает встраивание)', function () { renderDirectFrame(); });

            bodyBox.appendChild(box);
            errNav = new IndexNav(btns, 1);
            if (zone !== 'bar') errNav.focus(0, true);
        }

        function renderDirectFrame() {
            abortActive();
            ++loadGen;
            contentZone = 'frame';
            if (zone !== 'bar') zone = 'frame';

            bodyBox.innerHTML = '';
            frameEl = document.createElement('iframe');
            frameEl.className = 'wap-frame';
            frameEl.setAttribute('referrerpolicy', 'no-referrer');
            frameEl.setAttribute('allow', 'fullscreen');
            frameEl.src = pageUrl;

            logInfo('Прямой iframe (по запросу)', { host: hostOf(pageUrl) });
            bodyBox.appendChild(frameEl);
            setSub(hostOf(pageUrl) + ' · прямой iframe · если заблокирован — нажмите «🔄 Обновить»');
        }

        function openPageMenu() {
            try {
                var items = [
                    { title: '🔄 Обновить', action: 'reload' },
                    { title: isBookmarked(pageUrl) ? '✖ Убрать из закладок' : '⭐ В закладки', action: 'mark' }
                ];

                if (siteMirrors.length > 0) {
                    items.push({ title: '🔀 Выбрать зеркало (' + allMirrors().length + ')', action: 'mirrors' });
                }

                items.push({ title: '🌐 Открыть другой адрес…', action: 'url' });
                items.push({ title: '🔗 Открыть во внешнем браузере', action: 'external' });
                items.push({ title: '⚡ Прямой iframe (без прокси)', action: 'direct' });

                Lampa.Select.show({
                    title: pageTitle,
                    items: items,
                    onSelect: function (item) {
                        if (item.action === 'reload') renderFrame();
                        if (item.action === 'mark') {
                            toggleBookmark({
                                url: pageUrl,
                                name: pageTitle,
                                note: siteNote || hostOf(pageUrl),
                                emoji: siteEmoji || '⭐',
                                mirrors: siteMirrors
                            });
                            buildBar();
                        }
                        if (item.action === 'mirrors') { openMirrorPicker(); return; }
                        if (item.action === 'url') { askUrl(); return; }
                        if (item.action === 'external') openExternalUrl(pageUrl);
                        if (item.action === 'direct') renderDirectFrame();
                        try { Lampa.Controller.toggle(SCREEN_PAGE); } catch (e) {}
                    },
                    onBack: function () { try { Lampa.Controller.toggle(SCREEN_PAGE); } catch (e) {} }
                });
            } catch (e) { noty('Меню недоступно'); }
        }

        function askUrl() {
            try {
                Lampa.Input.edit({ title: 'Адрес сайта', value: pageUrl, free: true, nosave: true }, function (value) {
                    var u = normalizeUrl(value);
                    if (!u || u === 'https://') return;
                    siteMirrors = [];
                    goTo({ url: u, title: hostOf(u) });
                });
            } catch (e) {}
        }

        function scrollFrame(dy) {
            sendToFrame({ wapScroll: frameToken, dy: dy });
            try { if (frameEl && frameEl.contentWindow) frameEl.contentWindow.scrollBy(0, dy); } catch (e) {}
        }

        function controller() {
            return {
                toggle: function () {
                    if (zone === 'bar' && barNav.items.length) {
                        barNav.focus(barNav.index < 0 ? 0 : barNav.index, true);
                    } else if (zone === 'error' && errNav.items.length) {
                        errNav.focus(errNav.index < 0 ? 0 : errNav.index, true);
                    }
                },
                update: function () {},
                up: function () {
                    if (zone === 'bar') return;
                    if (zone === 'error') {
                        if (errNav.move('up') < 0) toBar();
                        return;
                    }
                    sendToFrame({ wapStep: frameToken, dir: -1 });
                },
                down: function () {
                    if (zone === 'bar') {
                        toContent();
                        if (zone === 'frame') sendToFrame({ wapStep: frameToken, dir: 1 });
                        return;
                    }
                    if (zone === 'error') { errNav.move('down'); return; }
                    sendToFrame({ wapStep: frameToken, dir: 1 });
                },
                left: function () {
                    if (zone === 'bar') { barNav.move('left'); return; }
                    if (zone === 'error') { toBar(); return; }
                    scrollFrame(-220);
                },
                right: function () {
                    if (zone === 'bar') { barNav.move('right'); return; }
                    if (zone === 'error') { toBar(); return; }
                    scrollFrame(220);
                },
                enter: function () {
                    if (zone === 'bar') {
                        var b = barNav.current();
                        if (b) b.click();
                        return;
                    }
                    if (zone === 'error') {
                        var e = errNav.current();
                        if (e) e.click();
                        return;
                    }
                    sendToFrame({ wapEnter: frameToken });
                },
                long: function () {
                    openPageMenu();
                },
                back: function () {
                    if (zone === 'bar' && contentZone === 'frame') { toContent(); return; }
                    back();
                }
            };
        }

        this.create = function () {
            logInfo('Открыт экран страницы WAP', { host: hostOf(url), mirrors: siteMirrors.length });
            injectStyles();
            html.className = 'wap-screen';

            var head = document.createElement('div');
            head.className = 'wap-head';

            var title = document.createElement('div');
            title.className = 'wap-title';
            title.textContent = name;
            titleEl = title;

            subLine.className = 'wap-sub';

            head.appendChild(title);
            head.appendChild(subLine);

            bar.className = 'wap-bar';
            buildBar();

            bodyBox.className = 'wap-page-body';
            bodyBox.style.cssText = 'flex:1;min-height:0;display:flex;flex-direction:column';

            html.appendChild(head);
            html.appendChild(bar);
            html.appendChild(bodyBox);

            window.addEventListener('message', onFrameMessage, false);

            renderFrame();

            _this.activity.loader(false);
            _this.activity.toggle();
        };

        this.start = function () {
            Lampa.Controller.add(SCREEN_PAGE, controller());
            Lampa.Controller.toggle(SCREEN_PAGE);

            bindDigits(function (n) {
                if (zone !== 'frame') return false;
                sendToFrame({ wapDigit: frameToken, num: n });
                return true;
            });
        };

        this.pause = function () {};
        this.stop = function () { unbindDigits(); };
        this.render = function (js) { return js ? html : (window.$ ? $(html) : html); };
        this.destroy = function () {
            destroyed = true;
            abortActive();
            unbindDigits();
            window.removeEventListener('message', onFrameMessage, false);
            if (frameEl && frameEl.parentNode) frameEl.parentNode.removeChild(frameEl);
            if (html.parentNode) html.parentNode.removeChild(html);
        };
    }

    // =========================================================================
    // НАСТРОЙКИ
    // =========================================================================
    function registerSettings() {
        Lampa.SettingsApi.addComponent({
            component: 'wap',
            name: 'Телефон и WAP',
            icon: '<svg width="39" height="39" viewBox="0 0 39 39" fill="none" xmlns="http://www.w3.org/2000/svg">'
                + '<rect x="12" y="3" width="15" height="33" rx="3" stroke="white" stroke-width="3"/>'
                + '<rect x="16" y="7" width="7" height="6" rx="1" fill="white"/>'
                + '<path d="M16 23h7M16 27h4" stroke="white" stroke-width="2" stroke-linecap="round"/>'
                + '</svg>',
            after: 'interface'
        });

        Lampa.SettingsApi.addParam({
            component: 'wap',
            param: { name: 'wap_open_phone', type: 'button' },
            field: { name: 'Открыть Телефон / Планшет', description: 'Автоопределение ориентации: закладки, WAP-браузер, игры Games20 и приложения' },
            onChange: function () { logInfo('Открытие телефона из настроек'); openPhone(); }
        });

        Lampa.SettingsApi.addParam({
            component: 'wap',
            param: { name: 'wap_open', type: 'button' },
            field: { name: 'Открыть WAP-браузер напрямую', description: '28 живых WAP-сайтов с играми, картинками, зеркалами и закладками' },
            onChange: function () { logInfo('Открытие WAP из настроек'); openWapBrowser(); }
        });

        Lampa.SettingsApi.addParam({
            component: 'wap',
            param: { type: 'title' },
            field: { name: 'Оформление: Устройство и Цветовая тема' }
        });

        Lampa.SettingsApi.addParam({
            component: 'wap',
            param: {
                name: 'wap_phone_device',
                type: 'select',
                values: {
                    auto: '📐 Авто по экрану (смартфон / планшет)',
                    tablet: '📟 Планшет (горизонтальный)',
                    smartphone: '📱 Смартфон (вертикальный)',
                    nokia: '☎️ Кнопочный ретро (вертикальный)',
                    cyber: '💻 КПК / Palmtop (горизонтальный)'
                },
                'default': 'auto'
            },
            field: {
                name: 'Корпус устройства',
                description: 'Выбирается отдельно от цветовой темы; «Авто» подстраивается под портрет/ландшафт'
            }
        });

        Lampa.SettingsApi.addParam({
            component: 'wap',
            param: {
                name: 'wap_phone_theme',
                type: 'select',
                values: {
                    nokia: '💙 Классический синий',
                    walkman: '🧡 Оранжевый неон',
                    matrix: '💚 Зелёная матрица',
                    silver: '🩶 Графит / Серебро',
                    sunset: '💜 Закат / Фиолетовый',
                    light: '🤍 Светлый дневной'
                },
                'default': 'nokia'
            },
            field: {
                name: 'Цветовая тема экрана',
                description: 'Палитра интерфейса (независима от выбранного устройства)'
            }
        });

        Lampa.SettingsApi.addParam({
            component: 'wap',
            param: { type: 'title' },
            field: { name: 'Подключение WAP' }
        });

        Lampa.SettingsApi.addParam({
            component: 'wap',
            param: {
                name: 'wap_proxy',
                type: 'select',
                values: {
                    auto: '🤖 Авто — пробовать по очереди (советуем)',
                    'native': '📱 Android (напрямую через Lampa)',
                    allorigins: 'AllOrigins',
                    corslol: 'CORS.lol',
                    codetabs: 'CodeTabs',
                    direct: 'Напрямую, без прокси',
                    custom: '⚙️ Свой прокси'
                },
                'default': 'auto'
            },
            field: {
                name: 'Как получать страницы',
                description: 'Страницы открываются в srcdoc-окне с картинками и без ошибки ERR_BLOCKED_BY_RESPONSE'
            },
            onChange: function (value) {
                proxyMemory = '';
                logInfo('Способ получения страниц: ' + value);
            }
        });

        Lampa.SettingsApi.addParam({
            component: 'wap',
            param: { name: 'wap_proxy_custom', type: 'input', values: '', placeholder: 'https://proxy.example.com/?url={url}', 'default': '' },
            field: {
                name: 'Свой прокси',
                description: 'Нужен только для пункта «Свой прокси». Вставьте адрес или шаблон с {url}'
            },
            onChange: function (value) {
                logInfo('Свой прокси: ' + (String(value || '').trim() ? hostOf(String(value).trim()) : '(пусто)'));
            }
        });

        Lampa.SettingsApi.addParam({
            component: 'wap',
            param: { name: 'wap_test_proxy', type: 'button' },
            field: {
                name: 'Проверить подключение',
                description: 'Откроет тестовую страницу и покажет, какой способ сработал'
            },
            onChange: function () { logInfo('Запущена проверка подключения WAP'); testConnection(); }
        });

        Lampa.SettingsApi.addParam({
            component: 'wap',
            param: { type: 'title' },
            field: { name: 'Управление и данные' }
        });

        Lampa.SettingsApi.addParam({
            component: 'wap',
            param: { name: 'wap_digits_hint', type: 'static' },
            field: {
                name: 'Пульт и цифры 0–9',
                description: 'В меню телефона 1–9 запускают приложения, в калькуляторе вводят цифры, на страницах ↑↓ выбирают ссылки'
            }
        });

        Lampa.SettingsApi.addParam({
            component: 'wap',
            param: { name: 'wap_clear', type: 'button' },
            field: { name: 'Очистить данные телефона и WAP', description: 'Удалить закладки, историю сайтов и заметки' },
            onChange: function () {
                logWarn('Очищены история, закладки и заметки');
                save(K.bookmarks, []);
                save(K.visits, {});
                save(K.notes, []);
                noty('Данные телефона и WAP очищены');
            }
        });
    }

    function testConnection() {
        var url = 'https://sefan.ru/';
        var queue = proxyQueue();

        logInfo('Проверка подключения', { queue: queue.join(' → ') });
        noty('Проверяю подключение…');

        fetchThroughChain(
            url,
            function (text, label) {
                logInfo('Проверка подключения: работает ' + label, { bytes: text.length });
                noty('Работает: ' + label);
            },
            function (details) {
                logError('Проверка подключения: ни один способ не сработал', { details: details });
                noty('Не получилось. ' + details + ' Проверьте интернет или смените прокси');
            }
        );
    }

    function openPhone(app) {
        logInfo('Открытие лаунчера телефона', { app: app || 'home' });
        try {
            Lampa.Activity.push({
                url: '',
                title: 'Телефон',
                component: SCREEN_PHONE,
                app: app || 'home',
                page: 1
            });
        } catch (e) {
            logError('Не удалось открыть лаунчер телефона', { error: e.message });
            noty('Не удалось открыть Телефон');
        }
    }

    function openWapBrowser(tab) {
        logInfo('Открытие WAP-браузера', { tab: tab || field(K.start, 'catalog') });
        try {
            Lampa.Activity.push({
                url: '',
                title: 'WAP-браузер',
                component: SCREEN_HOME,
                tab: tab || field(K.start, 'catalog'),
                page: 1
            });
        } catch (e) {
            logError('Не удалось открыть WAP-браузер', { error: e.message });
            noty('Не удалось открыть WAP-браузер');
        }
    }

    function openWap(tab) {
        if (tab) return openWapBrowser(tab);
        return openPhone('home');
    }

    function tryAddMenu() {
        if (window.__wap_menu_added__) return true;
        if (!Lampa.Menu || typeof Lampa.Menu.addButton !== 'function') return false;

        Lampa.Menu.addButton(
            '<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">'
            + '<rect x="7" y="2" width="10" height="20" rx="2" stroke="currentColor" stroke-width="2"/>'
            + '<rect x="9.5" y="4.5" width="5" height="4" rx="1" fill="currentColor"/>'
            + '<path d="M10 16h4M10 19h2.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>',
            'Телефон',
            function () { openPhone('home'); }
        );

        window.__wap_menu_added__ = true;
        logDebug('Пункт «Телефон» добавлен в главное меню');
        return true;
    }

    // =========================================================================
    // СТАРТ
    // =========================================================================
    function init() {
        if (Lampa.Manifest) {
            Lampa.Manifest.plugins = {
                type: 'other',
                version: PLUGIN_VERSION,
                name: 'Mobile Phone & WAP',
                description: 'Ретро-лаунчер мобильного телефона: стандартные приложения, 20 игр Games20 и WAP-браузер'
            };
        }

        injectStyles();
        registerSettings();

        Lampa.Component.add(SCREEN_PHONE, WapPhoneComponent);
        Lampa.Component.add(SCREEN_HOME, WapHomeComponent);
        Lampa.Component.add(SCREEN_PAGE, WapPageComponent);

        if (!tryAddMenu()) {
            var attempts = 0;
            var timer = setInterval(function () {
                if (tryAddMenu()) {
                    clearInterval(timer);
                    return;
                }
                if (++attempts >= 40) {
                    clearInterval(timer);
                    logWarn('Не удалось добавить «Телефон» в главное меню');
                }
            }, 300);
        }

        logInfo('Плагин запущен', {
            version: PLUGIN_VERSION,
            sites: CATALOG.length,
            games: GAMES20_CATALOG.length,
            gamesLoaded: isGames20Loaded(),
            theme: phoneTheme(),
            devicePref: phoneDevice(),
            deviceResolved: resolvedDevice(),
            proxy: proxyMode(),
            bookmarks: bookmarks().length
        });
    }

    window.WAP = {
        version: PLUGIN_VERSION,
        catalog: CATALOG,
        games: GAMES20_CATALOG,
        themes: PHONE_THEMES,
        devices: PHONE_DEVICES,
        detectDevice: detectAutoDevice,
        resolvedDevice: resolvedDevice,
        sites: topSites,
        open: openWap,
        openPhone: openPhone,
        openBrowser: openWapBrowser,
        prepareFrame: prepareFrameHtml,
        proxies: PROXIES,
        toggleBookmark: toggleBookmark,
        addBookmark: addBookmark,
        removeBookmark: removeBookmark,
        updateBookmark: updateBookmark,
        moveBookmark: moveBookmark,
        bookmarks: bookmarks,
        notes: phoneNotes,
        addNote: addPhoneNote,
        updateNote: updatePhoneNote,
        deleteNote: deletePhoneNote,
        calcCreate: createCalcState,
        calcPress: calcPress
    };

    function waitForLampa() {
        if (window.Lampa && Lampa.Component && Lampa.SettingsApi && Lampa.Listener) {
            if (window.appready) init();
            else Lampa.Listener.follow('app', function (e) { if (e.type === 'ready') init(); });
        } else {
            setTimeout(waitForLampa, 200);
        }
    }

    waitForLampa();
})();
