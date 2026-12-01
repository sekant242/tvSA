/**
 * Цифровой музей ОС для Lampa (v1.1.0)
 *
 * • При открытии автоматически проверяет устройство (WebAssembly, BigInt,
 *   WebGL, ServiceWorker/HTTPS, версию браузера, ОЗУ и CPU).
 * • ОС, которые не запустятся на текущем устройстве, автоматически переносятся
 *   в отдельную категорию «🚫 Не запустятся» с явной пометкой и причиной.
 * • 48 живых браузерных ОС в 6 залах (Windows, DOS, Linux/Unix, Mac/Amiga,
 *   Android/экзотика) + отдельный зал «🤡 Шуточные ОС» (Windows 96, Windows 93,
 *   Poolsuite OS, OS13k, FakeUpdate).
 * • Запуск в интерактивном окне, выбор зеркал, историческая справка,
 *   избранное, ручная пометка неработающих ОС, цифры 1–9 и внешний браузер.
 */
(function () {
    'use strict';

    if (window.__lampa_museum_plugin__) return;
    window.__lampa_museum_plugin__ = true;

    var PLUGIN_VERSION = '1.1.0';

    /* ── Журнал: пишем и в консоль, и в window.LAMPA_LOGS для DevLog ── */
    var LOG_PLUGIN = 'Museum';
    var LOG_PREFIX = '[Museum]';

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

    function logDebug(m, d) { pluginLog('debug', m, d); }
    function logInfo(m, d) { pluginLog('info', m, d); }
    function logWarn(m, d) { pluginLog('warn', m, d); }
    function logError(m, d) { pluginLog('error', m, d); }

    var SCREEN_HOME = 'museum_home';
    var SCREEN_VIEW = 'museum_view';
    var STYLE_ID = 'lampa-museum-styles';

    var K = {
        favs: 'museum_favorites',
        recent: 'museum_recent',
        broken: 'museum_broken_ids'
    };

    // =========================================================================
    // КАТАЛОГ ЭКСПОНАТОВ ЦИФРОВОГО МУЗЕЯ (48 ПРОВЕРЕННЫХ БРАУЗЕРНЫХ ОС)
    // =========================================================================
    var EXHIBITS = [
        // ── WINDOWS ──
        {
            id: 'win101',
            name: 'Windows 1.01',
            year: '1985',
            cat: 'windows',
            emoji: '🪟',
            engine: 'v86 WASM',
            url: 'https://copy.sh/v86/?profile=windows1',
            mirrors: ['https://www.pcjs.org/software/pcx86/sys/windows/1.01/ega/'],
            note: 'Первая публичная Windows на IBM PC с мозаичными окнами',
            facts: 'Вышла 20 ноября 1985 года. Работала поверх MS-DOS на 256 КБ ОЗУ, включала Paint, Write, Reversi и часы.'
        },
        {
            id: 'win31',
            name: 'Windows 3.1',
            year: '1992',
            cat: 'windows',
            emoji: '🪟',
            engine: 'v86 WASM',
            url: 'https://copy.sh/v86/?profile=windows31',
            note: 'Program Manager, шрифты TrueType, Сапёр, Косынка и QBasic',
            facts: 'Легендарная 16-битная оболочка, принёсшая Windows в миллионы домов. В этой сборке есть Minesweeper и Solitaire.'
        },
        {
            id: 'win95',
            name: 'Windows 95',
            year: '1995',
            cat: 'windows',
            emoji: '🪟',
            engine: 'v86 WASM',
            url: 'https://copy.sh/v86/?profile=windows95',
            note: 'Первое меню «Пуск», панель задач, Hover! и Age of Empires',
            facts: 'Революция интерфейса ПК 1995 года: кнопка «Пуск», 32-битная архитектура, Plug & Play и длинные имена файлов.'
        },
        {
            id: 'win98_v86',
            name: 'Windows 98 (v86)',
            year: '1998',
            cat: 'windows',
            emoji: '🪟',
            engine: 'v86 WASM',
            url: 'https://copy.sh/v86/?profile=windows98',
            note: 'Настоящая x86-система с IE 5, FreeCell, Hearts и sheep.exe',
            facts: 'Полноценный образ Windows 98, запускаемый в JIT-эмуляторе x86-to-WebAssembly.'
        },
        {
            id: 'win98_js',
            name: 'Windows 98 (98.js)',
            year: '1998',
            cat: 'windows',
            emoji: '🖥',
            engine: 'Web UI',
            url: 'https://98.js.org/',
            note: 'Мгновенный веб-десктоп Win98: Paint, Winamp, Pinball, 3D Pipes',
            facts: 'Точная реконструкция рабочего стола Windows 98 в браузере с работающим JS Paint, Winamp и заставками.'
        },
        {
            id: 'win2000',
            name: 'Windows 2000',
            year: '2000',
            cat: 'windows',
            emoji: '💼',
            engine: 'v86 WASM',
            url: 'https://copy.sh/v86/?profile=windows2000',
            mirrors: [
                'https://oses.ioblako.com/new.html?autolaunch=windows2000&preloaded=true',
                'https://bellard.org/jslinux/vm.html?url=win2k.cfg&mem=192&graphic=1&w=1024&h=768'
            ],
            note: 'Надёжная NT 5.0 с IE 6, Winamp, Delphi и NetHack',
            facts: 'Корпоративная классика семейства Windows NT с мгновенным запуском через образ состояния v86.'
        },
        {
            id: 'winxp_web',
            name: 'Windows XP (Win32.run)',
            year: '2001',
            cat: 'windows',
            emoji: '🌄',
            engine: 'Web UI',
            url: 'https://win32.run/',
            mirrors: ['https://winxp.vercel.app/'],
            note: 'BIOS-загрузка, обои «Безмятежность», Сапёр, Winamp и Paint',
            facts: 'Интерактивный симулятор Windows XP Professional с аутентичной загрузкой BIOS и звуками.'
        },
        {
            id: 'winxp_v86',
            name: 'Windows XP (x86 WASM)',
            year: '2001',
            cat: 'windows',
            emoji: '⚡',
            engine: 'v86 WASM',
            url: 'https://oses.ioblako.com/new.html?autolaunch=windowsxp&preloaded=true',
            mirrors: ['https://oses.ioblako.com/'],
            note: 'Настоящая Windows XP в WebAssembly с набором ретро-софта',
            facts: 'Полноценная эмуляция x86 с предзагруженным состоянием RAM для быстрого старта.'
        },
        {
            id: 'win7_simu',
            name: 'Windows 7 (Win7 Simu)',
            year: '2009',
            cat: 'windows',
            emoji: '💎',
            engine: 'Web UI',
            url: 'https://win7simu.visnalize.com/',
            note: 'Стеклянный интерфейс Aero, классические игры и BIOS-экран',
            facts: 'Детальная веб-симуляция Windows 7 с настраиваемыми темами, калькулятором, CMD и играми.'
        },
        {
            id: 'win11_react',
            name: 'Windows 11 (Win11React)',
            year: '2021',
            cat: 'windows',
            emoji: '🟦',
            engine: 'React UI',
            url: 'https://win11.blueedge.me/',
            note: 'Центрированный «Пуск», Проводник, Edge, Калькулятор и темы',
            facts: 'Популярная открытая реконструкция современного интерфейса Windows 11 на React.'
        },
        {
            id: 'reactos',
            name: 'ReactOS',
            year: '2020s',
            cat: 'windows',
            emoji: '⚛️',
            engine: 'v86 WASM',
            url: 'https://copy.sh/v86/?profile=reactos',
            note: 'Открытый клон архитектуры Windows NT с OpenTTD и QtWeb',
            facts: 'Свободная ОС, созданная с нуля для бинарной совместимости с программами и драйверами Windows.'
        },

        // ── DOS И РЕТРО-ПК ──
        {
            id: 'msdos622',
            name: 'MS-DOS 6.22',
            year: '1994',
            cat: 'dos',
            emoji: '💾',
            engine: 'v86 WASM',
            url: 'https://copy.sh/v86/?profile=msdos',
            mirrors: ['https://www.pcjs.org/software/pcx86/sys/dos/microsoft/6.22/'],
            note: 'Финальный классический DOS: Doom, SimCity, Turbo C, QBasic',
            facts: 'Последняя отдельная версия MS-DOS. На виртуальном диске уже лежат классические программы и игры.'
        },
        {
            id: 'freedos',
            name: 'FreeDOS',
            year: '1998+',
            cat: 'dos',
            emoji: '🐟',
            engine: 'v86 WASM',
            url: 'https://copy.sh/v86/?profile=freedos',
            mirrors: ['https://bellard.org/jslinux/vm.html?url=freedos.cfg&mem=64&graphic=1&w=720&h=400'],
            note: 'Свободный DOS с Vim, NASM, debug.com и игрой Rogue',
            facts: 'Открытая замена MS-DOS, до сих пор поддерживаемая для запуска ретро-игр и утилит.'
        },
        {
            id: 'freegem',
            name: 'FreeGEM (DOS GUI)',
            year: '1985',
            cat: 'dos',
            emoji: '💎',
            engine: 'v86 WASM',
            url: 'https://copy.sh/v86/?profile=freegem',
            note: 'Графическая оболочка Digital Research GEM поверх FreeDOS',
            facts: 'Главный конкурент ранней Windows 1.0 в середине 80-х — быстрый оконный интерфейс для DOS.'
        },
        {
            id: 'dos86',
            name: '86-DOS 1.0 (QDOS)',
            year: '1980',
            cat: 'dos',
            emoji: '📼',
            engine: 'v86 WASM',
            url: 'https://copy.sh/v86/?profile=86dos',
            note: 'Исторический прародитель MS-DOS для процессора Intel 8086',
            facts: 'Создан Тимом Патерсоном в Seattle Computer Products; позже выкуплен Microsoft и стал основой PC-DOS/MS-DOS.'
        },
        {
            id: 'emuos',
            name: 'EmuOS (Win9x + DOS)',
            year: '1995–99',
            cat: 'dos',
            emoji: '🕹',
            engine: 'Web UI',
            url: 'https://emupedia.net/beta/emuos/',
            note: 'Выбор темы Win95/98/ME и встроенные ретро-игры (Doom, Quake)',
            facts: 'Ретро-десктоп сообщества Emupedia для запуска классических DOS/Win9x игр и демо прямо в браузере.'
        },

        // ── LINUX И UNIX ──
        {
            id: 'webvm_debian',
            name: 'WebVM (Debian Linux)',
            year: '2024+',
            cat: 'linux',
            emoji: '🐧',
            engine: 'CheerpX WASM',
            url: 'https://webvm.io/',
            note: 'Полноценный x86 Debian в браузере: Python 3, GCC, Vim',
            facts: 'Работает целиком на стороне клиента через JIT-движок CheerpX в WebAssembly без удалённого сервера.'
        },
        {
            id: 'webvm_alpine',
            name: 'WebVM Alpine (Xorg + i3)',
            year: '2025+',
            cat: 'linux',
            emoji: '🏔',
            engine: 'CheerpX WASM',
            url: 'https://webvm.io/alpine.html',
            note: 'Графический Alpine Linux с тайловым менеджером i3',
            facts: 'Лёгкий графический Linux-десктоп, запускаемый прямо внутри вкладки браузера.'
        },
        {
            id: 'archlinux',
            name: 'Arch Linux (v86)',
            year: '2020s',
            cat: 'linux',
            emoji: '🏹',
            engine: 'v86 WASM',
            url: 'https://copy.sh/v86/?profile=archlinux',
            note: 'Настоящий 32-битный Arch Linux с Xorg, Firefox и 9pfs',
            facts: 'Образ Arch Linux с предзагруженными пакетами в x86-эмуляторе v86.'
        },
        {
            id: 'dsl_linux',
            name: 'Damn Small Linux',
            year: '2008',
            cat: 'linux',
            emoji: '📦',
            engine: 'v86 WASM',
            url: 'https://copy.sh/v86/?profile=dsl',
            note: 'Культовый мини-дистрибутив на 50 МБ с рабочим столом и Firefox 2',
            facts: 'Знаменитый компактный Linux для слабых ПК 2000-х, помещавшийся на мини-CD-визитку.'
        },
        {
            id: 'jslinux_xwin',
            name: 'JSLinux (Alpine X11)',
            year: '2011–26',
            cat: 'linux',
            emoji: '🧪',
            engine: 'TinyEMU',
            url: 'https://bellard.org/jslinux/vm.html?url=alpine-x86-xwin.cfg&mem=256&graphic=1',
            mirrors: ['https://bellard.org/jslinux/'],
            note: 'Легендарный браузерный Linux Фабриса Беллара (автора FFmpeg и QEMU)',
            facts: 'Один из первых полноценных эмуляторов Linux на JavaScript/WebAssembly, обновляемый до сих пор.'
        },
        {
            id: 'ubuntu_web',
            name: 'Ubuntu 20.04 Desktop',
            year: '2020',
            cat: 'linux',
            emoji: '🟠',
            engine: 'Web UI',
            url: 'https://vivek9patel.github.io/',
            note: 'Интерактивный рабочий стол GNOME Yaru: терминал, VS Code, настройки',
            facts: 'Красивая симуляция рабочего стола Ubuntu с экраном блокировки, обоями и приложениями.'
        },
        {
            id: 'freebsd',
            name: 'FreeBSD 12',
            year: '2018',
            cat: 'linux',
            emoji: '😈',
            engine: 'v86 WASM',
            url: 'https://copy.sh/v86/?profile=freebsd',
            mirrors: ['https://copy.sh/v86/?profile=openbsd'],
            note: 'Классическая Unix-система семейства BSD (зеркало — OpenBSD 6.6)',
            facts: 'Прямой потомок Berkeley Unix (BSD), знаменитый своей стабильностью и сетевым стеком.'
        },
        {
            id: 'unix_v7',
            name: 'Unix V7 (Bell Labs)',
            year: '1979',
            cat: 'linux',
            emoji: '📜',
            engine: 'v86 WASM',
            url: 'https://copy.sh/v86/?profile=unix-v7',
            note: 'Историческая 7-я редакция Unix с классическим компилятором C',
            facts: 'Фундаментальный релиз 1979 года от Кена Томпсона и Денниса Ритчи — прародитель современных Unix/Linux/macOS.'
        },
        {
            id: 'plan9',
            name: 'Plan 9 (9front)',
            year: '1992+',
            cat: 'linux',
            emoji: '🐰',
            engine: 'v86 WASM',
            url: 'https://copy.sh/v86/?profile=9front',
            note: 'Экспериментальная ОС от авторов Unix: «всё есть файл» и GUI rio',
            facts: 'Создана в Bell Labs как развитие идей Unix; именно из Plan 9 мир получил кодировку UTF-8.'
        },

        // ── MAC И AMIGA ──
        {
            id: 'mac_sys7',
            name: 'Macintosh System 7.5.3',
            year: '1996',
            cat: 'mac_amiga',
            emoji: '🍎',
            engine: 'Infinite Mac',
            url: 'https://infinitemac.org/1996/System%207.5.3',
            mirrors: ['https://infinitemac.org/'],
            note: 'Классический Mac: Finder, MacPaint, HyperCard и игры эпохи 68k',
            facts: 'Эмуляция классического Macintosh в браузере с большой коллекцией ретро-софта на виртуальном диске.'
        },
        {
            id: 'mac_os8',
            name: 'Mac OS 8.1',
            year: '1998',
            cat: 'mac_amiga',
            emoji: '🍏',
            engine: 'Infinite Mac',
            url: 'https://infinitemac.org/1998/Mac%20OS%208.1',
            note: 'Знаменитый интерфейс Platinum, многопоточный Finder и HFS+',
            facts: 'Один из самых любимых фанатами релизов классической Mac OS перед переходом на OS X.'
        },
        {
            id: 'mac_os9',
            name: 'Mac OS 9.0.4',
            year: '2000',
            cat: 'mac_amiga',
            emoji: '🍐',
            engine: 'Infinite Mac',
            url: 'https://infinitemac.org/2000/Mac%20OS%209.0.4',
            note: 'Финальная классическая Mac OS: Keychain, Sherlock и PowerPC-софт',
            facts: 'Последнее поколение оригинальной архитектуры Macintosh, запущенное в эмуляторе SheepShaver WASM.'
        },
        {
            id: 'mac_osx',
            name: 'Mac OS X 10.3 Panther',
            year: '2003',
            cat: 'mac_amiga',
            emoji: '🐆',
            engine: 'Infinite Mac',
            url: 'https://infinitemac.org/2003/Mac%20OS%20X%2010.3',
            note: 'Интерфейс Aqua, Dock, Exposé, Safari и Unix-ядро Darwin',
            facts: 'Эмуляция PowerPC Mac OS X в браузере (загрузка занимает 1–2 минуты).'
        },
        {
            id: 'macos_web',
            name: 'macOS Ventura Web',
            year: '2023',
            cat: 'mac_amiga',
            emoji: '💻',
            engine: 'Svelte UI',
            url: 'https://macos-web.app/',
            note: 'Быстрый современный рабочий стол macOS с Dock, Finder и VS Code',
            facts: 'Плавная веб-реконструкция современной macOS с динамическими обоями, календарём и калькулятором.'
        },
        {
            id: 'infinite_mac',
            name: 'Infinite Mac (архив 95 ОС)',
            year: '1984–05',
            cat: 'mac_amiga',
            emoji: '🏛',
            engine: 'Infinite Mac',
            url: 'https://infinitemac.org/',
            note: 'Вся история Apple, NeXTSTEP и BeOS: от System 1.0 (1984) до OS X 10.4',
            facts: 'Огромная коллекция из 95 исторических образов Macintosh, A/UX, NeXTSTEP и BeOS.'
        },
        {
            id: 'amiga_taws',
            name: 'Amiga Workbench (TAWS)',
            year: '1985–06',
            cat: 'mac_amiga',
            emoji: '🪩',
            engine: 'Web UI',
            url: 'https://www.taws.ch/WB.html',
            note: 'Легендарная AmigaOS: пресеты Workbench 1.0–4.1 и AmigaShell',
            facts: 'Знаменитый браузерный симулятор Amiga Workbench с переключением эпох, плеером и утилитами.'
        },
        {
            id: 'amiga_vamiga',
            name: 'vAmigaWeb (Amiga 500)',
            year: '1987',
            cat: 'mac_amiga',
            emoji: '🕹',
            engine: 'WASM',
            url: 'https://vamigaweb.github.io/',
            note: 'Аппаратный WebAssembly-эмулятор Commodore Amiga с AROS ROM',
            facts: 'Точная эмуляция чипсетов OCS/ECS легендарного мультимедийного компьютера Amiga 500.'
        },
        {
            id: 'aros_amiga',
            name: 'AROS Broadway (AmigaOS x86)',
            year: '2010s',
            cat: 'mac_amiga',
            emoji: '🌈',
            engine: 'v86 WASM',
            url: 'https://copy.sh/v86/?profile=aros-broadway',
            note: 'Свободная x86-система в духе AmigaOS 3.1 с графическим столом',
            facts: 'Открытая реализация API AmigaOS, работающая на обычных x86-процессорах и в эмуляторе v86.'
        },

        // ── ANDROID И ЭКЗОТИЧЕСКИЕ ОС ──
        {
            id: 'android_x86',
            name: 'Android-x86 1.6 Donut',
            year: '2009',
            cat: 'android_other',
            emoji: '🤖',
            engine: 'v86 WASM',
            url: 'https://copy.sh/v86/?profile=android',
            note: 'Настоящий ранний Android 1.6, загружаемый в эмуляторе x86',
            facts: 'Исторический порт Android 1.6 Donut на архитектуру x86 — можно увидеть первые шаги Android.'
        },
        {
            id: 'android_sim',
            name: 'Android Simulator Web',
            year: '2025',
            cat: 'android_other',
            emoji: '📱',
            engine: 'Web UI',
            url: 'https://onetoolstop.com/online-android-simulator/',
            note: 'Интерактивный симулятор современного смартфона Android в браузере',
            facts: 'Веб-модель интерфейса Android с рабочим столом, галереей, браузером и настройками.'
        },
        {
            id: 'beos5',
            name: 'BeOS 5',
            year: '2000',
            cat: 'android_other',
            emoji: '🔵',
            engine: 'v86 WASM',
            url: 'https://copy.sh/v86/?profile=beos',
            note: 'Культовая мультимедийная ОС 90-х с Opera 3.62 и NetPositive',
            facts: 'Опередила время благодаря 64-битной ФС BFS, многопоточности и молниеносному интерфейсу.'
        },
        {
            id: 'haiku',
            name: 'Haiku OS',
            year: '2020s',
            cat: 'android_other',
            emoji: '🍃',
            engine: 'v86 WASM',
            url: 'https://copy.sh/v86/?profile=haiku',
            note: 'Открытый преемник BeOS с браузером WebPositive, 2048 и NetHack',
            facts: 'Современная сверхбыстрая десктопная ОС с открытым кодом, сохранившая дух BeOS.'
        },
        {
            id: 'kolibrios',
            name: 'KolibriOS',
            year: '2004+',
            cat: 'android_other',
            emoji: '🐦',
            engine: 'v86 WASM',
            url: 'https://copy.sh/v86/?profile=kolibrios',
            note: 'ОС на чистом ассемблере весом 1.44 МБ — грузится за пару секунд!',
            facts: 'Одна из самых быстрых графических ОС в мире: ядро, драйверы, браузер и игры умещаются на дискете.'
        },
        {
            id: 'serenityos',
            name: 'SerenityOS',
            year: '2018+',
            cat: 'android_other',
            emoji: '🦋',
            engine: 'v86 WASM',
            url: 'https://copy.sh/v86/?profile=serenity',
            note: 'Авторская C++ Unix-система в эстетике 90-х с собственным браузером',
            facts: 'Написанная с нуля современная ретро-ОС, породившая независимый браузер Ladybird.'
        },
        {
            id: 'redox',
            name: 'Redox OS (Rust)',
            year: '2015+',
            cat: 'android_other',
            emoji: '🦀',
            engine: 'v86 WASM',
            url: 'https://copy.sh/v86/?profile=redox',
            note: 'Микроядерная Unix-подобная ОС, написанная на языке Rust',
            facts: 'Экспериментальная система нового поколения с графической оболочкой Orbital.'
        },
        {
            id: 'daedalos',
            name: 'daedalOS',
            year: '2021+',
            cat: 'android_other',
            emoji: '🌌',
            engine: 'Web OS',
            url: 'https://dustinbrett.com/',
            note: 'Мощная веб-ОС: файловая система, VLC, Doom, эмуляторы и терминал',
            facts: 'Один из самых проработанных браузерных рабочих столов с открытым кодом.'
        },

        // ── ШУТОЧНЫЕ И ПАРОДИЙНЫЕ ОС (ОТДЕЛЬНЫЙ ЗАЛ!) ──
        {
            id: 'win96',
            name: 'Windows 96 (MIKESOFT)',
            year: 'Пародия',
            cat: 'joke',
            emoji: '🤡',
            engine: 'Пародия OS',
            url: 'https://windows96.net/',
            note: 'Вымышленная ОС между 95 и 98 от «MIKESOFT» — чат, Doom, пакеты!',
            facts: 'Удивительно функциональная пародийная веб-ОС (с 2019 г.): рабочий стол, живой чат, менеджер пакетов, Doom и демо Half-Life.'
        },
        {
            id: 'win93_v2',
            name: 'Windows 93 (v2)',
            year: 'Пародия',
            cat: 'joke',
            emoji: '🐬',
            engine: 'Пародия OS',
            url: 'https://v2.windows93.net/',
            mirrors: ['https://v1.windows93.net/'],
            note: 'Культовая сюрреалистичная ОС: Cat Explorer, Hydra.exe, Solitude и дельфин',
            facts: 'Арт-проект французских художников Jankenpopp & Zombectro: альтернативная история между Win 3.1 и 95, полная пасхалок и шуточных «вирусов».'
        },
        {
            id: 'win93_v1',
            name: 'Windows 93 (v1 классика)',
            year: '2014',
            cat: 'joke',
            emoji: '👾',
            engine: 'Пародия OS',
            url: 'https://v1.windows93.net/',
            mirrors: ['https://v2.windows93.net/'],
            note: 'Оригинальная первая версия 2014 года: Castle GAFA 3D, Star Wars ASCII',
            facts: 'Классическая сборка Windows 93 с легендарным стартовым звуком PS1 и десятками мемов 90-х и 2000-х.'
        },
        {
            id: 'poolsuite',
            name: 'Poolsuite OS (1986)',
            year: 'Арт / Фан',
            cat: 'joke',
            emoji: '🌴',
            engine: 'Арт OS',
            url: 'https://poolsuite.net/',
            note: '«PFM Leisure Enhancer» — курортный ретро-Mac с летним синтвейв-радио',
            facts: 'Стилизованная шуточная система «Ultraleisure Ltd. 1986–2026» для бесконечного лета в браузере.'
        },
        {
            id: 'os13k',
            name: 'OS13k (ОС в 13 КБ)',
            year: 'Фэнтези',
            cat: 'joke',
            emoji: '🎹',
            engine: '13 КБ JS',
            url: 'https://killedbyapixel.github.io/OS13k/',
            note: 'Фэнтези-ОС с играми, пианино, шейдерами и трофеями целиком в 13 КБ!',
            facts: 'Безумный шедевр конкурса JS13k: целая оконная мини-ОС с десятками встроенных игрушек и синтезаторов.'
        },
        {
            id: 'fakeupdate',
            name: 'FakeUpdate (Пранк-экран)',
            year: 'Пранк',
            cat: 'joke',
            emoji: '🔄',
            engine: 'Пранк OS',
            url: 'https://fakeupdate.net/',
            note: 'Шуточные экраны «обновления» и BSOD (Enter) для Win98/XP/7/11/macOS',
            facts: 'Классический розыгрыш: выберите любую ОС, нажмите Enter — и получите легендарный синий экран смерти (BSOD).'
        }
    ];

    // Технические требования каждого экспоната для автопроверки устройства
    var EXHIBIT_REQS = {
        // Windows
        win101:        { wasm: true, minRam: 1, minChrome: 60 },
        win31:         { wasm: true, minRam: 1, minChrome: 60 },
        win95:         { wasm: true, minRam: 2, minChrome: 70 },
        win98_v86:     { wasm: true, minRam: 2, minChrome: 70 },
        win98_js:      { modern: true, minRam: 0.5 },
        win2000:       { wasm: true, bigint: true, minRam: 2, minChrome: 80 },
        winxp_web:     { modern: true, minRam: 1, minChrome: 65 },
        winxp_v86:     { wasm: true, bigint: true, minRam: 4, minChrome: 85, minCores: 2 },
        win7_simu:     { modern: true, minRam: 1, minChrome: 65 },
        win11_react:   { modern: true, minRam: 1.5, minChrome: 75 },
        reactos:       { wasm: true, bigint: true, minRam: 2, minChrome: 80 },
        // DOS и ретро
        msdos622:      { wasm: true, minRam: 1, minChrome: 60 },
        freedos:       { wasm: true, minRam: 1, minChrome: 60 },
        freegem:       { wasm: true, minRam: 1, minChrome: 60 },
        dos86:         { wasm: true, minRam: 1, minChrome: 60 },
        emuos:         { modern: true, minRam: 1.5, minChrome: 75 },
        // Linux и Unix
        webvm_debian:  { wasm: true, bigint: true, sw: true, secure: true, minRam: 2, minChrome: 85, minCores: 2 },
        webvm_alpine:  { wasm: true, bigint: true, sw: true, secure: true, minRam: 2, minChrome: 85, minCores: 2 },
        archlinux:     { wasm: true, bigint: true, minRam: 2, minChrome: 80 },
        dsl_linux:     { wasm: true, minRam: 1, minChrome: 60 },
        jslinux_xwin:  { wasm: true, minRam: 1, minChrome: 60 },
        ubuntu_web:    { modern: true, minRam: 1, minChrome: 65 },
        freebsd:       { wasm: true, minRam: 2, minChrome: 70 },
        unix_v7:       { wasm: true, minRam: 1, minChrome: 60 },
        plan9:         { wasm: true, minRam: 2, minChrome: 70 },
        // Mac и Amiga
        mac_sys7:      { wasm: true, bigint: true, minRam: 2, minChrome: 75 },
        mac_os8:       { wasm: true, bigint: true, minRam: 2, minChrome: 75 },
        mac_os9:       { wasm: true, bigint: true, secure: true, minRam: 4, minChrome: 85, minCores: 2 },
        mac_osx:       { wasm: true, bigint: true, secure: true, minRam: 4, minChrome: 85, minCores: 2 },
        macos_web:     { modern: true, minRam: 1.5, minChrome: 75 },
        infinite_mac:  { wasm: true, bigint: true, minRam: 2, minChrome: 75 },
        amiga_taws:    { modern: true, minRam: 0.5 },
        amiga_vamiga:  { wasm: true, webgl: true, minRam: 2, minChrome: 75 },
        aros_amiga:    { wasm: true, minRam: 2, minChrome: 70 },
        // Android и экзотика
        android_x86:   { wasm: true, minRam: 2, minChrome: 70 },
        android_sim:   { modern: true, minRam: 1, minChrome: 65 },
        beos5:         { wasm: true, minRam: 2, minChrome: 70 },
        haiku:         { wasm: true, bigint: true, minRam: 2, minChrome: 80 },
        kolibrios:     { wasm: true, minRam: 1, minChrome: 60 },
        serenityos:    { wasm: true, bigint: true, minRam: 2, minChrome: 80 },
        redox:         { wasm: true, bigint: true, minRam: 2, minChrome: 80 },
        daedalos:      { modern: true, wasm: true, webgl: true, minRam: 2, minChrome: 85 },
        // Шуточные ОС
        win96:         { modern: true, minRam: 1, minChrome: 65 },
        win93_v2:      { modern: true, minRam: 1, minChrome: 65 },
        win93_v1:      { modern: true, minRam: 0.5 },
        poolsuite:     { modern: true, minRam: 1, minChrome: 65 },
        os13k:         { modern: true, webgl: true, minRam: 0.5, minChrome: 60 },
        fakeupdate:    { modern: true, minRam: 0.5 }
    };

    var CATS = [
        { id: 'all',           label: '🏛 Все рабочие' },
        { id: 'windows',       label: '🪟 Windows' },
        { id: 'dos',           label: '💾 DOS' },
        { id: 'linux',         label: '🐧 Linux / Unix' },
        { id: 'mac_amiga',     label: '🍎 Mac и Amiga' },
        { id: 'android_other', label: '🤖 Android и др.' },
        { id: 'joke',          label: '🤡 Шуточные ОС', special: true },
        { id: 'favs',          label: '⭐ Избранное' },
        { id: 'incompatible',  label: '🚫 Не запустятся', warn: true }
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
        try { Lampa.Noty.show(text); } catch (e) {}
    }

    function esc(s) {
        return String(s === null || typeof s === 'undefined' ? '' : s)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    function hostOf(url) {
        var m = /^(?:[a-z]+:)?\/\/([^/:?#]+)/i.exec(String(url || ''));
        return (m ? m[1] : String(url || '')).replace(/^www\./i, '');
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

    function findExhibitById(id) {
        for (var i = 0; i < EXHIBITS.length; i++) {
            if (EXHIBITS[i].id === id) return EXHIBITS[i];
        }
        return null;
    }

    function favorites() {
        var ids = store(K.favs, []);
        if (!ids || !ids.length) return [];
        var out = [];
        for (var i = 0; i < ids.length; i++) {
            var ex = findExhibitById(ids[i]);
            if (ex) out.push(ex);
        }
        return out;
    }

    function isFavorite(id) {
        var ids = store(K.favs, []);
        return !!(ids && ids.indexOf(id) >= 0);
    }

    function toggleFavorite(id) {
        var ids = (store(K.favs, []) || []).slice(0);
        var idx = ids.indexOf(id);
        if (idx >= 0) {
            ids.splice(idx, 1);
            save(K.favs, ids);
            noty('Убрано из избранного');
            return false;
        }
        ids.unshift(id);
        save(K.favs, ids);
        var ex = findExhibitById(id);
        noty('В избранном: ' + (ex ? ex.name : id));
        return true;
    }

    function brokenIds() {
        var ids = store(K.broken, []);
        return (ids && ids.length) ? ids.slice(0) : [];
    }

    function isManuallyBroken(id) {
        return brokenIds().indexOf(id) >= 0;
    }

    function toggleManuallyBroken(id) {
        var ids = brokenIds();
        var idx = ids.indexOf(id);
        if (idx >= 0) {
            ids.splice(idx, 1);
            save(K.broken, ids);
            noty('ОС возвращена в рабочие');
            return false;
        }
        ids.unshift(id);
        save(K.broken, ids);
        var ex = findExhibitById(id);
        noty('Перенесено в «Не запустятся»: ' + (ex ? ex.name : id));
        return true;
    }

    // =========================================================================
    // ПРОВЕРКА УСТРОЙСТВА И АВТОФИЛЬТРАЦИЯ НЕСОВМЕСТИМЫХ ОС
    // =========================================================================
    function platformIs(name) {
        try {
            if (window.Lampa && Lampa.Platform && typeof Lampa.Platform.is === 'function') {
                return !!Lampa.Platform.is(name);
            }
        } catch (e) {}
        return false;
    }

    function probeWebGL() {
        try {
            if (typeof document === 'undefined' || !document.createElement) return false;
            var canvas = document.createElement('canvas');
            if (!canvas || typeof canvas.getContext !== 'function') return false;
            var gl = canvas.getContext('webgl2') || canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
            return !!gl;
        } catch (e) {}
        return false;
    }

    function probeDevice(override) {
        var ua = '';
        try { ua = (typeof navigator !== 'undefined' && navigator && navigator.userAgent) ? String(navigator.userAgent) : ''; } catch (e) {}

        var chromeMatch = /(?:Chrome|Chromium|CriOS)\/(\d+)/i.exec(ua);
        var chromeVer = chromeMatch ? (parseInt(chromeMatch[1], 10) || 0) : 0;

        var isOrsay = platformIs('orsay') || /Maple|Orsay/i.test(ua);
        var isNetCast = platformIs('netcast') || /NetCast/i.test(ua);
        var isTizen = platformIs('tizen') || /Tizen/i.test(ua);
        var isWebOS = platformIs('webos') || /Web0S|WebOS/i.test(ua);
        var isAndroid = platformIs('android') || /Android/i.test(ua);
        var isIOS = /iPhone|iPad|iPod/i.test(ua);
        var isTv = isOrsay || isNetCast || isTizen || isWebOS || platformIs('tv') || /SMART-TV|SmartTV|Android TV|BRAVIA|AFTB|AFTT|AFTS|AFTM|MIBOX/i.test(ua);

        var platformName = 'ПК / Браузер';
        if (isOrsay) platformName = 'Samsung Orsay TV';
        else if (isNetCast) platformName = 'LG NetCast TV';
        else if (isTizen) platformName = 'Samsung Tizen TV';
        else if (isWebOS) platformName = 'LG WebOS TV';
        else if (isAndroid && isTv) platformName = 'Android TV';
        else if (isAndroid) platformName = 'Android';
        else if (isIOS) platformName = 'iOS';
        else if (isTv) platformName = 'Smart TV';

        var hasWasm = false;
        try { hasWasm = (typeof WebAssembly === 'object' && WebAssembly !== null && typeof WebAssembly.instantiate === 'function'); } catch (e2) {}

        var hasBigInt = false;
        try { hasBigInt = (typeof BigInt === 'function'); } catch (e3) {}

        var hasGrid = false;
        try {
            hasGrid = !!(typeof CSS !== 'undefined' && CSS && typeof CSS.supports === 'function' && CSS.supports('display', 'grid'));
        } catch (e4) {}
        if (!hasGrid && !isOrsay && !isNetCast && (!chromeVer || chromeVer >= 57)) {
            // В тестовых/минимальных окружениях без CSS.supports опираемся на ES6 + версию
            hasGrid = (typeof Promise === 'function');
        }
        var hasModern = (typeof Promise === 'function') && !isOrsay && !isNetCast && hasGrid;

        var hasWebGL = probeWebGL();
        // Если canvas.getContext отсутствует в минимальной среде, но это не старый ТВ — не считаем WebGL сломанным без проверки
        try {
            var testCanvas = document.createElement('canvas');
            if (!testCanvas || typeof testCanvas.getContext !== 'function') hasWebGL = true;
        } catch (e5) {}

        var isSecure = true;
        try {
            if (typeof window.isSecureContext === 'boolean') isSecure = window.isSecureContext;
            else if (window.location && window.location.protocol === 'http:') isSecure = false;
        } catch (e6) {}

        var hasSW = false;
        try { hasSW = !!(typeof navigator !== 'undefined' && navigator && ('serviceWorker' in navigator)) && isSecure; } catch (e7) {}

        var ram = null;
        var ramEstimated = false;
        try {
            if (typeof navigator !== 'undefined' && navigator && typeof navigator.deviceMemory === 'number' && navigator.deviceMemory > 0) {
                ram = navigator.deviceMemory;
            }
        } catch (e8) {}

        if (ram === null) {
            if (isOrsay || isNetCast) { ram = 0.5; ramEstimated = true; }
            else if ((isTizen || isWebOS) && chromeVer > 0 && chromeVer < 70) { ram = 1; ramEstimated = true; }
            else if (isTizen || isWebOS) { ram = 1.5; ramEstimated = true; }
        }

        var cores = 0;
        try {
            if (typeof navigator !== 'undefined' && navigator && typeof navigator.hardwareConcurrency === 'number') {
                cores = navigator.hardwareConcurrency;
            }
        } catch (e9) {}

        var screenW = 0;
        var screenH = 0;
        try {
            screenW = window.innerWidth || (document.documentElement && document.documentElement.clientWidth) || 0;
            screenH = window.innerHeight || (document.documentElement && document.documentElement.clientHeight) || 0;
        } catch (e10) {}

        var caps = {
            platform: platformName,
            isTv: isTv,
            legacyTv: isOrsay || isNetCast || (chromeVer > 0 && chromeVer < 57),
            chromeVer: chromeVer,
            wasm: hasWasm,
            bigint: hasBigInt,
            webgl: hasWebGL,
            modern: hasModern,
            secure: isSecure,
            sw: hasSW,
            ram: ram,
            ramEstimated: ramEstimated,
            cores: cores,
            screenW: screenW,
            screenH: screenH
        };

        if (override && typeof override === 'object') {
            for (var k in override) {
                if (Object.prototype.hasOwnProperty.call(override, k)) caps[k] = override[k];
            }
        }

        return caps;
    }

    function checkExhibit(ex, caps) {
        var c = caps || probeDevice();
        var req = EXHIBIT_REQS[ex.id] || {};
        var reasons = [];
        var manual = isManuallyBroken(ex.id);

        if (manual) {
            reasons.push('Отмечена вручную на этом устройстве');
        }
        if (req.wasm && !c.wasm) {
            reasons.push('Нет поддержки WebAssembly');
        }
        if (req.bigint && !c.bigint) {
            reasons.push('Нет поддержки BigInt (старый JS-движок)');
        }
        if (req.webgl && !c.webgl) {
            reasons.push('Нет поддержки WebGL');
        }
        if (req.modern && !c.modern) {
            reasons.push('Старый браузер (нет ES6 / CSS Grid)');
        }
        if (req.sw && !c.sw) {
            reasons.push(c.secure ? 'Нет ServiceWorker' : 'Нужен HTTPS (ServiceWorker)');
        } else if (req.secure && !c.secure) {
            reasons.push('Нужен защищённый HTTPS');
        }
        if (req.minChrome && c.chromeVer > 0 && c.chromeVer < req.minChrome) {
            reasons.push('Старый движок (Chrome ' + c.chromeVer + ', нужен ' + req.minChrome + '+)');
        }
        if (req.minRam && typeof c.ram === 'number' && c.ram > 0 && c.ram < req.minRam) {
            reasons.push('Мало ОЗУ (нужно ≥ ' + req.minRam + ' ГБ, сейчас ' + (c.ramEstimated ? '~' : '') + c.ram + ' ГБ)');
        }
        if (req.minCores && c.cores > 0 && c.cores < req.minCores) {
            reasons.push('Слабый CPU (нужно ≥ ' + req.minCores + ' ядра, сейчас ' + c.cores + ')');
        }
        if (c.legacyTv && (req.wasm || req.minRam >= 1)) {
            if (reasons.indexOf('Устаревший браузер Smart TV') < 0 && !reasons.length) {
                reasons.push('Устаревший браузер Smart TV');
            }
        }

        return {
            ok: reasons.length === 0,
            manual: manual,
            reasons: reasons
        };
    }

    function auditCatalog(caps) {
        var c = caps || probeDevice();
        var map = {};
        var okList = [];
        var badList = [];

        for (var i = 0; i < EXHIBITS.length; i++) {
            var ex = EXHIBITS[i];
            var res = checkExhibit(ex, c);
            map[ex.id] = res;
            if (res.ok) okList.push(ex);
            else badList.push(ex);
        }

        return {
            caps: c,
            map: map,
            compatible: okList,
            incompatible: badList
        };
    }

    // =========================================================================
    // СТИЛИ
    // =========================================================================
    function baseCSS() {
        return [
            '.mus-screen{display:flex;flex-direction:column;height:100%;width:100%;box-sizing:border-box;padding:1.1em 1.3em;overflow:hidden}',
            '.mus-head{display:flex;align-items:baseline;gap:0.85em;flex-wrap:wrap;margin-bottom:0.45em}',
            '.mus-title{font-size:1.48em;font-weight:700}',
            '.mus-sub{font-size:0.8em;opacity:0.6}',
            '.mus-hint{font-size:0.75em;opacity:0.46;margin-left:auto}',
            '.mus-probe{display:flex;align-items:center;justify-content:space-between;gap:0.7em;flex-wrap:wrap;margin-bottom:0.55em;',
            '  padding:0.42em 0.85em;border-radius:0.75em;background:rgba(78,225,160,0.1);border:0.12em solid rgba(78,225,160,0.28);',
            '  font-size:0.78em;cursor:pointer}',
            '.mus-probe--warn{background:rgba(248,113,113,0.11);border-color:rgba(248,113,113,0.34)}',
            '.mus-probe.focus{border-color:#f6c453;background:rgba(255,255,255,0.16)}',
            '.mus-probe__stat{font-weight:600;white-space:nowrap}',
            '.mus-chips{display:flex;gap:0.4em;flex-wrap:wrap;margin-bottom:0.7em}',
            '.mus-chip{padding:0.36em 0.82em;border-radius:2em;background:rgba(255,255,255,0.07);font-size:0.82em;cursor:pointer;border:0.12em solid transparent}',
            '.mus-chip--joke{background:rgba(255,158,68,0.14)}',
            '.mus-chip--warn{background:rgba(239,68,68,0.16);color:#fecaca}',
            '.mus-chip--active{background:rgba(255,255,255,0.18);font-weight:600}',
            '.mus-chip--warn.mus-chip--active{background:rgba(239,68,68,0.34);color:#fff}',
            '.mus-chip.focus{background:rgba(255,255,255,0.24);border-color:#f6c453}',
            '.mus-grid{display:flex;flex-wrap:wrap;align-content:flex-start;overflow-y:auto;flex:1;min-height:0}',
            '.mus-card{position:relative;width:calc(25% - 0.7em);margin:0.35em;box-sizing:border-box;padding:0.85em;border-radius:1em;',
            '  background:rgba(255,255,255,0.06);border:0.14em solid transparent;cursor:pointer;',
            '  display:flex;flex-direction:column;transition:transform 0.15s ease,background 0.15s ease,border-color 0.15s ease}',
            '.mus-card--joke{background:linear-gradient(155deg,rgba(255,140,66,0.12) 0%,rgba(168,85,247,0.1) 100%)}',
            '.mus-card--bad{background:rgba(239,68,68,0.09);border-color:rgba(239,68,68,0.35);opacity:0.88}',
            '.mus-card.focus{background:rgba(255,255,255,0.16);border-color:#f6c453;transform:scale(1.035);opacity:1}',
            '.mus-card--bad.focus{background:rgba(239,68,68,0.2);border-color:#f87171}',
            '.mus-card__top{display:flex;align-items:center;justify-content:space-between;gap:0.4em}',
            '.mus-card__emoji{font-size:1.75em;line-height:1.1}',
            '.mus-card__year{font-size:0.72em;font-weight:600;padding:0.15em 0.55em;border-radius:1em;background:rgba(255,255,255,0.12);opacity:0.85}',
            '.mus-card__bad-tag{font-size:0.68em;font-weight:700;padding:0.16em 0.55em;border-radius:1em;background:rgba(239,68,68,0.32);color:#fecaca;white-space:nowrap}',
            '.mus-card__name{margin-top:0.42em;font-size:0.95em;font-weight:600;line-height:1.22}',
            '.mus-card__note{margin-top:0.26em;font-size:0.74em;opacity:0.65;line-height:1.3;flex:1}',
            '.mus-card__reason{margin-top:0.45em;padding:0.28em 0.5em;border-radius:0.5em;background:rgba(239,68,68,0.2);color:#fecaca;font-size:0.7em;line-height:1.28;font-weight:600}',
            '.mus-card__foot{display:flex;align-items:center;justify-content:space-between;margin-top:0.55em;font-size:0.7em;opacity:0.65}',
            '.mus-card__eng{padding:0.1em 0.45em;border-radius:0.4em;background:rgba(0,0,0,0.3);font-weight:600}',
            '.mus-empty{padding:1.5em 0.5em;opacity:0.65;line-height:1.5}',
            '.mus-bar{display:flex;gap:0.4em;flex-wrap:wrap;margin-bottom:0.55em}',
            '.mus-btn{padding:0.42em 0.88em;border-radius:0.7em;background:rgba(255,255,255,0.08);font-size:0.82em;cursor:pointer;border:0.12em solid transparent}',
            '.mus-btn.focus{background:rgba(255,255,255,0.22);border-color:#f6c453}',
            '.mus-frame{border:0;width:100%;flex:1;min-height:0;border-radius:0.8em;background:#0d1117}',
            '@media (max-width:1100px){.mus-card{width:calc(33.33% - 0.7em)}}',
            '@media (max-width:700px){.mus-screen{padding:0.8em}.mus-card{width:calc(50% - 0.7em)}.mus-hint{display:none}}',
            '@media (prefers-reduced-motion:reduce){.mus-card{transition:none}}'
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

        if (dir === 'left') { if (i % cols === 0) return -1; next = i - 1; }
        else if (dir === 'right') { if (i % cols === cols - 1 || i === n - 1) return -1; next = i + 1; }
        else if (dir === 'up') { if (i - cols < 0) return -1; next = i - cols; }
        else if (dir === 'down') { if (i + cols > n - 1) return -1; next = i + cols; }

        return this.focus(next);
    };

    IndexNav.prototype.current = function () {
        return this.index >= 0 ? this.items[this.index] : null;
    };

    // =========================================================================
    // ЦИФРЫ 1–9
    // =========================================================================
    var digitCb = null;
    var digitListener = null;

    function bindDigits(cb) {
        unbindDigits();
        digitCb = cb;
        try {
            if (!Lampa.Keypad || !Lampa.Keypad.listener || typeof Lampa.Keypad.listener.follow !== 'function') return;
            digitListener = function (e) {
                if (!e || e.code === undefined) return;
                if (e.code >= 49 && e.code <= 57 && digitCb) digitCb(e.code - 48);
            };
            Lampa.Keypad.listener.follow('keydown', digitListener);
        } catch (e) {}
    }

    function unbindDigits() {
        try {
            if (digitListener && Lampa.Keypad && Lampa.Keypad.listener && typeof Lampa.Keypad.listener.remove === 'function') {
                Lampa.Keypad.listener.remove('keydown', digitListener);
            }
        } catch (e) {}
        digitListener = null;
        digitCb = null;
    }

    function showPlaque(ex, backCtrl) {
        try {
            Lampa.Select.show({
                title: ex.emoji + ' ' + ex.name + ' (' + ex.year + ')',
                items: [
                    { title: '📅 Эпоха: ' + ex.year + ' · Движок: ' + ex.engine, action: 'none' },
                    { title: '📜 ' + (ex.facts || ex.note), action: 'none' },
                    { title: '🌐 Адрес: ' + hostOf(ex.url), action: 'none' },
                    { title: '▶ Запустить систему', action: 'run' },
                    { title: '🔗 Открыть во внешнем браузере', action: 'ext' }
                ],
                onSelect: function (item) {
                    if (item.action === 'run') { openExhibit(ex); return; }
                    if (item.action === 'ext') openExternalUrl(ex.url);
                    try { Lampa.Controller.toggle(backCtrl); } catch (e) {}
                },
                onBack: function () { try { Lampa.Controller.toggle(backCtrl); } catch (e) {} }
            });
        } catch (e) { noty(ex.facts || ex.note); }
    }

    function openExhibit(ex, customUrl) {
        if (!ex || !ex.url) return;
        var targetUrl = customUrl || ex.url;
        logInfo('Запуск экспоната ОС', { id: ex.id, name: ex.name, host: hostOf(targetUrl) });
        try {
            Lampa.Activity.push({
                url: targetUrl,
                title: ex.name,
                component: SCREEN_VIEW,
                exhibit_id: ex.id,
                exhibit_url: targetUrl,
                page: 1
            });
        } catch (e) {
            logError('Не удалось открыть экспонат', { id: ex.id, error: e.message });
            noty('Не удалось открыть ОС');
        }
    }

    // =========================================================================
    // ЭКРАН: ЛАУНЧЕР ЦИФРОВОГО МУЗЕЯ ОС (С АВТОПРОВЕРКОЙ УСТРОЙСТВА)
    // =========================================================================
    var lastMuseumCat = 'all';

    function MuseumHomeComponent(object) {
        var _this = this;
        var root = document.createElement('div');
        var probeBox = document.createElement('div');
        var chipsBox = document.createElement('div');
        var gridBox = document.createElement('div');
        var subLine = document.createElement('div');
        var chipNav = new IndexNav([], CATS.length);
        var cardNav = new IndexNav([], 4);
        var zone = 'cards'; // 'probe' | 'chips' | 'cards'
        var cat = (object && object.cat) ? object.cat : lastMuseumCat;
        var itemsList = [];
        var audit = auditCatalog(object && object.probeOverride ? probeDevice(object.probeOverride) : probeDevice());

        function runDeviceAudit() {
            var caps = (object && object.probeOverride) ? probeDevice(object.probeOverride) : probeDevice();
            audit = auditCatalog(caps);
            logInfo('Проверка устройства в Музее ОС', {
                platform: caps.platform,
                chrome: caps.chromeVer,
                ram: caps.ram,
                wasm: caps.wasm,
                bigint: caps.bigint,
                webgl: caps.webgl,
                sw: caps.sw,
                compatible: audit.compatible.length,
                incompatible: audit.incompatible.length
            });
            return audit;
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

        function filtered() {
            if (cat === 'incompatible') return audit.incompatible.slice(0);
            if (cat === 'favs') return favorites();
            if (cat === 'all') return audit.compatible.slice(0);
            var out = [];
            for (var i = 0; i < audit.compatible.length; i++) {
                if (audit.compatible[i].cat === cat) out.push(audit.compatible[i]);
            }
            return out;
        }

        function clearAllFocus() {
            probeBox.classList.remove('focus');
            var boxes = [chipsBox, gridBox];
            for (var b = 0; b < boxes.length; b++) {
                var els = boxes[b].querySelectorAll('.focus');
                for (var i = 0; i < els.length; i++) els[i].classList.remove('focus');
            }
        }

        function buildProbeBanner() {
            var c = audit.caps;
            var badCount = audit.incompatible.length;
            var okCount = audit.compatible.length;

            probeBox.className = 'mus-probe' + (badCount > 0 ? ' mus-probe--warn' : '') + (zone === 'probe' ? ' focus' : '');

            var specs = [c.platform];
            if (c.chromeVer > 0) specs.push('Chrome ' + c.chromeVer);
            if (typeof c.ram === 'number' && c.ram > 0) specs.push((c.ramEstimated ? '~' : '') + c.ram + ' ГБ ОЗУ');
            specs.push('WASM ' + (c.wasm ? '✓' : '✖'));
            specs.push('BigInt ' + (c.bigint ? '✓' : '✖'));
            specs.push('WebGL ' + (c.webgl ? '✓' : '✖'));

            var statText = badCount > 0
                ? ('✅ запустятся: ' + okCount + ' · 🚫 не запустятся: ' + badCount)
                : ('✅ все ' + okCount + ' из ' + EXHIBITS.length + ' ОС совместимы');

            probeBox.innerHTML = ''
                + '<span>🔍 Проверка устройства: ' + esc(specs.join(' · ')) + '</span>'
                + '<span class="mus-probe__stat">' + esc(statText) + '</span>';
        }

        function showDeviceReport() {
            var c = audit.caps;
            var items = [
                { title: '🖥 Платформа: ' + c.platform + (c.screenW ? (' (' + c.screenW + '×' + c.screenH + ')') : ''), action: 'none' },
                { title: '⚙️ WebAssembly: ' + (c.wasm ? '✓ поддерживается' : '✖ нет (эмуляторы v86/WASM не запустятся)'), action: 'none' },
                { title: '🔢 BigInt: ' + (c.bigint ? '✓ есть' : '✖ нет') + ' · WebGL: ' + (c.webgl ? '✓ есть' : '✖ нет'), action: 'none' },
                { title: '🔒 HTTPS / ServiceWorker: ' + (c.sw ? '✓ есть' : (c.secure ? '✖ нет SW' : '✖ открыто без HTTPS')), action: 'none' },
                { title: '🧠 Память (ОЗУ): ' + (typeof c.ram === 'number' ? ((c.ramEstimated ? '~' : '') + c.ram + ' ГБ') : 'не сообщается браузером') + (c.cores ? (' · CPU: ' + c.cores + ' яд.') : ''), action: 'none' },
                { title: '🌐 Движок: ' + (c.chromeVer ? ('Chromium ' + c.chromeVer) : 'не-Chromium / встроенный') + (c.modern ? ' · ES6/Grid ✓' : ' · устаревший'), action: 'none' }
            ];

            if (audit.incompatible.length > 0) {
                items.push({ title: '🚫 Открыть «Не запустятся» (' + audit.incompatible.length + ')', action: 'bad' });
            }
            items.push({ title: '🔄 Повторить проверку устройства', action: 'recheck' });

            try {
                Lampa.Select.show({
                    title: '🔍 Проверка устройства',
                    items: items,
                    onSelect: function (item) {
                        if (item.action === 'bad') { setCat('incompatible'); }
                        else if (item.action === 'recheck') {
                            runDeviceAudit();
                            refresh(true);
                            noty('Проверка завершена: рабочих ' + audit.compatible.length + ', не запустятся ' + audit.incompatible.length);
                        }
                        try { Lampa.Controller.toggle(SCREEN_HOME); } catch (e) {}
                    },
                    onBack: function () { try { Lampa.Controller.toggle(SCREEN_HOME); } catch (e) {} }
                });
            } catch (e) {}
        }

        function buildChips() {
            var prev = chipNav.index;
            chipsBox.innerHTML = '';
            var favCount = favorites().length;
            var badCount = audit.incompatible.length;
            var els = [];
            var activeIdx = 0;

            for (var i = 0; i < CATS.length; i++) {
                (function (c, idx) {
                    if (c.id === cat) activeIdx = idx;
                    var el = document.createElement('div');
                    el.className = 'mus-chip'
                        + (c.special ? ' mus-chip--joke' : '')
                        + (c.warn ? ' mus-chip--warn' : '')
                        + (c.id === cat ? ' mus-chip--active' : '');

                    var lbl = c.label;
                    if (c.id === 'all') lbl = c.label + ' (' + audit.compatible.length + ')';
                    else if (c.id === 'favs' && favCount) lbl = c.label + ' (' + favCount + ')';
                    else if (c.id === 'incompatible') lbl = c.label + ' (' + badCount + ')';

                    el.textContent = lbl;
                    el.addEventListener('click', function () { setCat(c.id); });
                    el.addEventListener('hover:enter', function () { setCat(c.id); });
                    chipsBox.appendChild(el);
                    els.push(el);
                })(CATS[i], i);
            }

            chipNav = new IndexNav(els, els.length);
            if (zone === 'chips') chipNav.focus(prev >= 0 ? prev : activeIdx, true);
            else chipNav.index = activeIdx;
        }

        function showIncompatibleDialog(ex, evRes) {
            var items = [];
            for (var r = 0; r < evRes.reasons.length; r++) {
                items.push({ title: '⚠ ' + evRes.reasons[r], action: 'none' });
            }
            items.push({ title: '🔗 Открыть во внешнем браузере', action: 'ext' });
            items.push({ title: '⚠️ Попробовать запустить всё равно', action: 'force' });
            if (evRes.manual) {
                items.push({ title: '✅ Вернуть в рабочие (снять пометку)', action: 'unmark' });
            }
            items.push({ title: '📜 Историческая справка', action: 'info' });

            try {
                Lampa.Select.show({
                    title: '🚫 Не запустится · ' + ex.name,
                    items: items,
                    onSelect: function (item) {
                        if (item.action === 'force') { openExhibit(ex); return; }
                        if (item.action === 'ext') openExternalUrl(ex.url);
                        if (item.action === 'unmark') {
                            toggleManuallyBroken(ex.id);
                            runDeviceAudit();
                            refresh(true);
                        }
                        if (item.action === 'info') { showPlaque(ex, SCREEN_HOME); return; }
                        try { Lampa.Controller.toggle(SCREEN_HOME); } catch (e) {}
                    },
                    onBack: function () { try { Lampa.Controller.toggle(SCREEN_HOME); } catch (e) {} }
                });
            } catch (e) { openExhibit(ex); }
        }

        function activateExhibit(ex) {
            var evRes = audit.map[ex.id] || checkExhibit(ex, audit.caps);
            if (!evRes.ok) {
                showIncompatibleDialog(ex, evRes);
                return;
            }
            openExhibit(ex);
        }

        function buildGrid() {
            gridBox.innerHTML = '';
            itemsList = filtered();
            subLine.textContent = 'показано: ' + itemsList.length + ' · всего в музее: ' + EXHIBITS.length;
            var cards = [];

            if (!itemsList.length) {
                var empty = document.createElement('div');
                empty.className = 'mus-empty';
                if (cat === 'incompatible') {
                    empty.textContent = '✅ Отличные новости! На этом устройстве совместимы все ' + EXHIBITS.length + ' ОС музея.';
                } else if (cat === 'favs') {
                    empty.textContent = 'В избранном пока пусто. Удерживайте OK на любой ОС в музее, чтобы добавить её сюда.';
                } else {
                    empty.textContent = 'В этом зале нет совместимых ОС для текущего устройства — проверьте категорию «🚫 Не запустятся».';
                }
                gridBox.appendChild(empty);
                cardNav = new IndexNav([], columns());
                return;
            }

            for (var i = 0; i < itemsList.length; i++) {
                (function (ex, idx) {
                    var evRes = audit.map[ex.id] || checkExhibit(ex, audit.caps);
                    var isBad = !evRes.ok;

                    var card = document.createElement('div');
                    card.className = 'mus-card'
                        + (isBad ? ' mus-card--bad' : (ex.cat === 'joke' ? ' mus-card--joke' : ''));
                    card.setAttribute('data-idx', String(idx));
                    card.setAttribute('data-compat', isBad ? '0' : '1');

                    var badges = '';
                    if (idx < 9) badges += '[' + (idx + 1) + '] ';
                    if (ex.mirrors && ex.mirrors.length) badges += '🔀 ';
                    if (isFavorite(ex.id)) badges += '⭐';

                    var topRight = isBad
                        ? '<div class="mus-card__bad-tag">🚫 Не запустится</div>'
                        : '<div class="mus-card__year">' + esc(ex.year) + '</div>';

                    var reasonHtml = isBad
                        ? '<div class="mus-card__reason">⚠ ' + esc(evRes.reasons.join(' · ')) + '</div>'
                        : '';

                    card.innerHTML = ''
                        + '<div class="mus-card__top">'
                        + '  <div class="mus-card__emoji">' + ex.emoji + '</div>'
                        + '  ' + topRight
                        + '</div>'
                        + '<div class="mus-card__name">' + esc(ex.name) + '</div>'
                        + '<div class="mus-card__note">' + esc(ex.note) + '</div>'
                        + reasonHtml
                        + '<div class="mus-card__foot">'
                        + '  <span class="mus-card__eng">' + esc(ex.engine) + '</span>'
                        + '  <span>' + esc(badges.trim()) + '</span>'
                        + '</div>';

                    card.addEventListener('click', function () { activateExhibit(ex); });
                    card.addEventListener('hover:enter', function () { activateExhibit(ex); });
                    card.addEventListener('contextmenu', function (ev) {
                        if (ev && ev.preventDefault) ev.preventDefault();
                        exhibitMenu(ex);
                    });

                    gridBox.appendChild(card);
                    cards.push(card);
                })(itemsList[i], i);
            }

            cardNav = new IndexNav(cards, columns());
        }

        function toProbe() {
            zone = 'probe';
            clearAllFocus();
            probeBox.classList.add('focus');
        }

        function toChips() {
            zone = 'chips';
            clearAllFocus();
            chipNav.focus(chipNav.index < 0 ? 0 : chipNav.index, true);
        }

        function toCards() {
            if (!cardNav.items.length) return toChips();
            zone = 'cards';
            clearAllFocus();
            cardNav.focus(cardNav.index < 0 ? 0 : cardNav.index, true);
        }

        function refresh(focusCards) {
            buildProbeBanner();
            buildChips();
            buildGrid();
            if (focusCards === false || !cardNav.items.length) toChips();
            else toCards();
        }

        function setCat(next) {
            cat = next;
            lastMuseumCat = next;
            cardNav.index = 0;
            refresh(true);
        }

        function exhibitMenu(ex) {
            var evRes = audit.map[ex.id] || checkExhibit(ex, audit.caps);
            var items = [
                { title: evRes.ok ? '▶ Запустить систему' : '⚠️ Попробовать запустить всё равно', action: 'run' },
                { title: '📜 Историческая справка', action: 'info' }
            ];
            if (ex.mirrors && ex.mirrors.length) {
                items.push({ title: '🔀 Выбрать зеркало (' + (ex.mirrors.length + 1) + ')', action: 'mirrors' });
            }
            items.push({
                title: isFavorite(ex.id) ? '✖ Убрать из избранного' : '⭐ В избранное',
                action: 'fav'
            });
            items.push({
                title: isManuallyBroken(ex.id) ? '✅ Вернуть в рабочие' : '🚫 Отметить: не запускается',
                action: 'broken'
            });
            items.push({ title: '🔗 Открыть во внешнем браузере', action: 'ext' });

            try {
                Lampa.Select.show({
                    title: (evRes.ok ? ex.emoji : '🚫') + ' ' + ex.name,
                    items: items,
                    onSelect: function (item) {
                        if (item.action === 'run') { openExhibit(ex); return; }
                        if (item.action === 'info') { showPlaque(ex, SCREEN_HOME); return; }
                        if (item.action === 'mirrors') { openMirrorSelect(ex, SCREEN_HOME); return; }
                        if (item.action === 'fav') { toggleFavorite(ex.id); refresh(true); }
                        if (item.action === 'broken') { toggleManuallyBroken(ex.id); runDeviceAudit(); refresh(true); }
                        if (item.action === 'ext') openExternalUrl(ex.url);
                        try { Lampa.Controller.toggle(SCREEN_HOME); } catch (e) {}
                    },
                    onBack: function () { try { Lampa.Controller.toggle(SCREEN_HOME); } catch (e) {} }
                });
            } catch (e) {}
        }

        function openMirrorSelect(ex, backCtrl) {
            var all = [ex.url].concat(ex.mirrors || []);
            var items = [];
            for (var i = 0; i < all.length; i++) {
                items.push({
                    title: (i === 0 ? '★ Основной: ' : '🔀 Зеркало ' + i + ': ') + hostOf(all[i]),
                    url: all[i]
                });
            }
            try {
                Lampa.Select.show({
                    title: 'Зеркала · ' + ex.name,
                    items: items,
                    onSelect: function (item) { openExhibit(ex, item.url); },
                    onBack: function () { try { Lampa.Controller.toggle(backCtrl); } catch (e) {} }
                });
            } catch (e) {}
        }

        function controller() {
            return {
                toggle: function () {
                    if (zone === 'probe') toProbe();
                    else if (zone === 'chips') chipNav.focus(chipNav.index < 0 ? 0 : chipNav.index, true);
                    else if (cardNav.items.length) cardNav.focus(cardNav.index < 0 ? 0 : cardNav.index, true);
                    else toChips();
                },
                update: function () {},
                up: function () {
                    if (zone === 'probe') return;
                    if (zone === 'chips') { toProbe(); return; }
                    if (cardNav.move('up') < 0) toChips();
                },
                down: function () {
                    if (zone === 'probe') { toChips(); return; }
                    if (zone === 'chips') { toCards(); return; }
                    cardNav.move('down');
                },
                left: function () {
                    if (zone === 'probe') { try { Lampa.Controller.toggle('menu'); } catch (e) {} return; }
                    if (zone === 'chips') {
                        if (chipNav.move('left') < 0) { try { Lampa.Controller.toggle('menu'); } catch (e) {} }
                        return;
                    }
                    if (cardNav.move('left') < 0) { try { Lampa.Controller.toggle('menu'); } catch (e) {} }
                },
                right: function () {
                    if (zone === 'probe') return;
                    if (zone === 'chips') { chipNav.move('right'); return; }
                    cardNav.move('right');
                },
                enter: function () {
                    if (zone === 'probe') { showDeviceReport(); return; }
                    var el = zone === 'chips' ? chipNav.current() : cardNav.current();
                    if (el) el.click();
                },
                long: function () {
                    if (zone === 'probe') { showDeviceReport(); return; }
                    if (zone !== 'cards') return;
                    var el = cardNav.current();
                    if (!el) return;
                    var idx = parseInt(el.getAttribute('data-idx'), 10);
                    if (!isNaN(idx) && itemsList[idx]) exhibitMenu(itemsList[idx]);
                },
                back: function () {
                    if (zone === 'probe') { toChips(); return; }
                    if (zone === 'chips' && cardNav.items.length) { toCards(); return; }
                    Lampa.Activity.backward();
                }
            };
        }

        this.create = function () {
            runDeviceAudit();
            logInfo('Открыт Цифровой музей ОС', {
                cat: cat,
                total: EXHIBITS.length,
                compatible: audit.compatible.length,
                incompatible: audit.incompatible.length
            });
            injectStyles();
            root.className = 'mus-screen';

            var head = document.createElement('div');
            head.className = 'mus-head';

            var title = document.createElement('div');
            title.className = 'mus-title';
            title.textContent = '🏛 Цифровой музей ОС';

            subLine.className = 'mus-sub';

            var hint = document.createElement('div');
            hint.className = 'mus-hint';
            hint.textContent = 'OK — запустить ОС · удерж. OK — справка / зеркала / пометка';

            head.appendChild(title);
            head.appendChild(subLine);
            head.appendChild(hint);

            probeBox.addEventListener('click', showDeviceReport);
            probeBox.addEventListener('hover:enter', showDeviceReport);

            chipsBox.className = 'mus-chips';
            gridBox.className = 'mus-grid';

            root.appendChild(head);
            root.appendChild(probeBox);
            root.appendChild(chipsBox);
            root.appendChild(gridBox);

            refresh(true);

            _this.activity.loader(false);
            _this.activity.toggle();
        };

        this.start = function () {
            runDeviceAudit();
            refresh(zone === 'cards');
            Lampa.Controller.add(SCREEN_HOME, controller());
            Lampa.Controller.toggle(SCREEN_HOME);
            bindDigits(function (n) {
                if (zone !== 'cards') return;
                if (n >= 1 && n <= itemsList.length) activateExhibit(itemsList[n - 1]);
            });
        };

        this.pause = function () {};
        this.stop = function () { unbindDigits(); };
        this.render = function (js) { return js ? root : (window.$ ? $(root) : root); };
        this.destroy = function () {
            unbindDigits();
            if (root.parentNode) root.parentNode.removeChild(root);
        };
    }

    // =========================================================================
    // ЭКРАН: ПРОСМОТР И ЗАПУСК ВЫБРАННОЙ БРАУЗЕРНОЙ ОС
    // =========================================================================
    function MuseumViewComponent(object) {
        var _this = this;
        var ex = findExhibitById(object && object.exhibit_id) || {
            id: 'custom',
            name: (object && object.title) || 'ОС',
            year: '',
            engine: 'Web',
            emoji: '🖥',
            url: (object && (object.exhibit_url || object.url)) || '',
            note: '',
            facts: ''
        };
        var activeUrl = (object && (object.exhibit_url || object.url)) || ex.url;

        var root = document.createElement('div');
        var bar = document.createElement('div');
        var subLine = document.createElement('div');
        var frameWrap = document.createElement('div');
        var frameEl = null;
        var barNav = new IndexNav([], 6);

        function allUrls() {
            var list = [ex.url];
            var ms = ex.mirrors || [];
            for (var i = 0; i < ms.length; i++) {
                if (ms[i] && list.indexOf(ms[i]) < 0) list.push(ms[i]);
            }
            if (activeUrl && list.indexOf(activeUrl) < 0) list.unshift(activeUrl);
            return list;
        }

        function mountFrame() {
            frameWrap.innerHTML = '';
            frameEl = document.createElement('iframe');
            frameEl.className = 'mus-frame';
            frameEl.setAttribute('referrerpolicy', 'no-referrer');
            frameEl.setAttribute('allow', 'fullscreen; pointer-lock; clipboard-read; clipboard-write; autoplay');
            frameEl.setAttribute('allowfullscreen', 'true');
            frameEl.src = activeUrl;
            frameWrap.appendChild(frameEl);
            subLine.textContent = (ex.year ? (ex.year + ' · ') : '') + ex.engine + ' · ' + hostOf(activeUrl)
                + ' · если экран пустой — нажмите «🔗 Внешний браузер»';
        }

        function openMirrorMenu() {
            var list = allUrls();
            var items = [];
            for (var i = 0; i < list.length; i++) {
                items.push({
                    title: (list[i] === activeUrl ? '✓ ' : '🔀 ') + hostOf(list[i]),
                    url: list[i]
                });
            }
            try {
                Lampa.Select.show({
                    title: 'Зеркала · ' + ex.name,
                    items: items,
                    onSelect: function (item) {
                        if (item.url && item.url !== activeUrl) {
                            activeUrl = item.url;
                            mountFrame();
                        }
                        try { Lampa.Controller.toggle(SCREEN_VIEW); } catch (e) {}
                    },
                    onBack: function () { try { Lampa.Controller.toggle(SCREEN_VIEW); } catch (e) {} }
                });
            } catch (e) {}
        }

        function buildBar() {
            var prev = barNav.index;
            bar.innerHTML = '';
            var fav = isFavorite(ex.id);
            var broken = isManuallyBroken(ex.id);
            var defs = [
                { label: '⬅ К музею', fn: function () { Lampa.Activity.backward(); } },
                { label: '🔄 Перезагрузить', fn: mountFrame },
                { label: '📜 О системе', fn: function () { showPlaque(ex, SCREEN_VIEW); } },
                {
                    label: fav ? '★ В избранном' : '☆ В избранное',
                    fn: function () { toggleFavorite(ex.id); buildBar(); }
                },
                {
                    label: broken ? '✅ Вернуть в рабочие' : '🚫 Не запустилась',
                    fn: function () { toggleManuallyBroken(ex.id); buildBar(); }
                }
            ];

            if (allUrls().length > 1) {
                defs.push({ label: '🔀 Зеркала (' + allUrls().length + ')', fn: openMirrorMenu });
            }

            defs.push({ label: '🔗 Внешний браузер', fn: function () { openExternalUrl(activeUrl); } });

            var btns = [];
            for (var i = 0; i < defs.length; i++) {
                (function (d) {
                    var b = document.createElement('div');
                    b.className = 'mus-btn';
                    b.textContent = d.label;
                    b.addEventListener('click', d.fn);
                    b.addEventListener('hover:enter', d.fn);
                    bar.appendChild(b);
                    btns.push(b);
                })(defs[i]);
            }

            barNav = new IndexNav(btns, btns.length);
            barNav.focus(prev >= 0 ? prev : 0, true);
        }

        function controller() {
            return {
                toggle: function () {
                    if (barNav.items.length) barNav.focus(barNav.index < 0 ? 0 : barNav.index, true);
                },
                update: function () {},
                up: function () {},
                down: function () {},
                left: function () { barNav.move('left'); },
                right: function () { barNav.move('right'); },
                enter: function () {
                    var el = barNav.current();
                    if (el) el.click();
                },
                long: function () { showPlaque(ex, SCREEN_VIEW); },
                back: function () { Lampa.Activity.backward(); }
            };
        }

        this.create = function () {
            injectStyles();
            root.className = 'mus-screen';

            var head = document.createElement('div');
            head.className = 'mus-head';

            var title = document.createElement('div');
            title.className = 'mus-title';
            title.textContent = ex.emoji + ' ' + ex.name;

            subLine.className = 'mus-sub';

            head.appendChild(title);
            head.appendChild(subLine);

            bar.className = 'mus-bar';
            buildBar();

            frameWrap.style.cssText = 'flex:1;min-height:0;display:flex;flex-direction:column';

            root.appendChild(head);
            root.appendChild(bar);
            root.appendChild(frameWrap);

            mountFrame();

            _this.activity.loader(false);
            _this.activity.toggle();
        };

        this.start = function () {
            Lampa.Controller.add(SCREEN_VIEW, controller());
            Lampa.Controller.toggle(SCREEN_VIEW);
        };

        this.pause = function () {};
        this.stop = function () {};
        this.render = function (js) { return js ? root : (window.$ ? $(root) : root); };
        this.destroy = function () {
            if (frameEl && frameEl.parentNode) frameEl.parentNode.removeChild(frameEl);
            if (root.parentNode) root.parentNode.removeChild(root);
        };
    }

    // =========================================================================
    // НАСТРОЙКИ И ГЛАВНОЕ МЕНЮ
    // =========================================================================
    function openMuseum(cat) {
        logInfo('Открытие Цифрового музея', { cat: cat || 'all' });
        try {
            Lampa.Activity.push({
                url: '',
                title: 'Цифровой музей ОС',
                component: SCREEN_HOME,
                cat: cat || 'all',
                page: 1
            });
        } catch (e) {
            logError('Не удалось открыть Музей ОС', { error: e.message });
            noty('Не удалось открыть Музей ОС');
        }
    }

    function registerSettings() {
        Lampa.SettingsApi.addComponent({
            component: 'museum',
            name: 'Цифровой музей ОС',
            icon: '<svg width="39" height="39" viewBox="0 0 39 39" fill="none" xmlns="http://www.w3.org/2000/svg">'
                + '<rect x="5" y="6" width="29" height="20" rx="3" stroke="white" stroke-width="3"/>'
                + '<path d="M13 33h13M19.5 26v7" stroke="white" stroke-width="3" stroke-linecap="round"/>'
                + '<path d="M11 13h7M11 18h12" stroke="white" stroke-width="2" stroke-linecap="round"/>'
                + '</svg>',
            after: 'interface'
        });

        Lampa.SettingsApi.addParam({
            component: 'museum',
            param: { name: 'museum_open', type: 'button' },
            field: { name: 'Открыть Цифровой музей ОС', description: '48 браузерных ОС: Windows, DOS, Linux, Mac, Amiga, Android и шуточные ОС' },
            onChange: function () { openMuseum('all'); }
        });

        Lampa.SettingsApi.addParam({
            component: 'museum',
            param: { name: 'museum_open_joke', type: 'button' },
            field: { name: 'Открыть зал «Шуточные ОС»', description: 'Windows 96, Windows 93, Poolsuite OS, OS13k и FakeUpdate' },
            onChange: function () { openMuseum('joke'); }
        });

        Lampa.SettingsApi.addParam({
            component: 'museum',
            param: { name: 'museum_open_incompatible', type: 'button' },
            field: { name: 'Открыть «Не запустятся»', description: 'Показать ОС, не совместимые с текущим устройством, и причины' },
            onChange: function () { openMuseum('incompatible'); }
        });

        Lampa.SettingsApi.addParam({
            component: 'museum',
            param: { name: 'museum_clear', type: 'button' },
            field: { name: 'Очистить избранное и пометки музея', description: 'Сбросить избранное и ручные пометки «Не запустятся»' },
            onChange: function () {
                save(K.favs, []);
                save(K.broken, []);
                noty('Избранное и пометки музея очищены');
            }
        });
    }

    function tryAddMenu() {
        if (window.__museum_menu_added__) return true;
        if (!Lampa.Menu || typeof Lampa.Menu.addButton !== 'function') return false;

        Lampa.Menu.addButton(
            '<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">'
            + '<rect x="3" y="4" width="18" height="12" rx="2" stroke="currentColor" stroke-width="2"/>'
            + '<path d="M8 20h8M12 16v4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'
            + '<path d="M7 9h4M7 12h7" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>',
            'Музей ОС',
            function () { openMuseum('all'); }
        );

        window.__museum_menu_added__ = true;
        logDebug('Пункт «Музей ОС» добавлен в главное меню');
        return true;
    }

    function init() {
        if (Lampa.Manifest) {
            Lampa.Manifest.plugins = {
                type: 'other',
                version: PLUGIN_VERSION,
                name: 'Digital OS Museum',
                description: 'Цифровой музей браузерных операционных систем (Windows, DOS, Linux, Mac, Amiga, Android и шуточные ОС)'
            };
        }

        injectStyles();
        registerSettings();

        Lampa.Component.add(SCREEN_HOME, MuseumHomeComponent);
        Lampa.Component.add(SCREEN_VIEW, MuseumViewComponent);

        if (!tryAddMenu()) {
            var attempts = 0;
            var timer = setInterval(function () {
                if (tryAddMenu()) { clearInterval(timer); return; }
                if (++attempts >= 40) { clearInterval(timer); logWarn('Не удалось добавить «Музей ОС» в главное меню'); }
            }, 300);
        }

        logInfo('Плагин запущен', { version: PLUGIN_VERSION, exhibits: EXHIBITS.length });
    }

    window.MUSEUM = {
        version: PLUGIN_VERSION,
        catalog: EXHIBITS,
        requirements: EXHIBIT_REQS,
        categories: CATS,
        probe: probeDevice,
        check: checkExhibit,
        audit: auditCatalog,
        open: openMuseum,
        openExhibit: openExhibit,
        favorites: favorites,
        toggleFavorite: toggleFavorite,
        toggleBroken: toggleManuallyBroken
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
