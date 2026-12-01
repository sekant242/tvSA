/**
 * WAP-браузер для Lampa (v1.3.0)
 *
 * • Живые классические WAP-сайты с картинками, GIF-анимациями, обоями,
 *   Java/J2ME-играми, ретро-порталами и рабочими зеркалами.
 * • Визуальный просмотр в безопасном встроенном окне (srcdoc-песочница)
 *   без ошибки net::ERR_BLOCKED_BY_RESPONSE (обход X-Frame-Options / CSP).
 * • Навигация пультом прямо по странице (подсветка ссылок и плавная прокрутка),
 *   верхняя панель управления, автопереключение на зеркала, быстрые цифры 1–9.
 * • Полноценные закладки: добавление, переименование, редактирование адреса,
 *   сортировка вверх/вниз, открытие произвольного адреса и стартовая подборка.
 * • Загрузка через нативный HTTP-запрос Lampa на Android + цепочку CORS-прокси
 *   (AllOrigins JSON, CORS.lol, CodeTabs, напрямую) с автоподбором.
 */
(function () {
    'use strict';

    if (window.__lampa_wap_plugin__) return;
    window.__lampa_wap_plugin__ = true;

    var PLUGIN_VERSION = '1.3.0';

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

    var SCREEN_HOME = 'wap_home';
    var SCREEN_PAGE = 'wap_page';
    var STYLE_ID = 'lampa-wap-styles';

    var K = {
        bookmarks: 'wap_bookmarks',
        visits: 'wap_visits',
        proxy: 'wap_proxy',
        proxyCustom: 'wap_proxy_custom',
        start: 'wap_start'
    };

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
    // ЗАКЛАДКИ (переработаны: метаданные, редактирование, сортировка, зеркала)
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

    // Мост внутри srcdoc-песочницы:
    // • перехватывает клики по ссылкам и отправку форм (чтобы переходы не ловили ERR_BLOCKED_BY_RESPONSE),
    // • поддерживает D-pad навигацию с пульта ТВ по ссылкам/картинкам/кнопкам с подсветкой фокуса,
    // • поддерживает прокрутку и быстрый ввод в поисковые поля форм с пульта.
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

        // Очищаем скрипты, вложенные фреймы/объекты и блокирующие мета-теги,
        // сохраняя все картинки, GIF-анимации, таблицы, стили, ссылки и формы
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
    // СТИЛИ
    // =========================================================================
    function baseCSS() {
        return [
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
            '@media (max-width:1100px){.wap-tile{width:calc(33.33% - 0.7em)}}',
            '@media (max-width:700px){',
            '  .wap-screen{padding:0.8em}',
            '  .wap-tile{width:calc(50% - 0.7em)}',
            '  .wap-hint{display:none}',
            '}',
            '@media (prefers-reduced-motion:reduce){.wap-tile{transition:none}}'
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
    // ЭКРАН: ГЛАВНАЯ (Игры / Картинки / Порталы / Закладки / Топ / Поиск)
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
            logInfo('Открыт главный экран WAP', { tab: tab });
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
    // ЦИФРЫ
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
                    var n = code - 48;
                    if (n === 0) n = 10;
                    if (digitHandler) digitHandler(n);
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
    // ОТКРЫТИЕ САЙТА (ТОЛЬКО ВИЗУАЛЬНОЕ БЕЗОПАСНОЕ ОКНО, БЕЗ ТЕКСТОВОГО РЕЖИМА)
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

        // Загрузка страницы с автоматическим фолбэком по зеркалам (если основной адрес недоступен)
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
                + '(Настройки → WAP-браузер → «Как получать страницы») или открыть сайт во внешнем браузере.';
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
            name: 'WAP-браузер',
            icon: '<svg width="39" height="39" viewBox="0 0 39 39" fill="none" xmlns="http://www.w3.org/2000/svg">'
                + '<rect x="12" y="3" width="15" height="33" rx="3" stroke="white" stroke-width="3"/>'
                + '<rect x="16" y="7" width="7" height="6" rx="1" fill="white"/>'
                + '<path d="M16 23h7M16 27h4" stroke="white" stroke-width="2" stroke-linecap="round"/>'
                + '</svg>',
            after: 'interface'
        });

        Lampa.SettingsApi.addParam({
            component: 'wap',
            param: { name: 'wap_open', type: 'button' },
            field: { name: 'Открыть WAP-браузер', description: 'Старые WAP-сайты с играми, картинками, порталами и закладками' },
            onChange: function () { logInfo('Открытие WAP из настроек'); openWap(); }
        });

        Lampa.SettingsApi.addParam({
            component: 'wap',
            param: { type: 'title' },
            field: { name: 'Подключение' }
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
                name: 'Пульт и цифры 1–9',
                description: '↑↓ — выбор ссылок на странице, ←→ — прокрутка, OK — переход, удерж. OK — меню и зеркала'
            }
        });

        Lampa.SettingsApi.addParam({
            component: 'wap',
            param: { name: 'wap_clear', type: 'button' },
            field: { name: 'Очистить историю и закладки', description: 'Вернуть браузер в исходное состояние' },
            onChange: function () {
                logWarn('Очищены история и закладки WAP');
                save(K.bookmarks, []);
                save(K.visits, {});
                noty('История и закладки очищены');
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

    function openWap(tab) {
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

    function tryAddMenu() {
        if (window.__wap_menu_added__) return true;
        if (!Lampa.Menu || typeof Lampa.Menu.addButton !== 'function') return false;

        Lampa.Menu.addButton(
            '<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">'
            + '<rect x="7" y="2" width="10" height="20" rx="2" stroke="currentColor" stroke-width="2"/>'
            + '<rect x="9.5" y="4.5" width="5" height="4" rx="1" fill="currentColor"/>'
            + '<path d="M10 16h4M10 19h2.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>',
            'WAP',
            function () { openWap(); }
        );

        window.__wap_menu_added__ = true;
        logDebug('Пункт «Браузер» добавлен в главное меню');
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
                name: 'WAP Browser',
                description: 'Классические WAP-сайты с картинками, Java-играми, зеркалами и закладками без ERR_BLOCKED_BY_RESPONSE'
            };
        }

        injectStyles();
        registerSettings();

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
                    logWarn('Не удалось добавить «Браузер» в главное меню');
                }
            }, 300);
        }

        logInfo('Плагин запущен', {
            version: PLUGIN_VERSION,
            sites: CATALOG.length,
            proxy: proxyMode(),
            androidNative: hasAndroidNative(),
            bookmarks: bookmarks().length
        });
    }

    window.WAP = {
        version: PLUGIN_VERSION,
        catalog: CATALOG,
        sites: topSites,
        open: openWap,
        prepareFrame: prepareFrameHtml,
        proxies: PROXIES,
        toggleBookmark: toggleBookmark,
        addBookmark: addBookmark,
        removeBookmark: removeBookmark,
        updateBookmark: updateBookmark,
        moveBookmark: moveBookmark,
        bookmarks: bookmarks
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
