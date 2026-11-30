/**
 * DevLog — экранная консоль разработчика для Lampa (ES5, совместимо со старыми Smart TV)
 * Перехватывает console.log/warn/error/info/debug и глобальные ошибки,
 * поддерживает управление с пульта ТВ (Lampa.Controller), мыши и сенсора.
 */
(function () {
    'use strict';

    if (window.__lampa_devlog_plugin__) return;
    window.__lampa_devlog_plugin__ = true;

    var PLUGIN_VERSION = '2.0.0';
    var MAX_LOGS = 2000;
    var logBuffer = [];
    var errorCount = 0;

    var filterType = 'all'; // 'all', 'error', 'warn', 'info', 'log', 'debug'
    var hideMeta = false;
    var catchGlobalErrors = true;

    var viewerContainer = null;
    var viewerPre = null;
    var prevControllerName = 'content';
    var fabEl = null;
    var fabBadgeEl = null;
    var menuItemEl = null;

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

    function updateFabBadge() {
        if (!fabBadgeEl) return;
        if (errorCount > 0) {
            fabBadgeEl.style.display = 'block';
            fabBadgeEl.textContent = errorCount > 99 ? '99+' : String(errorCount);
        } else {
            fabBadgeEl.style.display = 'none';
        }
    }

    function buildFormattedLogs() {
        var out = [];
        for (var i = 0; i < logBuffer.length; i++) {
            var entry = logBuffer[i];
            if (filterType !== 'all' && entry.type !== filterType) continue;
            if (hideMeta) {
                out.push(entry.text);
            } else {
                out.push('[' + entry.time + '] [' + entry.type.toUpperCase() + '] ' + entry.text);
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

    function addLog(type, argsLike) {
        var args = Array.prototype.slice.call(argsLike);
        var parts = [];
        for (var i = 0; i < args.length; i++) {
            parts.push(formatArg(args[i]));
        }
        var text = parts.join(' ');
        var time = formatTime(new Date());

        logBuffer.push({ time: time, type: type, text: text });
        if (logBuffer.length > MAX_LOGS) logBuffer.shift();

        if (type === 'error') {
            errorCount++;
            updateFabBadge();
        }

        if (viewerPre) refreshViewer();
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
            document.body.appendChild(a);
            a.click();
            setTimeout(function () {
                if (a.parentNode) a.parentNode.removeChild(a);
                URL.revokeObjectURL(url);
            }, 300);
            if (window.Lampa && Lampa.Noty) Lampa.Noty.show('Скачивание лога началось');
        } catch (e) {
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
        if (!viewerContainer) return;
        if (viewerContainer.parentNode) viewerContainer.parentNode.removeChild(viewerContainer);
        viewerContainer = null;
        viewerPre = null;
        window._devLogTextArea = null;
        if (window.Lampa && Lampa.Controller) {
            Lampa.Controller.toggle(prevControllerName || 'content');
        }
    }

    function makeActionButton(label, extraClass, onClick) {
        var btn = document.createElement('div');
        btn.className = 'devlog-btn selector' + (extraClass ? ' ' + extraClass : '');
        btn.textContent = label;
        btn.addEventListener('click', onClick);
        btn.addEventListener('hover:enter', onClick);
        return btn;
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

        var container = document.createElement('div');
        container.className = 'devlog-activity';

        var header = document.createElement('div');
        header.className = 'devlog-header';
        var title = document.createElement('div');
        title.className = 'devlog-title';
        title.textContent = 'Dev Log (' + logBuffer.length + ')';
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
            refreshViewer();
        });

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

        if (window.Lampa && Lampa.Controller) {
            var lastFocused = filterBtn;
            var selectors = container.querySelectorAll('.selector');
            for (var i = 0; i < selectors.length; i++) {
                (function (el) {
                    el.addEventListener('hover:focus', function () {
                        lastFocused = el;
                    });
                })(selectors[i]);
            }

            Lampa.Controller.add('devlog_viewer', {
                toggle: function () {
                    Lampa.Controller.collectionSet(container);
                    Lampa.Controller.collectionFocus(lastFocused || filterBtn, container);
                },
                up: function () {
                    if (window.Navigator && Navigator.canmove('up')) Navigator.move('up');
                    else if (viewerPre) viewerPre.scrollTop = Math.max(0, viewerPre.scrollTop - 120);
                },
                down: function () {
                    if (window.Navigator && Navigator.canmove('down')) Navigator.move('down');
                    else if (viewerPre) viewerPre.scrollTop = viewerPre.scrollTop + 120;
                },
                left: function () {
                    if (window.Navigator) Navigator.move('left');
                },
                right: function () {
                    if (window.Navigator) Navigator.move('right');
                },
                back: function () {
                    closeDevLog();
                }
            });
            Lampa.Controller.toggle('devlog_viewer');
        }
    }

    window.DevLog = {
        log: function () { addLog('log', arguments); },
        error: function () { addLog('error', arguments); },
        warn: function () { addLog('warn', arguments); },
        info: function () { addLog('info', arguments); },
        debug: function () { addLog('debug', arguments); },
        clear: function () {
            logBuffer = [];
            errorCount = 0;
            updateFabBadge();
            refreshViewer();
        },
        getLogs: function () { return logBuffer.slice(); },
        add: function (type) {
            var rest = Array.prototype.slice.call(arguments, 1);
            addLog(type || 'log', rest);
        },
        open: openDevLog,
        close: closeDevLog
    };

    function syncFab() {
        var show = window.Lampa && Lampa.Storage ? (Lampa.Storage.field('devlog_show_fab') !== false) : true;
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
            if (Lampa.Storage.field('devlog_show_menu') === false) {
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

        catchGlobalErrors = Lampa.Storage.field('devlog_catch_errors') !== false;
        injectStyles();
        registerSettings();
        syncFab();

        if (Lampa.Storage.field('devlog_show_menu') !== false) {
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
