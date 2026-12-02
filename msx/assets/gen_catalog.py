# -*- coding: utf-8 -*-
"""Builds the tvSA MSX catalog: assets/catalog.json.

Sources (researched 2026-12): wals09/msx (mooviestile/all.json, iptv.json,
bonus, multiki), tvru/tvru.github.io (msx/menu.json) and the entries that were
checked by hand.  The raw snapshots are *not* part of this repository; point
TVSA_SRC at a folder that holds catalog_wals.json and catalog_tvru.json
(the two normalised source catalogs) and re-run:

    TVSA_SRC=/path/to/raw python3 assets/gen_catalog.py

Without those files the committed catalog.json is left untouched; entries are
added/edited in this script or in catalog.json directly.
"""
import json, os, re, collections

S = os.environ.get('TVSA_SRC', '/tmp/src/')
try:
    wals = json.load(open(S + 'catalog_wals.json', encoding='utf-8'))
    tvru = json.load(open(S + 'catalog_tvru.json', encoding='utf-8'))
except OSError:
    raise SystemExit('raw source catalogs not found in %r — see the docstring' % S)

def slug(url):
    u = url.strip().lower()
    u = re.sub(r'^[a-z]+:', '', u)          # drop action prefix
    u = re.sub(r'^/+', '', u)
    u = u.split('?')[0].split('#')[0].rstrip('/')
    return u

# name, action, image, description, folders, note, badge
E = []
def add(name, action, image='', desc='', folders=(), badge='', note='', id=''):
    E.append(dict(id=id, name=name, action=action.strip(), image=image.strip(),
                  desc=desc.strip(), folders=list(folders), badge=badge, note=note))

import unicodedata
def slug_name(name):
    s = unicodedata.normalize('NFKD', name).encode('ascii', 'ignore').decode().lower()
    s = re.sub(r'[^a-z0-9]+', '-', s).strip('-')
    return s or 'item'

W = {x['name']: x for x in wals}
T = {x['name']: x for x in tvru}

# ---------------------------------------------------------------- Кино
F = ['movie']
add('LAMPA', 'link:https://lampa.mx', W['LAMPA']['image'],
    'Онлайн-кинотеатр с торрент-поиском и плагинами. Фильмы, сериалы, ТВ. Для торрентов нужен TorrServe.',
    F + ['lampa'], badge='Кино')
add('Lampa Land', 'link:http://lampa.land', W['LAMPA land']['image'],
    'Ещё одна сборка Lampa с готовыми источниками.', F + ['lampa'])
add('Lampa UnCensored', 'link:http://bylampa.online', W['Lampa UnCensored']['image'],
    'Модификация Lampa без рекламы, с предустановленными плагинами.',
    F + ['lampa'], badge='Кино')
add('Lampa noName', 'link:http://lam.nnmtv.pw/', W['LAMPA NoName']['image'],
    'Сборка Lampa из портала NoName.', F + ['lampa'])
add('Lampa lite noName', 'link:http://lite.nnmtv.pw/', W['Lampa lite | NoName']['image'],
    'Облегчённая сборка Lampa для слабых телевизоров.', F + ['lampa'])
add('Lampa by Skaz', 'link:http://lampa.byskaz.ru', W['Lampa by Skaz']['image'],
    'Сборка Lampa с магазином плагинов.', F + ['lampa'])
add('Lampa UspehTV', 'link:http://uspeh.sbs', W['Lampa-UspehTV']['image'],
    'Lampa-сборка с бесплатным IPTV-провайдером (регистрация в Telegram).', F + ['lampa','iptv'])
add('Prisma TV', 'link:https://prisma.ws/', W['Prisma TV']['image'],
    'Мод Lampa с готовыми источниками; часть источников по подписке.',
    F + ['lampa'], badge='Кино')
add('ATODO', 'menu:request:interaction:menu@http://atodo.fun/fun.html', W['ATODO']['image'],
    'Портал в оболочке MSX: фильмы, сериалы, аниме, торренты.', F)
add('ATODO web', 'link:http://msx.atodo.fun/', W['ATODO-web']['image'],
    'Веб-версия ATODO.', F)
