/**
 * Плагин экспорта и импорта закладок / избранного / истории Lampa в JSON
 * Поддерживает скачивание файла, копирование в буфер, просмотр со статистикой,
 * а также импорт из файла или буфера (с объединением или полной заменой).
 */
(function () {
    'use strict';

    // 1.2.3.4 — маркер, чтобы Lampa не дописывала лишние query-параметры при вставке как data:URL
    if (window.__lampa_export_favorites__) return;
    window.__lampa_export_favorites__ = true;

    var PLUGIN_VERSION = '2.0.1';

    /* ── Журнал: пишем и в консоль, и в общий буфер window.LAMPA_LOGS,
     * чтобы DevLog мог показывать записи только этого плагина ── */
    var LOG_PLUGIN = 'Export';
    var LOG_PREFIX = '[Export]';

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


    var ICON_HEAD =
        '<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">' +
        '<path d="M6 3h12a2 2 0 0 1 2 2v16l-8-3.6L4 21V5a2 2 0 0 1 2-2zm5 4v4H8l4 4 4-4h-3V7h-2z" fill="currentColor"/>' +
        '</svg>';

    var ICON_SETTINGS =
        '<svg viewBox="0 0 39 39" fill="none" xmlns="http://www.w3.org/2000/svg">' +
        '<path d="M9 5h21a3 3 0 0 1 3 3v26l-13.5-6L6 34V8a3 3 0 0 1 3-3z" stroke="white" stroke-width="3" stroke-linejoin="round"/>' +
        '<path d="M19.5 11v10m0 0l-4-4m4 4l4-4" stroke="white" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>' +
        '</svg>';

    var CATEGORY_LABELS = {
        card: 'Всего карточек в базе',
        book: 'Закладки',
        like: 'Нравится',
        wath: 'Посмотреть позже',
        history: 'История просмотров',
        look: 'Смотрю',
        viewed: 'Просмотрено',
        scheduled: 'Запланировано',
        continued: 'Продолжить',
        thrown: 'Брошено'
    };

    function getActiveControllerName() {
        try {
            var enabled = Lampa.Controller.enabled();
            if (enabled && enabled.name) return enabled.name;
        } catch (e) {}
        return 'content';
    }

    function getData() {
        var raw = Lampa.Storage.get('favorite', {});
        if (typeof raw === 'string') {
            try {
                raw = JSON.parse(raw);
            } catch (e) {
                logWarn('Закладки в Storage хранятся строкой и не разбираются как JSON', { error: e.message });
                raw = {};
            }
        }
        if (!raw || typeof raw !== 'object') raw = {};
        return raw;
    }

    function asJson(customData) {
        return JSON.stringify(customData || getData(), null, 2);
    }

    function getStats(data) {
        var d = data || getData();
        var keys = ['card', 'book', 'like', 'wath', 'history', 'look', 'viewed', 'scheduled', 'continued', 'thrown'];
        var stats = [];
        for (var i = 0; i < keys.length; i++) {
            var k = keys[i];
            if (Object.prototype.toString.call(d[k]) === '[object Array]') {
                stats.push({ key: k, label: CATEGORY_LABELS[k] || k, count: d[k].length });
            }
        }
        return stats;
    }

    function fallbackCopy(text, onOk, onFail) {
        var ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.left = '-9999px';
        ta.style.top = '0';
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        var ok = false;
        try {
            ok = document.execCommand('copy');
        } catch (e) {
            ok = false;
        }
        document.body.removeChild(ta);
        if (ok) {
            logDebug('Скопировано через execCommand');
            onOk();
        } else {
            logWarn('execCommand copy недоступен');
            onFail();
        }
    }

    function copyText(text) {
        var onOk = function () {
            logInfo('JSON скопирован в буфер обмена', { bytes: text ? text.length : 0 });
            Lampa.Noty.show('Скопировано в буфер обмена');
        };
        var onFail = function () {
            logError('Не удалось скопировать JSON в буфер обмена');
            Lampa.Noty.show('Не удалось скопировать в буфер');
        };

        if (Lampa.Utils && typeof Lampa.Utils.copyTextToClipboard === 'function') {
            Lampa.Utils.copyTextToClipboard(text, onOk, function () {
                logWarn('Lampa.Utils.copyTextToClipboard не сработал — пробуем запасной способ');
                fallbackCopy(text, onOk, onFail);
            });
        } else if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(text).then(onOk, function () {
                logWarn('navigator.clipboard не сработал — пробуем запасной способ');
                fallbackCopy(text, onOk, onFail);
            });
        } else {
            logDebug('Clipboard API недоступен — только execCommand');
            fallbackCopy(text, onOk, onFail);
        }
    }

    function downloadJson(customData, suffix) {
        try {
            var json = asJson(customData);
            var blob = new Blob([json], { type: 'application/json;charset=utf-8' });
            var url = URL.createObjectURL(blob);
            var a = document.createElement('a');
            var dateStr = new Date().toISOString().slice(0, 10);
            a.href = url;
            a.download = 'lampa-favorites' + (suffix ? '-' + suffix : '') + '-' + dateStr + '.json';
            document.body.appendChild(a);
            a.click();
            setTimeout(function () {
                if (a.parentNode) a.parentNode.removeChild(a);
                URL.revokeObjectURL(url);
            }, 300);
            logInfo('Экспорт в файл', {
                file: a.download,
                bytes: json.length,
                cards: (customData && customData.card) ? customData.card.length : undefined
            });
            Lampa.Noty.show('Скачивание файла началось');
        } catch (e) {
            logError('Ошибка скачивания файла', { error: e.message });
            Lampa.Noty.show('Ошибка скачивания: ' + e.message);
        }
    }

    function mergeFavoriteData(current, incoming) {
        var result = {};
        var k;
        for (k in current) {
            if (Object.prototype.hasOwnProperty.call(current, k)) {
                result[k] = Object.prototype.toString.call(current[k]) === '[object Array]' ? current[k].slice() : current[k];
            }
        }

        // Объединяем массив карточек без дублей по id
        var existingCards = Object.prototype.toString.call(result.card) === '[object Array]' ? result.card.slice() : [];
        var seenIds = {};
        var i, item;
        for (i = 0; i < existingCards.length; i++) {
            if (existingCards[i] && existingCards[i].id != null) {
                seenIds[String(existingCards[i].id)] = true;
            }
        }
        if (Object.prototype.toString.call(incoming.card) === '[object Array]') {
            for (i = 0; i < incoming.card.length; i++) {
                item = incoming.card[i];
                if (item && item.id != null && !seenIds[String(item.id)]) {
                    existingCards.push(item);
                    seenIds[String(item.id)] = true;
                }
            }
        }
        result.card = existingCards;

        // Объединяем списки ID по категориям
        for (k in incoming) {
            if (!Object.prototype.hasOwnProperty.call(incoming, k) || k === 'card') continue;
            if (Object.prototype.toString.call(incoming[k]) === '[object Array]') {
                var list = Object.prototype.toString.call(result[k]) === '[object Array]' ? result[k].slice() : [];
                for (i = 0; i < incoming[k].length; i++) {
                    if (list.indexOf(incoming[k][i]) === -1) {
                        list.push(incoming[k][i]);
                    }
                }
                result[k] = list;
            } else if (typeof result[k] === 'undefined') {
                result[k] = incoming[k];
            }
        }
        return result;
    }

    function applyImportedJson(jsonText, mode, restoreController) {
        var parsed;
        try {
            parsed = JSON.parse(jsonText);
        } catch (e) {
            logError('Импорт: ошибка разбора JSON', { error: e.message, bytes: jsonText ? jsonText.length : 0 });
            Lampa.Noty.show('Ошибка разбора JSON: проверьте формат данных');
            if (restoreController) Lampa.Controller.toggle(restoreController);
            return;
        }

        if (!parsed || typeof parsed !== 'object' || Object.prototype.toString.call(parsed) === '[object Array]') {
            logWarn('Импорт: неверный формат JSON (ожидался объект)');
            Lampa.Noty.show('Неверный формат: ожидается JSON-объект закладок Lampa');
            if (restoreController) Lampa.Controller.toggle(restoreController);
            return;
        }

        var nextData = mode === 'replace' ? parsed : mergeFavoriteData(getData(), parsed);
        Lampa.Storage.set('favorite', nextData);

        try {
            if (Lampa.Favorite && typeof Lampa.Favorite.read === 'function') {
                Lampa.Favorite.read();
            }
        } catch (e2) {}

        var count = (nextData.card && nextData.card.length) ? nextData.card.length : 0;
        logInfo('Импорт закладок завершён', {
            mode: mode,
            cards: count,
            incoming: (parsed.card && parsed.card.length) ? parsed.card.length : 0
        });
        Lampa.Noty.show('Импорт завершён! Карточек в базе: ' + count);
        if (restoreController) Lampa.Controller.toggle(restoreController);
    }

    function askImportModeAndApply(jsonText, prevController) {
        Lampa.Select.show({
            title: 'Режим импорта закладок',
            items: [
                { title: 'Объединить с текущими закладками', mode: 'merge' },
                { title: 'Заменить текущие закладки полностью', mode: 'replace' }
            ],
            onSelect: function (item) {
                logDebug('Выбран режим импорта: ' + item.mode);
                applyImportedJson(jsonText, item.mode, prevController);
            },
            onBack: function () {
                Lampa.Controller.toggle(prevController);
            }
        });
    }

    function importFromText(prevController) {
        if (!Lampa.Input || typeof Lampa.Input.edit !== 'function') {
            Lampa.Noty.show('Поле ввода недоступно на этом устройстве');
            Lampa.Controller.toggle(prevController);
            return;
        }
        logDebug('Импорт из текста: открыто поле ввода');
        Lampa.Input.edit(
            {
                title: 'Вставьте JSON закладок',
                value: '',
                free: true,
                nosave: true,
                nomic: true
            },
            function (val) {
                var trimmed = (val || '').trim();
                if (!trimmed) {
                    logWarn('Импорт из текста: пустой ввод');
                    Lampa.Controller.toggle(prevController);
                    return;
                }
                logInfo('Импорт из текста: получено ' + trimmed.length + ' символов');
                askImportModeAndApply(trimmed, prevController);
            }
        );
    }

    function importFromFile(prevController) {
        var input = document.createElement('input');
        input.type = 'file';
        input.accept = '.json,application/json';
        input.style.display = 'none';
        document.body.appendChild(input);

        var cleaned = false;
        function cleanup() {
            if (cleaned) return;
            cleaned = true;
            if (input.parentNode) input.parentNode.removeChild(input);
        }

        input.addEventListener('change', function () {
            var file = input.files && input.files[0];
            cleanup();
            if (!file) {
                logWarn('Импорт из файла: файл не выбран');
                Lampa.Controller.toggle(prevController);
                return;
            }
            logInfo('Импорт из файла', { name: file.name, size: file.size });
            var reader = new FileReader();
            reader.onload = function (ev) {
                var content = ev.target && ev.target.result ? String(ev.target.result) : '';
                askImportModeAndApply(content, prevController);
            };
            reader.onerror = function () {
                logError('Импорт: файл не прочитан', { name: file.name });
                Lampa.Noty.show('Не удалось прочитать выбранный файл');
                Lampa.Controller.toggle(prevController);
            };
            reader.readAsText(file);
        });

        Lampa.Controller.toggle(prevController);
        input.click();
    }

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

    function showJsonModal(prevController) {
        var data = getData();
        var json = asJson(data);
        var stats = getStats(data);
        logInfo('Открыт просмотр JSON закладок', { bytes: json.length, categories: stats.length });

        var statsHtml = '<div style="display:flex;flex-wrap:wrap;gap:0.5em;margin-bottom:0.8em;">';
        if (stats.length) {
            for (var i = 0; i < stats.length; i++) {
                statsHtml +=
                    '<div style="padding:0.35em 0.7em;background:rgba(255,255,255,0.08);border-radius:0.4em;font-size:0.9em;">' +
                    stats[i].label + ': <b>' + stats[i].count + '</b>' +
                    '</div>';
            }
        } else {
            statsHtml += '<div style="opacity:0.65;">Закладки пока пусты</div>';
        }
        statsHtml += '</div>';

        var html = $(
            '<div style="padding:0.5em;">' +
                statsHtml +
                '<textarea readonly style="width:100%;height:45vh;font-family:monospace;' +
                'font-size:12px;background:#141414;color:#e6edf3;border:1px solid #444;border-radius:6px;' +
                'padding:0.7em;box-sizing:border-box;resize:none;"></textarea>' +
            '</div>'
        );
        var ta = html.find('textarea');
        ta.val(json);
        ta.on('focus click', function () { this.select(); });

        Lampa.Modal.open({
            title: 'Закладки JSON',
            html: html,
            size: 'large',
            buttons: [
                {
                    name: 'Скопировать',
                    onSelect: function () {
                        copyText(json);
                    }
                },
                {
                    name: 'Скачать .json',
                    onSelect: function () {
                        downloadJson(data);
                    }
                },
                {
                    name: 'Закрыть',
                    onSelect: function () {
                        Lampa.Modal.close();
                        Lampa.Controller.toggle(prevController);
                    }
                }
            ],
            onBack: function () {
                Lampa.Modal.close();
                Lampa.Controller.toggle(prevController);
            }
        });
    }

    function buildCategorySubset(categoryKey) {
        var data = getData();
        var ids = Object.prototype.toString.call(data[categoryKey]) === '[object Array]' ? data[categoryKey] : [];
        var idMap = {};
        var i;
        for (i = 0; i < ids.length; i++) idMap[String(ids[i])] = true;

        var cards = [];
        if (Object.prototype.toString.call(data.card) === '[object Array]') {
            for (i = 0; i < data.card.length; i++) {
                var c = data.card[i];
                if (c && idMap[String(c.id)]) cards.push(c);
            }
        }
        var out = { card: cards };
        out[categoryKey] = ids.slice();
        return out;
    }

    function openCategoryExportMenu(prevController) {
        var data = getData();
        var items = [];
        var keys = ['book', 'like', 'wath', 'history', 'viewed', 'look', 'scheduled'];
        for (var i = 0; i < keys.length; i++) {
            var k = keys[i];
            var arr = Object.prototype.toString.call(data[k]) === '[object Array]' ? data[k] : [];
            items.push({
                title: (CATEGORY_LABELS[k] || k) + ' (' + arr.length + ')',
                categoryKey: k
            });
        }

        logDebug('Открыт выбор раздела для экспорта', { categories: items.length });
        Lampa.Select.show({
            title: 'Экспорт отдельного раздела',
            items: items,
            onSelect: function (item) {
                var subset = buildCategorySubset(item.categoryKey);
                Lampa.Controller.toggle(prevController);
                downloadJson(subset, item.categoryKey);
            },
            onBack: function () {
                Lampa.Controller.toggle(prevController);
            }
        });
    }

    function openMenu() {
        var prevController = getActiveControllerName();
        logInfo('Открыто меню экспорта/импорта закладок');
        Lampa.Select.show({
            title: 'Экспорт и импорт закладок',
            items: [
                { title: 'Скачать все закладки (.json)', action: 'download' },
                { title: 'Экспортировать отдельный раздел (.json)', action: 'category' },
                { title: 'Скопировать JSON в буфер', action: 'copy' },
                { title: 'Показать JSON и статистику', action: 'show' },
                { title: 'Импорт из файла (.json)', action: 'import_file' },
                { title: 'Импорт из текста JSON', action: 'import_text' }
            ],
            onSelect: function (a) {
                if (a.action === 'download') {
                    Lampa.Controller.toggle(prevController);
                    downloadJson();
                } else if (a.action === 'category') {
                    openCategoryExportMenu(prevController);
                } else if (a.action === 'copy') {
                    Lampa.Controller.toggle(prevController);
                    copyText(asJson());
                } else if (a.action === 'show') {
                    showJsonModal(prevController);
                } else if (a.action === 'import_file') {
                    importFromFile(prevController);
                } else if (a.action === 'import_text') {
                    importFromText(prevController);
                }
            },
            onBack: function () {
                Lampa.Controller.toggle(prevController);
            }
        });
    }

    function registerSettings() {
        if (!Lampa.SettingsApi) return;
        try {
            Lampa.SettingsApi.addComponent({
                component: 'export_favorites',
                icon: ICON_SETTINGS,
                name: 'Экспорт закладок',
                after: 'more'
            });

            Lampa.SettingsApi.addParam({
                component: 'export_favorites',
                param: { name: 'export_fav_open_menu', type: 'button' },
                field: {
                    name: 'Открыть меню экспорта / импорта',
                    description: 'Скачивание, копирование, просмотр и восстановление закладок и истории'
                },
                onChange: function () {
                    openMenu();
                }
            });

            Lampa.SettingsApi.addParam({
                component: 'export_favorites',
                param: { name: 'export_fav_head_icon', type: 'trigger', 'default': true },
                field: {
                    name: 'Иконка в верхней панели',
                    description: 'Показывать кнопку быстрого экспорта в шапке Lampa'
                },
                onChange: function (val) {
                    var show = val === true || val === 'true';
                    logInfo('Настройка «Иконка в верхней панели»: ' + show);
                    if (headButtonEl) {
                        headButtonEl.css('display', show ? '' : 'none');
                    }
                }
            });
        } catch (e) {}
    }

    var headButtonEl = null;

    function init() {
        if (Lampa.Manifest) {
            Lampa.Manifest.plugins = {
                type: 'other',
                version: PLUGIN_VERSION,
                name: 'Экспорт и импорт закладок',
                description: 'Резервное копирование и восстановление избранного, закладок и истории в JSON'
            };
        }

        if (Lampa.Head && typeof Lampa.Head.addIcon === 'function') {
            headButtonEl = Lampa.Head.addIcon(ICON_HEAD, openMenu);
            if (headButtonEl && !readFlag('export_fav_head_icon', true)) {
                headButtonEl.css('display', 'none');
            }
        }

        registerSettings();
        logInfo('Плагин запущен', { version: PLUGIN_VERSION, headIcon: !!headButtonEl });
    }

    function waitForLampa() {
        if (window.Lampa && window.Lampa.Storage && window.Lampa.Listener) {
            if (window.appready) init();
            else {
                Lampa.Listener.follow('app', function (e) {
                    if (e.type === 'ready') init();
                });
            }
        } else {
            setTimeout(waitForLampa, 200);
        }
    }

    waitForLampa();
})();
