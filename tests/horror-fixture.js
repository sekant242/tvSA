/* Lampa mock for the "Ladd Horror" beta test.
 *
 * The mock reproduces the parts of the real Lampa 3.4.9 runtime the plugin
 * touches (Api.list URL building, Maker Category/Line, Select, Modal, Input,
 * Menu, SettingsApi, Storage, Controller, Activity).  Behaviour is copied from
 * yumata/lampa-source@d5e729f so that a plugin bug shows up here the same way
 * it would show up on a real TV.
 */
'use strict';

function createHorrorFixture(win, options) {
    options = options || {};

    const doc = win.document;
    const isTv = options.tv !== false;
    const records = {
        requests: [],      // every Lampa.Network.silent call
        apiLists: [],      // every Lampa.Api.list call
        modals: [],        // opened modals (last one is current)
        selects: [],       // opened select boxes
        inputs: [],        // opened input dialogs
        menu: [],          // menu buttons
        components: {},    // Lampa.Component.add registry
        params: [],        // settings params
        settingsComponents: [],
        background: [],
        router: [],
        notices: [],
        layers: 0,
        activities: [],    // activity stack
        scrollUpdates: [], // вызовы scroll.update() раздела «Ужасы»
        logs: []           // window.LAMPA_LOGS
    };

    /* ------------------------------------------------------------------ *
     *  Tiny jQuery-like helper (the plugin uses $, Menu and Modal)
     * ------------------------------------------------------------------ */
    function Wrapper(nodes) {
        this.nodes = nodes;
        this.length = nodes.length;
    }
    Wrapper.prototype.each = function (fn) {
        this.nodes.forEach(function (node, i) { fn.call(node, i, node); });
        return this;
    };
    Wrapper.prototype.find = function (sel) {
        const found = [];
        this.nodes.forEach(function (node) {
            if (node.querySelectorAll) found.push.apply(found, Array.from(node.querySelectorAll(sel)));
        });
        return new Wrapper(found);
    };
    Wrapper.prototype.text = function (value) {
        if (typeof value === 'undefined') return this.nodes.length ? this.nodes[0].textContent : '';
        this.nodes.forEach(function (node) { node.textContent = value; });
        return this;
    };
    Wrapper.prototype.remove = function () {
        this.nodes.forEach(function (node) { if (node.remove) node.remove(); });
        return this;
    };
    Wrapper.prototype.addClass = function (name) {
        this.nodes.forEach(function (node) { node.classList.add(name); });
        return this;
    };
    Wrapper.prototype.removeClass = function (name) {
        this.nodes.forEach(function (node) { node.classList.remove(name); });
        return this;
    };
    Wrapper.prototype.hasClass = function (name) {
        return this.nodes.length ? this.nodes[0].classList.contains(name) : false;
    };
    Wrapper.prototype.append = function (child) {
        this.nodes.forEach(function (node) {
            if (child instanceof Wrapper) child.nodes.forEach(function (c) { node.appendChild(c); });
            else if (child && child.nodeType) node.appendChild(child);
        });
        return this;
    };
    Wrapper.prototype.html = function (value) {
        if (typeof value === 'undefined') return this.nodes.length ? this.nodes[0].innerHTML : '';
        this.nodes.forEach(function (node) { node.innerHTML = value; });
        return this;
    };
    Wrapper.prototype.on = function (event, fn) {
        this.nodes.forEach(function (node) { node.addEventListener(event.split(' ')[0], fn); });
        return this;
    };
    Wrapper.prototype.get = function (index) { return this.nodes[index]; };

    function $(arg) {
        if (typeof arg === 'string') {
            const source = arg.trim();
            if (source.charAt(0) === '<') {
                const holder = doc.createElement('div');
                holder.innerHTML = source;
                return new Wrapper(Array.from(holder.children));
            }
            return new Wrapper(Array.from(doc.querySelectorAll(source)));
        }
        if (arg instanceof Wrapper) return arg;
        if (arg && arg.nodeType) return new Wrapper([arg]);
        return new Wrapper([]);
    }
    win.$ = $;

    /* ------------------------------------------------------------------ *
     *  Emitter (Lampa.Emit)
     * ------------------------------------------------------------------ */
    function emitter() {
        // Lampa.Emit: modules are objects with on<Event> / only<Event> handlers.
        const components = [];
        return {
            components: components,
            use: function (module) {
                const instance = typeof module === 'function' ? new module(this) : module;
                if (components.indexOf(instance) === -1) components.push(instance);
            },
            unuse: function (module) {
                const index = components.indexOf(module);
                if (index >= 0) components.splice(index, 1);
            },
            has: function (module) {
                return components.some(c => c === module || (typeof module === 'function' && c instanceof module));
            },
            emit: function (event) {
                const self = this;
                const args = Array.prototype.slice.call(arguments, 1);
                const name = event.charAt(0).toUpperCase() + event.slice(1);
                let only = null;
                components.forEach(function (component) {
                    if (typeof component['only' + name] === 'function') only = component['only' + name];
                });
                if (only) { only.apply(self, args); return; }
                components.forEach(function (component) {
                    if (typeof component['on' + name] === 'function') component['on' + name].apply(self, args);
                });
            }
        };
    }

    /* ------------------------------------------------------------------ *
     *  Storage
     * ------------------------------------------------------------------ */
    const store = Object.assign({}, options.store || {});
    const defaults = {
        tmdb_lang: 'ru',
        source: 'tmdb',
        background: true,
        background_type: 'poster',
        keyboard_type: 'lampa'
    };
    const storageListeners = [];
    const storage = {
        field: function (key) { return key in store ? store[key] : defaults[key]; },
        get: function (key, def) {
            if (key in store) return store[key];
            return typeof def === 'undefined' ? null : def;
        },
        set: function (key, value) {
            store[key] = value;
            storageListeners.forEach(function (fn) { fn({ name: key, value: value }); });
        },
        listener: {
            follow: function (name, fn) { if (name === 'change') storageListeners.push(fn); }
        }
    };

    /* ------------------------------------------------------------------ *
     *  Controller
     * ------------------------------------------------------------------ */
    const controllers = {};
    let currentController = '';
    const controller = {
        add: function (name, impl) { controllers[name] = impl; },
        toggle: function (name) {
            if (!controllers[name]) return;
            const previous = controllers[currentController];
            if (previous && previous.gone) previous.gone(name);
            currentController = name;
            const next = controllers[name];
            if (next.toggle) next.toggle();
            if (next.update) next.update();
        },
        enabled: function () { return { name: currentController, controller: controllers[currentController] }; },
        back: function () { const c = controllers[currentController]; if (c && c.back) c.back(); },
        trigger: function (name) { const c = controllers[currentController]; if (c && c[name]) c[name](); },
        collectionSet: function (html) { records.collection = html; },
        collectionFocus: function (target, html) { records.focus = target; records.collectionRoot = html; },
        collectionAppend: function () {},
        clear: function () {},
        own: function () { return false; },
        windowOpen: function () { return null; },
        windowTop: function () { return null; }
    };

    /* ------------------------------------------------------------------ *
     *  SpatialNavigator (public/vender/navigator/navigator.js)
     * ------------------------------------------------------------------ */
    const navigator = {
        _collection: [],
        _focus: null,
        add: function (elem) {
            if (this._collection.indexOf(elem) >= 0) return false;
            this._collection.push(elem);
            return true;
        },
        setCollection: function (list) {
            this._collection = [];
            (list || []).forEach(elem => this.add(elem));
        },
        focused: function (elem) { this._focus = elem; },
        getFocusedElement: function () { return this._focus; }
    };
    win.Navigator = navigator;

    /* ------------------------------------------------------------------ *
     *  Activity
     * ------------------------------------------------------------------ */
    function extractObject(activity) {
        const copy = {};
        Object.keys(activity).forEach(function (key) {
            if (key === 'activity' || key === 'instance') return;
            copy[key] = activity[key];
        });
        return copy;
    }
    const activity = {
        active: function () { return records.activities[records.activities.length - 1] || null; },
        push: function (object) {
            const factory = records.components[object.component];
            if (!factory) throw new Error('Unknown component: ' + object.component);
            const instance = new factory(object);
            instance.activity = { loader: function () {}, toggle: function () {} };
            instance.create();
            const record = { component: object.component, title: object.title, object: object, instance: instance };
            records.activities.push(record);
            instance.start();
            doc.body.appendChild(instance.render(true));
            listenerBus.send('activity', { component: object.component, type: 'start', object: record });
            return record;
        },
        replace: function (patch, clear) {
            const current = activity.active();
            if (!current) return;
            const object = extractObject(current);
            Object.keys(patch || {}).forEach(function (key) { object[key] = patch[key]; });
            current.instance.destroy();
            records.activities.pop();
            activity.push(clear ? patch : object);
        },
        backward: function () {
            const current = records.activities.pop();
            if (current && current.instance) current.instance.destroy();
            if (current) listenerBus.send('activity', { component: current.component, type: 'destroy', object: current });
        },
        call: function () {},
        all: function () { return records.activities; },
        last: function () { return records.activities[records.activities.length - 1]; }
    };

    /* ------------------------------------------------------------------ *
     *  Api (URL building copied from Lampa core/api/sources/tmdb.js)
     * ------------------------------------------------------------------ */
    function addParam(url, params) { return url + (/\?/.test(url) ? '&' : '?') + params; }
    function tmdbUrl(u, params) {
        params = params || {};
        let ln = [storage.field('tmdb_lang')];
        const genre = params.genres;
        u = addParam(u, 'api_key=' + tmdb.key());
        u = addParam(u, 'language=' + ln.join(','));
        if (genre && u.indexOf('with_genres') === -1) u = addParam(u, 'with_genres=' + genre);
        if (params.page) u = addParam(u, 'page=' + params.page);
        if (params.query) u = addParam(u, 'query=' + params.query);
        if (params.keywords) u = addParam(u, 'with_keywords=' + params.keywords);
        if (params.companies) u = addParam(u, 'with_companies=' + params.companies);
        if (params.sort_by) u = addParam(u, 'sort_by=' + params.sort_by);
        if (params.orig_lang) u = addParam(u, 'with_original_language=' + params.orig_lang);
        if (params.filter) {
            Object.keys(params.filter).forEach(function (key) { u = addParam(u, key + '=' + params.filter[key]); });
        }
        if (params.genres && u.indexOf('discover/') !== 0) u = 'discover/' + u;
        return tmdb.api(u);
    }
    const tmdb = {
        api: function (url) { return 'https://api.themoviedb.org/3/' + url; },
        key: function () { return 'test-tmdb-key'; },
        image: function (url) { return 'https://image.tmdb.org/' + url; }
    };
    const api = {
        list: function (object, resolve, reject) {
            records.apiLists.push(JSON.parse(JSON.stringify(object)));
            const url = tmdbUrl(object.url || 'discover/movie', object);
            records.requests.push({ url: url, kind: 'api.list', object: object });
            const data = options.respond ? options.respond(url, object) : defaultResponse(object);
            setTimeout(function () {
                if (data && data.__error) { if (reject) reject(data.__error); return; }
                if (resolve) resolve(data);
            }, 0);
        },
        main: function () {}
    };
    function defaultResponse(object) {
        const count = options.cardsPerPage || 12;
        const results = [];
        for (let i = 0; i < count; i++) {
            results.push({
                id: 1000 + i,
                title: 'Фильм ' + (i + 1),
                original_title: 'Movie ' + (i + 1),
                poster_path: '/poster' + (i + 1) + '.jpg',
                backdrop_path: '/backdrop' + (i + 1) + '.jpg',
                release_date: '2020-01-01',
                vote_average: 7.5,
                overview: 'Описание фильма ' + (i + 1),
                media_type: 'movie',
                source: 'tmdb'
            });
        }
        return { results: results, page: object.page || 1, total_pages: 42, total_results: 420 };
    }

    /* ------------------------------------------------------------------ *
     *  Network
     * ------------------------------------------------------------------ */
    const network = {
        silent: function (url, complete, error) {
            records.requests.push({ url: url, kind: 'network' });
            const answer = options.respond ? options.respond(url) : null;
            setTimeout(function () {
                if (answer && answer.__error) { if (error) error(answer.__error); return; }
                if (complete) complete(answer || { results: [] });
            }, 0);
        }
    };

    /* ------------------------------------------------------------------ *
     *  Maker (Category / Line)
     * ------------------------------------------------------------------ */
    function cardMock(data) {
        const card = emitter();
        const node = doc.createElement('div');
        node.className = 'card selector';
        node.card_data = data;
        card.node = node;
        card.data = data;
        card.render = function () { return node; };
        card.create = function () {};
        card.destroy = function () {};
        // Lampa core/module/callback.js: DOM events are forwarded to the emitter.
        node.addEventListener('hover:focus', function () { card.emit('focus', node, data); });
        node.addEventListener('hover:enter', function () { card.emit('enter', node, data); });
        node.addEventListener('hover:long', function () { card.emit('long', node, data); });
        return card;
    }

    function makeCategory(object) {
        const comp = emitter();
        comp.object = object;
        comp.params = object.params || {};
        comp.html = doc.createElement('div');
        comp.body = doc.createElement('div');
        comp.scroll = {
            body: function () { return comp.body; },
            append: function (node) { comp.html.appendChild(node); },
            minus: function () {},
            restorePosition: function () {},
            render: function () { return comp.html; },
            // Lampa core/interaction/scroll.js: update(elem, tocenter) двигает
            // вертикальный скролл к элементу, получившему фокус.
            update: function (elem, tocenter) {
                records.scrollUpdates.push({ elem: elem, tocenter: !!tocenter });
                return records.scrollUpdates.length - 1;
            }
        };
        comp.activity = { loader: function () {}, toggle: function () {} };
        comp.create = function () {
            comp.scroll.append(comp.body);
            comp.emit('create');
        };
        comp.build = function (data) {
            // Lampa's items module switches to the empty screen when nothing came back
            if (!data || !data.results || !data.results.length) { comp.emit('empty'); return; }
            comp.emit('build', data);
            (data.results || []).forEach(function (item) {
                const card = cardMock(item);
                comp.body.appendChild(card.node);
                comp.emit('instance', card, item);
            });
        };
        comp.empty = function (status) { comp.emit('empty', status); };
        comp.start = function () { comp.emit('start'); };
        comp.destroy = function () { comp.emit('destroy'); if (comp.html.parentNode) comp.html.parentNode.removeChild(comp.html); };
        comp.render = function () { return comp.html; };
        return comp;
    }

    function makeLine(data) {
        const comp = emitter();
        comp.data = data;
        comp.items = [];
        comp.html = doc.createElement('div');
        comp.html.className = 'items-line';
        comp.create = function () {
            comp.emit('create');
            (data.results || []).forEach(function (item) {
                const card = cardMock(item);
                comp.items.push(card);
                comp.html.appendChild(card.node);
                comp.emit('instance', card, item);
            });
            comp.emit('visible');
        };
        comp.render = function () { return comp.html; };
        comp.destroy = function () { comp.emit('destroy'); };
        // Lampa's Line "more" module (src/interaction/items/line/module/more.js)
        comp.use({
            onVisible: function () {
                const pages = this.data.total_pages || 1;
                if (pages <= 1) return;
                const button = doc.createElement('div');
                button.className = 'items-line__more selector';
                button.textContent = 'Ещё';
                button.addEventListener('hover:enter', function () { comp.emit('more', comp.data); });
                this.html.appendChild(button);
            }
        });
        return comp;
    }
    const maker = {
        make: function (name, data) {
            if (name === 'Category') return makeCategory(data);
            if (name === 'Line') return makeLine(data);
            throw new Error('Unknown maker class: ' + name);
        }
    };

    /* ------------------------------------------------------------------ *
     *  Select / Modal / Input / Empty
     * ------------------------------------------------------------------ */
    const select = {
        opened: function () { return records.selects.length > 0 && records.selects[records.selects.length - 1].open; },
        show: function (payload) {
            const frame = Object.assign({ open: true }, payload);
            records.selects.push(frame);
            controller.add('select', {
                back: function () { frame.open = false; if (payload.onBack) payload.onBack(); }
            });
            controller.toggle('select');
        }
    };
    const modal = {
        open: function (payload) {
            records.modals.push(Object.assign({ open: true }, payload));
        },
        close: function () {
            const current = records.modals[records.modals.length - 1];
            if (current) current.open = false;
        }
    };
    const input = {
        edit: function (params, callback) {
            records.inputs.push({ params: params, callback: callback });
        }
    };
    function Empty(params) {
        const self = this;
        this.params = params || {};
        this.node = doc.createElement('div');
        this.node.className = 'empty';
        const title = doc.createElement('h1');
        title.textContent = this.params.title || '';
        this.node.appendChild(title);
        // Lampa keeps the empty screen markup in a jQuery object
        this.html = $(this.node);
        this.render = function (js) { return js ? self.node : self.html; };
        this.start = function () {};
        this.destroy = function () {};
    };

    /* ------------------------------------------------------------------ *
     *  Listener bus
     * ------------------------------------------------------------------ */
    function bus() {
        const events = {};
        return {
            follow: function (name, fn) { (events[name] || (events[name] = [])).push(fn); },
            remove: function (name, fn) { events[name] = (events[name] || []).filter(f => f !== fn); },
            send: function (name, payload) { (events[name] || []).slice().forEach(fn => fn(payload || {})); },
            count: function (name) { return (events[name] || []).length; }
        };
    }
    const listenerBus = bus();

    /* ------------------------------------------------------------------ *
     *  Lampa
     * ------------------------------------------------------------------ */
    const manifestPlugins = [];
    const manifest = {
        app_version: '3.4.9',
        plugins: []
    };
    Object.defineProperty(manifest, 'plugins', {
        get: function () { return manifestPlugins; },
        set: function (plugin) {
            if (plugin && typeof plugin.type === 'string') manifestPlugins.push(plugin);
        }
    });

    const Lampa = win.Lampa = {
        Manifest: manifest,
        Listener: listenerBus,
        Storage: storage,
        Platform: {
            screen: function (name) { return name === 'tv' ? isTv : false; },
            chromeVersion: function () { return options.chrome || 80; },
            is: function () { return false; },
            mouse: function () { return false; }
        },
        Utils: { cardImgBackground: function (card) { return (card && card.backdrop_path) || ''; } },
        Router: {
            call: function (name, data) {
                records.router.push({ name: name, data: data });
                Lampa.Activity.push({ component: name, card: data, id: data && data.id });
            }
        },
        Background: { change: function (url) { records.background.push(url); } },
        Router: {
            call: function (name, data) { records.router.push({ name: name, data: data }); }
        },
        Layer: { update: function () { records.layers++; }, visible: function () {} },
        Noty: { show: function (message) { records.notices.push(message); } },
        Select: select,
        Modal: modal,
        Input: input,
        Empty: Empty,
        Controller: controller,
        Activity: activity,
        Api: api,
        Network: network,
        TMDB: tmdb,
        Maker: maker,
        Component: {
            add: function (name, factory) { records.components[name] = factory; }
        },
        Menu: {
            addButton: function (icon, title, action) {
                const item = doc.createElement('li');
                item.className = 'menu__item selector';
                const ico = doc.createElement('div');
                ico.className = 'menu__ico';
                ico.innerHTML = icon;
                const text = doc.createElement('div');
                text.className = 'menu__text';
                text.textContent = title;
                item.appendChild(ico);
                item.appendChild(text);
                doc.querySelector('.menu .menu__list').appendChild(item);
                records.menu.push({ icon: icon, title: title, action: action, node: item });
                return item;
            },
            opened: function () { return false; },
            close: function () {}
        },
        Head: { addIcon: function () { return {}; }, addElement: function () {} },
        SettingsApi: {
            params: records.params,
            addComponent: function (data) { records.settingsComponents.push(data); },
            addParam: function (data) { records.params.push(data); }
        },
        Settings: { main: function () { return { update: function () {} }; } },
        Plugin: {}
    };

    // Stand-ins for the stock Lampa components the plugin navigates to.
    function stubComponent(object) {
        const comp = emitter();
        comp.object = object;
        comp.html = doc.createElement('div');
        comp.activity = { loader: function () {}, toggle: function () {} };
        comp.create = function () {};
        comp.start = function () {};
        comp.destroy = function () { if (comp.html.parentNode) comp.html.parentNode.removeChild(comp.html); };
        comp.render = function () { return comp.html; };
        return comp;
    }
    records.components.full = stubComponent;
    records.components.category_full = stubComponent;
    records.components.main = stubComponent;

    /* DOM skeleton: Lampa renders the menu inside .wrap__left > .menu */
    doc.body.innerHTML =
        '<div class="wrap"><div class="wrap__left"><div class="menu"><ul class="menu__list"></ul></div></div>' +
        '<div class="wrap__content"></div></div>';
    win.appready = true;

    return {
        Lampa: Lampa,
        records: records,
        store: store,
        controller: controller,
        navigator: navigator,
        activity: activity,
        api: api,
        maker: maker,
        select: select,
        modal: modal,
        input: input,
        emitter: emitter,
        doc: doc,
        win: win,
        isTv: isTv,
        /* helpers */
        lastSelect: function () { return records.selects[records.selects.length - 1] || null; },
        lastModal: function () { return records.modals[records.modals.length - 1] || null; },
        urls: function (kind) {
            return records.requests.filter(function (r) { return !kind || r.kind === kind; }).map(function (r) { return r.url; });
        },
        selectItem: function (title) {
            const frame = records.selects[records.selects.length - 1];
            const item = frame.items.filter(function (i) { return i.title === title; })[0];
            if (!item) throw new Error('No select item: ' + title);
            if (item.checkbox) {
                item.checked = !item.checked;
                if (item.onCheck) item.onCheck(item);
                else if (frame.onCheck) frame.onCheck(item);
                return item;
            }
            if (item.onSelect) item.onSelect(item);
            else if (frame.onSelect) frame.onSelect(item);
            return item;
        },
        selectBack: function () {
            const frame = records.selects[records.selects.length - 1];
            frame.open = false;
            if (frame.onBack) frame.onBack();
        },
        closeModal: function () {
            const current = records.modals[records.modals.length - 1];
            if (!current) return;
            current.open = false;
            if (current.onBack) current.onBack();
        },
    };
}

if (typeof module !== 'undefined' && module.exports) module.exports = createHorrorFixture;
else if (typeof window !== 'undefined') window.createHorrorFixture = createHorrorFixture;
