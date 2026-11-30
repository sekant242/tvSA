/**
 * Тестовый и диагностический плагин для Lampa
 * Проверяет корректную загрузку плагинов, работу меню, модальных окон, контроллера и уведомлений.
 */
(function () {
    'use strict';

    if (window.__lampa_test_plugin__) return;
    window.__lampa_test_plugin__ = true;

    var PLUGIN_VERSION = '1.1.1';

    /* ── Журнал: пишем и в консоль, и в общий буфер window.LAMPA_LOGS,
     * чтобы DevLog мог показывать записи только этого плагина ── */
    var LOG_PLUGIN = 'Test';
    var LOG_PREFIX = '[Test]';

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

    var ICON_SVG =
        '<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">' +
        '<path d="M9 3h6v2l-1 1v4.3l4.6 7.7A2 2 0 0 1 16.9 21H7.1a2 2 0 0 1-1.7-3L10 10.3V6L9 5V3zm2 3v4.8L7.3 17h9.4L13 10.8V6h-2z" fill="currentColor"/>' +
        '</svg>';

    function escapeHtml(str) {
        return String(str == null ? '' : str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function getDiagnostics() {
        logDebug('Сбор диагностики окружения');
        var L = window.Lampa;
        var version = (L.Manifest && L.Manifest.app_version) ? L.Manifest.app_version : 'неизвестно';
        var platform = 'browser';
        try {
            if (L.Platform && typeof L.Platform.get === 'function') {
                platform = L.Platform.get() || 'browser';
            }
        } catch (e) {}

        var screenMode = 'Desktop / Browser';
        try {
            if (L.Platform && typeof L.Platform.screen === 'function') {
                if (L.Platform.screen('tv')) screenMode = 'TV (пульт)';
                else if (L.Platform.screen('mobile')) screenMode = 'Mobile (сенсор)';
            }
        } catch (e2) {}

        var pluginsCount = (L.Manifest && L.Manifest.plugins && L.Manifest.plugins.length) ? L.Manifest.plugins.length : 0;
        var resolution = window.innerWidth + ' × ' + window.innerHeight;

        return [
            ['Версия Lampa', version],
            ['Платформа', platform],
            ['Режим экрана', screenMode],
            ['Разрешение окна', resolution],
            ['Загружено плагинов', String(pluginsCount)],
            ['User-Agent', navigator.userAgent || '—']
        ];
    }

    function openTestModal() {
        var L = window.Lampa;
        var prevController = (L.Controller && L.Controller.enabled()) ? L.Controller.enabled().name : 'content';

        logInfo('Открыт экран диагностики', { version: PLUGIN_VERSION });

        if (L.Noty && typeof L.Noty.show === 'function') {
            L.Noty.show('Тестовый плагин работает корректно!');
        }

        if (!L.Modal || typeof L.Modal.open !== 'function' || typeof $ === 'undefined') {
            logWarn('Lampa.Modal или jQuery недоступны — диагностика только уведомлением');
            return;
        }

        var rows = getDiagnostics();
        for (var r = 0; r < rows.length; r++) {
            logDebug('Диагностика: ' + rows[r][0], { value: rows[r][1] });
        }
        var htmlStr = '<div style="padding:0.5em 0.2em;line-height:1.6;">';
        for (var i = 0; i < rows.length; i++) {
            htmlStr +=
                '<div style="padding:0.45em 0.6em;margin-bottom:0.35em;background:rgba(255,255,255,0.06);border-radius:0.5em;word-break:break-word;">' +
                '<span style="opacity:0.65;">' + escapeHtml(rows[i][0]) + ':</span> ' +
                '<b>' + escapeHtml(rows[i][1]) + '</b>' +
                '</div>';
        }
        htmlStr += '</div>';

        L.Modal.open({
            title: 'Диагностика плагина v' + PLUGIN_VERSION,
            html: $(htmlStr),
            size: 'medium',
            buttons: [
                {
                    name: 'Проверить уведомление',
                    onSelect: function () {
                        logInfo('Проверка Lampa.Noty: уведомление отправлено');
                        L.Noty.show('Уведомление Lampa.Noty успешно доставлено!');
                    }
                },
                {
                    name: 'Закрыть',
                    onSelect: function () {
                        L.Modal.close();
                        L.Controller.toggle(prevController);
                    }
                }
            ],
            onBack: function () {
                L.Modal.close();
                L.Controller.toggle(prevController);
            }
        });
    }

    var menuAdded = false;
    function tryAddMenu() {
        if (menuAdded) return true;
        var L = window.Lampa;
        if (!L || !L.Menu || typeof L.Menu.addButton !== 'function') return false;
        if (typeof $ !== 'undefined' && !$('.menu').length) return false;

        var btn = L.Menu.addButton(ICON_SVG, 'Тест', openTestModal);
        if (btn && btn.attr) btn.attr('data-action', 'tvsa_test');
        menuAdded = true;
        logDebug('Кнопка «Тест» добавлена в главное меню');
        return true;
    }

    function startPlugin() {
        var L = window.Lampa;
        if (L.Manifest) {
            L.Manifest.plugins = {
                type: 'other',
                version: PLUGIN_VERSION,
                name: 'Тест плагина',
                description: 'Проверка подключения плагинов и диагностика окружения Lampa'
            };
        }

        if (!tryAddMenu()) {
            var attempts = 0;
            logDebug('Меню ещё не готово — ждём появления .menu');
            var timer = setInterval(function () {
                if (tryAddMenu()) {
                    clearInterval(timer);
                    return;
                }
                if (++attempts >= 40) {
                    clearInterval(timer);
                    logError('Не удалось добавить кнопку в меню за 12 секунд');
                }
            }, 300);
        }

        logInfo('Плагин запущен', { version: PLUGIN_VERSION });
    }

    function waitForLampa() {
        if (window.Lampa && window.Lampa.Listener) {
            if (window.appready) {
                startPlugin();
            } else {
                window.Lampa.Listener.follow('app', function (e) {
                    if (e.type === 'ready') startPlugin();
                });
            }
        } else {
            setTimeout(waitForLampa, 200);
        }
    }

    waitForLampa();
})();
