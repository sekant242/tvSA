/**
 * Games20 — плагин Lampa с 20 мини-играми (v2.2.0).
 * Управление: пульт (стрелки + OK + долгое OK), клавиатура (стрелки/WASD/Enter/Space),
 * мышь (клики по канвасу и экранным кнопкам) и сенсор (свайпы + тапы + экранные кнопки).
 *
 * Что нового в 2.2:
 *  • Тетрис: следующая фигура, тень (ghost), двойное ↓ — уронить фигуру,
 *    очки и скорость по Guideline (100/300/500/800 × уровень, комбо, back-to-back);
 *  • 2048: исправлены перепутанные «вверх»/«вниз»;
 *  • «Найди пару»: пары теперь одинаковые иконки, а не случайные;
 *  • список игр прокручивается пультом, нижний ряд виден.
 *
 * Что нового в 2.1:
 *  • экран списка — сетка карточек с иконками и рекордами на собственном навигаторе;
 *  • панель в игре: название, счёт, рекорд, подсказки;
 *  • долгое OK — пауза с меню (если игра не использует долгое OK сама);
 *  • уведомление «Новый рекорд», настройки плагина и сброс рекордов.
 */
(function () {
    'use strict';

    if (window.__lampa_games20_plugin__) return;
    window.__lampa_games20_plugin__ = true;

    var PLUGIN_VERSION = '2.2.0';

    /* ── Журнал: пишем и в консоль, и в общий буфер window.LAMPA_LOGS,
     * чтобы DevLog мог показывать записи только этого плагина ── */
    var LOG_PLUGIN = 'Games';
    var LOG_PREFIX = '[Games]';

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

    var RECORDS_STORAGE_KEY = 'games20_records';

    // =========================================================================
    // ХЕЛПЕРЫ ES5 И РЕКОРДЫ
    // =========================================================================
    function findIn(arr, pred) {
        for (var i = 0; i < arr.length; i++) {
            if (pred(arr[i], i)) return arr[i];
        }
        return null;
    }

    function hypot2(dx, dy) {
        return Math.sqrt(dx * dx + dy * dy);
    }

    function readRecordsMap() {
        try {
            if (window.Lampa && Lampa.Storage) {
                var obj = Lampa.Storage.get(RECORDS_STORAGE_KEY, {});
                if (typeof obj === 'string') obj = JSON.parse(obj || '{}');
                if (obj && typeof obj === 'object') return obj;
            }
            var raw = localStorage.getItem(RECORDS_STORAGE_KEY);
            return raw ? JSON.parse(raw) : {};
        } catch (e) {
            logWarn('Рекорды не прочитаны', { error: e.message });
            return {};
        }
    }

    function getGameRecord(gameId) {
        if (!gameId) return 0;
        var map = readRecordsMap();
        return Number(map[gameId]) || 0;
    }

    function saveGameRecord(gameId, score) {
        if (!gameId || !score) return;
        try {
            var map = readRecordsMap();
            if (score > (Number(map[gameId]) || 0)) {
                logInfo('Новый рекорд игры', { game: gameId, score: score, previous: Number(map[gameId]) || 0 });
                map[gameId] = score;
                if (window.Lampa && Lampa.Storage) {
                    Lampa.Storage.set(RECORDS_STORAGE_KEY, map, true);
                } else {
                    localStorage.setItem(RECORDS_STORAGE_KEY, JSON.stringify(map));
                }
            }
        } catch (e) {}
    }

    // =========================================================================
    // СПРАВОЧНИК КОДОВ КНОПОК
    // =========================================================================
    var KEY = {
        LEFT:  [37, 4],
        UP:    [38, 29460],
        RIGHT: [39, 5],
        DOWN:  [40, 29461],
        ENTER: [13, 29443, 117, 65385],
        BACK:  [8, 27, 461, 10009, 88],
        SPACE: [32, 179, 10252],
        FLAG:  [70],
        W: [87], A: [65], S: [83], D: [68]
    };

    function match(code, list) { return list.indexOf(code) >= 0; }

    // =========================================================================
    // БАЗОВЫЙ КЛАСС ИГРЫ
    // =========================================================================
    function BaseGame(w, h) {
        this.w = w || 640;
        this.h = h || 460;
        this.gameId = '';
        this.score = 0;
        this.best  = 0;
        this.over  = false;
        this.paused = false;
        this._tick = 0;
        this._last = 0;
        this._raf  = null;
        this._alive = false;
        this._gen  = 0;

        this.canvas = document.createElement('canvas');
        this.canvas.width  = this.w;
        this.canvas.height = this.h;
        this.canvas.className = 'game20-canvas';
        this.ctx = this.canvas.getContext('2d');
    }

    BaseGame.prototype.mount       = function (container) { container.appendChild(this.canvas); };
    BaseGame.prototype.init        = function () {};
    BaseGame.prototype.update      = function (dt) {};
    BaseGame.prototype.render      = function () {};
    BaseGame.prototype.onKey       = function (code) {};
    BaseGame.prototype.onLongEnter = function () {};
    BaseGame.prototype.onTap       = function (x, y) {};
    BaseGame.prototype.onSwipe     = function (dir) {
        var map = { left: KEY.LEFT[0], right: KEY.RIGHT[0], up: KEY.UP[0], down: KEY.DOWN[0] };
        if (map[dir]) this.onKey(map[dir]);
    };

    BaseGame.prototype.syncBest = function () {
        if (this.score > this.best) this.best = this.score;

        // Игры обновляют this.best и сами (в lock/попаданиях), поэтому сравниваем
        // не со score, а с последним сохранённым значением — иначе рекорд никогда
        // не попадает в Storage. Пишем не чаще раза в секунду, чтобы не дёргать
        // localStorage каждый кадр на слабых ТВ.
        if (!this.gameId || this.best <= (this._savedBest || 0)) return;

        var now = Date.now();

        if (this.over || !this._saveAt || now - this._saveAt >= 1000) {
            this._savedBest = this.best;
            this._saveAt = now;
            saveGameRecord(this.gameId, this.best);
        }
    };

    BaseGame.prototype.restart = function () {
        this._gen++;
        this.score = 0;
        this.over = false;
        this.paused = false;
        this.init();
    };

    BaseGame.prototype.startLoop = function () {
        var self = this;
        this._alive = true;
        this._last = performance.now();
        function frame(now) {
            if (!self._alive) return;
            var dt = Math.min(50, now - self._last);
            self._last = now;
            if (!self.paused && !self.over) self.update(dt);
            self.syncBest();
            try { self.render(); } catch (e) {}
            self._raf = requestAnimationFrame(frame);
        }
        this._raf = requestAnimationFrame(frame);
    };

    BaseGame.prototype.stopLoop = function () {
        this._alive = false;
        this._gen++;
        if (this._raf) cancelAnimationFrame(this._raf);

        // Финальное сохранение рекорда: например, если игрок вышел из игры
        // между «плановыми» записями syncBest
        if (this.gameId && this.best > (this._savedBest || 0)) {
            this._savedBest = this.best;
            saveGameRecord(this.gameId, this.best);
        }
    };

    BaseGame.prototype.clear = function () {
        this.ctx.fillStyle = '#0b0f14';
        this.ctx.fillRect(0, 0, this.w, this.h);
    };

    BaseGame.prototype.text = function (str, x, y, size, color, align) {
        var ctx = this.ctx;
        ctx.fillStyle = color || '#fff';
        ctx.font = 'bold ' + (size || 16) + 'px sans-serif';
        ctx.textAlign = align || 'left';
        ctx.textBaseline = 'alphabetic';
        ctx.fillText(str, x, y);
    };

    BaseGame.prototype.overlay = function (title, hint) {
        var ctx = this.ctx;
        ctx.fillStyle = 'rgba(0,0,0,0.72)';
        ctx.fillRect(0, 0, this.w, this.h);
        this.text(title, this.w / 2, this.h / 2 - 10, 34, '#fff', 'center');
        this.text(hint || 'OK — заново', this.w / 2, this.h / 2 + 30, 18, '#b9c2cc', 'center');
    };

    // =========================================================================
    // ИГРА 1. ТЕТРИС
    // =========================================================================
    function Tetris() {
        BaseGame.call(this, 480, 560);
        this.cols = 10; this.rows = 20;
        this.cell = 24;
        this.board = [];
        this.piece = null;
        this.fallAcc = 0;
        this.fallInterval = 1000;
        this.lines = 0;
        this.level = 1;
        this.combo = -1;
        this._b2b = false;
        this.bag = [];
        this.nextQueue = [];
        this._lastDownAt = 0;
        this.shapes = [
            [[1,1,1,1]],
            [[1,1],[1,1]],
            [[0,1,0],[1,1,1]],
            [[1,0,0],[1,1,1]],
            [[0,0,1],[1,1,1]],
            [[0,1,1],[1,1,0]],
            [[1,1,0],[0,1,1]]
        ];
        this.colors = ['#46c1ff','#f5d142','#b073ff','#4d9dff','#ff9d47','#5edd6b','#ff5a5a'];
    }
    Tetris.prototype = Object.create(BaseGame.prototype);
    Tetris.prototype.constructor = Tetris;
    Tetris.prototype.init = function () {
        this.board = [];
        for (var y = 0; y < this.rows; y++) {
            var row = [];
            for (var x = 0; x < this.cols; x++) row.push(0);
            this.board.push(row);
        }
        this.lines = 0;
        this.level = 1;
        this.combo = -1;
        this._b2b = false;
        this.bag = [];
        this.nextQueue = [];
        this._lastDownAt = 0;
        this.spawn();
        this.fallAcc = 0;
    };
    // 7-bag, как в оригинальном Тетрисе: все 7 фигур в случайном порядке,
    // без повторов внутри мешка. Очередь nextQueue — следующие фигуры.
    Tetris.prototype.refillBag = function () {
        var bag = [0, 1, 2, 3, 4, 5, 6];
        for (var i = bag.length - 1; i > 0; i--) {
            var j = Math.floor(Math.random() * (i + 1));
            var t = bag[i]; bag[i] = bag[j]; bag[j] = t;
        }
        this.bag = bag;
    };
    Tetris.prototype.ensureQueue = function () {
        if (!this.bag) this.bag = [];
        if (!this.nextQueue) this.nextQueue = [];
        while (this.nextQueue.length < 2) {
            if (!this.bag.length) this.refillBag();
            this.nextQueue.push(this.bag.pop());
        }
    };
    Tetris.prototype.nextIndex = function () {
        this.ensureQueue();
        return this.nextQueue[0];
    };
    Tetris.prototype.spawn = function () {
        this.ensureQueue();
        var i = this.nextQueue.shift();
        this.ensureQueue();
        this.piece = {
            shape: this.shapes[i].map(function (r) { return r.slice(); }),
            color: this.colors[i],
            x: Math.floor((this.cols - this.shapes[i][0].length) / 2),
            y: 0
        };
        if (this.collide(this.piece, 0, 0)) this.over = true;
    };
    Tetris.prototype.collide = function (p, dx, dy) {
        var s = p.shape;
        for (var y = 0; y < s.length; y++)
            for (var x = 0; x < s[y].length; x++) {
                if (!s[y][x]) continue;
                var nx = p.x + x + dx, ny = p.y + y + dy;
                if (nx < 0 || nx >= this.cols || ny >= this.rows) return true;
                if (ny >= 0 && this.board[ny][nx]) return true;
            }
        return false;
    };
    Tetris.prototype.rotate = function () {
        var s = this.piece.shape;
        var n = s[0].map(function (_, i) { return s.map(function (r) { return r[i]; }).reverse(); });
        var old = this.piece.shape;
        this.piece.shape = n;
        if (this.collide(this.piece, 0, 0)) this.piece.shape = old;
    };
    // Строка, на которой фигура приземлится (тень/ghost).
    Tetris.prototype.ghostY = function () {
        if (!this.piece) return 0;
        var gy = this.piece.y;
        while (!this.collide(this.piece, 0, gy - this.piece.y + 1)) gy++;
        return gy;
    };
    // Мгновенное падение: 2 очка за клетку, как в оригинале.
    Tetris.prototype.hardDrop = function () {
        if (!this.piece || this.over) return;
        var gy = this.ghostY();
        this.score += (gy - this.piece.y) * 2;
        this.piece.y = gy;
        this.lock();
    };
    Tetris.prototype.lock = function () {
        var s = this.piece.shape;
        for (var y = 0; y < s.length; y++)
            for (var x = 0; x < s[y].length; x++) {
                if (!s[y][x]) continue;
                var ny = this.piece.y + y;
                if (ny < 0) continue;
                this.board[ny][this.piece.x + x] = this.piece.color;
            }
        // очистка линий
        var cleared = 0;
        for (var yy = this.rows - 1; yy >= 0; yy--) {
            if (this.board[yy].every(function (v) { return v; })) {
                this.board.splice(yy, 1);
                var r = [];
                for (var i = 0; i < this.cols; i++) r.push(0);
                this.board.unshift(r);
                cleared++; yy++;
            }
        }
        // Система очков Guideline (оригинальный Тетрис):
        // 1 линия — 100, 2 — 300, 3 — 500, 4 (Тетрис) — 800, всё × уровень.
        // Уровень растёт каждые 10 линий. Комбо подряд: 50 × combo × уровень.
        // Тетрис подряд (back-to-back): ×1.5.
        var level = this.level;
        if (cleared > 0) {
            var pts = [0, 100, 300, 500, 800][cleared] * level;
            if (cleared === 4 && this._b2b) pts = Math.floor(pts * 1.5);
            this.score += pts;
            this._b2b = (cleared === 4);
            this.combo++;
            if (this.combo > 0) this.score += 50 * this.combo * level;
        } else {
            this.combo = -1;
        }
        this.lines += cleared;
        this.level = Math.floor(this.lines / 10) + 1;
        if (this.score > this.best) this.best = this.score;
        this.spawn();
    };
    Tetris.prototype.onKey = function (code) {
        if (this.over) {
            if (match(code, KEY.ENTER) || match(code, KEY.SPACE)) this.restart();
            return;
        }
        var p = this.piece;
        if (match(code, KEY.LEFT)  || match(code, KEY.A)) { if (!this.collide(p, -1, 0)) p.x--; }
        if (match(code, KEY.RIGHT) || match(code, KEY.D)) { if (!this.collide(p, 1, 0)) p.x++; }
        if (match(code, KEY.DOWN)  || match(code, KEY.S)) {
            // Двойное нажатие вниз (в пределах 350 мс) — уронить фигуру.
            var now = Date.now();
            if (this._lastDownAt && now - this._lastDownAt < 350) {
                this._lastDownAt = 0;
                this.hardDrop();
                return;
            }
            this._lastDownAt = now;
            // Мягкое падение: 1 очко за клетку.
            if (!this.collide(p, 0, 1)) { p.y++; this.score += 1; }
        }
        if (match(code, KEY.UP)    || match(code, KEY.W)) this.rotate();
        if (match(code, KEY.SPACE)) this.hardDrop();
    };
    Tetris.prototype.update = function (dt) {
        if (this.over) return;
        this.fallAcc += dt;
        // Скорость падения по уровню (мс на клетку), как в оригинале.
        var table = [1000, 800, 700, 600, 500, 400, 300, 200, 100, 80];
        this.fallInterval = table[Math.min(this.level, 10) - 1];
        if (this.fallAcc >= this.fallInterval) {
            this.fallAcc = 0;
            if (!this.collide(this.piece, 0, 1)) this.piece.y++;
            else this.lock();
        }
    };
    Tetris.prototype.render = function () {
        this.clear();
        var ox = (this.w - this.cols * this.cell) / 2;
        var oy = 30;
        // сетка
        this.ctx.strokeStyle = 'rgba(255,255,255,0.05)';
        for (var y = 0; y <= this.rows; y++) {
            this.ctx.beginPath();
            this.ctx.moveTo(ox, oy + y * this.cell);
            this.ctx.lineTo(ox + this.cols * this.cell, oy + y * this.cell);
            this.ctx.stroke();
        }
        for (var x = 0; x <= this.cols; x++) {
            this.ctx.beginPath();
            this.ctx.moveTo(ox + x * this.cell, oy);
            this.ctx.lineTo(ox + x * this.cell, oy + this.rows * this.cell);
            this.ctx.stroke();
        }
        // поле
        for (var yy = 0; yy < this.rows; yy++)
            for (var xx = 0; xx < this.cols; xx++) {
                var c = this.board[yy][xx];
                if (c) {
                    this.ctx.fillStyle = c;
                    this.ctx.fillRect(ox + xx * this.cell + 1, oy + yy * this.cell + 1, this.cell - 2, this.cell - 2);
                }
            }
        // тень падающей фигуры (ghost)
        if (this.piece && !this.over) {
            var gs = this.piece.shape;
            var gy = this.ghostY();
            if (gy !== this.piece.y) {
                this.ctx.globalAlpha = 0.3;
                this.ctx.fillStyle = this.piece.color;
                for (var gy2 = 0; gy2 < gs.length; gy2++)
                    for (var gx2 = 0; gx2 < gs[gy2].length; gx2++)
                        if (gs[gy2][gx2]) {
                            var gnx = this.piece.x + gx2;
                            var gny = gy + gy2;
                            if (gny >= 0) this.ctx.fillRect(ox + gnx * this.cell + 1, oy + gny * this.cell + 1, this.cell - 2, this.cell - 2);
                        }
                this.ctx.globalAlpha = 1;
            }
        }
        // фигура
        if (this.piece && !this.over) {
            var s = this.piece.shape;
            this.ctx.fillStyle = this.piece.color;
            for (var py = 0; py < s.length; py++)
                for (var px = 0; px < s[py].length; px++)
                    if (s[py][px]) {
                        var nx = this.piece.x + px;
                        var ny = this.piece.y + py;
                        if (ny >= 0) this.ctx.fillRect(ox + nx * this.cell + 1, oy + ny * this.cell + 1, this.cell - 2, this.cell - 2);
                    }
        }
        // следующая фигура (справа от поля)
        var nxb = ox + this.cols * this.cell + 12;
        var nyb = oy;
        var nwb = this.w - nxb - 12;
        var nhb = 104;
        this.ctx.strokeStyle = 'rgba(255,255,255,0.15)';
        this.ctx.strokeRect(nxb, nyb, nwb, nhb);
        this.text('Следующая', nxb + nwb / 2, nyb + 16, 12, '#9ad1ff', 'center');
        var ni = this.nextIndex();
        var nshape = this.shapes[ni];
        var ncell = 16;
        var ntw = nshape[0].length * ncell;
        var nth = nshape.length * ncell;
        var nsx = nxb + (nwb - ntw) / 2;
        var nsy = nyb + 24 + (nhb - 24 - nth) / 2;
        this.ctx.fillStyle = this.colors[ni];
        for (var npy = 0; npy < nshape.length; npy++)
            for (var npx = 0; npx < nshape[npy].length; npx++)
                if (nshape[npy][npx]) this.ctx.fillRect(nsx + npx * ncell + 1, nsy + npy * ncell + 1, ncell - 2, ncell - 2);
        // уровень и линии (слева от поля)
        var lx = 12;
        this.text('Уровень: ' + this.level, lx, oy + 20, 14, '#fff');
        this.text('Линии: ' + this.lines, lx, oy + 44, 14, '#fff');
        this.text('Очки: ' + this.score + '   Рекорд: ' + this.best, 16, 22, 16, '#9ad1ff');
        this.text('↓↓ или Пробел — уронить · ↑ — повернуть', this.w / 2, this.h - 12, 12, '#8b949e', 'center');
        if (this.over) this.overlay('Игра окончена');
    };

    // =========================================================================
    // ИГРА 2. 2048
    // =========================================================================
    function Game2048() {
        BaseGame.call(this, 480, 560);
        this.size = 4;
        this.cell = 110;
        this.pad  = 12;
        this.grid = [];
        this.animTick = 0;
    }
    Game2048.prototype = Object.create(BaseGame.prototype);
    Game2048.prototype.constructor = Game2048;
    Game2048.prototype.init = function () {
        this.grid = [];
        for (var y = 0; y < this.size; y++) {
            var row = [];
            for (var x = 0; x < this.size; x++) row.push(0);
            this.grid.push(row);
        }
        this.addTile(); this.addTile();
    };
    Game2048.prototype.addTile = function () {
        var empty = [];
        for (var y = 0; y < this.size; y++)
            for (var x = 0; x < this.size; x++)
                if (!this.grid[y][x]) empty.push([x, y]);
        if (!empty.length) return;
        var p = empty[Math.floor(Math.random() * empty.length)];
        this.grid[p[1]][p[0]] = Math.random() < 0.9 ? 2 : 4;
    };
    // Сдвиг в сторону dir: плитки идут к краю, равные соседние сливаются
    // один раз за ход. Направления берём напрямую (без поворотов сетки),
    // чтобы «вверх» не превращался в «вниз».
    Game2048.prototype.move = function (dir) {
        var self = this;
        var moved = false;
        function slide(line) {
            var tiles = line.filter(function (v) { return v; });
            var out = [];
            for (var i = 0; i < tiles.length; i++) {
                if (tiles[i] === tiles[i + 1]) { out.push(tiles[i] * 2); self.score += tiles[i] * 2; i++; }
                else out.push(tiles[i]);
            }
            while (out.length < self.size) out.push(0);
            return out;
        }
        function same(a, b) {
            for (var i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
            return true;
        }
        if (dir === 'left' || dir === 'right') {
            for (var y = 0; y < this.size; y++) {
                var line = this.grid[y].slice();
                if (dir === 'right') line.reverse();
                var out = slide(line);
                if (!same(out, line)) moved = true;
                if (dir === 'right') out.reverse();
                this.grid[y] = out;
            }
        } else {
            for (var x = 0; x < this.size; x++) {
                var col = [];
                for (var yy = 0; yy < this.size; yy++) col.push(this.grid[yy][x]);
                var cline = col.slice();
                if (dir === 'down') cline.reverse();
                var cout = slide(cline);
                if (!same(cout, cline)) moved = true;
                if (dir === 'down') cout.reverse();
                for (var y2 = 0; y2 < this.size; y2++) this.grid[y2][x] = cout[y2];
            }
        }
        if (moved) {
            this.addTile();
            if (this.score > this.best) this.best = this.score;
            if (!this.canMove()) this.over = true;
        }
    };
    Game2048.prototype.canMove = function () {
        for (var y = 0; y < this.size; y++)
            for (var x = 0; x < this.size; x++) {
                if (!this.grid[y][x]) return true;
                if (x < this.size - 1 && this.grid[y][x] === this.grid[y][x+1]) return true;
                if (y < this.size - 1 && this.grid[y][x] === this.grid[y+1][x]) return true;
            }
        return false;
    };
    Game2048.prototype.onKey = function (code) {
        if (this.over) {
            if (match(code, KEY.ENTER) || match(code, KEY.SPACE)) this.restart();
            return;
        }
        if (match(code, KEY.LEFT)  || match(code, KEY.A)) this.move('left');
        if (match(code, KEY.RIGHT) || match(code, KEY.D)) this.move('right');
        if (match(code, KEY.UP)    || match(code, KEY.W)) this.move('up');
        if (match(code, KEY.DOWN)  || match(code, KEY.S)) this.move('down');
    };
    Game2048.prototype.render = function () {
        this.clear();
        var total = this.size * this.cell + (this.size + 1) * this.pad;
        var ox = (this.w - total) / 2;
        var oy = 50;
        this.text('Очки: ' + this.score + '   Рекорд: ' + this.best, 16, 22, 16, '#9ad1ff');
        // фон сетки
        this.ctx.fillStyle = 'rgba(255,255,255,0.06)';
        this.ctx.fillRect(ox, oy, total, total);
        // плитки
        var colors = {
            0:'rgba(255,255,255,0.04)',2:'#eee4da',4:'#ede0c8',8:'#f2b179',
            16:'#f59563',32:'#f67c5f',64:'#f65e3b',128:'#edcf72',256:'#edcc61',
            512:'#edc850',1024:'#edc53f',2048:'#edc22e'
        };
        for (var y = 0; y < this.size; y++)
            for (var x = 0; x < this.size; x++) {
                var v = this.grid[y][x];
                var px = ox + this.pad + x * (this.cell + this.pad);
                var py = oy + this.pad + y * (this.cell + this.pad);
                this.ctx.fillStyle = colors[v] || '#3c3a32';
                this.ctx.fillRect(px, py, this.cell, this.cell);
                if (v) {
                    this.text(String(v), px + this.cell/2, py + this.cell/2 + 12, v > 100 ? 32 : 40, v <= 4 ? '#776e65' : '#fff', 'center');
                }
            }
        if (this.over) this.overlay('Игра окончена');
    };

    // =========================================================================
    // ИГРА 3. ЗМЕЙКА
    // =========================================================================
    function Snake() {
        BaseGame.call(this, 560, 560);
        this.cols = 20; this.rows = 20;
        this.cell = 26;
        this.snake = [];
        this.dir = { x: 1, y: 0 };
        this.pending = { x: 1, y: 0 };
        this.food = { x: 5, y: 5 };
        this.acc = 0;
        this.speed = 130;
    }
    Snake.prototype = Object.create(BaseGame.prototype);
    Snake.prototype.constructor = Snake;
    Snake.prototype.init = function () {
        this.snake = [{ x: 8, y: 10 }, { x: 7, y: 10 }, { x: 6, y: 10 }];
        this.dir = { x: 1, y: 0 };
        this.pending = { x: 1, y: 0 };
        this.speed = 130;
        this.acc = 0;
        this.placeFood();
    };
    Snake.prototype.placeFood = function () {
        while (true) {
            var x = Math.floor(Math.random() * this.cols);
            var y = Math.floor(Math.random() * this.rows);
            if (!findIn(this.snake, function (s) { return s.x === x && s.y === y; })) {
                this.food = { x: x, y: y };
                return;
            }
        }
    };
    Snake.prototype.onKey = function (code) {
        if (this.over) {
            if (match(code, KEY.ENTER) || match(code, KEY.SPACE)) this.restart();
            return;
        }
        if ((match(code, KEY.LEFT) || match(code, KEY.A))  && this.dir.x !== 1)  this.pending = { x: -1, y: 0 };
        if ((match(code, KEY.RIGHT) || match(code, KEY.D)) && this.dir.x !== -1) this.pending = { x: 1, y: 0 };
        if ((match(code, KEY.UP) || match(code, KEY.W))    && this.dir.y !== 1)  this.pending = { x: 0, y: -1 };
        if ((match(code, KEY.DOWN) || match(code, KEY.S))  && this.dir.y !== -1) this.pending = { x: 0, y: 1 };
    };
    Snake.prototype.update = function (dt) {
        if (this.over) return;
        this.acc += dt;
        if (this.acc < this.speed) return;
        this.acc = 0;
        this.dir = this.pending;
        var head = { x: this.snake[0].x + this.dir.x, y: this.snake[0].y + this.dir.y };
        if (head.x < 0 || head.x >= this.cols || head.y < 0 || head.y >= this.rows) { this.over = true; return; }
        if (findIn(this.snake, function (s) { return s.x === head.x && s.y === head.y; })) { this.over = true; return; }
        this.snake.unshift(head);
        if (head.x === this.food.x && head.y === this.food.y) {
            this.score += 10;
            if (this.score > this.best) this.best = this.score;
            if (this.speed > 60) this.speed -= 2;
            this.placeFood();
        } else this.snake.pop();
    };
    Snake.prototype.render = function () {
        this.clear();
        var ox = (this.w - this.cols * this.cell) / 2;
        var oy = (this.h - this.rows * this.cell) / 2 + 10;
        this.ctx.fillStyle = 'rgba(255,255,255,0.04)';
        this.ctx.fillRect(ox, oy, this.cols * this.cell, this.rows * this.cell);
        // сетка
        this.ctx.strokeStyle = 'rgba(255,255,255,0.05)';
        for (var y = 0; y <= this.rows; y++) { this.ctx.beginPath(); this.ctx.moveTo(ox, oy + y * this.cell); this.ctx.lineTo(ox + this.cols * this.cell, oy + y * this.cell); this.ctx.stroke(); }
        for (var x = 0; x <= this.cols; x++) { this.ctx.beginPath(); this.ctx.moveTo(ox + x * this.cell, oy); this.ctx.lineTo(ox + x * this.cell, oy + this.rows * this.cell); this.ctx.stroke(); }
        // еда
        this.ctx.fillStyle = '#ff5a5a';
        this.ctx.beginPath();
        this.ctx.arc(ox + this.food.x * this.cell + this.cell/2, oy + this.food.y * this.cell + this.cell/2, this.cell/2 - 3, 0, Math.PI * 2);
        this.ctx.fill();
        // змейка
        this.snake.forEach(function (s, i) {
            this.ctx.fillStyle = i === 0 ? '#7ee787' : '#46c1ff';
            this.ctx.fillRect(ox + s.x * this.cell + 2, oy + s.y * this.cell + 2, this.cell - 4, this.cell - 4);
        }, this);
        this.text('Очки: ' + this.score + '   Рекорд: ' + this.best, 16, 22, 16, '#9ad1ff');
        if (this.over) this.overlay('Игра окончена');
    };

    // =========================================================================
    // ИГРА 4. АРКАНОИД
    // =========================================================================
    function Arkanoid() {
        BaseGame.call(this, 640, 480);
        this.paddle = { x: 280, w: 90, h: 14 };
        this.ball = { x: 320, y: 380, r: 8, vx: 0.35, vy: -0.35 };
        this.bricks = [];
        this.brickRows = 5;
        this.brickCols = 8;
        this.brickW = 70;
        this.brickH = 22;
        this.brickPad = 6;
        this.lives = 3;
    }
    Arkanoid.prototype = Object.create(BaseGame.prototype);
    Arkanoid.prototype.constructor = Arkanoid;
    Arkanoid.prototype.init = function () {
        this.paddle.x = (this.w - this.paddle.w) / 2;
        this.ball = { x: this.w/2, y: this.h - 60, r: 8, vx: 0.32 * (Math.random() < 0.5 ? 1 : -1), vy: -0.32 };
        this.lives = 3;
        this.bricks = [];
        var colors = ['#f74a4a','#ff9d47','#f5d142','#5edd6b','#46c1ff'];
        var totalW = this.brickCols * this.brickW + (this.brickCols - 1) * this.brickPad;
        var ox = (this.w - totalW) / 2;
        for (var y = 0; y < this.brickRows; y++)
            for (var x = 0; x < this.brickCols; x++) {
                this.bricks.push({
                    x: ox + x * (this.brickW + this.brickPad),
                    y: 60 + y * (this.brickH + this.brickPad),
                    w: this.brickW, h: this.brickH,
                    color: colors[y % colors.length],
                    alive: true
                });
            }
    };
    Arkanoid.prototype.onKey = function (code) {
        if (this.over) { if (match(code, KEY.ENTER) || match(code, KEY.SPACE)) this.restart(); return; }
        if (match(code, KEY.LEFT)  || match(code, KEY.A)) this.paddle.x -= 40;
        if (match(code, KEY.RIGHT) || match(code, KEY.D)) this.paddle.x += 40;
        if (this.paddle.x < 0) this.paddle.x = 0;
        if (this.paddle.x > this.w - this.paddle.w) this.paddle.x = this.w - this.paddle.w;
    };
    Arkanoid.prototype.onTap = function (x) {
        this.paddle.x = Math.max(0, Math.min(this.w - this.paddle.w, x - this.paddle.w / 2));
    };
    Arkanoid.prototype.update = function (dt) {
        if (this.over) return;
        var speed = 0.45 * dt;
        var b = this.ball;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        if (b.x < b.r) { b.x = b.r; b.vx = Math.abs(b.vx); }
        if (b.x > this.w - b.r) { b.x = this.w - b.r; b.vx = -Math.abs(b.vx); }
        if (b.y < b.r) { b.y = b.r; b.vy = Math.abs(b.vy); }
        // paddle collision
        if (b.y + b.r > this.h - 30 - this.paddle.h &&
            b.y + b.r < this.h - 30 + 5 &&
            b.x > this.paddle.x && b.x < this.paddle.x + this.paddle.w) {
            b.y = this.h - 30 - this.paddle.h - b.r;
            b.vy = -Math.abs(b.vy);
            var rel = (b.x - (this.paddle.x + this.paddle.w/2)) / (this.paddle.w/2);
            b.vx = 0.5 * rel;
        }
        // bricks
        for (var i = 0; i < this.bricks.length; i++) {
            var br = this.bricks[i];
            if (!br.alive) continue;
            if (b.x + b.r > br.x && b.x - b.r < br.x + br.w &&
                b.y + b.r > br.y && b.y - b.r < br.y + br.h) {
                br.alive = false;
                this.score += 20;
                if (this.score > this.best) this.best = this.score;
                // определить сторону удара
                var ox = Math.min(Math.abs(b.x - br.x), Math.abs(b.x - (br.x + br.w)));
                var oy = Math.min(Math.abs(b.y - br.y), Math.abs(b.y - (br.y + br.h)));
                if (ox < oy) b.vx = -b.vx; else b.vy = -b.vy;
            }
        }
        if (!findIn(this.bricks, function (x) { return x.alive; })) {
            this.score += 500; if (this.score > this.best) this.best = this.score;
            this.over = true;
        }
        // потеря жизни
        if (b.y - b.r > this.h) {
            this.lives--;
            if (this.lives <= 0) this.over = true;
            else {
                this.ball = { x: this.w/2, y: this.h - 60, r: 8, vx: 0.32 * (Math.random() < 0.5 ? 1 : -1), vy: -0.32 };
            }
        }
    };
    Arkanoid.prototype.render = function () {
        this.clear();
        for (var i = 0; i < this.bricks.length; i++) {
            var br = this.bricks[i];
            if (!br.alive) continue;
            this.ctx.fillStyle = br.color;
            this.ctx.fillRect(br.x, br.y, br.w, br.h);
        }
        this.ctx.fillStyle = '#fff';
        this.ctx.fillRect(this.paddle.x, this.h - 30 - this.paddle.h, this.paddle.w, this.paddle.h);
        this.ctx.beginPath();
        this.ctx.arc(this.ball.x, this.ball.y, this.ball.r, 0, Math.PI * 2);
        this.ctx.fillStyle = '#f5d142';
        this.ctx.fill();
        this.text('Очки: ' + this.score + '   Жизни: ' + this.lives + '   Рекорд: ' + this.best, 16, 22, 16, '#9ad1ff');
        if (this.over) this.overlay('Игра окончена');
    };

    // =========================================================================
    // ДОПОЛНИТЕЛЬНЫЕ ИГРЫ (16 штук)
    // =========================================================================

    // 5. ПОНГ
    function Pong() {
        BaseGame.call(this, 640, 420);
    }
    Pong.prototype = Object.create(BaseGame.prototype);
    Pong.prototype.constructor = Pong;
    Pong.prototype.init = function () {
        this.p1 = { y: 180, h: 70, w: 12 };
        this.p2 = { y: 180, h: 70, w: 12 };
        this.ball = { x: 320, y: 210, r: 8, vx: 0.25, vy: 0.18 };
    };
    Pong.prototype.onKey = function (code) {
        if (this.over) { if (match(code, KEY.ENTER)) this.restart(); return; }
        if (match(code, KEY.UP))   this.p1.y -= 30;
        if (match(code, KEY.DOWN)) this.p1.y += 30;
        if (this.p1.y < 0) this.p1.y = 0;
        if (this.p1.y > this.h - this.p1.h) this.p1.y = this.h - this.p1.h;
    };
    Pong.prototype.update = function (dt) {
        if (this.over) return;
        var b = this.ball;
        b.x += b.vx * dt; b.y += b.vy * dt;
        if (b.y < b.r || b.y > this.h - b.r) b.vy = -b.vy;
        // AI
        var target = b.y - this.p2.h / 2;
        this.p2.y += (target - this.p2.y) * 0.08;
        // paddle collisions
        if (b.x - b.r < 20 + this.p1.w && b.y > this.p1.y && b.y < this.p1.y + this.p1.h && b.vx < 0) {
            b.vx = Math.abs(b.vx); b.x = 20 + this.p1.w + b.r;
            b.vy += (b.y - (this.p1.y + this.p1.h/2)) * 0.005;
        }
        if (b.x + b.r > this.w - 20 - this.p2.w && b.y > this.p2.y && b.y < this.p2.y + this.p2.h && b.vx > 0) {
            b.vx = -Math.abs(b.vx); b.x = this.w - 20 - this.p2.w - b.r;
        }
        if (b.x < -20) { this.over = true; }
        if (b.x > this.w + 20) { this.score += 1; if (this.score > this.best) this.best = this.score; this.ball = { x: 320, y: 210, r: 8, vx: -0.25, vy: 0.18 }; }
    };
    Pong.prototype.render = function () {
        this.clear();
        this.ctx.fillStyle = '#fff';
        this.ctx.fillRect(20, this.p1.y, this.p1.w, this.p1.h);
        this.ctx.fillRect(this.w - 20 - this.p2.w, this.p2.y, this.p2.w, this.p2.h);
        this.ctx.beginPath(); this.ctx.arc(this.ball.x, this.ball.y, this.ball.r, 0, Math.PI * 2); this.ctx.fill();
        for (var y = 0; y < this.h; y += 20) this.ctx.fillRect(this.w/2 - 2, y, 4, 10);
        this.text('Очки: ' + this.score + '   Рекорд: ' + this.best, 16, 22, 16, '#9ad1ff');
        if (this.over) this.overlay('Вы проиграли');
    };

    // 6. FLAPPY BIRD
    function Flappy() {
        BaseGame.call(this, 480, 560);
    }
    Flappy.prototype = Object.create(BaseGame.prototype);
    Flappy.prototype.constructor = Flappy;
    Flappy.prototype.init = function () {
        this.bird = { y: 280, v: 0 };
        this.pipes = [];
        this.acc = 0;
    };
    Flappy.prototype.flap = function () {
        if (this.over) { this.restart(); return; }
        this.bird.v = -0.42;
    };
    Flappy.prototype.onKey = function (code) {
        if (match(code, KEY.ENTER) || match(code, KEY.SPACE) || match(code, KEY.UP)) this.flap();
        if (match(code, KEY.DOWN)) this.bird.v = 0.35;
    };
    Flappy.prototype.onTap = function () { this.flap(); };
    Flappy.prototype.update = function (dt) {
        if (this.over) return;
        this.bird.v += 0.001 * dt;
        this.bird.y += this.bird.v * dt;
        this.acc += dt;
        if (this.acc > 1500) {
            this.acc = 0;
            var gap = 130;
            var top = 60 + Math.random() * 220;
            this.pipes.push({ x: this.w, top: top, gap: gap, passed: false });
        }
        this.pipes.forEach(function (p) { p.x -= 0.2 * dt; });
        this.pipes = this.pipes.filter(function (p) { return p.x > -80; });
        // collisions
        if (this.bird.y < 0 || this.bird.y > this.h - 20) { this.over = true; return; }
        var bx = 100, by = this.bird.y;
        for (var i = 0; i < this.pipes.length; i++) {
            var p = this.pipes[i];
            if (bx + 14 > p.x && bx - 14 < p.x + 60) {
                if (by - 14 < p.top || by + 14 > p.top + p.gap) { this.over = true; return; }
            }
            if (!p.passed && p.x + 60 < bx) { p.passed = true; this.score++; if (this.score > this.best) this.best = this.score; }
        }
    };
    Flappy.prototype.render = function () {
        this.clear();
        this.ctx.fillStyle = '#46c1ff';
        this.ctx.fillRect(0, this.h - 40, this.w, 40);
        this.pipes.forEach(function (p) {
            this.ctx.fillStyle = '#5edd6b';
            this.ctx.fillRect(p.x, 0, 60, p.top);
            this.ctx.fillRect(p.x, p.top + p.gap, 60, this.h - p.top - p.gap);
        }, this);
        this.ctx.fillStyle = '#f5d142';
        this.ctx.beginPath();
        this.ctx.arc(100, this.bird.y, 14, 0, Math.PI * 2);
        this.ctx.fill();
        this.text('Очки: ' + this.score + '   Рекорд: ' + this.best, 16, 22, 16, '#9ad1ff');
        if (this.over) this.overlay('Игра окончена');
    };

    // 7. MEMORY MATCH
    function Memory() {
        BaseGame.call(this, 480, 480);
    }
    Memory.prototype = Object.create(BaseGame.prototype);
    Memory.prototype.constructor = Memory;
    Memory.prototype.init = function () {
        this.cols = 4; this.rows = 4;
        this.cell = 100;
        this.cards = [];
        var icons = ['★','♥','♣','♦','●','▲','■','◆'];
        // Пара — две одинаковые иконки с одним id. Раньше id считался как
        // floor(idx/2) по склеенному списку, поэтому «пары» получались
        // случайными (★ с ♥, ♣ с ♦ и т.д.).
        var all = [];
        icons.forEach(function (icon, idx) {
            all.push({ icon: icon, id: idx, flipped: false, matched: false });
            all.push({ icon: icon, id: idx, flipped: false, matched: false });
        });
        for (var i = all.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = all[i]; all[i] = all[j]; all[j] = t; }
        this.cards = all;
        this.selected = [];
        this.cursor = 0;
        this.locked = false;
    };
    Memory.prototype.onKey = function (code) {
        if (this.over) { if (match(code, KEY.ENTER)) this.restart(); return; }
        if (this.locked) return;
        var c = this.cursor % this.cols;
        var r = Math.floor(this.cursor / this.cols);
        if (match(code, KEY.LEFT))  c = (c - 1 + this.cols) % this.cols;
        if (match(code, KEY.RIGHT)) c = (c + 1) % this.cols;
        if (match(code, KEY.UP))    r = (r - 1 + this.rows) % this.rows;
        if (match(code, KEY.DOWN))  r = (r + 1) % this.rows;
        this.cursor = r * this.cols + c;
        if (match(code, KEY.ENTER) || match(code, KEY.SPACE)) this.flip();
    };
    Memory.prototype.onTap = function (x, y) {
        var totalW = this.cols * this.cell + (this.cols + 1) * 10;
        var totalH = this.rows * this.cell + (this.rows + 1) * 10;
        var ox = (this.w - totalW) / 2;
        var oy = (this.h - totalH) / 2 + 20;
        var col = Math.floor((x - ox - 10) / (this.cell + 10));
        var row = Math.floor((y - oy - 10) / (this.cell + 10));
        if (col < 0 || col >= this.cols || row < 0 || row >= this.rows) return;
        this.cursor = row * this.cols + col;
        this.flip();
    };
    Memory.prototype.flip = function () {
        if (this.over || this.locked) return;
        var c = this.cards[this.cursor];
        if (!c || c.flipped || c.matched) return;
        c.flipped = true;
        this.selected.push(this.cursor);
        if (this.selected.length === 2) {
            this.locked = true;
            var a = this.cards[this.selected[0]];
            var b = this.cards[this.selected[1]];
            var self = this;
            if (a.id === b.id && a.icon === b.icon) {
                a.matched = b.matched = true;
                this.score += 10; if (this.score > this.best) this.best = this.score;
                this.selected = []; this.locked = false;
                if (this.cards.every(function (c) { return c.matched; })) { this.score += 100; this.over = true; }
            } else {
                setTimeout(function () {
                    a.flipped = b.flipped = false;
                    self.selected = []; self.locked = false;
                }, 700);
            }
        }
    };
    Memory.prototype.render = function () {
        this.clear();
        var totalW = this.cols * this.cell + (this.cols + 1) * 10;
        var totalH = this.rows * this.cell + (this.rows + 1) * 10;
        var ox = (this.w - totalW) / 2;
        var oy = (this.h - totalH) / 2 + 20;
        for (var i = 0; i < this.cards.length; i++) {
            var c = this.cards[i];
            var col = i % this.cols;
            var row = Math.floor(i / this.cols);
            var px = ox + 10 + col * (this.cell + 10);
            var py = oy + 10 + row * (this.cell + 10);
            this.ctx.fillStyle = c.matched ? '#2b6b3a' : (c.flipped ? '#f5d142' : '#3a4a5a');
            this.ctx.fillRect(px, py, this.cell, this.cell);
            if (i === this.cursor) {
                this.ctx.strokeStyle = '#7ee787'; this.ctx.lineWidth = 3;
                this.ctx.strokeRect(px + 1.5, py + 1.5, this.cell - 3, this.cell - 3);
            }
            if (c.flipped || c.matched) this.text(c.icon, px + this.cell/2, py + this.cell/2 + 12, 40, c.matched ? '#fff' : '#222', 'center');
        }
        this.text('Очки: ' + this.score + '   Рекорд: ' + this.best, 16, 22, 16, '#9ad1ff');
        if (this.over) this.overlay('Уровень пройден!');
    };

    // 8. TIC-TAC-TOE (КРЕСТИКИ-НОЛИКИ)
    function TicTacToe() {
        BaseGame.call(this, 480, 520);
    }
    TicTacToe.prototype = Object.create(BaseGame.prototype);
    TicTacToe.prototype.constructor = TicTacToe;
    TicTacToe.prototype.init = function () {
        this.board = ['','','','','','','','',''];
        this.cursor = 0;
        this.turn = 'X';
    };
    TicTacToe.prototype.winner = function () {
        var b = this.board;
        var lines = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
        for (var i = 0; i < lines.length; i++) {
            var l = lines[i];
            if (b[l[0]] && b[l[0]] === b[l[1]] && b[l[0]] === b[l[2]]) return b[l[0]];
        }
        return b.every(function (v) { return v; }) ? 'draw' : null;
    };
    TicTacToe.prototype.aiMove = function () {
        var self = this;
        // простой ИИ: победить / заблокировать / центр / угол / любая
        function tryLine(player) {
            var lines = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
            for (var i = 0; i < lines.length; i++) {
                var l = lines[i];
                var vals = l.map(function (idx) { return self.board[idx]; });
                if (vals.filter(function (v) { return v === player; }).length === 2 && vals.indexOf('') >= 0) {
                    return l[vals.indexOf('')];
                }
            }
            return -1;
        }
        var m = tryLine('O'); if (m >= 0) return m;
        m = tryLine('X'); if (m >= 0) return m;
        if (!this.board[4]) return 4;
        var corners = [0, 2, 6, 8].filter(function (i) { return !self.board[i]; });
        if (corners.length) return corners[Math.floor(Math.random() * corners.length)];
        var empty = []; for (var i = 0; i < 9; i++) if (!this.board[i]) empty.push(i);
        return empty.length ? empty[Math.floor(Math.random() * empty.length)] : -1;
    };
    TicTacToe.prototype.onKey = function (code) {
        if (this.over) { if (match(code, KEY.ENTER)) this.restart(); return; }
        if (this.turn !== 'X') return;
        var c = this.cursor % 3, r = Math.floor(this.cursor / 3);
        if (match(code, KEY.LEFT))  c = (c + 2) % 3;
        if (match(code, KEY.RIGHT)) c = (c + 1) % 3;
        if (match(code, KEY.UP))    r = (r + 2) % 3;
        if (match(code, KEY.DOWN))  r = (r + 1) % 3;
        this.cursor = r * 3 + c;
        if (match(code, KEY.ENTER) || match(code, KEY.SPACE)) this.place();
    };
    TicTacToe.prototype.onTap = function (x, y) {
        var cell = 130;
        var ox = (this.w - 3 * cell) / 2;
        var oy = (this.h - 3 * cell) / 2 + 20;
        var c = Math.floor((x - ox) / cell);
        var r = Math.floor((y - oy) / cell);
        if (c < 0 || c >= 3 || r < 0 || r >= 3) return;
        this.cursor = r * 3 + c;
        this.place();
    };
    TicTacToe.prototype.place = function () {
        if (this.turn !== 'X' || this.board[this.cursor]) return;
        this.board[this.cursor] = 'X';
        var w = this.winner();
        if (w) { this.finish(w); return; }
        this.turn = 'O';
        var self = this;
        var gen = this._gen;
        setTimeout(function () {
            if (!self._alive || self._gen !== gen || self.over) return;
            var m = self.aiMove();
            if (m >= 0) self.board[m] = 'O';
            var w2 = self.winner();
            if (w2) { self.finish(w2); return; }
            self.turn = 'X';
        }, 300);
    };
    TicTacToe.prototype.finish = function (w) {
        if (w === 'X') this.score += 100;
        else if (w === 'draw') this.score += 20;
        this.syncBest();
        this.over = true;
        this.result = w === 'X' ? 'Вы победили!' : w === 'O' ? 'Вы проиграли' : 'Ничья';
    };
    TicTacToe.prototype.render = function () {
        this.clear();
        var cell = 130;
        var ox = (this.w - 3 * cell) / 2;
        var oy = (this.h - 3 * cell) / 2 + 20;
        this.ctx.strokeStyle = 'rgba(255,255,255,0.25)';
        this.ctx.lineWidth = 3;
        for (var i = 1; i < 3; i++) {
            this.ctx.beginPath(); this.ctx.moveTo(ox + i * cell, oy); this.ctx.lineTo(ox + i * cell, oy + 3 * cell); this.ctx.stroke();
            this.ctx.beginPath(); this.ctx.moveTo(ox, oy + i * cell); this.ctx.lineTo(ox + 3 * cell, oy + i * cell); this.ctx.stroke();
        }
        for (var i = 0; i < 9; i++) {
            var v = this.board[i];
            var c = i % 3, r = Math.floor(i / 3);
            var px = ox + c * cell + cell / 2;
            var py = oy + r * cell + cell / 2;
            if (v) this.text(v, px, py + 20, 70, v === 'X' ? '#46c1ff' : '#f5d142', 'center');
            if (i === this.cursor && !this.over) {
                this.ctx.strokeStyle = '#7ee787'; this.ctx.lineWidth = 3;
                this.ctx.strokeRect(ox + c * cell + 3, oy + r * cell + 3, cell - 6, cell - 6);
            }
        }
        this.text('Ход: ' + (this.turn === 'X' ? 'ваш' : 'ИИ'), 16, 22, 16, '#9ad1ff');
        if (this.over) this.overlay(this.result || 'Игра окончена');
    };

    // 9. SIMON SAYS
    function Simon() {
        BaseGame.call(this, 480, 480);
    }
    Simon.prototype = Object.create(BaseGame.prototype);
    Simon.prototype.constructor = Simon;
    Simon.prototype.init = function () {
        var self = this;
        var gen = this._gen;
        this.seq = [];
        this.userIdx = 0;
        this.showing = true;
        this.active = -1;
        this.colors = ['#f74a4a','#4af74a','#4a8cf7','#f7e74a'];
        this.addStep();
        setTimeout(function () {
            if (self._gen !== gen) return;
            self.playSeq();
        }, 400);
    };
    Simon.prototype.addStep = function () { this.seq.push(Math.floor(Math.random() * 4)); };
    Simon.prototype.playSeq = function () {
        var self = this;
        var gen = this._gen;
        this.showing = true;
        var i = 0;
        function next() {
            if (self._gen !== gen || self.over) return;
            if (i >= self.seq.length) { self.showing = false; self.userIdx = 0; return; }
            self.active = self.seq[i];
            setTimeout(function () {
                if (self._gen !== gen || self.over) return;
                self.active = -1;
                i++;
                setTimeout(next, 180);
            }, 420);
        }
        next();
    };
    Simon.prototype.onKey = function (code) {
        if (this.over) { if (match(code, KEY.ENTER) || match(code, KEY.SPACE)) this.restart(); return; }
        if (this.showing) return;
        var idx = -1;
        if (match(code, KEY.LEFT)  || match(code, KEY.A)) idx = 0;
        if (match(code, KEY.UP)    || match(code, KEY.W)) idx = 1;
        if (match(code, KEY.RIGHT) || match(code, KEY.D)) idx = 2;
        if (match(code, KEY.DOWN)  || match(code, KEY.S)) idx = 3;
        if (idx < 0) return;
        this.hit(idx);
    };
    Simon.prototype.onTap = function (x, y) {
        if (this.over) { this.restart(); return; }
        if (this.showing) return;
        var cx = this.w / 2, cy = this.h / 2 + 20;
        if (Math.abs(x - cx) > 110 || Math.abs(y - cy) > 110) return;
        var q = x < cx ? (y < cy ? 0 : 3) : (y < cy ? 1 : 2);
        this.hit(q);
    };
    Simon.prototype.hit = function (idx) {
        var self = this;
        var gen = this._gen;
        this.active = idx;
        setTimeout(function () { if (self._gen === gen) self.active = -1; }, 200);
        if (this.seq[this.userIdx] === idx) {
            this.userIdx++;
            if (this.userIdx >= this.seq.length) {
                this.score += 10; this.syncBest();
                this.showing = true;
                this.addStep();
                setTimeout(function () { if (self._gen === gen && !self.over) self.playSeq(); }, 650);
            }
        } else {
            this.over = true;
        }
    };
    Simon.prototype.render = function () {
        this.clear();
        var cx = this.w / 2, cy = this.h / 2 + 20;
        var r = 100;
        var arrows = ['◀', '▲', '▶', '▼'];
        var quads = [
            [cx - r, cy - r, r, r, 0],
            [cx,     cy - r, r, r, 1],
            [cx,     cy,     r, r, 2],
            [cx - r, cy,     r, r, 3]
        ];
        quads.forEach(function (q) {
            this.ctx.fillStyle = (this.active === q[4]) ? '#fff' : this.colors[q[4]];
            this.ctx.fillRect(q[0], q[1], q[2], q[3]);
            this.ctx.strokeStyle = '#000'; this.ctx.lineWidth = 4;
            this.ctx.strokeRect(q[0], q[1], q[2], q[3]);
            this.text(arrows[q[4]], q[0] + r / 2, q[1] + r / 2 + 10, 28, 'rgba(0,0,0,0.55)', 'center');
        }, this);
        this.text('Очки: ' + this.score + '   Рекорд: ' + this.best, 16, 22, 16, '#9ad1ff');
        this.text(this.showing ? 'Смотрите последовательность...' : 'Повторите стрелками (◀ ▲ ▶ ▼)', this.w/2, this.h - 20, 16, '#fff', 'center');
        if (this.over) this.overlay('Игра окончена');
    };
    Simon.prototype.update = function (dt) {};

    // 10. РЕАКЦИЯ
    function Reaction() {
        BaseGame.call(this, 480, 400);
    }
    Reaction.prototype = Object.create(BaseGame.prototype);
    Reaction.prototype.constructor = Reaction;
    Reaction.prototype.init = function () { this.state = 'wait'; this.timer = 1000 + Math.random() * 3000; this.time = 0; this.bestReaction = 99999; };
    Reaction.prototype.update = function (dt) {
        if (this.state === 'wait') { this.timer -= dt; if (this.timer <= 0) { this.state = 'go'; this.time = 0; } }
        else if (this.state === 'go') { this.time += dt; if (this.time > 3000) this.state = 'wait', this.timer = 1000 + Math.random() * 3000; }
    };
    Reaction.prototype.onKey = function (code) {
        if (!match(code, KEY.ENTER) && !match(code, KEY.SPACE)) return;
        if (this.state === 'wait') { this.state = 'wait'; this.timer = 1000 + Math.random() * 3000; this.score = 0; return; }
        if (this.state === 'go') {
            var ms = Math.round(this.time);
            if (ms < this.bestReaction) this.bestReaction = ms;
            this.lastReaction = ms;
            this.score = Math.max(0, 500 - ms);
            if (this.score > this.best) this.best = this.score;
            this.state = 'wait'; this.timer = 1500 + Math.random() * 2000;
        }
    };
    Reaction.prototype.onTap = function () { this.onKey(13); };
    Reaction.prototype.render = function () {
        this.clear();
        this.ctx.fillStyle = this.state === 'go' ? '#2b8a3e' : (this.state === 'wait' ? '#7a1e1e' : '#1e3a5a');
        this.ctx.fillRect(0, 0, this.w, this.h);
        this.text(this.state === 'go' ? 'ЖМИ!' : this.state === 'wait' ? 'Жди...' : 'Готов?',
                   this.w / 2, this.h / 2, 48, '#fff', 'center');
        if (this.lastReaction) this.text('Реакция: ' + this.lastReaction + ' мс', this.w / 2, this.h - 40, 20, '#fff', 'center');
    };

    // 11. WHACK-A-MOLE
    function Whack() {
        BaseGame.call(this, 480, 480);
    }
    Whack.prototype = Object.create(BaseGame.prototype);
    Whack.prototype.constructor = Whack;
    Whack.prototype.init = function () {
        this.grid = [];
        this.cursor = 4;
        this.timer = 0;
        this.spawnTimer = 0;
        this.timeLeft = 30000;
        for (var i = 0; i < 9; i++) this.grid.push({ active: 0 });
    };
    Whack.prototype.onKey = function (code) {
        if (this.over) { if (match(code, KEY.ENTER)) this.restart(); return; }
        var c = this.cursor % 3, r = Math.floor(this.cursor / 3);
        if (match(code, KEY.LEFT))  c = (c + 2) % 3;
        if (match(code, KEY.RIGHT)) c = (c + 1) % 3;
        if (match(code, KEY.UP))    r = (r + 2) % 3;
        if (match(code, KEY.DOWN))  r = (r + 1) % 3;
        this.cursor = r * 3 + c;
        if (match(code, KEY.ENTER) || match(code, KEY.SPACE)) this.hit();
    };
    Whack.prototype.onTap = function (x, y) {
        var cell = 130;
        var ox = (this.w - 3 * cell) / 2;
        var oy = (this.h - 3 * cell) / 2 + 20;
        var c = Math.floor((x - ox) / cell);
        var r = Math.floor((y - oy) / cell);
        if (c < 0 || c >= 3 || r < 0 || r >= 3) return;
        this.cursor = r * 3 + c; this.hit();
    };
    Whack.prototype.hit = function () {
        var cell = this.grid[this.cursor];
        if (cell.active > 0) { this.score += 10; if (this.score > this.best) this.best = this.score; cell.active = 0; }
    };
    Whack.prototype.update = function (dt) {
        if (this.over) return;
        this.timeLeft -= dt;
        if (this.timeLeft <= 0) { this.over = true; return; }
        this.spawnTimer += dt;
        if (this.spawnTimer > 700) {
            this.spawnTimer = 0;
            var empty = [];
            for (var i = 0; i < 9; i++) if (!this.grid[i].active) empty.push(i);
            if (empty.length) {
                var idx = empty[Math.floor(Math.random() * empty.length)];
                this.grid[idx].active = 1500;
            }
        }
        for (var i = 0; i < 9; i++) if (this.grid[i].active > 0) this.grid[i].active -= dt;
    };
    Whack.prototype.render = function () {
        this.clear();
        var cell = 130;
        var ox = (this.w - 3 * cell) / 2;
        var oy = (this.h - 3 * cell) / 2 + 20;
        for (var i = 0; i < 9; i++) {
            var c = i % 3, r = Math.floor(i / 3);
            var px = ox + c * cell, py = oy + r * cell;
            this.ctx.fillStyle = this.grid[i].active > 0 ? '#5edd6b' : '#3a4a5a';
            this.ctx.beginPath();
            this.ctx.arc(px + cell/2, py + cell/2, cell/2 - 10, 0, Math.PI * 2);
            this.ctx.fill();
            if (i === this.cursor) {
                this.ctx.strokeStyle = '#7ee787'; this.ctx.lineWidth = 3;
                this.ctx.strokeRect(px + 4, py + 4, cell - 8, cell - 8);
            }
        }
        this.text('Очки: ' + this.score + '   Время: ' + Math.ceil(this.timeLeft/1000) + 'с   Рекорд: ' + this.best, 16, 22, 16, '#9ad1ff');
        if (this.over) this.overlay('Время вышло!');
    };

    // 12. МИНЁР (упрощённый)
    function Minesweeper() {
        BaseGame.call(this, 480, 520);
    }
    Minesweeper.prototype = Object.create(BaseGame.prototype);
    Minesweeper.prototype.constructor = Minesweeper;
    Minesweeper.prototype.init = function () {
        this.cols = 8; this.rows = 8;
        this.cell = 50;
        this.field = [];
        this.revealed = [];
        this.flags = [];
        this.cursor = 0;
        this.firstClick = true;
        this.won = false;
        this.flagMode = false;
        for (var i = 0; i < this.cols * this.rows; i++) { this.field.push(0); this.revealed.push(false); this.flags.push(false); }
    };
    Minesweeper.prototype.placeMines = function (safe) {
        var total = 10;
        var placed = 0;
        while (placed < total) {
            var i = Math.floor(Math.random() * this.cols * this.rows);
            if (i === safe) continue;
            if (this.field[i] === -1) continue;
            this.field[i] = -1; placed++;
        }
        for (var y = 0; y < this.rows; y++)
            for (var x = 0; x < this.cols; x++) {
                var idx = y * this.cols + x;
                if (this.field[idx] === -1) continue;
                var count = 0;
                for (var dy = -1; dy <= 1; dy++)
                    for (var dx = -1; dx <= 1; dx++) {
                        if (!dx && !dy) continue;
                        var nx = x + dx, ny = y + dy;
                        if (nx >= 0 && nx < this.cols && ny >= 0 && ny < this.rows && this.field[ny * this.cols + nx] === -1) count++;
                    }
                this.field[idx] = count;
            }
        this.firstClick = false;
    };
    Minesweeper.prototype.reveal = function (idx) {
        var self = this;
        if (this.revealed[idx] || this.flags[idx]) return;
        this.revealed[idx] = true;
        if (this.field[idx] === -1) { this.over = true; return; }
        this.score += 5;
        if (this.field[idx] === 0) {
            var x = idx % this.cols, y = Math.floor(idx / this.cols);
            for (var dy = -1; dy <= 1; dy++)
                for (var dx = -1; dx <= 1; dx++) {
                    if (!dx && !dy) continue;
                    var nx = x + dx, ny = y + dy;
                    if (nx >= 0 && nx < this.cols && ny >= 0 && ny < this.rows) self.reveal(ny * this.cols + nx);
                }
        }
        if (this.revealed.every(function (v, i) { return v || self.field[i] === -1; })) {
            this.over = true; this.won = true;
            this.score += 100;
            this.syncBest();
        }
    };
    Minesweeper.prototype.toggleFlag = function (idx) {
        if (this.over || this.revealed[idx]) return;
        this.flags[idx] = !this.flags[idx];
    };
    Minesweeper.prototype.onLongEnter = function () {
        this.toggleFlag(this.cursor);
    };
    Minesweeper.prototype.onKey = function (code) {
        if (this.over) { if (match(code, KEY.ENTER) || match(code, KEY.SPACE)) this.restart(); return; }
        var c = this.cursor % this.cols, r = Math.floor(this.cursor / this.cols);
        if (match(code, KEY.LEFT)  || match(code, KEY.A)) c = (c + this.cols - 1) % this.cols;
        if (match(code, KEY.RIGHT) || match(code, KEY.D)) c = (c + 1) % this.cols;
        if (match(code, KEY.UP)    || match(code, KEY.W)) r = (r + this.rows - 1) % this.rows;
        if (match(code, KEY.DOWN)  || match(code, KEY.S)) r = (r + 1) % this.rows;
        this.cursor = r * this.cols + c;
        if (match(code, KEY.FLAG) || match(code, KEY.SPACE)) {
            this.toggleFlag(this.cursor);
            return;
        }
        if (match(code, KEY.ENTER)) {
            if (this.flagMode) {
                this.toggleFlag(this.cursor);
            } else {
                if (this.firstClick) this.placeMines(this.cursor);
                this.reveal(this.cursor);
            }
        }
    };
    Minesweeper.prototype.onTap = function (x, y) {
        if (this.over) { this.restart(); return; }
        // Переключатель режима флага в правом верхнем углу
        if (x >= this.w - 135 && y <= 34) {
            this.flagMode = !this.flagMode;
            return;
        }
        var cell = this.cell;
        var total = cell * this.cols;
        var ox = (this.w - total) / 2;
        var oy = 46;
        var c = Math.floor((x - ox) / cell);
        var r = Math.floor((y - oy) / cell);
        if (c < 0 || c >= this.cols || r < 0 || r >= this.rows) return;
        this.cursor = r * this.cols + c;
        if (this.flagMode) {
            this.toggleFlag(this.cursor);
        } else {
            if (this.firstClick) this.placeMines(this.cursor);
            this.reveal(this.cursor);
        }
    };
    Minesweeper.prototype.render = function () {
        this.clear();
        var cell = this.cell;
        var total = cell * this.cols;
        var ox = (this.w - total) / 2;
        var oy = 46;
        for (var y = 0; y < this.rows; y++)
            for (var x = 0; x < this.cols; x++) {
                var idx = y * this.cols + x;
                var px = ox + x * cell, py = oy + y * cell;
                this.ctx.fillStyle = this.revealed[idx] ? (this.field[idx] === -1 ? '#b00' : '#2c3e50') : '#4a5a6a';
                this.ctx.fillRect(px, py, cell - 2, cell - 2);
                if (this.revealed[idx] && this.field[idx] > 0) this.text(String(this.field[idx]), px + cell/2, py + cell/2 + 7, 22, '#fff', 'center');
                if (this.flags[idx] && !this.revealed[idx]) this.text('⚑', px + cell/2, py + cell/2 + 8, 22, '#f5d142', 'center');
                if (idx === this.cursor) { this.ctx.strokeStyle = '#7ee787'; this.ctx.lineWidth = 3; this.ctx.strokeRect(px + 1.5, py + 1.5, cell - 5, cell - 5); }
            }
        this.text('Очки: ' + this.score + '   Рекорд: ' + this.best, 16, 24, 15, '#9ad1ff');
        this.ctx.fillStyle = this.flagMode ? '#d97706' : '#2c3e50';
        this.ctx.fillRect(this.w - 130, 6, 118, 28);
        this.text(this.flagMode ? 'Режим: ⚑ Флаг' : 'Режим: Открыть', this.w - 71, 25, 13, '#fff', 'center');
        this.text('Долгое OK или Пробел — поставить ⚑', this.w / 2, this.h - 14, 13, '#8b949e', 'center');
        if (this.over) this.overlay(this.won ? 'Победа!' : 'Взорвался');
    };

    // 13. SPACE INVADERS
    function SpaceInvaders() {
        BaseGame.call(this, 640, 480);
    }
    SpaceInvaders.prototype = Object.create(BaseGame.prototype);
    SpaceInvaders.prototype.constructor = SpaceInvaders;
    SpaceInvaders.prototype.init = function () {
        this.ship = { x: 300, y: this.h - 40 };
        this.bullets = [];
        this.enemies = [];
        this.dir = 1;
        this.drop = 0;
        for (var y = 0; y < 4; y++)
            for (var x = 0; x < 8; x++) this.enemies.push({ x: 60 + x * 70, y: 40 + y * 40, alive: true });
        this.cooldown = 0;
    };
    SpaceInvaders.prototype.onKey = function (code) {
        if (this.over) { if (match(code, KEY.ENTER)) this.restart(); return; }
        if (match(code, KEY.LEFT)  || match(code, KEY.A)) this.ship.x -= 30;
        if (match(code, KEY.RIGHT) || match(code, KEY.D)) this.ship.x += 30;
        if (this.ship.x < 0) this.ship.x = 0;
        if (this.ship.x > this.w - 40) this.ship.x = this.w - 40;
        if (match(code, KEY.SPACE) || match(code, KEY.ENTER)) {
            if (this.cooldown <= 0) { this.bullets.push({ x: this.ship.x + 18, y: this.ship.y }); this.cooldown = 300; }
        }
    };
    SpaceInvaders.prototype.update = function (dt) {
        if (this.over) return;
        this.cooldown -= dt;
        var self = this;
        this.bullets.forEach(function (b) { b.y -= 0.5 * dt; });
        this.bullets = this.bullets.filter(function (b) { return b.y > 0; });
        // двигаем пришельцев
        var move = this.dir * 0.05 * dt;
        var hitEdge = false;
        this.enemies.forEach(function (e) { if (e.alive) { e.x += move; if (e.x < 0 || e.x > self.w - 30) hitEdge = true; } });
        if (hitEdge) { this.dir *= -1; this.enemies.forEach(function (e) { if (e.alive) e.y += 15; }); }
        // столкновение
        for (var i = this.bullets.length - 1; i >= 0; i--) {
            var b = this.bullets[i];
            for (var j = 0; j < this.enemies.length; j++) {
                var e = this.enemies[j];
                if (!e.alive) continue;
                if (b.x > e.x && b.x < e.x + 30 && b.y > e.y && b.y < e.y + 30) {
                    e.alive = false; this.bullets.splice(i, 1);
                    this.score += 20; if (this.score > this.best) this.best = this.score;
                    break;
                }
            }
        }
        if (!findIn(this.enemies, function (e) { return e.alive; })) { this.score += 300; this.over = true; }
        if (findIn(this.enemies, function (e) { return e.alive && e.y > self.h - 60; })) this.over = true;
    };
    SpaceInvaders.prototype.render = function () {
        this.clear();
        this.ctx.fillStyle = '#7ee787';
        this.ctx.fillRect(this.ship.x, this.ship.y, 40, 16);
        this.ctx.fillStyle = '#f5d142';
        this.bullets.forEach(function (b) { this.ctx.fillRect(b.x, b.y, 4, 12); }, this);
        this.enemies.forEach(function (e) {
            if (!e.alive) return;
            this.ctx.fillStyle = '#46c1ff';
            this.ctx.fillRect(e.x, e.y, 30, 30);
        }, this);
        this.text('Очки: ' + this.score + '   Рекорд: ' + this.best, 16, 22, 16, '#9ad1ff');
        if (this.over) this.overlay('Игра окончена');
    };

    // 14. АСТЕРОИДЫ
    function Asteroids() {
        BaseGame.call(this, 640, 480);
    }
    Asteroids.prototype = Object.create(BaseGame.prototype);
    Asteroids.prototype.constructor = Asteroids;
    Asteroids.prototype.init = function () {
        this.ship = { x: 320, y: 240, a: -Math.PI / 2 };
        this.vx = 0; this.vy = 0;
        this.bullets = [];
        this.asteroids = [];
        for (var i = 0; i < 6; i++) this.spawnRock();
        this.cool = 0;
    };
    Asteroids.prototype.spawnRock = function () {
        this.asteroids.push({
            x: Math.random() * this.w,
            y: Math.random() * this.h,
            r: 15 + Math.random() * 20,
            vx: (Math.random() - 0.5) * 0.1,
            vy: (Math.random() - 0.5) * 0.1
        });
    };
    Asteroids.prototype.onKey = function (code) {
        if (this.over) { if (match(code, KEY.ENTER)) this.restart(); return; }
        if (match(code, KEY.LEFT)  || match(code, KEY.A)) this.ship.a -= 0.15;
        if (match(code, KEY.RIGHT) || match(code, KEY.D)) this.ship.a += 0.15;
        if (match(code, KEY.UP)    || match(code, KEY.W)) {
            this.vx += Math.cos(this.ship.a) * 0.02;
            this.vy += Math.sin(this.ship.a) * 0.02;
        }
        if (match(code, KEY.SPACE) || match(code, KEY.ENTER)) {
            if (this.cool <= 0) {
                this.bullets.push({ x: this.ship.x, y: this.ship.y, vx: Math.cos(this.ship.a) * 0.6, vy: Math.sin(this.ship.a) * 0.6, life: 1500 });
                this.cool = 250;
            }
        }
    };
    Asteroids.prototype.update = function (dt) {
        if (this.over) return;
        this.cool -= dt;
        this.ship.x += this.vx * dt; this.ship.y += this.vy * dt;
        if (this.ship.x < 0) this.ship.x = this.w; if (this.ship.x > this.w) this.ship.x = 0;
        if (this.ship.y < 0) this.ship.y = this.h; if (this.ship.y > this.h) this.ship.y = 0;
        var self = this;
        this.bullets.forEach(function (b) { b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt; });
        this.bullets = this.bullets.filter(function (b) { return b.life > 0; });
        this.asteroids.forEach(function (a) { a.x += a.vx * dt; a.y += a.vy * dt;
            if (a.x < 0) a.x = self.w; if (a.x > self.w) a.x = 0;
            if (a.y < 0) a.y = self.h; if (a.y > self.h) a.y = 0;
        });
        // столкновения
        for (var i = this.bullets.length - 1; i >= 0; i--) {
            var b = this.bullets[i];
            for (var j = this.asteroids.length - 1; j >= 0; j--) {
                var a = this.asteroids[j];
                if (hypot2(a.x - b.x, a.y - b.y) < a.r) {
                    this.asteroids.splice(j, 1); this.bullets.splice(i, 1);
                    this.score += 25; if (this.score > this.best) this.best = this.score;
                    if (this.asteroids.length < 6) this.spawnRock();
                    break;
                }
            }
        }
        // столкновение корабля с астероидом
        for (var k = 0; k < this.asteroids.length; k++) {
            if (hypot2(this.asteroids[k].x - this.ship.x, this.asteroids[k].y - this.ship.y) < this.asteroids[k].r + 8) { this.over = true; return; }
        }
    };
    Asteroids.prototype.render = function () {
        this.clear();
        this.ctx.save();
        this.ctx.translate(this.ship.x, this.ship.y);
        this.ctx.rotate(this.ship.a);
        this.ctx.strokeStyle = '#7ee787'; this.ctx.lineWidth = 2;
        this.ctx.beginPath();
        this.ctx.moveTo(14, 0); this.ctx.lineTo(-10, 8); this.ctx.lineTo(-10, -8); this.ctx.closePath();
        this.ctx.stroke();
        this.ctx.restore();
        this.ctx.fillStyle = '#f5d142';
        this.bullets.forEach(function (b) { this.ctx.beginPath(); this.ctx.arc(b.x, b.y, 3, 0, Math.PI*2); this.ctx.fill(); }, this);
        this.ctx.strokeStyle = '#9ad1ff'; this.ctx.lineWidth = 2;
        this.asteroids.forEach(function (a) {
            this.ctx.beginPath(); this.ctx.arc(a.x, a.y, a.r, 0, Math.PI * 2); this.ctx.stroke();
        }, this);
        this.text('Очки: ' + this.score + '   Рекорд: ' + this.best, 16, 22, 16, '#9ad1ff');
        if (this.over) this.overlay('Игра окончена');
    };

    // 15. SOKOBAN (упрощённый, 3 уровня)
    function Sokoban() {
        BaseGame.call(this, 480, 480);
    }
    Sokoban.prototype = Object.create(BaseGame.prototype);
    Sokoban.prototype.constructor = Sokoban;
    Sokoban.prototype.levels = [
        ["#######",
         "#  .  #",
         "#  $  #",
         "#  @  #",
         "#     #",
         "#######"],
        ["########",
         "#      #",
         "# .$@  #",
         "#      #",
         "########"],
        ["########",
         "#  .   #",
         "#  $   #",
         "#  @ . #",
         "#  $   #",
         "########"]
    ];
    Sokoban.prototype.init = function () {
        this.level = 0;
        this.loadLevel(0);
    };
    Sokoban.prototype.loadLevel = function (i) {
        var raw = this.levels[i];
        if (!raw) return; // защита от перехода на несуществующий уровень
        this.level = i;
        this.rows = raw.length;
        this.cols = raw[0].length;
        this.map = raw.map(function (r) { return r.split(''); });
        this.walls = []; this.goals = []; this.boxes = []; this.player = { x: 0, y: 0 };
        for (var y = 0; y < this.rows; y++)
            for (var x = 0; x < this.cols; x++) {
                var c = this.map[y][x];
                if (c === '#') this.walls.push({ x: x, y: y });
                if (c === '.' || c === '*') this.goals.push({ x: x, y: y });
                if (c === '$' || c === '*') this.boxes.push({ x: x, y: y });
                if (c === '@' || c === '+') this.player = { x: x, y: y };
            }
    };
    Sokoban.prototype.canMove = function (x, y) {
        if (x < 0 || x >= this.cols || y < 0 || y >= this.rows) return false;
        if (findIn(this.walls, function (w) { return w.x === x && w.y === y; })) return false;
        return true;
    };
    Sokoban.prototype.onKey = function (code) {
        if (this.over) { if (match(code, KEY.ENTER)) this.restart(); return; }
        var dx = 0, dy = 0;
        if (match(code, KEY.LEFT)  || match(code, KEY.A)) dx = -1;
        if (match(code, KEY.RIGHT) || match(code, KEY.D)) dx = 1;
        if (match(code, KEY.UP)    || match(code, KEY.W)) dy = -1;
        if (match(code, KEY.DOWN)  || match(code, KEY.S)) dy = 1;
        if (!dx && !dy) return;
        var nx = this.player.x + dx, ny = this.player.y + dy;
        if (!this.canMove(nx, ny)) return;
        var box = findIn(this.boxes, function (b) { return b.x === nx && b.y === ny; });
        if (box) {
            var bx = box.x + dx, by = box.y + dy;
            if (!this.canMove(bx, by)) return;
            if (findIn(this.boxes, function (b) { return b.x === bx && b.y === by; })) return;
            box.x = bx; box.y = by;
        }
        this.player.x = nx; this.player.y = ny;
        var goals = this.goals;
        if (this.boxes.every(function (b) {
            return !!findIn(goals, function (g) { return g.x === b.x && g.y === b.y; });
        })) {
            this.score += 100; this.syncBest();
            var self = this;
            var gen = this._gen;
            var next = this.level + 1;
            if (next < this.levels.length) {
                // Фиксируем номер следующего уровня СЕЙЧАС: иначе несколько
                // нажатий подряд (пока ящики стоят на целях) планируют несколько
                // таймеров, и второй вызов уводит loadLevel за пределы levels
                setTimeout(function () {
                    if (self._gen === gen && self.level === next - 1) self.loadLevel(next);
                }, 300);
            } else {
                this.over = true;
            }
        }
    };
    Sokoban.prototype.onSwipe = function (dir) {
        var map = { left: KEY.LEFT[0], right: KEY.RIGHT[0], up: KEY.UP[0], down: KEY.DOWN[0] };
        if (map[dir]) this.onKey(map[dir]);
    };
    Sokoban.prototype.render = function () {
        this.clear();
        var size = Math.min((this.w - 40) / this.cols, (this.h - 60) / this.rows);
        var ox = (this.w - this.cols * size) / 2;
        var oy = (this.h - this.rows * size) / 2 + 20;
        this.walls.forEach(function (w) {
            this.ctx.fillStyle = '#555'; this.ctx.fillRect(ox + w.x*size, oy + w.y*size, size - 2, size - 2);
        }, this);
        this.goals.forEach(function (g) {
            this.ctx.fillStyle = '#f5d142';
            this.ctx.beginPath(); this.ctx.arc(ox + g.x*size + size/2, oy + g.y*size + size/2, size/4, 0, Math.PI*2); this.ctx.fill();
        }, this);
        this.boxes.forEach(function (b) {
            this.ctx.fillStyle = '#8a6d3b';
            this.ctx.fillRect(ox + b.x*size + 2, oy + b.y*size + 2, size - 4, size - 4);
        }, this);
        this.ctx.fillStyle = '#7ee787';
        this.ctx.fillRect(ox + this.player.x*size + 4, oy + this.player.y*size + 4, size - 8, size - 8);
        this.text('Уровень: ' + (this.level + 1) + '/' + this.levels.length + '   Очки: ' + this.score, 16, 22, 16, '#9ad1ff');
        if (this.over) this.overlay('Все уровни пройдены!');
    };

    // 16. PAC-MAN (упрощённый)
    function Pacman() {
        BaseGame.call(this, 480, 480);
    }
    Pacman.prototype = Object.create(BaseGame.prototype);
    Pacman.prototype.constructor = Pacman;
    Pacman.prototype.init = function () {
        this.cols = 15; this.rows = 15;
        this.cell = 30;
        this.player = { x: 7, y: 7, dir: { x: 0, y: 0 }, next: null };
        this.pellets = [];
        this.maze = [];
        for (var y = 0; y < this.rows; y++) {
            var row = [];
            for (var x = 0; x < this.cols; x++) {
                var wall = (x === 0 || y === 0 || x === this.cols - 1 || y === this.rows - 1 ||
                            (x % 2 === 0 && y % 2 === 0 && Math.random() < 0.3));
                row.push(wall ? 1 : 0);
                if (!wall && !(x === 7 && y === 7)) this.pellets.push({ x: x, y: y });
            }
            this.maze.push(row);
        }
        this.maze[7][7] = 0;
        this.ghosts = [
            { x: 1, y: 1, vx: 0.05, vy: 0 },
            { x: this.cols - 2, y: 1, vx: -0.05, vy: 0 },
            { x: 1, y: this.rows - 2, vx: 0, vy: -0.05 }
        ];
        this.acc = 0;
        this.ghostAcc = 0;
    };
    Pacman.prototype.isWall = function (x, y) {
        if (x < 0 || x >= this.cols || y < 0 || y >= this.rows) return true;
        return this.maze[y][x] === 1;
    };
    Pacman.prototype.onKey = function (code) {
        if (this.over) { if (match(code, KEY.ENTER)) this.restart(); return; }
        if (match(code, KEY.LEFT))  this.player.next = { x: -1, y: 0 };
        if (match(code, KEY.RIGHT)) this.player.next = { x: 1, y: 0 };
        if (match(code, KEY.UP))    this.player.next = { x: 0, y: -1 };
        if (match(code, KEY.DOWN))  this.player.next = { x: 0, y: 1 };
    };
    Pacman.prototype.update = function (dt) {
        if (this.over) return;
        this.acc += dt;
        if (this.acc > 180) {
            this.acc = 0;
            var p = this.player;
            if (p.next && !this.isWall(p.x + p.next.x, p.y + p.next.y)) { p.dir = p.next; p.next = null; }
            if (!this.isWall(p.x + p.dir.x, p.y + p.dir.y)) { p.x += p.dir.x; p.y += p.dir.y; }
            var self = this;
            this.pellets = this.pellets.filter(function (pel) {
                if (pel.x === p.x && pel.y === p.y) { self.score += 10; if (self.score > self.best) self.best = self.score; return false; }
                return true;
            });
            if (!this.pellets.length) { this.score += 500; this.over = true; this.won = true; }
        }
        // призраки
        this.ghostAcc += dt;
        if (this.ghostAcc > 200) {
            this.ghostAcc = 0;
            this.ghosts.forEach(function (g) {
                var opts = [{x:1,y:0},{x:-1,y:0},{x:0,y:1},{x:0,y:-1}].filter(function (d) {
                    return !this.isWall(g.x + d.x, g.y + d.y);
                }, this);
                if (opts.length) {
                    var d = opts[Math.floor(Math.random() * opts.length)];
                    g.x += d.x; g.y += d.y;
                }
            }, this);
        }
        for (var i = 0; i < this.ghosts.length; i++) {
            if (this.ghosts[i].x === this.player.x && this.ghosts[i].y === this.player.y) { this.over = true; this.won = false; return; }
        }
    };
    Pacman.prototype.render = function () {
        this.clear();
        var size = this.cell;
        var ox = (this.w - this.cols * size) / 2;
        var oy = (this.h - this.rows * size) / 2 + 20;
        for (var y = 0; y < this.rows; y++)
            for (var x = 0; x < this.cols; x++) {
                if (this.maze[y][x]) { this.ctx.fillStyle = '#2a4a7a'; this.ctx.fillRect(ox + x*size, oy + y*size, size - 1, size - 1); }
            }
        this.ctx.fillStyle = '#f5d142';
        this.pellets.forEach(function (p) {
            this.ctx.beginPath();
            this.ctx.arc(ox + p.x*size + size/2, oy + p.y*size + size/2, 3, 0, Math.PI*2);
            this.ctx.fill();
        }, this);
        this.ctx.fillStyle = '#ffe11a';
        this.ctx.beginPath();
        this.ctx.arc(ox + this.player.x*size + size/2, oy + this.player.y*size + size/2, size/2 - 3, 0, Math.PI*2);
        this.ctx.fill();
        this.ghosts.forEach(function (g) {
            this.ctx.fillStyle = '#ff5a5a';
            this.ctx.beginPath();
            this.ctx.arc(ox + g.x*size + size/2, oy + g.y*size + size/2, size/2 - 3, 0, Math.PI*2);
            this.ctx.fill();
        }, this);
        this.text('Очки: ' + this.score + '   Рекорд: ' + this.best, 16, 22, 16, '#9ad1ff');
        if (this.over) this.overlay(this.won ? 'Победа!' : 'Вас съели');
    };

    // 17. РАЗРУШИТЕЛЬ БЛОКОВ (Ballz / Numbered Bricks Breaker)
    function BricksBreaker() {
        BaseGame.call(this, 480, 560);
    }
    BricksBreaker.prototype = Object.create(BaseGame.prototype);
    BricksBreaker.prototype.constructor = BricksBreaker;
    BricksBreaker.prototype.init = function () {
        this.cols = 7;
        this.rows = 8;
        this.cellW = 60;
        this.cellH = 44;
        this.ox = (this.w - this.cols * this.cellW) / 2;
        this.oy = 48;
        this.wave = 1;
        this.ballCount = 1;
        this.launchX = this.w / 2;
        this.launchY = this.h - 36;
        this.aimAngle = -Math.PI / 2;
        this.firing = false;
        this.balls = [];
        this.toFire = 0;
        this.fireTimer = 0;
        this.nextLaunchX = null;
        this.blocks = [];
        this.orbs = [];
        this.spawnWave();
    };
    BricksBreaker.prototype.spawnWave = function () {
        var i;
        // Сдвигаем существующие блоки и бонусы на ряд вниз
        for (i = 0; i < this.blocks.length; i++) {
            this.blocks[i].row++;
            if (this.blocks[i].row >= this.rows) {
                this.over = true;
            }
        }
        for (i = this.orbs.length - 1; i >= 0; i--) {
            this.orbs[i].row++;
            if (this.orbs[i].row >= this.rows) this.orbs.splice(i, 1);
        }
        if (this.over) return;

        var usedCols = {};
        var count = 2 + Math.floor(Math.random() * 4);
        for (i = 0; i < count; i++) {
            var col = Math.floor(Math.random() * this.cols);
            if (usedCols[col]) continue;
            usedCols[col] = true;
            var hp = this.wave + (Math.random() < 0.25 ? this.wave : 0);
            this.blocks.push({ col: col, row: 0, hp: hp });
        }
        // Бонус +1 шар
        var freeCols = [];
        for (var c = 0; c < this.cols; c++) if (!usedCols[c]) freeCols.push(c);
        if (freeCols.length) {
            var oc = freeCols[Math.floor(Math.random() * freeCols.length)];
            this.orbs.push({ col: oc, row: 0 });
        }
    };
    BricksBreaker.prototype.shoot = function () {
        if (this.firing || this.over) return;
        this.firing = true;
        this.toFire = this.ballCount;
        this.fireTimer = 0;
        this.nextLaunchX = null;
        this.balls = [];
    };
    BricksBreaker.prototype.onKey = function (code) {
        if (this.over) { if (match(code, KEY.ENTER) || match(code, KEY.SPACE)) this.restart(); return; }
        if (this.firing) return;
        if (match(code, KEY.LEFT)  || match(code, KEY.A)) this.aimAngle = Math.max(-Math.PI + 0.22, this.aimAngle - 0.08);
        if (match(code, KEY.RIGHT) || match(code, KEY.D)) this.aimAngle = Math.min(-0.22, this.aimAngle + 0.08);
        if (match(code, KEY.UP)    || match(code, KEY.W)) this.aimAngle = -Math.PI / 2;
        if (match(code, KEY.ENTER) || match(code, KEY.SPACE)) this.shoot();
    };
    BricksBreaker.prototype.onTap = function (x, y) {
        if (this.over) { this.restart(); return; }
        if (this.firing) return;
        var dx = x - this.launchX;
        var dy = y - this.launchY;
        if (dy > -25) dy = -25;
        var ang = Math.atan2(dy, dx);
        this.aimAngle = Math.max(-Math.PI + 0.22, Math.min(-0.22, ang));
        this.shoot();
    };
    BricksBreaker.prototype.update = function (dt) {
        if (this.over || !this.firing) return;
        if (this.toFire > 0) {
            this.fireTimer -= dt;
            if (this.fireTimer <= 0) {
                this.fireTimer = 85;
                this.toFire--;
                var spd = 0.48;
                this.balls.push({
                    x: this.launchX,
                    y: this.launchY,
                    vx: Math.cos(this.aimAngle) * spd,
                    vy: Math.sin(this.aimAngle) * spd,
                    r: 6
                });
            }
        }

        for (var i = this.balls.length - 1; i >= 0; i--) {
            var b = this.balls[i];
            b.x += b.vx * dt;
            b.y += b.vy * dt;

            if (b.x - b.r < this.ox) { b.x = this.ox + b.r; b.vx = Math.abs(b.vx); }
            if (b.x + b.r > this.ox + this.cols * this.cellW) { b.x = this.ox + this.cols * this.cellW - b.r; b.vx = -Math.abs(b.vx); }
            if (b.y - b.r < this.oy) { b.y = this.oy + b.r; b.vy = Math.abs(b.vy); }

            // столкновение с блоками
            for (var j = this.blocks.length - 1; j >= 0; j--) {
                var blk = this.blocks[j];
                var bx = this.ox + blk.col * this.cellW + 2;
                var by = this.oy + blk.row * this.cellH + 2;
                var bw = this.cellW - 4;
                var bh = this.cellH - 4;
                if (b.x + b.r > bx && b.x - b.r < bx + bw && b.y + b.r > by && b.y - b.r < by + bh) {
                    var penX = Math.min(Math.abs((b.x + b.r) - bx), Math.abs((bx + bw) - (b.x - b.r)));
                    var penY = Math.min(Math.abs((b.y + b.r) - by), Math.abs((by + bh) - (b.y - b.r)));
                    if (penX < penY) b.vx = -b.vx;
                    else b.vy = -b.vy;
                    blk.hp--;
                    this.score += 10;
                    if (blk.hp <= 0) this.blocks.splice(j, 1);
                    break;
                }
            }

            // столкновение с бонусом +1 шар
            for (var k = this.orbs.length - 1; k >= 0; k--) {
                var o = this.orbs[k];
                var oxp = this.ox + o.col * this.cellW + this.cellW / 2;
                var oyp = this.oy + o.row * this.cellH + this.cellH / 2;
                if (hypot2(b.x - oxp, b.y - oyp) < b.r + 11) {
                    this.ballCount++;
                    this.orbs.splice(k, 1);
                }
            }

            if (b.y >= this.launchY) {
                if (this.nextLaunchX === null) {
                    this.nextLaunchX = Math.max(this.ox + 20, Math.min(this.ox + this.cols * this.cellW - 20, b.x));
                }
                this.balls.splice(i, 1);
            }
        }

        if (this.toFire === 0 && this.balls.length === 0) {
            this.firing = false;
            if (this.nextLaunchX !== null) this.launchX = this.nextLaunchX;
            this.wave++;
            this.spawnWave();
        }
    };
    BricksBreaker.prototype.render = function () {
        this.clear();
        var ctx = this.ctx;
        ctx.strokeStyle = 'rgba(255,255,255,0.12)';
        ctx.lineWidth = 2;
        ctx.strokeRect(this.ox, this.oy, this.cols * this.cellW, this.rows * this.cellH);

        for (var i = 0; i < this.blocks.length; i++) {
            var blk = this.blocks[i];
            var bx = this.ox + blk.col * this.cellW + 3;
            var by = this.oy + blk.row * this.cellH + 3;
            var hue = (200 - Math.min(180, blk.hp * 12) + 360) % 360;
            ctx.fillStyle = 'hsl(' + hue + ', 75%, 50%)';
            ctx.fillRect(bx, by, this.cellW - 6, this.cellH - 6);
            this.text(String(blk.hp), bx + (this.cellW - 6) / 2, by + (this.cellH - 6) / 2 + 6, 17, '#fff', 'center');
        }

        for (var k = 0; k < this.orbs.length; k++) {
            var o = this.orbs[k];
            var oxp = this.ox + o.col * this.cellW + this.cellW / 2;
            var oyp = this.oy + o.row * this.cellH + this.cellH / 2;
            ctx.strokeStyle = '#7ee787';
            ctx.lineWidth = 2;
            ctx.beginPath(); ctx.arc(oxp, oyp, 11, 0, Math.PI * 2); ctx.stroke();
            ctx.fillStyle = '#7ee787';
            ctx.beginPath(); ctx.arc(oxp, oyp, 5, 0, Math.PI * 2); ctx.fill();
        }

        if (!this.firing && !this.over) {
            ctx.strokeStyle = 'rgba(126,231,135,0.55)';
            ctx.setLineDash([6, 6]);
            ctx.beginPath();
            ctx.moveTo(this.launchX, this.launchY);
            ctx.lineTo(this.launchX + Math.cos(this.aimAngle) * 140, this.launchY + Math.sin(this.aimAngle) * 140);
            ctx.stroke();
            ctx.setLineDash([]);
        }

        ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.arc(this.launchX, this.launchY, 7, 0, Math.PI * 2); ctx.fill();
        this.text('×' + this.ballCount, this.launchX, this.launchY + 20, 13, '#9ad1ff', 'center');

        for (var m = 0; m < this.balls.length; m++) {
            var b = this.balls[m];
            ctx.fillStyle = '#f5d142';
            ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fill();
        }

        this.text('Волна: ' + this.wave + '   Очки: ' + this.score + '   Рекорд: ' + this.best, 16, 26, 15, '#9ad1ff');
        if (this.over) this.overlay('Блоки дошли до низа!');
    };

    // 18. ТИР (с прицелом для пульта ТВ и тапом для сенсора)
    function Clicker() {
        BaseGame.call(this, 480, 480);
    }
    Clicker.prototype = Object.create(BaseGame.prototype);
    Clicker.prototype.constructor = Clicker;
    Clicker.prototype.init = function () {
        this.timer = 25000;
        this.target = null;
        this.spawnTimer = 0;
        this.aimX = this.w / 2;
        this.aimY = this.h / 2;
        this.step = 36;
        this.spawnTarget();
    };
    Clicker.prototype.spawnTarget = function () {
        this.target = {
            x: 60 + Math.random() * (this.w - 120),
            y: 70 + Math.random() * (this.h - 140),
            r: 34,
            ttl: 2600
        };
    };
    Clicker.prototype.fireAt = function (x, y) {
        if (!this.target) return;
        var d = hypot2(this.target.x - x, this.target.y - y);
        if (d <= this.target.r) {
            this.score += d <= this.target.r * 0.4 ? 20 : 10;
            this.syncBest();
            this.target = null;
            this.spawnTimer = 250;
        }
    };
    Clicker.prototype.onKey = function (code) {
        if (this.over) { if (match(code, KEY.ENTER) || match(code, KEY.SPACE)) this.restart(); return; }
        if (match(code, KEY.LEFT)  || match(code, KEY.A)) this.aimX = Math.max(20, this.aimX - this.step);
        if (match(code, KEY.RIGHT) || match(code, KEY.D)) this.aimX = Math.min(this.w - 20, this.aimX + this.step);
        if (match(code, KEY.UP)    || match(code, KEY.W)) this.aimY = Math.max(45, this.aimY - this.step);
        if (match(code, KEY.DOWN)  || match(code, KEY.S)) this.aimY = Math.min(this.h - 30, this.aimY + this.step);
        if (match(code, KEY.ENTER) || match(code, KEY.SPACE)) {
            this.fireAt(this.aimX, this.aimY);
        }
    };
    Clicker.prototype.onTap = function (x, y) {
        if (this.over) { this.restart(); return; }
        this.aimX = x;
        this.aimY = y;
        this.fireAt(x, y);
    };
    Clicker.prototype.update = function (dt) {
        if (this.over) return;
        this.timer -= dt;
        if (this.timer <= 0) { this.timer = 0; this.over = true; return; }
        if (this.target) {
            this.target.ttl -= dt;
            if (this.target.ttl <= 0) {
                this.target = null;
                this.spawnTimer = 200;
            }
        } else {
            this.spawnTimer -= dt;
            if (this.spawnTimer <= 0) this.spawnTarget();
        }
    };
    Clicker.prototype.render = function () {
        this.clear();
        var ctx = this.ctx;
        if (this.target) {
            ctx.fillStyle = '#e53e3e';
            ctx.beginPath(); ctx.arc(this.target.x, this.target.y, this.target.r, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#fff';
            ctx.beginPath(); ctx.arc(this.target.x, this.target.y, this.target.r * 0.65, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#f5d142';
            ctx.beginPath(); ctx.arc(this.target.x, this.target.y, this.target.r * 0.32, 0, Math.PI * 2); ctx.fill();
        }
        // Прицел
        ctx.strokeStyle = '#7ee787';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(this.aimX, this.aimY, 16, 0, Math.PI * 2);
        ctx.moveTo(this.aimX - 24, this.aimY); ctx.lineTo(this.aimX + 24, this.aimY);
        ctx.moveTo(this.aimX, this.aimY - 24); ctx.lineTo(this.aimX, this.aimY + 24);
        ctx.stroke();

        this.text('Очки: ' + this.score + '   Время: ' + Math.ceil(this.timer / 1000) + 'с   Рекорд: ' + this.best, 16, 24, 15, '#9ad1ff');
        this.text('Стрелки — прицел, OK / клик — выстрел', this.w / 2, this.h - 16, 14, '#aaa', 'center');
        if (this.over) this.overlay('Время вышло!');
    };

    // 19. STACK (башенка)
    function Stack() {
        BaseGame.call(this, 480, 560);
    }
    Stack.prototype = Object.create(BaseGame.prototype);
    Stack.prototype.constructor = Stack;
    Stack.prototype.init = function () {
        this.blocks = [{ x: 100, w: 280 }];
        this.current = { x: 100, w: 280, vx: 1.4 };
        this.perfect = 0;
    };
    Stack.prototype.dropBlock = function () {
        if (this.over) { this.restart(); return; }
        var top = this.blocks[this.blocks.length - 1];
        var left = Math.max(top.x, this.current.x);
        var right = Math.min(top.x + top.w, this.current.x + this.current.w);
        var w = right - left;
        if (w <= 0) { this.over = true; return; }
        var isPerfect = Math.abs(w - top.w) < 3;
        if (isPerfect) { left = top.x; w = top.w; }
        this.blocks.push({ x: left, w: w });
        this.score += 10 + (isPerfect ? 20 : 0);
        this.syncBest();
        if (this.blocks.length > 20) { this.score += 200; this.syncBest(); this.over = true; return; }
        this.current = { x: 40, w: w, vx: (Math.random() < 0.5 ? 1 : -1) * (1.4 + this.blocks.length * 0.05) };
    };
    Stack.prototype.onKey = function (code) {
        if (match(code, KEY.ENTER) || match(code, KEY.SPACE)) this.dropBlock();
    };
    Stack.prototype.onTap = function () {
        this.dropBlock();
    };
    Stack.prototype.update = function (dt) {
        if (this.over) return;
        this.current.x += this.current.vx * dt * 0.25;
        if (this.current.x < 20) { this.current.x = 20; this.current.vx = Math.abs(this.current.vx); }
        if (this.current.x + this.current.w > this.w - 20) { this.current.x = this.w - 20 - this.current.w; this.current.vx = -Math.abs(this.current.vx); }
    };
    Stack.prototype.render = function () {
        this.clear();
        var baseY = this.h - 40;
        var bh = 22;
        for (var i = 0; i < this.blocks.length; i++) {
            var b = this.blocks[i];
            this.ctx.fillStyle = 'hsl(' + ((i * 30) % 360) + ', 60%, 55%)';
            this.ctx.fillRect(b.x, baseY - i * bh, b.w, bh - 2);
        }
        if (!this.over) {
            this.ctx.fillStyle = 'hsl(' + ((this.blocks.length * 30) % 360) + ', 60%, 55%)';
            this.ctx.fillRect(this.current.x, baseY - this.blocks.length * bh, this.current.w, bh - 2);
        }
        this.text('Очки: ' + this.score + '   Рекорд: ' + this.best, 16, 22, 16, '#9ad1ff');
        if (this.over) this.overlay(this.blocks.length > 20 ? 'Башня построена!' : 'Игра окончена');
    };

    // 20. УГАДАЙ ЧИСЛО
    function GuessNumber() {
        BaseGame.call(this, 480, 480);
    }
    GuessNumber.prototype = Object.create(BaseGame.prototype);
    GuessNumber.prototype.constructor = GuessNumber;
    GuessNumber.prototype.init = function () {
        this.target = 1 + Math.floor(Math.random() * 100);
        this.current = 50;
        this.attempts = 0;
        this.hint = 'Загадано число от 1 до 100';
    };
    GuessNumber.prototype.checkGuess = function () {
        this.attempts++;
        if (this.current === this.target) {
            this.score = Math.max(10, 200 - this.attempts * 15);
            this.syncBest();
            this.hint = 'Угадал! Число: ' + this.target;
            this.over = true;
        } else if (this.current < this.target) {
            this.hint = 'Загаданное число БОЛЬШЕ ▲';
        } else {
            this.hint = 'Загаданное число МЕНЬШЕ ▼';
        }
    };
    GuessNumber.prototype.onKey = function (code) {
        if (this.over) { if (match(code, KEY.ENTER) || match(code, KEY.SPACE)) this.restart(); return; }
        if (match(code, KEY.LEFT)  || match(code, KEY.A)) this.current = Math.max(1, this.current - 1);
        if (match(code, KEY.RIGHT) || match(code, KEY.D)) this.current = Math.min(100, this.current + 1);
        if (match(code, KEY.UP)    || match(code, KEY.W)) this.current = Math.min(100, this.current + 10);
        if (match(code, KEY.DOWN)  || match(code, KEY.S)) this.current = Math.max(1, this.current - 10);
        if (match(code, KEY.ENTER) || match(code, KEY.SPACE)) this.checkGuess();
    };
    GuessNumber.prototype.onTap = function (x, y) {
        if (this.over) { this.restart(); return; }
        if (y >= 415 && y <= 460) {
            if (x >= 30 && x < 105) this.current = Math.max(1, this.current - 10);
            else if (x >= 115 && x < 185) this.current = Math.max(1, this.current - 1);
            else if (x >= 195 && x < 285) this.checkGuess();
            else if (x >= 295 && x < 365) this.current = Math.min(100, this.current + 1);
            else if (x >= 375 && x <= 450) this.current = Math.min(100, this.current + 10);
        }
    };
    GuessNumber.prototype.render = function () {
        this.clear();
        this.text('Очки: ' + this.score + '   Рекорд: ' + this.best, 16, 24, 16, '#9ad1ff');
        this.text('Ваше число:', this.w / 2, 115, 22, '#fff', 'center');
        this.text(String(this.current), this.w / 2, 245, 96, '#f5d142', 'center');
        this.text('Попыток: ' + this.attempts, this.w / 2, 305, 18, '#aaa', 'center');
        this.text(this.hint, this.w / 2, 360, 20, '#9ad1ff', 'center');

        var btns = [
            [30, 75, '-10'],
            [115, 70, '-1'],
            [195, 90, 'OK'],
            [295, 70, '+1'],
            [375, 75, '+10']
        ];
        for (var i = 0; i < btns.length; i++) {
            var b = btns[i];
            this.ctx.fillStyle = b[2] === 'OK' ? '#2b8a3e' : '#2c3e50';
            this.ctx.fillRect(b[0], 415, b[1], 42);
            this.text(b[2], b[0] + b[1] / 2, 442, 17, '#fff', 'center');
        }
        if (this.over) this.overlay('Победа!');
    };

    // =========================================================================
    // РЕЕСТР ИГР
    // =========================================================================
    var GAMES = [
        { id: 'tetris',    title: 'Тетрис',           C: Tetris },
        { id: 'g2048',     title: '2048',             C: Game2048 },
        { id: 'snake',     title: 'Змейка',           C: Snake },
        { id: 'arkanoid',  title: 'Арканоид',         C: Arkanoid },
        { id: 'pong',      title: 'Пинг-понг',        C: Pong },
        { id: 'flappy',    title: 'Flappy',           C: Flappy },
        { id: 'memory',    title: 'Найди пару',       C: Memory },
        { id: 'ttt',       title: 'Крестики-нолики',  C: TicTacToe },
        { id: 'simon',     title: 'Саймон',           C: Simon },
        { id: 'reaction',  title: 'Реакция',          C: Reaction },
        { id: 'whack',     title: 'Ударь крота',      C: Whack },
        { id: 'mines',     title: 'Сапёр',            C: Minesweeper },
        { id: 'invaders',  title: 'Космо-защита',     C: SpaceInvaders },
        { id: 'asteroids', title: 'Астероиды',        C: Asteroids },
        { id: 'sokoban',   title: 'Сокобан',          C: Sokoban },
        { id: 'pacman',    title: 'Пакман',           C: Pacman },
        { id: 'bricks2',   title: 'Разрушитель',      C: BricksBreaker },
        { id: 'clicker',   title: 'Тир',              C: Clicker },
        { id: 'stack',     title: 'Башня',            C: Stack },
        { id: 'guess',     title: 'Угадай число',     C: GuessNumber }
    ];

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

    // =========================================================================
    // СТИЛИ СПИСКА ИГР
    // =========================================================================
    function injectListStyles() {
        if (document.getElementById('games20-styles')) return;

        var style = document.createElement('style');
        style.id = 'games20-styles';
        style.textContent = [
            '.games20-list{display:flex;flex-direction:column;height:100%;width:100%;box-sizing:border-box;overflow:hidden}',
            '.games20-list__title{font-size:1.6em;font-weight:600;padding:1.2em 1.4em 0.2em;flex:none}',
            '.games20-list__hint{font-size:0.85em;opacity:0.5;padding:0 2.6em 1em;flex:none}',
            '.games20-scroll{flex:1;min-height:0;overflow-y:auto;overflow-x:hidden;padding:0 1em 1em;box-sizing:border-box}',
            '.games20-grid{display:flex;flex-wrap:wrap;padding:0;box-sizing:border-box}',
            '.games20-card{position:relative;width:calc(25% - 1em);margin:0.5em;padding:1em;box-sizing:border-box;',
            'border-radius:1em;background:rgba(255,255,255,0.06);border:0.12em solid transparent;',
            'display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;',
            'transition:transform 0.18s ease, background 0.18s ease, border-color 0.18s ease}',
            '.games20-card__icon{font-size:2.1em;line-height:1.1}',
            '.games20-card__name{margin-top:0.5em;font-size:0.95em;line-height:1.2}',
            '.games20-card__record{margin-top:0.35em;font-size:0.78em;color:#9ad1ff;min-height:1em}',
            '.games20-card.focus{transform:scale(1.06);background:rgba(255,255,255,0.14);border-color:#ffffff}',
            '.games20-card--record .games20-card__record::before{content:"\\2605  "}',
            '.games20-bar{display:flex;align-items:center;gap:0.8em;width:100%;padding:0.6em 1.2em;box-sizing:border-box;',
            '  font-size:0.85em;background:linear-gradient(to bottom,rgba(255,255,255,0.06),transparent)}',
            '.games20-bar__name{font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:40%}',
            '.games20-bar__score{font-variant-numeric:tabular-nums;color:#9ad1ff;font-weight:700;min-width:3em}',
            '.games20-bar__best{opacity:0.55;white-space:nowrap}',
            '.games20-bar__hint{margin-left:auto;opacity:0.4;white-space:nowrap;font-size:0.92em}',
            '.games20-bar--over .games20-bar__score{color:#ffb347}',
            '.games20-pause{position:absolute;left:0;top:0;right:0;bottom:0;display:none;align-items:center;justify-content:center;',
            '  background:rgba(4,8,12,0.72);backdrop-filter:blur(2px);z-index:5}',
            '.games20-pause--on{display:flex}',
            '.games20-pause__box{text-align:center;padding:1.6em 2.4em;border-radius:1em;background:rgba(255,255,255,0.08)}',
            '.games20-pause__title{font-size:1.8em;font-weight:600}',
            '.games20-pause__hint{margin-top:0.6em;font-size:0.85em;opacity:0.6}',
            '@media (max-width:900px){.games20-card{width:calc(33.33% - 1em)}.games20-bar__hint{display:none}}',
            '@media (max-width:600px){.games20-card{width:calc(50% - 1em)}.games20-card__icon{font-size:1.7em}}'
        ].join('');

        document.head.appendChild(style);
    }

    // =========================================================================
    // ЭКРАН СПИСКА ИГР
    // =========================================================================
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

    function GamesListComponent(object) {
        var _this = this;
        // Обычный прокручиваемый контейнер вместо Lampa.Scroll: у него
        // transform-скролл, который не двигался за фокусом пульта, а без
        // ограничения высоты нижний ряд просто уходил за край экрана.
        // Нативный overflow + scrollIntoView (как в магазине) работает
        // и на ТВ, и на телефоне.
        var scrollBox = document.createElement('div');
        var html = document.createElement('div');
        var grid = document.createElement('div');
        var cards = [];
        var recLabels = [];
        var nav = null;

        var ICONS = {
            snake: '🐍', tetris: '🧱', g2048: '🔢', memory: '🃏', mines: '💣',
            arkanoid: '🏓', invaders: '👾', sudoku: '✳️', sokoban: '📦', pacman: '🟡',
            life: '🧬', lights: '💡', simon: '🎵', tictactoe: '⭕', reaction: '⚡',
            bricks2: '🧨', clicker: '🎯', stack: '🏗️', guess: '🔮', pairs: '🀄'
        };

        function columns() {
            try {
                if (Lampa.Platform.screen('mobile')) return 2;
                if (Lampa.Platform.screen('tablet')) return 3;
            } catch (e) {}
            return 4;
        }

        function updateRecordsUi() {
            for (var i = 0; i < GAMES.length; i++) {
                if (!recLabels[i]) continue;
                var best = getGameRecord(GAMES[i].id);
                recLabels[i].textContent = best > 0 ? String(best) : '';
                recLabels[i].parentNode.classList.toggle('games20-card--record', best > 0);
            }
        }

        this.create = function () {
            html.className = 'games20-list';

            var title = document.createElement('div');
            title.className = 'games20-list__title';
            title.textContent = 'Игры';
            html.appendChild(title);

            var hint = document.createElement('div');
            hint.className = 'games20-list__hint';
            hint.textContent = 'OK — играть · ← меню · Назад — выход';
            html.appendChild(hint);

            grid.className = 'games20-grid';
            scrollBox.className = 'games20-scroll';
            scrollBox.appendChild(grid);
            html.appendChild(scrollBox);

            GAMES.forEach(function (g) {
                var el = document.createElement('div');
                el.className = 'selector games20-card';

                var icon = document.createElement('div');
                icon.className = 'games20-card__icon';
                icon.textContent = ICONS[g.id] || '🎮';

                var nameEl = document.createElement('div');
                nameEl.className = 'games20-card__name';
                nameEl.textContent = g.title;

                var recEl = document.createElement('div');
                recEl.className = 'games20-card__record';
                var best = getGameRecord(g.id);
                recEl.textContent = best > 0 ? String(best) : '';

                el.appendChild(icon);
                el.appendChild(nameEl);
                el.appendChild(recEl);

                el.addEventListener('hover:focus', function () {
                    try { el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
                    catch (e) { try { el.scrollIntoView(false); } catch (e2) {} }
                });
                el.addEventListener('hover:enter', function () {
                    Lampa.Activity.push({
                        url: '',
                        title: g.title,
                        component: 'games20_play',
                        game_id: g.id
                    });
                });

                cards.push(el);
                recLabels.push(recEl);
                grid.appendChild(el);
            });

            _this.activity.loader(false);
            _this.activity.toggle();
        };

        this.start = function () {
            updateRecordsUi();

            if (!nav) {
                nav = new ScreenNav({
                    container: grid,
                    items: cards,
                    cols: columns(),
                    wrap: false,
                    onEnter: function (el) { el.click(); },
                    onBack: function () { Lampa.Activity.backward(); },
                    onLeftEdge: function () { Lampa.Controller.toggle('menu'); },
                    onRightEdge: null
                });
            } else {
                nav.cols = columns();
            }

            nav.focus(nav.index < 0 ? 0 : nav.index, true);
            nav.attach('games20_list');
        };

        this.pause = function () {};
        this.stop = function () {};
        this.render = function (js) { return js ? html : $(html); };
        this.destroy = function () {
            if (nav) { nav.detach(); nav = null; }
            html.remove();
        };
    }

    // =========================================================================
    // ЭКРАН ИГРЫ + HUD + УПРАВЛЕНИЕ
    // =========================================================================
    function GamePlayComponent(object) {
        var game = null;
        var root = document.createElement('div');
        root.style.cssText = 'display:flex;flex-direction:column;align-items:center;height:100%;width:100%;background:#0b0f14;overflow:hidden;position:relative;';
        var stage = document.createElement('div');
        stage.style.cssText = 'flex:1;display:flex;align-items:center;justify-content:center;width:100%;padding:1em;overflow:hidden;box-sizing:border-box;';
        root.appendChild(stage);

        var pad = null;
        var detachKey = null;
        var bar = null;
        var barScore = null;
        var barBest = null;
        var pauseLayer = null;
        var statsTimer = null;
        var paused = false;
        var recordShown = false;
        var startBest = 0;

        function findGame() {
            var def = findIn(GAMES, function (g) { return g.id == object.game_id; });
            return def ? def : GAMES[0];
        }

        function buildBar() {
            bar = document.createElement('div');
            bar.className = 'games20-bar';

            var nameEl = document.createElement('div');
            nameEl.className = 'games20-bar__name';
            nameEl.textContent = object.title || 'Игра';

            barScore = document.createElement('div');
            barScore.className = 'games20-bar__score';
            barScore.textContent = '0';

            barBest = document.createElement('div');
            barBest.className = 'games20-bar__best';
            barBest.textContent = startBest > 0 ? 'рекорд ' + startBest : '';

            var hint = document.createElement('div');
            hint.className = 'games20-bar__hint';
            hint.textContent = 'OK — действие · удерживайте OK — пауза';

            bar.appendChild(nameEl);
            bar.appendChild(barScore);
            bar.appendChild(barBest);
            bar.appendChild(hint);
            root.appendChild(bar);
        }

        function tickStats() {
            if (statsTimer) clearInterval(statsTimer);

            statsTimer = setInterval(function () {
                if (!game) return;

                var score = Math.floor(game.score || 0);
                barScore.textContent = String(score);
                barBest.textContent = game.best > 0 ? 'рекорд ' + Math.floor(game.best) : '';

                if (!recordShown && game.best > startBest && game.best > 0) {
                    recordShown = true;
                    try { Lampa.Noty.show('Новый рекорд: ' + Math.floor(game.best)); } catch (e) {}
                }

                bar.classList.toggle('games20-bar--over', !!game.over);
            }, 250);
        }

        function showPause(on) {
            paused = !!on;

            if (!pauseLayer) {
                pauseLayer = document.createElement('div');
                pauseLayer.className = 'games20-pause';
                pauseLayer.innerHTML = '<div class="games20-pause__box">'
                    + '<div class="games20-pause__title">Пауза</div>'
                    + '<div class="games20-pause__hint">OK — продолжить · Назад — выход</div>'
                    + '</div>';
                root.appendChild(pauseLayer);
            }

            pauseLayer.classList.toggle('games20-pause--on', paused);
            if (game) game.paused = paused;
        }

        function openPauseMenu() {
            logDebug('Открыто меню паузы', { game: game && game.gameId, score: game && Math.floor(game.score || 0) });
            showPause(true);

            try {
                var items = [
                    { title: '▶ Продолжить', action: 'resume' },
                    { title: '⟲ Начать заново', action: 'restart' },
                    { title: '⭐ Лучший результат: ' + Math.floor(game.best || 0), action: 'none' },
                    { title: '✖ Выйти из игры', action: 'exit' }
                ];

                Lampa.Select.show({
                    title: 'Пауза',
                    items: items,
                    onSelect: function (item) {
                        if (item.action === 'resume') { logDebug('Пауза: продолжить'); showPause(false); try { Lampa.Controller.toggle('content'); } catch (e) {} }
                        if (item.action === 'restart') { logInfo('Игра перезапущена', { game: game && game.gameId }); restartGame(); try { Lampa.Controller.toggle('content'); } catch (e) {} }
                        if (item.action === 'exit') { logInfo('Выход из игры', { game: game && game.gameId, score: game && Math.floor(game.score || 0) }); try { Lampa.Controller.toggle('content'); } catch (e) {} Lampa.Activity.backward(); }
                        if (item.action === 'none') { try { Lampa.Controller.toggle('content'); } catch (e) {} }
                    },
                    onBack: function () {
                        showPause(false);
                        try { Lampa.Controller.toggle('content'); } catch (e) {}
                    }
                });
            } catch (e) {
                showPause(false);
            }
        }

        function restartGame() {
            if (!game) return;
            showPause(false);
            recordShown = false;
            game.restart();
        }

        function buildTouchpad() {
            pad = document.createElement('div');
            pad.className = 'game20-pad';
            pad.style.cssText = 'display:grid;grid-template-columns:repeat(3,1fr);grid-template-rows:repeat(3,1fr);gap:0.4em;width:70vw;max-width:300px;margin:0 auto 1em;user-select:none;touch-action:none;';
            var defs = [
                ['', '▲', ''],
                ['◀', 'OK', '▶'],
                ['', '▼', '']
            ];
            defs.forEach(function (row) {
                row.forEach(function (label) {
                    var b = document.createElement('div');
                    b.className = 'selector';
                    b.style.cssText = 'display:flex;align-items:center;justify-content:center;font-size:1.4em;padding:0.7em;border-radius:0.6em;background:rgba(255,255,255,0.08);';
                    b.textContent = label;
                    if (label) {
                        var lastPadTouch = 0;
                        var triggerBtn = function () {
                            if (label === '▲') game && game.onKey(KEY.UP[0]);
                            else if (label === '▼') game && game.onKey(KEY.DOWN[0]);
                            else if (label === '◀') game && game.onKey(KEY.LEFT[0]);
                            else if (label === '▶') game && game.onKey(KEY.RIGHT[0]);
                            else if (label === 'OK') game && game.onKey(KEY.ENTER[0]);
                        };
                        b.addEventListener('click', function () {
                            if (Date.now() - lastPadTouch < 450) return;
                            triggerBtn();
                        });
                        b.addEventListener('touchstart', function (e) {
                            lastPadTouch = Date.now();
                            if (e && e.preventDefault) e.preventDefault();
                            triggerBtn();
                        });
                    }
                    pad.appendChild(b);
                });
            });
            root.appendChild(pad);
        }

        function setupGestures() {
            var start = null;
            var lastTouchEnd = 0;
            var canvas = game.canvas;

            function toCanvasCoords(clientX, clientY) {
                var rect = canvas.getBoundingClientRect();
                var w = rect.width || canvas.width;
                var h = rect.height || canvas.height;
                return {
                    x: (clientX - rect.left) * canvas.width / w,
                    y: (clientY - rect.top)  * canvas.height / h
                };
            }

            function begin(x, y) { start = { x: x, y: y, t: Date.now() }; }
            function end(x, y) {
                if (!start) return;
                var dx = x - start.x, dy = y - start.y;
                var dist = hypot2(dx, dy);
                start = null;
                if (dist < 30) {
                    var pt = toCanvasCoords(x, y);
                    game && game.onTap(pt.x, pt.y);
                    return;
                }
                var dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
                game && game.onSwipe(dir);
            }

            canvas.addEventListener('touchstart', function (e) {
                var t = e.touches[0];
                if (t) begin(t.clientX, t.clientY);
            });
            canvas.addEventListener('touchend', function (e) {
                lastTouchEnd = Date.now();
                var t = e.changedTouches[0];
                if (t) end(t.clientX, t.clientY);
            });
            canvas.addEventListener('click', function (e) {
                if (Date.now() - lastTouchEnd < 450) return;
                var pt = toCanvasCoords(e.clientX, e.clientY);
                game && game.onTap(pt.x, pt.y);
            });
        }

        function resizeCanvas() {
            if (!game) return;
            var maxW = Math.max(200, stage.clientWidth - 20);
            var maxH = Math.max(200, stage.clientHeight - 20);
            var scale = Math.min(maxW / game.w, maxH / game.h, 1.5);
            game.canvas.style.width = Math.floor(game.w * scale) + 'px';
            game.canvas.style.height = Math.floor(game.h * scale) + 'px';
        }

        this.create = function () {
            var def = findGame();
            logInfo('Игра запущена', { game: def.id, title: def.title, best: getGameRecord(def.id) });
            var GameClass = def.C;
            game = new GameClass();
            game.gameId = def.id;
            game.best = getGameRecord(def.id);
            game._savedBest = game.best;
            object.title = def.title;
            startBest = game.best;
            buildBar();
            game.mount(stage);
            game.init();
            game.startLoop();
            logDebug('Игровой цикл запущен', { game: def.id, best: game.best });
            buildTouchpad();
            setupGestures();
            resizeCanvas();
            tickStats();
            this.activity.loader(false);
            this.activity.toggle();
            var padEnabled = true;
            try {
                padEnabled = readFlag('games20_touchpad', true);
            } catch (e) {}

            if (!padEnabled || !(Lampa.Platform && Lampa.Platform.screen && Lampa.Platform.screen('mobile'))) {
                pad.style.display = 'none';
            }
        };

        this.start = function () {
            Lampa.Controller.add('content', {
                invisible: true,
                toggle: function () { Lampa.Controller.clear(); },
                enter: function () {
                    if (paused) { showPause(false); return; }
                    game && game.onKey(KEY.ENTER[0]);
                },
                long:  function () {
                    if (!game) return;

                    // у некоторых игр долгое OK — игровое действие (флаг в сапёре, сброс тетрамино)
                    if (game.onLongEnter && game.onLongEnter !== BaseGame.prototype.onLongEnter) {
                        game.onLongEnter();
                        return;
                    }

                    openPauseMenu();
                },
                up:    function () { game && game.onKey(KEY.UP[0]); },
                down:  function () { game && game.onKey(KEY.DOWN[0]); },
                left:  function () { game && game.onKey(KEY.LEFT[0]); },
                right: function () { game && game.onKey(KEY.RIGHT[0]); },
                back:  function () {
                    if (paused) { showPause(false); return; }
                    Lampa.Activity.backward();
                }
            });
            Lampa.Controller.toggle('content');
            // Обрабатываем только доп. клавиши клавиатуры (Пробел / WASD / F),
            // так как стрелки, OK и Back уже маршрутизируются через Lampa.Controller без дублей.
            detachKey = function (e) {
                if (!game) return;
                var c = e.code;
                if (match(c, KEY.SPACE) || match(c, KEY.W) || match(c, KEY.A) || match(c, KEY.S) || match(c, KEY.D) || match(c, KEY.FLAG)) {
                    if (e.event && e.event.preventDefault) e.event.preventDefault();
                    game.onKey(c);
                }
            };
            if (Lampa.Keypad && Lampa.Keypad.listener) {
                Lampa.Keypad.listener.follow('keydown', detachKey);
            }
            setTimeout(resizeCanvas, 50);
        };

        this.pause = function () {};
        this.stop = function () {};
        this.resize = function () { resizeCanvas(); };
        this.render = function (js) { return js ? root : $(root); };
        this.destroy = function () {
            if (game) logInfo('Игра закрыта', { game: game.gameId, score: Math.floor(game.score || 0), best: game.best });
            if (detachKey && Lampa.Keypad && Lampa.Keypad.listener) {
                Lampa.Keypad.listener.remove('keydown', detachKey);
            }
            if (statsTimer) { clearInterval(statsTimer); statsTimer = null; }
            if (game) game.stopLoop();
            game = null;
            if (root.parentNode) root.parentNode.removeChild(root);
        };
    }

    // =========================================================================
    // РЕГИСТРАЦИЯ В LAMPA
    // =========================================================================
    var ICON_MENU =
        '<svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor">' +
        '<path d="M7 6h10a5 5 0 0 1 0 10h-1.5l-1.5-2h-4l-1.5 2H7a5 5 0 0 1 0-10zm1.5 3a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zm7 0a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z"/>' +
        '</svg>';

    var menuAdded = false;
    function openGamesList() {
        logInfo('Открыт список игр', { games: GAMES.length });
        Lampa.Activity.push({
            url: '',
            title: 'Игры',
            component: 'games20_list'
        });
    }

    function tryAddMenuItem() {
        if (menuAdded) return true;
        if (Lampa.Menu && typeof Lampa.Menu.addButton === 'function') {
            if (typeof $ !== 'undefined' && !$('.menu').length) return false;
            var btn = Lampa.Menu.addButton(ICON_MENU, 'Игры', openGamesList);
            if (btn && btn.attr) btn.attr('data-action', 'games20');
            menuAdded = true;
            logDebug('Раздел «Игры» добавлен в главное меню');
            return true;
        }
        return false;
    }

    function registerGameSettings() {
        if (!Lampa.SettingsApi || typeof Lampa.SettingsApi.addComponent !== 'function') return;

        Lampa.SettingsApi.addComponent({
            component: 'games20',
            name: 'Игры',
            icon: '<svg width="39" height="39" viewBox="0 0 39 39" fill="none" xmlns="http://www.w3.org/2000/svg">'
                + '<rect x="3" y="11" width="33" height="18" rx="9" stroke="white" stroke-width="3"/>'
                + '<circle cx="13" cy="20" r="2.6" fill="white"/><circle cx="26" cy="20" r="2.6" fill="white"/>'
                + '</svg>',
            after: 'interface'
        });

        Lampa.SettingsApi.addParam({
            component: 'games20',
            param: { name: 'games20_open', type: 'button' },
            field: { name: 'Открыть список игр', description: '20 игр: от Тетриса до Сапёра' },
            onChange: function () { logInfo('Открытие игр из настроек'); openGamesList(); }
        });

        Lampa.SettingsApi.addParam({
            component: 'games20',
            param: { name: 'games20_touchpad', type: 'trigger', 'default': true },
            field: {
                name: 'Экранные кнопки',
                description: 'Крестовина на экране — для телефона и планшета'
            }
        });

        Lampa.SettingsApi.addParam({
            component: 'games20',
            param: { name: 'games20_reset_records', type: 'button' },
            field: { name: 'Сбросить рекорды', description: 'Лучшие результаты будут удалены' },
            onChange: function () {
                logWarn('Сброс всех рекордов игр');
                try {
                    if (Lampa.Storage) Lampa.Storage.set(RECORDS_STORAGE_KEY, {}, true);
                    else localStorage.removeItem(RECORDS_STORAGE_KEY);
                } catch (e) {
                    logError('Не удалось сбросить рекорды', { error: e.message });
                }
                try { Lampa.Noty.show('Рекорды сброшены'); } catch (e2) {}
            }
        });
    }

    function startPlugin() {
        if (Lampa.Manifest) {
            Lampa.Manifest.plugins = {
                type: 'other',
                version: PLUGIN_VERSION,
                name: 'Games20',
                description: '20 аркадных мини-игр для Lampa с сохранением рекордов и управлением с пульта'
            };
        }

        injectListStyles();
        registerGameSettings();

        Lampa.Component.add('games20_list', GamesListComponent);
        Lampa.Component.add('games20_play', GamePlayComponent);

        if (!tryAddMenuItem()) {
            var attempts = 0;
            var timer = setInterval(function () {
                if (tryAddMenuItem()) {
                    clearInterval(timer);
                    return;
                }
                if (++attempts >= 40) {
                    clearInterval(timer);
                    logWarn('Не удалось добавить «Игры» в главное меню');
                }
            }, 300);
        }

        logInfo('Плагин запущен', { version: PLUGIN_VERSION, games: GAMES.length, records: Object.keys(readRecordsMap()).length });
    }

    function waitForLampa() {
        if (window.Lampa && Lampa.Component && Lampa.Listener) {
            if (window.appready) {
                startPlugin();
            } else {
                Lampa.Listener.follow('app', function (e) {
                    if (e.type === 'ready') startPlugin();
                });
            }
        } else {
            setTimeout(waitForLampa, 200);
        }
    }

    waitForLampa();
})();