add('VoKINO', 'link:https://web.vokino.pro/', W['VoKINO']['image'],
    'Онлайн-кинотеатр и торренты; торренты бесплатно (нужен торрент-сервер).', F)
add('ZONA MSX', 'link:https://msx.zona.ms', 'https://msx.zona.ms/assets/logo_512_512.png',
    'Онлайн-просмотр без настройки; на телевизорах 2018 года и новее.', F)
add('NetFix', 'link:http://netfix.cc',
    'https://github.com/wals09/repo/blob/main/netfix/icon.png?raw=true',
    'Кино и сериалы в вебе.', F)
add('Akter Black', 'link:http://abvidaa.ru/', W['Akter Black']['image'],
    'Платная сборка на базе Lampa.', F)
add('Filmix', 'link:http://filmix.tv/', 'http://filmix.tv/msx/msx-logo.png',
    'Кинотеатр Filmix, нужен PRO-аккаунт.', F)
add('TVOЁ', 'link:https://tv.tvoe.live/', 'http://msx.nnmtv.pw/msx/img/tvoe.jpg',
    'Онлайн-кинотеатр, 7 дней бесплатно, далее подписка.', F)
add('Reelo', 'link:http://msx.reelo.ru/msx/app', 'http://msx.nnmtv.pw/msx/img/reelo.png',
    'Кинотеатр Reelo в оболочке MSX.', F)
add('DEEPLEX', 'link:http://smart.deeplex.cc/', W['DEEPLEX']['image'],
    'Платное приложение для онлайн-просмотра.', F)
add('IMPIRE BOOM', 'link:http://web.imboom.ru/', W['IMPIRE BOOM']['image'],
    'Онлайн-просмотр и торренты (нужен торрент-сервер).', F)
add('KINOBOOM', 'link:http://kb-team.club/msx/enter.php?welcome',
    W['KINOBOOM']['image'], 'Точка входа KinoBoom: MSX, DRM-Play и веб-приложение.', F)
add('TVBoom', 'link:http://msx.tvboom.vip/msx/in.php',
    'https://msx.tvboom.vip/msx/img/poster.png',
    'Онлайн ТВ и медиатека, тест 24 часа.', F)
add('Tutkino', 'link:http://web.tutkino.fun/', W['Tutkino']['image'],
    'Платное приложение для онлайн-просмотра.', F)
add('Tutkino Lite', 'link:http://lite.tutkino.fun/', W['Tutkino Lite']['image'],
    'Облегчённая версия Tutkino.', F)
add('Tutkino MSX', 'link:http://msx.tutkino.fun/msx/?ch=enter',
    'http://msx.tutkino.fun/msx/fptutkino.jpg', 'Версия Tutkino в оболочке MSX.', F)
add('X-SMART TV', 'link:http://app.xsmart.tv', W['X-SMART TV']['image'],
    'Приложение для просмотра видеоконтента.', F)
add('SHARA-CLUB', 'link:https://sh.qqtv.in', W['SHARA-CLUB']['image'],
    'ТВ, фильмы и сериалы в одном аккаунте, бесплатный тест 3 часа.', F)
add('KinoPUB', 'link:https://kpms.cc/bootstrap.html', W['KinoPUB']['image'],
    'Клиент Kino.pub (нужна подписка kino.pub).', F, badge='KinoPub')
add('KinoPUB (MSX)', 'menu:https://kp-msx.onrender.com/msx/menu?id={ID}',
    W['KinoPUB']['image'],
    'Открытый клиент Kino.pub в оболочке MSX; нужна подписка kino.pub.', F)
add('Moovies', 'menu:request:interaction:init@http://moovies.fun/index.html',
    'http://msx.cc.ua/msx/img/imovies.png', 'Портал Moovies в оболочке MSX.', F)
add('KION', 'link:https://kion.ru/EPG/smarttvlg/index.html', W['KION']['image'],
    'Кинотеатр KION (МТС), подписка.', F)
add('OKKO', 'link:http://lge.okko.tv', W['OKKO']['image'],
    'Кинотеатр Okko для LG, подписка.', F)
add('Кинопоиск (WebOS)', 'link:https://smarttv-app.ott.yandex.ru/',
    W['КИНОПОИСК (WebOS)']['image'], 'Кинопоиск в веб-версии для Smart TV.', F)
