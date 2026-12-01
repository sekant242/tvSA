/**
 * Магазин плагинов tvSA для Lampa (v1.0.1)
 *
 * Каталог моих плагинов в виде магазина приложений:
 *  • карточки с иконками, версией, категорией и описанием;
 *  • установленные помечены галочкой и плашкой «Установлено»;
 *  • установка/удаление прямо из магазина (через Lampa.Plugins);
 *  • подробная страница плагина: описание, «что внутри», ссылка, действия;
 *  • поиск и фильтры по категориям;
 *  • своя индексная навигация — стрелки, OK, долгое OK.
 */
(function () {
    'use strict';

    if (window.__lampa_tvsa_store__) return;
    window.__lampa_tvsa_store__ = true;

    var PLUGIN_VERSION = '1.0.1';

    /* ── Журнал: пишем и в консоль, и в общий буфер window.LAMPA_LOGS,
     * чтобы DevLog мог показывать записи только этого плагина ── */
    var LOG_PLUGIN = 'Store';
    var LOG_PREFIX = '[Store]';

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

    var SCREEN_LIST = 'store_list';
    var SCREEN_APP = 'store_app';
    var STYLE_ID = 'lampa-store-styles';
    var BASE = 'https://sekant242.github.io/tvSA/';

    var K = {
        showDesc: 'store_show_description',
        startInstalled: 'store_start_installed',
        search: 'store_last_search'
    };

    // =========================================================================
    // КАТАЛОГ
    // =========================================================================
    var CATALOG = [
        {
            id: 'wap',
            file: 'ladd/wap.js',
            name: 'Телефон и WAP',
            version: '2.1.0',
            author: 'tvSA',
            cat: 'Медиа',
            emoji: '📱',
            color: '#4ee1a0',
            flag: '__lampa_wap_plugin__',
            tagline: 'Телефон / планшет, закладки, игры и WAP',
            short: 'Автоопределение смартфон/планшет, раздельные цвета и корпуса, закладки внутри экрана, 20 игр и WAP.',
            desc: 'Лаунчер мобильного устройства с автоопределением ориентации: вертикальный смартфон на портретных '
                + 'экранах и широкий горизонтальный планшет на ТВ и мониторах. Оформление разделено на 6 цветовых тем '
                + 'и 5 корпусов устройств. Закладки браузера работают прямо внутри интерфейса устройства; также есть '
                + 'калькулятор, заметки, секундомер, календарь, фонарик, все 20 игр Games20 и 28 живых WAP-сайтов.',
            features: [
                'Автоопределение экрана: вертикальный смартфон или горизонтальный планшет',
                'Раздельные темы: 6 цветовых палитр и 5 корпусов устройств (Авто/Планшет/Смартфон/Ретро/КПК)',
                'Закладки WAP-браузера прямо внутри интерфейса телефона с правкой, зеркалами и сортировкой',
                'Стандартные приложения: Калькулятор, Заметки, Секундомер, Календарь, Фонарик',
                'Вкладка «Игры»: все 20 игр из Games20 с рекордами и автоподгрузкой модуля',
                'WAP-браузер: 28 живых сайтов (Игры, Картинки, Порталы, Поиск) без ERR_BLOCKED_BY_RESPONSE'
            ],
            open: function () {
                Lampa.Activity.push({ url: '', title: 'Телефон', component: 'wap_phone', app: 'home', page: 1 });
            }
        },
        {
            id: 'museum',
            file: 'ladd/museum.js',
            name: 'Цифровой музей ОС',
            version: '1.1.0',
            author: 'tvSA',
            cat: 'Развлечения',
            emoji: '🏛',
            color: '#f6c453',
            flag: '__lampa_museum_plugin__',
            tagline: '48 браузерных ОС + автопроверка устройства',
            short: 'Интерактивный музей ОС с проверкой устройства: несовместимые ОС сами уходят в «Не запустятся».',
            desc: 'Лаунчер-музей реальных браузерных операционных систем и эмуляторов с автоматической проверкой '
                + 'устройства при открытии (WebAssembly, BigInt, WebGL, HTTPS/ServiceWorker, версия движка, ОЗУ и CPU). '
                + 'Несовместимые системы автоматически переносятся в категорию «🚫 Не запустятся» с явной пометкой и причиной. '
                + 'Внутри: Windows (1.01–11 и ReactOS), DOS, Linux/Unix, Mac и Amiga, Android-x86, BeOS, Haiku, KolibriOS, '
                + 'SerenityOS, Redox, daedalOS и отдельный зал «Шуточные ОС» (Windows 96, Windows 93, Poolsuite, OS13k, FakeUpdate).',
            features: [
                'Автопроверка устройства при открытии (WASM, BigInt, WebGL, HTTPS/SW, ОЗУ, CPU, движок)',
                'Категория «🚫 Не запустятся» с автоматическим переносом и пометкой причины на карточке',
                '48 проверенных живых браузерных ОС от 1979 до 2026 года',
                'Отдельный зал «🤡 Шуточные ОС» (Windows 96, Windows 93, Poolsuite, OS13k, FakeUpdate)',
                'Запуск прямо в интерактивном окне, ручная пометка «Не запустилась» и кнопка внешнего браузера'
            ],
            open: function () {
                Lampa.Activity.push({ url: '', title: 'Цифровой музей ОС', component: 'museum_home', cat: 'all', page: 1 });
            }
        },
        {
            id: 'games',
            file: 'ladd/games.js',
            name: 'Игры',
            version: '2.1.1',
            author: 'tvSA',
            cat: 'Развлечения',
            emoji: '🎮',
            color: '#ffc24b',
            flag: '__lampa_games20_plugin__',
            tagline: '20 мини-игр с пульта',
            short: 'Тетрис, 2048, Змейка, Сапёр, Пакман и ещё 15 игр. Рекорды и пауза по долгому OK.',
            desc: 'Сборник из 20 аркадных игр на канвасе. Работает с пульта, клавиатуры, мыши и сенсора. '
                + 'Рекорды сохраняются на устройстве, в игре есть панель со счётом и пауза с меню.',
            features: [
                '20 игр: от Тетриса до Сокобана',
                'Сетка карточек с иконками и рекордами',
                'Пауза по долгому OK',
                'Сохранение рекордов и уведомление о новом',
                'Экранные кнопки для телефона',
                'Управление: пульт, WASD, мышь, свайпы'
            ],
            open: function () {
                Lampa.Activity.push({ url: '', title: 'Игры', component: 'games20_list' });
            }
        },
        {
            id: 'horror',
            file: 'ladd/horror.js',
            name: 'Ужасы',
            version: '4.6.1',
            author: 'tvSA',
            cat: 'Развлечения',
            emoji: '🎃',
            color: '#ff6b6b',
            flag: '__horror_unified__',
            tagline: 'Каталог фильмов ужасов',
            short: 'Отдельный раздел с фильмами ужасов, фильтрами и кнопкой «Испугай меня».',
            desc: 'Добавляет в Lampa раздел «Ужасы»: 100 фильмов, свои фильтры по году и рейтингу, '
                + 'пагинация и кнопка случайного фильма. Оформление с анимациями, отдельные настройки.',
            features: [
                'Раздел «Ужасы» в меню',
                'Фильтры по году, рейтингу и жанру',
                'Кнопка «Испугай меня» — случайный фильм',
                'Пагинация и бесконечная подгрузка',
                'Настройки оформления раздела'
            ]
        },
        {
            id: 'themes',
            file: 'ladd/themes.js',
            name: 'Оформление',
            version: '2.0.1',
            author: 'tvSA',
            cat: 'Оформление',
            emoji: '🎨',
            color: '#a77bff',
            flag: '__lampa_radical_themes__',
            tagline: '10 тем для карточек',
            short: 'Стекло, неон, кинотеатр, нуар и другие темы. Настройка углов, размера и цвета.',
            desc: 'Меняет вид постеров и фокуса: 10 готовых тем на CSS-переменных, аккуратный акцент вместо '
                + 'белой рамки, тонкая настройка углов и размера постеров. Адаптируется под ТВ, компьютер и телефон.',
            features: [
                '10 тем: от классики до авроры',
                'Акцентная рамка фокуса вместо белой',
                'Углы и размер постеров',
                'Адаптив под ТВ/ПК/телефон',
                'Уважение к prefers-reduced-motion',
                'Кнопка быстрого переключения в шапке'
            ]
        },
        {
            id: 'lite',
            file: 'ladd/lite.js',
            name: 'Оптимизатор',
            version: '2.0.1',
            author: 'tvSA',
            cat: 'Инструменты',
            emoji: '🪶',
            color: '#8fd8ff',
            flag: '__lampa_lite_optimizer__',
            tagline: 'Для слабых ТВ и приставок',
            short: 'Отключает тяжёлые эффекты, ленивые постеры и ограниченный кэш.',
            desc: 'Помогает старым приставкам: убирает тяжёлые анимации, включает ленивую загрузку постеров '
                + 'и ограничивает кэш. Все изменения можно откатить одной кнопкой.',
            features: [
                'Режим экономии для слабых устройств',
                'Ленивая загрузка изображений',
                'Ограниченный кэш постеров',
                'Диагностика устройства',
                'Откат всех изменений'
            ]
        },
        {
            id: 'devlog',
            file: 'ladd/devlog.js',
            name: 'Журнал ошибок',
            version: '2.2.0',
            author: 'tvSA',
            cat: 'Инструменты',
            emoji: '🐞',
            color: '#ff9f43',
            flag: '__lampa_devlog_plugin__',
            tagline: 'Консоль и перехват ошибок',
            short: 'Показывает ошибки плагинов прямо на телевизоре: фильтры по плагину и уровню, поиск, копирование, выгрузка.',
            desc: 'Перехватывает ошибки и предупреждения страницы и собирает записи всех плагинов tvSA в один журнал. '
                + 'Каждая строка помечена плагином, а кнопка «Плагин: …» оставляет только его записи. '
                + 'Есть поиск по журналу, статистика по плагинам и уровням, метки при воспроизведении бага и '
                + 'сохранение журнала между запусками. Удобно, когда нужно понять, почему плагин не работает, без подключения компьютера.',
            features: [
                'Перехват ошибок и console',
                'Метка плагина в каждой записи',
                'Фильтр по плагину и по уровню + поиск',
                'Статистика по плагинам и уровням',
                'Пауза захвата и метки',
                'Сохранение журнала между запусками',
                'Копирование и выгрузка журнала'
            ]
        },
        {
            id: 'export',
            file: 'ladd/export.js',
            name: 'Экспорт и импорт',
            version: '2.0.1',
            author: 'tvSA',
            cat: 'Инструменты',
            emoji: '💾',
            color: '#66e0ff',
            flag: '__lampa_export_favorites__',
            tagline: 'Закладки и история в JSON',
            short: 'Сохраняет закладки, избранное и историю в файл и переносит на другое устройство.',
            desc: 'Экспортирует закладки, избранное и историю просмотров в JSON. Импорт умеет «слить» '
                + 'с текущими данными или заменить их. Показывает статистику перед сохранением.',
            features: [
                'Экспорт по категориям или полностью',
                'Импорт с режимами «слить» и «заменить»',
                'Статистика перед сохранением',
                'Копирование в буфер и файл',
                'Иконка в шапке'
            ]
        },
        {
            id: 'test',
            file: 'ladd/test.js',
            name: 'Диагностика',
            version: '1.1.1',
            author: 'tvSA',
            cat: 'Инструменты',
            emoji: '🧪',
            color: '#b0bec5',
            flag: '__lampa_test_plugin__',
            tagline: 'Проверка, что плагины живы',
            short: 'Мини-плагин: показывает окружение Lampa и проверяет базовые API.',
            desc: 'Маленький диагностический плагин. Показывает версию Lampa, платформу, наличие нужных API '
                + 'и помогает понять, работает ли установка плагинов вообще.',
            features: [
                'Проверка API Lampa',
                'Информация о платформе',
                'Кнопка в меню',
                'Шаблон для своих плагинов'
            ]
        }
    ];

    var CATEGORIES = ['Все', 'Установленные', 'Медиа', 'Развлечения', 'Оформление', 'Инструменты'];

    // =========================================================================
    // ХРАНИЛИЩЕ И СОСТОЯНИЕ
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
        try {
            var raw = localStorage.getItem(name);
            return raw ? JSON.parse(raw) : def;
        } catch (e2) {}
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

    function pluginUrl(entry) { return BASE + entry.file; }

    // список установленных плагинов в Lampa: [{url,status}] или ['url', ...]
    function installedList() {
        var list = [];

        try {
            if (Lampa.Plugins && typeof Lampa.Plugins.get === 'function') list = Lampa.Plugins.get() || [];
        } catch (e) {}

        if (!list.length) {
            var raw = store('plugins', []);
            if (Array.isArray(raw)) list = raw;
        }

        return list;
    }

    function installedEntry(entry) {
        if (entry.flag && window[entry.flag]) return true;

        var file = entry.file;
        var list = installedList();

        for (var i = 0; i < list.length; i++) {
            var item = list[i];
            var url = typeof item === 'string' ? item : (item && item.url) || '';
            if (url && url.indexOf(file) >= 0) return true;
            if (url && url.indexOf(entry.id + '.js') >= 0 && url.indexOf('tvSA') >= 0) return true;
        }

        return false;
    }

    function installedCount() {
        var n = 0;
        for (var i = 0; i < CATALOG.length; i++) if (installedEntry(CATALOG[i])) n++;
        return n;
    }

    // =========================================================================
    // УСТАНОВКА / УДАЛЕНИЕ
    // =========================================================================
    function installPlugin(entry) {
        var url = pluginUrl(entry);

        if (installedEntry(entry)) {
            logDebug('Плагин уже установлен', { id: entry.id, name: entry.name });
            noty(entry.name + ' уже установлен');
            return false;
        }

        logInfo('Установка плагина', { id: entry.id, name: entry.name, url: url });

        try {
            if (Lampa.Plugins && typeof Lampa.Plugins.add === 'function') {
                Lampa.Plugins.add({ url: url, status: 1 });
                logInfo('Плагин установлен через Lampa.Plugins', { id: entry.id, total: installedCount() });
                noty(entry.name + ' — установлено');
                return true;
            }
            logWarn('Lampa.Plugins недоступен — установка в обход', { id: entry.id });
        } catch (e) {
            logError('Ошибка установки через Lampa.Plugins', { id: entry.id, error: e.message });
        }

        // запасной путь для сборок без Lampa.Plugins
        var list = installedList();
        var found = false;

        for (var i = 0; i < list.length; i++) {
            var item = list[i];
            var u = typeof item === 'string' ? item : (item && item.url) || '';
            if (u === url) found = true;
        }

        if (!found) list.push({ url: url, status: 1 });

        save('plugins', list);
        logInfo('Плагин добавлен в список вручную', { id: entry.id, total: list.length });
        noty(entry.name + ' добавлен в список. Перезапустите Lampa');
        return true;
    }

    function removePlugin(entry) {
        var list = installedList();
        var target = null;

        for (var i = 0; i < list.length; i++) {
            var item = list[i];
            var u = typeof item === 'string' ? item : (item && item.url) || '';
            if (u && u.indexOf(entry.file) >= 0) { target = item; break; }
        }

        if (!target) {
            logWarn('Плагин не найден в списке Lampa', { id: entry.id, name: entry.name });
            noty('Плагин не найден в списке Lampa');
            return false;
        }

        logInfo('Удаление плагина', { id: entry.id, name: entry.name });

        try {
            if (Lampa.Plugins && typeof Lampa.Plugins.remove === 'function') {
                Lampa.Plugins.remove(target);
                logInfo('Плагин удалён через Lampa.Plugins', { id: entry.id, total: installedCount() });
                noty(entry.name + ' удалён. Перезапустите Lampa');
                return true;
            }
            logWarn('Lampa.Plugins.remove недоступен — правим список сами', { id: entry.id });
        } catch (e) {
            logError('Ошибка удаления через Lampa.Plugins', { id: entry.id, error: e.message });
        }

        var rest = [];
        for (var j = 0; j < list.length; j++) {
            if (list[j] !== target) rest.push(list[j]);
        }

        save('plugins', rest);
        noty(entry.name + ' удалён. Перезапустите Lampa');
        return true;
    }

    // =========================================================================
    // СТИЛИ
    // =========================================================================
    function baseCSS() {
        return [
            /* общий каркас */
            '.store-screen{display:flex;flex-direction:column;height:100%;width:100%;box-sizing:border-box;padding:1.2em 1.4em 1em;overflow:hidden}',
            '.store-head{display:flex;align-items:baseline;gap:0.8em;flex-wrap:wrap;margin-bottom:0.5em}',
            '.store-title{font-size:1.6em;font-weight:700;letter-spacing:0.01em}',
            '.store-sub{font-size:0.82em;opacity:0.55}',
            '.store-hint{font-size:0.76em;opacity:0.42;margin-left:auto}',
            /* фильтры */
            '.store-chips{display:flex;gap:0.45em;flex-wrap:wrap;margin-bottom:0.7em}',
            '.store-chip{padding:0.4em 0.9em;border-radius:2em;background:rgba(255,255,255,0.07);font-size:0.82em;',
            '  cursor:pointer;border:0.12em solid transparent;white-space:nowrap;transition:background 0.15s ease}',
            '.store-chip.focus{background:rgba(255,255,255,0.18);border-color:#ffffff}',
            '.store-chip--active{background:rgba(255,255,255,0.14);font-weight:600}',
            /* список как в магазине приложений */
            '.store-list{flex:1;min-height:0;overflow-y:auto;padding-right:0.5em}',
            '.store-row{display:flex;align-items:center;gap:0.9em;padding:0.75em 0.9em;margin-bottom:0.55em;',
            '  border-radius:1.1em;background:rgba(255,255,255,0.055);border:0.14em solid transparent;cursor:pointer;',
            '  transition:background 0.15s ease,transform 0.15s ease,border-color 0.15s ease}',
            '.store-row.focus{background:rgba(255,255,255,0.14);border-color:#ffffff;transform:scale(1.01)}',
            '.store-row__icon{position:relative;flex:0 0 auto;width:3.1em;height:3.1em;border-radius:0.95em;',
            '  display:flex;align-items:center;justify-content:center;font-size:1.35em;box-shadow:0 0.4em 1em rgba(0,0,0,0.35)}',
            '.store-row__check{position:absolute;right:-0.3em;bottom:-0.3em;width:1.15em;height:1.15em;border-radius:50%;',
            '  background:#4ee1a0;color:#04240f;font-size:0.62em;display:flex;align-items:center;justify-content:center;',
            '  font-weight:900;box-shadow:0 0 0 0.16em rgba(6,10,14,0.9)}',
            '.store-row__body{min-width:0;flex:1}',
            '.store-row__title{display:flex;align-items:baseline;gap:0.5em;font-size:1.02em;font-weight:600;',
            '  white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
            '.store-row__ver{font-size:0.7em;font-weight:400;opacity:0.45}',
            '.store-row__desc{font-size:0.82em;opacity:0.62;margin-top:0.15em;line-height:1.3;',
            '  display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}',
            'body.store-no-desc .store-row__desc{display:none}',
            '.store-row__meta{display:flex;align-items:center;gap:0.5em;margin-top:0.35em;font-size:0.74em;opacity:0.6}',
            '.store-pill{padding:0.12em 0.55em;border-radius:1em;background:rgba(78,225,160,0.18);color:#8ef2c4;font-size:0.95em}',
            '.store-row__action{flex:0 0 auto;font-size:0.8em;padding:0.45em 1em;border-radius:2em;',
            '  background:rgba(255,255,255,0.14);white-space:nowrap}',
            '.store-row__action--installed{background:transparent;opacity:0.55}',
            '.store-empty{padding:2em;opacity:0.6;line-height:1.5}',
            /* страница плагина */
            '.store-app{padding:1.2em 1.4em;overflow-y:auto}',
            '.store-app__top{display:flex;gap:1.2em;align-items:center;margin-bottom:1em}',
            '.store-app__icon{flex:0 0 auto;width:5em;height:5em;border-radius:1.5em;display:flex;align-items:center;',
            '  justify-content:center;font-size:2.4em;box-shadow:0 0.8em 2em rgba(0,0,0,0.45)}',
            '.store-app__name{font-size:1.6em;font-weight:700}',
            '.store-app__tagline{font-size:0.9em;opacity:0.6;margin-top:0.2em}',
            '.store-app__meta{font-size:0.8em;opacity:0.45;margin-top:0.35em}',
            '.store-app__actions{display:flex;gap:0.6em;flex-wrap:wrap;margin:1em 0 1.2em}',
            '.store-btn{padding:0.6em 1.4em;border-radius:2em;background:rgba(255,255,255,0.1);font-size:0.9em;',
            '  cursor:pointer;border:0.14em solid transparent;transition:background 0.15s ease}',
            '.store-btn.focus{background:rgba(255,255,255,0.2);border-color:#ffffff}',
            '.store-btn--primary{background:#3f8cff;color:#fff}',
            '.store-btn--primary.focus{background:#5c9dff}',
            '.store-btn--danger{background:rgba(255,107,107,0.18);color:#ffb3b3}',
            '.store-app__section{font-size:0.8em;text-transform:uppercase;letter-spacing:0.08em;opacity:0.45;margin:1.2em 0 0.5em}',
            '.store-app__text{font-size:0.95em;line-height:1.55;opacity:0.85;margin-bottom:0.8em}',
            '.store-feature{display:flex;gap:0.6em;font-size:0.9em;line-height:1.45;margin-bottom:0.35em;opacity:0.9}',
            '.store-feature__mark{color:#4ee1a0}',
            '.store-app__url{font-size:0.78em;opacity:0.45;word-break:break-all;padding:0.6em 0.8em;',
            '  border-radius:0.7em;background:rgba(255,255,255,0.05);margin-top:0.4em}',
            /* адаптив */
            '@media (max-width:800px){',
            '  .store-screen{padding:0.8em}',
            '  .store-title{font-size:1.3em}',
            '  .store-row{padding:0.6em 0.7em}',
            '  .store-row__icon{width:2.6em;height:2.6em;font-size:1.15em}',
            '  .store-hint{display:none}',
            '  .store-app__icon{width:4em;height:4em;font-size:1.9em}',
            '  .store-app__name{font-size:1.3em}',
            '}',
            '@media (prefers-reduced-motion:reduce){.store-row{transition:none}.store-row.focus{transform:none}}'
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
    // НАВИГАТОР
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
    // ЭКРАН: СПИСОК
    // =========================================================================
    var lastFilter = 'Все';
    var lastSearch = '';

    function StoreListComponent(object) {
        var _this = this;
        var html = document.createElement('div');
        var chipsBox = document.createElement('div');
        var listBox = document.createElement('div');
        var subLine = document.createElement('div');

        var chipNav = new IndexNav([], 1);
        var rowNav = new IndexNav([], 1);
        var zone = 'rows';
        var filter = object && object.filter ? object.filter : lastFilter;
        var search = lastSearch;

        if (readFlag(K.startInstalled, false) && !(object && object.filter)) filter = 'Установленные';

        function matches(entry) {
            if (filter === 'Установленные' && !installedEntry(entry)) return false;
            if (filter !== 'Все' && filter !== 'Установленные' && entry.cat !== filter) return false;

            if (search) {
                var hay = (entry.name + ' ' + entry.short + ' ' + entry.desc + ' ' + entry.tagline + ' ' + entry.cat).toLowerCase();
                if (hay.indexOf(search.toLowerCase()) < 0) return false;
            }

            return true;
        }

        function buildChips() {
            chipsBox.innerHTML = '';
            var items = [];

            for (var i = 0; i < CATEGORIES.length; i++) {
                (function (name) {
                    var el = document.createElement('div');
                    el.className = 'store-chip' + (filter === name ? ' store-chip--active' : '');
                    el.textContent = name;
                    el.addEventListener('click', function () { setFilter(name); });
                    el.addEventListener('hover:enter', function () { setFilter(name); });
                    chipsBox.appendChild(el);
                    items.push(el);
                })(CATEGORIES[i]);
            }

            // поиск и обновление отметок
            var searchEl = document.createElement('div');
            searchEl.className = 'store-chip';
            searchEl.textContent = search ? '🔎 ' + search + ' ✕' : '🔎 Поиск';
            searchEl.addEventListener('click', function () {
                if (search) { search = ''; lastSearch = ''; buildChips(); buildRows(); toRows(); return; }
                askSearch();
            });
            searchEl.addEventListener('hover:enter', function () {
                if (search) { search = ''; lastSearch = ''; buildChips(); buildRows(); toRows(); return; }
                askSearch();
            });
            chipsBox.appendChild(searchEl);
            items.push(searchEl);

            chipNav = new IndexNav(items, 1);
            chipNav.focus(Math.max(0, CATEGORIES.indexOf(filter)), true);
        }

        function setFilter(name) {
            logDebug('Фильтр магазина: ' + name);
            filter = name;
            lastFilter = name;
            buildChips();
            buildRows();
            toRows();
        }

        function askSearch() {
            try {
                Lampa.Input.edit({ title: 'Поиск в магазине', value: '', free: true, nosave: true }, function (value) {
                    if (!value) return;
                    search = String(value).trim();
                    lastSearch = search;
                    logInfo('Поиск в магазине: ' + search);
                    filter = 'Все';
                    buildChips();
                    buildRows();
                    toRows();
                });
            } catch (e) { noty('Ввод недоступен'); }
        }

        function rowFor(entry) {
            var isInstalled = installedEntry(entry);

            var row = document.createElement('div');
            row.className = 'store-row';
            row.setAttribute('data-id', entry.id);

            var icon = document.createElement('div');
            icon.className = 'store-row__icon';
            icon.style.background = 'linear-gradient(145deg,' + entry.color + ',' + shade(entry.color, -35) + ')';
            icon.textContent = entry.emoji;

            if (isInstalled) {
                var check = document.createElement('div');
                check.className = 'store-row__check';
                check.textContent = '✓';
                icon.appendChild(check);
            }

            var body = document.createElement('div');
            body.className = 'store-row__body';

            var title = document.createElement('div');
            title.className = 'store-row__title';
            title.innerHTML = esc(entry.name) + '<span class="store-row__ver">v' + esc(entry.version) + '</span>';

            var desc = document.createElement('div');
            desc.className = 'store-row__desc';
            desc.textContent = readFlag(K.showDesc, true) ? entry.short : entry.tagline;

            var meta = document.createElement('div');
            meta.className = 'store-row__meta';
            meta.innerHTML = esc(entry.cat) + (isInstalled ? ' <span class="store-pill">Установлено</span>' : '');

            body.appendChild(title);
            body.appendChild(desc);
            body.appendChild(meta);

            var action = document.createElement('div');
            action.className = 'store-row__action' + (isInstalled ? ' store-row__action--installed' : '');
            action.textContent = isInstalled ? 'Открыть' : 'Установить';

            row.appendChild(icon);
            row.appendChild(body);
            row.appendChild(action);

            row.addEventListener('click', function () { openDetails(entry.id); });
            row.addEventListener('hover:enter', function () { openDetails(entry.id); });
            row.addEventListener('hover:long', function () {
                if (installedEntry(entry)) removePlugin(entry);
                else installPlugin(entry);
                buildRows();
            });

            return row;
        }

        function buildRows() {
            listBox.innerHTML = '';
            var items = [];

            var visible = CATALOG.filter(matches);

            if (!visible.length) {
                var empty = document.createElement('div');
                empty.className = 'store-empty';
                empty.textContent = search
                    ? 'Ничего не найдено по запросу «' + search + '». Попробуйте другое слово.'
                    : 'В этой категории пока пусто.';
                listBox.appendChild(empty);
            }

            for (var i = 0; i < visible.length; i++) {
                var row = rowFor(visible[i]);
                listBox.appendChild(row);
                items.push(row);
            }

            rowNav = new IndexNav(items, 1);
            rowNav.focus(0, true);
        }

        function updateSub() {
            subLine.textContent = 'Плагины tvSA · установлено ' + installedCount() + ' из ' + CATALOG.length;
        }

        function toRows() {
            zone = 'rows';
            clearFocus(chipsBox);
            if (rowNav.items.length) rowNav.focus(rowNav.index < 0 ? 0 : rowNav.index, true);
        }

        function toChips() {
            zone = 'chips';
            clearFocus(listBox);
            chipNav.focus(chipNav.index < 0 ? 0 : chipNav.index, true);
        }

        function clearFocus(box) {
            var els = box.querySelectorAll('.focus');
            for (var i = 0; i < els.length; i++) els[i].classList.remove('focus');
        }

        function controller() {
            return {
                toggle: function () {
                    if (zone === 'chips') chipNav.focus(chipNav.index < 0 ? 0 : chipNav.index, true);
                    else rowNav.focus(rowNav.index < 0 ? 0 : rowNav.index, true);
                },
                update: function () {},
                up: function () {
                    if (zone === 'chips') return;
                    if (rowNav.move('up') < 0) toChips();
                },
                down: function () {
                    if (zone === 'chips') { toRows(); return; }
                    rowNav.move('down');
                },
                left: function () {
                    if (zone === 'chips') { chipNav.move('left'); return; }
                    if (rowNav.move('left') < 0) { try { Lampa.Controller.toggle('menu'); } catch (e) {} }
                },
                right: function () {
                    if (zone === 'chips') { chipNav.move('right'); return; }
                },
                enter: function () {
                    var el = zone === 'chips' ? chipNav.current() : rowNav.current();
                    if (el) el.click();
                },
                long: function () {
                    var el = rowNav.current();
                    if (!el || zone !== 'rows') return;
                    var id = el.getAttribute('data-id');
                    var entry = findEntry(id);
                    if (!entry) return;

                    if (installedEntry(entry)) removePlugin(entry);
                    else installPlugin(entry);

                    buildRows();
                    updateSub();
                },
                back: function () { Lampa.Activity.backward(); }
            };
        }

        this.create = function () {
            logInfo('Открыт магазин плагинов', {
                installed: installedCount(),
                total: CATALOG.length,
                filter: filter
            });
            injectStyles();

            html.className = 'store-screen';

            var head = document.createElement('div');
            head.className = 'store-head';

            var title = document.createElement('div');
            title.className = 'store-title';
            title.textContent = 'Магазин';

            subLine.className = 'store-sub';
            updateSub();

            var hint = document.createElement('div');
            hint.className = 'store-hint';
            hint.textContent = 'OK — подробнее · удерживайте OK — установить или удалить';

            head.appendChild(title);
            head.appendChild(subLine);
            head.appendChild(hint);

            chipsBox.className = 'store-chips';
            listBox.className = 'store-list';

            html.appendChild(head);
            html.appendChild(chipsBox);
            html.appendChild(listBox);

            buildChips();
            buildRows();
            toRows();

            _this.activity.loader(false);
            _this.activity.toggle();
        };

        this.start = function () {
            Lampa.Controller.add(SCREEN_LIST, controller());
            Lampa.Controller.toggle(SCREEN_LIST);
        };

        this.pause = function () {};
        this.stop = function () {};
        this.render = function (js) { return js ? html : (window.$ ? $(html) : html); };
        this.destroy = function () {
            logDebug('Магазин закрыт');
            if (html.parentNode) html.parentNode.removeChild(html);
        };

        // после возврата из карточки плагина список пересобирается
        _this.refresh = function () { if (html.parentNode) { buildRows(); updateSub(); } };
    }

    // =========================================================================
    // ЭКРАН: КАРТОЧКА ПЛАГИНА
    // =========================================================================
    function StoreAppComponent(object) {
        var _this = this;
        var entry = findEntry(object.plugin_id) || CATALOG[0];
        var html = document.createElement('div');
        var actionsBox = document.createElement('div');
        var buttonNav = new IndexNav([], 1);
        var statusBox = document.createElement('div');

        function buildActions() {
            actionsBox.innerHTML = '';
            var items = [];
            var isInstalled = installedEntry(entry);

            function addButton(label, cls, action) {
                var el = document.createElement('div');
                el.className = 'store-btn' + (cls ? ' ' + cls : '');
                el.textContent = label;
                el.addEventListener('click', action);
                el.addEventListener('hover:enter', action);
                actionsBox.appendChild(el);
                items.push(el);
                return el;
            }

            if (isInstalled) {
                if (typeof entry.open === 'function') {
                    addButton('▶ Открыть', 'store-btn--primary', function () {
                        logInfo('Запуск плагина из магазина', { id: entry.id });
                        try { entry.open(); } catch (e) {
                            logError('Плагин не открылся', { id: entry.id, error: e.message });
                            noty('Не удалось открыть');
                        }
                    });
                }
                addButton('🗑 Удалить', 'store-btn--danger', function () {
                    if (removePlugin(entry)) {
                        statusBox.textContent = 'Плагин удалён. Перезапустите Lampa, чтобы он выключился.';
                        buildActions();
                    }
                });
            } else {
                addButton('⬇ Установить', 'store-btn--primary', function () {
                    if (installPlugin(entry)) {
                        statusBox.textContent = 'Установлено. Плагин начнёт работать сразу или после перезапуска Lampa.';
                        buildActions();
                    }
                });
            }

            addButton('⬅ Назад', '', function () { Lampa.Activity.backward(); });

            buttonNav = new IndexNav(items, 1);
            buttonNav.focus(0, true);
        }

        function controller() {
            return {
                toggle: function () { buttonNav.focus(buttonNav.index < 0 ? 0 : buttonNav.index, true); },
                update: function () {},
                up: function () {
                    if (buttonNav.move('up') < 0) {
                        html.scrollTop = Math.max(0, html.scrollTop - 120);
                    }
                },
                down: function () {
                    if (buttonNav.move('down') < 0) {
                        html.scrollTop += 120;
                    }
                },
                left: function () { buttonNav.move('left'); },
                right: function () { buttonNav.move('right'); },
                enter: function () {
                    var el = buttonNav.current();
                    if (el) el.click();
                },
                long: function () {},
                back: function () { Lampa.Activity.backward(); }
            };
        }

        this.create = function () {
            logInfo('Открыта карточка плагина', {
                id: entry.id,
                name: entry.name,
                installed: !!installedEntry(entry)
            });
            injectStyles();

            html.className = 'store-screen store-app';

            var top = document.createElement('div');
            top.className = 'store-app__top';

            var icon = document.createElement('div');
            icon.className = 'store-app__icon';
            icon.style.background = 'linear-gradient(145deg,' + entry.color + ',' + shade(entry.color, -35) + ')';
            icon.textContent = entry.emoji;

            var headInfo = document.createElement('div');

            var name = document.createElement('div');
            name.className = 'store-app__name';
            name.textContent = entry.name;

            var tagline = document.createElement('div');
            tagline.className = 'store-app__tagline';
            tagline.textContent = entry.tagline;

            var meta = document.createElement('div');
            meta.className = 'store-app__meta';
            meta.textContent = 'Версия ' + entry.version + ' · ' + entry.cat + ' · ' + entry.author
                + (installedEntry(entry) ? ' · установлено' : '');

            headInfo.appendChild(name);
            headInfo.appendChild(tagline);
            headInfo.appendChild(meta);

            top.appendChild(icon);
            top.appendChild(headInfo);

            actionsBox.className = 'store-app__actions';
            buildActions();

            statusBox.className = 'store-app__text';
            statusBox.style.minHeight = '1.4em';

            html.appendChild(top);
            html.appendChild(actionsBox);
            html.appendChild(statusBox);

            var aboutTitle = document.createElement('div');
            aboutTitle.className = 'store-app__section';
            aboutTitle.textContent = 'Описание';
            html.appendChild(aboutTitle);

            var about = document.createElement('div');
            about.className = 'store-app__text';
            about.textContent = entry.desc;
            html.appendChild(about);

            var featTitle = document.createElement('div');
            featTitle.className = 'store-app__section';
            featTitle.textContent = 'Что внутри';
            html.appendChild(featTitle);

            for (var i = 0; i < entry.features.length; i++) {
                var line = document.createElement('div');
                line.className = 'store-feature';
                line.innerHTML = '<span class="store-feature__mark">✓</span><span>' + esc(entry.features[i]) + '</span>';
                html.appendChild(line);
            }

            var linkTitle = document.createElement('div');
            linkTitle.className = 'store-app__section';
            linkTitle.textContent = 'Ссылка для установки';
            html.appendChild(linkTitle);

            var link = document.createElement('div');
            link.className = 'store-app__url';
            link.textContent = pluginUrl(entry);
            html.appendChild(link);

            _this.activity.loader(false);
            _this.activity.toggle();
            object.title = entry.name;
        };

        this.start = function () {
            Lampa.Controller.add(SCREEN_APP, controller());
            Lampa.Controller.toggle(SCREEN_APP);
        };

        this.pause = function () {};
        this.stop = function () {};
        this.render = function (js) { return js ? html : (window.$ ? $(html) : html); };
        this.destroy = function () {
            if (html.parentNode) html.parentNode.removeChild(html);
        };
    }

    // =========================================================================
    // ХЕЛПЕРЫ
    // =========================================================================
    function findEntry(id) {
        for (var i = 0; i < CATALOG.length; i++) if (CATALOG[i].id === id) return CATALOG[i];
        return null;
    }

    function shade(hex, percent) {
        var m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex || '');
        if (!m) return hex;

        var r = parseInt(m[1], 16);
        var g = parseInt(m[2], 16);
        var b = parseInt(m[3], 16);
        var k = 1 + percent / 100;

        r = Math.max(0, Math.min(255, Math.round(r * k)));
        g = Math.max(0, Math.min(255, Math.round(g * k)));
        b = Math.max(0, Math.min(255, Math.round(b * k)));

        return '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
    }

    function openStore(filter) {
        try {
            Lampa.Activity.push({
                url: '',
                title: 'Магазин',
                component: SCREEN_LIST,
                filter: filter || null,
                page: 1
            });
        } catch (e) {
            noty('Не могу открыть магазин');
        }
    }

    function openDetails(id) {
        try {
            Lampa.Activity.push({
                url: '',
                title: 'Плагин',
                component: SCREEN_APP,
                plugin_id: id,
                page: 1
            });
        } catch (e) {
            noty('Не могу открыть карточку');
        }
    }

    // =========================================================================
    // НАСТРОЙКИ
    // =========================================================================
    function registerSettings() {
        if (!Lampa.SettingsApi || typeof Lampa.SettingsApi.addComponent !== 'function') return;

        Lampa.SettingsApi.addComponent({
            component: 'tvsa_store',
            name: 'Магазин плагинов',
            icon: '<svg width="39" height="39" viewBox="0 0 39 39" fill="none" xmlns="http://www.w3.org/2000/svg">'
                + '<path d="M9 14h21l-2 18H11L9 14z" stroke="white" stroke-width="3" stroke-linejoin="round"/>'
                + '<path d="M15 14V11a4.5 4.5 0 0 1 9 0v3" stroke="white" stroke-width="3" stroke-linecap="round"/>'
                + '</svg>',
            after: 'interface'
        });

        Lampa.SettingsApi.addParam({
            component: 'tvsa_store',
            param: { name: 'store_open', type: 'button' },
            field: {
                name: 'Открыть магазин',
                description: 'Все мои плагины с описаниями — можно установить или удалить'
            },
            onChange: function () { logInfo('Открытие магазина из настроек'); openStore(); }
        });

        Lampa.SettingsApi.addParam({
            component: 'tvsa_store',
            param: { name: 'store_installed_only', type: 'button' },
            field: {
                name: 'Только установленные',
                description: 'Открыть магазин с фильтром «Установленные»'
            },
            onChange: function () { logInfo('Открытие магазина: только установленные'); openStore('Установленные'); }
        });

        Lampa.SettingsApi.addParam({
            component: 'tvsa_store',
            param: { type: 'title' },
            field: { name: 'Вид' }
        });

        Lampa.SettingsApi.addParam({
            component: 'tvsa_store',
            param: { name: K.showDesc, type: 'trigger', 'default': true },
            field: {
                name: 'Показывать описания в списке',
                description: 'Две строки описания под названием. Выключите, чтобы список был компактнее'
            },
            onChange: function (value) {
                var on = value === true || value === 'true';
                logInfo('Описания в списке магазина: ' + (on ? 'вкл' : 'выкл'));
                document.body.classList.toggle('store-no-desc', !on);
            }
        });

        Lampa.SettingsApi.addParam({
            component: 'tvsa_store',
            param: {
                name: K.startInstalled,
                type: 'trigger',
                'default': false
            },
            field: {
                name: 'Открывать сразу «Установленные»',
                description: 'Удобно, если магазин нужен только для проверки обновлений'
            }
        });

        Lampa.SettingsApi.addParam({
            component: 'tvsa_store',
            param: { name: 'store_check', type: 'button' },
            field: {
                name: 'Что установлено',
                description: 'Показать список установленных плагинов tvSA'
            },
            onChange: function () {
                var names = [];
                for (var i = 0; i < CATALOG.length; i++) if (installedEntry(CATALOG[i])) names.push(CATALOG[i].name);
                logInfo('Проверка установленных плагинов', { count: names.length, names: names.join(', ') });
                noty(names.length ? 'Установлено: ' + names.join(', ') : 'Пока ничего не установлено');
            }
        });
    }

    function applyView() {
        var showDesc = readFlag(K.showDesc, true);
        if (document.body) document.body.classList.toggle('store-no-desc', !showDesc);
    }

    // =========================================================================
    // МЕНЮ И СТАРТ
    // =========================================================================
    function tryAddMenu() {
        if (window.__tvsa_store_menu__) return true;
        if (!Lampa.Menu || typeof Lampa.Menu.addButton !== 'function') return false;

        Lampa.Menu.addButton(
            '<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">'
            + '<path d="M5 8h14l-1.2 12H6.2L5 8z" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>'
            + '<path d="M9 8V6a3 3 0 0 1 6 0v2" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
            'Магазин',
            function () { openStore(); }
        );

        window.__tvsa_store_menu__ = true;
        logDebug('Пункт «Магазин» добавлен в главное меню');
        return true;
    }

    function init() {
        if (Lampa.Manifest) {
            Lampa.Manifest.plugins = {
                type: 'other',
                version: PLUGIN_VERSION,
                name: 'tvSA Store',
                description: 'Магазин плагинов tvSA: описания, установка и удаление в один клик'
            };
        }

        injectStyles();
        applyView();
        registerSettings();

        Lampa.Component.add(SCREEN_LIST, StoreListComponent);
        Lampa.Component.add(SCREEN_APP, StoreAppComponent);

        if (!tryAddMenu()) {
            var attempts = 0;
            var timer = setInterval(function () {
                if (tryAddMenu()) {
                    clearInterval(timer);
                    return;
                }
                if (++attempts >= 40) {
                    clearInterval(timer);
                    logWarn('Не удалось добавить «Магазин» в главное меню');
                }
            }, 300);
        }

        logInfo('Плагин запущен', { version: PLUGIN_VERSION, catalog: CATALOG.length, installed: installedCount() });
    }

    window.TvsaStore = {
        version: PLUGIN_VERSION,
        catalog: CATALOG,
        installed: installedEntry,
        installedCount: installedCount,
        install: installPlugin,
        remove: removePlugin,
        open: openStore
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
