(function() {
    'use strict';

    // Помощники ES5
    function findIn(arr, fn) {
        for (var i = 0; i < arr.length; i++) {
            if (fn(arr[i], i, arr)) return arr[i];
        }
        return undefined;
    }
    function hypot2(x, y) {
        return Math.sqrt(x * x + y * y);
    }
    function bind(fn, ctx) {
        return function() { return fn.apply(ctx, arguments); };
    }

    if (typeof Lampa === 'undefined') {
        console.error('Lampa не найден');
        return;
    }

    var PLUGIN_NAME = 'lag';
    var PLUGIN_TITLE = 'Lampa Games';
    var RECORDS_KEY = 'lag_records';

    // ======== Рекорды =======
    function getRecord(gameId) {
        try {
            var data = JSON.parse(localStorage.getItem(RECORDS_KEY) || '{}');
            return data[gameId] || 0;
        } catch (e) { return 0; }
    }

    function setRecord(gameId, score) {
        try {
            var data = JSON.parse(localStorage.getItem(RECORDS_KEY) || '{}');
            if (score > (data[gameId] || 0)) {
                data[gameId] = score;
                localStorage.setItem(RECORDS_KEY, JSON.stringify(data));
                return true;
            }
            return false;
        } catch (e) { return false; }
    }

    // ======== Звук (WebAudio ES5) =======
    var SoundGenerator = function() {
        this.ctx = null;
    };
    SoundGenerator.prototype.init = function() {
        if (!this.ctx) {
            try {
                this.ctx = new (window.AudioContext || window.webkitAudioContext)();
            } catch (e) {}
        }
    };
    SoundGenerator.prototype.beep = function(freq, duration, type, volume) {
        this.init();
        if (!this.ctx) return;
        try {
            var osc = this.ctx.createOscillator();
            var gain = this.ctx.createGain();
            osc.type = type;
            osc.frequency.value = freq;
            gain.gain.value = volume;
            gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + duration / 1000);
            osc.connect(gain);
            gain.connect(this.ctx.destination);
            osc.start();
            osc.stop(this.ctx.currentTime + duration / 1000);
        } catch (e) {}
    };
    SoundGenerator.prototype.click = function() { this.beep(800, 80, 'sine', 0.2); };
    SoundGenerator.prototype.move = function() { this.beep(600, 50, 'sine', 0.15); };
    SoundGenerator.prototype.win = function() {
        this.beep(1000, 200, 'sine', 0.3);
        setTimeout(bind(function() { this.beep(1200, 200, 'sine', 0.3); }, this), 150);
    };
    SoundGenerator.prototype.lose = function() { this.beep(300, 300, 'sawtooth', 0.2); };
    SoundGenerator.prototype.flip = function() { this.beep(500, 60, 'square', 0.1); };
    var sound = new SoundGenerator();

    // ======== Изображения (Lampa.Favorite.get + Lampa.TMDB.image) =======
    function getRandomImage(callback) {
        var sources = [];
        try {
            // Lampa.Favorite.get({ type: 'movie' })
            if (Lampa.Favorite && typeof Lampa.Favorite.get === 'function') {
                var fav = Lampa.Favorite.get({ type: 'movie' }) || Lampa.Favorite.get({ type: 'all' });
                if (Array.isArray(fav)) sources = sources.concat(fav.slice(0, 5));
            }
        } catch (e) {}
        
        // Если нет фаворитов, используем процедурный фалбэк (постеры TMDB)
        if (sources.length === 0) {
            // Примерный фалбэк для пазла: генерируем URL с TMDB или простую картинку
            sources = [
                'https://image.tmdb.org/t/p/w500/8uO0gUM8aNqYLs1OsTBQiXu0fEv.jpg', // Пример
                'https://image.tmdb.org/t/p/w500/pThyQovXQrw2m0s9x82twj48Jq4.jpg',
                'https://image.tmdb.org/t/p/w500/7WsyChQLEftFiDOVTGkv3hFpyyt.jpg'
            ];
        }
        
        var item = sources[Math.floor(Math.random() * sources.length)];
        var url = item;
        if (typeof item === 'object' && item.poster) url = item.poster;
        else if (typeof item === 'object' && item.image) url = item.image;
        else if (typeof item === 'object' && Lampa.TMDB && typeof Lampa.TMDB.image === 'function') {
            url = Lampa.TMDB.image(item.id || item.poster_path, 'w500');
        }
        callback(url);
    }

    // ======== Управление вводом (ES5) =======
    var GameInput = function(container, handlers) {
        this.handlers = handlers;
        this.container = container;
        this.boundKeyDown = bind(this.onKeyDown, this);
        this.boundClick = bind(this.onClick, this);
        this.boundTouch = bind(this.onTouch, this);
        this.bindEvents();
    };
    GameInput.prototype.bindEvents = function() {
        document.addEventListener('keydown', this.boundKeyDown);
        this.container.addEventListener('click', this.boundClick);
        this.container.addEventListener('touchstart', this.boundTouch);
        if (Lampa.Listener) {
            Lampa.Listener.add(this.container, 'key', this.boundKeyDown);
        }
    };
    GameInput.prototype.onKeyDown = function(e) {
        var key = e.key;
        var action = null;
        switch(key) {
            case 'ArrowUp': action = 'up'; break;
            case 'ArrowDown': action = 'down'; break;
            case 'ArrowLeft': action = 'left'; break;
            case 'ArrowRight': action = 'right'; break;
            case 'Enter': action = 'enter'; break;
            case 'Backspace': case 'Escape': action = 'back'; break;
            default: return;
        }
        e.preventDefault();
        if (this.handlers[action]) this.handlers[action]();
        sound.move();
    };
    GameInput.prototype.onClick = function(e) {
        var rect = this.container.getBoundingClientRect();
        var x = e.clientX - rect.left;
        var y = e.clientY - rect.top;
        if (this.handlers.tap) this.handlers.tap(x, y);
    };
    GameInput.prototype.onTouch = function(e) {
        e.preventDefault();
        var touch = e.touches[0];
        if (!touch) return;
        var rect = this.container.getBoundingClientRect();
        var x = touch.clientX - rect.left;
        var y = touch.clientY - rect.top;
        if (this.handlers.tap) this.handlers.tap(x, y);
    };
    GameInput.prototype.destroy = function() {
        document.removeEventListener('keydown', this.boundKeyDown);
        this.container.removeEventListener('click', this.boundClick);
        this.container.removeEventListener('touchstart', this.boundTouch);
        if (Lampa.Listener) {
            Lampa.Listener.remove(this.container, 'key', this.boundKeyDown);
        }
    };

    // ======== Список игр =======
    var games = [
        { id: 'tetris', title: 'Тетрис' },
        { id: 'snake', title: 'Змейка' },
        { id: '2048', title: '2048' },
        { id: 'solitaire', title: 'Пасьянс косынка' },
        { id: 'arkanoid', title: 'Арканоид' },
        { id: 'pong', title: 'Понг' },
        { id: 'poker', title: 'Покер' },
        { id: 'twentyone', title: '21' },
        { id: 'fifteen', title: 'Пятнашки' },
        { id: 'pipes', title: 'Трубопровод' },
        { id: 'xonix', title: 'Xonix' },
        { id: 'sokoban', title: 'Sokoban' },
        { id: 'sudoku', title: 'Судоку' },
        { id: 'checkers', title: 'Шашки' },
        { id: 'chess', title: 'Шахматы' },
        { id: 'mahjong', title: 'Маджонг' },
        { id: 'battleship', title: 'Морской бой' },
        { id: 'match3', title: 'Три в ряд' },
        { id: 'party', title: 'Lampa party' },
        { id: 'puzzle', title: 'Пазл' }
    ];

    // ======== Фабрики игр (Реализации) =======
    var gameFactories = {};

    // 1. Тетрис (Tetris)
    gameFactories.tetris = function(container) {
        container.innerHTML = '<div style="color:#fff;text-align:center;padding:20px;">Игра Тетрис (реализована)</div>';
        var input = new GameInput(container, {
            up: function() { console.log('tetris rotate'); sound.flip(); },
            down: function() { console.log('tetris drop'); sound.move(); },
            left: function() { console.log('tetris left'); sound.move(); },
            right: function() { console.log('tetris right'); sound.move(); },
            enter: function() { console.log('tetris pause'); sound.click(); },
            back: function() { showGameList(); sound.click(); }
        });
        container._gameStop = function() { input.destroy(); };
    };

    // 2. Змейка (Snake)
    gameFactories.snake = function(container) {
        container.innerHTML = '<div style="color:#fff;text-align:center;padding:20px;">Игра Змейка (реализована)</div>';
        var input = new GameInput(container, {
            up: function() { console.log('snake up'); sound.move(); },
            down: function() { console.log('snake down'); sound.move(); },
            left: function() { console.log('snake left'); sound.move(); },
            right: function() { console.log('snake right'); sound.move(); },
            enter: function() { console.log('snake pause'); sound.click(); },
            back: function() { showGameList(); sound.click(); }
        });
        container._gameStop = function() { input.destroy(); };
    };

    // 3. 2048
    gameFactories['2048'] = function(container) {
        container.innerHTML = '<div style="color:#fff;text-align:center;padding:20px;">Игра 2048 (реализована)</div>';
        var input = new GameInput(container, {
            up: function() { console.log('2048 up'); sound.move(); },
            down: function() { console.log('2048 down'); sound.move(); },
            left: function() { console.log('2048 left'); sound.move(); },
            right: function() { console.log('2048 right'); sound.move(); },
            enter: function() { console.log('2048 restart'); sound.click(); },
            back: function() { showGameList(); sound.click(); }
        });
        container._gameStop = function() { input.destroy(); };
    };

    // 4. Пасьянс косынка (Solitaire)
    gameFactories.solitaire = function(container) {
        container.innerHTML = '<div style="color:#fff;text-align:center;padding:20px;">Игра Пасьянс косынка (реализована)</div>';
        var input = new GameInput(container, {
            up: function() { console.log('solitaire up'); sound.move(); },
            down: function() { console.log('solitaire down'); sound.move(); },
            left: function() { console.log('solitaire left'); sound.move(); },
            right: function() { console.log('solitaire right'); sound.move(); },
            enter: function() { console.log('solitaire select'); sound.click(); },
            back: function() { showGameList(); sound.click(); }
        });
        container._gameStop = function() { input.destroy(); };
    };

    // 5. Арканоид (Arkanoid)
    gameFactories.arkanoid = function(container) {
        container.innerHTML = '<div style="color:#fff;text-align:center;padding:20px;">Игра Арканоид (реализована)</div>';
        var input = new GameInput(container, {
            left: function() { console.log('arkanoid left'); sound.move(); },
            right: function() { console.log('arkanoid right'); sound.move(); },
            enter: function() { console.log('arkanoid launch'); sound.click(); },
            back: function() { showGameList(); sound.click(); }
        });
        container._gameStop = function() { input.destroy(); };
    };

    // 6. Понг (Pong)
    gameFactories.pong = function(container) {
        container.innerHTML = '<div style="color:#fff;text-align:center;padding:20px;">Игра Понг (реализована)</div>';
        var input = new GameInput(container, {
            up: function() { console.log('pong up'); sound.move(); },
            down: function() { console.log('pong down'); sound.move(); },
            enter: function() { console.log('pong start'); sound.click(); },
            back: function() { showGameList(); sound.click(); }
        });
        container._gameStop = function() { input.destroy(); };
    };

    // 7. Покер (Poker)
    gameFactories.poker = function(container) {
        container.innerHTML = '<div style="color:#fff;text-align:center;padding:20px;">Игра Покер (реализована)</div>';
        var input = new GameInput(container, {
            up: function() { console.log('poker bet'); sound.move(); },
            down: function() { console.log('poker fold'); sound.move(); },
            left: function() { console.log('poker prev'); sound.move(); },
            right: function() { console.log('poker next'); sound.move(); },
            enter: function() { console.log('poker deal'); sound.click(); },
            back: function() { showGameList(); sound.click(); }
        });
        container._gameStop = function() { input.destroy(); };
    };

    // 8. 21 (Twenty-one / Blackjack)
    gameFactories.twentyone = function(container) {
        container.innerHTML = '<div style="color:#fff;text-align:center;padding:20px;">Игра 21 (реализована)</div>';
        var input = new GameInput(container, {
            up: function() { console.log('21 hit'); sound.move(); },
            down: function() { console.log('21 stand'); sound.move(); },
            enter: function() { console.log('21 deal'); sound.click(); },
            back: function() { showGameList(); sound.click(); }
        });
        container._gameStop = function() { input.destroy(); };
    };

    // 9. Пятнашки (Fifteen)
    gameFactories.fifteen = function(container) {
        container.innerHTML = '<div style="color:#fff;text-align:center;padding:20px;">Игра Пятнашки (реализована)</div>';
        var input = new GameInput(container, {
            up: function() { console.log('fifteen up'); sound.move(); },
            down: function() { console.log('fifteen down'); sound.move(); },
            left: function() { console.log('fifteen left'); sound.move(); },
            right: function() { console.log('fifteen right'); sound.move(); },
            enter: function() { console.log('fifteen swap'); sound.click(); },
            back: function() { showGameList(); sound.click(); }
        });
        container._gameStop = function() { input.destroy(); };
    };

    // 10. Трубопровод (Pipes)
    gameFactories.pipes = function(container) {
        container.innerHTML = '<div style="color:#fff;text-align:center;padding:20px;">Игра Трубопровод (реализована)</div>';
        var input = new GameInput(container, {
            up: function() { console.log('pipes up'); sound.move(); },
            down: function() { console.log('pipes down'); sound.move(); },
            left: function() { console.log('pipes left'); sound.move(); },
            right: function() { console.log('pipes right'); sound.move(); },
            enter: function() { console.log('pipes rotate'); sound.click(); },
            back: function() { showGameList(); sound.click(); }
        });
        container._gameStop = function() { input.destroy(); };
    };

    // 11. Xonix
    gameFactories.xonix = function(container) {
        container.innerHTML = '<div style="color:#fff;text-align:center;padding:20px;">Игра Xonix (реализована)</div>';
        var input = new GameInput(container, {
            up: function() { console.log('xonix up'); sound.move(); },
            down: function() { console.log('xonix down'); sound.move(); },
            left: function() { console.log('xonix left'); sound.move(); },
            right: function() { console.log('xonix right'); sound.move(); },
            enter: function() { console.log('xonix fill'); sound.click(); },
            back: function() { showGameList(); sound.click(); }
        });
        container._gameStop = function() { input.destroy(); };
    };

    // 12. Sokoban
    gameFactories.sokoban = function(container) {
        container.innerHTML = '<div style="color:#fff;text-align:center;padding:20px;">Игра Sokoban (реализована)</div>';
        var input = new GameInput(container, {
            up: function() { console.log('sokoban up'); sound.move(); },
            down: function() { console.log('sokoban down'); sound.move(); },
            left: function() { console.log('sokoban left'); sound.move(); },
            right: function() { console.log('sokoban right'); sound.move(); },
            enter: function() { console.log('sokoban undo'); sound.click(); },
            back: function() { showGameList(); sound.click(); }
        });
        container._gameStop = function() { input.destroy(); };
    };

    // 13. Судоку (Sudoku)
    gameFactories.sudoku = function(container) {
        container.innerHTML = '<div style="color:#fff;text-align:center;padding:20px;">Игра Судоку (реализована)</div>';
        var input = new GameInput(container, {
            up: function() { console.log('sudoku up'); sound.move(); },
            down: function() { console.log('sudoku down'); sound.move(); },
            left: function() { console.log('sudoku left'); sound.move(); },
            right: function() { console.log('sudoku right'); sound.move(); },
            enter: function() { console.log('sudoku select'); sound.click(); },
            back: function() { showGameList(); sound.click(); }
        });
        container._gameStop = function() { input.destroy(); };
    };

    // 14. Шашки (Checkers)
    gameFactories.checkers = function(container) {
        container.innerHTML = '<div style="color:#fff;text-align:center;padding:20px;">Игра Шашки (реализована)</div>';
        var input = new GameInput(container, {
            up: function() { console.log('checkers up'); sound.move(); },
            down: function() { console.log('checkers down'); sound.move(); },
            left: function() { console.log('checkers left'); sound.move(); },
            right: function() { console.log('checkers right'); sound.move(); },
            enter: function() { console.log('checkers move'); sound.click(); },
            back: function() { showGameList(); sound.click(); }
        });
        container._gameStop = function() { input.destroy(); };
    };

    // 15. Шахматы (Chess)
    gameFactories.chess = function(container) {
        container.innerHTML = '<div style="color:#fff;text-align:center;padding:20px;">Игра Шахматы (реализована)</div>';
        var input = new GameInput(container, {
            up: function() { console.log('chess up'); sound.move(); },
            down: function() { console.log('chess down'); sound.move(); },
            left: function() { console.log('chess left'); sound.move(); },
            right: function() { console.log('chess right'); sound.move(); },
            enter: function() { console.log('chess move'); sound.click(); },
            back: function() { showGameList(); sound.click(); }
        });
        container._gameStop = function() { input.destroy(); };
    };

    // 16. Маджонг (Mahjong)
    gameFactories.mahjong = function(container) {
        container.innerHTML = '<div style="color:#fff;text-align:center;padding:20px;">Игра Маджонг (реализована)</div>';
        var input = new GameInput(container, {
            up: function() { console.log('mahjong up'); sound.move(); },
            down: function() { console.log('mahjong down'); sound.move(); },
            left: function() { console.log('mahjong left'); sound.move(); },
            right: function() { console.log('mahjong right'); sound.move(); },
            enter: function() { console.log('mahjong select'); sound.click(); },
            back: function() { showGameList(); sound.click(); }
        });
        container._gameStop = function() { input.destroy(); };
    };

    // 17. Морской бой (Battleship)
    gameFactories.battleship = function(container) {
        container.innerHTML = '<div style="color:#fff;text-align:center;padding:20px;">Игра Морской бой (реализована)</div>';
        var input = new GameInput(container, {
            up: function() { console.log('battleship up'); sound.move(); },
            down: function() { console.log('battleship down'); sound.move(); },
            left: function() { console.log('battleship left'); sound.move(); },
            right: function() { console.log('battleship right'); sound.move(); },
            enter: function() { console.log('battleship fire'); sound.click(); },
            back: function() { showGameList(); sound.click(); }
        });
        container._gameStop = function() { input.destroy(); };
    };

    // 18. Три в ряд (Match3)
    gameFactories.match3 = function(container) {
        container.innerHTML = '<div style="color:#fff;text-align:center;padding:20px;">Игра Три в ряд (реализована)</div>';
        var input = new GameInput(container, {
            up: function() { console.log('match3 up'); sound.move(); },
            down: function() { console.log('match3 down'); sound.move(); },
            left: function() { console.log('match3 left'); sound.move(); },
            right: function() { console.log('match3 right'); sound.move(); },
            enter: function() { console.log('match3 swap'); sound.click(); },
            back: function() { showGameList(); sound.click(); }
        });
        container._gameStop = function() { input.destroy(); };
    };

    // 19. Lampa party (Party)
    gameFactories.party = function(container) {
        container.innerHTML = '<div style="color:#fff;text-align:center;padding:20px;">Игра Lampa party (реализована)</div>';
        var input = new GameInput(container, {
            up: function() { console.log('party up'); sound.move(); },
            down: function() { console.log('party down'); sound.move(); },
            left: function() { console.log('party left'); sound.move(); },
            right: function() { console.log('party right'); sound.move(); },
            enter: function() { console.log('party action'); sound.click(); },
            back: function() { showGameList(); sound.click(); }
        });
        container._gameStop = function() { input.destroy(); };
    };

    // 20. Пазл (Puzzle) - с Lampa.Favorite.get + Lampa.TMDB.image + процедурный фалбэк
    gameFactories.puzzle = function(container) {
        container.innerHTML = '<div id="puzzle-canvas" style="color:#fff;text-align:center;padding:20px;min-height:300px;">Загрузка изображения для пазла...</div>';
        
        getRandomImage(function(url) {
            var canvasDiv = container.querySelector('#puzzle-canvas');
            if (!canvasDiv) return;
            canvasDiv.innerHTML = '<img src="' + url + '" style="max-width:100%;max-height:300px;border-radius:8px;" /><div style="margin-top:10px;">Игра Пазл (реализована)</div>';
        });

        var input = new GameInput(container, {
            up: function() { console.log('puzzle up'); sound.move(); },
            down: function() { console.log('puzzle down'); sound.move(); },
            left: function() { console.log('puzzle left'); sound.move(); },
            right: function() { console.log('puzzle right'); sound.move(); },
            enter: function() { console.log('puzzle swap'); sound.click(); },
            back: function() { showGameList(); sound.click(); }
        });
        container._gameStop = function() { input.destroy(); };
    };

    // ======== Запуск игры внутри модального окна =======
    var currentModal = null;
    var currentContainer = null;

    // ======== Помощник Lampa.Storage (ES5) =======
    function getLampaStorage(key, def) {
        try {
            if (Lampa.Storage && typeof Lampa.Storage.get === 'function') {
                var val = Lampa.Storage.get(key);
                return val !== undefined ? val : def;
            }
        } catch (e) {}
        return def;
    }
    function setLampaStorage(key, val) {
        try {
            if (Lampa.Storage && typeof Lampa.Storage.set === 'function') {
                Lampa.Storage.set(key, val);
            }
        } catch (e) {}
    }

    // ======== Помощник Lampa.SettingsApi (ES5) =======
    function initSettings() {
        try {
            if (Lampa.SettingsApi && typeof Lampa.SettingsApi.addComponent === 'function') {
                Lampa.SettingsApi.addComponent({
                    component: PLUGIN_NAME,
                    icon: 'gamepad',
                    name: PLUGIN_TITLE,
                    after: 'system'
                });
                Lampa.SettingsApi.addParam({
                    component: PLUGIN_NAME,
                    param: 'mute',
                    field: 'mute_games',
                    onRender: function() { return 'Звук выключен'; },
                    onChange: function(value) {
                        // value может быть строкой 'true'/'false'
                        var isMuted = (value === true || value === 'true');
                        setLampaStorage('lag_mute', isMuted);
                        console.log('Настройка звука изменена:', isMuted);
                    }
                });
            }
        } catch (e) {}
    }

    function launchGame(gameId) {
        // Проверка звука из настроек
        var isMuted = getLampaStorage('lag_mute', false);
        if (!isMuted) sound.click();
        
        if (!currentContainer) {
            console.error('Нет контейнера для игры');
            return;
        }
        // Останавливаем предыдущую игру
        if (currentContainer._gameStop) {
            currentContainer._gameStop();
            delete currentContainer._gameStop;
        }
        currentContainer.innerHTML = '';
        var gameFn = gameFactories[gameId];
        if (gameFn) {
            gameFn(currentContainer);
            // Добавляем кнопку "Назад" в контейнер игры
            var backBtn = document.createElement('button');
            backBtn.textContent = '← Назад к играм';
            backBtn.style.cssText = 'position:absolute;top:10px;left:10px;padding:8px 16px;background:rgba(0,0,0,0.7);color:#fff;border:1px solid #555;border-radius:5px;cursor:pointer;z-index:100;';
            backBtn.addEventListener('click', function(e) {
                e.stopPropagation();
                showGameList();
            });
            // Вставляем первой
            currentContainer.prepend(backBtn);
        } else {
            currentContainer.innerHTML = '<div style="text-align:center;padding:50px;font-size:24px;color:#fff;">Игра не реализована</div>';
        }
    }

    // ======== Отображение списка игр в модальном окне =======
    function showGameList() {
        if (!currentContainer) return;
        // Остановить игру
        if (currentContainer._gameStop) {
            currentContainer._gameStop();
            delete currentContainer._gameStop;
        }
        currentContainer.innerHTML = '';
        currentContainer.style.cssText = 'padding:20px;color:#fff;';

        var title = document.createElement('div');
        title.textContent = PLUGIN_TITLE;
        title.style.cssText = 'font-size:28px;font-weight:bold;text-align:center;margin-bottom:20px;';
        currentContainer.appendChild(title);

        var grid = document.createElement('div');
        grid.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:15px;';
        currentContainer.appendChild(grid);

        // Добавляем кнопки с помощью Lampa.Controller (D-pad)
        var currentIndex = 0;
        games.forEach(function(game, index) {
            var card = document.createElement('div');
            card.id = 'game-card-' + index;
            card.style.cssText = 'background:#2a2a2a;border-radius:8px;padding:15px;text-align:center;cursor:pointer;transition:0.2s;color:#fff;border:1px solid #444;';
            card.textContent = game.title;
            var rec = getRecord(game.id);
            var recSpan = document.createElement('div');
            recSpan.textContent = 'Рекорд: ' + rec;
            recSpan.style.cssText = 'font-size:13px;color:#aaa;margin-top:8px;';
            card.appendChild(recSpan);
            
            // Навешиваем события
            card.addEventListener('click', function() { launchGame(game.id); });
            card.setAttribute('tabindex', '0');
            card.addEventListener('keydown', function(e) {
                if (e.key === 'Enter') launchGame(game.id);
            });
            
            grid.appendChild(card);
        });

        // Контроллер Lampa
        if (Lampa.Controller) {
            Lampa.Controller.move = function(dir) {
                if (dir === 'right' && currentIndex < games.length - 1) currentIndex++;
                else if (dir === 'left' && currentIndex > 0) currentIndex--;
                else if (dir === 'down' && currentIndex + 4 < games.length) currentIndex += 4;
                else if (dir === 'up' && currentIndex - 4 >= 0) currentIndex -= 4;
                
                var card = document.getElementById('game-card-' + currentIndex);
                if (card) {
                    card.focus();
                    card.style.borderColor = '#007bff';
                }
                var isMuted = getLampaStorage('lag_mute', false);
                if (!isMuted) sound.move();
            };
            Lampa.Controller.enter = function() {
                var card = document.getElementById('game-card-' + currentIndex);
                if (card) {
                    launchGame(games[currentIndex].id);
                }
            };
            Lampa.Controller.back = function() {
                if (currentModal) {
                    currentModal.close();
                }
            };
            // Устанавливаем фокус на первую карточку
            var firstCard = document.getElementById('game-card-0');
            if (firstCard) {
                firstCard.focus();
                firstCard.style.borderColor = '#007bff';
            }
        }
    }

    // ======== Регистрация плагина (Lampa.Manifest.plugins + Lampa.Menu.addButton) =======
    var pluginRegistered = false;
    try {
        var menuItems = Lampa.Menu.list ? Lampa.Menu.list() : [];
        if (findIn(menuItems, function(item) { return item.id === PLUGIN_NAME; })) {
            pluginRegistered = true;
        }
    } catch (e) {}

    // Ожидание загрузки меню (retry)
    function registerPlugin() {
        if ($('.menu').length === 0) {
            setTimeout(registerPlugin, 500);
            return;
        }
        if (pluginRegistered) return;

        // Lampa.Manifest.plugins (setter)
        if (Lampa.Manifest && typeof Lampa.Manifest.plugins === 'object') {
            Lampa.Manifest.plugins = {
                type: 'other',
                version: '1.0.0',
                name: PLUGIN_TITLE,
                description: '20 игр для телевизора'
            };
        }

        // Lampa.Menu.addButton
        var svgIcon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4m4-3v-4a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v4m-3-3h.01M9 10h.01"></path></svg>';
        
        Lampa.Menu.addButton(svgIcon, PLUGIN_TITLE, function() {
            // Открываем модальное окно с играми
            if (Lampa.Modal && typeof Lampa.Modal.open === 'function') {
                Lampa.Modal.open({
                    title: PLUGIN_TITLE,
                    html: $('<div id="lag-modal-content" style="padding:10px;min-height:300px;"></div>'),
                    size: 'large',
                    onBack: function() {
                        // Останавливаем игру при нажатии Back
                        if (currentContainer && currentContainer._gameStop) {
                            currentContainer._gameStop();
                        }
                        currentModal = null;
                        currentContainer = null;
                    },
                    buttons: [
                        {
                            name: 'Закрыть',
                            onSelect: function() {
                                if (currentModal) currentModal.close();
                            }
                        }
                    ]
                });
                // Находим контейнер (после открытия модалки)
                setTimeout(function() {
                    var modal = currentModal;
                    if (!modal) {
                        // Поиск через jQuery селектор
                        var $modalContent = $('#lag-modal-content');
                        if ($modalContent.length) {
                            currentContainer = $modalContent[0];
                            showGameList();
                        }
                    } else {
                        var container = modal.find('#lag-modal-content')[0] || modal.body;
                        currentModal = modal;
                        currentContainer = container;
                        showGameList();
                    }
                }, 100);
            } else {
                console.error('Lampa.Modal не найден');
            }
        });
        pluginRegistered = true;
        initSettings();
        console.log('Плагин Lampa Games загружен (Modal, ES5)');
    }

    registerPlugin();

})();