add('Lamp!she', 'link:https://web.lampishe.cc/', T['Lamp!she']['image'],
    'Мод для Android/Google TV; в MSX может работать некорректно.', F)
add('Kinopub sdnSL', 'link:https://cdnservices.link', W['Kinopub_sdnSL']['image'],
    'Веб-точка входа Kinopub (cdnservices.link).', F)
add('KinoBoom (enter)', 'execute:info:extended:http://kb-team.club/msx/enter.php',
    W['KINOBOOM']['image'], 'Расширенная info-карточка KinoBoom.', F)

# ---------------------------------------------------------------- IPTV
F = ['iptv']
add('OTT-play', 'link:http://ott-play.com/f/', W['OTT-PLAY']['image'],
    'Универсальный IPTV-плеер. Заблокирован в РФ.', F)
add('OTT-play FOSS', 'link:http://ottp.eu.org/f/', T['OTT-play FOSS']['image'],
    'Свободная сборка OTT-play: без nagware и аналитики.', F, badge='FOSS')
add('DRM-play', 'link:http://drm-play.com', T['DRM-play']['image'],
    'Мод OTT-play: m3u/m3u8, stalker-порталы, медиатека, архив передач.', F)
add('DRM-play (ott)', 'link:http://ott.drm-play.com', W['DRM-play']['image'],
    'Зеркало DRM-play.', F)
add('ICVA', 'link:http://icva.mx/', W['ICVA']['image'],
    'IPTV-плеер от разработчиков Lampa: свои плейлисты.', F)
add('OTTplayer', 'link:http://widget.ottplayer.tv', W['Ottplayer']['image'],
    'Бесплатный IPTV-плеер для разных устройств.', F)
add('Oneplayer', 'link:http://webos.oneplayer.me', W['Oneplayer']['image'],
    'IPTV-плеер для webOS.', F)
add('Ipstream', 'link:https://pl.ipstr.im', W['Ipstream one']['image'],
    'IPTV-плеер Ipstream.', F)
add('SS-IPTV', 'link:http://app.ss-iptv.com/',
    'http://msx.cc.ua/msx/img/ssiptv.jpg', 'Плеер SS-IPTV.', F)
add('Peers.TV', 'link:http://smarttv.peers.tv/operatv/1.2.0/index.html',
    'http://filzakbkru.temp.swtest.ru/picsys/peers.jpg', 'Телеканалы Peers.TV.', F)
add('KÜR IPTV', 'content:https://kraycik.github.io/msx/start.json',
    'https://kraycik.github.io/msx/ic.png',
    'Стартовая страница KÜR IPTV (портал в MSX).', F + ['start'])

# ---------------------------------------------------------------- Музыка
F = ['music']
add('SoundCloud MSX', 'menu:user:http://sc.msx.benzac.de/msx/service.php',
    '', 'Официальный сервис SoundCloud для MSX (MSX 0.1.97+).', F, badge='SC')
add('Twitch MSX', 'menu:request:interaction:init@https://ttv.msx.benzac.de/interaction',
    '', 'Официальный сервис Twitch для MSX (MSX 0.1.110+).', F, badge='Twitch')
add('Radio Player', 'link:https://tv.radioplayer.de/HiSense/', T['Radio player']['image'],
    'Веб-версия Radio Player для Smart TV.', F)
add('myTuner Radio', 'link:https://devices.mytuner.mobi/', T['Mytuner mobi']['image'],
    'Радио myTuner для ТВ.', F)
add('YouTube', 'link:https://www.youtube.com/tv#/', W['YouTUBE']['image'],
    'YouTube TV — официальный интерфейс для телевизоров.', F, badge='Web')
add('YouTube Kids', 'link:https://www.youtube.com/tv/kids', W['YOUTUBE KIDS']['image'],
    'YouTube Kids для телевизоров.', F)
add('VK Video', 'panel:https://wals09.github.io/msx/vkvideo/vk_template.json',
    W['VK Video']['image'], 'VK Видео в оболочке MSX.', F)
add('Песни нашего времени',
    'panel:https://wals09.github.io/msx/pesni_nashego_leta/pesni_nashego_leta.json',
    W['Песни Нашего Времени']['image'], 'Музыкальный сборник (песни).', F)
