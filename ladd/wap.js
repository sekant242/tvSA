/**
 * WAP-браузер для Lampa (v1.1.1)
 *
 * • Каталог сайтов, которые живут без картинок и скриптов: текстовые новости,
 *   DuckDuckGo Lite, Википедия, погода, Hacker News и легенды WAP.
 * • Два режима: «встроенное окно» (как есть) и «текстовый режим» — страница
 *   превращается в аккуратный текст со ссылками под номерами.
 * • Навигация пультом: стрелки — движение, OK — вход, цифры 1–9 — быстрый
 *   переход по плиткам и ссылкам, «Назад» — история, долгое OK — меню сайта.
 * • Закладки, история посещений и «Топ активных» — на этом устройстве.
 */
(function () {
    'use strict';

    if (window.__lampa_wap_plugin__) return;
    window.__lampa_wap_plugin__ = true;

    var PLUGIN_VERSION = '1.1.1';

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
        mode: 'wap_mode',
        size: 'wap_size',
        proxy: 'wap_proxy',
        proxyCustom: 'wap_proxy_custom',
        digits: 'wap_digits',
        start: 'wap_start'
    };

    // =========================================================================
    // КАТАЛОГ
    // =========================================================================
    var CATALOG = [
        { url: 'https://lite.duckduckgo.com/lite/', name: 'DuckDuckGo Lite', cat: 'Поиск', emoji: '🔎', note: 'поиск без картинок и скриптов' },
        { url: 'https://ru.m.wikipedia.org/wiki/Заглавная_страница', name: 'Википедия', cat: 'Знания', emoji: '📚', note: 'мобильная версия' },
        { url: 'https://text.npr.org', name: 'NPR Text', cat: 'Новости', emoji: '📰', note: 'только текст' },
        { url: 'https://lite.cnn.com', name: 'CNN Lite', cat: 'Новости', emoji: '🗞', note: 'новости одной колонкой' },
        { url: 'https://legiblenews.com', name: 'Legible News', cat: 'Новости', emoji: '📄', note: 'читаемая сводка' },
        { url: 'https://news.ycombinator.com', name: 'Hacker News', cat: 'Новости', emoji: '💻', note: 'IT-новости' },
        { url: 'https://wttr.in/Moscow?lang=ru', name: 'Погода (Москва)', cat: 'Погода', emoji: '🌤', note: 'текстовый прогноз' },
        { url: 'https://wttr.in/Krasnodar?lang=ru', name: 'Погода (Краснодар)', cat: 'Погода', emoji: '🌥', note: 'текстовый прогноз' },
        { url: 'https://wttr.in/?lang=ru', name: 'Погода по геопозиции', cat: 'Погода', emoji: '🌦', note: 'определяет сам' },
        { url: 'https://example.com', name: 'Example', cat: 'Разное', emoji: '🧪', note: 'проверка браузера' },
        { url: 'https://neverssl.com', name: 'Neverssl', cat: 'Разное', emoji: '🔌', note: 'тест подключения' },
        { url: 'https://old.reddit.com/r/all', name: 'Old Reddit', cat: 'Разное', emoji: '👽', note: 'старый интерфейс' },
        { url: 'https://m.vk.com', name: 'ВКонтакте (m)', cat: 'Общение', emoji: '💬', note: 'мобильная версия' },
        { url: 'https://m.ok.ru', name: 'Одноклассники (m)', cat: 'Общение', emoji: '🟠', note: 'мобильная версия' },
        { url: 'https://m.mail.ru', name: 'Mail.ru (m)', cat: 'Почта', emoji: '✉️', note: 'почта и новости' },
        { url: 'https://habr.com/ru/feed/', name: 'Habr', cat: 'Знания', emoji: '⚙️', note: 'статьи' },
        { url: 'https://4pda.to', name: '4PDA', cat: 'Знания', emoji: '📱', note: 'форум' },
        { url: 'https://wikipedia.org', name: 'Wikipedia', cat: 'Знания', emoji: '🌐', note: 'выбор языка' },
        { url: 'https://m.gsmarena.com', name: 'GSMArena', cat: 'Знания', emoji: '📟', note: 'телефоны' },
        { url: 'https://www.cbr.ru/scripts/XML_daily.asp', name: 'Курсы ЦБ', cat: 'Разное', emoji: '💱', note: 'XML с курсами валют' },

        // легенды WAP-эпохи: часть адресов уже не отвечает, но пусть будут
        { url: 'http://wap.ya.ru', name: 'wap.ya.ru', cat: 'Легенды WAP', emoji: '👴', note: 'архивный адрес' },
        { url: 'http://wap.aif.ru', name: 'wap.aif.ru', cat: 'Легенды WAP', emoji: '🗂', note: 'архивный адрес' },
        { url: 'http://wap.lenta.ru', name: 'wap.lenta.ru', cat: 'Легенды WAP', emoji: '🕰', note: 'архивный адрес' },
        { url: 'http://wap.rbc.ru', name: 'wap.rbc.ru', cat: 'Легенды WAP', emoji: '💰', note: 'архивный адрес' }
    ];

    // =========================================================================
    // ХРАНИЛИЩЕ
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
                if (typeof v !== 'undefined' && v !== null) return v;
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

    function hostOf(url) {
        var m = /^(?:[a-z]+:)?\/\/([^/:?#]+)/i.exec(String(url || ''));
        return (m ? m[1] : String(url || '')).replace(/^www\./i, '');
    }

    function bookmarks() {
        var list = store(K.bookmarks, null);
        if (!list || !list.length) return [];
        return list;
    }

    function saveBookmarks(list) { save(K.bookmarks, list); }

    function isBookmarked(url) {
        var list = bookmarks();
        for (var i = 0; i < list.length; i++) if (list[i].url === url) return true;
        return false;
    }

    function toggleBookmark(site) {
        var list = bookmarks();
        for (var i = 0; i < list.length; i++) {
            if (list[i].url === site.url) {
                list.splice(i, 1);
                saveBookmarks(list);
                logInfo('Закладка удалена', { name: site.name, host: hostOf(site.url), total: list.length });
                noty('Удалено из закладок');
                return false;
            }
        }
        list.push({ url: site.url, name: site.name || hostOf(site.url) });
        saveBookmarks(list);
        logInfo('Закладка добавлена', { name: site.name, host: hostOf(site.url), total: list.length });
        noty('В закладках');
        return true;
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
            list.push({ url: s.url, name: s.name, cat: s.cat, emoji: s.emoji, note: s.note, count: n });
            seen[s.url] = true;
        }

        var marks = bookmarks();
        for (var b = 0; b < marks.length; b++) {
            if (seen[marks[b].url]) continue;
            list.push({
                url: marks[b].url,
                name: marks[b].name || hostOf(marks[b].url),
                cat: 'Закладки',
                emoji: '⭐',
                note: hostOf(marks[b].url),
                count: parseInt(map[marks[b].url], 10) || 0
            });
        }

        list.sort(function (a, b2) {
            if (b2.count !== a.count) return b2.count - a.count;
            return 0;
        });

        return list.slice(0, limit || 12);
    }

    function mode() {
        var m = field(K.mode, 'text');
        if (m !== 'frame' && m !== 'text' && m !== 'ask') m = 'ask';
        return m;
    }

    // ---- прокси для чтения --------------------------------------------------
    // Сайты не отдают страницу напрямую (CORS), поэтому читаем через один из
    // публичных прокси. «Авто» пробует их по очереди и запоминает рабочий.
    var PROXIES = {
        allorigins: {
            name: 'AllOrigins',
            build: function (u) { return 'https://api.allorigins.win/raw?url=' + encodeURIComponent(u); }
        },
        codetabs: {
            name: 'CodeTabs',
            build: function (u) { return 'https://api.codetabs.com/v1/proxy?quest=' + encodeURIComponent(u); }
        },
        jina: {
            name: 'Jina Reader',
            build: function (u) { return 'https://r.jina.ai/' + u; }
        },
        direct: {
            name: 'Напрямую',
            build: function (u) { return u; }
        }
    };

    var AUTO_ORDER = ['allorigins', 'codetabs', 'jina', 'direct'];
    var proxyMemory = '';

    function proxyMode() {
        var v = field(K.proxy, 'auto');

        if (typeof v === 'string' && PROXIES[v]) return v;
        if (typeof v === 'string' && v === 'custom') return 'custom';

        // старое значение было префиксом-адресом — поддерживаем
        if (typeof v === 'string' && /^https?:\/\//i.test(v)) return 'custom';

        return 'auto';
    }

    function proxyCustomPrefix() {
        var custom = field(K.proxyCustom, '');
        custom = String(custom === null || typeof custom === 'undefined' ? '' : custom).trim();

        if (custom) return custom;

        // если остался старый адрес в wap_proxy — используем его как префикс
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
        var mode = proxyMode();

        if (mode === 'custom') return ['custom'];
        if (mode !== 'auto') return [mode];

        var queue = AUTO_ORDER.slice(0);
        if (proxyMemory && queue.indexOf(proxyMemory) > 0) {
            queue = [proxyMemory].concat(queue.filter(function (id) { return id !== proxyMemory; }));
        }
        return queue;
    }

    // =========================================================================
    // HTTP
    // =========================================================================
    function httpGet(url, opts, cb) {
        opts = opts || {};
        if (typeof window.__wap_loader__ === 'function') {
            try { return window.__wap_loader__(url, opts, cb); } catch (e) { return cb(e, 0, ''); }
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
            xhr.timeout = opts.timeout || 15000;
            xhr.responseType = 'text';
        } catch (e2) { return cb(e2, 0, ''); }

        xhr.onload = function () { done(null, xhr.status, xhr.responseText || ''); };
        xhr.onerror = function () { done(new Error('network'), 0, ''); };
        xhr.ontimeout = function () { done(new Error('timeout'), 0, ''); };

        try { xhr.send(); } catch (e3) { done(e3, 0, ''); }

        return xhr;
    }

    // =========================================================================
    // ТЕКСТОВЫЙ РЕЖИМ: страница → текст + ссылки под номерами
    // =========================================================================
    function absoluteUrl(href, base) {
        if (!href) return '';
        var h = String(href).trim();

        if (/^(https?:|mailto:|tel:)/i.test(h)) return h;
        if (h.indexOf('//') === 0) return 'https:' + h;

        var m = /^(https?:\/\/[^/]+)/i.exec(base);
        var root = m ? m[1] : base;

        if (h.charAt(0) === '#') return '';

        if (h.charAt(0) === '/') return root + h;

        if (/^[a-z0-9.-]+\.[a-z]{2,}([/?#]|$)/i.test(h)) return 'http://' + h;

        var dir = base.replace(/[?#].*$/, '');
        dir = dir.replace(/\/[^/]*$/, '/');

        return dir + h;
    }

    function decodeEntities(text) {
        return String(text || '')
            .replace(/&nbsp;/g, ' ')
            .replace(/&amp;/g, '&')
            .replace(/&quot;/g, '"')
            .replace(/&#39;|&apos;/g, "'")
            .replace(/&lt;/g, '<')
            .replace(/&gt;/g, '>')
            .replace(/&mdash;/g, '—')
            .replace(/&laquo;/g, '«')
            .replace(/&raquo;/g, '»')
            .replace(/&#(\d+);/g, function (m, code) { return String.fromCharCode(parseInt(code, 10)); });
    }

    function stripTags(html) {
        return decodeEntities(String(html || '')
            .replace(/<script[\s\S]*?<\/script>/gi, ' ')
            .replace(/<style[\s\S]*?<\/style>/gi, ' ')
            .replace(/<\/(p|div|li|tr|h[1-6]|br)>/gi, '\n')
            .replace(/<br\s*\/?>/gi, '\n')
            .replace(/<[^>]+>/g, ' '))
            .replace(/[ \t\u00a0]+/g, ' ')
            .replace(/\n{3,}/g, '\n\n')
            .trim();
    }

    // разбор markdown-подобного ответа прокси (r.jina.ai и подобные)
    function parseMarkdown(text, base) {
        var out = { title: '', blocks: [], links: [] };
        var lines = String(text || '').split(/\r?\n/);
        var buffer = [];

        function flush() {
            var text2 = buffer.join(' ').replace(/\s+/g, ' ').trim();
            if (text2) out.blocks.push({ type: 'text', text: text2 });
            buffer = [];
        }

        for (var i = 0; i < lines.length; i++) {
            var line = lines[i].trim();
            if (!line) { flush(); continue; }

            if (/^Title:\s*/i.test(line) && !out.title) {
                out.title = line.replace(/^Title:\s*/i, '').trim();
                continue;
            }
            if (/^URL Source:/i.test(line) || /^Markdown Content:/i.test(line) || /^Published Time:/i.test(line)) continue;

            var heading = /^#{1,6}\s+(.*)$/.exec(line);
            if (heading) {
                flush();
                out.blocks.push({ type: 'h', text: heading[1].trim() });
                continue;
            }

            var linkRe = /\[([^\]]{1,120})\]\((https?:\/\/[^)\s]+)\)/g;
            var m;
            var matched = false;

            while ((m = linkRe.exec(line))) {
                flush();
                matched = true;
                out.links.push({ title: m[1].replace(/\s+/g, ' ').trim(), url: m[2] });
                out.blocks.push({ type: 'link', text: m[1].trim(), url: m[2] });
            }

            if (matched) {
                var rest = line.replace(linkRe, '').trim();
                if (rest) out.blocks.push({ type: 'text', text: rest });
                continue;
            }

            line = line.replace(/^[*-]\s+/, '• ').replace(/\*\*/g, '').replace(/`/g, '');
            buffer.push(line);
        }

        flush();
        return out;
    }

    function parseHtml(html, base) {
        var out = { title: '', blocks: [], links: [] };

        var titleMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
        if (titleMatch) out.title = stripTags(titleMatch[1]).substring(0, 120);

        var body = html;
        var bodyMatch = /<body[^>]*>([\s\S]*)<\/body>/i.exec(html);
        if (bodyMatch) body = bodyMatch[1];

        body = body
            .replace(/<script[\s\S]*?<\/script>/gi, ' ')
            .replace(/<style[\s\S]*?<\/style>/gi, ' ')
            .replace(/<nav[\s\S]*?<\/nav>/gi, ' ')
            .replace(/<!--[\s\S]*?-->/g, ' ');

        // ссылки
        var re = /<a\b[^>]*href\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
        var m;
        var plain = body;

        while ((m = re.exec(body))) {
            var href = absoluteUrl(m[1], base);
            var text = stripTags(m[2]).replace(/\s+/g, ' ').trim();
            if (!href || !text || text.length < 2) continue;
            if (/^(javascript:|mailto:|tel:)/i.test(href)) continue;
            out.links.push({ title: text, url: href });
        }

        plain = plain
            .replace(/<a\b[^>]*>([\s\S]*?)<\/a>/gi, '$1')
            .replace(/<br\s*\/?>/gi, '\n')
            .replace(/<\/(p|div|li|tr|h[1-6])>/gi, '\n');

        var chunks = stripTags(plain).split(/\n+/);

        for (var i = 0; i < chunks.length; i++) {
            var t = chunks[i].replace(/\s+/g, ' ').trim();
            if (t.length < 2) continue;
            if (out.blocks.length > 400) break;
            out.blocks.push({ type: 'text', text: t });
        }

        return out;
    }

    function parseResponse(raw, base) {
        var text = String(raw || '');

        // уже готовая страница?
        if (/<html|<body|<!doctype/i.test(text)) return parseHtml(text, base);

        if (/^#\s|^Title:|\[[^\]]+\]\(https?:/m.test(text)) return parseMarkdown(text, base);

        // обычный текст (wttr.in, txt)
        var out = { title: '', blocks: [], links: [] };
        var lines = text.split(/\r?\n/);
        var acc = [];

        for (var i = 0; i < lines.length; i++) {
            var line = lines[i].replace(/\s+/g, ' ').replace(/[^\S\r\n]+$/g, '');
            if (!line.trim()) {
                if (acc.length) { out.blocks.push({ type: 'text', text: acc.join(' ') }); acc = []; }
                continue;
            }
            acc.push(line.trim());
        }
        if (acc.length) out.blocks.push({ type: 'text', text: acc.join(' ') });

        return out;
    }

    // =========================================================================
    // СТИЛИ
    // =========================================================================
    function baseCSS() {
        return [
            '.wap-screen{display:flex;flex-direction:column;height:100%;width:100%;box-sizing:border-box;padding:1.1em 1.3em;overflow:hidden}',
            '.wap-head{display:flex;align-items:baseline;gap:0.9em;flex-wrap:wrap;margin-bottom:0.7em}',
            '.wap-title{font-size:1.45em;font-weight:600}',
            '.wap-sub{font-size:0.8em;opacity:0.55}',
            '.wap-hint{font-size:0.76em;opacity:0.45;margin-left:auto}',
            '.wap-chips{display:flex;gap:0.4em;flex-wrap:wrap;margin-bottom:0.7em}',
            '.wap-chip{padding:0.35em 0.8em;border-radius:2em;background:rgba(255,255,255,0.07);font-size:0.82em;cursor:pointer;border:0.12em solid transparent}',
            '.wap-chip.focus{background:rgba(255,255,255,0.18);border-color:var(--wap-accent,#fff)}',
            '.wap-tiles{display:flex;flex-wrap:wrap;align-content:flex-start;overflow-y:auto;flex:1;min-height:0}',
            '.wap-tile{position:relative;width:calc(25% - 0.7em);margin:0.35em;box-sizing:border-box;padding:0.8em;border-radius:1em;',
            '  background:rgba(255,255,255,0.06);border:0.14em solid transparent;cursor:pointer;',
            '  transition:transform 0.15s ease,background 0.15s ease,border-color 0.15s ease}',
            '.wap-tile.focus{background:rgba(255,255,255,0.15);border-color:var(--wap-accent,#fff);transform:scale(1.04)}',
            '.wap-tile__num{position:absolute;top:0.4em;right:0.55em;font-size:0.72em;opacity:0.45}',
            '.wap-tile__emoji{font-size:1.7em;line-height:1.1}',
            '.wap-tile__name{margin-top:0.4em;font-size:0.92em;line-height:1.25}',
            '.wap-tile__note{font-size:0.73em;opacity:0.5;margin-top:0.2em;line-height:1.25;overflow:hidden;text-overflow:ellipsis}',
            '.wap-tile__star{position:absolute;bottom:0.4em;right:0.55em;font-size:0.8em;opacity:0.8}',
            '.wap-empty{padding:2em;opacity:0.6}',
            '.wap-frame{border:0;width:100%;flex:1;min-height:0;border-radius:0.8em;background:#fff}',
            '.wap-text{flex:1;min-height:0;overflow-y:auto;font-size:1.05em;line-height:1.55;padding-right:0.6em}',
            '.wap-text h3{font-size:1.1em;margin:1em 0 0.4em;opacity:0.9}',
            '.wap-text p{margin:0 0 0.7em;opacity:0.85}',
            '.wap-link{display:flex;gap:0.6em;padding:0.4em 0.5em;border-radius:0.6em;border:0.12em solid transparent;cursor:pointer;margin-bottom:0.2em}',
            '.wap-link.focus{background:rgba(255,255,255,0.14);border-color:var(--wap-accent,#fff)}',
            '.wap-link__n{flex:0 0 1.6em;font-size:0.8em;opacity:0.55;text-align:right}',
            '.wap-link__t{min-width:0;overflow:hidden;text-overflow:ellipsis}',
            '.wap-notice{padding:1em 1.2em;border-radius:0.8em;background:rgba(255,255,255,0.07);margin-bottom:0.8em;font-size:0.9em;line-height:1.45}',
            '.wap-bar{display:flex;gap:0.4em;flex-wrap:wrap;margin-bottom:0.6em}',
            '.wap-btn{padding:0.4em 0.9em;border-radius:0.7em;background:rgba(255,255,255,0.08);font-size:0.82em;cursor:pointer;border:0.12em solid transparent}',
            '.wap-btn.focus{background:rgba(255,255,255,0.18);border-color:var(--wap-accent,#fff)}',
            '@media (max-width:1100px){.wap-tile{width:calc(33.33% - 0.7em)}}',
            '@media (max-width:700px){',
            '  .wap-screen{padding:0.8em}',
            '  .wap-tile{width:calc(50% - 0.7em)}',
            '  .wap-text{font-size:1em}',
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
    // ЭКРАН: ГЛАВНАЯ (каталог / закладки / топ)
    // =========================================================================
    var lastHomeTab = 'catalog';

    function WapHomeComponent(object) {
        var _this = this;
        var html = document.createElement('div');
        var tilesBox = document.createElement('div');
        var chipsBox = document.createElement('div');
        var subLine = document.createElement('div');
        var nav = new IndexNav([], 4);
        var zone = 'tiles';
        var chipNav = new IndexNav([], 1);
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
            if (tabName === 'marks') {
                return bookmarks().map(function (b) {
                    return { url: b.url, name: b.name || hostOf(b.url), cat: 'Закладки', emoji: '⭐', note: hostOf(b.url) };
                });
            }
            if (tabName === 'top') return topSites(16);
            if (tabName === 'search') return [];

            var out = [];
            for (var i = 0; i < CATALOG.length; i++) out.push(CATALOG[i]);
            return out;
        }

        function buildChips() {
            chipsBox.innerHTML = '';
            var defs = [
                { id: 'catalog', label: '📚 Каталог' },
                { id: 'top', label: '🔥 Топ активных' },
                { id: 'marks', label: '⭐ Закладки' },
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

            chipNav = new IndexNav(items, 4);
            var idx = 0;
            for (var j = 0; j < defs.length; j++) if (defs[j].id === tab) idx = j;
            chipNav.focus(idx, true);
        }

        function setTab(name, focusTiles) {
            tab = name;
            lastHomeTab = name;

            for (var i = 0; i < chipsBox.children.length; i++) {
                chipsBox.children[i].classList.remove('focus');
                chipsBox.children[i].classList.remove('wap-chip--active');
            }
            buildChips();
            buildTiles();

            if (focusTiles !== false) toTiles();
            else toChips();
        }

        function buildTiles() {
            tilesBox.innerHTML = '';
            sites = listFor(tab);
            var items = [];

            if (tab === 'search') {
                var notice = document.createElement('div');
                notice.className = 'wap-notice';
                notice.innerHTML = 'Введите запрос — откроется DuckDuckGo Lite, поиск без картинок и скриптов.';
                tilesBox.appendChild(notice);

                var go = document.createElement('div');
                go.className = 'wap-btn wap-search-go';
                go.textContent = '🔎 Ввести запрос…';
                go.addEventListener('click', function () { askSearch(); });
                go.addEventListener('hover:enter', function () { askSearch(); });
                tilesBox.appendChild(go);
                items.push(go);

                var lite = document.createElement('div');
                lite.className = 'wap-btn';
                lite.textContent = 'Открыть DuckDuckGo Lite';
                lite.addEventListener('click', function () { openSite({ url: 'https://lite.duckduckgo.com/lite/', name: 'DuckDuckGo Lite' }); });
                lite.addEventListener('hover:enter', function () { openSite({ url: 'https://lite.duckduckgo.com/lite/', name: 'DuckDuckGo Lite' }); });
                tilesBox.appendChild(lite);
                items.push(lite);

                nav = new IndexNav(items, 1);
                nav.focus(0, true);
                return;
            }

            if (tab === 'marks') {
                var addBtn = document.createElement('div');
                addBtn.className = 'wap-btn';
                addBtn.textContent = '➕ Добавить сайт в закладки';
                addBtn.addEventListener('click', askAddSite);
                addBtn.addEventListener('hover:enter', askAddSite);
                tilesBox.appendChild(addBtn);
                items.push(addBtn);
            }

            if (!sites.length) {
                var empty = document.createElement('div');
                empty.className = 'wap-empty';
                empty.textContent = 'Пока пусто. Добавьте сайт в закладки — он появится здесь.';
                tilesBox.appendChild(empty);
            }

            for (var i = 0; i < sites.length; i++) {
                (function (site, index) {
                    var el = document.createElement('div');
                    el.className = 'wap-tile';
                    el.setAttribute('data-index', String(index));

                    el.innerHTML = ''
                        + '<div class="wap-tile__num">' + (index < 9 ? (index + 1) : '') + '</div>'
                        + '<div class="wap-tile__emoji">' + esc(site.emoji || '🌐') + '</div>'
                        + '<div class="wap-tile__name">' + esc(site.name || hostOf(site.url)) + '</div>'
                        + '<div class="wap-tile__note">' + esc(site.note || hostOf(site.url)) + '</div>'
                        + (isBookmarked(site.url) ? '<div class="wap-tile__star">⭐</div>' : '');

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
            nav.focus(0, true);
        }

        function clearFocus(box) {
            var els = box.querySelectorAll('.focus');
            for (var i = 0; i < els.length; i++) els[i].classList.remove('focus');
        }

        function toTiles() {
            zone = 'tiles';
            clearFocus(chipsBox);
            if (nav.items.length) nav.focus(nav.index < 0 ? 0 : nav.index, true);
        }

        function toChips() {
            zone = 'chips';
            clearFocus(tilesBox);
            chipNav.focus(chipNav.index < 0 ? 0 : chipNav.index, true);
        }

        function askSearch() {
            try {
                Lampa.Input.edit({ title: 'Поиск в интернете', value: '', free: true, nosave: true }, function (value) {
                    if (!value) return;
                    openSite({ url: 'https://lite.duckduckgo.com/lite/?q=' + encodeURIComponent(value), name: 'Поиск: ' + value, mode: 'text' });
                });
            } catch (e) { noty('Ввод недоступен'); }
        }

        function askAddSite() {
            try {
                Lampa.Input.edit({ title: 'Адрес сайта', value: 'https://', free: true, nosave: true }, function (value) {
                    if (!value) return;
                    var url = String(value).trim();
                    if (!/^https?:\/\//i.test(url)) url = 'http://' + url;
                    toggleBookmark({ url: url, name: hostOf(url) });
                    setTab('marks', false);
                });
            } catch (e) { noty('Ввод недоступен'); }
        }

        function siteMenu(site) {
            var items = [
                { title: '▶ Открыть', action: 'open' },
                { title: mode() === 'text' ? '🖼 Открыть во встроенном окне' : '📄 Открыть текстовым режимом', action: 'other' },
                { title: isBookmarked(site.url) ? '✖ Убрать из закладок' : '⭐ В закладки', action: 'mark' },
                { title: 'ℹ️ Адрес: ' + hostOf(site.url), action: 'none' }
            ];

            try {
                var backCtrl = (Lampa.Controller.enabled() && Lampa.Controller.enabled().name) || SCREEN_HOME;
                Lampa.Select.show({
                    title: site.name || hostOf(site.url),
                    items: items,
                    onSelect: function (item) {
                        if (item.action === 'open') openSite(site);
                        if (item.action === 'other') openSite(site, mode() === 'text' ? 'frame' : 'text');
                        if (item.action === 'mark') { toggleBookmark(site); buildTiles(); }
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
                toggle: function () { if (zone === 'chips') chipNav.focus(chipNav.index < 0 ? 0 : chipNav.index, true); else nav.focus(nav.index < 0 ? 0 : nav.index, true); },
                update: function () {},
                up: function () {
                    if (zone === 'chips') return;
                    if (nav.move('up') < 0 && tab !== 'search') toChips();
                },
                down: function () {
                    if (zone === 'chips') { toTiles(); return; }
                    nav.move('down');
                },
                left: function () {
                    if (zone === 'chips') { chipNav.move('left'); return; }
                    if (nav.move('left') < 0) { try { Lampa.Controller.toggle('menu'); } catch (e) {} }
                },
                right: function () {
                    if (zone === 'chips') { chipNav.move('right'); return; }
                    nav.move('right');
                },
                enter: function () {
                    var el = zone === 'chips' ? chipNav.current() : nav.current();
                    if (el) el.click();
                },
                long: function () {
                    if (zone !== 'tiles') return;
                    var site = sites[nav.index];
                    if (site) siteMenu(site);
                },
                back: function () {
                    if (zone === 'chips') { toTiles(); return; }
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
            subLine.textContent = 'цифры 1–9 — быстрый переход';

            var hint = document.createElement('div');
            hint.className = 'wap-hint';
            hint.textContent = 'OK — открыть · удерживайте OK — меню сайта';

            head.appendChild(title);
            head.appendChild(subLine);
            head.appendChild(hint);

            chipsBox.className = 'wap-chips';
            tilesBox.className = 'wap-tiles';

            html.appendChild(head);
            html.appendChild(chipsBox);
            html.appendChild(tilesBox);

            buildChips();
            buildTiles();
            toTiles();

            _this.activity.loader(false);
            _this.activity.toggle();
        };

        this.start = function () {
            Lampa.Controller.add(SCREEN_HOME, controller());
            Lampa.Controller.toggle(SCREEN_HOME);

            // цифры — быстрый переход к плитке
            bindDigits(function (n) {
                if (zone !== 'tiles') return false;
                if (n < 1 || n > sites.length) return false;
                var el = nav.items[n - 1];
                if (!el || !el.classList || el.className.indexOf('wap-tile') < 0) return false;
                openSite(sites[n - 1]);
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
    // ОТКРЫТИЕ САЙТА
    // =========================================================================
    function openSite(site, forcedMode) {
        if (!site || !site.url) {
            logWarn('openSite вызван без адреса');
            return;
        }

        logInfo('Открытие сайта', { name: site.name || hostOf(site.url), host: hostOf(site.url) });

        countVisit(site.url);

        var m = forcedMode || site.mode || mode();

        if (m === 'ask') {
            // спрашиваем только один раз за сессию, дальше запоминаем выбор
            try {
                var backCtrl = (Lampa.Controller.enabled() && Lampa.Controller.enabled().name) || SCREEN_HOME;
                Lampa.Select.show({
                    title: site.name || hostOf(site.url),
                    items: [
                        { title: '📄 Текстовый режим (быстро, без картинок)', mode: 'text' },
                        { title: '🖼 Встроенное окно (как на компьютере)', mode: 'frame' }
                    ],
                    onSelect: function (item) {
                        openSite(site, item.mode);
                        try { Lampa.Controller.toggle(backCtrl); } catch (e) {}
                    },
                    onBack: function () {
                        try { Lampa.Controller.toggle(backCtrl); } catch (e) {}
                    }
                });
                return;
            } catch (e) {
                m = 'text';
            }
        }

        logDebug('Режим отображения: ' + m);
        try {
            Lampa.Activity.push({
                url: site.url,
                title: site.name || hostOf(site.url),
                component: SCREEN_PAGE,
                wap_name: site.name || hostOf(site.url),
                wap_mode: m,
                page: 1
            });
        } catch (e2) {
            logError('Не удалось открыть сайт', { host: hostOf(site.url), error: e2.message });
            noty('Не удалось открыть');
        }
    }

    // =========================================================================
    // ЭКРАН: СТРАНИЦА
    // =========================================================================
    var history = [];

    function WapPageComponent(object) {
        var _this = this;
        var url = object.url || '';
        var name = object.wap_name || object.title || hostOf(url);
        var startMode = object.wap_mode || 'text';

        var html = document.createElement('div');
        var bar = document.createElement('div');
        var subLine = document.createElement('div');
        var bodyBox = document.createElement('div');
        var textBox = document.createElement('div');
        var frameEl = null;
        var nav = new IndexNav([], 1);
        var pageUrl = url;
        var pageTitle = name;
        var titleEl = null;
        var currentMode = startMode;
        var loading = false;
        var zone = 'text';

        function setSub(text) { subLine.textContent = text || ''; }

        function buildBar() {
            bar.innerHTML = '';
            var defs = [
                { label: '⬅ Назад', action: back },
                { label: '🔄 Обновить', action: reload },
                { label: currentMode === 'text' ? '🖼 Окно' : '📄 Текст', action: switchMode },
                { label: '⭐ Закладка', action: function () { toggleBookmark({ url: pageUrl, name: pageTitle }); } },
                { label: '🏠 Домой', action: function () { Lampa.Activity.backward(); } }
            ];

            for (var i = 0; i < defs.length; i++) {
                (function (def) {
                    var el = document.createElement('div');
                    el.className = 'wap-btn';
                    el.textContent = def.label;
                    el.addEventListener('click', function () { def.action(); });
                    el.addEventListener('hover:enter', function () { def.action(); });
                    bar.appendChild(el);
                })(defs[i]);
            }
        }

        function back() {
            if (history.length) {
                var prev = history.pop();
                logDebug('Возврат в истории', { to: hostOf(prev.url), left: history.length - 1 });
                pageUrl = prev.url;
                pageTitle = prev.title;
                render();
                return;
            }
            Lampa.Activity.backward();
        }

        function reload() {
            logDebug('Перезагрузка страницы', { host: hostOf(pageUrl) });
            render(true);
        }

        function switchMode() {
            currentMode = currentMode === 'text' ? 'frame' : 'text';
            logInfo('Режим страницы: ' + (currentMode === 'frame' ? 'встроенное окно' : 'текст'));
            buildBar();
            render(true);
        }

        function goTo(link) {
            if (!link || !link.url) return;
            logInfo('Переход по ссылке', { title: link.title || hostOf(link.url), host: hostOf(link.url) });
            history.push({ url: pageUrl, title: pageTitle });
            pageUrl = link.url;
            pageTitle = link.title || hostOf(link.url);
            setSub(pageTitle);
            render(true);
        }

        // ---- загрузка через цепочку прокси ----------------------------------
        function loadPage(url, ok, fail) {
            var queue = proxyQueue();
            var tried = [];

            function attempt(index) {
                if (index >= queue.length) {
                    return fail('Проверены: ' + (tried.join(', ') || '—') + '.');
                }

                var id = queue[index];
                var label = id === 'custom' ? 'свой прокси' : (PROXIES[id] ? PROXIES[id].name : id);
                var target = buildProxyUrl(id, url);
                var started = Date.now();

                logDebug('Загрузка через ' + label, { host: hostOf(url) });

                httpGet(target, { timeout: 12000 }, function (err, status, text) {
                    if (!err && status && status < 400 && text) {
                        if (PROXIES[id]) proxyMemory = id;
                        logInfo('Страница получена', {
                            host: hostOf(url),
                            via: label,
                            status: status,
                            bytes: text.length,
                            ms: Date.now() - started
                        });
                        return ok(text, label);
                    }

                    logWarn('Загрузка не удалась через ' + label, {
                        host: hostOf(url),
                        status: status,
                        error: err && err.message,
                        ms: Date.now() - started
                    });

                    tried.push(label + (err ? ' (нет ответа)' : ' (' + status + ')'));
                    attempt(index + 1);
                });
            }

            attempt(0);
        }

        // ---- текстовый режим -------------------------------------------------
        function renderText() {
            if (loading) return;
            loading = true;
            setSub('Загрузка: ' + hostOf(pageUrl));

            var target = pageUrl;

            function fail(errText) {
                logWarn('Страница не получена ни одним способом — показана подсказка', { host: hostOf(pageUrl), details: errText });
                loading = false;
                textBox.innerHTML = '';

                var notice = document.createElement('div');
                notice.className = 'wap-notice';
                notice.innerHTML = '<b>' + esc(pageTitle) + '</b><br>' + esc(errText) + '<br><br>'
                    + 'Проверены все способы загрузки. Можно открыть страницу во встроенном окне '
                    + '(работает, если сайт разрешает встраивание) или выбрать другой прокси в настройках: '
                    + 'Настройки → WAP-браузер → «Как получать страницы».';
                textBox.appendChild(notice);

                var open = document.createElement('div');
                open.className = 'wap-btn';
                open.textContent = '🖼 Открыть во встроенном окне';
                open.addEventListener('click', function () { switchMode(); });
                textBox.appendChild(open);

                var retry = document.createElement('div');
                retry.className = 'wap-btn';
                retry.textContent = '🔄 Попробовать снова';
                retry.addEventListener('click', function () { renderText(); });
                textBox.appendChild(retry);

                nav = new IndexNav([open, retry], 1);
                nav.focus(0, true);
            }

            function parseAndRender(raw) {
                loading = false;
                var parsed = parseResponse(raw, target);

                if (!parsed.title) parsed.title = pageTitle;
                if (parsed.title && parsed.title.length < 120) {
                    pageTitle = parsed.title;
                    setSub(pageTitle);
                    if (titleEl) titleEl.textContent = pageTitle;
                }
                _this.activity.title = pageTitle;

                textBox.innerHTML = '';
                var items = [];

                // текст и ссылки вперемешку: ссылки — отдельными пунктами в конце блока
                var blocks = parsed.blocks.slice(0, 260);
                var links = parsed.links.slice(0, 60);
                var linkShown = 0;
                var linkAt = {};

                for (var i = 0; i < blocks.length; i++) {
                    var b = blocks[i];

                    if (b.type === 'link') {
                        continue; // ссылки выводим отдельным списком ниже
                    }

                    var el;
                    if (b.type === 'h') {
                        el = document.createElement('h3');
                    } else {
                        el = document.createElement('p');
                    }
                    el.textContent = b.text;
                    textBox.appendChild(el);
                }

                if (links.length) {
                    var caption = document.createElement('h3');
                    caption.textContent = 'Ссылки';
                    textBox.appendChild(caption);

                    for (var j = 0; j < links.length; j++) {
                        (function (link) {
                            if (!link.url || linkShown >= 60) return;

                            var row = document.createElement('div');
                            row.className = 'wap-link';

                            var num = document.createElement('div');
                            num.className = 'wap-link__n';
                            num.textContent = linkShown < 9 ? String(linkShown + 1) : '';

                            var txt = document.createElement('div');
                            txt.className = 'wap-link__t';
                            txt.textContent = link.title || hostOf(link.url);

                            row.appendChild(num);
                            row.appendChild(txt);

                            row.addEventListener('click', function () { goTo(link); });
                            row.addEventListener('hover:enter', function () { goTo(link); });

                            textBox.appendChild(row);
                            linkAt[linkShown] = link;
                            items.push(row);
                            linkShown++;
                        })(links[j]);
                    }
                }

                if (!blocks.length && !links.length) {
                    var empty = document.createElement('div');
                    empty.className = 'wap-notice';
                    empty.textContent = 'Страница пустая или не удалось выделить текст.';
                    textBox.appendChild(empty);
                }

                nav = new IndexNav(items, 1);
                if (items.length) nav.focus(0, true);

                logInfo('Страница разобрана', {
                    host: hostOf(pageUrl),
                    title: pageTitle,
                    blocks: parsed.blocks.length,
                    links: links.length,
                    shown: linkShown
                });

                window.__wap_links__ = linkAt;
            }

            loadPage(target, parseAndRender, function (details) {
                fail('Не удалось получить страницу. ' + details);
            });
        }

        // ---- встроенное окно --------------------------------------------------
        function renderFrame() {
            bodyBox.innerHTML = '';
            textBox.style.display = 'none';

            if (!frameEl) {
                frameEl = document.createElement('iframe');
                frameEl.className = 'wap-frame';
                frameEl.setAttribute('referrerpolicy', 'no-referrer');
                frameEl.setAttribute('allow', 'fullscreen');
            } else if (frameEl.parentNode) {
                frameEl.parentNode.removeChild(frameEl);
            }

            frameEl.src = pageUrl;
            logInfo('Встроенное окно', { host: hostOf(pageUrl) });
            bodyBox.appendChild(frameEl);
            setSub(hostOf(pageUrl) + ' · встроенное окно · если пусто — сайт запрещает встраивание, нажмите «📄 Текст»');
        }

        function render(force) {
            if (currentMode === 'frame') {
                renderFrame();
                zone = 'frame';
                return;
            }

            zone = 'text';
            textBox.style.display = '';
            bodyBox.innerHTML = '';
            bodyBox.appendChild(textBox);

            if (force || !textBox.childNodes.length) renderText();
        }

        function controller() {
            return {
                toggle: function () {
                    if (zone === 'text' && nav.items.length) nav.focus(nav.index < 0 ? 0 : nav.index, true);
                },
                update: function () {},
                up: function () {
                    if (zone === 'frame') { scrollFrame(-1); return; }
                    if (nav.move('up') < 0) scrollBy(-120);
                },
                down: function () {
                    if (zone === 'frame') { scrollFrame(1); return; }
                    if (nav.move('down') < 0) scrollBy(120);
                },
                left: function () {
                    if (zone === 'text') scrollBy(-120);
                },
                right: function () {
                    if (zone === 'text') scrollBy(120);
                },
                enter: function () {
                    if (zone === 'frame') { openInFrameMenu(); return; }
                    var el = nav.current();
                    if (el) el.click();
                },
                long: function () {
                    if (zone === 'frame') return openInFrameMenu();
                    var el = nav.current();
                    if (!el) return;
                    var link = null;
                    var links = window.__wap_links__ || {};
                    for (var i = 0; i < nav.items.length; i++) {
                        if (nav.items[i] === el) link = links[i];
                    }
                    if (!link) return;
                    try {
                        Lampa.Select.show({
                            title: link.title || hostOf(link.url),
                            items: [
                                { title: '▶ Открыть', action: 'open' },
                                { title: '🖼 Открыть во встроенном окне', action: 'frame' },
                                { title: '⭐ В закладки', action: 'mark' }
                            ],
                            onSelect: function (item) {
                                if (item.action === 'open') goTo(link);
                                if (item.action === 'frame') {
                                    var save = currentMode;
                                    currentMode = 'frame';
                                    history.push({ url: pageUrl, title: pageTitle });
                                    pageUrl = link.url;
                                    pageTitle = link.title || hostOf(link.url);
                                    render(true);
                                    currentMode = save === 'frame' ? 'text' : currentMode;
                                }
                                if (item.action === 'mark') toggleBookmark({ url: link.url, name: link.title });
                                try { Lampa.Controller.toggle(SCREEN_PAGE); } catch (e) {}
                            },
                            onBack: function () { try { Lampa.Controller.toggle(SCREEN_PAGE); } catch (e) {} }
                        });
                    } catch (e) { noty('Меню недоступно'); }
                },
                back: function () { back(); }
            };
        }

        function scrollBy(dy) {
            textBox.scrollTop += dy;
        }

        function scrollFrame(dir) {
            try {
                frameEl.contentWindow.scrollBy(0, dir * 150);
            } catch (e) {
                scrollBy(dir * 150);
            }
        }

        function openInFrameMenu() {
            try {
                var items = [
                    { title: '🔄 Обновить', action: 'reload' },
                    { title: '📄 Текстовый режим', action: 'text' },
                    { title: '⭐ В закладки', action: 'mark' },
                    { title: '🌐 Открыть адрес…', action: 'url' }
                ];

                Lampa.Select.show({
                    title: pageTitle,
                    items: items,
                    onSelect: function (item) {
                        if (item.action === 'reload') renderFrame();
                        if (item.action === 'text') { currentMode = 'text'; buildBar(); render(true); }
                        if (item.action === 'mark') toggleBookmark({ url: pageUrl, name: pageTitle });
                        if (item.action === 'url') askUrl();
                        try { Lampa.Controller.toggle(SCREEN_PAGE); } catch (e) {}
                    },
                    onBack: function () { try { Lampa.Controller.toggle(SCREEN_PAGE); } catch (e) {} }
                });
            } catch (e) { noty('Меню недоступно'); }
        }

        function askUrl() {
            try {
                Lampa.Input.edit({ title: 'Адрес сайта', value: pageUrl, free: true, nosave: true }, function (value) {
                    if (!value) return;
                    var u = String(value).trim();
                    if (!/^https?:\/\//i.test(u)) u = 'http://' + u;
                    history.push({ url: pageUrl, title: pageTitle });
                    pageUrl = u;
                    pageTitle = hostOf(u);
                    render(true);
                });
            } catch (e) {}
        }

        this.create = function () {
            logInfo('Открыт экран страницы WAP', { host: hostOf(url), mode: startMode });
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
            textBox.className = 'wap-text';

            html.appendChild(head);
            html.appendChild(bar);
            html.appendChild(bodyBox);

            render();

            _this.activity.loader(false);
            _this.activity.toggle();
        };

        this.start = function () {
            Lampa.Controller.add(SCREEN_PAGE, controller());
            Lampa.Controller.toggle(SCREEN_PAGE);

            bindDigits(function (n) {
                if (zone !== 'text') return false;
                var links = window.__wap_links__ || {};
                var link = links[n - 1];
                if (!link) return false;
                goTo(link);
                return true;
            });
        };

        this.pause = function () {};
        this.stop = function () { unbindDigits(); };
        this.render = function (js) { return js ? html : (window.$ ? $(html) : html); };
        this.destroy = function () {
            unbindDigits();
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
            field: { name: 'Открыть WAP-браузер', description: 'Каталог лёгких сайтов, закладки и поиск' },
            onChange: function () { logInfo('Открытие WAP из настроек'); openWap(); }
        });

        Lampa.SettingsApi.addParam({
            component: 'wap',
            param: { type: 'title' },
            field: { name: 'Как открывать сайты' }
        });

        Lampa.SettingsApi.addParam({
            component: 'wap',
            param: {
                name: 'wap_mode',
                type: 'select',
                values: {
                    text: '📄 Текстом — быстро и без мусора',
                    frame: '🖼 Встроенное окно — как есть',
                    ask: '❓ Спрашивать каждый раз'
                },
                'default': 'text'
            },
            field: {
                name: 'Режим по умолчанию',
                description: 'Текстовый режим превращает страницу в аккуратный текст со ссылками под номерами'
            }
        });

        Lampa.SettingsApi.addParam({
            component: 'wap',
            param: {
                name: 'wap_proxy',
                type: 'select',
                values: {
                    auto: '🤖 Авто — пробовать по очереди (советуем)',
                    allorigins: 'AllOrigins',
                    codetabs: 'CodeTabs',
                    jina: 'Jina Reader',
                    direct: 'Напрямую, без прокси',
                    custom: '⚙️ Свой прокси'
                },
                'default': 'auto'
            },
            field: {
                name: 'Как получать страницы',
                description: 'Сайты не отдают текст напрямую (CORS). «Авто» сам подберёт рабочий прокси'
            },
            onChange: function (value) {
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
            field: { name: 'Управление' }
        });

        Lampa.SettingsApi.addParam({
            component: 'wap',
            param: { name: 'wap_digits_hint', type: 'static' },
            field: {
                name: 'Цифры 1–9',
                description: 'На главной открывают плитку, на странице — ссылку с таким номером'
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
        var url = 'https://example.com';
        var tried = [];
        var queue = proxyQueue();

        logInfo('Проверка подключения', { queue: queue.join(' → ') });
        noty('Проверяю подключение…');

        function attempt(index) {
            if (index >= queue.length) {
                logError('Проверка подключения: ни один способ не сработал', { tried: tried });
                noty('Не получилось: ' + tried.join(', ') + '. Проверьте интернет или смените прокси');
                return;
            }

            var id = queue[index];
            var label = id === 'custom' ? 'свой прокси' : (PROXIES[id] ? PROXIES[id].name : id);

            httpGet(buildProxyUrl(id, url), { timeout: 10000 }, function (err, status, text) {
                if (!err && status && status < 400 && text) {
                    if (PROXIES[id]) proxyMemory = id;
                    logInfo('Проверка подключения: работает ' + label, { status: status, bytes: text.length });
                    noty('Работает: ' + label);
                    return;
                }
                logWarn('Проверка подключения: не сработал ' + label, { status: status, error: err && err.message });
                tried.push(label);
                attempt(index + 1);
            });
        }

        attempt(0);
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
                description: 'Браузер лёгких сайтов для пульта: текст, ссылки под номерами, закладки'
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
            mode: mode(),
            proxy: proxyMode(),
            bookmarks: bookmarks().length
        });
    }

    window.WAP = {
        version: PLUGIN_VERSION,
        catalog: CATALOG,
        sites: topSites,
        open: openWap,
        parse: parseResponse,
        toggleBookmark: toggleBookmark,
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
