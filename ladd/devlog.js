/**
 * DevLog — экранная консоль разработчика для Lampa (ES5, совместимо со старыми Smart TV)
 * Перехватывает console.log/warn/error/info/debug и глобальные ошибки,
 * поддерживает управление с пульта ТВ (Lampa.Controller), мыши и сенсора.
 */
(function () {
    'use strict';

    if (window.__lampa_devlog_plugin__) return;
    window.__lampa_devlog_plugin__ = true;

    var PLUGIN_VERSION = '2.1.0';
    var MAX_LOGS = 2000;
    var logBuffer = [];
    var errorCount = 0;

    var filterType = 'all'; // 'all', 'error', 'warn', 'info', 'log', 'debug'
    var filterSource = 'all'; // 'all' или имя плагина
    var hideMeta = false;
    var catchGlobalErrors = true;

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

    function buildFormattedLogs() {
        var out = [];
        for (var i = 0; i < logBuffer.length; i++) {
            var entry = logBuffer[i];

            if (filterType !== 'all' && entry.type !== filterType) continue;
            if (filterSource !== 'all' && entry.source !== filterSource) continue;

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

        if (viewerPre) refreshViewer();
    }

    /* Записи, сделанные плагинами до загрузки DevLog (или мимо console),
     * лежат в общем журнале window.LAMPA_LOGS — подбираем их без дублей. */
    function importRegistryLogs() {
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
        addLog('debug', ['[DevLog] Копирование журнала: ' + logText.length + ' символов, фильтр ' + filterType + '/' + filterSource]);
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

    function injectStyles() {
        if (document.getElementById('devlog-plugin-styles')) return;
        var style = document.createElement('style');
        style.id = 'devlog-plugin-styles';
        style.textContent =
            '.devlog-activity{position:fixed;top:0;right:0;bottom:0;left:0;background:#11151c;z-index:10000;display:flex;flex-direction:column;color:#fff;font-family:sans-serif}' +
            '.devlog-header{display:flex;justify-content:space-between;align-items:center;padding:0.7em 1.2em;background:#1a202c;border-bottom:1px solid #2d3748}' +
            '.devlog-title{font-size:1.2em;font-weight:700;display:flex;align-items:center;gap:0.5em}' +
            '.devlog-toolbar{display:flex;flex-wrap:wrap;align-items:center;gap:0.5em;padding:0.6em 1.2em;background:#171c26;border-bottom:1px solid #2d3748}' +
            '.devlog-btn{padding:0.45em 0.9em;background:#262f3f;color:#e2e8f0;border:2px solid transparent;border-radius:0.45em;font-size:0.9em;cursor:pointer;user-select:none}' +
            '.devlog-btn:hover{background:#323e54}' +
            '.devlog-btn.focus{background:#fff;color:#111;border-color:#46c1ff;box-shadow:0 0 0.8em rgba(70,193,255,0.6)}' +
            '.devlog-btn--danger{background:#4a2024;color:#feb2b2}' +
            '.devlog-btn--danger.focus{background:#e53e3e;color:#fff;border-color:#fff}' +
            '.devlog-textarea{flex:1;width:100%;box-sizing:border-box;background:#0b0e14;color:#7ee787;font-family:monospace;font-size:13px;line-height:1.45;border:none;outline:none;resize:none;padding:0.9em 1.2em;white-space:pre;overflow:auto}' +
            '#devlog-fab{position:fixed;bottom:70px;right:18px;z-index:9998;background:#c53030;color:#fff;width:48px;height:48px;display:flex;align-items:center;justify-content:center;border-radius:50%;font-weight:700;font-size:13px;box-shadow:0 3px 10px rgba(0,0,0,0.6);cursor:pointer;user-select:none}' +
            '#devlog-fab-badge{position:absolute;top:-4px;right:-4px;min-width:18px;height:18px;padding:0 4px;border-radius:9px;background:#f6e05e;color:#111;font-size:11px;font-weight:800;line-height:18px;text-align:center;display:none}';
        (document.head || document.documentElement).appendChild(style);
    }

    function closeDevLog() {
        if (refreshTimer) { clearInterval(refreshTimer); refreshTimer = null; }
        sourceBtnEl = null;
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
        title.textContent = 'Dev Log (' + logBuffer.length + ')' + (imported ? ' · подобрано ' + imported : '');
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
            title.textContent = 'Dev Log (' + logBuffer.length + ')' + (filterSource === 'all' ? '' : ' · ' + filterSource);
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
        var clearBtn = makeActionButton('Очистить', 'devlog-btn--danger', function () {
            window.DevLog.clear();
            title.textContent = 'Dev Log (0)';
        });

        toolbar.appendChild(filterBtn);
        toolbar.appendChild(sourceBtnEl);
        toolbar.appendChild(metaBtn);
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
            title.textContent = 'Dev Log (' + logBuffer.length + ')'
                + (filterSource === 'all' ? '' : ' · ' + filterSource);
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
            updateSourceButton();
            updateFabBadge();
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
            refreshViewer();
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

        console.log('[DevLog] Готов (v' + PLUGIN_VERSION + ')');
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