add('Дискотека 80-х',
    'content:https://raw.githubusercontent.com/wals09/prog/main/avtoradio/diskoteka_80.json',
    W['Дискотека 80-х']['image'], 'Клипы 80-х из подборки wals09.', F)

# ---------------------------------------------------------------- ТВ / видео-ролики
F = ['tv']
add('RUTUBE', 'link:https://rutube.ru/tv-release/rutube.server-22.0.0/webos/',
    W['RUTUBE-WEB']['image'], 'RUTUBE для webOS.', F, badge='RU')
add('Смотрим', 'link:https://tv.smotrim.ru', W['СМОТРИМ-WEB']['image'],
    'Смотрим (ВГТРК) для телевизоров.', F)
add('Яндекс Видео', 'link:https://yandex.ru/video/tvapp/?ui=tvapp', W['Яндекс Видео']['image'],
    'Яндекс Видео для ТВ.', F)
add('TikTok TV', 'link:https://tv.tiktok.com/webos', W['TikTok']['image'],
    'TikTok для webOS.', F)
add('Мультики', 'content:https://wals09.github.io/msx/welcome.json', W['МУЛЬТИКИ']['image'],
    'Подборка мультфильмов и детских каналов.', F)
add('RELAX', 'content:https://wals09.github.io/msx/bonus/relax.json', W['RELAX']['image'],
    'Релакс-плейлисты: природа, музыка, аквариумы.', F)

# ---------------------------------------------------------------- Стартовые страницы
F = ['start']
add('WALS MSX', 'content:https://wals09.github.io/msx/start.json',
    'https://raw.githubusercontent.com/wals09/msx/main/img/wals.png',
    'Большой каталог wals09: приложения, IPTV, темы, мультики.', F, badge='Каталог')
add('TVRU', 'content:https://tvru.github.io/msx/menu.json',
    'https://tvru.github.io/msx/img/tvmy-logo.png',
    'Каталог TVRU: приложения для ТВ с описаниями.', F, badge='Каталог')
add('Dstore', 'content:http://msx.lh1.in/msx/content.json',
    'http://filzakbkru.temp.swtest.ru/msx/pic/dstorev4.jpg',
    'Магазин приложений Dstore (msx.lh1.in).', F)
add('MSX CC UA', 'content:http://msx.cc.ua/msx/start.json',
    'http://msx.cc.ua/msx/img/sparow.png',
    'Портал MSX CC UA: Lampa, ZONA, VoKino, IPTV и др.', F)
add('NoName Portal', 'content:http://msx.nnmtv.pw/msx/start.json',
    'http://msx.nnmtv.pw/msx/img/lampa.jpg',
    'Портал NoName: приложения, плееры, настройки MSX.', F)
add('NoName (menu)', 'content:http://msx.nnmtv.pw/msx/menu.json',
    'http://msx.nnmtv.pw/msx/img/lampa.jpg',
    'Каталог NoName напрямую (без start.json).', F)
add('AlterSTORE', 'content:https://wals09.github.io/msx/alterstore/alterstore.json',
    'https://wals09.github.io/msx/alterstore/msx-icon.png',
    'Магазин стартовых страниц wals09 (WALS, TVRU, MSXPlayer, NoName).', F)
add('Launcher MSX', 'link:https://launcher.msx.benzac.de',
    'https://launcher.msx.benzac.de/assets/msx.png',
    'Официальный Launcher MSX: хранит список стартовых параметров.', F)
add('ForkPlayer Browser', 'link:http://browser.appfxml.com/',
    W['Forkplayer']['image'],
    'Браузер FXML/ForkPlayer: fxml-сайты, m3u, видео.', F + ['fxml'])
add('APPFXML STORE', 'content:request:interaction:my@http://msx.appfxml.com/msx/appfxmlstore.html',
    'https://msx.appfxml.com/msx/appfxmlstore_m.png',
    'Магазин приложений APPFXML (FXML).', F + ['fxml'])

# ---------------------------------------------------------------- Web-приложения
F = ['web']
add('Google Drive MSX', 'menu:request:interaction:init@https://gd.msx.benzac.de/interaction',
    '', 'Доступ к файлам Google Drive (MSX 0.1.130+).', F)
