/**
 * IPTV для Lampa (v1.1.2)
 *
 * • Без встроенных каналов: по умолчанию один плейлист Dimonovich FREE TV, остальные добавляются ссылкой.
 * • Проверка каналов: мёртвые (HTTP 4xx/5xx) сразу скрываются, с защитой от ложных срабатываний.
 * • Дубли: каналы с одинаковым названием внутри категории склеиваются в один,
 *   справа от названия — число источников (ТНТ ⁷), долгое нажатие OK — выбор источника.
 * • Программа передач: несколько источников XMLTV (в том числе .xml.gz) и OTT-EPG (Xtream Codes),
 *   подбор программы по tvg-id и по названию канала, кнопка «Обновить EPG»,
 *   загрузка напрямую и через CORS-прокси с автоподбором + проверка «Проверить EPG»,
 *   свой прокси в настройках и запасное чтение ответа там, где нет arraybuffer.
 * • Архив: поддержка catchup (append/default/shift/flussonic/xc) + выбор передачи.
 * • Внешний вид: размер карточек, логотипы, программа, цвет, свои CSS — простыми словами в настройках.
 */
(function () {
    'use strict';

    if (window.__lampa_iptv_plugin__) return;
    window.__lampa_iptv_plugin__ = true;

    var PLUGIN_VERSION = '1.1.2';

    /* ── Журнал: пишем и в консоль, и в общий буфер window.LAMPA_LOGS,
     * чтобы DevLog мог показывать записи только этого плагина ── */
    var LOG_PLUGIN = 'IPTV';
    var LOG_PREFIX = '[IPTV]';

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

    var SCREEN = 'iptv_list';
    var STYLE_ID = 'lampa-iptv-styles';
    var USER_CSS_ID = 'lampa-iptv-user-css';

    var K = {
        playlists: 'iptv_playlists',
        sources: 'iptv_sources',
        checkCache: 'iptv_check_cache',
        epgList: 'iptv_epg_list',
        epgMeta: 'iptv_epg_meta',
        epgProxy: 'iptv_epg_proxy_memo',
        epgProxyCustom: 'iptv_epg_proxy_custom',
        epgUrl: 'iptv_epg_url',       // старый одиночный адрес EPG — переносим в список
        dead: 'iptv_dead',
        phone: 'iptv_phone_url',
        ott: 'iptv_ott',
        view: 'iptv_view'
    };

    // =========================================================================
    // ПЛЕЙЛИСТЫ И EPG ПО УМОЛЧАНИЮ
    // Встроенных каналов больше нет: при первом запуске добавляется один плейлист
    // и один источник программы. Всё остальное пользователь добавляет сам.
    // =========================================================================
    var DEFAULT_PLAYLISTS = [
        {
            id: 'd_dimonovich',
            name: 'Dimonovich FREE TV',
            url: 'https://raw.githubusercontent.com/Dimonovich/TV/refs/heads/Dimonovich/FREE/TV'
        }
    ];

    var DEFAULT_EPG = [
        { id: 'e_epgone', name: 'epg.one', url: 'https://epg.one/epg.xml.gz' }
    ];

    // =========================================================================
    // МЕЛОЧИ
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
        return def;
    }

    function field(name, def) {
        try {
            if (window.Lampa && Lampa.Storage && typeof Lampa.Storage.field === 'function') {
                var v = Lampa.Storage.field(name);
                if (typeof v !== 'undefined' && v !== null) return v;
            }
        } catch (e) {}
        return def;
    }

    function save(name, value, sync) {
        try {
            if (window.Lampa && Lampa.Storage && typeof Lampa.Storage.set === 'function') {
                Lampa.Storage.set(name, value, sync === true);
                return;
            }
        } catch (e) {}
        try { localStorage.setItem(name, JSON.stringify(value)); } catch (e2) {}
    }

    function noty(text, time) {
        try { Lampa.Noty.show(text); } catch (e) {
            logDebug('Уведомление без Noty: ' + text);
        }
        return time;
    }

    // в журнал попадает только хост — логины/пароли из ссылок не пишем
    function safeHost(u) {
        var m = /^[a-z]+:\/\/([^\/?#]+)/i.exec(String(u || ''));
        return m ? m[1] : String(u || '').slice(0, 24);
    }

    function esc(s) {
        return String(s === null || typeof s === 'undefined' ? '' : s)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    function pad2(n) { return (n < 10 ? '0' : '') + n; }

    function fmtTime(ts) {
        var d = new Date(ts * 1000);
        return pad2(d.getHours()) + ':' + pad2(d.getMinutes());
    }

    function nowSec() { return Math.floor(Date.now() / 1000); }

    // =========================================================================
    // HTTP (с точкой подмены для тестов/офлайна)
    // =========================================================================
    // В ответе приходит 4-й аргумент — байты (для .xml.gz). Обычные вызовы его игнорируют.
    /**
     * Бинарный режим.
     *
     * Не все телевизоры умеют responseType = 'arraybuffer': запрос падает с
     * ошибкой сети, хотя тот же адрес обычным текстом читается. Поэтому при
     * отказе тот же ответ перечитывается «по байту на символ»
     * (overrideMimeType 'text/plain; charset=x-user-defined') — так gzip
     * распаковывается и на старых прошивках. Рабочий режим запоминается,
     * чтобы не делать двойной запрос каждый раз.
     */
    var binaryMode = 'unknown'; // 'unknown' | 'arraybuffer' | 'text'

    function httpGet(url, opts, cb) {
        opts = opts || {};

        if (typeof window.__iptv_loader__ === 'function') {
            var once = function (err, status, text, bytes) {
                if (once.done) return;
                once.done = true;
                try { cb(err, status, text, bytes); } catch (e) {
                    logError('Ошибка в обработчике ответа', { url: safeHost(url), error: e.message });
                }
            };

            try { return window.__iptv_loader__(url, opts, once); } catch (e) { once(e, 0, ''); return null; }
        }

        var binary = !!opts.binary || opts.responseType === 'arraybuffer';

        if (!binary) {
            return request(url, opts, opts.responseType ? 'typed' : 'text', cb);
        }

        if (binaryMode === 'text') {
            return request(url, opts, 'raw', function (err, status, text, bytes) {
                if (!err && status < 400 && bytes && bytes.length) return cb(err, status, text, bytes);
                request(url, opts, 'buffer', cb);
            });
        }

        request(url, opts, 'buffer', function (err, status, text, bytes) {
            if (!err && status < 400 && bytes && bytes.length) {
                binaryMode = 'arraybuffer';
                return cb(null, status, text, bytes);
            }

            // сервер ответил (пусть и ошибкой) — режим чтения тут ни при чём
            if (!err && status >= 400) return cb(null, status, text, bytes);

            request(url, opts, 'raw', function (err2, status2, text2, bytes2) {
                if (!err2 && status2 < 400 && bytes2 && bytes2.length && binaryMode !== 'text') {
                    binaryMode = 'text';
                    logInfo('EPG: arraybuffer на устройстве не работает — читаем ответы построчно');
                }
                cb(err2, status2, text2, bytes2);
            });
        });
    }

    // mode: 'text' — обычная строка, 'typed' — свой responseType,
    //       'buffer' — arraybuffer, 'raw' — байты в строке (x-user-defined)
    function request(url, opts, mode, cb) {
        var xhr = new XMLHttpRequest();
        var finished = false;

        function done(err, status, text, bytes) {
            if (finished) return;
            finished = true;
            try { cb(err, status, text, bytes); } catch (e) {
                logError('Ошибка в обработчике ответа', { url: safeHost(url), error: e.message });
            }
        }

        try {
            xhr.open(opts.method || 'GET', url, true);
            if (opts.timeout) xhr.timeout = opts.timeout;

            if (mode === 'buffer') {
                try { xhr.responseType = 'arraybuffer'; } catch (e) { mode = 'raw'; }
            }

            if (mode === 'raw') {
                try { xhr.overrideMimeType('text/plain; charset=x-user-defined'); } catch (e2) {}
            }

            if (mode === 'typed') {
                try { xhr.responseType = opts.responseType; } catch (e3) {}
            }

            if (opts.range) xhr.setRequestHeader('Range', opts.range);

            if (opts.headers) {
                for (var h in opts.headers) {
                    if (Object.prototype.hasOwnProperty.call(opts.headers, h)) {
                        try { xhr.setRequestHeader(h, opts.headers[h]); } catch (e4) {}
                    }
                }
            }
        } catch (e5) {
            return cb(e5, 0, '');
        }

        if (typeof opts.onProgress === 'function') {
            xhr.onprogress = function (ev) {
                try {
                    opts.onProgress(ev && ev.loaded ? ev.loaded : 0, ev && ev.total ? ev.total : 0);
                } catch (e) {}
            };
        }

        xhr.onload = function () {
            var status = 0;
            var text = '';
            var bytes = null;

            try { status = xhr.status; } catch (e) {}

            if (mode === 'buffer' || mode === 'raw') {
                bytes = responseBytes(xhr);
                if (bytes && !bytes.length) bytes = null;
            } else {
                try { text = xhr.responseText || ''; } catch (e2) {}
            }

            if (!bytes && !text) { try { text = xhr.responseText || ''; } catch (e3) {} }

            done(null, status, text, bytes);
        };
        xhr.onerror = function () { done(new Error('network'), 0, ''); };
        xhr.ontimeout = function () { done(new Error('timeout'), 0, ''); };
        xhr.onabort = function () { done(new Error('abort'), 0, ''); };

        try { xhr.send(); } catch (e6) { done(e6, 0, ''); }

        return xhr;
    }

    // Байты из ответа: ArrayBuffer или строка «по байту на символ»
    function responseBytes(xhr) {
        var raw = null;

        try { raw = xhr.response; } catch (e) {}

        if (raw && typeof raw !== 'string') {
            if (typeof raw.byteLength === 'number' && raw.byteLength) return new Uint8Array(raw);
            if (typeof raw.length === 'number' && raw.length) {
                try { return new Uint8Array(raw); } catch (e2) {}
            }
            return null;
        }

        var text = typeof raw === 'string' ? raw : '';
        if (!text) { try { text = xhr.responseText || ''; } catch (e3) {} }
        if (!text) return null;

        var out = new Uint8Array(text.length);
        for (var i = 0; i < text.length; i++) out[i] = text.charCodeAt(i) & 0xff;
        return out;
    }

    // =========================================================================
    // GZIP (.xml.gz) + UTF-8
    // EPG часто лежит в сжатом виде, а на Smart TV нет pako — распаковываем сами.
    // Потоково: наружу уходят куски текста, поэтому 100-МБ XML не держится в памяти целиком.
    // =========================================================================
    var LBASE = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258];
    var LEXT = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
    var DBASE = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
    var DEXT = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
    var CLORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];

    function BitReader(src, pos) {
        this.src = src;
        this.pos = pos || 0;
        this.buf = 0;
        this.cnt = 0;
    }

    BitReader.prototype.need = function (n) {
        while (this.cnt < n) {
            var b = this.pos < this.src.length ? this.src[this.pos++] : 0;
            this.buf |= b << this.cnt;
            this.cnt += 8;
        }
    };

    BitReader.prototype.bits = function (n) {
        if (!n) return 0;
        this.need(n);
        var v = this.buf & ((1 << n) - 1);
        this.buf >>>= n;
        this.cnt -= n;
        return v;
    };

    BitReader.prototype.align = function () {
        var pad = this.cnt % 8;
        if (pad) this.bits(pad);
    };

    // Выходной буфер. В потоковом режиме отдаёт наружу только новые байты,
    // а последние 32 КБ держит как историю для обратных ссылок LZ77.
    function StreamOut(onFlush, threshold) {
        this.threshold = threshold || (256 * 1024);
        this.buf = new Uint8Array(this.threshold * 2);
        this.len = 0;
        this.emitted = 0;
        this.onFlush = onFlush || null;
    }

    StreamOut.prototype.ensure = function (n) {
        if (this.len + n <= this.buf.length) return;
        var size = this.buf.length;
        while (size < this.len + n) size *= 2;
        var next = new Uint8Array(size);
        next.set(this.buf.subarray(0, this.len));
        this.buf = next;
    };

    StreamOut.prototype.moveTail = function (keep) {
        var from = this.len - keep;
        for (var i = 0; i < keep; i++) this.buf[i] = this.buf[from + i];
    };

    StreamOut.prototype.flush = function () {
        if (!this.onFlush) return;

        if (this.len > this.emitted) this.onFlush(this.buf.subarray(this.emitted, this.len));

        if (this.len > 32768) {
            if (this.buf.copyWithin) this.buf.copyWithin(0, this.len - 32768, this.len);
            else this.moveTail(32768);
            this.len = 32768;
        }

        this.emitted = this.len;
    };

    StreamOut.prototype.byte = function (b) {
        this.ensure(1);
        this.buf[this.len++] = b & 0xff;
        if (this.onFlush && this.len >= this.threshold) this.flush();
    };

    StreamOut.prototype.back = function (dist, count) {
        if (!dist || dist > this.len) throw new Error('inflate: плохая дистанция');
        this.ensure(count);
        var from = this.len - dist;
        for (var i = 0; i < count; i++) this.buf[this.len++] = this.buf[from + i];
        if (this.onFlush && this.len >= this.threshold) this.flush();
    };

    StreamOut.prototype.result = function () {
        return this.buf.subarray(0, this.len);
    };

    function reverseBits(code, len) {
        var out = 0;
        for (var i = 0; i < len; i++) {
            out = (out << 1) | (code & 1);
            code >>>= 1;
        }
        return out;
    }

    // Канонические коды → таблица быстрого декодирования (биты читаются LSB-first)
    function buildHuff(lengths, maxbits, from, count) {
        var i;
        var counts = new Array(maxbits + 2);
        for (i = 0; i <= maxbits + 1; i++) counts[i] = 0;
        for (i = 0; i < count; i++) {
            var l = lengths[from + i] || 0;
            if (l > maxbits) throw new Error('inflate: длинный код');
            if (l) counts[l]++;
        }

        var next = new Array(maxbits + 2);
        var code = 0;
        counts[0] = 0;
        for (var b = 1; b <= maxbits; b++) {
            code = (code + counts[b - 1]) << 1;
            next[b] = code;
        }

        var size = 1 << maxbits;
        var table = new Int32Array(size);

        for (i = 0; i < count; i++) {
            var len = lengths[from + i] || 0;
            if (!len) continue;
            var rev = reverseBits(next[len]++, len);
            var entry = (i << 5) | len;
            for (var k = rev; k < size; k += 1 << len) table[k] = entry;
        }

        return { table: table, bits: maxbits };
    }

    function maxLength(lengths, from, count) {
        var m = 0;
        for (var i = 0; i < count; i++) if ((lengths[from + i] || 0) > m) m = lengths[from + i];
        return m;
    }

    function decodeSym(br, huff) {
        br.need(huff.bits);
        var entry = huff.table[br.buf & ((1 << huff.bits) - 1)];
        var len = entry & 31;
        if (!len) throw new Error('inflate: неверный код');
        br.buf >>>= len;
        br.cnt -= len;
        return entry >> 5;
    }

    var FIXED_LIT = null;
    var FIXED_DIST = null;

    function fixedHuff() {
        if (FIXED_LIT) return;
        var lit = new Array(288);
        var i;
        for (i = 0; i < 144; i++) lit[i] = 8;
        for (i = 144; i < 256; i++) lit[i] = 9;
        for (i = 256; i < 280; i++) lit[i] = 7;
        for (i = 280; i < 288; i++) lit[i] = 8;
        FIXED_LIT = buildHuff(lit, 9, 0, 288);

        var dist = new Array(30);
        for (i = 0; i < 30; i++) dist[i] = 5;
        FIXED_DIST = buildHuff(dist, 5, 0, 30);
    }

    function inflateRaw(src, start, onFlush) {
        fixedHuff();

        var br = new BitReader(src, start || 0);
        var out = new StreamOut(onFlush, 256 * 1024);
        var last = 0;

        while (!last) {
            last = br.bits(1);
            var type = br.bits(2);

            if (type === 0) {
                br.align();
                var len = (src[br.pos] | (src[br.pos + 1] << 8)) & 0xffff;
                var nlen = (src[br.pos + 2] | (src[br.pos + 3] << 8)) & 0xffff;
                br.pos += 4;
                if ((len ^ 0xffff) !== nlen) throw new Error('inflate: неверный блок');
                for (var i = 0; i < len; i++) out.byte(src[br.pos + i] || 0);
                br.pos += len;
                continue;
            }

            var litHuff;
            var distHuff;

            if (type === 1) {
                litHuff = FIXED_LIT;
                distHuff = FIXED_DIST;
            } else if (type === 2) {
                var hlit = br.bits(5) + 257;
                var hdist = br.bits(5) + 1;
                var hclen = br.bits(4) + 4;

                var clens = new Array(19);
                for (var ci = 0; ci < 19; ci++) clens[ci] = 0;
                for (var cj = 0; cj < hclen; cj++) clens[CLORDER[cj]] = br.bits(3);

                var clHuff = buildHuff(clens, 7, 0, 19);
                var total = hlit + hdist;
                var lens = new Array(total);
                var n = 0;

                while (n < total) {
                    var sym = decodeSym(br, clHuff);
                    if (sym < 16) {
                        lens[n++] = sym;
                    } else if (sym === 16) {
                        if (!n) throw new Error('inflate: повтор без значения');
                        var prev = lens[n - 1];
                        var rep = 3 + br.bits(2);
                        while (rep-- && n < total) lens[n++] = prev;
                    } else if (sym === 17) {
                        var rep17 = 3 + br.bits(3);
                        while (rep17-- && n < total) lens[n++] = 0;
                    } else {
                        var rep18 = 11 + br.bits(7);
                        while (rep18-- && n < total) lens[n++] = 0;
                    }
                }

                litHuff = buildHuff(lens, maxLength(lens, 0, hlit) || 1, 0, hlit);
                distHuff = buildHuff(lens, maxLength(lens, hlit, hdist) || 1, hlit, hdist);
            } else {
                throw new Error('inflate: неверный тип блока');
            }

            for (;;) {
                var s = decodeSym(br, litHuff);

                if (s < 256) {
                    out.byte(s);
                } else if (s === 256) {
                    break;
                } else {
                    var li = s - 257;
                    if (li < 0 || li > 28) throw new Error('inflate: неверный код длины');
                    var length = LBASE[li] + br.bits(LEXT[li]);
                    var ds = decodeSym(br, distHuff);
                    if (ds > 29) throw new Error('inflate: неверный код дистанции');
                    out.back(DBASE[ds] + br.bits(DEXT[ds]), length);
                }
            }
        }

        out.flush();
        return onFlush ? null : out.result();
    }

    function isGzipBytes(bytes) {
        return !!(bytes && bytes.length > 2 && bytes[0] === 0x1f && bytes[1] === 0x8b);
    }

    function gunzip(bytes, onFlush) {
        if (!isGzipBytes(bytes)) throw new Error('не gzip');
        if (bytes[2] !== 8) throw new Error('неизвестный метод сжатия');

        var flg = bytes[3];
        var pos = 10;

        if (flg & 0x04) {
            var xlen = bytes[pos] | (bytes[pos + 1] << 8);
            pos += 2 + xlen;
        }
        if (flg & 0x08) { while (pos < bytes.length && bytes[pos] !== 0) pos++; pos++; }
        if (flg & 0x10) { while (pos < bytes.length && bytes[pos] !== 0) pos++; pos++; }
        if (flg & 0x02) pos += 2;

        return inflateRaw(bytes, pos, onFlush);
    }

    function bytesToStr(bytes) {
        try {
            if (typeof TextDecoder !== 'undefined') {
                var td = new TextDecoder('utf-8');
                if (td && typeof td.decode === 'function') return td.decode(bytes);
            }
        } catch (e) {}

        var parts = [];
        var chunk = [];
        var i = 0;
        var len = bytes.length;

        while (i < len) {
            var b = bytes[i++];
            var c;

            if (b < 0x80) {
                c = b;
            } else if (b >= 0xc0 && b < 0xe0) {
                c = ((b & 0x1f) << 6) | (bytes[i++] & 0x3f);
            } else if (b >= 0xe0 && b < 0xf0) {
                c = ((b & 0x0f) << 12) | ((bytes[i++] & 0x3f) << 6) | (bytes[i++] & 0x3f);
            } else if (b >= 0xf0 && b < 0xf8) {
                var cp = ((b & 0x07) << 18) | ((bytes[i++] & 0x3f) << 12) | ((bytes[i++] & 0x3f) << 6) | (bytes[i++] & 0x3f);
                cp -= 0x10000;
                chunk.push(0xd800 + (cp >> 10), 0xdc00 + (cp & 0x3ff));
                if (chunk.length >= 4000) { parts.push(String.fromCharCode.apply(null, chunk)); chunk = []; }
                continue;
            } else {
                c = 0xfffd;
            }

            chunk.push(c);
            if (chunk.length >= 4000) {
                parts.push(String.fromCharCode.apply(null, chunk));
                chunk = [];
            }
        }

        if (chunk.length) parts.push(String.fromCharCode.apply(null, chunk));
        return parts.join('');
    }

    // Отрезаем незавершённый многобайтовый символ UTF-8 (он уйдёт в следующий кусок)
    function utf8Split(bytes) {
        var len = bytes.length;
        var i = len - 1;
        var steps = 0;

        while (i >= 0 && steps < 4 && (bytes[i] & 0xc0) === 0x80) { i--; steps++; }
        if (i < 0) return { complete: new Uint8Array(0), rest: bytes };

        var b = bytes[i];
        var need = b < 0x80 ? 1 : (b >= 0xf0 ? 4 : (b >= 0xe0 ? 3 : (b >= 0xc0 ? 2 : 1)));

        if (len - i >= need) return { complete: bytes, rest: new Uint8Array(0) };
        return { complete: bytes.subarray(0, i), rest: bytes.subarray(i) };
    }

    function concatBytes(a, b) {
        var out = new Uint8Array(a.length + b.length);
        out.set(a, 0);
        out.set(b, a.length);
        return out;
    }

    // Байты (сжатые или нет) → куски текста в кодировке UTF-8
    function streamXmlText(bytes, onText) {
        var carry = null;

        function emit(chunk) {
            var data = carry && carry.length ? concatBytes(carry, chunk) : chunk;
            var split = utf8Split(data);
            if (split.complete.length) onText(bytesToStr(split.complete));
            carry = split.rest.length ? split.rest : null;
        }

        if (isGzipBytes(bytes)) {
            gunzip(bytes, emit);
        } else {
            var step = 512 * 1024;
            for (var i = 0; i < bytes.length; i += step) emit(bytes.subarray(i, Math.min(bytes.length, i + step)));
        }

        if (carry && carry.length) onText(bytesToStr(carry));
    }

    // =========================================================================
    // СКАЧИВАНИЕ EPG: напрямую и через CORS-прокси
    // epg.one (и другие XMLTV-хосты) не всегда отдают файл браузеру — тогда
    // пробуем публичные прокси и запоминаем рабочий, чтобы не тратить время.
    // =========================================================================
    var EPG_PROXIES = {
        direct: {
            name: 'Напрямую',
            build: function (u) { return u; }
        },
        allorigins: {
            name: 'AllOrigins',
            build: function (u) { return 'https://api.allorigins.win/raw?url=' + encodeURIComponent(u); }
        },
        codetabs: {
            name: 'CodeTabs',
            build: function (u) { return 'https://api.codetabs.com/v1/proxy?quest=' + encodeURIComponent(u); }
        },
        corseu: {
            name: 'cors.eu.org',
            build: function (u) { return 'https://cors.eu.org/' + u; }
        },
        corsproxy: {
            name: 'corsproxy.io',
            build: function (u) { return 'https://corsproxy.io/?url=' + encodeURIComponent(u); }
        },
        custom: {
            name: 'Свой прокси',
            build: function (u) { return buildCustomProxy(u); }
        }
    };

    // Свой прокси: адрес или шаблон с {url}. Нужен, когда публичные не подходят
    function customProxyPrefix() {
        var value = store(K.epgProxyCustom, '');
        value = String(value === null || typeof value === 'undefined' ? '' : value).trim();
        return /^https?:\/\//i.test(value) ? value : '';
    }

    function buildCustomProxy(url) {
        var prefix = customProxyPrefix();
        if (!prefix) return url;
        if (prefix.indexOf('{url}') >= 0) return prefix.split('{url}').join(encodeURIComponent(url));
        return prefix.replace(/\/+$/, '') + '/' + url;
    }

    var EPG_PROXY_ORDER = ['direct', 'allorigins', 'codetabs', 'corseu', 'corsproxy'];

    // Таймауты. Файл программы большой, но ждать по 4 минуты на каждый способ
    // нельзя: полный перебор источников раньше растягивался на 9 минут.
    var EPG_DIRECT_TIMEOUT = 40000;
    var EPG_PROXY_TIMEOUT = 35000;
    var EPG_SOURCE_BUDGET = 100000;  // сколько отводится на один источник
    var EPG_RUN_BUDGET = 150000;     // сколько на всю загрузку
    var EPG_MAX_SOURCES = 4;

    var epgDeadProxy = {};   // 401/403: прокси требует ключ — больше не дёргаем
    var epgSlowProxy = {};   // не успел в этом запуске (таймаут, 408, 504)

    function epgProxyMode() {
        var value = String(store('iptv_epg_proxy', 'auto') || 'auto');
        if (value === 'auto') return 'auto';
        if (value === 'custom' && !customProxyPrefix()) return 'auto';
        return EPG_PROXIES[value] ? value : 'auto';
    }

    // очередь попыток: запомненный рабочий способ → дальше по порядку
    function epgProxyQueue(url) {
        var mode = epgProxyMode();
        if (mode !== 'auto') return [mode];

        var queue = [];
        var memo = store(K.epgProxy, null) || {};
        var known = memo.proxy && EPG_PROXIES[memo.proxy] ? memo.proxy : null;

        // свой прокси — сразу первым: человек его указал не просто так
        if (customProxyPrefix()) queue.push('custom');
        if (known && queue.indexOf(known) < 0) queue.push(known);

        for (var i = 0; i < EPG_PROXY_ORDER.length; i++) {
            var id = EPG_PROXY_ORDER[i];
            if (queue.indexOf(id) >= 0) continue;
            if (epgDeadProxy[id]) continue;
            if (epgSlowProxy[id] && id !== known) continue;
            queue.push(id);
        }

        return queue;
    }

    function rememberEpgProxy(url, proxy) {
        save(K.epgProxy, { url: url, proxy: proxy, at: nowSec() });
    }

    function httpFailReason(err, status) {
        if (err) {
            if (err.message === 'timeout') return 'таймаут';
            if (err.message === 'network') return 'сеть или CORS';
            return err.message;
        }
        if (status >= 400) return 'HTTP ' + status;
        return 'пустой ответ';
    }

    /**
     * Загрузка с перебором способов (по умолчанию — бинарная).
     * cb(err, bytes, info) — info: { via, viaName, status, bytes, attempts, text }
     */
    function epgFetch(url, opts, cb) {
        opts = opts || {};

        var queue = epgProxyQueue(url);
        var index = 0;
        var attempts = [];
        var finished = false;
        var binary = opts.binary !== false;
        var started = Date.now();
        var budget = opts.budget || EPG_SOURCE_BUDGET;

        function done(err, bytes, info) {
            if (finished) return;
            finished = true;
            cb(err, bytes, info);
        }

        function finishError(extra) {
            var parts = [];

            for (var a = 0; a < attempts.length; a++) {
                parts.push(EPG_PROXIES[attempts[a].via].name + ': ' + attempts[a].reason);
            }

            if (extra) parts.push(extra);
            if (!parts.length) parts.push('нет доступных способов');

            done(new Error('не удалось скачать (' + parts.join(', ') + ')'), null, { attempts: attempts });
        }

        function next() {
            if (index >= queue.length) return finishError();

            if (Date.now() - started > budget) return finishError('лимит времени на источник');

            var id = queue[index++];
            var target = EPG_PROXIES[id].build(url);
            var timeout = opts.timeout || (id === 'direct' ? EPG_DIRECT_TIMEOUT : EPG_PROXY_TIMEOUT);

            logDebug('EPG: попытка загрузки', { via: EPG_PROXIES[id].name, host: safeHost(url) });

            httpGet(target, {
                timeout: timeout,
                binary: binary,
                onProgress: opts.onProgress
            }, function (err, status, text, bytes) {
                var size = bytes && bytes.length ? bytes.length : (text ? text.length : 0);

                if (!err && status < 400 && size) {
                    rememberEpgProxy(url, id);
                    if (id !== 'direct') {
                        logInfo('EPG скачано через прокси: ' + EPG_PROXIES[id].name, { bytes: size });
                    }
                    return done(null, bytes, {
                        via: id,
                        viaName: EPG_PROXIES[id].name,
                        status: status,
                        bytes: size,
                        text: text || ''
                    });
                }

                var reason = httpFailReason(err, status);

                attempts.push({ via: id, reason: reason });

                // прокси просит ключ — больше не пробуем его ни для одного источника
                if (status === 401 || status === 403) {
                    if (!epgDeadProxy[id]) {
                        epgDeadProxy[id] = true;
                        logWarn('EPG: способ отключён — закрыт доступ', { via: EPG_PROXIES[id].name, status: status });
                    }
                }

                // не успел: в этом запуске больше не тратим на него время
                if ((err && err.message === 'timeout') || status === 408 || status === 504) {
                    epgSlowProxy[id] = true;
                }

                logWarn('EPG: способ не сработал — ' + EPG_PROXIES[id].name, { reason: reason });

                next();
            });
        }

        next();
    }

    // =========================================================================
    // ПАРСЕР M3U
    // =========================================================================
    function parseExtinf(line) {
        var attrs = {};
        var re = /([a-zA-Z0-9_-]+)="([^"]*)"/g;
        var m;
        while ((m = re.exec(line))) attrs[m[1].toLowerCase()] = m[2];

        var comma = line.lastIndexOf(',');
        var name = comma >= 0 ? line.substring(comma + 1).trim() : '';
        attrs.__name = name;

        return attrs;
    }

    function parseM3U(text) {
        var lines = String(text || '').split(/\r?\n/);
        var out = [];
        var cur = null;

        for (var i = 0; i < lines.length; i++) {
            var line = lines[i].replace(/^\s+|\s+$/g, '');
            if (!line) continue;

            if (/^#EXTINF/i.test(line)) {
                var a = parseExtinf(line);
                cur = {
                    name: a.__name || a['tvg-name'] || 'Без названия',
                    logo: a['tvg-logo'] || '',
                    group: a['group-title'] || '',
                    epgId: a['tvg-id'] || '',
                    catchup: {
                        type: a.catchup || '',
                        days: parseInt(a['catchup-days'] || '0', 10) || 0,
                        source: a['catchup-source'] || '',
                        correction: a['catchup-correction'] || ''
                    },
                    headers: {},
                    url: ''
                };
                if (a['user-agent']) cur.headers['User-Agent'] = a['user-agent'];
                if (a['referer']) cur.headers['Referer'] = a['referer'];
                continue;
            }

            if (/^#EXTGRP:/i.test(line)) {
                if (cur) cur.group = line.substring(8).trim();
                continue;
            }

            if (/^#EXTVLCOPT:/i.test(line)) {
                if (cur) {
                    var opt = line.substring(11);
                    var eq = opt.indexOf('=');
                    if (eq > 0) {
                        var key = opt.substring(0, eq).trim();
                        var val = opt.substring(eq + 1).trim();
                        if (/http-user-agent/i.test(key)) cur.headers['User-Agent'] = val;
                        else if (/http-referrer|http-referer/i.test(key)) cur.headers['Referer'] = val;
                    }
                }
                continue;
            }

            if (line.charAt(0) === '#') continue;
            if (!cur) continue;

            cur.url = line;
            if (/^https?:\/\/|^rtmp:\/\/|^rtsp:\/\/|^udp:\/\//i.test(cur.url)) out.push(cur);
            cur = null;
        }

        return out;
    }

    // «ТНТ HD» / «ТНТ +2» / «ТНТ (720p)» → tnt
    function normName(name) {
        var s = String(name || '').toLowerCase();
        s = s.replace(/\([^)]*\)/g, ' ');
        s = s.replace(/\b(full\s?hd|fhd|uhd|ultra\s?hd|hd|sd|4k|8k|hevc|h\.?265|h\.?264|1080[pi]|720[pi]|576[pi]|480[pi])\b/g, ' ');
        s = s.replace(/[+＋]\s*\d+\s*(ч|час[а-я]*)?/g, ' ');
        s = s.replace(/\b\d+\s*[xх]\s*\d+\b/g, ' ');
        s = s.replace(/[«»"'`]/g, '');
        s = s.replace(/[^0-9a-zа-яё]+/g, '');
        return s || String(name || '').toLowerCase();
    }

    function prettyGroup(name) {
        var g = String(name || '').trim();
        if (!g) return 'Без категории';
        return g.replace(/\s+/g, ' ').substring(0, 60);
    }

    // =========================================================================
    // ПЛЕЙЛИСТЫ
    // Хранится только список пользователя. Встроенных каналов нет — при первом
    // запуске в список попадает один плейлист по умолчанию.
    // =========================================================================
    function sanitizePlaylists(list) {
        var out = [];

        for (var i = 0; i < list.length; i++) {
            var pl = list[i];
            if (!pl || typeof pl !== 'object') continue;
            if (pl.demo || String(pl.id || '').indexOf('b_') === 0) continue; // старые встроенные наборы
            if (!pl.url) continue;

            out.push({
                id: pl.id || ('u_' + i),
                name: pl.name || safeHost(pl.url) || 'Мой плейлист',
                url: pl.url,
                enabled: pl.enabled !== false
            });
        }

        return out;
    }

    function getPlaylists() {
        var stored = store(K.playlists, null);
        if (!stored || !stored.length) return [];
        return sanitizePlaylists(stored);
    }

    function setPlaylists(list) { save(K.playlists, sanitizePlaylists(list)); }

    function defaultPlaylists() {
        var out = [];
        for (var i = 0; i < DEFAULT_PLAYLISTS.length; i++) {
            out.push({
                id: DEFAULT_PLAYLISTS[i].id,
                name: DEFAULT_PLAYLISTS[i].name,
                url: DEFAULT_PLAYLISTS[i].url,
                enabled: true
            });
        }
        return out;
    }

    // Первый запуск: кладём плейлист по умолчанию. Если пользователь всё удалил — не возвращаем.
    function ensurePlaylists() {
        var stored = store(K.playlists, null);

        if (!stored || typeof stored !== 'object') {
            var list = defaultPlaylists();
            setPlaylists(list);
            logInfo('Плейлисты: добавлен набор по умолчанию', { count: list.length });
            return list;
        }

        var clean = sanitizePlaylists(stored);

        // было что-то сохранено, но остались только старые встроенные записи → снова набор по умолчанию
        if (!clean.length && stored.length) {
            clean = defaultPlaylists();
            logInfo('Плейлисты: встроенные наборы удалены, оставлен плейлист по умолчанию');
        }

        if (!sameList(clean, stored)) setPlaylists(clean);
        return clean;
    }

    function sameList(a, b) {
        try { return JSON.stringify(a) === JSON.stringify(b); } catch (e) { return false; }
    }

    // ---- EPG: список источников -------------------------------------------------
    function sanitizeEpgList(list) {
        var out = [];

        for (var i = 0; i < list.length; i++) {
            var src = list[i];
            if (!src || typeof src !== 'object' || !src.url) continue;
            out.push({
                id: src.id || ('e_' + i),
                name: src.name || safeHost(src.url) || 'EPG',
                url: src.url,
                enabled: src.enabled !== false
            });
        }

        return out;
    }

    function getEpgList() {
        var stored = store(K.epgList, null);
        if (!stored || !stored.length) return [];
        return sanitizeEpgList(stored);
    }

    function setEpgList(list) { save(K.epgList, sanitizeEpgList(list)); }

    function defaultEpgList() {
        var out = [];
        for (var i = 0; i < DEFAULT_EPG.length; i++) {
            out.push({
                id: DEFAULT_EPG[i].id,
                name: DEFAULT_EPG[i].name,
                url: DEFAULT_EPG[i].url,
                enabled: true
            });
        }
        return out;
    }

    function ensureEpgList() {
        var stored = store(K.epgList, null);

        if (!stored || typeof stored !== 'object') {
            var list = defaultEpgList();

            // переносим старую одиночную настройку «Ссылка на программу (XMLTV)»
            var legacy = String(store(K.epgUrl, '') || '').trim();
            if (legacy && /^https?:\/\//i.test(legacy)) {
                list.push({ id: 'e_legacy', name: 'Свой EPG (' + safeHost(legacy) + ')', url: legacy, enabled: true });
                save(K.epgUrl, '');
                logInfo('EPG: старая ссылка перенесена в список источников', { host: safeHost(legacy) });
            }

            setEpgList(list);
            return list;
        }

        var clean = sanitizeEpgList(stored);
        if (!sameList(clean, stored)) setEpgList(clean);
        return clean;
    }

    function playlistText(pl, cb) {
        logDebug('Загрузка плейлиста', { name: pl.name, host: safeHost(pl.url) });

        httpGet(pl.url, { timeout: 20000 }, function (err, status, text) {
            if (err) {
                logWarn('Плейлист не загружен: ' + pl.name, { host: safeHost(pl.url), error: err.message });
                return cb(err, '');
            }
            if (status >= 400) {
                logWarn('Плейлист вернул ошибку HTTP ' + status, { name: pl.name, host: safeHost(pl.url) });
                return cb(new Error('HTTP ' + status), '');
            }
            if (!text || text.indexOf('#EXTM3U') < 0) {
                logWarn('Ответ не похож на M3U', { name: pl.name, host: safeHost(pl.url), bytes: text ? text.length : 0 });
                return cb(new Error('это не M3U'), '');
            }
            logDebug('Плейлист получен', { name: pl.name, bytes: text.length });
            cb(null, text);
        });
    }

    // EPG-адреса из шапки плейлиста: #EXTM3U url-tvg="a,b,c"
    function parseUrlTvg(text) {
        var first = String(text || '').split(/\r?\n/)[0] || '';
        if (!/^#EXTM3U/i.test(first)) return [];

        var raw = attrValue(first, 'url-tvg') || attrValue(first, 'x-tvg-url') || '';
        if (!raw) {
            var loose = /(?:url-tvg|x-tvg-url)\s*=\s*([^\s"]+)/i.exec(first);
            raw = loose ? loose[1] : '';
        }
        if (!raw) return [];

        var parts = raw.split(',');
        var out = [];

        for (var i = 0; i < parts.length; i++) {
            var u = String(parts[i] || '').trim();
            if (/^https?:\/\//i.test(u)) out.push(u);
        }

        return out;
    }

    function loadChannels(cb) {
        var list = getPlaylists().filter(function (p) { return p.enabled !== false; });

        var channels = [];
        var left = list.length;
        var failed = [];
        var tvgUrls = [];

        if (!list.length) {
            logWarn('Нет включённых плейлистов');
            return cb([], []);
        }

        logInfo('Загрузка каналов', {
            playlists: list.length,
            names: list.map(function (p) { return p.name; }).join(', ')
        });

        list.forEach(function (pl) {
            playlistText(pl, function (err, text) {
                if (!err) {
                    var tvg = parseUrlTvg(text);
                    for (var t = 0; t < tvg.length; t++) if (tvgUrls.indexOf(tvg[t]) < 0) tvgUrls.push(tvg[t]);

                    var parsed = parseM3U(text);
                    for (var i = 0; i < parsed.length; i++) {
                        parsed[i].playlist = pl.name;
                        parsed[i].group = prettyGroup(parsed[i].group);
                        channels.push(parsed[i]);
                    }
                } else {
                    failed.push(pl.name);
                }

                if (--left === 0) finish();
            });
        });

        function finish() {
            playlistEpgUrls = tvgUrls;

            loadOttChannels(function (ottChannels) {
                if (ottChannels.length) channels = channels.concat(ottChannels);
                logInfo('Каналы загружены', {
                    channels: channels.length,
                    ott: ottChannels.length,
                    failed: failed.length,
                    playlistEpg: tvgUrls.length
                });
                if (failed.length) logWarn('Не загрузились плейлисты: ' + failed.join(', '));
                cb(channels, failed);
            });
        }
    }

    // Адреса EPG, объявленные в плейлистах (нужны, если включено «брать EPG из плейлиста»)
    var playlistEpgUrls = []; // адреса EPG, объявленные в плейлистах (url-tvg)

    // Собрать url-tvg из плейлистов, когда экран каналов ещё не открывали
    function collectPlaylistEpgUrls(cb) {
        var list = getPlaylists().filter(function (p) { return p.enabled !== false; });

        if (!list.length) { playlistEpgUrls = []; return cb([]); }

        var urls = [];
        var left = list.length;

        list.forEach(function (pl) {
            playlistText(pl, function (err, text) {
                if (!err) {
                    var tvg = parseUrlTvg(text);
                    for (var i = 0; i < tvg.length; i++) if (urls.indexOf(tvg[i]) < 0) urls.push(tvg[i]);
                }

                if (--left === 0) {
                    playlistEpgUrls = urls;
                    cb(urls);
                }
            });
        });
    }

    // ---- каналы OTT-провайдера (Xtream) -------------------------------------
    function loadOttChannels(cb) {
        if (!ottReady()) return cb([]);

        logInfo('OTT: загрузка каналов провайдера');

        var cfg = ottConfig();
        var base = cfg.server + '/live/' + encodeURIComponent(cfg.user) + '/' + encodeURIComponent(cfg.pass) + '/';

        ottApi('get_live_categories', {}, function (errCats, cats) {
            var names = {};
            if (!errCats && cats && cats.length) {
                for (var i = 0; i < cats.length; i++) names[String(cats[i].category_id)] = cats[i].category_name;
            }

            if (errCats) logWarn('OTT: категории не получены', { error: errCats.message });

            ottApi('get_live_streams', {}, function (err, streams) {
                if (err || !streams || !streams.length) {
                    logWarn('OTT: каналы не получены', { error: err && err.message, count: streams ? streams.length : 0 });
                    return cb([]);
                }

                var out = [];

                for (var j = 0; j < streams.length; j++) {
                    var st = streams[j];
                    var id = st.stream_id;
                    if (!id) continue;

                    out.push({
                        name: st.name || ('Канал ' + id),
                        logo: st.stream_icon || '',
                        group: prettyGroup(names[String(st.category_id)] || 'OTT'),
                        epgId: st.epg_channel_id || '',
                        ottId: id,
                        playlist: cfg.server.replace(/^https?:\/\//, '').split('/')[0],
                        headers: {},
                        url: base + id + '.m3u8',
                        catchup: {
                            type: (parseInt(st.tv_archive, 10) || 0) ? 'xc' : '',
                            days: parseInt(st.tv_archive_duration, 10) || 0,
                            source: ''
                        }
                    });
                }

                logInfo('OTT: каналы получены', { count: out.length });
                cb(out);
            });
        });
    }

    // =========================================================================
    // МОДЕЛЬ: КАТЕГОРИИ + СКЛЕЙКА ДУБЛЕЙ
    // =========================================================================
    function buildModel(channels, opts) {
        opts = opts || {};
        var merge = opts.merge !== false;
        var deadMap = store(K.dead, {}) || {};
        var now = nowSec();
        var groups = [];
        var groupIndex = {};

        for (var i = 0; i < channels.length; i++) {
            var ch = channels[i];
            var g = ch.group || 'Без категории';

            if (!groupIndex[g]) {
                groupIndex[g] = { name: g, channels: [], keys: {} };
                groups.push(groupIndex[g]);
            }

            var key = merge ? normName(ch.name) : normName(ch.name) + '|' + i;
            var bucket = groupIndex[g];

            var target = Object.prototype.hasOwnProperty.call(bucket.keys, key)
                ? bucket.channels[bucket.keys[key]]
                : null;

            if (!target) {
                target = {
                    key: g + '::' + key,
                    name: ch.name,
                    logo: ch.logo,
                    group: g,
                    epgId: ch.epgId,
                    sources: [],
                    alive: true
                };
                bucket.keys[key] = bucket.channels.length;
                bucket.channels.push(target);
            }

            if (!target.logo && ch.logo) target.logo = ch.logo;
            if (!target.epgId && ch.epgId) target.epgId = ch.epgId;

            var dead = (deadMap[ch.url] && (now - deadMap[ch.url] < 24 * 3600)) || checkState(ch.url) === 'dead';
            target.sources.push({
                name: ch.playlist || '',
                title: ch.name,
                url: ch.url,
                headers: ch.headers || {},
                catchup: ch.catchup || {},
                dead: !!dead
            });

            if (!dead) target.alive = true;
        }

        // источники: живые вперёд
        for (var gi = 0; gi < groups.length; gi++) {
            var gc = groups[gi].channels;
            for (var ci = 0; ci < gc.length; ci++) {
                gc[ci].sources.sort(function (a, b) {
                    if (a.dead === b.dead) return 0;
                    return a.dead ? 1 : -1;
                });
                gc[ci].allDead = gc[ci].sources.every(function (s) { return s.dead; });
            }
        }

        return groups;
    }

    function channelCount(groups) {
        var n = 0;
        for (var i = 0; i < groups.length; i++) n += groups[i].channels.length;
        return n;
    }

    function chosenSource(chan) {
        var map = store(K.sources, {}) || {};
        var idx = parseInt(map[chan.key], 10);
        if (!isNaN(idx) && chan.sources[idx] && !chan.sources[idx].dead) return idx;
        for (var i = 0; i < chan.sources.length; i++) if (!chan.sources[i].dead) return i;
        return 0;
    }

    function rememberSource(chan, idx) {
        var map = store(K.sources, {}) || {};
        map[chan.key] = idx;
        save(K.sources, map);
    }

    // =========================================================================
    // ПРОВЕРКА КАНАЛОВ
    // =========================================================================
    function getCheckCache() { return store(K.checkCache, {}) || {}; }

    function checkState(url) {
        var cache = getCheckCache();
        var item = cache[url];
        if (!item) return 'unknown';
        if (nowSec() - item.t > 6 * 3600) return 'unknown';
        return item.s;
    }

    function setCheckState(url, state) {
        var cache = getCheckCache();
        cache[url] = { s: state, t: nowSec() };

        // не даём кэшу расти бесконечно
        var keys = Object.keys(cache);
        if (keys.length > 4000) {
            keys.sort(function (a, b) { return cache[a].t - cache[b].t; });
            for (var i = 0; i < keys.length - 3000; i++) delete cache[keys[i]];
        }

        save(K.checkCache, cache);
    }

    function probe(url, headers, cb) {
        var cached = checkState(url);
        if (cached !== 'unknown') return cb(cached);

        httpGet(url, { timeout: 7000, range: 'bytes=0-2048', headers: headers || {} }, function (err, status, text) {
            var state;

            if (err) state = 'unknown';
            else if (status >= 400) state = 'dead';
            else if (text && text.indexOf('#EXTM3U') >= 0) state = 'alive';
            else if (status >= 200 && status < 400) state = 'alive';
            else state = 'unknown';

            setCheckState(url, state);
            cb(state);
        });
    }

    function checkChannels(channels, onProgress, done) {
        var queue = channels.slice(0);
        var total = queue.length;
        var finished = 0;
        var stats = { alive: 0, dead: 0, unknown: 0 };
        var limit = 5;
        var deadUrls = {};
        var active = 0;
        var stopped = false;

        if (!total) return done(stats);

        logInfo('Проверка доступности каналов', { total: total });

        function next() {
            if (stopped) return;
            if (!queue.length && active === 0) {
                logInfo('Проверка каналов завершена', stats);
                return done(stats);
            }

            while (active < limit && queue.length) {
                (function (ch) {
                    active++;
                    probe(ch.url, ch.headers, function (state) {
                        active--;
                        finished++;
                        stats[state] = (stats[state] || 0) + 1;
                        if (state === 'dead') {
                            deadUrls[ch.url] = nowSec();
                            ch.dead = true;
                        } else if (state === 'alive') {
                            ch.dead = false;
                        }
                        if (onProgress) onProgress(finished, total, stats);
                        next();
                    });
                })(queue.shift());
            }
        }

        next();

        return function abort() { stopped = true; };
    }

    // =========================================================================
    // ПРОГРАММА ПЕРЕДАЧ (EPG)
    // Источников может быть несколько (XMLTV и .xml.gz). Файлы разбираются потоково,
    // поэтому большой epg.xml.gz не требует гигабайт памяти на телевизоре.
    // =========================================================================
    var EPG_TTL = 60 * 60;            // автообновление из памяти, секунд
    var EPG_MAX_PROGS = 300;          // программ на канал (с запасом на сутки)

    var epgState = {
        at: 0,          // когда загружено (сек)
        byId: {},       // id канала → [программы]
        byName: {},     // нормализованное имя → id канала
        sig: '',        // подпись набора источников
        sources: 0,     // всего источников
        loaded: 0,      // успешно загружено
        epoch: 0        // меняется при каждом обновлении (сбрасывает кэш у каналов)
    };

    function xmltvTime(s) {
        var m = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})?(\d{2})?\s*([+-]\d{4})?/.exec(String(s || '').trim());
        if (!m) return 0;
        var t = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +(m[5] || 0), +(m[6] || 0)) / 1000;
        if (m[7]) {
            var sign = m[7].charAt(0) === '-' ? -1 : 1;
            var hh = parseInt(m[7].substr(1, 2), 10);
            var mm = parseInt(m[7].substr(3, 2), 10);
            t -= sign * (hh * 3600 + mm * 60);
        }
        return t;
    }

    // Регулярки кэшируем: в большом XML новых объектов RegExp было бы миллионы
    var attrRe = {};

    function attrValue(attrs, name) {
        var re = attrRe[name] || (attrRe[name] = new RegExp(name + '\\s*=\\s*"([^"]*)"', 'i'));
        var m = re.exec(attrs);
        return m ? m[1] : '';
    }

    var tagRe = {};

    function tagText(chunk, tag) {
        var re = tagRe[tag] || (tagRe[tag] = new RegExp('<' + tag + '[^>]*>([\\s\\S]*?)</' + tag + '>', 'i'));
        var m = re.exec(chunk);
        if (!m) return '';
        return decodeEntities(m[1].replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
    }

    function decodeEntities(s) {
        return String(s || '')
            .replace(/&lt;/g, '<').replace(/&gt;/g, '>')
            .replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&apos;/g, "'")
            .replace(/&#x([0-9a-f]+);/gi, function (all, hex) {
                try { return String.fromCharCode(parseInt(hex, 16)); } catch (e) { return all; }
            })
            .replace(/&#(\d+);/g, function (all, num) {
                try { return String.fromCharCode(parseInt(num, 10)); } catch (e) { return all; }
            })
            .replace(/&amp;/g, '&');
    }

    // ---- источник EPG ---------------------------------------------------------
    function epgSources() {
        var out = [];
        var list = ensureEpgList();

        for (var i = 0; i < list.length; i++) {
            if (list[i].enabled === false) continue;
            out.push({ id: list[i].id, name: list[i].name, url: list[i].url, auto: false });
        }

        if (readFlag('iptv_epg_from_playlist', false)) {
            for (var j = 0; j < playlistEpgUrls.length; j++) {
                var url = playlistEpgUrls[j];
                var exists = false;
                for (var k = 0; k < out.length; k++) if (out[k].url === url) { exists = true; break; }
                if (!exists) out.push({ id: 'auto_' + j, name: 'из плейлиста · ' + safeHost(url), url: url, auto: true });
            }
        }

        return out;
    }

    function epgSignature(sources) {
        var parts = [];
        for (var i = 0; i < sources.length; i++) parts.push(sources[i].url);
        return parts.join('|');
    }

    function countKeys(obj) {
        var n = 0;
        for (var k in obj) if (Object.prototype.hasOwnProperty.call(obj, k)) n++;
        return n;
    }

    // ---- потоковый разбор XMLTV ----------------------------------------------
    function lastClosedBlock(text) {
        var a = text.lastIndexOf('</programme>');
        var b = text.lastIndexOf('</channel>');
        var ae = a >= 0 ? a + 12 : -1;
        var be = b >= 0 ? b + 10 : -1;
        return ae > be ? ae : be;
    }

    function byStart(a, b) { return a.start - b.start; }

    function EpgCollector() {
        this.byId = {};
        this.channelNames = [];
        this.pending = '';
        this.now = nowSec();
        this.programmes = 0;
        this.channels = 0;
        this.bytes = 0;
    }

    EpgCollector.prototype.feed = function (text) {
        if (!text) return;
        this.bytes += text.length;

        var data = this.pending ? this.pending + text : text;
        var cut = lastClosedBlock(data);

        if (cut < 0) {
            // закрытых блоков ещё нет — придержим хвост (и не дадим ему расти бесконечно)
            this.pending = data.length > 1024 * 1024 ? data.slice(data.length - 65536) : data;
            return;
        }

        var part = data.substring(0, cut);
        this.pending = data.substring(cut);
        this.parse(part);
    };

    EpgCollector.prototype.parse = function (part) {
        var m;

        if (part.indexOf('<channel') >= 0) {
            var cre = /<channel\b([^>]*)>([\s\S]*?)<\/channel>/g;
            while ((m = cre.exec(part))) {
                var id = attrValue(m[1], 'id');
                if (!id) continue;

                var names = [];
                var nre = /<display-name[^>]*>([\s\S]*?)<\/display-name>/g;
                var nm;

                while ((nm = nre.exec(m[2]))) {
                    var label = decodeEntities(nm[1].replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
                    if (label) names.push(label);
                }

                this.channels++;
                this.channelNames.push({ id: id, names: names });
            }
        }

        if (part.indexOf('<programme') >= 0) {
            var pre = /<programme\b([^>]*)>([\s\S]*?)<\/programme>/g;
            var now = this.now;

            while ((m = pre.exec(part))) {
                var channel = attrValue(m[1], 'channel');
                if (!channel) continue;

                var start = xmltvTime(attrValue(m[1], 'start'));
                var stop = xmltvTime(attrValue(m[1], 'stop'));
                if (!start || !stop) continue;

                // держим только «около сейчас»: не тратим память на месяцы вперёд
                if (stop < now - 12 * 3600 || start > now + 24 * 3600) continue;

                var list = this.byId[channel] || (this.byId[channel] = []);
                if (list.length >= EPG_MAX_PROGS) continue;

                list.push({
                    start: start,
                    stop: stop,
                    title: tagText(m[2], 'title') || 'Без названия'
                });
                this.programmes++;
            }
        }
    };

    EpgCollector.prototype.finish = function () {
        var byId = this.byId;

        for (var id in byId) {
            if (!Object.prototype.hasOwnProperty.call(byId, id)) continue;
            byId[id].sort(byStart);
            byId[id] = dedupeProgrammes(byId[id]);
        }

        return {
            byId: byId,
            channelNames: this.channelNames,
            programmes: this.programmes,
            channels: this.channels,
            bytes: this.bytes
        };
    };

    function dedupeProgrammes(list) {
        var out = [];

        for (var i = 0; i < list.length; i++) {
            var prev = out[out.length - 1];
            if (prev && prev.start === list[i].start && prev.title === list[i].title) continue;
            out.push(list[i]);
        }

        return out;
    }

    function looksLikeXml(bytes) {
        var limit = Math.min(bytes.length, 512);
        for (var i = 0; i < limit; i++) {
            if (bytes[i] === 0x3c) return true; // '<'
        }
        return false;
    }

    // один источник:
    //   gzip → распаковка → текст → программы
    //   обычный XML → текст → программы
    // Разбор ответа: готовые байты или уже распакованный текст
    function collectXmltv(bytes, text) {
        var collector = new EpgCollector();

        if (bytes && bytes.length) {
            if (!isGzipBytes(bytes) && !looksLikeXml(bytes)) throw new Error('ответ не похож на XMLTV');
            streamXmlText(bytes, function (chunk) { collector.feed(chunk); });
        } else if (text) {
            var step = 512 * 1024;
            for (var i = 0; i < text.length; i += step) collector.feed(text.substr(i, step));
        } else {
            throw new Error('пустой ответ');
        }

        var res = collector.finish();

        if (!res.programmes && !res.channels) throw new Error('в ответе нет программы передач');

        return res;
    }

    /**
     * Скачивание и разбор одного источника EPG.
     * 1) пробуем бинарно (обычный путь для .xml.gz);
     * 2) если содержимое не разобралось — тот же источник читаем как текст
     *    (сервер или прокси мог отдать уже распакованный XML).
     */
    function fetchXmltv(url, cb, onProgress, opts) {
        opts = opts || {};

        var finished = false;

        function once(err, res, info) {
            if (finished) return;
            finished = true;
            cb(err, res, info);
        }

        function parse(bytes, text) {
            return collectXmltv(bytes, text);
        }

        epgFetch(url, { onProgress: onProgress, budget: opts.budget }, function (err, bytes, info) {
            if (err) return once(err, null, info);

            if (bytes && bytes.length > 128 * 1024 * 1024) {
                return once(new Error('файл больше 128 МБ'), null, info);
            }

            var res;

            try {
                res = parse(bytes, info && info.text);
            } catch (e) {
                logWarn('EPG: ответ не разобрался, пробуем как текст', { error: e.message });

                return epgFetch(url, { binary: false, budget: 45000 }, function (err2, bytes2, info2) {
                    if (err2) return once(new Error(e.message), null, info);

                    var res2;

                    try {
                        res2 = parse(null, (info2 && info2.text) || '');
                    } catch (e2) {
                        return once(new Error(e2.message), null, info2);
                    }

                    res2.via = info2 && info2.via;
                    res2.viaName = info2 && info2.viaName;
                    once(null, res2, info2);
                });
            }

            res.via = info && info.via;
            res.viaName = info && info.viaName;

            once(null, res, info);
        });
    }

    function mergeEpg(target, src) {
        if (!src) return;

        for (var id in src.byId) {
            if (!Object.prototype.hasOwnProperty.call(src.byId, id)) continue;
            if (!target.byId[id]) target.byId[id] = src.byId[id];
            else target.byId[id] = target.byId[id].concat(src.byId[id]);
        }

        if (src.channelNames && src.channelNames.length) {
            target.channelNames = (target.channelNames || []).concat(src.channelNames);
        }
    }

    // индекс «имя канала → id программы»: у многих плейлистов нет tvg-id,
    // поэтому ищем программу ещё и по названию из display-name
    function buildEpgNameIndex(byId, channelNames) {
        var byName = {};
        var i;

        for (i = 0; i < channelNames.length; i++) {
            var ch = channelNames[i];
            if (!byId[ch.id]) continue;

            for (var n = 0; n < ch.names.length; n++) {
                var key = normName(ch.names[n]);
                if (key && !byName[key]) byName[key] = ch.id;
            }
        }

        for (var id in byId) {
            if (!Object.prototype.hasOwnProperty.call(byId, id)) continue;
            var k = normName(id);
            if (k && !byName[k]) byName[k] = id;
        }

        return byName;
    }

    var epgLoad = null; // один запуск на всех: экран и настройки просят одновременно

    function epgSourceKey(url) {
        return String(url || '').toLowerCase()
            .replace(/^https?:\/\//, '')
            .replace(/\/+$/, '');
    }

    // один и тот же адрес приходит и из настроек, и из url-tvg плейлиста
    function limitEpgSources(sources) {
        var seen = {};
        var out = [];

        for (var i = 0; i < sources.length && out.length < EPG_MAX_SOURCES; i++) {
            var key = epgSourceKey(sources[i].url);
            if (!key || seen[key]) continue;
            seen[key] = true;
            out.push(sources[i]);
        }

        if (out.length < sources.length) {
            logInfo('EPG: источников ' + sources.length + ', берём ' + out.length + ' — без повторов и не больше ' + EPG_MAX_SOURCES);
        }

        return out;
    }

    function loadXmltv(opts, cb) {
        if (typeof opts === 'function') { cb = opts; opts = {}; }
        opts = opts || {};
        cb = cb || function () {};

        // Загрузка уже идёт — не качаем второй раз то же самое, ждём результат
        if (epgLoad) {
            logDebug('EPG: загрузка уже идёт, ждём её', { waiters: epgLoad.cbs.length });
            epgLoad.cbs.push(cb);
            return;
        }

        epgLoad = { cbs: [cb] };

        function respond(err, res) {
            var cbs = epgLoad ? epgLoad.cbs : [];
            epgLoad = null;

            for (var i = 0; i < cbs.length; i++) {
                try { cbs[i](err, res); } catch (e) {
                    logError('Ошибка в обработчике EPG', { error: e.message });
                }
            }
        }

        var sources = limitEpgSources(epgSources());
        var sig = epgSignature(sources);

        if (!sources.length) {
            epgState = { at: 0, byId: {}, byName: {}, sig: '', sources: 0, loaded: 0, epoch: epgState.epoch + 1 };
            logDebug('EPG: источников нет');
            return respond(null, epgState);
        }

        if (!opts.force && epgState.at && epgState.sig === sig && (nowSec() - epgState.at) < EPG_TTL) {
            logDebug('EPG из памяти', {
                channels: countKeys(epgState.byId),
                age: nowSec() - epgState.at
            });
            return respond(null, epgState);
        }

        logInfo('Загрузка EPG', {
            sources: sources.length,
            urls: sources.map(function (s) { return safeHost(s.url); }).join(', ')
        });

        var target = { byId: {}, channelNames: [] };
        var stats = { sources: sources.length, ok: 0, failed: 0, programmes: 0, bytes: 0 };
        var index = 0;
        var active = 0;
        var doneCount = 0;
        var failedNames = [];
        var failedReasons = [];
        var runStarted = Date.now();
        var runBudget = opts.budget || EPG_RUN_BUDGET;
        var finished = false;
        var watchdog = null;

        function finish() {
            if (finished) return;
            finished = true;

            if (watchdog) { clearTimeout(watchdog); watchdog = null; }

            // ни один источник не ответил, а программа уже есть — оставляем прежнюю
            if (!stats.ok && countKeys(epgState.byId)) {
                logWarn('EPG: источники недоступны, оставлена прошлая программа', {
                    channels: countKeys(epgState.byId)
                });
                return respond(new Error('источники EPG не загрузились'), epgState);
            }

            var byId = target.byId;

            for (var id in byId) {
                if (!Object.prototype.hasOwnProperty.call(byId, id)) continue;
                byId[id].sort(byStart);
                byId[id] = dedupeProgrammes(byId[id]);
            }

            epgState = {
                at: nowSec(),
                byId: byId,
                byName: buildEpgNameIndex(byId, target.channelNames || []),
                sig: sig,
                sources: stats.sources,
                loaded: stats.ok,
                epoch: epgState.epoch + 1
            };

            save(K.epgMeta, {
                at: epgState.at,
                channels: countKeys(byId),
                sources: stats.ok
            });

            logInfo('EPG загружено', {
                channels: countKeys(byId),
                programmes: stats.programmes,
                sources: stats.ok,
                failed: stats.failed,
                bytes: stats.bytes
            });

            if (failedNames.length) logWarn('EPG: не загрузились — ' + failedNames.join(', '));

            if (!stats.ok) {
                var reason = failedReasons.length ? failedReasons[0] : 'источники EPG не загрузились';
                return respond(new Error(reason), epgState);
            }

            respond(null, epgState);
        }

        function skipRest(reason) {
            while (index < sources.length) {
                var src = sources[index++];
                stats.failed++;
                doneCount++;
                failedNames.push(src.name);
                failedReasons.push(reason);
                logWarn('EPG: источник пропущен (' + reason + '): ' + src.name, { host: safeHost(src.url) });
            }
        }

        function pump() {
            if (index < sources.length && (Date.now() - runStarted) > runBudget) skipRest('лимит времени');

            // всё пропущено по лимиту времени — завершаемся, не дожидаясь ответов
            if (!active && index >= sources.length) return finish();

            while (active < 2 && index < sources.length) {
                (function (src) {
                    active++;

                    var progress = null;

                    if (typeof opts.onProgress === 'function') {
                        progress = function (loaded, total) {
                            try { opts.onProgress(loaded, total, src.name); } catch (e) {}
                        };
                    }

                    fetchXmltv(src.url, function (err, res, info) {
                        active--;
                        doneCount++;

                        if (err) {
                            stats.failed++;
                            failedNames.push(src.name);
                            failedReasons.push(err.message);
                            logWarn('EPG источник не загружен: ' + src.name, {
                                host: safeHost(src.url),
                                error: err.message,
                                via: info && info.attempts ? info.attempts.map(function (a) { return a.via; }).join('→') : 'direct'
                            });
                        } else {
                            stats.ok++;
                            stats.programmes += res.programmes;
                            stats.bytes += res.bytes;
                            mergeEpg(target, res);
                            logInfo('EPG источник получен: ' + src.name, {
                                programmes: res.programmes,
                                bytes: res.bytes,
                                via: res.viaName || 'direct'
                            });
                        }

                        if (doneCount >= sources.length) finish();
                        else pump();
                    }, progress, { budget: Math.min(EPG_SOURCE_BUDGET, Math.max(20000, runBudget - (Date.now() - runStarted))) });
                })(sources[index++]);
            }
        }

        // Страховка: даже если запрос «завис» и не вернул ни ответа, ни таймаута,
        // загрузка всё равно завершится и отдаст то, что успела собрать
        watchdog = setTimeout(function () {
            watchdog = null;
            logWarn('EPG: загрузка не уложилась в лимит времени — завершаем с тем, что есть', {
                seconds: Math.round(runBudget / 1000)
            });
            skipRest('лимит времени');
            finish();
        }, runBudget + 2000);

        pump();
    }

    // «Обновить EPG»: игнорируем кэш; если включено «из плейлиста», сначала соберём адреса
    function refreshEpg(cb, opts) {
        cb = cb || function () {};
        opts = opts || {};

        var request = { force: true, onProgress: opts.onProgress };

        if (readFlag('iptv_epg_from_playlist', false) && !playlistEpgUrls.length) {
            return collectPlaylistEpgUrls(function () {
                loadXmltv(request, cb);
            });
        }

        loadXmltv(request, cb);
    }

    function epgFor(chan) {
        if (!chan) return null;
        if (chan._epgEpoch === epgState.epoch) return chan._epg;

        var list = null;

        if (chan.epgId) {
            list = epgState.byId[chan.epgId] || null;
            if (!list) list = epgState.byId[String(chan.epgId).toLowerCase()] || null;
        }

        if (!list && chan.name) {
            var key = normName(chan.name);
            var id = key ? epgState.byName[key] : '';
            if (id) list = epgState.byId[id] || null;

            if (!list && chan.epgId) {
                var key2 = normName(chan.epgId);
                var id2 = key2 ? epgState.byName[key2] : '';
                if (id2) list = epgState.byId[id2] || null;
            }
        }

        chan._epg = list;
        chan._epgEpoch = epgState.epoch;
        return list;
    }

    function epgInfo() {
        var meta = store(K.epgMeta, null) || {};
        return {
            at: epgState.at || parseInt(meta.at, 10) || 0,
            channels: countKeys(epgState.byId),
            sources: epgState.sources,
            loaded: epgState.loaded
        };
    }

    function programmeNow(list) {
        if (!list || !list.length) return null;
        var now = nowSec();
        for (var i = 0; i < list.length; i++) {
            if (list[i].start <= now && list[i].stop > now) return list[i];
        }
        return null;
    }

    function programmeNext(list) {
        if (!list || !list.length) return null;
        var now = nowSec();
        for (var i = 0; i < list.length; i++) {
            if (list[i].start > now) return list[i];
        }
        return null;
    }

    // ---- OTT (Xtream Codes) -------------------------------------------------
    function ottConfig() {
        var c = store(K.ott, null) || {};
        return {
            server: String(c.server || '').replace(/\/+$/, ''),
            user: c.user || '',
            pass: c.pass || ''
        };
    }

    function ottReady() {
        var c = ottConfig();
        return !!(c.server && c.user && c.pass);
    }

    function ottApi(action, params, cb) {
        var c = ottConfig();
        if (!c.server) return cb(new Error('нет сервера'), null);

        var url = c.server + '/player_api.php?username=' + encodeURIComponent(c.user)
            + '&password=' + encodeURIComponent(c.pass) + '&action=' + action;

        for (var k in params) {
            if (Object.prototype.hasOwnProperty.call(params, k)) url += '&' + k + '=' + encodeURIComponent(params[k]);
        }

        logDebug('OTT API: ' + action);

        httpGet(url, { timeout: 15000 }, function (err, status, text) {
            if (err) {
                logWarn('OTT API ошибка сети', { action: action, error: err.message });
                return cb(err, null);
            }
            if (status >= 400) {
                logWarn('OTT API HTTP ' + status, { action: action });
                return cb(new Error('HTTP ' + status), null);
            }
            try {
                cb(null, JSON.parse(text || '{}'));
            } catch (e) {
                logError('OTT API: ответ не JSON', { action: action, error: e.message });
                cb(e, null);
            }
        });
    }

    function ottEpg(streamId, cb) {
        ottApi('get_short_epg', { stream_id: streamId, limit: 3 }, function (err, data) {
            if (err || !data || !data.epg_listings) return cb(err || new Error('нет данных'), []);
            var list = data.epg_listings.map(function (e) {
                var title = e.title || '';
                try { title = decodeURIComponent(escape(atob(e.title || ''))); } catch (e2) { title = e.title || ''; }
                var desc = e.description || '';
                try { desc = decodeURIComponent(escape(atob(e.description || ''))); } catch (e3) { desc = e.description || ''; }
                return {
                    start: parseInt(e.start_timestamp, 10) || 0,
                    stop: parseInt(e.stop_timestamp, 10) || ((parseInt(e.start_timestamp, 10) || 0) + (parseInt(e.now_playing, 10) ? 0 : 3600)),
                    title: title || 'Без названия',
                    desc: desc
                };
            }).filter(function (p) { return p.start > 0; });
            list.sort(function (a, b) { return a.start - b.start; });
            cb(null, list);
        });
    }

    // =========================================================================
    // АРХИВ (CATCHUP)
    // =========================================================================
    function templateReplace(url, vars) {
        var out = url;
        for (var key in vars) {
            if (!Object.prototype.hasOwnProperty.call(vars, key)) continue;
            var value = String(vars[key]);
            out = out.split('${' + key + '}').join(encodeURIComponent(value));
            out = out.split('{' + key + '}').join(encodeURIComponent(value));
        }
        return out;
    }

    function formatParts(ts) {
        var d = new Date(ts * 1000);
        return {
            Y: d.getFullYear(),
            yyyy: d.getFullYear(),
            m: pad2(d.getMonth() + 1),
            MM: pad2(d.getMonth() + 1),
            d: pad2(d.getDate()),
            dd: pad2(d.getDate()),
            H: pad2(d.getHours()),
            HH: pad2(d.getHours()),
            M: pad2(d.getMinutes()),
            mm: pad2(d.getMinutes()),
            S: pad2(d.getSeconds())
        };
    }

    function catchupUrl(source, prog, type) {
        if (!prog) return source;

        var vars = {
            start: prog.start,
            utc: prog.start,
            end: prog.stop,
            utcend: prog.stop,
            offset: nowSec() - prog.start,
            duration: prog.stop - prog.start,
            durationfs: prog.stop > nowSec() ? 'now' : (prog.stop - prog.start),
            lutc: nowSec(),
            timestamp: nowSec()
        };

        var parts = formatParts(prog.start);
        for (var k in parts) if (Object.prototype.hasOwnProperty.call(parts, k)) vars[k] = parts[k];

        // шаблон вроде ${(b)yyyy-MM-dd:HH-mm}
        var m;
        var re = /\$\{\(([a-z])\)([^}]+)\}/i;
        while ((m = re.exec(source))) {
            var fmt = m[2];
            var formatted = String(fmt);
            for (var key in parts) {
                if (!Object.prototype.hasOwnProperty.call(parts, key)) continue;
                formatted = formatted.split(key).join(parts[key]);
            }
            source = source.replace(m[0], formatted);
        }

        // шаблон вроде ${(d)M} — минуты длительности
        source = source.replace(/\$\{\(d\)([^}]+)\}/g, function (all, fmt) {
            var duration = prog.stop - prog.start;
            return String(fmt)
                .split('M').join(Math.floor(duration / 60))
                .split('h').join(Math.floor(duration / 3600))
                .split('m').join(pad2(Math.floor(duration / 60) % 60))
                .split('S').join(duration);
        });

        return templateReplace(source, vars);
    }

    function buildCatchupUrl(chan, prog) {
        var src = chan.sources[chosenSource(chan)];
        if (!src) return '';

        var type = String((src.catchup && src.catchup.type) || '').toLowerCase();
        var template = (src.catchup && src.catchup.source) || '';

        if (!type) {
            if (template && /^https?:\/\//i.test(template)) type = 'default';
            else if (template) type = 'append';
            else if (src.url.indexOf('${') >= 0) type = 'default';
            else type = 'shift';
        }

        if (type === 'append') {
            var append = template || '?utc=${utc}&lutc=${lutc}';
            return catchupUrl(src.url + append, prog, type);
        }

        if (type === 'shift') {
            return catchupUrl(src.url + (src.url.indexOf('?') >= 0 ? '&' : '?') + 'utc=${utc}&lutc=${lutc}', prog, type);
        }

        if (type === 'default') {
            var base = template || src.url;
            if (!/^https?:\/\//i.test(base)) base = src.url + base;
            return catchupUrl(base, prog, type);
        }

        if (type === 'xc' || type === 'xtream') {
            var m2 = /^(https?:\/\/[^/]+)\/(?:live\/)?([^/]+)\/([^/]+)\/([^/.]+)(\.m3u8?)?/.exec(src.url);
            if (m2) {
                var p = formatParts(prog.start);
                return m2[1] + '/timeshift/' + m2[2] + '/' + m2[3] + '/' + (prog.stop - prog.start)
                    + '/' + p.yyyy + '-' + p.m + '-' + p.d + ':' + p.H + '-' + p.M + '/' + m2[4] + (m2[5] || '.ts');
            }
        }

        if (/^flussonic|^fs/.test(type)) {
            return catchupUrl(src.url
                .replace(/\/(video\d*|mono\d*)\.(m3u8|ts)(\?|$)/, '/$1-${utc}-${durationfs}.$2$3')
                .replace(/\/(index|playlist)\.(m3u8|ts)(\?|$)/, '/archive-${utc}-${durationfs}.$2$3')
                .replace(/\/mpegts(\?|$)/, '/timeshift_abs-${utc}.ts$1')
                .replace(/\/live(\?|$)/, '/${utc}.ts$1'), prog, type);
        }

        return catchupUrl(template || src.url, prog, type);
    }

    function archiveDays(chan) {
        var src = chan.sources[chosenSource(chan)];
        if (!src || !src.catchup) return 0;
        var days = parseInt(src.catchup.days, 10) || 0;
        if (!days && (src.catchup.type || src.catchup.source)) days = 1;
        return Math.max(0, Math.min(14, days));
    }

    // =========================================================================
    // ВОСПРОИЗВЕДЕНИЕ
    // =========================================================================
    function playItem(item) {
        try {
            if (Lampa.Player) {
                logDebug('Запуск плеера', { title: item && item.title, tv: true });
                if (typeof Lampa.Player.runas === 'function') {
                    try { Lampa.Player.runas(field('player_iptv', 'mpv')); } catch (e) {}
                }
                Lampa.Player.play(item);
            } else {
                logError('Lampa.Player недоступен');
                noty('Плеер недоступен');
            }
        } catch (e2) {
            logError('Не удалось запустить канал', { error: e2.message });
            noty('Не удалось запустить канал');
        }
    }

    function playChannel(ctx, chan, prog) {
        var idx = chosenSource(chan);
        var src = chan.sources[idx];
        if (!src) {
            logWarn('У канала нет источника', { channel: chan.name });
            return noty('Нет источника');
        }

        var url = prog ? buildCatchupUrl(chan, prog) : src.url;

        if (!url) {
            logWarn('Архив недоступен для канала', { channel: chan.name });
            noty('Для этого канала архив не поддерживается');
            return;
        }

        logInfo('Воспроизведение канала', {
            channel: chan.name,
            group: chan.group,
            source: src.playlist || idx,
            host: safeHost(url),
            archive: prog ? fmtTime(prog.start) : null
        });

        var title = chan.name + (prog ? ' · ' + fmtTime(prog.start) : '');

        var playlist = (ctx.playlist || []).map(function (c) {
            var s = c.sources[chosenSource(c)];
            return { title: c.name, url: s ? s.url : '', tv: true };
        }).filter(function (i) { return !!i.url; });

        try {
            if (Lampa.Player && typeof Lampa.Player.playlist === 'function') Lampa.Player.playlist(playlist);
        } catch (e) {}

        playItem({ title: title, url: url, tv: true });

        try { Lampa.Storage.set('iptv_last_played', chan.key); } catch (e2) {}
    }

    // =========================================================================
    // ВНЕШНИЙ ВИД
    // =========================================================================
    var ACCENTS = {
        auto:  { name: '🎨 Как в Lampa', color: '' },
        white: { name: '⚪ Белый', color: '#ffffff' },
        mint:  { name: '🟢 Мятный', color: '#4ee1a0' },
        sky:   { name: '🔵 Голубой', color: '#4ea8ff' },
        violet:{ name: '🟣 Фиолетовый', color: '#a77bff' },
        amber: { name: '🟡 Янтарный', color: '#ffc24b' },
        coral: { name: '🔴 Коралловый', color: '#ff6b6b' }
    };

    var SIZES = {
        compact: { name: 'Плотно (много каналов)', value: 0.86 },
        normal:  { name: 'Обычно', value: 1 },
        large:   { name: 'Крупно (с дивана)', value: 1.16 }
    };

    function view() {
        var v = store(K.view, null) || {};
        return {
            size: v.size || 'normal',
            logos: v.logos !== false,
            epg: v.epg !== false,
            badge: v.badge !== false,
            accent: v.accent || 'auto',
            css: v.css || ''
        };
    }

    function applyAppearance() {
        var v = view();
        var size = (SIZES[v.size] || SIZES.normal).value;
        var accent = ACCENTS[v.accent] && ACCENTS[v.accent].color ? ACCENTS[v.accent].color : '#ffffff';

        var root = document.documentElement;
        if (root && root.style) {
            root.style.setProperty('--iptv-size', String(size));
            root.style.setProperty('--iptv-accent', accent);
        }

        var body = document.body;
        if (!body) return;

        var cls = (body.className || '').split(/\s+/).filter(function (c) {
            return c && c.indexOf('iptv-') !== 0;
        });
        cls.push('iptv-on');
        if (!v.logos) cls.push('iptv-no-logos');
        if (!v.epg) cls.push('iptv-no-epg');
        if (!v.badge) cls.push('iptv-no-badge');
        body.className = cls.join(' ');

        setUserCss(v.css);
    }

    function setUserCss(css) {
        var el = document.getElementById(USER_CSS_ID);
        if (!css) {
            if (el && el.parentNode) el.parentNode.removeChild(el);
            return;
        }
        if (!el) {
            el = document.createElement('style');
            el.id = USER_CSS_ID;
            (document.head || document.documentElement).appendChild(el);
        }
        el.textContent = '/* свои стили IPTV */\n' + css;
    }

    function baseCSS() {
        return [
            '.iptv-screen{display:flex;flex-direction:column;height:100%;width:100%;box-sizing:border-box;padding:1.2em 1.4em 1em;overflow:hidden}',
            '.iptv-head{display:flex;align-items:baseline;gap:1em;flex-wrap:wrap;margin-bottom:0.8em}',
            '.iptv-title{font-size:1.5em;font-weight:600}',
            '.iptv-status{font-size:0.8em;opacity:0.55}',
            '.iptv-hint{font-size:0.78em;opacity:0.45;margin-left:auto}',
            '.iptv-body{display:flex;flex:1;min-height:0;gap:1em}',
            '.iptv-cats{width:22%;min-width:11em;overflow-y:auto;overflow-x:hidden;padding-right:0.4em;box-sizing:border-box}',
            '.iptv-cat{display:flex;align-items:center;gap:0.5em;padding:0.55em 0.7em;border-radius:0.7em;margin-bottom:0.3em;',
            '  font-size:0.92em;border:0.14em solid transparent;transition:background 0.15s ease,border-color 0.15s ease;cursor:pointer}',
            '.iptv-cat.focus{background:rgba(255,255,255,0.14);border-color:var(--iptv-accent)}',
            '.iptv-cat--active{font-weight:600}',
            '.iptv-cat--action{margin-top:0.9em;border-top:0.06em solid rgba(255,255,255,0.14);padding-top:0.7em;opacity:0.85}',
            '.iptv-cat__count{margin-left:auto;font-size:0.78em;opacity:0.5}',
            '.iptv-main{flex:1;min-width:0;display:flex;flex-direction:column}',
            '.iptv-grid{display:flex;flex-wrap:wrap;align-content:flex-start;overflow-y:auto;padding:0.2em}',
            '.iptv-ch{position:relative;display:flex;align-items:center;gap:0.6em;box-sizing:border-box;cursor:pointer;',
            '  width:calc(25% - 0.6em);margin:0.3em;padding:0.5em 0.6em;border-radius:0.8em;background:rgba(255,255,255,0.06);',
            '  border:0.14em solid transparent;font-size:calc(0.9em * var(--iptv-size));transition:background 0.15s ease,transform 0.15s ease,border-color 0.15s ease}',
            '.iptv-ch.focus{background:rgba(255,255,255,0.16);border-color:var(--iptv-accent);transform:scale(1.03)}',
            '.iptv-ch__logo{width:2.4em;height:2.4em;flex:0 0 auto;border-radius:0.5em;object-fit:contain;background:rgba(255,255,255,0.08)}',
            '.iptv-ch__logo--letter{display:flex;align-items:center;justify-content:center;font-weight:700;font-size:0.9em;opacity:0.8}',
            '.iptv-ch__body{min-width:0;flex:1}',
            '.iptv-ch__name{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:0.95em}',
            '.iptv-ch__name sup{font-size:0.62em;padding:0.05em 0.3em;margin-left:0.35em;border-radius:0.5em;',
            '  background:rgba(255,255,255,0.18);vertical-align:super}',
            '.iptv-ch__now{font-size:0.72em;opacity:0.55;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
            '.iptv-ch__arch{position:absolute;top:0.35em;right:0.45em;font-size:0.66em;opacity:0.6}',
            '.iptv-ch--dead{opacity:0.35}',
            'body.iptv-no-logos .iptv-ch__logo{display:none}',
            'body.iptv-no-epg .iptv-ch__now{display:none}',
            'body.iptv-no-badge .iptv-ch__name sup{display:none}',
            '.iptv-more{width:100%;padding:0.9em;text-align:center;opacity:0.7;border-radius:0.8em;margin:0.4em}',
            '.iptv-more.focus{background:rgba(255,255,255,0.12);opacity:1}',
            '.iptv-empty{padding:2em;opacity:0.6;font-size:0.95em}',
            /* адаптив */
            '@media (max-width:1100px){.iptv-ch{width:calc(33.33% - 0.6em)}.iptv-cats{width:26%}}',
            '@media (max-width:800px){',
            '  .iptv-screen{padding:0.8em}',
            '  .iptv-body{flex-direction:column}',
            '  .iptv-cats{width:100%;display:flex;gap:0.4em;overflow-x:auto;overflow-y:hidden;padding-bottom:0.4em}',
            '  .iptv-cat{flex:0 0 auto;margin-bottom:0;white-space:nowrap}',
            '  .iptv-cat__count{display:none}',
            '  .iptv-ch{width:calc(50% - 0.6em)}',
            '  .iptv-hint{display:none}',
            '}',
            '@media (prefers-reduced-motion:reduce){.iptv-ch{transition:none}}'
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
    // СВОЙ НАВИГАТОР (индексный, предсказуемый на любой сетке)
    // =========================================================================
    function IndexNav(items, cols) {
        this.items = items || [];
        this.cols = cols || 1;
        this.index = -1;
    }

    IndexNav.prototype.count = function () { return this.items.length; };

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

        try { el.dispatchEvent(new Event('hover:focus', { bubbles: true })); } catch (e) {}

        if (!silent) this.scrollIntoView(el);

        return i;
    };

    IndexNav.prototype.scrollIntoView = function (el) {
        try {
            if (typeof el.scrollIntoView === 'function') el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        } catch (e) {
            try { el.scrollIntoView(false); } catch (e2) {}
        }
    };

    IndexNav.prototype.move = function (dir) {
        var n = this.items.length;
        if (!n) return -1;

        var i = this.index < 0 ? 0 : this.index;
        var cols = Math.max(1, this.cols | 0);
        var next = i;

        if (dir === 'left') {
            if (i % cols === 0) return -1; // граница — отдаём наружу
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
    // ЭКРАН СПИСКА КАНАЛОВ
    // =========================================================================
    function IptvListComponent(object) {
        var _this = this;
        var html = document.createElement('div');
        var catsBox = document.createElement('div');
        var grid = document.createElement('div');
        var headStatus = document.createElement('div');
        var model = [];          // [{name, channels}]
        var view_ = view();
        var catNav = new IndexNav([], 1);
        var chNav = new IndexNav([], 4);
        var zone = 'cats';
        var pageSize = 120;
        var shown = pageSize;
        var activeGroup = 0;
        var epgLoading = false;
        var checkAbort = null;
        var checkTotal = 0;

        // Lampa передаёт activity в объекте компонента; на всякий случай не падаем без него
        _this.activity = (object && object.activity) || _this.activity;

        function activityLoader(state) {
            try {
                if (_this.activity && typeof _this.activity.loader === 'function') _this.activity.loader(state);
            } catch (e) {}
        }

        function activityToggle() {
            try {
                if (_this.activity && typeof _this.activity.toggle === 'function') _this.activity.toggle();
            } catch (e) {}
        }

        function setStatus(text) {
            headStatus.textContent = text || '';
        }

        function epgStatusText() {
            var info = epgInfo();
            if (!info.channels || !info.at) return '';

            var d = new Date(info.at * 1000);
            return 'программа: ' + info.channels + ' каналов, обновлено '
                + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
        }

        function applyStatus() {
            if (checkTotal) return;
            var parts = [];
            parts.push('Каналов: ' + channelCount(model));
            var epg = epgStatusText();
            if (epg) parts.push(epg);
            setStatus(parts.join(' · '));
        }

        function visibleChannels() {
            // 0 — «Все каналы», 1..N — конкретная категория
            if (activeGroup === 0) {
                var all = [];
                for (var i = 0; i < model.length; i++) all = all.concat(model[i].channels);
                return all;
            }

            var g = model[activeGroup - 1];
            return g ? g.channels : [];
        }

        // ---- построение интерфейса ------------------------------------------
        function buildCats() {
            catsBox.innerHTML = '';
            var items = [];

            // «Все каналы»
            var all = document.createElement('div');
            all.className = 'iptv-cat' + (activeGroup === 0 ? ' iptv-cat--active' : '');
            all.innerHTML = '<span>📺 Все каналы</span><span class="iptv-cat__count">' + channelCount(model) + '</span>';
            all.addEventListener('hover:enter', function () { selectGroup(0); });
            all.addEventListener('click', function () { selectGroup(0); });
            catsBox.appendChild(all);
            items.push(all);

            for (var i = 0; i < model.length; i++) {
                (function (gi) {
                    var el = document.createElement('div');
                    el.className = 'iptv-cat' + (activeGroup === gi + 1 ? ' iptv-cat--active' : '');
                    el.innerHTML = '<span>' + esc(model[gi].name) + '</span>'
                        + '<span class="iptv-cat__count">' + model[gi].channels.length + '</span>';
                    el.addEventListener('hover:enter', function () { selectGroup(gi + 1); });
                    el.addEventListener('click', function () { selectGroup(gi + 1); });
                    catsBox.appendChild(el);
                    items.push(el);
                })(i);
            }

            var refresh = document.createElement('div');
            refresh.className = 'iptv-cat iptv-cat--action';
            refresh.setAttribute('data-action', 'epg');
            refresh.innerHTML = '<span>🔄 Обновить EPG</span>';
            refresh.addEventListener('click', function () { refreshEpgNow(); });
            refresh.addEventListener('hover:enter', function () { refreshEpgNow(); });
            catsBox.appendChild(refresh);
            items.push(refresh);

            catNav = new IndexNav(items, 1);
            if (catNav.items.length) catNav.focus(Math.min(Math.max(activeGroup, 0), catNav.items.length - 1), true);
        }

        function selectGroup(index) {
            logDebug('Выбрана категория', { index: index, name: index === 0 ? 'Все каналы' : (model[index - 1] && model[index - 1].name) });
            activeGroup = index;
            shown = pageSize;

            for (var i = 0; i < catsBox.children.length; i++) {
                var el = catsBox.children[i];
                if (el.getAttribute('data-action')) continue;
                el.className = 'iptv-cat' + (i === index ? ' iptv-cat--active' : '');
            }

            buildChannels();
            toChannels();
        }

        function fillCard(el, chan) {
            el.innerHTML = '';

            var logo = null;
            if (view_.logos && chan.logo) {
                logo = document.createElement('img');
                logo.className = 'iptv-ch__logo';
                logo.loading = 'lazy';
                logo.src = chan.logo;
                logo.addEventListener('error', function () {
                    if (logo && logo.parentNode) {
                        var l = document.createElement('div');
                        l.className = 'iptv-ch__logo iptv-ch__logo--letter';
                        l.textContent = (chan.name || '?').charAt(0).toUpperCase();
                        logo.parentNode.replaceChild(l, logo);
                        logo = null;
                    }
                });
            } else {
                logo = document.createElement('div');
                logo.className = 'iptv-ch__logo iptv-ch__logo--letter';
                logo.textContent = (chan.name || '?').charAt(0).toUpperCase();
            }
            el.appendChild(logo);

            var body = document.createElement('div');
            body.className = 'iptv-ch__body';

            var nameEl = document.createElement('div');
            nameEl.className = 'iptv-ch__name';
            nameEl.innerHTML = esc(chan.name);
            if (chan.sources.length > 1) {
                var sup = document.createElement('sup');
                sup.textContent = String(chan.sources.length);
                sup.title = 'Источников: ' + chan.sources.length + '. Удерживайте OK — выбор';
                nameEl.appendChild(sup);
            }
            body.appendChild(nameEl);

            var nowEl = document.createElement('div');
            nowEl.className = 'iptv-ch__now';
            nowEl.textContent = chan.nowText || (chan.epgId ? '…' : '');
            body.appendChild(nowEl);

            el.appendChild(body);

            if (archiveDays(chan) > 0) {
                var arch = document.createElement('div');
                arch.className = 'iptv-ch__arch';
                arch.textContent = '⏱' + archiveDays(chan) + 'д';
                arch.title = 'Доступен архив: ' + archiveDays(chan) + ' дн.';
                el.appendChild(arch);
            }

            if (chan.allDead) el.className = el.className + ' iptv-ch--dead';
        }

        function buildChannels() {
            grid.innerHTML = '';
            var list = visibleChannels();
            var slice = list.slice(0, shown);
            var items = [];

            if (!slice.length) {
                var empty = document.createElement('div');
                empty.className = 'iptv-empty';
                empty.textContent = 'Здесь пока нет каналов';
                grid.appendChild(empty);
            }

            for (var i = 0; i < slice.length; i++) {
                (function (chan, index) {
                    var el = document.createElement('div');
                    el.className = 'iptv-ch';
                    el.setAttribute('data-index', String(index));
                    fillCard(el, chan);

                    el.addEventListener('click', function () { onEnter(chan); });
                    el.addEventListener('contextmenu', function (ev) {
                        if (ev && ev.preventDefault) ev.preventDefault();
                        onLong(chan);
                    });
                    el.addEventListener('hover:enter', function () { onEnter(chan); });
                    el.addEventListener('hover:long', function () { onLong(chan); });

                    grid.appendChild(el);
                    items.push(el);
                })(slice[i], i);
            }

            if (list.length > shown) {
                var more = document.createElement('div');
                more.className = 'iptv-more';
                more.textContent = 'Показать ещё ' + Math.min(pageSize, list.length - shown) + ' из ' + (list.length - shown);
                more.addEventListener('click', function () { shown += pageSize; buildChannels(); });
                more.addEventListener('hover:enter', function () { shown += pageSize; buildChannels(); });
                grid.appendChild(more);
                items.push(more);
            }

            chNav = new IndexNav(items, columns());
            if (chNav.items.length) chNav.focus(0, true);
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

        // ---- действия --------------------------------------------------------
        function onEnter(chan) {
            if (!chan) return;
            playChannel({ playlist: visibleChannels() }, chan, null);
        }

        function onLong(chan) {
            if (!chan) return;

            logInfo('Открыто меню канала', { channel: chan.name, sources: chan.sources.length, archive: archiveDays(chan) });

            var items = [];
            var current = chosenSource(chan);

            for (var i = 0; i < chan.sources.length; i++) {
                (function (idx) {
                    var s = chan.sources[idx];
                    items.push({
                        title: (idx === current ? '✓ ' : '') + (s.title || chan.name) + (s.dead ? ' · не отвечает' : ''),
                        descr: s.name || s.url,
                        sourceIndex: idx
                    });
                })(i);
            }

            var days = archiveDays(chan);
            var progs = epgFor(chan);

            if (days > 0 && progs) {
                var nowT = nowSec();
                for (var p = progs.length - 1; p >= 0 && items.length < 30; p--) {
                    var prog = progs[p];
                    if (prog.stop > nowT) continue;
                    items.push({
                        title: '⏱ ' + fmtTime(prog.start) + ' · ' + prog.title,
                        descr: 'Архив: ' + chan.name,
                        prog: prog
                    });
                }
            }

            if (items.length === 1) {
                logDebug('У канала один источник и нет архива', { channel: chan.name });
                return noty('У канала один источник');
            }

            try {
                var backCtrl = Lampa.Controller.enabled() && Lampa.Controller.enabled().name;
                Lampa.Select.show({
                    title: chan.name + ' — источники',
                    items: items,
                    onSelect: function (item) {
                        if (item.prog) {
                            logInfo('Выбран архив', { channel: chan.name, at: fmtTime(item.prog.start), title: item.prog.title });
                            playChannel({ playlist: visibleChannels() }, chan, item.prog);
                        } else {
                            logInfo('Выбран источник', { channel: chan.name, index: item.sourceIndex, title: chan.sources[item.sourceIndex].title });
                            rememberSource(chan, item.sourceIndex);
                            noty('Источник: ' + (chan.sources[item.sourceIndex].title || ''));
                            playChannel({ playlist: visibleChannels() }, chan, null);
                        }
                        try { Lampa.Controller.toggle(backCtrl || SCREEN); } catch (e) {}
                    },
                    onBack: function () {
                        try { Lampa.Controller.toggle(backCtrl || SCREEN); } catch (e) {}
                    }
                });
            } catch (e2) {
                logError('Не удалось открыть выбор источника', { channel: chan.name, error: e2.message });
                noty('Не удалось открыть выбор источника');
            }
        }

        // ---- зоны навигации --------------------------------------------------
        function toChannels() {
            zone = 'channels';
            if (chNav.items.length) chNav.focus(chNav.index < 0 ? 0 : chNav.index, true);
            else toCats();
        }

        function toCats() {
            zone = 'cats';
            if (catNav.items.length) catNav.focus(catNav.index < 0 ? 0 : catNav.index, true);
        }

        function controller() {
            return {
                toggle: function () { if (zone === 'cats') catNav.focus(catNav.index < 0 ? 0 : catNav.index, true); else chNav.focus(chNav.index < 0 ? 0 : chNav.index, true); },
                update: function () {},
                up: function () {
                    if (zone === 'cats') { if (catNav.move('up') < 0) return; }
                    else if (chNav.move('up') < 0) return;
                },
                down: function () {
                    if (zone === 'cats') { if (catNav.move('down') < 0) return; }
                    else if (chNav.move('down') < 0) {
                        // последний ряд — уходим на «Показать ещё», если есть
                        var last = chNav.items.length - 1;
                        if (chNav.index !== last) chNav.focus(last);
                    }
                },
                left: function () {
                    if (zone === 'channels') {
                        if (chNav.move('left') < 0) toCats();
                    } else {
                        try { Lampa.Controller.toggle('menu'); } catch (e) {}
                    }
                },
                right: function () {
                    if (zone === 'cats') toChannels();
                    else chNav.move('right');
                },
                enter: function () {
                    var el = zone === 'cats' ? catNav.current() : chNav.current();
                    if (el) el.click();
                },
                long: function () {
                    if (zone !== 'channels') return;
                    var el = chNav.current();
                    if (!el) return;
                    var idx = chNav.index;
                    var chan = visibleChannels().slice(0, shown)[idx];
                    if (chan) onLong(chan);
                },
                back: function () {
                    if (zone === 'channels' && activeGroup !== 0) { selectGroup(0); toCats(); return; }
                    if (zone === 'channels') { toCats(); return; }
                    Lampa.Activity.backward();
                }
            };
        }

        // ---- загрузка --------------------------------------------------------
        function startCats() {
            activeGroup = 0;
            buildCats();
            buildChannels();
            toCats();
        }

        function applyCheckResults() {
            var hideDead = readFlag('iptv_hide_dead', true);
            var deadList = [];
            var aliveList = [];

            // запоминаем состояние каждого источника (мёртвые — в конец списка источников)
            var deadMap = store(K.dead, {}) || {};
            var nowTs = nowSec();
            var dirty = false;

            for (var mi = 0; mi < model.length; mi++) {
                for (var mj = 0; mj < model[mi].channels.length; mj++) {
                    var srcs = model[mi].channels[mj].sources;
                    for (var sk = 0; sk < srcs.length; sk++) {
                        if (srcs[sk].dead && !deadMap[srcs[sk].url]) {
                            deadMap[srcs[sk].url] = nowTs;
                            dirty = true;
                        } else if (!srcs[sk].dead && deadMap[srcs[sk].url]) {
                            delete deadMap[srcs[sk].url];
                            dirty = true;
                        }
                    }
                }
            }

            if (dirty) save(K.dead, deadMap);

            for (var i = 0; i < model.length; i++) {
                var list = model[i].channels;
                var kept = [];
                for (var j = 0; j < list.length; j++) {
                    var chan = list[j];
                    var alive = chan.sources.filter(function (s) { return !s.dead; });
                    if (!alive.length) {
                        deadList.push(chan);
                        if (!hideDead) kept.push(chan);
                    } else {
                        aliveList.push(chan);
                        kept.push(chan);
                    }
                }
                model[i].channels = kept;
            }

            // защита: если «мертвым» оказалось почти всё — это блокировка проверки, возвращаем как было
            if (deadList.length && deadList.length > aliveList.length * 4) {
                noty('Проверка каналов заблокирована (CORS). Каналы оставлены в списке');
                return false;
            }

            if (deadList.length && hideDead) {
                noty('Скрыто нерабочих каналов: ' + deadList.length);

                var now = nowSec();
                var map = store(K.dead, {}) || {};
                for (var d = 0; d < deadList.length; d++) {
                    for (var s = 0; s < deadList[d].sources.length; s++) map[deadList[d].sources[s].url] = now;
                }
                save(K.dead, map);
                return true;
            }

            return false;
        }

        function runCheck() {
            if (!readFlag('iptv_check_channels', true)) return;

            var all = [];
            for (var i = 0; i < model.length; i++) {
                for (var j = 0; j < model[i].channels.length; j++) {
                    var ch = model[i].channels[j];
                    for (var s = 0; s < ch.sources.length; s++) {
                        if (!ch.sources[s].dead) all.push(ch.sources[s]);
                    }
                }
            }

            if (!all.length) return;

            // не проверяем всё сразу — только первые 400 источников, остальное по требованию
            all = all.slice(0, 400);

            logInfo('Старт проверки каналов', { checked: all.length });
            checkTotal = all.length;
            setStatus('Проверка каналов: 0 / ' + all.length);
            checkAbort = checkChannels(all, function (done, total) {
                setStatus('Проверка каналов: ' + done + ' / ' + total);
            }, function () {
                checkTotal = 0;
                var changed = applyCheckResults();
                if (changed) {
                    buildCats();
                    buildChannels();
                    toCats();
                }
                applyStatus();
            });
        }

        function epgMb(bytes) {
            return (Math.round(bytes / 104857.6) / 10).toFixed(1).replace('.', ',') + ' МБ';
        }

        function loadEpg(force) {
            if (!readFlag('iptv_show_epg', true)) return;
            if (epgLoading) return;

            epgLoading = true;
            var started = nowSec();
            var lastShown = 0;

            loadXmltv({
                force: !!force,
                onProgress: function (loaded) {
                    // показываем, что файл действительно качается (он может быть большой)
                    if (checkTotal) return;
                    if (loaded - lastShown < 512 * 1024) return;
                    lastShown = loaded;
                    setStatus('EPG: скачано ' + epgMb(loaded) + '…');
                }
            }, function (err) {
                epgLoading = false;

                if (err) {
                    logWarn('EPG недоступно, показываем только OTT-программу', { error: err.message, ms: (nowSec() - started) * 1000 });
                    updateOttEpg(visibleChannels().slice(0, shown));
                    applyStatus();
                    return;
                }

                updateEpgLabels();
                updateOttEpg(visibleChannels().slice(0, shown));
                applyStatus();
            });
        }

        // кнопка «Обновить EPG» на экране каналов
        var lastEpgRefresh = 0;

        function refreshEpgNow() {
            var stamp = Date.now();

            // защита от двойного события (click + hover:enter) и лишних нажатий
            if (epgLoading || stamp - lastEpgRefresh < 1000) return;
            lastEpgRefresh = stamp;

            if (!epgSources().length) {
                logWarn('Обновление EPG: источники не заданы');
                return noty('Добавьте источник EPG: Настройки → IPTV → Программа передач');
            }

            logInfo('EPG: ручное обновление');
            noty('Обновляем программу передач…');

            epgLoading = true;
            var lastShown = 0;

            refreshEpg(function (err) {
                epgLoading = false;

                if (err) {
                    logWarn('EPG не обновлено с экрана каналов', { error: err.message });
                    noty('EPG не обновлено: ' + (err.message || 'ошибка'));
                    applyStatus();
                    return;
                }

                updateEpgLabels();
                applyStatus();

                var channels = countKeys(epgState.byId);
                if (!channels) noty('EPG обновлено, но программы для каналов не нашлось');
                else noty('EPG обновлено: ' + channels + ' каналов');
            }, {
                onProgress: function (loaded) {
                    if (checkTotal) return;
                    if (loaded - lastShown < 512 * 1024) return;
                    lastShown = loaded;
                    setStatus('EPG: скачано ' + epgMb(loaded) + '…');
                }
            });
        }

        var ottEpgCache = {};

        function updateOttEpg(list) {
            var limit = 0;

            for (var i = 0; i < list.length && i < 24; i++) {
                (function (chan) {
                    if (!chan.ottId) return;

                    if (ottEpgCache[chan.ottId] !== undefined) {
                        if (ottEpgCache[chan.ottId]) chan.nowText = ottEpgCache[chan.ottId];
                        return;
                    }

                    if (limit++ > 8) return;

                    ottEpg(chan.ottId, function (err, progs) {
                        if (err || !progs || !progs.length) return;
                        var prog = programmeNow(progs);
                        if (!prog) return;
                        chan.nowText = fmtTime(prog.start) + ' ' + prog.title;
                        ottEpgCache[chan.ottId] = chan.nowText;
                        var cards = grid.querySelectorAll('.iptv-ch');
                        for (var c = 0; c < cards.length; c++) {
                            var el = cards[c];
                            var idx = Number(el.getAttribute('data-index'));
                            if (idx !== i) continue;
                            var nowEl = el.querySelector('.iptv-ch__now');
                            if (nowEl) nowEl.textContent = chan.nowText;
                        }
                    });
                })(list[i]);
            }
        }

        function updateEpgLabels() {
            if (!epgState.at && !countKeys(epgState.byId)) {
                updateOttEpg(visibleChannels().slice(0, shown));
                return;
            }

            var cards = grid.querySelectorAll('.iptv-ch');
            var list = visibleChannels().slice(0, shown);

            for (var i = 0; i < cards.length && i < list.length; i++) {
                var chan = list[i];
                var nowEl = cards[i].querySelector('.iptv-ch__now');
                if (!nowEl) continue;

                var progs = epgFor(chan);
                var prog = programmeNow(progs);
                var next = programmeNext(progs);

                if (prog) {
                    chan.nowText = fmtTime(prog.start) + ' ' + prog.title;
                } else if (next) {
                    chan.nowText = 'Далее: ' + fmtTime(next.start) + ' ' + next.title;
                } else {
                    chan.nowText = '';
                }
                nowEl.textContent = chan.nowText;
            }
        }

        // ---- жизненный цикл компонента --------------------------------------
        this.create = function () {
            logInfo('Открыт экран IPTV');
            injectStyles();

            html.className = 'iptv-screen';

            var head = document.createElement('div');
            head.className = 'iptv-head';

            var title = document.createElement('div');
            title.className = 'iptv-title';
            title.textContent = 'IPTV';

            headStatus.className = 'iptv-status';

            var hint = document.createElement('div');
            hint.className = 'iptv-hint';
            hint.textContent = 'OK — смотреть · удерживайте OK — источники и архив · 🔄 в списке категорий — обновить EPG';

            head.appendChild(title);
            head.appendChild(headStatus);
            head.appendChild(hint);

            var body = document.createElement('div');
            body.className = 'iptv-body';

            catsBox.className = 'iptv-cats';
            grid.className = 'iptv-main iptv-grid';

            body.appendChild(catsBox);
            body.appendChild(grid);

            html.appendChild(head);
            html.appendChild(body);

            setStatus('Загрузка плейлистов…');

            loadChannels(function (channels, failed) {
                if (failed && failed.length) noty('Не загрузились: ' + failed.join(', '));

                if (!channels.length) {
                    logWarn('Каналы не загрузились — экран пуст', { failed: failed });

                    var playlists = getPlaylists().filter(function (p) { return p.enabled !== false; });
                    setStatus(playlists.length ? 'Плейлисты не загрузились' : 'Плейлистов нет');

                    grid.innerHTML = '';
                    var empty = document.createElement('div');
                    empty.className = 'iptv-empty';
                    empty.innerHTML = (playlists.length
                        ? 'Плейлисты не загрузились. Проверьте интернет или добавьте другой плейлист:'
                        : 'Плейлистов нет. Добавьте ссылку на плейлист:')
                        + '<br>Настройки → IPTV → Плейлисты.';

                    grid.appendChild(empty);
                    activityLoader(false);
                    activityToggle();
                    return;
                }

                model = buildModel(channels, { merge: readFlag('iptv_merge_dupes', true) });

                logInfo('Модель каналов собрана', {
                    channels: channelCount(model),
                    categories: model.length,
                    sources: channels.length
                });

                setStatus('Каналов: ' + channelCount(model) + ' · категорий: ' + model.length + ' · источников: ' + channels.length);

                startCats();
                runCheck();
                loadEpg();

                activityLoader(false);
                activityToggle();
            });
        };

        this.start = function () {
            applyAppearance();
            view_ = view();

            Lampa.Controller.add(SCREEN, controller());
            Lampa.Controller.toggle(SCREEN);
        };

        this.pause = function () {};
        this.stop = function () {
            if (checkAbort) { try { checkAbort(); } catch (e) {} checkAbort = null; }
        };
        this.render = function (js) { return js ? html : (window.$ ? $(html) : html); };
        this.destroy = function () {
            logDebug('Экран IPTV закрыт');
            if (checkAbort) { try { checkAbort(); } catch (e) {} checkAbort = null; }
            if (html.parentNode) html.parentNode.removeChild(html);
        };

        // для отладки/тестов
        _this.model = function () { return model; };
        _this.channels = function () { return visibleChannels(); };
    }

    // =========================================================================
    // УПРАВЛЕНИЕ ПЛЕЙЛИСТАМИ
    // =========================================================================
    function addPlaylist(name, url, cb) {
        if (!url || !/^https?:\/\//i.test(url)) {
            logWarn('Попытка добавить плейлист без ссылки', { name: name });
            noty('Нужна ссылка на плейлист (http…)');
            if (cb) cb(false);
            return false;
        }

        var list = ensurePlaylists();
        for (var i = 0; i < list.length; i++) {
            if (list[i].url === url) {
                logWarn('Плейлист уже есть в списке', { name: name });
                noty('Такой плейлист уже добавлен');
                if (cb) cb(false);
                return false;
            }
        }

        list.push({
            id: 'u_' + Date.now(),
            name: name || safeHost(url) || 'Мой плейлист',
            url: url,
            enabled: true
        });
        setPlaylists(list);
        logInfo('Плейлист добавлен', { name: name, host: safeHost(url), total: list.length });
        noty('Плейлист добавлен');
        if (cb) cb(true);
        return true;
    }

    function removePlaylist(id) {
        var list = ensurePlaylists();
        var kept = [];

        for (var i = 0; i < list.length; i++) {
            if (list[i].id === id) {
                logInfo('Плейлист удалён', { name: list[i].name, host: safeHost(list[i].url) });
                continue;
            }
            kept.push(list[i]);
        }

        setPlaylists(kept);
        noty('Плейлист удалён');
    }

    function togglePlaylist(id) {
        var list = ensurePlaylists();

        for (var i = 0; i < list.length; i++) {
            if (list[i].id !== id) continue;
            list[i].enabled = list[i].enabled === false;
            logInfo('Плейлист ' + (list[i].enabled ? 'включён' : 'отключён') + ': ' + list[i].name,
                { host: safeHost(list[i].url) });
            noty((list[i].enabled ? 'Включён: ' : 'Отключён: ') + list[i].name);
            break;
        }

        setPlaylists(list);
    }

    // Активный контроллер: нужен, чтобы вернуть управление после закрытия меню
    function controllerName() {
        try {
            var enabled = Lampa.Controller.enabled();
            if (enabled && enabled.name) return enabled.name;
        } catch (e) {}
        return 'settings_component';
    }

    function toggleController(name) {
        try { Lampa.Controller.toggle(name || 'settings_component'); } catch (e) {}
    }

    /**
     * Меню на Lampa.Select.
     *
     * Lampa при выборе пункта прячет селект, но контроллер оставляет 'select',
     * а выбор закрывает всю ветку вложенных селектов. Поэтому корневой контроллер
     * запоминается ДО первого show и возвращается вручную, иначе экран настроек
     * перестаёт реагировать на кнопки («не сворачивается»).
     *
     * handler может вернуть строку 'keep' — значит он сам открыл вложенное меню
     * или окно ввода и восстанавливать управление пока не нужно.
     */
    function showSelect(title, items, handler, rootController) {
        var root = rootController || controllerName();
        var isRoot = !rootController;

        try {
            Lampa.Select.show({
                title: title,
                items: items,
                onSelect: function (item) {
                    var result;

                    try { result = handler(item, root); } catch (e) {
                        logError('Ошибка в меню: ' + title, { error: e.message });
                    }

                    if (result === 'keep') return;

                    toggleController(root);
                },
                onBack: function () {
                    // закрытие вложенного меню само возвращает родительский селект
                    toggleController(isRoot ? root : 'select');
                }
            });

            return true;
        } catch (e) {
            logError('Не удалось открыть список: ' + title, { error: e.message });
            noty('Список недоступен');
            toggleController(root);
            return false;
        }
    }

    function playlistMenu() {
        var list = ensurePlaylists();
        logInfo('Открыто меню плейлистов', { count: list.length });

        var items = [];
        for (var i = 0; i < list.length; i++) {
            (function (pl) {
                items.push({
                    title: (pl.enabled !== false ? '✓ ' : '✕ ') + pl.name,
                    descr: pl.url,
                    playlistId: pl.id
                });
            })(list[i]);
        }

        items.push({ title: '➕ Добавить по ссылке', descr: 'Вставьте адрес m3u/m3u8', action: 'add' });
        items.push({ title: '📲 Добавить с телефона', action: 'phone' });
        if (list.length) items.push({ title: '🗑 Удалить плейлист', action: 'remove' });
        items.push({ title: '♻️ Вернуть плейлист по умолчанию', action: 'reset' });

        showSelect('Плейлисты', items, function (item, root) {
            if (item.action === 'add') { addByUrl(root); return 'keep'; }
            if (item.action === 'phone') { addFromPhone(root); return 'keep'; }

            if (item.action === 'remove') {
                var removeItems = [];
                for (var r = 0; r < list.length; r++) {
                    removeItems.push({ title: '🗑 ' + list[r].name, descr: list[r].url, playlistId: list[r].id });
                }
                showSelect('Удалить плейлист', removeItems, function (sel) {
                    removePlaylist(sel.playlistId);
                }, root);
                return 'keep';
            }

            if (item.action === 'reset') return resetPlaylists();

            togglePlaylist(item.playlistId);
        });
    }

    function resetPlaylists() {
        var list = ensurePlaylists();
        var added = [];

        for (var i = 0; i < DEFAULT_PLAYLISTS.length; i++) {
            var def = DEFAULT_PLAYLISTS[i];
            var exists = false;

            for (var j = 0; j < list.length; j++) if (list[j].url === def.url) { exists = true; break; }

            if (!exists) {
                added.push({ id: def.id, name: def.name, url: def.url, enabled: true });
            }
        }

        if (!added.length) return noty('Плейлист по умолчанию уже в списке');

        setPlaylists(list.concat(added));
        logInfo('Плейлист по умолчанию добавлен', { count: added.length });
        noty('Добавлен плейлист по умолчанию');
    }

    function addByUrl(rootController) {
        var root = rootController || controllerName();

        // сначала возвращаем управление настройкам: иначе Lampa запомнит 'select'
        // и после ввода клавиши перестанут работать
        toggleController(root);

        try {
            Lampa.Input.edit({
                title: 'Ссылка на плейлист',
                value: '',
                free: true,
                nosave: true
            }, function (value) {
                toggleController(root);

                if (!value) return;
                var url = String(value).trim();
                addPlaylist(safeHost(url) || 'Мой плейлист', url);
            });
        } catch (e) {
            noty('Ввод недоступен');
            toggleController(root);
        }
    }

    // ---- управление источниками EPG -------------------------------------------
    function addEpgSource(name, url) {
        if (!url || !/^https?:\/\//i.test(url)) {
            noty('Нужна ссылка на EPG (http…)');
            return false;
        }

        var list = ensureEpgList();
        for (var i = 0; i < list.length; i++) {
            if (list[i].url === url) {
                noty('Такой EPG уже добавлен');
                return false;
            }
        }

        list.push({
            id: 'e_' + Date.now(),
            name: name || ('EPG · ' + safeHost(url)),
            url: url,
            enabled: true
        });

        setEpgList(list);
        logInfo('EPG источник добавлен', { name: name, host: safeHost(url), total: list.length });
        noty('Источник EPG добавлен');
        return true;
    }

    function removeEpgSource(id) {
        var list = ensureEpgList();
        var kept = [];

        for (var i = 0; i < list.length; i++) {
            if (list[i].id === id) {
                logInfo('EPG источник удалён', { name: list[i].name, host: safeHost(list[i].url) });
                continue;
            }
            kept.push(list[i]);
        }

        setEpgList(kept);
        noty('Источник EPG удалён');
    }

    function toggleEpgSource(id) {
        var list = ensureEpgList();

        for (var i = 0; i < list.length; i++) {
            if (list[i].id !== id) continue;
            list[i].enabled = list[i].enabled === false;
            logInfo('EPG источник ' + (list[i].enabled ? 'включён' : 'отключён') + ': ' + list[i].name);
            noty((list[i].enabled ? 'Включён: ' : 'Отключён: ') + list[i].name);
            break;
        }

        setEpgList(list);
    }

    function addEpgByUrl(rootController) {
        var root = rootController || controllerName();
        toggleController(root);

        try {
            Lampa.Input.edit({
                title: 'Ссылка на EPG (xml или xml.gz)',
                value: '',
                free: true,
                nosave: true
            }, function (value) {
                toggleController(root);

                if (!value) return;
                var url = String(value).trim();
                addEpgSource('EPG · ' + safeHost(url), url);
            });
        } catch (e) {
            noty('Ввод недоступен');
            toggleController(root);
        }
    }

    function resetEpgSources() {
        var list = ensureEpgList();
        var added = [];

        for (var i = 0; i < DEFAULT_EPG.length; i++) {
            var def = DEFAULT_EPG[i];
            var exists = false;

            for (var j = 0; j < list.length; j++) if (list[j].url === def.url) { exists = true; break; }

            if (!exists) added.push({ id: def.id, name: def.name, url: def.url, enabled: true });
        }

        if (!added.length) return noty('EPG по умолчанию уже в списке');

        setEpgList(list.concat(added));
        noty('Добавлен EPG по умолчанию');
    }

    function epgUpdatedText() {
        var info = epgInfo();
        if (!info.at) return 'ещё не загружалась';

        var d = new Date(info.at * 1000);
        return 'обновлено ' + pad2(d.getDate()) + '.' + pad2(d.getMonth() + 1) + ' '
            + pad2(d.getHours()) + ':' + pad2(d.getMinutes())
            + (info.channels ? ', каналов: ' + info.channels : '');
    }

    function epgMenu() {
        var list = ensureEpgList();
        logInfo('Открыто меню EPG', { count: list.length, loaded: epgState.loaded });

        var items = [];
        for (var i = 0; i < list.length; i++) {
            (function (src) {
                items.push({
                    title: (src.enabled !== false ? '✓ ' : '✕ ') + src.name,
                    descr: src.url,
                    epgId: src.id
                });
            })(list[i]);
        }

        items.push({ title: '🔄 Обновить EPG сейчас', descr: epgUpdatedText(), action: 'refresh' });
        items.push({ title: '➕ Добавить ссылку на EPG', action: 'add' });
        if (list.length) items.push({ title: '🗑 Удалить источник', action: 'remove' });
        items.push({ title: '♻️ Вернуть EPG по умолчанию', action: 'reset' });

        showSelect('Программа передач (EPG)', items, function (item, root) {
            if (item.action === 'refresh') { refreshEpgFromSettings(root); return 'keep'; }
            if (item.action === 'add') { addEpgByUrl(root); return 'keep'; }

            if (item.action === 'remove') {
                var removeItems = [];
                for (var r = 0; r < list.length; r++) {
                    removeItems.push({ title: '🗑 ' + list[r].name, descr: list[r].url, epgId: list[r].id });
                }
                showSelect('Удалить источник EPG', removeItems, function (sel) {
                    removeEpgSource(sel.epgId);
                }, root);
                return 'keep';
            }

            if (item.action === 'reset') return resetEpgSources();

            toggleEpgSource(item.epgId);
        });
    }

    // ---- диагностика EPG ------------------------------------------------------
    function showInfoModal(title, lines, rootController) {
        var root = rootController || controllerName();
        var html = '<div style="padding:1em 1.4em;line-height:1.6;word-break:break-word">' + lines.join('<br>') + '</div>';

        try {
            Lampa.Modal.open({
                title: title,
                html: html,
                size: 'large',
                buttons: [{
                    name: 'Закрыть',
                    onSelect: function () {
                        try { Lampa.Modal.close(); } catch (e) {}
                        toggleController(root);
                    }
                }]
            });
        } catch (e) {
            noty(title + ': проверка завершена (подробности в журнале)');
            toggleController(root);
        }
    }

    // «Проверить EPG»: пробуем все способы и показываем, что именно не работает
    function epgDiagnose(rootController) {
        var root = rootController || controllerName();
        toggleController(root);

        var sources = epgSources();
        var lines = [];

        lines.push('Источников EPG: <b>' + sources.length + '</b>');

        if (!sources.length) {
            lines.push('Список пуст — добавьте ссылку в «Источники EPG».');
            return showInfoModal('Проверка EPG', lines, root);
        }

        var source = sources[0];
        var url = source.url;

        lines.push('Источник: ' + esc(source.name));
        lines.push('<span style="opacity:.7">' + esc(url) + '</span>');
        lines.push('');

        noty('Проверяем EPG…');
        logInfo('EPG: диагностика', { host: safeHost(url) });

        // проверяем всё, независимо от выбранного способа
        var order = [];
        if (customProxyPrefix()) order.push('custom');
        for (var o = 0; o < EPG_PROXY_ORDER.length; o++) order.push(EPG_PROXY_ORDER[o]);

        var index = 0;
        var results = [];
        var started = Date.now();

        function step() {
            if (index >= order.length) return finish();

            var id = order[index++];
            var t0 = Date.now();

            var timeout = id === 'direct' ? EPG_DIRECT_TIMEOUT : EPG_PROXY_TIMEOUT;

            httpGet(EPG_PROXIES[id].build(url), { timeout: timeout, binary: true }, function (err, status, text, bytes) {
                var ms = Date.now() - t0;
                var ok = !err && status < 400 && bytes && bytes.length;
                var detail;

                if (ok) {
                    var gz = isGzipBytes(bytes);
                    var xml = !gz && looksLikeXml(bytes);
                    detail = '✅ ' + (Math.round(bytes.length / 104857.6) / 10).toFixed(1) + ' МБ, '
                        + (gz ? 'gzip' : (xml ? 'XML' : 'неизвестный формат')) + ', ' + ms + ' мс';
                } else {
                    detail = '❌ ' + httpFailReason(err, status) + ', ' + ms + ' мс';
                }

                results.push({ name: EPG_PROXIES[id].name, ok: ok, text: detail });
                step();
            });
        }

        function finish() {
            for (var i = 0; i < results.length; i++) {
                lines.push('<b>' + results[i].name + '</b>: ' + results[i].text);
            }

            lines.push('');
            lines.push('Всего: ' + Math.round((Date.now() - started) / 1000) + ' с');

            var working = null;
            for (var j = 0; j < results.length; j++) if (results[j].ok && !working) working = results[j];

            if (binaryMode === 'text') {
                lines.push('Устройство не умеет arraybuffer — ответы читаются построчно (это нормально).');
            }

            if (working) {
                lines.push('Рабочий способ: <b>' + working.name + '</b> — он и будет использоваться.');
            } else {
                lines.push('Ни один способ не сработал. Проверьте адрес EPG и интернет, '
                    + 'а если сеть закрыта — впишите свой прокси в «Свой прокси для EPG».');
            }

            logInfo('EPG: диагностика завершена', {
                direct: results[0] ? results[0].ok : false,
                working: working ? working.name : null
            });

            toggleController(root);
            showInfoModal('Проверка EPG', lines, root);
        }

        step();
    }

    // «Обновить EPG» из настроек
    function refreshEpgFromSettings(rootController) {
        var root = rootController || controllerName();
        toggleController(root);

        noty('Обновляем EPG…');
        logInfo('EPG: обновление из настроек');
        logDebug('EPG: запрос с экрана настроек', { controller: root });

        refreshEpg(function (err) {
            toggleController(root);

            if (err) {
                logWarn('EPG не обновлено из настроек', { error: err.message });
                return noty('EPG не обновлено: ' + (err.message || 'ошибка'));
            }

            var channels = countKeys(epgState.byId);
            noty(channels ? 'EPG обновлено: ' + channels + ' каналов' : 'EPG обновлено, программы не найдено');
        });
    }

    function addFromPhone(rootController) {
        var root = rootController || controllerName();
        var url = store(K.phone, '');

        toggleController(root);

        if (url) {
            if (addPlaylist('С телефона', String(url).trim())) save(K.phone, '');
            return;
        }

        var text = 'На телефоне откройте Lampa с тем же аккаунтом (синхронизация настроек включена), '
            + 'зайдите в Настройки → IPTV → «Плейлист с телефона» и вставьте ссылку. '
            + 'Она появится здесь через несколько секунд.';

        try {
            Lampa.Modal.open({
                title: 'Плейлист с телефона',
                html: '<div style="padding:1em 1.4em;line-height:1.5">' + esc(text) + '</div>',
                size: 'large',
                buttons: [
                    {
                        name: 'Проверить ещё раз',
                        onSelect: function () {
                            try { Lampa.Modal.close(); } catch (e1) {}
                            toggleController(root);
                            setTimeout(function () { addFromPhone(root); }, 300);
                        }
                    },
                    {
                        name: 'Ввести ссылку здесь',
                        onSelect: function () {
                            try { Lampa.Modal.close(); } catch (e1) {}
                            addByUrl(root);
                        }
                    },
                    {
                        name: 'Закрыть',
                        onSelect: function () {
                            try { Lampa.Modal.close(); } catch (e1) {}
                            toggleController(root);
                        }
                    }
                ]
            });
        } catch (e) {
            noty(text);
            toggleController(root);
        }
    }

    function phoneModeInput(rootController) {
        var root = rootController || controllerName();
        toggleController(root);

        try {
            Lampa.Input.edit({
                title: 'Ссылка на плейлист (отправится на телевизор)',
                value: '',
                free: true,
                nosave: true
            }, function (value) {
                toggleController(root);
                if (!value) return;

                logInfo('Плейлист отправлен с телефона', { host: safeHost(value) });
                save(K.phone, String(value).trim(), true);
                noty('Ссылка отправлена на телевизор');
            });
        } catch (e) {
            noty('Ввод недоступен');
            toggleController(root);
        }
    }

    // =========================================================================
    // НАСТРОЙКИ
    // =========================================================================
    function registerSettings() {
        Lampa.SettingsApi.addComponent({
            component: 'iptv',
            name: 'IPTV',
            icon: '<svg width="39" height="39" viewBox="0 0 39 39" fill="none" xmlns="http://www.w3.org/2000/svg">'
                + '<rect x="3" y="9" width="33" height="22" rx="4" stroke="white" stroke-width="3"/>'
                + '<path d="M13 5l7 5 7-5" stroke="white" stroke-width="3" stroke-linecap="round"/>'
                + '<circle cx="19.5" cy="20" r="4" fill="white"/>'
                + '</svg>',
            after: 'interface'
        });

        Lampa.SettingsApi.addParam({
            component: 'iptv',
            param: { name: 'iptv_open', type: 'button' },
            field: {
                name: 'Открыть IPTV',
                description: 'Список категорий и каналов'
            },
            onChange: function () { openIptv(); }
        });

        Lampa.SettingsApi.addParam({
            component: 'iptv',
            param: { name: 'iptv_playlists', type: 'button' },
            field: {
                name: 'Плейлисты',
                description: 'Список ссылок: включить, добавить свою или получить с телефона'
            },
            onChange: function () { playlistMenu(); }
        });

        Lampa.SettingsApi.addParam({
            component: 'iptv',
            param: { type: 'title' },
            field: { name: 'Каналы' }
        });

        Lampa.SettingsApi.addParam({
            component: 'iptv',
            param: { name: 'iptv_check_channels', type: 'trigger', 'default': true },
            field: {
                name: 'Проверять каналы при запуске',
                description: 'Проверяет отклик потоков и сразу убирает нерабочие'
            },
            onChange: function (value) {
                logInfo('Проверка каналов при запуске: ' + (value === true || value === 'true' ? 'вкл' : 'выкл'));
            }
        });

        Lampa.SettingsApi.addParam({
            component: 'iptv',
            param: { name: 'iptv_hide_dead', type: 'trigger', 'default': true },
            field: {
                name: 'Скрывать нерабочие каналы',
                description: 'Если проверка показала ошибку — канал не показывается'
            },
            onChange: function (value) {
                logInfo('Скрывать нерабочие каналы: ' + (value === true || value === 'true' ? 'вкл' : 'выкл'));
            }
        });

        Lampa.SettingsApi.addParam({
            component: 'iptv',
            param: { name: 'iptv_merge_dupes', type: 'trigger', 'default': true },
            field: {
                name: 'Склеивать одинаковые каналы',
                description: 'ТНТ HD и ТНТ станут одним каналом ТНТ с числом источников. Долгое OK — выбор источника'
            },
            onChange: function (value) {
                logInfo('Склейка одинаковых каналов: ' + (value === true || value === 'true' ? 'вкл' : 'выкл'));
            }
        });

        Lampa.SettingsApi.addParam({
            component: 'iptv',
            param: { type: 'title' },
            field: { name: 'Программа передач' }
        });

        Lampa.SettingsApi.addParam({
            component: 'iptv',
            param: { name: 'iptv_show_epg', type: 'trigger', 'default': true },
            field: {
                name: 'Показывать «сейчас в эфире»',
                description: 'Строка под названием канала'
            },
            onChange: function (value) {
                logInfo('Программа «сейчас в эфире»: ' + (value === true || value === 'true' ? 'вкл' : 'выкл'));
            }
        });

        Lampa.SettingsApi.addParam({
            component: 'iptv',
            param: { name: 'iptv_epg_sources', type: 'button' },
            field: {
                name: 'Источники EPG',
                description: 'Добавить ссылку на программу (xml или xml.gz), включить и выключить источники'
            },
            onChange: function () { epgMenu(); }
        });

        Lampa.SettingsApi.addParam({
            component: 'iptv',
            param: { name: 'iptv_epg_refresh', type: 'button' },
            field: {
                name: 'Обновить EPG',
                description: 'Скачать программу передач заново'
            },
            onChange: function () { refreshEpgFromSettings(); }
        });

        Lampa.SettingsApi.addParam({
            component: 'iptv',
            param: {
                name: 'iptv_epg_proxy',
                type: 'select',
                values: {
                    auto: 'Авто (напрямую, потом прокси)',
                    direct: 'Только напрямую',
                    allorigins: 'AllOrigins',
                    codetabs: 'CodeTabs',
                    corseu: 'cors.eu.org',
                    corsproxy: 'corsproxy.io',
                    custom: 'Свой прокси (поле ниже)'
                },
                'default': 'auto'
            },
            field: {
                name: 'Способ загрузки EPG',
                description: 'Если сервер не отдаёт файл браузеру (CORS), «Авто» сам подберёт прокси и запомнит рабочий'
            },
            onChange: function (value) {
                logInfo('Способ загрузки EPG: ' + value);
            }
        });

        Lampa.SettingsApi.addParam({
            component: 'iptv',
            param: {
                name: 'iptv_epg_proxy_custom',
                type: 'input',
                values: '',
                placeholder: 'https://proxy.example.com/?url={url}',
                'default': ''
            },
            field: {
                name: 'Свой прокси для EPG',
                description: 'Адрес прокси или шаблон с {url}. Если задан, пробуется первым'
            }
        });

        Lampa.SettingsApi.addParam({
            component: 'iptv',
            param: { name: 'iptv_epg_probe', type: 'button' },
            field: {
                name: 'Проверить EPG',
                description: 'Проверить все способы загрузки и показать, что именно не работает'
            },
            onChange: function () { epgDiagnose(); }
        });

        Lampa.SettingsApi.addParam({
            component: 'iptv',
            param: { name: 'iptv_epg_from_playlist', type: 'trigger', 'default': false },
            field: {
                name: 'Брать EPG из плейлиста',
                description: 'Адреса из строки url-tvg в шапке плейлиста. Может замедлить загрузку — источников станет больше'
            },
            onChange: function (value) {
                logInfo('EPG из плейлиста: ' + (value === true || value === 'true' ? 'вкл' : 'выкл'));
            }
        });

        Lampa.SettingsApi.addParam({
            component: 'iptv',
            param: { type: 'title' },
            field: { name: 'OTT-провайдер (Xtream Codes) — программа и архив' }
        });

        Lampa.SettingsApi.addParam({
            component: 'iptv',
            param: { name: 'iptv_ott_server', type: 'input', values: '', placeholder: 'http://tv.example.com:8080', 'default': '' },
            field: { name: 'Адрес сервера', description: 'Например http://tv.example.com:8080' },
            onChange: saveOtt
        });

        Lampa.SettingsApi.addParam({
            component: 'iptv',
            param: { name: 'iptv_ott_user', type: 'input', values: '', placeholder: '', 'default': '' },
            field: { name: 'Логин' },
            onChange: saveOtt
        });

        Lampa.SettingsApi.addParam({
            component: 'iptv',
            param: { name: 'iptv_ott_pass', type: 'input', values: '', placeholder: '', 'default': '' },
            field: { name: 'Пароль' },
            onChange: saveOtt
        });

        Lampa.SettingsApi.addParam({
            component: 'iptv',
            param: { name: 'iptv_ott_test', type: 'button' },
            field: { name: 'Проверить подключение' },
            onChange: function () {
                ottApi('get_live_categories', {}, function (err, data) {
                    if (err || !data || !data.length) return noty('OTT: подключиться не удалось');
                    noty('OTT: подключено, категорий — ' + data.length);
                });
            }
        });

        Lampa.SettingsApi.addParam({
            component: 'iptv',
            param: { type: 'title' },
            field: { name: 'Обслуживание' }
        });

        Lampa.SettingsApi.addParam({
            component: 'iptv',
            param: { name: 'iptv_clear_dead', type: 'button' },
            field: {
                name: 'Забыть результаты проверки',
                description: 'Снова показать каналы, спрятанные после проверки'
            },
            onChange: function () {
                save(K.dead, {});
                save(K.checkCache, {});
                noty('Результаты проверки сброшены');
            }
        });

        Lampa.SettingsApi.addParam({
            component: 'iptv',
            param: { name: 'iptv_forget_epg', type: 'button' },
            field: {
                name: 'Забыть загруженный EPG',
                description: 'Очистить программу из памяти и скачать её заново при следующем открытии'
            },
            onChange: function () {
                epgState = { at: 0, byId: {}, byName: {}, sig: '', sources: 0, loaded: 0, epoch: epgState.epoch + 1 };
                save(K.epgMeta, {});
                noty('Программа передач сброшена');
            }
        });

        // ---- внешний вид ----
        Lampa.SettingsApi.addComponent({
            component: 'iptv_view',
            name: 'IPTV: внешний вид',
            icon: '<svg width="39" height="39" viewBox="0 0 39 39" fill="none" xmlns="http://www.w3.org/2000/svg">'
                + '<circle cx="19.5" cy="19.5" r="15" stroke="white" stroke-width="3"/>'
                + '<path d="M19.5 12v8l6 3" stroke="white" stroke-width="3" stroke-linecap="round"/>'
                + '</svg>',
            after: 'iptv'
        });

        var sizeValues = {};
        for (var s in SIZES) if (Object.prototype.hasOwnProperty.call(SIZES, s)) sizeValues[s] = SIZES[s].name;

        Lampa.SettingsApi.addParam({
            component: 'iptv_view',
            param: {
                name: 'iptv_view_size',
                type: 'select',
                values: sizeValues,
                'default': 'normal'
            },
            field: {
                name: 'Размер карточек',
                description: '«Плотно» — больше каналов на экране, «Крупно» — лучше видно с дивана'
            },
            onChange: function (value) {
                var v = view(); v.size = value; save(K.view, v); applyAppearance();
            }
        });

        Lampa.SettingsApi.addParam({
            component: 'iptv_view',
            param: { name: 'iptv_view_logos', type: 'trigger', 'default': true },
            field: { name: 'Показывать логотипы каналов', description: 'Если логотипов нет — показывается первая буква' },
            onChange: function (value) {
                var v = view(); v.logos = value === true || value === 'true'; save(K.view, v); applyAppearance();
            }
        });

        Lampa.SettingsApi.addParam({
            component: 'iptv_view',
            param: { name: 'iptv_view_epg', type: 'trigger', 'default': true },
            field: { name: 'Показывать передачу сейчас', description: 'Строка с названием программы под каналом' },
            onChange: function (value) {
                var v = view(); v.epg = value === true || value === 'true'; save(K.view, v); applyAppearance();
            }
        });

        Lampa.SettingsApi.addParam({
            component: 'iptv_view',
            param: { name: 'iptv_view_badge', type: 'trigger', 'default': true },
            field: { name: 'Показывать число источников', description: 'Значок вроде «ТНТ ⁷» — сколько ссылок у канала' },
            onChange: function (value) {
                var v = view(); v.badge = value === true || value === 'true'; save(K.view, v); applyAppearance();
            }
        });

        var accentValues = {};
        for (var a in ACCENTS) if (Object.prototype.hasOwnProperty.call(ACCENTS, a)) accentValues[a] = ACCENTS[a].name;

        Lampa.SettingsApi.addParam({
            component: 'iptv_view',
            param: {
                name: 'iptv_view_accent',
                type: 'select',
                values: accentValues,
                'default': 'auto'
            },
            field: { name: 'Цвет выделения', description: 'Рамка выбранного канала и кнопок' },
            onChange: function (value) {
                var v = view(); v.accent = value; save(K.view, v); applyAppearance();
            }
        });

        Lampa.SettingsApi.addParam({
            component: 'iptv_view',
            param: { name: 'iptv_view_css', type: 'input', values: '', placeholder: '.iptv-ch{background:#123}', 'default': '' },
            field: {
                name: 'Свои стили (CSS)',
                description: 'Для опытных: любой CSS, например .iptv-ch{background:#123}'
            },
            onChange: function (value) {
                var v = view(); v.css = String(value || ''); save(K.view, v); setUserCss(v.css);
            }
        });

        Lampa.SettingsApi.addParam({
            component: 'iptv_view',
            param: { name: 'iptv_view_reset', type: 'button' },
            field: { name: 'Сбросить оформление' },
            onChange: function () {
                save(K.view, {});
                applyAppearance();
                noty('Оформление IPTV сброшено');
            }
        });
    }

    function saveOtt() {
        var cfg = {
            server: String(field('iptv_ott_server', '') || '').trim(),
            user: String(field('iptv_ott_user', '') || '').trim(),
            pass: String(field('iptv_ott_pass', '') || '').trim()
        };
        save(K.ott, cfg);
        logInfo('Настройки OTT сохранены', {
            server: cfg.server ? safeHost(cfg.server) : '(пусто)',
            user: cfg.user ? 'указан' : 'пусто',
            pass: cfg.pass ? 'указан' : 'пусто',
            ready: !!(cfg.server && cfg.user && cfg.pass)
        });
    }

    // =========================================================================
    // ЭКРАН
    // =========================================================================
    function openIptv() {
        logInfo('Открытие IPTV из меню/настроек');
        try {
            Lampa.Activity.push({
                url: '',
                title: 'IPTV',
                component: SCREEN,
                page: 1
            });
        } catch (e) {
            logError('Не удалось открыть IPTV', { error: e.message });
            noty('Не удалось открыть IPTV');
        }
    }

    function tryAddMenu() {
        if (window.__iptv_menu_added__) return true;
        if (!Lampa.Menu || typeof Lampa.Menu.addButton !== 'function') return false;

        Lampa.Menu.addButton(
            '<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">'
            + '<rect x="2" y="6" width="20" height="13" rx="2.5" stroke="currentColor" stroke-width="2"/>'
            + '<path d="M8 3l4 3 4-3" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'
            + '<circle cx="12" cy="12.5" r="2.5" fill="currentColor"/></svg>',
            'IPTV',
            openIptv
        );

        window.__iptv_menu_added__ = true;
        logDebug('Пункт «IPTV» добавлен в главное меню');
        return true;
    }

    // =========================================================================
    // СТАРТ
    // =========================================================================
    function init() {
        if (Lampa.Manifest) {
            Lampa.Manifest.plugins = {
                type: 'other',
                version: PLUGIN_VERSION,
                name: 'IPTV',
                description: 'IPTV с проверкой каналов, склейкой дублей, программой передач и архивом'
            };
        }

        injectStyles();
        applyAppearance();
        registerSettings();

        ensurePlaylists();
        ensureEpgList();

        Lampa.Component.add(SCREEN, IptvListComponent);

        if (!tryAddMenu()) {
            var attempts = 0;
            var timer = setInterval(function () {
                if (tryAddMenu()) {
                    clearInterval(timer);
                    return;
                }
                if (++attempts >= 40) {
                    clearInterval(timer);
                    logWarn('Не удалось добавить «IPTV» в главное меню');
                }
            }, 300);
        }

        // «с телефона»: на телефоне показываем ввод, на ТВ — ожидание
        try {
            Lampa.SettingsApi.addParam({
                component: 'iptv',
                param: { name: 'iptv_phone_input', type: 'button' },
                field: {
                    name: 'Плейлист с телефона',
                    description: 'Введите ссылку здесь — она синхронизируется на телевизор'
                },
                onChange: function () { phoneModeInput(); }
            });
        } catch (e) {}

        try {
            Lampa.Listener.follow('app', function (e) {
                if (e.type === 'ready') applyAppearance();
            });
        } catch (e2) {}

        logInfo('Плагин запущен', {
            version: PLUGIN_VERSION,
            playlists: getPlaylists().length,
            epgSources: getEpgList().length,
            ott: ottReady()
        });
    }

    // публичный мини-API для других плагинов и тестов
    window.IPTV = {
        version: PLUGIN_VERSION,
        parse: parseM3U,
        model: buildModel,
        normName: normName,
        catchupUrl: buildCatchupUrl,
        playlists: {
            list: getPlaylists,
            add: addPlaylist,
            remove: removePlaylist,
            toggle: togglePlaylist,
            reset: resetPlaylists,
            defaults: DEFAULT_PLAYLISTS
        },
        epg: {
            list: getEpgList,
            add: addEpgSource,
            remove: removeEpgSource,
            toggle: toggleEpgSource,
            reset: resetEpgSources,
            defaults: DEFAULT_EPG,
            load: loadXmltv,
            refresh: refreshEpg,
            info: epgInfo,
            forChannel: epgFor
        },
        gunzip: gunzip,
        view: view,
        apply: applyAppearance,
        open: openIptv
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
