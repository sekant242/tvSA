/**
 * IPTV для Lampa (v1.0.2)
 *
 * • Плейлисты: 12 встроенных + свои ссылки + импорт «с телефона» (через синхронизацию Lampa).
 * • Проверка каналов: мёртвые (HTTP 4xx/5xx) сразу скрываются, с защитой от ложных срабатываний.
 * • Дубли: каналы с одинаковым названием внутри категории склеиваются в один,
 *   справа от названия — число источников (ТНТ ⁷), долгое нажатие OK — выбор источника.
 * • Программа передач: XMLTV (своя ссылка) и OTT-EPG (Xtream Codes), «сейчас/далее».
 * • Архив: поддержка catchup (append/default/shift/flussonic/xc) + выбор передачи.
 * • Внешний вид: размер карточек, логотипы, программа, цвет, свои CSS — простыми словами в настройках.
 */
(function () {
    'use strict';

    if (window.__lampa_iptv_plugin__) return;
    window.__lampa_iptv_plugin__ = true;

    var PLUGIN_VERSION = '1.0.2';

    /* ── Журнал: пишем и в консоль, и в общий буфер window.LAMPA_LOGS,
     * чтобы DevLog мог показывать записи только этого плагина ── */
    var LOG_PLUGIN = 'IPTV';
    var LOG_PREFIX = '[IPTV]';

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

    var SCREEN = 'iptv_list';
    var STYLE_ID = 'lampa-iptv-styles';
    var USER_CSS_ID = 'lampa-iptv-user-css';

    var K = {
        playlists: 'iptv_playlists',
        sources: 'iptv_sources',
        checkCache: 'iptv_check_cache',
        epgCache: 'iptv_epg_cache',
        dead: 'iptv_dead',
        phone: 'iptv_phone_url',
        ott: 'iptv_ott',
        epgUrl: 'iptv_epg_url',
        view: 'iptv_view'
    };

    // =========================================================================
    // ВСТРОЕННЫЕ ПЛЕЙЛИСТЫ
    // =========================================================================
    var BUILTIN = [
        { id: 'b_ru', name: '🇷🇺 Россия — все каналы', url: 'https://iptv-org.github.io/iptv/countries/ru.m3u' },
        { id: 'b_ua', name: '🇺🇦 Украина', url: 'https://iptv-org.github.io/iptv/countries/ua.m3u' },
        { id: 'b_by', name: '🇧🇾 Беларусь', url: 'https://iptv-org.github.io/iptv/countries/by.m3u' },
        { id: 'b_kz', name: '🇰🇿 Казахстан', url: 'https://iptv-org.github.io/iptv/countries/kz.m3u' },
        { id: 'b_rus', name: '🗣 Русскоязычные каналы мира', url: 'https://iptv-org.github.io/iptv/languages/rus.m3u' },
        { id: 'b_news', name: '📰 Новости', url: 'https://iptv-org.github.io/iptv/categories/news.m3u' },
        { id: 'b_sport', name: '⚽ Спорт', url: 'https://iptv-org.github.io/iptv/categories/sports.m3u' },
        { id: 'b_movie', name: '🎬 Кино', url: 'https://iptv-org.github.io/iptv/categories/movies.m3u' },
        { id: 'b_music', name: '🎵 Музыка', url: 'https://iptv-org.github.io/iptv/categories/music.m3u' },
        { id: 'b_kids', name: '🧸 Детям', url: 'https://iptv-org.github.io/iptv/categories/kids.m3u' },
        { id: 'b_doc', name: '🌍 Документальные', url: 'https://iptv-org.github.io/iptv/categories/documentary.m3u' },
        { id: 'b_free', name: '📦 Free-TV (сборный)', url: 'https://raw.githubusercontent.com/Free-TV/IPTV/master/playlist.m3u8' },
        { id: 'b_demo', name: '🧪 Демо-набор (без сети)', url: '', demo: true }
    ];

    var DEMO_M3U = [
        '#EXTM3U',
        '#EXTINF:-1 tvg-id="tnt.ru" tvg-logo="" group-title="Основные",ТНТ HD',
        'https://example.com/tnt-hd/index.m3u8',
        '#EXTINF:-1 tvg-id="tnt.ru" group-title="Основные",ТНТ',
        'https://example.com/tnt-sd/index.m3u8',
        '#EXTINF:-1 tvg-id="tnt.ru" group-title="Основные",ТНТ +2',
        'https://example.com/tnt-plus2/index.m3u8',
        '#EXTINF:-1 tvg-id="1tv.ru" group-title="Основные",Первый канал HD',
        'https://example.com/1tv/index.m3u8',
        '#EXTINF:-1 tvg-id="1tv.ru" group-title="Основные",Первый канал',
        'https://example.com/1tv-sd/index.m3u8',
        '#EXTINF:-1 tvg-id="russia1.ru" group-title="Основные",Россия 1 HD',
        'https://example.com/russia1/index.m3u8',
        '#EXTINF:-1 tvg-id="match.ru" group-title="Спорт",Матч ТВ HD',
        'https://example.com/match/index.m3u8',
        '#EXTINF:-1 tvg-id="match.ru" group-title="Спорт",Матч ТВ',
        'https://example.com/match-sd/index.m3u8',
        '#EXTINF:-1 group-title="Спорт",Матч! Футбол 1',
        'https://example.com/match-football1/index.m3u8',
        '#EXTINF:-1 group-title="Кино",Кинопоиск HD',
        'https://example.com/kinopoisk/index.m3u8',
        '#EXTINF:-1 group-title="Кино",Кино ТВ HD',
        'https://example.com/kinotv/index.m3u8',
        '#EXTINF:-1 group-title="Кино",Кино ТВ +4',
        'https://example.com/kinotv-plus4/index.m3u8',
        '#EXTINF:-1 group-title="Детям",Карусель',
        'https://example.com/carusel/index.m3u8',
        '#EXTINF:-1 group-title="Детям",Карусель HD',
        'https://example.com/carusel-hd/index.m3u8'
    ].join('\n');

    // =========================================================================
    // МЕЛОЧИ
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

    function save(name, value, sync) {
        try {
            if (window.Lampa && Lampa.Storage && typeof Lampa.Storage.set === 'function') {
                Lampa.Storage.set(name, value, sync === true);
                return;
            }
        } catch (e) {}
        try { localStorage.setItem(name, JSON.stringify(value)); } catch (e2) {}
    }

    function noty(text, time) {
        try { Lampa.Noty.show(text); } catch (e) {
            logDebug('Уведомление без Noty: ' + text);
        }
        return time;
    }

    // в журнал попадает только хост — логины/пароли из ссылок не пишем
    function safeHost(u) {
        var m = /^[a-z]+:\/\/([^\/?#]+)/i.exec(String(u || ''));
        return m ? m[1] : String(u || '').slice(0, 24);
    }

    function esc(s) {
        return String(s === null || typeof s === 'undefined' ? '' : s)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    function pad2(n) { return (n < 10 ? '0' : '') + n; }

    function fmtTime(ts) {
        var d = new Date(ts * 1000);
        return pad2(d.getHours()) + ':' + pad2(d.getMinutes());
    }

    function nowSec() { return Math.floor(Date.now() / 1000); }

    // =========================================================================
    // HTTP (с точкой подмены для тестов/офлайна)
    // =========================================================================
    function httpGet(url, opts, cb) {
        opts = opts || {};
        if (typeof window.__iptv_loader__ === 'function') {
            try { return window.__iptv_loader__(url, opts, cb); } catch (e) { return cb(e, 0, ''); }
        }

        var xhr = new XMLHttpRequest();
        var finished = false;

        function done(err, status, text) {
            if (finished) return;
            finished = true;
            try { cb(err, status, text); } catch (e) { logError('Ошибка в обработчике ответа', { url: safeHost(url), error: e.message }); }
        }

        try {
            xhr.open(opts.method || 'GET', url, true);
            if (opts.timeout) xhr.timeout = opts.timeout;
            if (opts.responseType) xhr.responseType = opts.responseType;
            if (opts.range) xhr.setRequestHeader('Range', opts.range);
            if (opts.headers) {
                for (var h in opts.headers) {
                    if (Object.prototype.hasOwnProperty.call(opts.headers, h)) {
                        try { xhr.setRequestHeader(h, opts.headers[h]); } catch (e) {}
                    }
                }
            }
        } catch (e2) {
            return cb(e2, 0, '');
        }

        xhr.onload = function () {
            var text = '';
            try { text = opts.responseType === 'arraybuffer' ? '' : (xhr.responseText || ''); } catch (e) {}
            done(null, xhr.status, text);
        };
        xhr.onerror = function () { done(new Error('network'), 0, ''); };
        xhr.ontimeout = function () { done(new Error('timeout'), 0, ''); };
        xhr.onabort = function () { done(new Error('abort'), 0, ''); };

        try { xhr.send(); } catch (e3) { done(e3, 0, ''); }

        return xhr;
    }

    // =========================================================================
    // ПАРСЕР M3U
    // =========================================================================
    function parseExtinf(line) {
        var attrs = {};
        var re = /([a-zA-Z0-9_-]+)="([^"]*)"/g;
        var m;
        while ((m = re.exec(line))) attrs[m[1].toLowerCase()] = m[2];

        var comma = line.lastIndexOf(',');
        var name = comma >= 0 ? line.substring(comma + 1).trim() : '';
        attrs.__name = name;

        return attrs;
    }

    function parseM3U(text) {
        var lines = String(text || '').split(/\r?\n/);
        var out = [];
        var cur = null;

        for (var i = 0; i < lines.length; i++) {
            var line = lines[i].replace(/^\s+|\s+$/g, '');
            if (!line) continue;

            if (/^#EXTINF/i.test(line)) {
                var a = parseExtinf(line);
                cur = {
                    name: a.__name || a['tvg-name'] || 'Без названия',
                    logo: a['tvg-logo'] || '',
                    group: a['group-title'] || '',
                    epgId: a['tvg-id'] || '',
                    catchup: {
                        type: a.catchup || '',
                        days: parseInt(a['catchup-days'] || '0', 10) || 0,
                        source: a['catchup-source'] || '',
                        correction: a['catchup-correction'] || ''
                    },
                    headers: {},
                    url: ''
                };
                if (a['user-agent']) cur.headers['User-Agent'] = a['user-agent'];
                if (a['referer']) cur.headers['Referer'] = a['referer'];
                continue;
            }

            if (/^#EXTGRP:/i.test(line)) {
                if (cur) cur.group = line.substring(8).trim();
                continue;
            }

            if (/^#EXTVLCOPT:/i.test(line)) {
                if (cur) {
                    var opt = line.substring(11);
                    var eq = opt.indexOf('=');
                    if (eq > 0) {
                        var key = opt.substring(0, eq).trim();
                        var val = opt.substring(eq + 1).trim();
                        if (/http-user-agent/i.test(key)) cur.headers['User-Agent'] = val;
                        else if (/http-referrer|http-referer/i.test(key)) cur.headers['Referer'] = val;
                    }
                }
                continue;
            }

            if (line.charAt(0) === '#') continue;
            if (!cur) continue;

            cur.url = line;
            if (/^https?:\/\/|^rtmp:\/\/|^rtsp:\/\/|^udp:\/\//i.test(cur.url)) out.push(cur);
            cur = null;
        }

        return out;
    }

    // «ТНТ HD» / «ТНТ +2» / «ТНТ (720p)» → tnt
    function normName(name) {
        var s = String(name || '').toLowerCase();
        s = s.replace(/\([^)]*\)/g, ' ');
        s = s.replace(/\b(full\s?hd|fhd|uhd|ultra\s?hd|hd|sd|4k|8k|hevc|h\.?265|h\.?264|1080[pi]|720[pi]|576[pi]|480[pi])\b/g, ' ');
        s = s.replace(/[+＋]\s*\d+\s*(ч|час[а-я]*)?/g, ' ');
        s = s.replace(/\b\d+\s*[xх]\s*\d+\b/g, ' ');
        s = s.replace(/[«»"'`]/g, '');
        s = s.replace(/[^0-9a-zа-яё]+/g, '');
        return s || String(name || '').toLowerCase();
    }

    function prettyGroup(name) {
        var g = String(name || '').trim();
        if (!g) return 'Без категории';
        return g.replace(/\s+/g, ' ').substring(0, 60);
    }

    // =========================================================================
    // ПЛЕЙЛИСТЫ
    // =========================================================================
    function getPlaylists() {
        var stored = store(K.playlists, null);
        if (!stored || !stored.length) return [];
        return stored;
    }

    function setPlaylists(list) { save(K.playlists, list); }

    function ensureBuiltin() {
        var list = getPlaylists();
        var changed = false;
        for (var i = 0; i < BUILTIN.length; i++) {
            var exists = false;
            for (var j = 0; j < list.length; j++) {
                if (list[j].id === BUILTIN[i].id) { exists = true; break; }
            }
            if (!exists && BUILTIN[i].demo) {
                list.push({
                    id: BUILTIN[i].id,
                    name: BUILTIN[i].name,
                    url: '',
                    demo: true,
                    enabled: list.length === 0
                });
                changed = true;
            }
        }
        if (changed) setPlaylists(list);
        return list;
    }

    function defaultPlaylists() {
        var list = [];
        list.push({ id: 'b_demo', name: BUILTIN[BUILTIN.length - 1].name, url: '', demo: true, enabled: true });
        return list;
    }

    function playlistText(pl, cb) {
        if (pl.demo) {
            logDebug('Плейлист «' + pl.name + '»: демонстрационный набор');
            return cb(null, DEMO_M3U);
        }

        logDebug('Загрузка плейлиста', { name: pl.name, host: safeHost(pl.url) });

        httpGet(pl.url, { timeout: 20000 }, function (err, status, text) {
            if (err) {
                logWarn('Плейлист не загружен: ' + pl.name, { host: safeHost(pl.url), error: err.message });
                return cb(err, '');
            }
            if (status >= 400) {
                logWarn('Плейлист вернул ошибку HTTP ' + status, { name: pl.name, host: safeHost(pl.url) });
                return cb(new Error('HTTP ' + status), '');
            }
            if (!text || text.indexOf('#EXTM3U') < 0) {
                logWarn('Ответ не похож на M3U', { name: pl.name, host: safeHost(pl.url), bytes: text ? text.length : 0 });
                return cb(new Error('это не M3U'), '');
            }
            logDebug('Плейлист получен', { name: pl.name, bytes: text.length });
            cb(null, text);
        });
    }

    function loadChannels(cb) {
        var list = ensureBuiltin().filter(function (p) { return p.enabled !== false; });
        if (!list.length) list = defaultPlaylists();

        var channels = [];
        var left = list.length;
        var failed = [];

        logInfo('Загрузка каналов', {
            playlists: list.length,
            names: list.map(function (p) { return p.name; }).join(', ')
        });

        if (!left) return finish();

        list.forEach(function (pl) {
            playlistText(pl, function (err, text) {
                if (!err) {
                    var parsed = parseM3U(text);
                    for (var i = 0; i < parsed.length; i++) {
                        parsed[i].playlist = pl.name;
                        parsed[i].group = prettyGroup(parsed[i].group);
                        channels.push(parsed[i]);
                    }
                } else {
                    failed.push(pl.name);
                }

                if (--left === 0) finish();
            });
        });

        function finish() {
            loadOttChannels(function (ottChannels) {
                if (ottChannels.length) channels = channels.concat(ottChannels);
                logInfo('Каналы загружены', {
                    channels: channels.length,
                    ott: ottChannels.length,
                    failed: failed.length
                });
                if (failed.length) logWarn('Не загрузились плейлисты: ' + failed.join(', '));
                cb(channels, failed);
            });
        }
    }

    // ---- каналы OTT-провайдера (Xtream) -------------------------------------
    function loadOttChannels(cb) {
        if (!ottReady()) return cb([]);

        logInfo('OTT: загрузка каналов провайдера');

        var cfg = ottConfig();
        var base = cfg.server + '/live/' + encodeURIComponent(cfg.user) + '/' + encodeURIComponent(cfg.pass) + '/';

        ottApi('get_live_categories', {}, function (errCats, cats) {
            var names = {};
            if (!errCats && cats && cats.length) {
                for (var i = 0; i < cats.length; i++) names[String(cats[i].category_id)] = cats[i].category_name;
            }

            if (errCats) logWarn('OTT: категории не получены', { error: errCats.message });

            ottApi('get_live_streams', {}, function (err, streams) {
                if (err || !streams || !streams.length) {
                    logWarn('OTT: каналы не получены', { error: err && err.message, count: streams ? streams.length : 0 });
                    return cb([]);
                }

                var out = [];

                for (var j = 0; j < streams.length; j++) {
                    var st = streams[j];
                    var id = st.stream_id;
                    if (!id) continue;

                    out.push({
                        name: st.name || ('Канал ' + id),
                        logo: st.stream_icon || '',
                        group: prettyGroup(names[String(st.category_id)] || 'OTT'),
                        epgId: st.epg_channel_id || '',
                        ottId: id,
                        playlist: cfg.server.replace(/^https?:\/\//, '').split('/')[0],
                        headers: {},
                        url: base + id + '.m3u8',
                        catchup: {
                            type: (parseInt(st.tv_archive, 10) || 0) ? 'xc' : '',
                            days: parseInt(st.tv_archive_duration, 10) || 0,
                            source: ''
                        }
                    });
                }

                logInfo('OTT: каналы получены', { count: out.length });
                cb(out);
            });
        });
    }

    // =========================================================================
    // МОДЕЛЬ: КАТЕГОРИИ + СКЛЕЙКА ДУБЛЕЙ
    // =========================================================================
    function buildModel(channels, opts) {
        opts = opts || {};
        var merge = opts.merge !== false;
        var deadMap = store(K.dead, {}) || {};
        var now = nowSec();
        var groups = [];
        var groupIndex = {};

        for (var i = 0; i < channels.length; i++) {
            var ch = channels[i];
            var g = ch.group || 'Без категории';

            if (!groupIndex[g]) {
                groupIndex[g] = { name: g, channels: [], keys: {} };
                groups.push(groupIndex[g]);
            }

            var key = merge ? normName(ch.name) : normName(ch.name) + '|' + i;
            var bucket = groupIndex[g];

            var target = Object.prototype.hasOwnProperty.call(bucket.keys, key)
                ? bucket.channels[bucket.keys[key]]
                : null;

            if (!target) {
                target = {
                    key: g + '::' + key,
                    name: ch.name,
                    logo: ch.logo,
                    group: g,
                    epgId: ch.epgId,
                    sources: [],
                    alive: true
                };
                bucket.keys[key] = bucket.channels.length;
                bucket.channels.push(target);
            }

            if (!target.logo && ch.logo) target.logo = ch.logo;
            if (!target.epgId && ch.epgId) target.epgId = ch.epgId;

            var dead = (deadMap[ch.url] && (now - deadMap[ch.url] < 24 * 3600)) || checkState(ch.url) === 'dead';
            target.sources.push({
                name: ch.playlist || '',
                title: ch.name,
                url: ch.url,
                headers: ch.headers || {},
                catchup: ch.catchup || {},
                dead: !!dead
            });

            if (!dead) target.alive = true;
        }

        // источники: живые вперёд
        for (var gi = 0; gi < groups.length; gi++) {
            var gc = groups[gi].channels;
            for (var ci = 0; ci < gc.length; ci++) {
                gc[ci].sources.sort(function (a, b) {
                    if (a.dead === b.dead) return 0;
                    return a.dead ? 1 : -1;
                });
                gc[ci].allDead = gc[ci].sources.every(function (s) { return s.dead; });
            }
        }

        return groups;
    }

    function channelCount(groups) {
        var n = 0;
        for (var i = 0; i < groups.length; i++) n += groups[i].channels.length;
        return n;
    }

    function chosenSource(chan) {
        var map = store(K.sources, {}) || {};
        var idx = parseInt(map[chan.key], 10);
        if (!isNaN(idx) && chan.sources[idx] && !chan.sources[idx].dead) return idx;
        for (var i = 0; i < chan.sources.length; i++) if (!chan.sources[i].dead) return i;
        return 0;
    }

    function rememberSource(chan, idx) {
        var map = store(K.sources, {}) || {};
        map[chan.key] = idx;
        save(K.sources, map);
    }

    // =========================================================================
    // ПРОВЕРКА КАНАЛОВ
    // =========================================================================
    function getCheckCache() { return store(K.checkCache, {}) || {}; }

    function checkState(url) {
        var cache = getCheckCache();
        var item = cache[url];
        if (!item) return 'unknown';
        if (nowSec() - item.t > 6 * 3600) return 'unknown';
        return item.s;
    }

    function setCheckState(url, state) {
        var cache = getCheckCache();
        cache[url] = { s: state, t: nowSec() };

        // не даём кэшу расти бесконечно
        var keys = Object.keys(cache);
        if (keys.length > 4000) {
            keys.sort(function (a, b) { return cache[a].t - cache[b].t; });
            for (var i = 0; i < keys.length - 3000; i++) delete cache[keys[i]];
        }

        save(K.checkCache, cache);
    }

    function probe(url, headers, cb) {
        var cached = checkState(url);
        if (cached !== 'unknown') return cb(cached);

        httpGet(url, { timeout: 7000, range: 'bytes=0-2048', headers: headers || {} }, function (err, status, text) {
            var state;

            if (err) state = 'unknown';
            else if (status >= 400) state = 'dead';
            else if (text && text.indexOf('#EXTM3U') >= 0) state = 'alive';
            else if (status >= 200 && status < 400) state = 'alive';
            else state = 'unknown';

            setCheckState(url, state);
            cb(state);
        });
    }

    function checkChannels(channels, onProgress, done) {
        var queue = channels.slice(0);
        var total = queue.length;
        var finished = 0;
        var stats = { alive: 0, dead: 0, unknown: 0 };
        var limit = 5;
        var deadUrls = {};
        var active = 0;
        var stopped = false;

        if (!total) return done(stats);

        logInfo('Проверка доступности каналов', { total: total });

        function next() {
            if (stopped) return;
            if (!queue.length && active === 0) {
                logInfo('Проверка каналов завершена', stats);
                return done(stats);
            }

            while (active < limit && queue.length) {
                (function (ch) {
                    active++;
                    probe(ch.url, ch.headers, function (state) {
                        active--;
                        finished++;
                        stats[state] = (stats[state] || 0) + 1;
                        if (state === 'dead') {
                            deadUrls[ch.url] = nowSec();
                            ch.dead = true;
                        } else if (state === 'alive') {
                            ch.dead = false;
                        }
                        if (onProgress) onProgress(finished, total, stats);
                        next();
                    });
                })(queue.shift());
            }
        }

        next();

        return function abort() { stopped = true; };
    }

    // =========================================================================
    // ПРОГРАММА ПЕРЕДАЧ (EPG)
    // =========================================================================
    var epgMemory = { at: 0, byId: {} };

    function xmltvTime(s) {
        var m = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})?(\d{2})?\s*([+-]\d{4})?/.exec(String(s || '').trim());
        if (!m) return 0;
        var t = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +(m[5] || 0), +(m[6] || 0)) / 1000;
        if (m[7]) {
            var sign = m[7].charAt(0) === '-' ? -1 : 1;
            var hh = parseInt(m[7].substr(1, 2), 10);
            var mm = parseInt(m[7].substr(3, 2), 10);
            t -= sign * (hh * 3600 + mm * 60);
        }
        return t;
    }

    function attrValue(attrs, name) {
        var m = new RegExp(name + '\\s*=\\s*"([^"]*)"', 'i').exec(attrs);
        return m ? m[1] : '';
    }

    function tagText(chunk, tag) {
        var m = new RegExp('<' + tag + '[^>]*>([\\s\\S]*?)</' + tag + '>', 'i').exec(chunk);
        if (!m) return '';
        return m[1].replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();
    }

    function parseXmltv(text, ids) {
        var out = {};
        var re = /<programme\b([^>]*)>([\s\S]*?)<\/programme>/g;
        var m;
        var now = nowSec();

        while ((m = re.exec(text))) {
            var channel = attrValue(m[1], 'channel');
            if (!ids[channel]) continue;

            var start = xmltvTime(attrValue(m[1], 'start'));
            var stop = xmltvTime(attrValue(m[1], 'stop'));
            if (!start || !stop) continue;
            if (stop < now - 12 * 3600 || start > now + 24 * 3600) continue;

            (out[channel] = out[channel] || []).push({
                start: start,
                stop: stop,
                title: tagText(m[2], 'title') || 'Без названия',
                desc: tagText(m[2], 'desc')
            });

            if (text.length > 9 * 1024 * 1024 && m.index > text.length * 0.9) break;
        }

        for (var id in out) {
            if (Object.prototype.hasOwnProperty.call(out, id)) {
                out[id].sort(function (a, b) { return a.start - b.start; });
            }
        }

        return out;
    }

    function loadXmltv(cb) {
        var url = field(K.epgUrl, '') || store(K.epgUrl, '');

        if (!url) return cb(null, {});

        if (epgMemory.at && nowSec() - epgMemory.at < 1800) {
            logDebug('EPG из памяти', { channels: Object.keys(epgMemory.byId || {}).length });
            return cb(null, epgMemory.byId);
        }

        logInfo('Загрузка EPG', { host: safeHost(url) });

        httpGet(url, { timeout: 25000 }, function (err, status, text) {
            if (err || status >= 400 || !text) {
                logWarn('EPG не загружено', { host: safeHost(url), status: status, error: err && err.message });
                return cb(err || new Error('HTTP ' + status), {});
            }

            var ids = {};
            // какие каналы нас вообще интересуют — соберём позже, здесь берём все tvg-id из текста
            var re = /channel="([^"]+)"/g;
            var m;
            while ((m = re.exec(text))) ids[m[1]] = true;

            var byId = parseXmltv(text, ids);

            epgMemory = { at: nowSec(), byId: byId };
            logInfo('EPG загружено', { channels: Object.keys(byId).length, bytes: text.length });
            cb(null, byId);
        });
    }

    function programmeNow(list) {
        if (!list || !list.length) return null;
        var now = nowSec();
        for (var i = 0; i < list.length; i++) {
            if (list[i].start <= now && list[i].stop > now) return list[i];
        }
        return null;
    }

    function programmeNext(list) {
        if (!list || !list.length) return null;
        var now = nowSec();
        for (var i = 0; i < list.length; i++) {
            if (list[i].start > now) return list[i];
        }
        return null;
    }

    // ---- OTT (Xtream Codes) -------------------------------------------------
    function ottConfig() {
        var c = store(K.ott, null) || {};
        return {
            server: String(c.server || '').replace(/\/+$/, ''),
            user: c.user || '',
            pass: c.pass || ''
        };
    }

    function ottReady() {
        var c = ottConfig();
        return !!(c.server && c.user && c.pass);
    }

    function ottApi(action, params, cb) {
        var c = ottConfig();
        if (!c.server) return cb(new Error('нет сервера'), null);

        var url = c.server + '/player_api.php?username=' + encodeURIComponent(c.user)
            + '&password=' + encodeURIComponent(c.pass) + '&action=' + action;

        for (var k in params) {
            if (Object.prototype.hasOwnProperty.call(params, k)) url += '&' + k + '=' + encodeURIComponent(params[k]);
        }

        logDebug('OTT API: ' + action);

        httpGet(url, { timeout: 15000 }, function (err, status, text) {
            if (err) {
                logWarn('OTT API ошибка сети', { action: action, error: err.message });
                return cb(err, null);
            }
            if (status >= 400) {
                logWarn('OTT API HTTP ' + status, { action: action });
                return cb(new Error('HTTP ' + status), null);
            }
            try {
                cb(null, JSON.parse(text || '{}'));
            } catch (e) {
                logError('OTT API: ответ не JSON', { action: action, error: e.message });
                cb(e, null);
            }
        });
    }

    function ottEpg(streamId, cb) {
        ottApi('get_short_epg', { stream_id: streamId, limit: 3 }, function (err, data) {
            if (err || !data || !data.epg_listings) return cb(err || new Error('нет данных'), []);
            var list = data.epg_listings.map(function (e) {
                var title = e.title || '';
                try { title = decodeURIComponent(escape(atob(e.title || ''))); } catch (e2) { title = e.title || ''; }
                var desc = e.description || '';
                try { desc = decodeURIComponent(escape(atob(e.description || ''))); } catch (e3) { desc = e.description || ''; }
                return {
                    start: parseInt(e.start_timestamp, 10) || 0,
                    stop: parseInt(e.stop_timestamp, 10) || ((parseInt(e.start_timestamp, 10) || 0) + (parseInt(e.now_playing, 10) ? 0 : 3600)),
                    title: title || 'Без названия',
                    desc: desc
                };
            }).filter(function (p) { return p.start > 0; });
            list.sort(function (a, b) { return a.start - b.start; });
            cb(null, list);
        });
    }

    // =========================================================================
    // АРХИВ (CATCHUP)
    // =========================================================================
    function templateReplace(url, vars) {
        var out = url;
        for (var key in vars) {
            if (!Object.prototype.hasOwnProperty.call(vars, key)) continue;
            var value = String(vars[key]);
            out = out.split('${' + key + '}').join(encodeURIComponent(value));
            out = out.split('{' + key + '}').join(encodeURIComponent(value));
        }
        return out;
    }

    function formatParts(ts) {
        var d = new Date(ts * 1000);
        return {
            Y: d.getFullYear(),
            yyyy: d.getFullYear(),
            m: pad2(d.getMonth() + 1),
            MM: pad2(d.getMonth() + 1),
            d: pad2(d.getDate()),
            dd: pad2(d.getDate()),
            H: pad2(d.getHours()),
            HH: pad2(d.getHours()),
            M: pad2(d.getMinutes()),
            mm: pad2(d.getMinutes()),
            S: pad2(d.getSeconds())
        };
    }

    function catchupUrl(source, prog, type) {
        if (!prog) return source;

        var vars = {
            start: prog.start,
            utc: prog.start,
            end: prog.stop,
            utcend: prog.stop,
            offset: nowSec() - prog.start,
            duration: prog.stop - prog.start,
            durationfs: prog.stop > nowSec() ? 'now' : (prog.stop - prog.start),
            lutc: nowSec(),
            timestamp: nowSec()
        };

        var parts = formatParts(prog.start);
        for (var k in parts) if (Object.prototype.hasOwnProperty.call(parts, k)) vars[k] = parts[k];

        // шаблон вроде ${(b)yyyy-MM-dd:HH-mm}
        var m;
        var re = /\$\{\(([a-z])\)([^}]+)\}/i;
        while ((m = re.exec(source))) {
            var fmt = m[2];
            var formatted = String(fmt);
            for (var key in parts) {
                if (!Object.prototype.hasOwnProperty.call(parts, key)) continue;
                formatted = formatted.split(key).join(parts[key]);
            }
            source = source.replace(m[0], formatted);
        }

        // шаблон вроде ${(d)M} — минуты длительности
        source = source.replace(/\$\{\(d\)([^}]+)\}/g, function (all, fmt) {
            var duration = prog.stop - prog.start;
            return String(fmt)
                .split('M').join(Math.floor(duration / 60))
                .split('h').join(Math.floor(duration / 3600))
                .split('m').join(pad2(Math.floor(duration / 60) % 60))
                .split('S').join(duration);
        });

        return templateReplace(source, vars);
    }

    function buildCatchupUrl(chan, prog) {
        var src = chan.sources[chosenSource(chan)];
        if (!src) return '';

        var type = String((src.catchup && src.catchup.type) || '').toLowerCase();
        var template = (src.catchup && src.catchup.source) || '';

        if (!type) {
            if (template && /^https?:\/\//i.test(template)) type = 'default';
            else if (template) type = 'append';
            else if (src.url.indexOf('${') >= 0) type = 'default';
            else type = 'shift';
        }

        if (type === 'append') {
            var append = template || '?utc=${utc}&lutc=${lutc}';
            return catchupUrl(src.url + append, prog, type);
        }

        if (type === 'shift') {
            return catchupUrl(src.url + (src.url.indexOf('?') >= 0 ? '&' : '?') + 'utc=${utc}&lutc=${lutc}', prog, type);
        }

        if (type === 'default') {
            var base = template || src.url;
            if (!/^https?:\/\//i.test(base)) base = src.url + base;
            return catchupUrl(base, prog, type);
        }

        if (type === 'xc' || type === 'xtream') {
            var m2 = /^(https?:\/\/[^/]+)\/(?:live\/)?([^/]+)\/([^/]+)\/([^/.]+)(\.m3u8?)?/.exec(src.url);
            if (m2) {
                var p = formatParts(prog.start);
                return m2[1] + '/timeshift/' + m2[2] + '/' + m2[3] + '/' + (prog.stop - prog.start)
                    + '/' + p.yyyy + '-' + p.m + '-' + p.d + ':' + p.H + '-' + p.M + '/' + m2[4] + (m2[5] || '.ts');
            }
        }

        if (/^flussonic|^fs/.test(type)) {
            return catchupUrl(src.url
                .replace(/\/(video\d*|mono\d*)\.(m3u8|ts)(\?|$)/, '/$1-${utc}-${durationfs}.$2$3')
                .replace(/\/(index|playlist)\.(m3u8|ts)(\?|$)/, '/archive-${utc}-${durationfs}.$2$3')
                .replace(/\/mpegts(\?|$)/, '/timeshift_abs-${utc}.ts$1')
                .replace(/\/live(\?|$)/, '/${utc}.ts$1'), prog, type);
        }

        return catchupUrl(template || src.url, prog, type);
    }

    function archiveDays(chan) {
        var src = chan.sources[chosenSource(chan)];
        if (!src || !src.catchup) return 0;
        var days = parseInt(src.catchup.days, 10) || 0;
        if (!days && (src.catchup.type || src.catchup.source)) days = 1;
        return Math.max(0, Math.min(14, days));
    }

    // =========================================================================
    // ВОСПРОИЗВЕДЕНИЕ
    // =========================================================================
    function playItem(item) {
        try {
            if (Lampa.Player) {
                logDebug('Запуск плеера', { title: item && item.title, tv: true });
                if (typeof Lampa.Player.runas === 'function') {
                    try { Lampa.Player.runas(field('player_iptv', 'mpv')); } catch (e) {}
                }
                Lampa.Player.play(item);
            } else {
                logError('Lampa.Player недоступен');
                noty('Плеер недоступен');
            }
        } catch (e2) {
            logError('Не удалось запустить канал', { error: e2.message });
            noty('Не удалось запустить канал');
        }
    }

    function playChannel(ctx, chan, prog) {
        var idx = chosenSource(chan);
        var src = chan.sources[idx];
        if (!src) {
            logWarn('У канала нет источника', { channel: chan.name });
            return noty('Нет источника');
        }

        var url = prog ? buildCatchupUrl(chan, prog) : src.url;

        if (!url) {
            logWarn('Архив недоступен для канала', { channel: chan.name });
            noty('Для этого канала архив не поддерживается');
            return;
        }

        logInfo('Воспроизведение канала', {
            channel: chan.name,
            group: chan.group,
            source: src.playlist || idx,
            host: safeHost(url),
            archive: prog ? fmtTime(prog.start) : null
        });

        var title = chan.name + (prog ? ' · ' + fmtTime(prog.start) : '');

        var playlist = (ctx.playlist || []).map(function (c) {
            var s = c.sources[chosenSource(c)];
            return { title: c.name, url: s ? s.url : '', tv: true };
        }).filter(function (i) { return !!i.url; });

        try {
            if (Lampa.Player && typeof Lampa.Player.playlist === 'function') Lampa.Player.playlist(playlist);
        } catch (e) {}

        playItem({ title: title, url: url, tv: true });

        try { Lampa.Storage.set('iptv_last_played', chan.key); } catch (e2) {}
    }

    // =========================================================================
    // ВНЕШНИЙ ВИД
    // =========================================================================
    var ACCENTS = {
        auto:  { name: '🎨 Как в Lampa', color: '' },
        white: { name: '⚪ Белый', color: '#ffffff' },
        mint:  { name: '🟢 Мятный', color: '#4ee1a0' },
        sky:   { name: '🔵 Голубой', color: '#4ea8ff' },
        violet:{ name: '🟣 Фиолетовый', color: '#a77bff' },
        amber: { name: '🟡 Янтарный', color: '#ffc24b' },
        coral: { name: '🔴 Коралловый', color: '#ff6b6b' }
    };

    var SIZES = {
        compact: { name: 'Плотно (много каналов)', value: 0.86 },
        normal:  { name: 'Обычно', value: 1 },
        large:   { name: 'Крупно (с дивана)', value: 1.16 }
    };

    function view() {
        var v = store(K.view, null) || {};
        return {
            size: v.size || 'normal',
            logos: v.logos !== false,
            epg: v.epg !== false,
            badge: v.badge !== false,
            accent: v.accent || 'auto',
            css: v.css || ''
        };
    }

    function applyAppearance() {
        var v = view();
        var size = (SIZES[v.size] || SIZES.normal).value;
        var accent = ACCENTS[v.accent] && ACCENTS[v.accent].color ? ACCENTS[v.accent].color : '#ffffff';

        var root = document.documentElement;
        if (root && root.style) {
            root.style.setProperty('--iptv-size', String(size));
            root.style.setProperty('--iptv-accent', accent);
        }

        var body = document.body;
        if (!body) return;

        var cls = (body.className || '').split(/\s+/).filter(function (c) {
            return c && c.indexOf('iptv-') !== 0;
        });
        cls.push('iptv-on');
        if (!v.logos) cls.push('iptv-no-logos');
        if (!v.epg) cls.push('iptv-no-epg');
        if (!v.badge) cls.push('iptv-no-badge');
        body.className = cls.join(' ');

        setUserCss(v.css);
    }

    function setUserCss(css) {
        var el = document.getElementById(USER_CSS_ID);
        if (!css) {
            if (el && el.parentNode) el.parentNode.removeChild(el);
            return;
        }
        if (!el) {
            el = document.createElement('style');
            el.id = USER_CSS_ID;
            (document.head || document.documentElement).appendChild(el);
        }
        el.textContent = '/* свои стили IPTV */\n' + css;
    }

    function baseCSS() {
        return [
            '.iptv-screen{display:flex;flex-direction:column;height:100%;width:100%;box-sizing:border-box;padding:1.2em 1.4em 1em;overflow:hidden}',
            '.iptv-head{display:flex;align-items:baseline;gap:1em;flex-wrap:wrap;margin-bottom:0.8em}',
            '.iptv-title{font-size:1.5em;font-weight:600}',
            '.iptv-status{font-size:0.8em;opacity:0.55}',
            '.iptv-hint{font-size:0.78em;opacity:0.45;margin-left:auto}',
            '.iptv-body{display:flex;flex:1;min-height:0;gap:1em}',
            '.iptv-cats{width:22%;min-width:11em;overflow-y:auto;overflow-x:hidden;padding-right:0.4em;box-sizing:border-box}',
            '.iptv-cat{display:flex;align-items:center;gap:0.5em;padding:0.55em 0.7em;border-radius:0.7em;margin-bottom:0.3em;',
            '  font-size:0.92em;border:0.14em solid transparent;transition:background 0.15s ease,border-color 0.15s ease;cursor:pointer}',
            '.iptv-cat.focus{background:rgba(255,255,255,0.14);border-color:var(--iptv-accent)}',
            '.iptv-cat--active{font-weight:600}',
            '.iptv-cat__count{margin-left:auto;font-size:0.78em;opacity:0.5}',
            '.iptv-main{flex:1;min-width:0;display:flex;flex-direction:column}',
            '.iptv-grid{display:flex;flex-wrap:wrap;align-content:flex-start;overflow-y:auto;padding:0.2em}',
            '.iptv-ch{position:relative;display:flex;align-items:center;gap:0.6em;box-sizing:border-box;cursor:pointer;',
            '  width:calc(25% - 0.6em);margin:0.3em;padding:0.5em 0.6em;border-radius:0.8em;background:rgba(255,255,255,0.06);',
            '  border:0.14em solid transparent;font-size:calc(0.9em * var(--iptv-size));transition:background 0.15s ease,transform 0.15s ease,border-color 0.15s ease}',
            '.iptv-ch.focus{background:rgba(255,255,255,0.16);border-color:var(--iptv-accent);transform:scale(1.03)}',
            '.iptv-ch__logo{width:2.4em;height:2.4em;flex:0 0 auto;border-radius:0.5em;object-fit:contain;background:rgba(255,255,255,0.08)}',
            '.iptv-ch__logo--letter{display:flex;align-items:center;justify-content:center;font-weight:700;font-size:0.9em;opacity:0.8}',
            '.iptv-ch__body{min-width:0;flex:1}',
            '.iptv-ch__name{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:0.95em}',
            '.iptv-ch__name sup{font-size:0.62em;padding:0.05em 0.3em;margin-left:0.35em;border-radius:0.5em;',
            '  background:rgba(255,255,255,0.18);vertical-align:super}',
            '.iptv-ch__now{font-size:0.72em;opacity:0.55;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
            '.iptv-ch__arch{position:absolute;top:0.35em;right:0.45em;font-size:0.66em;opacity:0.6}',
            '.iptv-ch--dead{opacity:0.35}',
            'body.iptv-no-logos .iptv-ch__logo{display:none}',
            'body.iptv-no-epg .iptv-ch__now{display:none}',
            'body.iptv-no-badge .iptv-ch__name sup{display:none}',
            '.iptv-more{width:100%;padding:0.9em;text-align:center;opacity:0.7;border-radius:0.8em;margin:0.4em}',
            '.iptv-more.focus{background:rgba(255,255,255,0.12);opacity:1}',
            '.iptv-empty{padding:2em;opacity:0.6;font-size:0.95em}',
            /* адаптив */
            '@media (max-width:1100px){.iptv-ch{width:calc(33.33% - 0.6em)}.iptv-cats{width:26%}}',
            '@media (max-width:800px){',
            '  .iptv-screen{padding:0.8em}',
            '  .iptv-body{flex-direction:column}',
            '  .iptv-cats{width:100%;display:flex;gap:0.4em;overflow-x:auto;overflow-y:hidden;padding-bottom:0.4em}',
            '  .iptv-cat{flex:0 0 auto;margin-bottom:0;white-space:nowrap}',
            '  .iptv-cat__count{display:none}',
            '  .iptv-ch{width:calc(50% - 0.6em)}',
            '  .iptv-hint{display:none}',
            '}',
            '@media (prefers-reduced-motion:reduce){.iptv-ch{transition:none}}'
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
    // СВОЙ НАВИГАТОР (индексный, предсказуемый на любой сетке)
    // =========================================================================
    function IndexNav(items, cols) {
        this.items = items || [];
        this.cols = cols || 1;
        this.index = -1;
    }

    IndexNav.prototype.count = function () { return this.items.length; };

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

        try { el.dispatchEvent(new Event('hover:focus', { bubbles: true })); } catch (e) {}

        if (!silent) this.scrollIntoView(el);

        return i;
    };

    IndexNav.prototype.scrollIntoView = function (el) {
        try {
            if (typeof el.scrollIntoView === 'function') el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        } catch (e) {
            try { el.scrollIntoView(false); } catch (e2) {}
        }
    };

    IndexNav.prototype.move = function (dir) {
        var n = this.items.length;
        if (!n) return -1;

        var i = this.index < 0 ? 0 : this.index;
        var cols = Math.max(1, this.cols | 0);
        var next = i;

        if (dir === 'left') {
            if (i % cols === 0) return -1; // граница — отдаём наружу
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
    // ЭКРАН СПИСКА КАНАЛОВ
    // =========================================================================
    function IptvListComponent(object) {
        var _this = this;
        var html = document.createElement('div');
        var catsBox = document.createElement('div');
        var grid = document.createElement('div');
        var headStatus = document.createElement('div');
        var model = [];          // [{name, channels}]
        var view_ = view();
        var catNav = new IndexNav([], 1);
        var chNav = new IndexNav([], 4);
        var zone = 'cats';
        var pageSize = 120;
        var shown = pageSize;
        var activeGroup = 0;
        var epgById = null;
        var checkAbort = null;

        function setStatus(text) {
            headStatus.textContent = text || '';
        }

        function visibleChannels() {
            // 0 — «Все каналы», 1..N — конкретная категория
            if (activeGroup === 0) {
                var all = [];
                for (var i = 0; i < model.length; i++) all = all.concat(model[i].channels);
                return all;
            }

            var g = model[activeGroup - 1];
            return g ? g.channels : [];
        }

        // ---- построение интерфейса ------------------------------------------
        function buildCats() {
            catsBox.innerHTML = '';
            var items = [];

            // «Все каналы»
            var all = document.createElement('div');
            all.className = 'iptv-cat' + (activeGroup === 0 ? ' iptv-cat--active' : '');
            all.innerHTML = '<span>📺 Все каналы</span><span class="iptv-cat__count">' + channelCount(model) + '</span>';
            all.addEventListener('hover:enter', function () { selectGroup(0); });
            all.addEventListener('click', function () { selectGroup(0); });
            catsBox.appendChild(all);
            items.push(all);

            for (var i = 0; i < model.length; i++) {
                (function (gi) {
                    var el = document.createElement('div');
                    el.className = 'iptv-cat' + (activeGroup === gi + 1 ? ' iptv-cat--active' : '');
                    el.innerHTML = '<span>' + esc(model[gi].name) + '</span>'
                        + '<span class="iptv-cat__count">' + model[gi].channels.length + '</span>';
                    el.addEventListener('hover:enter', function () { selectGroup(gi + 1); });
                    el.addEventListener('click', function () { selectGroup(gi + 1); });
                    catsBox.appendChild(el);
                    items.push(el);
                })(i);
            }

            catNav = new IndexNav(items, 1);
            if (catNav.items.length) catNav.focus(Math.min(Math.max(activeGroup, 0), catNav.items.length - 1), true);
        }

        function selectGroup(index) {
            logDebug('Выбрана категория', { index: index, name: index === 0 ? 'Все каналы' : (model[index - 1] && model[index - 1].name) });
            activeGroup = index;
            shown = pageSize;

            for (var i = 0; i < catsBox.children.length; i++) {
                catsBox.children[i].className = 'iptv-cat' + (i === index ? ' iptv-cat--active' : '');
            }

            buildChannels();
            toChannels();
        }

        function fillCard(el, chan) {
            el.innerHTML = '';

            var logo = null;
            if (view_.logos && chan.logo) {
                logo = document.createElement('img');
                logo.className = 'iptv-ch__logo';
                logo.loading = 'lazy';
                logo.src = chan.logo;
                logo.addEventListener('error', function () {
                    if (logo && logo.parentNode) {
                        var l = document.createElement('div');
                        l.className = 'iptv-ch__logo iptv-ch__logo--letter';
                        l.textContent = (chan.name || '?').charAt(0).toUpperCase();
                        logo.parentNode.replaceChild(l, logo);
                        logo = null;
                    }
                });
            } else {
                logo = document.createElement('div');
                logo.className = 'iptv-ch__logo iptv-ch__logo--letter';
                logo.textContent = (chan.name || '?').charAt(0).toUpperCase();
            }
            el.appendChild(logo);

            var body = document.createElement('div');
            body.className = 'iptv-ch__body';

            var nameEl = document.createElement('div');
            nameEl.className = 'iptv-ch__name';
            nameEl.innerHTML = esc(chan.name);
            if (chan.sources.length > 1) {
                var sup = document.createElement('sup');
                sup.textContent = String(chan.sources.length);
                sup.title = 'Источников: ' + chan.sources.length + '. Удерживайте OK — выбор';
                nameEl.appendChild(sup);
            }
            body.appendChild(nameEl);

            var nowEl = document.createElement('div');
            nowEl.className = 'iptv-ch__now';
            nowEl.textContent = chan.nowText || (chan.epgId ? '…' : '');
            body.appendChild(nowEl);

            el.appendChild(body);

            if (archiveDays(chan) > 0) {
                var arch = document.createElement('div');
                arch.className = 'iptv-ch__arch';
                arch.textContent = '⏱' + archiveDays(chan) + 'д';
                arch.title = 'Доступен архив: ' + archiveDays(chan) + ' дн.';
                el.appendChild(arch);
            }

            if (chan.allDead) el.className = el.className + ' iptv-ch--dead';
        }

        function buildChannels() {
            grid.innerHTML = '';
            var list = visibleChannels();
            var slice = list.slice(0, shown);
            var items = [];

            if (!slice.length) {
                var empty = document.createElement('div');
                empty.className = 'iptv-empty';
                empty.textContent = 'Здесь пока нет каналов';
                grid.appendChild(empty);
            }

            for (var i = 0; i < slice.length; i++) {
                (function (chan, index) {
                    var el = document.createElement('div');
                    el.className = 'iptv-ch';
                    el.setAttribute('data-index', String(index));
                    fillCard(el, chan);

                    el.addEventListener('click', function () { onEnter(chan); });
                    el.addEventListener('contextmenu', function (ev) {
                        if (ev && ev.preventDefault) ev.preventDefault();
                        onLong(chan);
                    });
                    el.addEventListener('hover:enter', function () { onEnter(chan); });
                    el.addEventListener('hover:long', function () { onLong(chan); });

                    grid.appendChild(el);
                    items.push(el);
                })(slice[i], i);
            }

            if (list.length > shown) {
                var more = document.createElement('div');
                more.className = 'iptv-more';
                more.textContent = 'Показать ещё ' + Math.min(pageSize, list.length - shown) + ' из ' + (list.length - shown);
                more.addEventListener('click', function () { shown += pageSize; buildChannels(); });
                more.addEventListener('hover:enter', function () { shown += pageSize; buildChannels(); });
                grid.appendChild(more);
                items.push(more);
            }

            chNav = new IndexNav(items, columns());
            if (chNav.items.length) chNav.focus(0, true);
        }

        function columns() {
            try {
                if (Lampa.Platform && Lampa.Platform.screen) {
                    if (Lampa.Platform.screen('mobile')) return 2;
                    if (Lampa.Platform.screen('tablet')) return 3;
                }
            } catch (e) {}
            return 4;
        }

        // ---- действия --------------------------------------------------------
        function onEnter(chan) {
            if (!chan) return;
            playChannel({ playlist: visibleChannels() }, chan, null);
        }

        function onLong(chan) {
            if (!chan) return;

            logInfo('Открыто меню канала', { channel: chan.name, sources: chan.sources.length, archive: archiveDays(chan) });

            var items = [];
            var current = chosenSource(chan);

            for (var i = 0; i < chan.sources.length; i++) {
                (function (idx) {
                    var s = chan.sources[idx];
                    items.push({
                        title: (idx === current ? '✓ ' : '') + (s.title || chan.name) + (s.dead ? ' · не отвечает' : ''),
                        descr: s.name || s.url,
                        sourceIndex: idx
                    });
                })(i);
            }

            var days = archiveDays(chan);
            var progs = (epgById && chan.epgId && epgById[chan.epgId]) ? epgById[chan.epgId] : null;

            if (days > 0 && progs) {
                var nowT = nowSec();
                for (var p = progs.length - 1; p >= 0 && items.length < 30; p--) {
                    var prog = progs[p];
                    if (prog.stop > nowT) continue;
                    items.push({
                        title: '⏱ ' + fmtTime(prog.start) + ' · ' + prog.title,
                        descr: 'Архив: ' + chan.name,
                        prog: prog
                    });
                }
            }

            if (items.length === 1) {
                logDebug('У канала один источник и нет архива', { channel: chan.name });
                return noty('У канала один источник');
            }

            try {
                var backCtrl = Lampa.Controller.enabled() && Lampa.Controller.enabled().name;
                Lampa.Select.show({
                    title: chan.name + ' — источники',
                    items: items,
                    onSelect: function (item) {
                        if (item.prog) {
                            logInfo('Выбран архив', { channel: chan.name, at: fmtTime(item.prog.start), title: item.prog.title });
                            playChannel({ playlist: visibleChannels() }, chan, item.prog);
                        } else {
                            logInfo('Выбран источник', { channel: chan.name, index: item.sourceIndex, title: chan.sources[item.sourceIndex].title });
                            rememberSource(chan, item.sourceIndex);
                            noty('Источник: ' + (chan.sources[item.sourceIndex].title || ''));
                            playChannel({ playlist: visibleChannels() }, chan, null);
                        }
                        try { Lampa.Controller.toggle(backCtrl || SCREEN); } catch (e) {}
                    },
                    onBack: function () {
                        try { Lampa.Controller.toggle(backCtrl || SCREEN); } catch (e) {}
                    }
                });
            } catch (e2) {
                logError('Не удалось открыть выбор источника', { channel: chan.name, error: e2.message });
                noty('Не удалось открыть выбор источника');
            }
        }

        // ---- зоны навигации --------------------------------------------------
        function toChannels() {
            zone = 'channels';
            if (chNav.items.length) chNav.focus(chNav.index < 0 ? 0 : chNav.index, true);
            else toCats();
        }

        function toCats() {
            zone = 'cats';
            if (catNav.items.length) catNav.focus(catNav.index < 0 ? 0 : catNav.index, true);
        }

        function controller() {
            return {
                toggle: function () { if (zone === 'cats') catNav.focus(catNav.index < 0 ? 0 : catNav.index, true); else chNav.focus(chNav.index < 0 ? 0 : chNav.index, true); },
                update: function () {},
                up: function () {
                    if (zone === 'cats') { if (catNav.move('up') < 0) return; }
                    else if (chNav.move('up') < 0) return;
                },
                down: function () {
                    if (zone === 'cats') { if (catNav.move('down') < 0) return; }
                    else if (chNav.move('down') < 0) {
                        // последний ряд — уходим на «Показать ещё», если есть
                        var last = chNav.items.length - 1;
                        if (chNav.index !== last) chNav.focus(last);
                    }
                },
                left: function () {
                    if (zone === 'channels') {
                        if (chNav.move('left') < 0) toCats();
                    } else {
                        try { Lampa.Controller.toggle('menu'); } catch (e) {}
                    }
                },
                right: function () {
                    if (zone === 'cats') toChannels();
                    else chNav.move('right');
                },
                enter: function () {
                    var el = zone === 'cats' ? catNav.current() : chNav.current();
                    if (el) el.click();
                },
                long: function () {
                    if (zone !== 'channels') return;
                    var el = chNav.current();
                    if (!el) return;
                    var idx = chNav.index;
                    var chan = visibleChannels().slice(0, shown)[idx];
                    if (chan) onLong(chan);
                },
                back: function () {
                    if (zone === 'channels' && activeGroup !== 0) { selectGroup(0); toCats(); return; }
                    if (zone === 'channels') { toCats(); return; }
                    Lampa.Activity.backward();
                }
            };
        }

        // ---- загрузка --------------------------------------------------------
        function startCats() {
            activeGroup = 0;
            buildCats();
            buildChannels();
            toCats();
        }

        function applyCheckResults() {
            var hideDead = readFlag('iptv_hide_dead', true);
            var deadList = [];
            var aliveList = [];

            // запоминаем состояние каждого источника (мёртвые — в конец списка источников)
            var deadMap = store(K.dead, {}) || {};
            var nowTs = nowSec();
            var dirty = false;

            for (var mi = 0; mi < model.length; mi++) {
                for (var mj = 0; mj < model[mi].channels.length; mj++) {
                    var srcs = model[mi].channels[mj].sources;
                    for (var sk = 0; sk < srcs.length; sk++) {
                        if (srcs[sk].dead && !deadMap[srcs[sk].url]) {
                            deadMap[srcs[sk].url] = nowTs;
                            dirty = true;
                        } else if (!srcs[sk].dead && deadMap[srcs[sk].url]) {
                            delete deadMap[srcs[sk].url];
                            dirty = true;
                        }
                    }
                }
            }

            if (dirty) save(K.dead, deadMap);

            for (var i = 0; i < model.length; i++) {
                var list = model[i].channels;
                var kept = [];
                for (var j = 0; j < list.length; j++) {
                    var chan = list[j];
                    var alive = chan.sources.filter(function (s) { return !s.dead; });
                    if (!alive.length) {
                        deadList.push(chan);
                        if (!hideDead) kept.push(chan);
                    } else {
                        aliveList.push(chan);
                        kept.push(chan);
                    }
                }
                model[i].channels = kept;
            }

            // защита: если «мертвым» оказалось почти всё — это блокировка проверки, возвращаем как было
            if (deadList.length && deadList.length > aliveList.length * 4) {
                noty('Проверка каналов заблокирована (CORS). Каналы оставлены в списке');
                return false;
            }

            if (deadList.length && hideDead) {
                noty('Скрыто нерабочих каналов: ' + deadList.length);

                var now = nowSec();
                var map = store(K.dead, {}) || {};
                for (var d = 0; d < deadList.length; d++) {
                    for (var s = 0; s < deadList[d].sources.length; s++) map[deadList[d].sources[s].url] = now;
                }
                save(K.dead, map);
                return true;
            }

            return false;
        }

        function runCheck() {
            if (!readFlag('iptv_check_channels', true)) return;

            var all = [];
            for (var i = 0; i < model.length; i++) {
                for (var j = 0; j < model[i].channels.length; j++) {
                    var ch = model[i].channels[j];
                    for (var s = 0; s < ch.sources.length; s++) {
                        if (!ch.sources[s].dead) all.push(ch.sources[s]);
                    }
                }
            }

            if (!all.length) return;

            // не проверяем всё сразу — только первые 400 источников, остальное по требованию
            all = all.slice(0, 400);

            logInfo('Старт проверки каналов', { checked: all.length });
            setStatus('Проверка каналов: 0 / ' + all.length);
            checkAbort = checkChannels(all, function (done, total) {
                setStatus('Проверка каналов: ' + done + ' / ' + total);
            }, function () {
                setStatus('');
                var changed = applyCheckResults();
                if (changed) {
                    buildCats();
                    buildChannels();
                    toCats();
                }
            });
        }

        function loadEpg() {
            if (!readFlag('iptv_show_epg', true)) return;

            loadXmltv(function (err, byId) {
                if (err || !byId) {
                    logDebug('EPG недоступно, показываем только OTT-программу');
                    return;
                }
                epgById = byId;
                updateEpgLabels();
            });
        }

        var ottEpgCache = {};

        function updateOttEpg(list) {
            var limit = 0;

            for (var i = 0; i < list.length && i < 24; i++) {
                (function (chan) {
                    if (!chan.ottId) return;

                    if (ottEpgCache[chan.ottId] !== undefined) {
                        if (ottEpgCache[chan.ottId]) chan.nowText = ottEpgCache[chan.ottId];
                        return;
                    }

                    if (limit++ > 8) return;

                    ottEpg(chan.ottId, function (err, progs) {
                        if (err || !progs || !progs.length) return;
                        var prog = programmeNow(progs);
                        if (!prog) return;
                        chan.nowText = fmtTime(prog.start) + ' ' + prog.title;
                        ottEpgCache[chan.ottId] = chan.nowText;
                        var cards = grid.querySelectorAll('.iptv-ch');
                        for (var c = 0; c < cards.length; c++) {
                            var el = cards[c];
                            var idx = Number(el.getAttribute('data-index'));
                            if (idx !== i) continue;
                            var nowEl = el.querySelector('.iptv-ch__now');
                            if (nowEl) nowEl.textContent = chan.nowText;
                        }
                    });
                })(list[i]);
            }
        }

        function updateEpgLabels() {
            if (!epgById) { updateOttEpg(visibleChannels().slice(0, shown)); return; }
            var cards = grid.querySelectorAll('.iptv-ch');
            var list = visibleChannels().slice(0, shown);

            for (var i = 0; i < cards.length && i < list.length; i++) {
                var chan = list[i];
                var nowEl = cards[i].querySelector('.iptv-ch__now');
                if (!nowEl) continue;

                var progs = chan.epgId ? epgById[chan.epgId] : null;
                var prog = programmeNow(progs);
                var next = programmeNext(progs);

                if (prog) {
                    chan.nowText = fmtTime(prog.start) + ' ' + prog.title;
                } else if (next) {
                    chan.nowText = 'Далее: ' + fmtTime(next.start) + ' ' + next.title;
                } else {
                    chan.nowText = '';
                }
                nowEl.textContent = chan.nowText;
            }
        }

        // ---- жизненный цикл компонента --------------------------------------
        this.create = function () {
            logInfo('Открыт экран IPTV');
            injectStyles();

            html.className = 'iptv-screen';

            var head = document.createElement('div');
            head.className = 'iptv-head';

            var title = document.createElement('div');
            title.className = 'iptv-title';
            title.textContent = 'IPTV';

            headStatus.className = 'iptv-status';

            var hint = document.createElement('div');
            hint.className = 'iptv-hint';
            hint.textContent = 'OK — смотреть · удерживайте OK — источники и архив';

            head.appendChild(title);
            head.appendChild(headStatus);
            head.appendChild(hint);

            var body = document.createElement('div');
            body.className = 'iptv-body';

            catsBox.className = 'iptv-cats';
            grid.className = 'iptv-main iptv-grid';

            body.appendChild(catsBox);
            body.appendChild(grid);

            html.appendChild(head);
            html.appendChild(body);

            setStatus('Загрузка плейлистов…');

            loadChannels(function (channels, failed) {
                if (failed && failed.length) noty('Не загрузились: ' + failed.join(', '));

                if (!channels.length) {
                    logWarn('Каналы не загрузились — экран пуст', { failed: failed });
                    setStatus('Нет каналов');
                    grid.innerHTML = '';
                    var empty = document.createElement('div');
                    empty.className = 'iptv-empty';
                    empty.innerHTML = 'Плейлисты не загрузились. Проверьте интернет или добавьте свой плейлист:<br>'
                        + 'Настройки → IPTV → Плейлисты.';
                    grid.appendChild(empty);
                    _this.activity.loader(false);
                    _this.activity.toggle();
                    return;
                }

                model = buildModel(channels, { merge: readFlag('iptv_merge_dupes', true) });

                logInfo('Модель каналов собрана', {
                    channels: channelCount(model),
                    categories: model.length,
                    sources: channels.length
                });

                setStatus('Каналов: ' + channelCount(model) + ' · категорий: ' + model.length + ' · источников: ' + channels.length);

                startCats();
                runCheck();
                loadEpg();

                _this.activity.loader(false);
                _this.activity.toggle();
            });
        };

        this.start = function () {
            applyAppearance();
            view_ = view();

            Lampa.Controller.add(SCREEN, controller());
            Lampa.Controller.toggle(SCREEN);
        };

        this.pause = function () {};
        this.stop = function () {
            if (checkAbort) { try { checkAbort(); } catch (e) {} checkAbort = null; }
        };
        this.render = function (js) { return js ? html : (window.$ ? $(html) : html); };
        this.destroy = function () {
            logDebug('Экран IPTV закрыт');
            if (checkAbort) { try { checkAbort(); } catch (e) {} checkAbort = null; }
            if (html.parentNode) html.parentNode.removeChild(html);
        };

        // для отладки/тестов
        _this.model = function () { return model; };
        _this.channels = function () { return visibleChannels(); };
    }

    // =========================================================================
    // УПРАВЛЕНИЕ ПЛЕЙЛИСТАМИ
    // =========================================================================
    function addPlaylist(name, url, cb) {
        if (!url || !/^https?:\/\//i.test(url)) {
            logWarn('Попытка добавить плейлист без ссылки', { name: name });
            noty('Нужна ссылка на плейлист (http…)');
            if (cb) cb(false);
            return false;
        }

        var list = ensureBuiltin();
        for (var i = 0; i < list.length; i++) {
            if (list[i].url === url) {
                logWarn('Плейлист уже есть в списке', { name: name });
                noty('Такой плейлист уже добавлен');
                if (cb) cb(false);
                return false;
            }
        }

        list.push({
            id: 'u_' + Date.now(),
            name: name || 'Мой плейлист',
            url: url,
            enabled: true
        });
        setPlaylists(list);
        logInfo('Плейлист добавлен', { name: name, host: safeHost(url), total: list.length });
        noty('Плейлист добавлен');
        if (cb) cb(true);
        return true;
    }

    function playlistMenu() {
        var list = ensureBuiltin();
        logInfo('Открыто меню плейлистов', { count: list.length });

        if (!list.length) {
            noty('Плейлистов нет — добавьте ссылку');
            addByUrl();
            return;
        }

        var items = [];
        for (var i = 0; i < list.length; i++) {
            (function (pl) {
                items.push({
                    title: (pl.enabled !== false ? '✓ ' : '✕ ') + pl.name,
                    descr: pl.url || 'демонстрационный набор',
                    playlistId: pl.id
                });
            })(list[i]);
        }

        items.push({ title: '➕ Добавить по ссылке', action: 'add' });
        items.push({ title: '📲 Добавить с телефона', action: 'phone' });
        items.push({ title: '🗑 Удалить все свои', action: 'clear' });

        var backCtrl = 'settings_component';
        try { backCtrl = Lampa.Controller.enabled().name || backCtrl; } catch (e) {}

        Lampa.Select.show({
            title: 'Плейлисты',
            items: items,
            onSelect: function (item) {
                if (item.action === 'add') return addByUrl();
                if (item.action === 'phone') return addFromPhone();
                if (item.action === 'clear') {
                    logWarn('Удалены все свои плейлисты');
                    setPlaylists(defaultPlaylists());
                    noty('Свои плейлисты удалены');
                    return;
                }

                var current = ensureBuiltin();
                for (var i = 0; i < current.length; i++) {
                    if (current[i].id === item.playlistId) {
                        current[i].enabled = current[i].enabled === false;
                        logInfo('Плейлист ' + (current[i].enabled ? 'включён' : 'отключён') + ': ' + current[i].name,
                            { host: safeHost(current[i].url) });
                        noty(current[i].enabled ? 'Включён: ' + current[i].name : 'Отключён: ' + current[i].name);
                        break;
                    }
                }
                setPlaylists(current);
                try { Lampa.Controller.toggle(backCtrl); } catch (e) {}
            },
            onBack: function () {
                try { Lampa.Controller.toggle(backCtrl); } catch (e) {}
            }
        });
    }

    function addByUrl() {
        try {
            Lampa.Input.edit({
                title: 'Ссылка на плейлист',
                value: '',
                free: true,
                nosave: true
            }, function (value) {
                if (!value) return;
                addPlaylist('Мой плейлист', String(value).trim());
            });
        } catch (e) {
            noty('Ввод недоступен');
        }
    }

    function addFromPhone() {
        var url = store(K.phone, '');

        if (url) {
            if (addPlaylist('С телефона', String(url).trim())) save(K.phone, '');
            return;
        }

        var text = 'На телефоне откройте Lampa с тем же аккаунтом (синхронизация настроек включена), '
            + 'зайдите в Настройки → IPTV → «Плейлист с телефона» и вставьте ссылку. '
            + 'Она появится здесь через несколько секунд.';

        try {
            Lampa.Modal.open({
                title: 'Плейлист с телефона',
                html: '<div style="padding:1em 1.4em;line-height:1.5">' + esc(text) + '</div>',
                size: 'large',
                buttons: [
                    {
                        name: 'Проверить ещё раз',
                        onSelect: function () {
                            Lampa.Modal.close();
                            setTimeout(addFromPhone, 300);
                        }
                    },
                    {
                        name: 'Ввести ссылку здесь',
                        onSelect: function () {
                            Lampa.Modal.close();
                            addByUrl();
                        }
                    },
                    {
                        name: 'Закрыть',
                        onSelect: function () { Lampa.Modal.close(); }
                    }
                ]
            });
        } catch (e) {
            noty(text);
        }
    }

    function phoneModeInput() {
        try {
            Lampa.Input.edit({
                title: 'Ссылка на плейлист (отправится на телевизор)',
                value: '',
                free: true,
                nosave: true
            }, function (value) {
                if (!value) return;
                logInfo('Плейлист отправлен с телефона', { host: safeHost(value) });
                save(K.phone, String(value).trim(), true);
                noty('Ссылка отправлена на телевизор');
            });
        } catch (e) {
            noty('Ввод недоступен');
        }
    }

    // =========================================================================
    // НАСТРОЙКИ
    // =========================================================================
    function registerSettings() {
        Lampa.SettingsApi.addComponent({
            component: 'iptv',
            name: 'IPTV',
            icon: '<svg width="39" height="39" viewBox="0 0 39 39" fill="none" xmlns="http://www.w3.org/2000/svg">'
                + '<rect x="3" y="9" width="33" height="22" rx="4" stroke="white" stroke-width="3"/>'
                + '<path d="M13 5l7 5 7-5" stroke="white" stroke-width="3" stroke-linecap="round"/>'
                + '<circle cx="19.5" cy="20" r="4" fill="white"/>'
                + '</svg>',
            after: 'interface'
        });

        Lampa.SettingsApi.addParam({
            component: 'iptv',
            param: { name: 'iptv_open', type: 'button' },
            field: {
                name: 'Открыть IPTV',
                description: 'Список категорий и каналов'
            },
            onChange: function () { openIptv(); }
        });

        Lampa.SettingsApi.addParam({
            component: 'iptv',
            param: { name: 'iptv_playlists', type: 'button' },
            field: {
                name: 'Плейлисты',
                description: 'Включить встроенные, добавить свою ссылку или получить с телефона'
            },
            onChange: function () { playlistMenu(); }
        });

        Lampa.SettingsApi.addParam({
            component: 'iptv',
            param: { type: 'title' },
            field: { name: 'Каналы' }
        });

        Lampa.SettingsApi.addParam({
            component: 'iptv',
            param: { name: 'iptv_check_channels', type: 'trigger', 'default': true },
            field: {
                name: 'Проверять каналы при запуске',
                description: 'Проверяет отклик потоков и сразу убирает нерабочие'
            },
            onChange: function (value) {
                logInfo('Проверка каналов при запуске: ' + (value === true || value === 'true' ? 'вкл' : 'выкл'));
            }
        });

        Lampa.SettingsApi.addParam({
            component: 'iptv',
            param: { name: 'iptv_hide_dead', type: 'trigger', 'default': true },
            field: {
                name: 'Скрывать нерабочие каналы',
                description: 'Если проверка показала ошибку — канал не показывается'
            },
            onChange: function (value) {
                logInfo('Скрывать нерабочие каналы: ' + (value === true || value === 'true' ? 'вкл' : 'выкл'));
            }
        });

        Lampa.SettingsApi.addParam({
            component: 'iptv',
            param: { name: 'iptv_merge_dupes', type: 'trigger', 'default': true },
            field: {
                name: 'Склеивать одинаковые каналы',
                description: 'ТНТ HD и ТНТ станут одним каналом ТНТ с числом источников. Долгое OK — выбор источника'
            },
            onChange: function (value) {
                logInfo('Склейка одинаковых каналов: ' + (value === true || value === 'true' ? 'вкл' : 'выкл'));
            }
        });

        Lampa.SettingsApi.addParam({
            component: 'iptv',
            param: { type: 'title' },
            field: { name: 'Программа передач' }
        });

        Lampa.SettingsApi.addParam({
            component: 'iptv',
            param: { name: 'iptv_show_epg', type: 'trigger', 'default': true },
            field: {
                name: 'Показывать «сейчас в эфире»',
                description: 'Строка под названием канала'
            },
            onChange: function (value) {
                logInfo('Программа «сейчас в эфире»: ' + (value === true || value === 'true' ? 'вкл' : 'выкл'));
            }
        });

        Lampa.SettingsApi.addParam({
            component: 'iptv',
            param: { name: 'iptv_epg_url', type: 'input', values: '', placeholder: '', 'default': '' },
            field: {
                name: 'Ссылка на программу (XMLTV)',
                description: 'Необязательно: epg.xml или epg.xml.gz-адрес. Для OTT-провайдера не нужно'
            },
            onChange: function (value) {
                var url = String(value || '').trim();
                logInfo('Ссылка на EPG изменена', { host: url ? safeHost(url) : '(пусто)' });
                save(K.epgUrl, url);
                epgMemory = { at: 0, byId: {} };
            }
        });

        Lampa.SettingsApi.addParam({
            component: 'iptv',
            param: { type: 'title' },
            field: { name: 'OTT-провайдер (Xtream Codes) — программа и архив' }
        });

        Lampa.SettingsApi.addParam({
            component: 'iptv',
            param: { name: 'iptv_ott_server', type: 'input', values: '', placeholder: 'http://tv.example.com:8080', 'default': '' },
            field: { name: 'Адрес сервера', description: 'Например http://tv.example.com:8080' },
            onChange: saveOtt
        });

        Lampa.SettingsApi.addParam({
            component: 'iptv',
            param: { name: 'iptv_ott_user', type: 'input', values: '', placeholder: '', 'default': '' },
            field: { name: 'Логин' },
            onChange: saveOtt
        });

        Lampa.SettingsApi.addParam({
            component: 'iptv',
            param: { name: 'iptv_ott_pass', type: 'input', values: '', placeholder: '', 'default': '' },
            field: { name: 'Пароль' },
            onChange: saveOtt
        });

        Lampa.SettingsApi.addParam({
            component: 'iptv',
            param: { name: 'iptv_ott_test', type: 'button' },
            field: { name: 'Проверить подключение' },
            onChange: function () {
                ottApi('get_live_categories', {}, function (err, data) {
                    if (err || !data || !data.length) return noty('OTT: подключиться не удалось');
                    noty('OTT: подключено, категорий — ' + data.length);
                });
            }
        });

        Lampa.SettingsApi.addParam({
            component: 'iptv',
            param: { type: 'title' },
            field: { name: 'Обслуживание' }
        });

        Lampa.SettingsApi.addParam({
            component: 'iptv',
            param: { name: 'iptv_clear_dead', type: 'button' },
            field: {
                name: 'Забыть результаты проверки',
                description: 'Снова показать каналы, спрятанные после проверки'
            },
            onChange: function () {
                save(K.dead, {});
                save(K.checkCache, {});
                noty('Результаты проверки сброшены');
            }
        });

        // ---- внешний вид ----
        Lampa.SettingsApi.addComponent({
            component: 'iptv_view',
            name: 'IPTV: внешний вид',
            icon: '<svg width="39" height="39" viewBox="0 0 39 39" fill="none" xmlns="http://www.w3.org/2000/svg">'
                + '<circle cx="19.5" cy="19.5" r="15" stroke="white" stroke-width="3"/>'
                + '<path d="M19.5 12v8l6 3" stroke="white" stroke-width="3" stroke-linecap="round"/>'
                + '</svg>',
            after: 'iptv'
        });

        var sizeValues = {};
        for (var s in SIZES) if (Object.prototype.hasOwnProperty.call(SIZES, s)) sizeValues[s] = SIZES[s].name;

        Lampa.SettingsApi.addParam({
            component: 'iptv_view',
            param: {
                name: 'iptv_view_size',
                type: 'select',
                values: sizeValues,
                'default': 'normal'
            },
            field: {
                name: 'Размер карточек',
                description: '«Плотно» — больше каналов на экране, «Крупно» — лучше видно с дивана'
            },
            onChange: function (value) {
                var v = view(); v.size = value; save(K.view, v); applyAppearance();
            }
        });

        Lampa.SettingsApi.addParam({
            component: 'iptv_view',
            param: { name: 'iptv_view_logos', type: 'trigger', 'default': true },
            field: { name: 'Показывать логотипы каналов', description: 'Если логотипов нет — показывается первая буква' },
            onChange: function (value) {
                var v = view(); v.logos = value === true || value === 'true'; save(K.view, v); applyAppearance();
            }
        });

        Lampa.SettingsApi.addParam({
            component: 'iptv_view',
            param: { name: 'iptv_view_epg', type: 'trigger', 'default': true },
            field: { name: 'Показывать передачу сейчас', description: 'Строка с названием программы под каналом' },
            onChange: function (value) {
                var v = view(); v.epg = value === true || value === 'true'; save(K.view, v); applyAppearance();
            }
        });

        Lampa.SettingsApi.addParam({
            component: 'iptv_view',
            param: { name: 'iptv_view_badge', type: 'trigger', 'default': true },
            field: { name: 'Показывать число источников', description: 'Значок вроде «ТНТ ⁷» — сколько ссылок у канала' },
            onChange: function (value) {
                var v = view(); v.badge = value === true || value === 'true'; save(K.view, v); applyAppearance();
            }
        });

        var accentValues = {};
        for (var a in ACCENTS) if (Object.prototype.hasOwnProperty.call(ACCENTS, a)) accentValues[a] = ACCENTS[a].name;

        Lampa.SettingsApi.addParam({
            component: 'iptv_view',
            param: {
                name: 'iptv_view_accent',
                type: 'select',
                values: accentValues,
                'default': 'auto'
            },
            field: { name: 'Цвет выделения', description: 'Рамка выбранного канала и кнопок' },
            onChange: function (value) {
                var v = view(); v.accent = value; save(K.view, v); applyAppearance();
            }
        });

        Lampa.SettingsApi.addParam({
            component: 'iptv_view',
            param: { name: 'iptv_view_css', type: 'input', values: '', placeholder: '.iptv-ch{background:#123}', 'default': '' },
            field: {
                name: 'Свои стили (CSS)',
                description: 'Для опытных: любой CSS, например .iptv-ch{background:#123}'
            },
            onChange: function (value) {
                var v = view(); v.css = String(value || ''); save(K.view, v); setUserCss(v.css);
            }
        });

        Lampa.SettingsApi.addParam({
            component: 'iptv_view',
            param: { name: 'iptv_view_reset', type: 'button' },
            field: { name: 'Сбросить оформление' },
            onChange: function () {
                save(K.view, {});
                applyAppearance();
                noty('Оформление IPTV сброшено');
            }
        });
    }

    function saveOtt() {
        var cfg = {
            server: String(field('iptv_ott_server', '') || '').trim(),
            user: String(field('iptv_ott_user', '') || '').trim(),
            pass: String(field('iptv_ott_pass', '') || '').trim()
        };
        save(K.ott, cfg);
        logInfo('Настройки OTT сохранены', {
            server: cfg.server ? safeHost(cfg.server) : '(пусто)',
            user: cfg.user ? 'указан' : 'пусто',
            pass: cfg.pass ? 'указан' : 'пусто',
            ready: !!(cfg.server && cfg.user && cfg.pass)
        });
    }

    // =========================================================================
    // ЭКРАН
    // =========================================================================
    function openIptv() {
        logInfo('Открытие IPTV из меню/настроек');
        try {
            Lampa.Activity.push({
                url: '',
                title: 'IPTV',
                component: SCREEN,
                page: 1
            });
        } catch (e) {
            logError('Не удалось открыть IPTV', { error: e.message });
            noty('Не удалось открыть IPTV');
        }
    }

    function tryAddMenu() {
        if (window.__iptv_menu_added__) return true;
        if (!Lampa.Menu || typeof Lampa.Menu.addButton !== 'function') return false;

        Lampa.Menu.addButton(
            '<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">'
            + '<rect x="2" y="6" width="20" height="13" rx="2.5" stroke="currentColor" stroke-width="2"/>'
            + '<path d="M8 3l4 3 4-3" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'
            + '<circle cx="12" cy="12.5" r="2.5" fill="currentColor"/></svg>',
            'IPTV',
            openIptv
        );

        window.__iptv_menu_added__ = true;
        logDebug('Пункт «IPTV» добавлен в главное меню');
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
                name: 'IPTV',
                description: 'IPTV с проверкой каналов, склейкой дублей, программой передач и архивом'
            };
        }

        injectStyles();
        applyAppearance();
        registerSettings();
        ensureBuiltin();

        Lampa.Component.add(SCREEN, IptvListComponent);

        if (!tryAddMenu()) {
            var attempts = 0;
            var timer = setInterval(function () {
                if (tryAddMenu()) {
                    clearInterval(timer);
                    return;
                }
                if (++attempts >= 40) {
                    clearInterval(timer);
                    logWarn('Не удалось добавить «IPTV» в главное меню');
                }
            }, 300);
        }

        // «с телефона»: на телефоне показываем ввод, на ТВ — ожидание
        try {
            Lampa.SettingsApi.addParam({
                component: 'iptv',
                param: { name: 'iptv_phone_input', type: 'button' },
                field: {
                    name: 'Плейлист с телефона',
                    description: 'Введите ссылку здесь — она синхронизируется на телевизор'
                },
                onChange: function () { phoneModeInput(); }
            });
        } catch (e) {}

        try {
            Lampa.Listener.follow('app', function (e) {
                if (e.type === 'ready') applyAppearance();
            });
        } catch (e2) {}

        logInfo('Плагин запущен', {
            version: PLUGIN_VERSION,
            playlists: ensureBuiltin().length,
            ott: ottReady()
        });
    }

    // публичный мини-API для других плагинов и тестов
    window.IPTV = {
        version: PLUGIN_VERSION,
        parse: parseM3U,
        model: buildModel,
        normName: normName,
        catchupUrl: buildCatchupUrl,
        playlists: { list: getPlaylists, add: addPlaylist, builtin: BUILTIN, demo: DEMO_M3U },
        view: view,
        apply: applyAppearance,
        open: openIptv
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