add('OneDrive MSX', 'menu:request:interaction:init@https://od.msx.benzac.de/interaction',
    '', 'Доступ к файлам OneDrive (MSX 0.1.130+).', F)
add('Dropbox MSX', 'menu:request:interaction:init@https://db.msx.benzac.de/interaction',
    '', 'Доступ к файлам Dropbox (MSX 0.1.130+).', F)
add('Node Browser MSX', 'menu:request:interaction:init@https://nb.msx.benzac.de/interaction',
    '', 'Просмотр файлов на локальном Node.js-сервере.', F)
add('TMDb MSX', 'menu:https://tmdb.msx.benzac.de/msx/service.php',
    '', 'Каталог фильмов TMDb (официальный пример MSX).', F)
add('YT Channel Feeds MSX', 'menu:https://yt.msx.benzac.de/services/content.php?id={ID}',
    '', 'Ленты YouTube-каналов, свой список каналов на yt.msx.benzac.de.', F)
add('Euronews MSX', 'menu:https://en.msx.benzac.de/msx/service.php?id={ID}',
    '', 'Новости Euronews через MRSS-фиды.', F)
add('Lorem Picsum MSX', 'menu:user:https://lp.msx.benzac.de/msx/service.php',
    '', 'Демо MSX с фотографиями Lorem Picsum.', F)
add('RBTV MSX', 'menu:request:interaction:init@https://rbtv.msx.benzac.de/index.html',
    'https://rbtv.msx.benzac.de/assets/launcher.png',
    'Медиатека Rocket Beans TV (открытый исходный код).', F)
add('Stremio Web', 'content:https://bartche.github.io/msx/data/content.json',
    '', 'Открывает tv.strem.io в MSX; нужен Stremio-сервис.', F)

# ---------------------------------------------------------------- FXML
F = ['fxml']
add('ForkPlayer (su)', 'link:http://browser.appinfo.su/',
    'http://filzakbkru.temp.swtest.ru/msx/forkd.png',
    'Зеркало ForkPlayer.', F)
add('ForkPlayer (com)', 'link:http://browser.appfxml.com/',
    'http://filzakbkru.temp.swtest.ru/picsys/forknew.png', 'Основной ForkPlayer.', F)

# ---------------------------------------------------------------- Прочее
F = ['other']
add('Телеграм-чат MSX', 'menu:http://nnmtv.pw/msx/tg.json',
    'http://nnmtv.pw/msx/img/tgm.png', 'Ссылка на чат MSX (t.me/MSX_appstore).', F)
add('Инфо MSX', 'menu:https://msx.benzac.de/info/data/guide/menu.json', '',
    'Официальный справочник/примеры Media Station X.', F)
add('GitHub tvSA', 'link:https://github.com/sekant242/tvSA', '',
    'Исходники этой страницы и Lampa-плагинов.', F, badge='Git')

add('KinoBoom (enter)', 'execute:info:extended:http://kb-team.club/msx/enter.php',
    W['KINOBOOM']['image'], 'Расширенная info-карточка KinoBoom.', ['movie'], id='kinoboom-enter')
add('Портал MSX', 'menu:https://msx.benzac.de/info/data/guide/menu.json', '',
    'Официальный справочник по JSON-структурам и действиям MSX.', ['info'], id='msx-guide')
add('MSXPlayer V4', 'menu:request:interaction:json:eyJoYW5kbGVySWQiOiJzdG9yZSIsInJlcXVlc3QiOiJtZW51In0=@http://v4.msxplayer.ru/plugins/interactions/msxplayer/index.html',
    '', 'Лаунчер-магазин MSXPlayer V4 (может не работать на старых ТВ).', ['start'], id='msxplayer')
add('Телевизор LG', 'link:https://rutube.ru/tv-release/rutube.server-22.0.0/webos/', '',
    'Проверка: открывает RUTUBE (используйте как тест внешних ссылок).', ['info'], id='link-test')

# ---------------------------------------------------------------- normalise
def norm_action(a):
    a = a.strip()
    a = re.sub(r'^([a-z]+):\s+', r'\1:', a)   # "content: http" -> "content:http"
    return a

