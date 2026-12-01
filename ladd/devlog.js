/**
 * DevLog — экранная консоль разработчика для Lampa (ES5, совместимо со старыми Smart TV)
 * Перехватывает console.log/warn/error/info/debug и глобальные ошибки,
 * поддерживает управление с пульта ТВ (Lampa.Controller), мыши и сенсора.
 */
(function () {
    'use strict';

    if (window.__lampa_devlog_plugin__) return;
    window.__lampa_devlog_plugin__ = true;

    var PLUGIN_VERSION = '2.2.0';
    var MAX_LOGS = 2000;
    var MAX_PERSIST = 150;
    var PERSIST_KEY = 'devlog_saved_logs';
    var logBuffer = [];
    var errorCount = 0;

    var filterType = 'all'; // 'all', 'error', 'warn', 'info', 'log', 'debug'
    var filterSource = 'all'; // 'all' или имя плагина
    var filterQuery = ''; // поиск по журналу (нижний регистр)
    var hideMeta = false;
    var catchGlobalErrors = true;
    var capturePaused = false; // пауза записи (для слабых ТВ и «заморозки» потока)
    var droppedWhilePaused = 0;
    var persistEnabled = false; // сохранять журнал между запусками (настройка)
    var persistTimer = null;

    // Плагины пишут в консоль с префиксом [ИМЯ], а также в общий журнал
    // window.LAMPA_LOGS. По префиксу/имени файла определяем источник записи.
    var SOURCE_ALIASES = {
        'test': 'Test',
        'testplugin': 'Test',
        'export': 'Export',
        'exportfavorites': 'Export',
        'themes': 'Themes',
        'devlog': 'DevLog',
        'lite': 'Lite',
        'liteoptimizer': 'Lite',
        'horror': 'Horror',
        'games': 'Games',
        'games20': 'Games',
        'iptv': 'IPTV',
        'wap': 'WAP',
        'store': 'Store',
        'lampa': 'Lampa',
        'uncaught': 'Ошибки',
        'unhandledrejection': 'Ошибки',
        'ошибки': 'Ошибки'
    };

    var sourceCounts = {};
    var sourceBtnEl = null;
    var searchBtnEl = null;
    var pauseBtnEl = null;
    var titleEl = null;
    var refreshTimer = null;

    var viewerContainer = null;
    var viewerPre = null;
    var prevControllerName = 'content';
    var fabEl = null;
    var fabBadgeEl = null;
    var menuItemEl = null;
    var nav = null;

    var FILTER_LABELS = {
        all: 'Все',
        error: 'Error',
        warn: 'Warn',
        info: 'Info',
        log: 'Log',
        debug: 'Debug'
    };

    var ICON_MENU =
        '<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">' +
        '<path d="M4 5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5zm3.3 3.3L10.6 12l-3.3 3.3 1.4 1.4L13.4 12 8.7 6.9 7.3 8.3zM13 15h4v2h-4v-2z" fill="currentColor"/>' +
        '</svg>';

    var ICON_SETTINGS =
        '<svg viewBox="0 0 39 39" fill="none" xmlns="http://www.w3.org/2000/svg">' +
        '<rect x="4" y="6" width="31" height="27" rx="4" stroke="white" stroke-width="3"/>' +
        '<path d="M11 15l5 4.5L11 24" stroke="white" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>' +
        '<path d="M20 24h8" stroke="white" stroke-width="3" stroke-linecap="round"/>' +
        '</svg>';

    function pad2(n) {
        return n < 10 ? '0' + n : String(n);
    }

    function formatTime(d) {
        return pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ':' + pad2(d.getSeconds());
    }

    function formatArg(arg) {
        if (arg === null) return 'null';
        if (typeof arg === 'undefined') return 'undefined';
        if (arg instanceof Error) {
            return (arg.name || 'Error') + ': ' + (arg.message || '') + (arg.stack ? '\n' + arg.stack : '');
        }
        if (typeof arg === 'object') {
            var seen = [];
            try {
                return JSON.stringify(arg, function (key, val) {
                    if (val !== null && typeof val === 'object') {
                        if (seen.indexOf(val) !== -1) return '[Circular]';
                        seen.push(val);
                    }
                    return val;
                });
            } catch (e) {
                return String(arg);
            }
        }
        return String(arg);
    }

    // «[IPTV] Загрузка плейлиста» -> «Загрузка плейлиста»
    function stripTag(text) {
        return String(text || '').replace(/^\[[^\]]{1,24}\]\s*/, '');
    }

    // Ключ для сопоставления записи из консоли и из журнала LAMPA_LOGS
    function dedupeKey(source, text) {
        var body = stripTag(text).replace(/\s+\{[\s\S]*$/, '');
        return source + '|' + body;
    }

    function prettySource(tag) {
        var key = String(tag || '').trim();
        if (!key) return 'Lampa';

        var alias = SOURCE_ALIASES[key.toLowerCase()];
        return alias || key;
    }

    function detectSource(text, type) {
        var body = String(text || '');

        // глобальные ошибки страницы — отдельная группа
        if (/^\[(Uncaught|UnhandledRejection)\]/.test(body)) return 'Ошибки';

        var m = /^\[([A-Za-zА-Яа-яЁё0-9 _.-]{1,24})\]/.exec(body);
        if (m) return prettySource(m[1]);

        // ошибки: .../ladd/iptv.js:123 -> IPTV
        m = /(?:ladd\/|tvSA\/)([a-z0-9_-]+)\.js/i.exec(body);
        if (m) return prettySource(m[1]);

        return type === 'error' ? 'Lampa' : 'Lampa';
    }

    function sourcesList() {
        var out = [];
        for (var name in sourceCounts) {
            if (Object.prototype.hasOwnProperty.call(sourceCounts, name)) out.push(name);
        }
        out.sort(function (a, b) {
            if (sourceCounts[b] !== sourceCounts[a]) return sourceCounts[b] - sourceCounts[a];
            return a < b ? -1 : 1;
        });
        return out;
    }

    function sourceLabel() {
        if (filterSource === 'all') {
            var list = sourcesList();
            return 'Плагин: все (' + list.length + ')';
        }
        return 'Плагин: ' + filterSource + ' (' + (sourceCounts[filterSource] || 0) + ')';
    }

    function updateSourceButton() {
        if (sourceBtnEl) sourceBtnEl.textContent = sourceLabel();
    }

    function updateFabBadge() {
        if (!fabBadgeEl) return;
        if (errorCount > 0) {
            fabBadgeEl.style.display = 'block';
            fabBadgeEl.textContent = errorCount > 99 ? '99+' : String(errorCount);
        } else {
            fabBadgeEl.style.display = 'none';
        }
    }

    // «[IPTV] Текст» + колонка-источник «IPTV» -> «[IPTV] Текст»
    function displayText(entry) {
        var m = /^\[([^\]]{1,24})\]\s*/.exec(entry.text || '');
        if (!m) return entry.text;
        if (prettySource(m[1]) !== entry.source) return entry.text;
        return entry.text.slice(m[0].length);
    }

    // Источник записи может быть произвольной строкой (плагины пишут в LAMPA_LOGS) — экранируем перед вставкой в HTML
    function escapeHtml(value) {
        return String(value === null || typeof value === 'undefined' ? '' : value)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function entryMatches(entry) {
        if (!entry) return false;
        if (filterType !== 'all' && entry.type !== filterType) return false;
        if (filterSource !== 'all' && entry.source !== filterSource) return false;
        if (filterQuery) {
            var hay = (entry.time + ' ' + entry.type + ' ' + entry.source + ' ' + entry.text).toLowerCase();
            if (hay.indexOf(filterQuery) === -1) return false;
        }
        return true;
    }

    function collectFiltered() {
        var out = [];
        for (var i = 0; i < logBuffer.length; i++) {
            if (entryMatches(logBuffer[i])) out.push(logBuffer[i]);
        }
        return out;
    }

    function countMatches() {
        var n = 0;
        for (var i = 0; i < logBuffer.length; i++) {
            if (entryMatches(logBuffer[i])) n++;
        }
        return n;
    }

    function viewerTitle() {
        var t = 'Dev Log (' + logBuffer.length + ')';
        if (filterSource !== 'all') t += ' · ' + filterSource;
        if (filterQuery) t += ' · найдено: ' + countMatches();
        return t;
    }

    function updateTitle() {
        if (titleEl) titleEl.textContent = viewerTitle();
    }

    function buildFormattedLogs() {
        var out = [];
        var shown = collectFiltered();
        for (var i = 0; i < shown.length; i++) {
            var entry = shown[i];

            if (hideMeta) {
                out.push(entry.text);
            } else {
                out.push('[' + entry.time + '] [' + entry.type.toUpperCase() + '] [' + entry.source + '] ' + displayText(entry));
            }
        }
        return out.join('\n');
    }

    function refreshViewer() {
        if (!viewerPre) return;
        var wasAtBottom = (viewerPre.scrollHeight - viewerPre.scrollTop - viewerPre.clientHeight) < 40;
        viewerPre.value = buildFormattedLogs();
        if (wasAtBottom) {
            viewerPre.scrollTop = viewerPre.scrollHeight;
        }
    }

    function addLog(type, argsLike, meta) {
        // Пауза захвата: новые записи не пишем, считаем пропущенные
        if (capturePaused) { droppedWhilePaused++; return; }

        var args = Array.prototype.slice.call(argsLike);
        var parts = [];
        for (var i = 0; i < args.length; i++) {
            parts.push(formatArg(args[i]));
        }

        var text = parts.join(' ');
        var time = formatTime(new Date());
        var source = (meta && meta.plugin) ? prettySource(meta.plugin) : detectSource(text, type);
        var ms = Date.now();

        logBuffer.push({ time: time, type: type, text: text, source: source, ms: ms });
        if (logBuffer.length > MAX_LOGS) logBuffer.shift();

        sourceCounts[source] = (sourceCounts[source] || 0) + 1;

        if (type === 'error') {
            errorCount++;
            updateFabBadge();
        }

        updateSourceButton();
        schedulePersist();

        if (viewerPre) refreshViewer();
    }

    /* Сохранение журнала между запусками (настройка devlog_persist):
     * пишем во Flash/localStorage через Lampa.Storage последние MAX_PERSIST записей,
     * не чаще раза в 1.5 с. Восстановление — в initPlugin. */
    function serializePersist() {
        if (!persistEnabled) return false;
        var out = [];
        var from = Math.max(0, logBuffer.length - MAX_PERSIST);

        for (var i = from; i < logBuffer.length; i++) {
            var e = logBuffer[i];
            var text = e.text || '';
            if (text.length > 1000) text = text.slice(0, 1000) + '…';
            out.push({ t: e.ms || Date.now(), type: e.type, text: text, source: e.source });
        }

        try {
            if (window.Lampa && Lampa.Storage && typeof Lampa.Storage.set === 'function') {
                Lampa.Storage.set(PERSIST_KEY, out, true);
                return true;
            }
        } catch (err) {}

        return false;
    }

    function schedulePersist() {
        if (!persistEnabled) return;
        if (persistTimer) clearTimeout(persistTimer);
        persistTimer = setTimeout(function () {
            persistTimer = null;
            serializePersist();
        }, 1500);
    }

    function clearPersisted() {
        try {
            if (window.Lampa && Lampa.Storage && typeof Lampa.Storage.set === 'function') {
                Lampa.Storage.set(PERSIST_KEY, [], true);
            }
        } catch (err) {}
    }

    function restorePersisted() {
        if (!persistEnabled) return 0;

        var saved = null;
        try {
            if (window.Lampa && Lampa.Storage && typeof Lampa.Storage.get === 'function') {
                saved = Lampa.Storage.get(PERSIST_KEY, null);
            }
        } catch (err) { return 0; }

        if (!saved || typeof saved.length !== 'number') return 0;

        var now = Date.now();
        var restored = 0;

        for (var i = 0; i < saved.length && restored < MAX_PERSIST; i++) {
            var item = saved[i];
            if (!item || typeof item.text === 'undefined') continue;

            var type = item.type;
            if (type !== 'error' && type !== 'warn' && type !== 'info' && type !== 'debug' && type !== 'log') type = 'log';

            var source = prettySource(item.source || 'Lampa');
            var ms = item.t || now;

            // Историю восстанавливаем без всплывающего счётчика ошибок —
            // FAB должен показывать ошибки текущей сессии
            logBuffer.push({ time: formatTime(new Date(ms)), type: type, text: String(item.text), source: source, ms: ms });
            sourceCounts[source] = (sourceCounts[source] || 0) + 1;
            restored++;
        }

        if (restored) {
            logBuffer.sort(function (a, b) { return (a.ms || 0) - (b.ms || 0); });
        }

        return restored;
    }

    /* Записи, сделанные плагинами до загрузки DevLog (или мимо console),
     * лежат в общем журнале window.LAMPA_LOGS — подбираем их без дублей. */
    function importRegistryLogs() {
        if (capturePaused) return 0; // на паузе журнал «заморожен» — подберём после возобновления

        var registry = window.LAMPA_LOGS;
        if (!registry || !registry.length) return 0;

        var existing = {};
        var i;

        for (i = 0; i < logBuffer.length; i++) {
            var ek = dedupeKey(logBuffer[i].source, logBuffer[i].text);
            existing[ek] = (existing[ek] || 0) + 1;
        }

        var matched = {};
        var added = 0;
        var now = Date.now();

        for (i = 0; i < registry.length; i++) {
            var item = registry[i];
            if (!item || typeof item.text === 'undefined') continue;
            if (item.__devlog_seen) continue; // уже разбирали (в т.ч. поймали из консоли)
            item.__devlog_seen = true;

            var source = prettySource(item.plugin || 'Lampa');
            var text = String(item.text);
            var key = dedupeKey(source, text);

            if (item.data !== null && typeof item.data !== 'undefined') {
                text += ' ' + formatArg(item.data);
            }

            matched[key] = (matched[key] || 0) + 1;
            if (matched[key] <= (existing[key] || 0)) continue; // уже поймано из консоли

            var type = item.level || 'log';
            if (type !== 'info' && type !== 'warn' && type !== 'error' && type !== 'debug' && type !== 'log') {
                type = 'log';
            }

            logBuffer.push({
                time: formatTime(new Date(item.t || now)),
                type: type,
                text: text,
                source: source,
                ms: item.t || now,
                data: item.data
            });

            if (logBuffer.length > MAX_LOGS) logBuffer.shift();

            sourceCounts[source] = (sourceCounts[source] || 0) + 1;
            existing[key] = (existing[key] || 0) + 1;
            added++;
        }

        if (added) {
            logBuffer.sort(function (a, b) { return (a.ms || 0) - (b.ms || 0); });
            updateSourceButton();
            schedulePersist();
            if (viewerPre) refreshViewer();
        }

        return added;
    }

    // Перехват console сразу при загрузке скрипта (без Proxy, совместимо с ES5)
    (function hookConsole() {
        if (!window.console) window.console = {};
        var methods = ['log', 'error', 'warn', 'info', 'debug'];
        function wrapMethod(name) {
            var orig = window.console[name];
            window.console[name] = function () {
                if (typeof orig === 'function') {
                    try {
                        orig.apply(window.console, arguments);
                    } catch (e) {}
                }
                addLog(name, arguments);
            };
        }
        for (var i = 0; i < methods.length; i++) {
            wrapMethod(methods[i]);
        }

        window.addEventListener('error', function (ev) {
            if (!catchGlobalErrors) return;
            var msg = (ev && ev.message) ? ev.message : 'Script error';
            var loc = (ev && ev.filename) ? (' (' + ev.filename + ':' + (ev.lineno || 0) + ')') : '';
            addLog('error', ['[Uncaught] ' + msg + loc]);
        });

        window.addEventListener('unhandledrejection', function (ev) {
            if (!catchGlobalErrors) return;
            var reason = ev && ev.reason ? formatArg(ev.reason) : 'Unknown promise rejection';
            addLog('error', ['[UnhandledRejection] ' + reason]);
        });
    })();

    function fallbackCopy(text) {
        var ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.left = '-9999px';
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        try {
            document.execCommand('copy');
            if (window.Lampa && Lampa.Noty) Lampa.Noty.show('Логи скопированы!');
        } catch (err) {
            if (window.Lampa && Lampa.Noty) Lampa.Noty.show('Ошибка копирования');
        }
        document.body.removeChild(ta);
    }

    function copyAllLogs() {
        var logText = viewerPre ? viewerPre.value : buildFormattedLogs();
        addLog('debug', ['[DevLog] Копирование журнала: ' + logText.length + ' символов, фильтр ' + filterType + '/' + filterSource + (filterQuery ? '/«' + filterQuery + '»' : '')]);
        if (window.Lampa && Lampa.Utils && typeof Lampa.Utils.copyTextToClipboard === 'function') {
            Lampa.Utils.copyTextToClipboard(
                logText,
                function () { Lampa.Noty.show('Логи скопированы!'); },
                function () { fallbackCopy(logText); }
            );
        } else if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(logText).then(
                function () { if (window.Lampa && Lampa.Noty) Lampa.Noty.show('Логи скопированы!'); },
                function () { fallbackCopy(logText); }
            );
        } else {
            fallbackCopy(logText);
        }
    }

    function downloadLogs() {
        try {
            var text = viewerPre ? viewerPre.value : buildFormattedLogs();
            var blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
            var url = URL.createObjectURL(blob);
            var a = document.createElement('a');
            a.href = url;
            a.download = 'lampa-devlog-' + new Date().toISOString().slice(0, 10) + '.log';
            addLog('info', ['[DevLog] Журнал выгружен в файл: ' + text.length + ' символов']);
            document.body.appendChild(a);
            a.click();
            setTimeout(function () {
                if (a.parentNode) a.parentNode.removeChild(a);
                URL.revokeObjectURL(url);
            }, 300);
            if (window.Lampa && Lampa.Noty) Lampa.Noty.show('Скачивание лога началось');
        } catch (e) {
            addLog('error', ['[DevLog] Ошибка выгрузки журнала: ' + e.message]);
            if (window.Lampa && Lampa.Noty) Lampa.Noty.show('Ошибка скачивания: ' + e.message);
        }
    }

    // ---- Поиск по журналу ----

    function searchLabel() {
        if (!filterQuery) return 'Поиск';
        var q = filterQuery.length > 14 ? filterQuery.slice(0, 14) + '…' : filterQuery;
        return 'Поиск: ' + q;
    }

    function applySearch(value) {
        var q = String(value || '');
        q = q.replace(/^\s+|\s+$/g, '').toLowerCase();
        filterQuery = q;

        if (searchBtnEl) {
            searchBtnEl.textContent = searchLabel();
            if (q) searchBtnEl.classList.add('devlog-btn--accent');
            else searchBtnEl.classList.remove('devlog-btn--accent');
        }

        updateTitle();
        refreshViewer();
        // без echo строки запроса — иначе служебная запись всегда совпадает сама с собой
        addLog('debug', ['[DevLog] Поиск по журналу' + (q ? '' : ' (выключен)') + ' — найдено записей: ' + countMatches()]);
    }

    function promptSearch() {
        // Пустое значение сбрасывает поиск
        if (window.Lampa && Lampa.Input && typeof Lampa.Input.edit === 'function') {
            try {
                Lampa.Input.edit(
                    { title: 'Поиск в журнале (пусто — сбросить)', value: filterQuery, free: true, nosave: true, nomic: true },
                    applySearch
                );
                return;
            } catch (err) {}
        }
        if (window.Lampa && Lampa.Noty) Lampa.Noty.show('Поле ввода недоступно на этом устройстве');
    }

    // ---- Пауза захвата (для слабых ТВ и «заморозки» потока) ----

    function updatePauseBtn() {
        if (!pauseBtnEl) return;
        pauseBtnEl.textContent = capturePaused
            ? ('Захват: Пауза' + (droppedWhilePaused ? ' (' + droppedWhilePaused + ')' : ''))
            : 'Захват: Вкл';
        if (capturePaused) pauseBtnEl.classList.add('devlog-btn--warn');
        else pauseBtnEl.classList.remove('devlog-btn--warn');
    }

    function setCapturePaused(paused, silent) {
        paused = !!paused;
        if (capturePaused === paused) { updatePauseBtn(); return capturePaused; }

        capturePaused = paused;

        if (!paused) {
            var skipped = droppedWhilePaused;
            droppedWhilePaused = 0;
            if (skipped > 0) addLog('info', ['[DevLog] Захват возобновлён; пропущено записей: ' + skipped]);
            if (persistEnabled) schedulePersist();
        }

        updatePauseBtn();
        updateTitle();
        if (viewerPre) refreshViewer();

        if (!silent && window.Lampa && Lampa.Noty) {
            Lampa.Noty.show(paused ? 'Захват логов на паузе' : 'Захват логов включён');
        }

        return capturePaused;
    }

    // ---- Метка в журнале (явное действие пользователя, ставится даже на паузе) ----

    function mark(text) {
        var label = '──────── МЕТКА ' + formatTime(new Date()) + (text ? ' · ' + String(text).slice(0, 80) : '') + ' ────────';
        var wasPaused = capturePaused;
        capturePaused = false;
        addLog('info', ['[DevLog] ' + label], { plugin: 'DevLog' });
        capturePaused = wasPaused;
        updateTitle();
        if (viewerPre) refreshViewer();
    }

    // ---- Статистика журнала ----

    function truncateText(s, max) {
        s = String(s || '');
        return s.length > max ? s.slice(0, max - 1) + '…' : s;
    }

    function statsRow(label, value) {
        return '<div style="padding:0.3em 0.6em;margin-bottom:0.3em;background:rgba(255,255,255,0.06);border-radius:0.45em;">' +
            '<span style="opacity:0.65;">' + escapeHtml(label) + ':</span> <b>' + escapeHtml(value) + '</b>' +
            '</div>';
    }

    function buildStatsHtml() {
        var total = logBuffer.length;
        var byType = { error: 0, warn: 0, info: 0, log: 0, debug: 0 };
        var first = null;
        var last = null;

        for (var i = 0; i < total; i++) {
            var e = logBuffer[i];
            if (Object.prototype.hasOwnProperty.call(byType, e.type)) byType[e.type]++;
            else byType.log++;
            var ms = e.ms || 0;
            if (ms) {
                if (first === null || ms < first) first = ms;
                if (last === null || ms > last) last = ms;
            }
        }

        var sources = sourcesList(); // по убыванию количества
        var maxCount = 0;
        for (var j = 0; j < sources.length; j++) {
            var c = sourceCounts[sources[j]] || 0;
            if (c > maxCount) maxCount = c;
        }

        var html = '<div style="padding:0.4em 0.2em;line-height:1.55;">';

        html += statsRow('Всего записей', total + ' / ' + MAX_LOGS);
        html += statsRow('По уровням', 'E ' + byType.error + ' · W ' + byType.warn + ' · I ' + byType.info + ' · L ' + byType.log + ' · D ' + byType.debug);
        html += statsRow('Не прочитано ошибок (FAB)', String(errorCount));

        html += '<div style="margin:0.7em 0 0.3em;opacity:0.65;font-size:0.85em;letter-spacing:0.04em;">ПО ПЛАГИНАМ (' + sources.length + ')</div>';

        if (!sources.length) {
            html += '<div style="opacity:0.6;padding:0.2em 0.6em;">Записей пока нет</div>';
        }

        var limit = 12;
        for (var k = 0; k < sources.length && k < limit; k++) {
            var name = sources[k];
            var count = sourceCounts[name] || 0;
            var pct = maxCount ? Math.round(count * 100 / maxCount) : 0;

            html += '<div style="margin:0.25em 0.2em;">' +
                '<div style="display:flex;justify-content:space-between;gap:1em;"><span>' + escapeHtml(truncateText(name, 26)) + '</span><b>' + count + '</b></div>' +
                '<div style="height:0.35em;margin-top:0.15em;background:rgba(255,255,255,0.08);border-radius:0.2em;overflow:hidden;">' +
                '<div style="height:100%;width:' + pct + '%;background:#46c1ff;"></div>' +
                '</div>' +
                '</div>';
        }

        if (sources.length > limit) {
            html += '<div style="opacity:0.6;padding:0.2em 0.6em;">и ещё ' + (sources.length - limit) + '…</div>';
        }

        html += '<div style="margin:0.7em 0.2em 0;opacity:0.75;font-size:0.85em;">' +
            (first ? 'Первая запись: ' + escapeHtml(formatTime(new Date(first))) + ' · ' : '') +
            (last ? 'последняя: ' + escapeHtml(formatTime(new Date(last))) : '') +
            '<br>Пауза захвата: ' + (capturePaused ? 'да (пропущено ' + droppedWhilePaused + ')' : 'нет') +
            '<br>Сохранение между запусками: ' + (persistEnabled ? 'включено (до ' + MAX_PERSIST + ' записей)' : 'выключено') +
            (filterQuery ? '<br>Активен поиск: «' + escapeHtml(filterQuery) + '»' : '') +
            '</div>';

        html += '</div>';
        return html;
    }

    function showStats() {
        addLog('debug', ['[DevLog] Открыта статистика журнала']);

        var htmlStr = buildStatsHtml();
        var content = null;

        if (typeof $ !== 'undefined') {
            try { content = $(htmlStr); } catch (e) { content = null; }
        }
        if (!content) {
            content = document.createElement('div');
            content.innerHTML = htmlStr;
        }

        if (window.Lampa && Lampa.Modal && typeof Lampa.Modal.open === 'function') {
            var prevController = 'devlog_viewer';
            try {
                var enabled = Lampa.Controller && typeof Lampa.Controller.enabled === 'function' ? Lampa.Controller.enabled() : null;
                if (enabled && enabled.name) prevController = enabled.name;
            } catch (e) {}

            var closeStats = function () {
                try { Lampa.Modal.close(); } catch (e) {}
                try { Lampa.Controller.toggle(prevController); } catch (e2) {}
            };

            try {
                Lampa.Modal.open({
                    title: 'DevLog — статистика',
                    html: content,
                    size: 'medium',
                    buttons: [{ name: 'Закрыть', onSelect: closeStats }],
                    onBack: closeStats
                });
                return;
            } catch (e) {}
        }

        // Фолбэк: модалок нет (например, тестовый стенд) — краткая сводка в журнал
        addLog('info', ['[DevLog] Записей: ' + logBuffer.length + ' из ' + MAX_LOGS + ', ошибок в буфере: ' + countMatchesForType('error')]);
        if (window.Lampa && Lampa.Noty) Lampa.Noty.show('Записей: ' + logBuffer.length + ', см. журнал');
    }

    function countMatchesForType(type) {
        var n = 0;
        for (var i = 0; i < logBuffer.length; i++) {
            if (logBuffer[i].type === type) n++;
        }
        return n;
    }

    function injectStyles() {
        if (document.getElementById('devlog-plugin-styles')) return;
        var style = document.createElement('style');
        style.id = 'devlog-plugin-styles';
        style.textContent =
            '.devlog-activity{position:fixed;top:0;right:0;bottom:0;left:0;background:#11151c;z-index:40;display:flex;flex-direction:column;color:#fff;font-family:sans-serif}' +
            '.devlog-header{display:flex;justify-content:space-between;align-items:center;padding:0.7em 1.2em;background:#1a202c;border-bottom:1px solid #2d3748}' +
            '.devlog-title{font-size:1.2em;font-weight:700;display:flex;align-items:center;gap:0.5em}' +
            '.devlog-toolbar{display:flex;flex-wrap:wrap;align-items:center;gap:0.5em;padding:0.6em 1.2em;background:#171c26;border-bottom:1px solid #2d3748}' +
            '.devlog-btn{padding:0.45em 0.9em;background:#262f3f;color:#e2e8f0;border:2px solid transparent;border-radius:0.45em;font-size:0.9em;cursor:pointer;user-select:none}' +
            '.devlog-btn:hover{background:#323e54}' +
            '.devlog-btn.focus{background:#fff;color:#111;border-color:#46c1ff;box-shadow:0 0 0.8em rgba(70,193,255,0.6)}' +
            '.devlog-btn--danger{background:#4a2024;color:#feb2b2}' +
            '.devlog-btn--danger.focus{background:#e53e3e;color:#fff;border-color:#fff}' +
            '.devlog-btn--warn{background:#744210;color:#fbd38d}' +
            '.devlog-btn--warn.focus{background:#d69e2e;color:#1a202c;border-color:#fff}' +
            '.devlog-btn--accent{background:#2c5282;color:#bee3f8}' +
            '.devlog-btn--accent.focus{background:#4299e1;color:#111;border-color:#fff}' +
            '.devlog-textarea{flex:1;width:100%;box-sizing:border-box;background:#0b0e14;color:#7ee787;font-family:monospace;font-size:13px;line-height:1.45;border:none;outline:none;resize:none;padding:0.9em 1.2em;white-space:pre;overflow:auto}' +
            '#devlog-fab{position:fixed;bottom:70px;right:18px;z-index:39;background:#c53030;color:#fff;width:48px;height:48px;display:flex;align-items:center;justify-content:center;border-radius:50%;font-weight:700;font-size:13px;box-shadow:0 3px 10px rgba(0,0,0,0.6);cursor:pointer;user-select:none}' +
            '#devlog-fab-badge{position:absolute;top:-4px;right:-4px;min-width:18px;height:18px;padding:0 4px;border-radius:9px;background:#f6e05e;color:#111;font-size:11px;font-weight:800;line-height:18px;text-align:center;display:none}';
        (document.head || document.documentElement).appendChild(style);
    }

    function closeDevLog() {
        if (refreshTimer) { clearInterval(refreshTimer); refreshTimer = null; }
        sourceBtnEl = null;
        searchBtnEl = null;
        pauseBtnEl = null;
        titleEl = null;
        if (!viewerContainer) return;
        if (viewerContainer.parentNode) viewerContainer.parentNode.removeChild(viewerContainer);
        viewerContainer = null;
        viewerPre = null;
        window._devLogTextArea = null;
        if (nav) { nav.detach(); nav = null; }
        if (window.Lampa && Lampa.Controller) {
            Lampa.Controller.toggle(prevControllerName || 'content');
        }
        addLog('info', ['[DevLog] Журнал закрыт: записей ' + logBuffer.length]);
    }

    function makeActionButton(label, extraClass, onClick) {
        var btn = document.createElement('div');
        btn.className = 'devlog-btn selector' + (extraClass ? ' ' + extraClass : '');
        btn.textContent = label;
        btn.addEventListener('click', onClick);
        btn.addEventListener('hover:enter', onClick);
        return btn;
    }

/* =====================================================================
 * ScreenNav — предсказуемая навигация по экрану плагина (ES5)
 *
 * Не использует Lampa.Navigator (spatial navigation) и не зависит от
 * геометрии элементов: двигаемся по индексам, поэтому работает одинаково
 * на ТВ-пульте, в браузере и на тач-устройствах.
 *
 *   var nav = new ScreenNav({
 *       container: элементЭкрана,     // где лежат .selector
 *       items: [...],                // список фокусируемых элементов
 *       cols: 1,                     // элементов в строке (сетка)
 *       onEnter: function(item, index){},
 *       onLong:  function(item, index){},
 *       onBack:  function(){},
 *       onLeftEdge / onRightEdge: function(){}, // выход из сетки в меню/шапку
 *       onDigit: function(digit){},  // 1..9 (WAP-браузер)
 *       onKey: function(code){},     // сырые коды клавиш
 *       sound: function(){}          // тактильный звук при перемещении
 *   });
 *
 *   nav.attach('my_screen');  // регистрирует Lampa.Controller + toggle
 *   nav.detach();             // снимает регистрацию и слушатели
 * ===================================================================== */
function ScreenNav(options) {

    this.container = options.container;
    this.items = options.items || [];
    this.cols = options.cols || 1;
    this.index = -1;
    this.active = false;
    this.name = options.name || 'screen_nav';

    this.onEnter = options.onEnter || null;
    this.onLong = options.onLong || null;
    this.onBack = options.onBack || null;
    this.onLeftEdge = options.onLeftEdge || null;
    this.onRightEdge = options.onRightEdge || null;
    this.onDigit = options.onDigit || null;
    this.onKey = options.onKey || null;
    this.onFocus = options.onFocus || null;
    this.sound = options.sound || null;
    this.wrap = options.wrap !== false;

    this.keyHandler = null;
    this.controllerName = null;
}

ScreenNav.prototype.setItems = function (items, keepIndex) {
    this.items = items || [];
    if (!keepIndex) this.index = -1;
    return this;
};

ScreenNav.prototype.visible = function (el) {
    if (!el || !el.classList || el.classList.contains('hide')) return false;

    if (el.style && (el.style.display === 'none' || el.style.visibility === 'hidden')) return false;

    // скрытые родители (Lampa прячет блоки классом .hide)
    var parent = el.parentNode;

    while (parent && parent.nodeType === 1) {
        if (parent.classList && parent.classList.contains('hide')) return false;
        if (parent.style && parent.style.display === 'none') return false;
        parent = parent.parentNode;
    }

    return true;
};

ScreenNav.prototype.focus = function (index, silent) {
    if (!this.items.length) return;

    if (index < 0) index = 0;
    if (index >= this.items.length) index = this.items.length - 1;

    var i;

    for (i = 0; i < this.items.length; i++) {
        if (this.items[i] && this.items[i].classList) this.items[i].classList.remove('focus');
    }

    this.index = index;

    var item = this.items[index];
    if (!item) return;

    item.classList.add('focus');

    try {
        item.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    } catch (e) {
        try { if (item.scrollIntoView) item.scrollIntoView(false); } catch (e2) {}
    }

    if (!silent) {
        try { item.dispatchEvent(new Event('hover:focus', { bubbles: false })); } catch (e3) {}
        if (this.sound) try { this.sound(); } catch (e4) {}
        if (this.onFocus) this.onFocus(item, index);
    }
};

ScreenNav.prototype.nextVisible = function (from, step) {
    var i = from + step;
    while (i >= 0 && i < this.items.length) {
        if (this.visible(this.items[i])) return i;
        i += step;
    }
    return -1;
};

ScreenNav.prototype.move = function (dir) {
    if (!this.items.length) return;

    if (this.index < 0) { this.focus(0); return; }

    var step = 0, cols = this.cols || 1;

    if (dir === 'up' || dir === 'down') {
        step = (dir === 'up' ? -cols : cols);
    } else if (cols > 1) {
        step = (dir === 'left' ? -1 : 1);
    }

    if (cols > 1 && (dir === 'left' || dir === 'right')) {
        var row = Math.floor(this.index / cols);
        var target = this.index + step;

        if (target < row * cols || target >= (row + 1) * cols) target = -1;

        if (target >= 0 && this.visible(this.items[target])) { this.focus(target); return; }
        if (dir === 'left' && this.onLeftEdge) this.onLeftEdge();
        if (dir === 'right' && this.onRightEdge) this.onRightEdge();
        return;
    }

    if (step) {
        var index = this.nextVisible(this.index, step);

        if (index < 0) {
            if (!this.wrap) {
                if (dir === 'left' && this.onLeftEdge) this.onLeftEdge();
                if (dir === 'right' && this.onRightEdge) this.onRightEdge();
                return;
            }
            index = dir === 'up' || dir === 'left'
                ? this.nextVisible(this.items.length, -1)
                : this.nextVisible(-1, 1);
        }

        if (index >= 0) this.focus(index);
        return;
    }

    if (dir === 'left' && this.onLeftEdge) this.onLeftEdge();
    if (dir === 'right' && this.onRightEdge) this.onRightEdge();
};

ScreenNav.prototype.current = function () {
    return this.index >= 0 ? this.items[this.index] : null;
};

ScreenNav.prototype.enter = function () {
    var item = this.current();
    if (!item) { this.focus(0); return; }

    try { item.dispatchEvent(new Event('hover:enter', { bubbles: true })); } catch (e) {}
    try { item.click(); } catch (e2) {}

    if (this.onEnter) this.onEnter(item, this.index);
};

ScreenNav.prototype.long = function () {
    var item = this.current();
    if (!item) return;

    try { item.dispatchEvent(new Event('hover:long', { bubbles: true })); } catch (e) {}

    if (this.onLong) this.onLong(item, this.index);
};

ScreenNav.prototype.back = function () {
    if (this.onBack) { this.onBack(); return; }
    try { Lampa.Activity.backward(); } catch (e) {}
};

/* Подписка на цифры и «сырые» клавиши: Lampa маршрутизирует только
 * стрелки/OK/Back, остальное ловим сами, пока экран активен. */
ScreenNav.prototype.listenRaw = function () {
    if (this.keyHandler) return;

    var self = this;

    this.keyHandler = function (e) {
        if (!self.active) return;

        var code = e && typeof e.code !== 'undefined' ? e.code : 0;

        if (self.onKey) self.onKey(code);

        if (self.onDigit && code >= 48 && code <= 57) {
            var digit = code - 48;
            if (digit === 0) digit = 10;
            if (e.event && e.event.preventDefault) e.event.preventDefault();
            self.onDigit(digit);
        }
    };

    if (window.Lampa && Lampa.Keypad && Lampa.Keypad.listener) {
        Lampa.Keypad.listener.follow('keydown', this.keyHandler);
    }
};

ScreenNav.prototype.unlistenRaw = function () {
    if (!this.keyHandler) return;
    if (window.Lampa && Lampa.Keypad && Lampa.Keypad.listener) {
        Lampa.Keypad.listener.remove('keydown', this.keyHandler);
    }
    this.keyHandler = null;
};

ScreenNav.prototype.activate = function () {
    this.active = true;
    this.listenRaw();

    if (this.index < 0 || !this.visible(this.items[this.index])) this.focus(0, true);
    else this.focus(this.index, true);
};

ScreenNav.prototype.deactivate = function () {
    this.active = false;
    this.unlistenRaw();
};

/* Регистрирует контроллер Lampa и делает его активным */
ScreenNav.prototype.attach = function (name) {
    var self = this;

    if (!window.Lampa || !Lampa.Controller || typeof Lampa.Controller.add !== 'function') {
        this.activate();
        return;
    }

    this.controllerName = name || this.name;

    Lampa.Controller.add(this.controllerName, {
        invisible: true,
        toggle: function () { self.activate(); },
        gone: function () { self.deactivate(); },
        update: function () { if (self.active) self.activate(); },
        up: function () { self.move('up'); },
        down: function () { self.move('down'); },
        left: function () { self.move('left'); },
        right: function () { self.move('right'); },
        enter: function () { self.enter(); },
        long: function () { self.long(); },
        back: function () { self.back(); },
        finish: function () { self.back(); }
    });

    Lampa.Controller.toggle(this.controllerName);
};

ScreenNav.prototype.detach = function () {
    this.deactivate();
    this.controllerName = null;
};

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

    function openDevLog() {
        injectStyles();
        if (viewerContainer) {
            closeDevLog();
        }

        if (window.Lampa && Lampa.Controller && Lampa.Controller.enabled()) {
            var currentName = Lampa.Controller.enabled().name;
            if (currentName && currentName !== 'devlog_viewer') {
                prevControllerName = currentName;
            }
        }

        errorCount = 0;
        updateFabBadge();

        // подбираем записи плагинов, сделанные до загрузки DevLog
        var imported = importRegistryLogs();

        var container = document.createElement('div');
        container.className = 'devlog-activity';

        var header = document.createElement('div');
        header.className = 'devlog-header';
        var title = document.createElement('div');
        title.className = 'devlog-title';
        titleEl = title;
        title.textContent = viewerTitle() + (imported ? ' · подобрано ' + imported : '');
        header.appendChild(title);

        var closeBtn = makeActionButton('✖ Закрыть', 'devlog-btn--danger', closeDevLog);
        header.appendChild(closeBtn);

        var toolbar = document.createElement('div');
        toolbar.className = 'devlog-toolbar';

        var filterOrder = ['all', 'error', 'warn', 'info', 'log', 'debug'];
        var filterBtn = makeActionButton('Фильтр: ' + FILTER_LABELS[filterType], '', function () {
            var idx = filterOrder.indexOf(filterType);
            filterType = filterOrder[(idx + 1) % filterOrder.length];
            filterBtn.textContent = 'Фильтр: ' + FILTER_LABELS[filterType];
            addLog('debug', ['[DevLog] Фильтр по уровню: ' + filterType]);
            refreshViewer();
        });

        function setSource(name) {
            filterSource = name || 'all';
            updateSourceButton();
            refreshViewer();
            updateTitle();
        }

        function cycleSource() {
            var list = ['all'].concat(sourcesList());
            var pos = list.indexOf(filterSource);
            if (pos < 0) pos = 0;
            setSource(list[(pos + 1) % list.length]);
        }

        // на ТВ удобнее выбрать плагин из списка, а не щёлкать по кругу
        function pickSource() {
            var list = ['all'].concat(sourcesList());

            if (!window.Lampa || !Lampa.Select || typeof Lampa.Select.show !== 'function' || list.length <= 2) {
                cycleSource();
                return;
            }

            var items = [];
            for (var i = 0; i < list.length; i++) {
                var name = list[i];
                var count = name === 'all' ? logBuffer.length : (sourceCounts[name] || 0);
                items.push({
                    title: (name === 'all' ? 'Все плагины' : name) + ' (' + count + ')',
                    sourceName: name
                });
            }

            try {
                Lampa.Select.show({
                    title: 'Чьи записи показывать',
                    items: items,
                    onSelect: function (item) {
                        addLog('debug', ['[DevLog] Фильтр по плагину: ' + item.sourceName]);
                        setSource(item.sourceName);
                        try { Lampa.Controller.toggle('devlog_viewer'); } catch (e) {}
                    },
                    onBack: function () {
                        try { Lampa.Controller.toggle('devlog_viewer'); } catch (e) {}
                    }
                });
            } catch (e) {
                cycleSource();
            }
        }

        sourceBtnEl = makeActionButton(sourceLabel(), '', pickSource);

        searchBtnEl = makeActionButton(searchLabel(), filterQuery ? 'devlog-btn--accent' : '', promptSearch);

        pauseBtnEl = makeActionButton('Захват: Вкл', '', function () { setCapturePaused(!capturePaused); });
        updatePauseBtn();

        var markBtn = makeActionButton('Метка', '', function () { mark(); });

        var metaBtn = makeActionButton(hideMeta ? 'Время/тип: Скрыты' : 'Время/тип: Видны', '', function () {
            hideMeta = !hideMeta;
            metaBtn.textContent = hideMeta ? 'Время/тип: Скрыты' : 'Время/тип: Видны';
            refreshViewer();
        });

        var scrollUpBtn = makeActionButton('▲ Вверх', '', function () {
            if (viewerPre) viewerPre.scrollTop = Math.max(0, viewerPre.scrollTop - 220);
        });

        var scrollDownBtn = makeActionButton('▼ Вниз', '', function () {
            if (viewerPre) viewerPre.scrollTop = viewerPre.scrollTop + 220;
        });

        var copyBtn = makeActionButton('Скопировать', '', copyAllLogs);
        var downloadBtn = makeActionButton('Скачать .log', '', downloadLogs);
        var statsBtn = makeActionButton('Статистика', '', showStats);
        var clearBtn = makeActionButton('Очистить', 'devlog-btn--danger', function () {
            window.DevLog.clear();
        });

        toolbar.appendChild(filterBtn);
        toolbar.appendChild(sourceBtnEl);
        toolbar.appendChild(searchBtnEl);
        toolbar.appendChild(pauseBtnEl);
        toolbar.appendChild(markBtn);
        toolbar.appendChild(metaBtn);
        toolbar.appendChild(statsBtn);
        toolbar.appendChild(scrollUpBtn);
        toolbar.appendChild(scrollDownBtn);
        toolbar.appendChild(copyBtn);
        toolbar.appendChild(downloadBtn);
        toolbar.appendChild(clearBtn);

        var textarea = document.createElement('textarea');
        textarea.className = 'devlog-textarea';
        textarea.readOnly = true;

        container.appendChild(header);
        container.appendChild(toolbar);
        container.appendChild(textarea);
        document.body.appendChild(container);

        viewerContainer = container;
        viewerPre = textarea;
        window._devLogTextArea = textarea;

        refreshViewer();
        textarea.scrollTop = textarea.scrollHeight;

        // ---- Навигация: свой предсказуемый навигатор вместо spatial Navigator ----
        var navItems = [];
        var selectors = container.querySelectorAll('.selector');
        for (var s2 = 0; s2 < selectors.length; s2++) navItems.push(selectors[s2]);

        nav = new ScreenNav({
            container: container,
            items: navItems,
            cols: 1,
            onEnter: function (item) { try { item.click(); } catch (e) {} },
            onBack: closeDevLog,
            onLeftEdge: function () { nav.move('up'); },
            onRightEdge: function () { nav.move('down'); },
            onFocus: function (item) {
                // держим лог в поле зрения при движении по кнопкам
                if (item === scrollDownBtn && viewerPre) viewerPre.scrollTop += 40;
                if (item === scrollUpBtn && viewerPre) viewerPre.scrollTop -= 40;
            }
        });

        // вертикальные кнопки листают лог, когда фокус на «Вверх/Вниз»
        nav.attach('devlog_viewer');

        if (viewerPre) {
            viewerPre.addEventListener('click', function () { nav.focus(0, true); });
        }

        if (refreshTimer) clearInterval(refreshTimer);
        refreshTimer = setInterval(function () {
            if (!viewerPre) { clearInterval(refreshTimer); refreshTimer = null; return; }
            importRegistryLogs();
            updatePauseBtn();
            updateTitle();
        }, 1000);

        addLog('info', ['[DevLog] Открыт журнал: ' + logBuffer.length + ' записей, плагинов: ' + sourcesList().length]);
    }

    window.DevLog = {
        log: function () { addLog('log', arguments); },
        error: function () { addLog('error', arguments); },
        warn: function () { addLog('warn', arguments); },
        info: function () { addLog('info', arguments); },
        debug: function () { addLog('debug', arguments); },
        clear: function () {
            logBuffer = [];
            sourceCounts = {};
            errorCount = 0;
            filterSource = 'all';
            filterQuery = '';
            droppedWhilePaused = 0;
            updateSourceButton();
            updateFabBadge();
            updatePauseBtn();
            updateTitle();
            if (persistEnabled) serializePersist(); else clearPersisted();
            refreshViewer();
        },
        getLogs: function () { return logBuffer.slice(); },
        sources: function () {
            var out = {};
            var list = sourcesList();
            for (var i = 0; i < list.length; i++) out[list[i]] = sourceCounts[list[i]];
            return out;
        },
        filterSource: function (name) {
            filterSource = name || 'all';
            updateSourceButton();
            updateTitle();
            refreshViewer();
        },
        search: function (query) {
            applySearch(query);
            return filterQuery;
        },
        pause: function (state) {
            var target = (typeof state === 'undefined') ? !capturePaused : !!state;
            return setCapturePaused(target, true);
        },
        resume: function () {
            return setCapturePaused(false, true);
        },
        isPaused: function () { return capturePaused; },
        mark: function (text) { mark(text); },
        stats: showStats,
        persist: function (on) {
            persistEnabled = !!on;
            // держим в синхроне с переключателем в настройках Lampa
            try {
                if (window.Lampa && Lampa.Storage && typeof Lampa.Storage.set === 'function') {
                    Lampa.Storage.set('devlog_persist', persistEnabled ? 'true' : 'false', true);
                }
            } catch (e) {}
            if (persistEnabled) serializePersist(); else clearPersisted();
            return persistEnabled;
        },
        importRegistry: importRegistryLogs,
        add: function (type) {
            var rest = Array.prototype.slice.call(arguments, 1);
            addLog(type || 'log', rest);
        },
        open: openDevLog,
        close: closeDevLog
    };

    function syncFab() {
        var show = window.Lampa && Lampa.Storage ? readFlag('devlog_show_fab', true) : true;
        if (show && !fabEl && document.body) {
            injectStyles();
            fabEl = document.createElement('div');
            fabEl.id = 'devlog-fab';
            fabEl.title = 'Открыть Dev Log';
            fabEl.appendChild(document.createTextNode('LOG'));

            fabBadgeEl = document.createElement('span');
            fabBadgeEl.id = 'devlog-fab-badge';
            fabEl.appendChild(fabBadgeEl);

            fabEl.addEventListener('click', openDevLog);
            document.body.appendChild(fabEl);
            updateFabBadge();
        }
        if (fabEl) {
            fabEl.style.display = show ? 'flex' : 'none';
        }
    }

    function tryAddMenuButton() {
        if (menuItemEl) return true;
        if (!window.Lampa || !Lampa.Menu || typeof Lampa.Menu.addButton !== 'function') return false;
        if (typeof $ !== 'undefined' && !$('.menu').length) return false;

        menuItemEl = Lampa.Menu.addButton(ICON_MENU, 'Dev Log', openDevLog);
        if (menuItemEl && menuItemEl.attr) {
            menuItemEl.attr('data-action', 'devlog');
            if (!readFlag('devlog_show_menu', true)) {
                menuItemEl.css('display', 'none');
            }
        }
        return true;
    }

    function registerSettings() {
        if (!Lampa.SettingsApi) return;
        try {
            Lampa.SettingsApi.addComponent({
                component: 'devlog_settings',
                icon: ICON_SETTINGS,
                name: 'Dev Log',
                after: 'more'
            });

            Lampa.SettingsApi.addParam({
                component: 'devlog_settings',
                param: { name: 'devlog_open_now', type: 'button' },
                field: {
                    name: 'Открыть консоль логов',
                    description: 'Просмотр, фильтрация, копирование и скачивание логов приложения'
                },
                onChange: function () {
                    openDevLog();
                }
            });

            Lampa.SettingsApi.addParam({
                component: 'devlog_settings',
                param: { name: 'devlog_show_fab', type: 'trigger', 'default': true },
                field: {
                    name: 'Плавающая кнопка LOG на экране',
                    description: 'Показывать круглую кнопку быстрого доступа в правом нижнем углу'
                },
                onChange: function (val) {
                    var show = val === true || val === 'true';
                    if (show && !fabEl) syncFab();
                    if (fabEl) fabEl.style.display = show ? 'flex' : 'none';
                }
            });

            Lampa.SettingsApi.addParam({
                component: 'devlog_settings',
                param: { name: 'devlog_show_menu', type: 'trigger', 'default': true },
                field: {
                    name: 'Пункт «Dev Log» в главном меню',
                    description: 'Для быстрого запуска консоли с пульта ТВ'
                },
                onChange: function (val) {
                    var show = val === true || val === 'true';
                    if (show && !menuItemEl) tryAddMenuButton();
                    if (menuItemEl) menuItemEl.css('display', show ? '' : 'none');
                }
            });

            Lampa.SettingsApi.addParam({
                component: 'devlog_settings',
                param: { name: 'devlog_catch_errors', type: 'trigger', 'default': true },
                field: {
                    name: 'Перехватывать необработанные ошибки',
                    description: 'Записывать window.onerror и unhandledrejection в лог'
                },
                onChange: function (val) {
                    catchGlobalErrors = (val === true || val === 'true');
                }
            });

            Lampa.SettingsApi.addParam({
                component: 'devlog_settings',
                param: { name: 'devlog_persist', type: 'trigger', 'default': false },
                field: {
                    name: 'Помнить журнал между запусками',
                    description: 'Автоматически сохранять последние 150 записей и показывать их после перезапуска приложения'
                },
                onChange: function () {
                    persistEnabled = readFlag('devlog_persist', false);
                    if (persistEnabled) serializePersist(); else clearPersisted();
                }
            });
        } catch (e) {}
    }

    function initPlugin() {
        if (Lampa.Manifest) {
            Lampa.Manifest.plugins = {
                type: 'other',
                version: PLUGIN_VERSION,
                name: 'Dev Log',
                description: 'Экранная консоль отладки и просмотра логов для Smart TV и браузера'
            };
        }

        catchGlobalErrors = readFlag('devlog_catch_errors', true);
        persistEnabled = readFlag('devlog_persist', false);

        // записи прошлой сессии (если настройка включена) — без счётчика ошибок в FAB
        var restored = restorePersisted();

        injectStyles();
        registerSettings();
        syncFab();

        if (readFlag('devlog_show_menu', true)) {
            if (!tryAddMenuButton()) {
                var attempts = 0;
                var timer = setInterval(function () {
                    if (tryAddMenuButton() || ++attempts >= 40) clearInterval(timer);
                }, 300);
            }
        }

        console.log('[DevLog] Готов (v' + PLUGIN_VERSION + ')' + (restored ? ', восстановлено записей: ' + restored : ''));
    }

    function waitForLampa() {
        if (window.Lampa && window.Lampa.Storage && window.Lampa.Listener) {
            if (window.appready) initPlugin();
            else {
                Lampa.Listener.follow('app', function (e) {
                    if (e.type === 'ready') initPlugin();
                });
            }
        } else {
            setTimeout(waitForLampa, 200);
        }
    }

    waitForLampa();
})();
