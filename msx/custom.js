/* Device-local custom links for the tvSA MSX catalog. ES5-only. */
(function () {
    var CATEGORIES = {
        start: 'Стартовые страницы', movie: 'Фильмы и сериалы', lampa: 'Lampa',
        iptv: 'IPTV', music: 'Музыка', tv: 'ТВ и видео', web: 'Web-приложения',
        fxml: 'FXML и браузеры', other: 'Прочее'
    };
    var category = getParam('category') || 'other';
    if (!CATEGORIES[category]) category = 'other';
    var key = 'tvSA.customLinks.v1.' + category;
    var entries = loadEntries();
    var form = document.getElementById('add-form');
    var list = document.getElementById('entries');
    var notice = document.getElementById('notice');
    document.getElementById('heading').textContent = 'Мои ссылки · ' + CATEGORIES[category];

    function getParam(name) {
        var query = window.location.search.replace(/^\?/, '').split('&');
        var i, pair, keyName, value;
        for (i = 0; i < query.length; i++) {
            pair = query[i].split('=');
            try {
                keyName = decodeURIComponent((pair.shift() || '').replace(/\+/g, ' '));
                value = decodeURIComponent(pair.join('=').replace(/\+/g, ' '));
            } catch (e) { continue; }
            if (keyName === name) return value;
        }
        return '';
    }

    function validUrl(value, optional) {
        value = (value || '').replace(/^\s+|\s+$/g, '');
        if (!value && optional) return true;
        return /^https?:\/\/[^\s]+$/i.test(value);
    }

    function loadEntries() {
        try {
            var parsed = JSON.parse(window.localStorage.getItem(key) || '[]');
            return Object.prototype.toString.call(parsed) === '[object Array]' ? parsed : [];
        } catch (e) { return []; }
    }

    function saveEntries() {
        try {
            window.localStorage.setItem(key, JSON.stringify(entries));
            return true;
        } catch (e) {
            notice.textContent = 'Не удалось сохранить данные в хранилище устройства.';
            return false;
        }
    }

    function escapeHtml(value) {
        return String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;')
            .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }

    function render() {
        var i, item, html = '';
        if (!entries.length) {
            list.innerHTML = '<div class="empty">В этой категории пока нет пользовательских ссылок.</div>';
            return;
        }
        for (i = 0; i < entries.length; i++) {
            item = entries[i];
            html += '<article class="entry"><div class="logo">';
            if (item.icon) {
                html += '<img src="' + escapeHtml(item.icon) + '" alt="" onerror="this.style.display=\'none\'">';
            } else {
                html += escapeHtml((item.name || '?').substr(0, 2).toUpperCase());
            }
            html += '</div><div class="entry-info"><div class="entry-name">' + escapeHtml(item.name) + '</div>'
                + '<div class="entry-url">' + escapeHtml(item.url) + '</div><div class="entry-actions">'
                + '<a class="open" href="' + escapeHtml(item.url) + '">Открыть</a>'
                + '<button class="remove" type="button" data-index="' + i + '">Удалить</button>'
                + '</div></div></article>';
        }
        list.innerHTML = html;
    }

    form.addEventListener('submit', function (event) {
        event.preventDefault();
        var name = document.getElementById('name').value.replace(/^\s+|\s+$/g, '');
        var url = document.getElementById('url').value.replace(/^\s+|\s+$/g, '');
        var icon = document.getElementById('icon').value.replace(/^\s+|\s+$/g, '');
        if (!name) { notice.textContent = 'Введите название.'; return; }
        if (!validUrl(url, false)) { notice.textContent = 'Проверьте адрес: он должен начинаться с http:// или https://.'; return; }
        if (!validUrl(icon, true)) { notice.textContent = 'Адрес иконки должен начинаться с http:// или https://.'; return; }
        if (entries.length >= 100) { notice.textContent = 'В категории достигнут лимит в 100 ссылок.'; return; }
        entries.push({ name: name, url: url, icon: icon });
        if (!saveEntries()) { entries.pop(); return; }
        form.reset();
        notice.textContent = 'Ссылка добавлена.';
        render();
    });

    list.addEventListener('click', function (event) {
        var target = event.target || event.srcElement;
        var index;
        if (target && target.getAttribute('data-index') !== null) {
            index = parseInt(target.getAttribute('data-index'), 10);
            if (index >= 0 && index < entries.length && window.confirm('Удалить эту ссылку?')) {
                entries.splice(index, 1);
                saveEntries();
                render();
            }
        }
    });

    render();
}());