IDS = {'zona-msx': 'zona', 'lampa-land': 'lampa-land', 'lampa-uncensored': 'lampa-unc',
       'lampa-noname': 'lampa-noname', 'kinopub-msx': 'kinopub-msx', 'kion': 'kion',
       'kinopoisk-webos': 'kinopoisk', 'youtube-kids': 'youtube-kids', 'vk-video': 'vk-video',
       'pesni-nashego-vremeni': 'pesni', 'diskoteka-80-h': 'diskoteka80', 'relax': 'relax',
       'shara-club': 'shara', 'tv-msx': 'tv-msx', 'tiktok-tv': 'tiktok',
       'yandex-video': 'yandex-video', 'ott-play-foss': 'ott-foss', 'drm-play': 'drm-play',
       'drm-play-ott': 'drm-ott', 'peers-tv': 'peers-tv', 's-s-iptv': 'ss-iptv',
       'my-tuner-radio': 'mytuner', 'radio-player': 'radioplayer', 'oneplayer': 'oneplayer',
       'google-drive-msx': 'gdrive', 'one-drive-msx': 'onedrive', 'dropbox-msx': 'dropbox',
       'node-browser-msx': 'node-browser', 'tmdb-msx': 'tmdb', 'yt-channel-feeds-msx': 'yt-feeds',
       'euronews-msx': 'euronews', 'lorem-picsum-msx': 'picsum', 'rbtv-msx': 'rbtv',
       'stremio-web': 'stremio', 'folder-open': 'files', 'forkplayer-browser': 'forkplayer',
       'forkplayer-com': 'forkplayer-com', 'forkplayer-su': 'forkplayer-su',
       'appfxml-store': 'appfxml', 'lampa-by-skaz': 'lampa-skaz', 'lampa-usp-eh-tv': 'lampa-uspeh',
       'lampa-uspehtv': 'lampa-uspeh', 'lampa-lite-noname': 'lampa-lite',
       'akter-black': 'akter', 'kinopub': 'kinopub', 'kino-boom-enter': 'kinoboom-enter',
       'impire-boom': 'imboom', 'filmix': 'filmix', 'tvo': 'tvoe', 'reelo': 'reelo',
       'moovies': 'moovies', 'shara-club': 'shara', 'kur-iptv': 'kur', 'soundcloud-msx': 'soundcloud',
       'twitch-msx': 'twitch', 'youtube': 'youtube', 'vk-video': 'vk', 'musik': 'music',
       'ipe': 'ipec', 'dstore': 'dstore', 'msx-cc-ua': 'ccua', 'noname-portal': 'no-name',
       'noname-menu': 'no-name-menu', 'alterstore': 'alter', 'launcher-msx': 'launcher',
       'telegram-chat-msx': 'telegram', 'info-msx': 'msx-info', 'github-tvsa': 'github',
       'youtube-kids': 'ytkids'}

def unique_ids(items):
    seen = {}
    for e in items:
        base = IDS.get(e['id'], e['id'])
        if base in seen:
            seen[base] += 1
            base = base + '-' + str(seen[base])
        else:
            seen[base] = 1
        e['id'] = base

for e in E:
    e['action'] = norm_action(e['action'])
    e['image'] = ''

# dedupe by URL, merge folders
by_url = collections.OrderedDict()
for e in E:
    k = slug(e['action']) if 'link:' in e['action'][:6] or ':http' in e['action'][:12] else e['action'].lower()
    if k in by_url:
        cur = by_url[k]
        for f in e['folders']:
            if f not in cur['folders']:
                cur['folders'].append(f)
        cur['desc'] = max(cur['desc'], e['desc'], key=len)
        cur['note'] = cur['note'] or e['note']
        continue
    by_url[k] = e
items = list(by_url.values())
for e in items:
    if not e['id']:
        e['id'] = slug_name(e['name'])
unique_ids(items)

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'catalog.json')
with open(OUT, 'w', encoding='utf-8') as f:
    json.dump(items, f, ensure_ascii=False, indent=1)
    f.write('\n')

# report
cnt = collections.Counter()
for e in items:
    for f in e['folders']: cnt[f] += 1
print(len(items), 'unique entries ->', OUT)
print(dict(cnt))
for e in items:
    print(f"  {'/'.join(e['folders']):12s} {e['name'][:36]:36s} {e['action'][:70]}")
