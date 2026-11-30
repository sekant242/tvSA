/**
 * Плагин ультра-оптимизации Lampa для слабых ТВ и приставок (Lite Mode)
 * Совместим с Lampa 3.x и старыми Smart TV (ES5).
 * Отключает тяжёлые анимации, маски скролла, блюр, тени, фоновые постеры,
 * включает ленивую загрузку картинок и опциональное кеширование постеров.
 */
(function () {
    'use strict';

    if (window.__lampa_lite_optimizer__) return;
    window.__lampa_lite_optimizer__ = true;

    var PLUGIN_VERSION = '2.0.1';

    /* ── Журнал: пишем и в консоль, и в общий буфер window.LAMPA_LOGS,
     * чтобы DevLog мог показывать записи только этого плагина ── */
    var LOG_PLUGIN = 'Lite';
    var LOG_PREFIX = '[Lite]';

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

    var STYLE_ID = 'lampa-lite-optimizer-styles';
    var CACHE_NAME = 'lampa-lite-posters-v1';
    var MAX_CACHE_ITEMS = 150;
    var BACKUP_STORAGE_KEY = 'lite_opt_lampa_backup';

    var isActive = false;
    var imgObserver = null;
    var originalFetch = null;
    var fetchWrapped = false;

    var ICON_SETTINGS =
        '<svg viewBox="0 0 39 39" fill="none" xmlns="http://www.w3.org/2000/svg">' +
        '<path d="M22 4L9 22h10l-2 13 13-18H20l2-13z" stroke="white" stroke-width="3" stroke-linejoin="round"/>' +
        '</svg>';

    function isTruthyFlag(val, defaultVal) {
        if (typeof val === 'undefined' || val === null || val === '') return defaultVal;
        return val === true || val === 'true';
    }

    function detectDeviceInfo() {
        var L = window.Lampa;
        var ua = navigator.userAgent || '';
        var cores = navigator.hardwareConcurrency || 0;
        var memory = navigator.deviceMemory || 0;
        var chromeVer = 0;
        var platformName = 'browser';
        var isTv = false;
        var isLegacyTv = false;

        try {
            if (L && L.Platform) {
                if (typeof L.Platform.get === 'function') platformName = L.Platform.get() || 'browser';
                if (typeof L.Platform.screen === 'function') isTv = !!L.Platform.screen('tv');
                if (typeof L.Platform.chromeVersion === 'function') chromeVer = L.Platform.chromeVersion() || 0;
                if (typeof L.Platform.is === 'function') {
                    isLegacyTv = !!(L.Platform.is('orsay') || L.Platform.is('netcast'));
                }
            }
        } catch (e) {}

        if (!chromeVer) {
            var m = ua.match(/Chrome\/(\d+)/i) || ua.match(/Chromium\/(\d+)/i);
            if (m) chromeVer = parseInt(m[1], 10) || 0;
        }

        var isOldAndroid = /Android [1-7]\./i.test(ua);
        var weakBySpecs = (cores > 0 && cores <= 2) || (memory > 0 && memory <= 2);
        var weakByEngine = isLegacyTv || (chromeVer > 0 && chromeVer < 68) || isOldAndroid;
        var weak = !!(weakBySpecs || weakByEngine);

        return {
            platform: platformName,
            isTv: isTv,
            isLegacyTv: isLegacyTv,
            chromeVersion: chromeVer,
            cores: cores,
            memory: memory,
            isOldAndroid: isOldAndroid,
            isWeak: weak
        };
    }

    function shouldBeActive() {
        var mode = Lampa.Storage.get('lite_opt_mode', 'auto');
        if (mode === 'on') return true;
        if (mode === 'off') return false;
        return detectDeviceInfo().isWeak;
    }

    function buildCssText(noAnim, noBackdrop) {
        var rules = [];
        if (noAnim) {
            rules.push(
                'body.lite-opt-active *, body.lite-opt-active *::before, body.lite-opt-active *::after {',
                '    animation-duration: 0.001s !important;',
                '    animation-iteration-count: 1 !important;',
                '    transition-duration: 0s !important;',
                '    transition-delay: 0s !important;',
                '    scroll-behavior: auto !important;',
                '}',
                'body.lite-opt-active .card.focus .card__view {',
                '    transform: none !important;',
                '    outline: 3px solid #fff !important;',
                '}'
            );
        }
        if (noBackdrop) {
            rules.push(
                'body.lite-opt-active .background,',
                'body.lite-opt-active .full-start__background {',
                '    display: none !important;',
                '}',
                'body.lite-opt-active {',
                '    background-color: #121417 !important;',
                '}',
                'body.lite-opt-active .scroll--mask {',
                '    -webkit-mask-image: none !important;',
                '    mask-image: none !important;',
                '}',
                'body.lite-opt-active .card,',
                'body.lite-opt-active .card__view,',
                'body.lite-opt-active .full-start__poster,',
                'body.lite-opt-active .selector,',
                'body.lite-opt-active .modal__content,',
                'body.lite-opt-active .selectbox__content {',
                '    box-shadow: none !important;',
                '    backdrop-filter: none !important;',
                '    -webkit-backdrop-filter: none !important;',
                '}',
                'body.lite-opt-active .head,',
                'body.lite-opt-active .menu,',
                'body.lite-opt-active .settings__content,',
                'body.lite-opt-active .selectbox__content,',
                'body.lite-opt-active .modal__content {',
                '    backdrop-filter: none !important;',
                '    -webkit-backdrop-filter: none !important;',
                '}'
            );
        }
        return rules.join('\n');
    }

    function applyCssLayer(noAnim, noBackdrop) {
        var existing = document.getElementById(STYLE_ID);
        if (!noAnim && !noBackdrop) {
            if (existing && existing.parentNode) existing.parentNode.removeChild(existing);
            return;
        }
        if (!existing) {
            existing = document.createElement('style');
            existing.id = STYLE_ID;
            existing.type = 'text/css';
            (document.head || document.documentElement).appendChild(existing);
        }
        existing.textContent = buildCssText(noAnim, noBackdrop);
    }

    function backupNativeSettings() {
        var existingBackup = Lampa.Storage.get(BACKUP_STORAGE_KEY, null);
        if (existingBackup && typeof existingBackup === 'object' && existingBackup._saved) return;
        var backup = {
            _saved: true,
            animation: Lampa.Storage.field('animation'),
            mask: Lampa.Storage.field('mask'),
            glass_style: Lampa.Storage.field('glass_style'),
            advanced_animation: Lampa.Storage.field('advanced_animation'),
            background: Lampa.Storage.field('background')
        };
        Lampa.Storage.set(BACKUP_STORAGE_KEY, backup, true);
    }

    function applyNativeLampaFlags(noAnim, noBackdrop) {
        backupNativeSettings();
        if (noAnim) {
            Lampa.Storage.set('animation', false, true);
            Lampa.Storage.set('advanced_animation', false, true);
        }
        if (noBackdrop) {
            Lampa.Storage.set('mask', false, true);
            Lampa.Storage.set('glass_style', false, true);
            Lampa.Storage.set('background', false, true);
        }
    }

    function restoreNativeLampaFlags() {
        var backup = Lampa.Storage.get(BACKUP_STORAGE_KEY, null);
        if (!backup || typeof backup !== 'object' || !backup._saved) return;
        var keys = ['animation', 'mask', 'glass_style', 'advanced_animation', 'background'];
        for (var i = 0; i < keys.length; i++) {
            var k = keys[i];
            if (typeof backup[k] !== 'undefined') {
                Lampa.Storage.set(k, backup[k], true);
            }
        }
        Lampa.Storage.set(BACKUP_STORAGE_KEY, {}, true);
    }

    function markImgLazy(img) {
        if (!img || img.nodeType !== 1) return;
        if (!img.getAttribute('loading')) img.setAttribute('loading', 'lazy');
        if (!img.getAttribute('decoding')) img.setAttribute('decoding', 'async');
    }

    function enableLazyImages() {
        if (document.body) {
            var imgs = document.body.getElementsByTagName('img');
            for (var i = 0; i < imgs.length; i++) markImgLazy(imgs[i]);
        }
        if (imgObserver || typeof MutationObserver === 'undefined' || !document.body) return;
        imgObserver = new MutationObserver(function (mutations) {
            for (var m = 0; m < mutations.length; m++) {
                var added = mutations[m].addedNodes;
                for (var n = 0; n < added.length; n++) {
                    var node = added[n];
                    if (!node || node.nodeType !== 1) continue;
                    if (node.tagName === 'IMG') {
                        markImgLazy(node);
                    } else if (node.getElementsByTagName) {
                        var nested = node.getElementsByTagName('IMG');
                        for (var k = 0; k < nested.length; k++) markImgLazy(nested[k]);
                    }
                }
            }
        });
        imgObserver.observe(document.body, { childList: true, subtree: true });
    }

    function disableLazyImages() {
        if (imgObserver) {
            imgObserver.disconnect();
            imgObserver = null;
        }
    }

    function trimPosterCache(cache) {
        if (!cache || typeof cache.keys !== 'function') return;
        cache.keys().then(function (keys) {
            if (keys.length <= MAX_CACHE_ITEMS) return;
            var toDelete = keys.length - MAX_CACHE_ITEMS;
            for (var i = 0; i < toDelete; i++) {
                cache.delete(keys[i]);
            }
        })['catch'](function () {});
    }

    function enablePosterCache() {
        if (fetchWrapped || typeof window.fetch !== 'function' || !('caches' in window)) return;
        originalFetch = window.fetch;
        fetchWrapped = true;
        window.fetch = function (input, init) {
            var url = typeof input === 'string' ? input : (input && input.url ? input.url : '');
            var method = (init && init.method) ? String(init.method).toUpperCase() : 'GET';
            if (method === 'GET' && /\.(jpe?g|png|webp)(\?|$)/i.test(url)) {
                return window.caches.open(CACHE_NAME).then(function (cache) {
                    return cache.match(url).then(function (cachedRes) {
                        if (cachedRes) return cachedRes;
                        return originalFetch.call(window, input, init).then(function (netRes) {
                            if (netRes && netRes.ok) {
                                try {
                                    cache.put(url, netRes.clone());
                                    trimPosterCache(cache);
                                } catch (e) {}
                            }
                            return netRes;
                        });
                    });
                })['catch'](function () {
                    return originalFetch.call(window, input, init);
                });
            }
            return originalFetch.call(window, input, init);
        };
    }

    function disablePosterCache() {
        if (fetchWrapped && originalFetch) {
            window.fetch = originalFetch;
            originalFetch = null;
            fetchWrapped = false;
        }
    }

    function clearPosterCache(cb) {
        if (!('caches' in window)) {
            if (cb) cb(false);
            return;
        }
        logInfo('Очистка кеша постеров');
        window.caches['delete'](CACHE_NAME).then(function (deleted) {
            logInfo('Кеш постеров удалён: ' + (deleted ? 'да' : 'нечего удалять'));
            if (cb) cb(deleted);
        })['catch'](function (err) {
            logError('Не удалось удалить кеш постеров', { error: err && err.message });
            if (cb) cb(false);
        });
    }

    function enableOptimizations(silent) {
        var noAnim = isTruthyFlag(Lampa.Storage.get('lite_opt_no_anim', true), true);
        var noBackdrop = isTruthyFlag(Lampa.Storage.get('lite_opt_no_backdrop', true), true);
        var lazyImg = isTruthyFlag(Lampa.Storage.get('lite_opt_lazy_img', true), true);
        var cachePosters = isTruthyFlag(Lampa.Storage.get('lite_opt_cache_posters', false), false);

        if (document.body) {
            document.body.classList.add('lite-opt-active');
        }

        logInfo('Включение режима экономии', {
            noAnim: noAnim,
            noBackdrop: noBackdrop,
            lazyImg: lazyImg,
            cachePosters: cachePosters,
            silent: !!silent
        });

        applyCssLayer(noAnim, noBackdrop);
        applyNativeLampaFlags(noAnim, noBackdrop);

        if (lazyImg) enableLazyImages();
        else disableLazyImages();

        if (cachePosters) enablePosterCache();
        else disablePosterCache();

        var wasActive = isActive;
        isActive = true;

        if (!wasActive && !silent && Lampa.Noty) {
            Lampa.Noty.show('Включён режим экономии для слабых устройств');
        }
    }

    function disableOptimizations(silent) {
        logInfo('Отключение режима экономии', { silent: !!silent });
        if (document.body) {
            document.body.classList.remove('lite-opt-active');
        }
        var existing = document.getElementById(STYLE_ID);
        if (existing && existing.parentNode) existing.parentNode.removeChild(existing);

        disableLazyImages();
        disablePosterCache();
        restoreNativeLampaFlags();

        var wasActive = isActive;
        isActive = false;

        if (wasActive && !silent && Lampa.Noty) {
            Lampa.Noty.show('Режим экономии отключён');
        }
    }

    function refreshState(silent) {
        if (shouldBeActive()) {
            enableOptimizations(silent);
        } else {
            disableOptimizations(silent);
        }
    }

    function openDiagnosticsModal() {
        var prevController = (Lampa.Controller.enabled() && Lampa.Controller.enabled().name) ? Lampa.Controller.enabled().name : 'content';
        var info = detectDeviceInfo();
        logInfo('Открыта диагностика Lite', { weak: info.isWeak, platform: info.platform, tv: info.isTv });

        function renderWithCacheCount(cacheCount) {
            logDebug('Диагностика устройства', {
                cache: cacheCount,
                cores: info.cores,
                memory: info.memory,
                chrome: info.chromeVersion
            });
            var lines = [
                ['Статус режима экономии', isActive ? 'АКТИВЕН' : 'ВЫКЛЮЧЕН'],
                ['Автоопределение устройства', info.isWeak ? 'Слабое устройство (рекомендуется Lite)' : 'Обычное / мощное устройство'],
                ['Платформа Lampa', info.platform + (info.isTv ? ' (TV)' : '')],
                ['Версия Chrome / WebView', info.chromeVersion ? String(info.chromeVersion) : 'не определена'],
                ['Потоки CPU (hardwareConcurrency)', info.cores ? String(info.cores) : 'не сообщает'],
                ['ОЗУ (deviceMemory)', info.memory ? (info.memory + ' ГБ') : 'не сообщает'],
                ['Кешировано постеров (Cache API)', cacheCount >= 0 ? (cacheCount + ' / ' + MAX_CACHE_ITEMS) : 'не поддерживается']
            ];

            var htmlStr = '<div style="padding:0.5em 0.2em;line-height:1.55;">';
            for (var i = 0; i < lines.length; i++) {
                htmlStr +=
                    '<div style="padding:0.45em 0.7em;margin-bottom:0.35em;background:rgba(255,255,255,0.06);border-radius:0.45em;">' +
                    '<span style="opacity:0.65;">' + lines[i][0] + ':</span> <b>' + lines[i][1] + '</b>' +
                    '</div>';
            }
            htmlStr += '</div>';

            Lampa.Modal.open({
                title: 'Диагностика Lite-режима v' + PLUGIN_VERSION,
                html: $(htmlStr),
                size: 'medium',
                buttons: [
                    {
                        name: 'Очистить кеш постеров',
                        onSelect: function () {
                            clearPosterCache(function (ok) {
                                if (!ok) logWarn('Кеш постеров не очищен (Cache API недоступен)');
                                Lampa.Noty.show('Кеш постеров очищен');
                            });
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

        if ('caches' in window) {
            window.caches.open(CACHE_NAME).then(function (cache) {
                return cache.keys();
            }).then(function (keys) {
                renderWithCacheCount(keys.length);
            })['catch'](function () {
                renderWithCacheCount(-1);
            });
        } else {
            renderWithCacheCount(-1);
        }
    }

    function registerSettings() {
        if (!Lampa.SettingsApi) return;

        Lampa.SettingsApi.addComponent({
            component: 'lite_optimizer',
            icon: ICON_SETTINGS,
            name: 'Режим экономии (Lite)',
            after: 'interface'
        });

        Lampa.SettingsApi.addParam({
            component: 'lite_optimizer',
            param: {
                name: 'lite_opt_mode',
                type: 'select',
                values: {
                    auto: 'Автоматически (для слабых ТВ)',
                    on: 'Всегда включён',
                    off: 'Выключен'
                },
                'default': 'auto'
            },
            field: {
                name: 'Режим работы',
                description: 'Автоматически включает облегчённый интерфейс на старых Smart TV и слабых приставках'
            },
            onChange: function (value) {
                logInfo('Режим работы Lite: ' + value);
                refreshState(false);
            }
        });

        Lampa.SettingsApi.addParam({
            component: 'lite_optimizer',
            param: { name: 'lite_opt_no_anim', type: 'trigger', 'default': true },
            field: {
                name: 'Отключить анимации и переходы',
                description: 'Убирает плавные трансформации карточек и CSS-анимации для мгновенного отклика пульта'
            },
            onChange: function (value) {
                logInfo('Анимации Lite: ' + String(value));
                if (shouldBeActive()) enableOptimizations(true);
            }
        });

        Lampa.SettingsApi.addParam({
            component: 'lite_optimizer',
            param: { name: 'lite_opt_no_backdrop', type: 'trigger', 'default': true },
            field: {
                name: 'Отключить фоны, блюр, тени и маски',
                description: 'Снимает основную нагрузку с видеочипа на телевизорах и приставках'
            },
            onChange: function (value) {
                logInfo('Фоны и блюр Lite: ' + String(value));
                if (shouldBeActive()) enableOptimizations(true);
            }
        });

        Lampa.SettingsApi.addParam({
            component: 'lite_optimizer',
            param: { name: 'lite_opt_lazy_img', type: 'trigger', 'default': true },
            field: {
                name: 'Ленивая подгрузка изображений',
                description: 'Добавляет loading="lazy" и decoding="async" ко всем постерам'
            },
            onChange: function (value) {
                logInfo('Ленивые постеры: ' + String(value));
                if (shouldBeActive()) enableOptimizations(true);
            }
        });

        Lampa.SettingsApi.addParam({
            component: 'lite_optimizer',
            param: { name: 'lite_opt_cache_posters', type: 'trigger', 'default': false },
            field: {
                name: 'Кеширование постеров (Cache API)',
                description: 'Сохраняет до ' + MAX_CACHE_ITEMS + ' последних постеров локально при повторном просмотре'
            },
            onChange: function (value) {
                logInfo('Кеш постеров: ' + String(value));
                if (shouldBeActive()) enableOptimizations(true);
            }
        });

        Lampa.SettingsApi.addParam({
            component: 'lite_optimizer',
            param: { name: 'lite_opt_diag_btn', type: 'button' },
            field: {
                name: 'Диагностика устройства и кеша',
                description: 'Показать характеристики ТВ/браузера и очистить кеш постеров'
            },
            onChange: function () {
                logInfo('Открыта диагностика из настроек');
                openDiagnosticsModal();
            }
        });
    }

    window.LampaLite = {
        isActive: function () { return isActive; },
        isWeakDevice: function () { return detectDeviceInfo().isWeak; },
        enable: function () { Lampa.Storage.set('lite_opt_mode', 'on'); refreshState(false); },
        disable: function () { Lampa.Storage.set('lite_opt_mode', 'off'); refreshState(false); },
        refresh: function () { refreshState(true); },
        clearPosterCache: clearPosterCache
    };

    function init() {
        if (Lampa.Manifest) {
            Lampa.Manifest.plugins = {
                type: 'other',
                version: PLUGIN_VERSION,
                name: 'Lite Optimizer',
                description: 'Оптимизация интерфейса Lampa для слабых Smart TV и ТВ-приставок'
            };
        }

        registerSettings();
        refreshState(false);
        logInfo('Плагин запущен', {
            version: PLUGIN_VERSION,
            active: isActive,
            weak: detectDeviceInfo().isWeak
        });
    }

    function waitForLampa() {
        if (window.Lampa && window.Lampa.Storage && window.Lampa.SettingsApi && window.Lampa.Listener) {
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
