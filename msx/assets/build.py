#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Builds the tvSA start page for Media Station X.

Input   assets/folders.json   categories (id, name, icon, color, desc)
        assets/catalog.json   every entry: id, name, action, desc, folders
        assets/slides.json    hero slideshow (TMDB backdrops)
Output  start.json            MSX start object (menu mode)
        menu.json             menu + welcome page
        content/<cat>.json    one content root per category
        assets/tiles/<id>.jpg tile artwork (see gen_art.py)
        index.html            browser preview with the same data

Run:    python3 assets/build.py
"""
import html
import json
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))   # .../msx
A = os.path.join(ROOT, 'assets')
CONTENT = os.path.join(ROOT, 'content')

BASE = 'https://sekant242.github.io/tvSA/msx'
ASSETS = BASE + '/assets'
PLUGIN = BASE + '/plugin/backdrop.html'
TILE = ASSETS + '/tiles/{}.jpg'
HERO = ASSETS + '/hero.jpg'

CATS = json.load(open(os.path.join(A, 'folders.json'), encoding='utf-8'))
ENTRIES = json.load(open(os.path.join(A, 'catalog.json'), encoding='utf-8'))
SLIDES = json.load(open(os.path.join(A, 'slides.json'), encoding='utf-8'))['slides']

CAT = {c['id']: c for c in CATS['categories']}
ORDER = [c['id'] for c in CATS['categories'] if not c.get('sub')]
BY = {cid: [e for e in ENTRIES if cid in e['folders']] for cid in CAT}
LAMPASUB = [e for e in BY['movie'] if 'lampa' in e['folders']]
MOVIES = [e for e in BY['movie'] if 'lampa' not in e['folders']]


def dump(path, obj):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'w', encoding='utf-8') as f:
        json.dump(obj, f, ensure_ascii=False, indent=1)
        f.write('\n')
    print(os.path.relpath(path, ROOT), os.path.getsize(path), 'B')


# --------------------------------------------------------------------------
# shared content blocks
# --------------------------------------------------------------------------
def hero_slide():
    """First slide of the underlay slideshow (dimmed brand image)."""
    return {
        'image': HERO,
        'headline': '',
        'text': '',
        'totalStars': 'none',
        'card': 'Каталог приложений, кино, IPTV и радио для Media Station X.\n'
                'Выберите раздел и нажмите OK.\n'
                'Источники: wals09, tvru, msx.benzac.de.',
    }


def underlay():
    """Underlay page shared by every category page.

    MSX 0.1.112+ only allows `space` items in an underlay, and a slideshow can
    not be started from there (a `slideshow:` action needs a page context, and
    `space` items are not selectable), so the backdrop is delivered by a tiny
    interaction plugin instead (plugin/backdrop.html). Its data switches the
    rotation on, and its `init` request returns the page footer with a hint that
    is visible while no tile is focused.
    """
    return {
        'action': 'interaction:load:{}?slides={}/slides.json'.format(PLUGIN, ASSETS),
        'data': {'backdrop': 'auto'},
        'items': [
            {
                'type': 'space',
                'round': False,
                'layout': '0,4,12,2',
                'offset': '-1,0.2,2,-0.5',
                'color': 'msx-black-soft',
            },
            {
                'id': 'text',
                'type': 'space',
                'layout': '1,4,10,2',
                'headline': '',
                'text': '',
            },
        ],
    }


def tile(e, extra_badge=''):
    badge = (e.get('badge') or '').strip()
    if extra_badge:
        badge = (badge + ' · ' + extra_badge).strip(' ·') if badge else extra_badge
    it = {
        'id': e['id'],
        'image': e.get('image') or TILE.format(e['id']),
        'imageFiller': 'cover',
        'selection': {
            'important': True,
            'action': 'data',
            'data': {
                'actions': [
                    {
                        'action': 'update:content:underlay:text',
                        'data': {
                            'headline': e['name'],
                            'text': e['desc'] or 'Без описания.',
                        },
                    },
                    {
                        # pin the tile artwork as backdrop (the plugin ignores
                        # the random timer while a slide is pinned)
                        'action': 'interaction:commit',
                        'data': {
                            'backdrop': '{}/tiles/{}.jpg'.format(ASSETS, e['id']),
                            'headline': e['name'],
                        },
                    },
                ],
            },
        },
        'action': e['action'],
    }
    if badge:
        it['badge'] = badge
    return it


def custom_tile(category_id):
    """Entry to the device-local links stored for this category."""
    return {
        'id': 'custom-' + category_id,
        'title': 'Мои ссылки',
        'image': '{}/tiles/custom.jpg'.format(ASSETS),
        'imageFiller': 'cover',
        'badge': 'На этом устройстве',
        'action': 'link:{}/custom.html?category={}'.format(BASE, category_id),
    }


def tile_page(title, entries, extra_badge=''):
    """A `pages` sub-page of tiles (used for the two movie sub-pages)."""
    return {
        'headline': title + ' {txt:msx-white-soft:(' + str(len(entries)) + ')}',
        'items': [tile(e, extra_badge) for e in entries],
    }


def top(extra):
    """Standard root properties of every category page.

    `template`+`items` and `pages` cannot be combined (the pages array would be
    ignored), so templated pages get their properties here instead.
    """
    root = {
        'name': 'tvSA',
        'version': CATS['version'],
        'type': 'list',
        'compress': True,
        'preload': 'next',
        'captionUnderlay': 1,
        'transparent': 1,
        'extension': '{col:msx-white-soft}{ico:msx-white-soft:event} {now:date:dd.mm.yyyy}'
                     '{tb}{ico:msx-white-soft:access-time} {now:time:hh:mm}',
    }
    root.update(extra)
    return root


def title_row(text):
    """First templated item: a full-width row that repeats the category name."""
    return {
        'type': 'space',
        'layout': '0,0,16,1',
        'headline': text,
        'break': 'line',
    }


def templated(extra, items):
    """List root built from template+items (one row of tiles per page)."""
    return top(dict(extra, template={
        'type': 'default',
        'layout': '0,0,2,2',
        'area': '0,1,16,4',
        'color': 'msx-glass',
        'imageFiller': 'cover',
    }, items=items))


# --------------------------------------------------------------------------
# start object (setup), menu, welcome
# --------------------------------------------------------------------------
def start_object():
    return {
        'name': 'tvSA · Стартовая страница',
        'version': CATS['version'],
        'parameter': 'menu:{}/menu.json'.format(BASE),
        'note': 'Media Station X 0.1.156 или новее.',
        'launcher': {
            'image': HERO,
            'color': '#101418',
        },
    }


def welcome_page():
    """Shown until a start parameter is set up (same on every platform)."""
    return {
        'type': 'pages',
        'headline': 'tvSA',
        'transparent': 0,
        'background': HERO,
        'pages': [{
            'items': [
                {
                    'type': 'space',
                    'layout': '0,0,3,1',
                },
                {
                    'type': 'separate',
                    'layout': '3,1,6,4',
                    'title': '{col:msx-white}Стартовая страница tvSA',
                    'titleHeader': '{col:msx-white}Media Station X',
                    'titleFooter': 'Каталог приложений, кино, IPTV и радио.',
                    'color': 'msx-glass',
                    'action': 'link:https://github.com/sekant242/tvSA#msx',
                },
                {
                    'type': 'control',
                    'layout': '3,5,6,1',
                    'icon': 'settings',
                    'label': 'Настроить стартовый параметр',
                    'action': 'settings:start',
                    'separation': 0.9,
                },
            ],
        }],
    }


def menu_root():
    items = []
    for cid in ['start', 'movie', 'lampa', 'iptv', 'music', 'tv', 'web', 'fxml', 'other']:
        c = CAT[cid]
        items.append({
            'icon': c['icon'],
            'label': c['name'],
            'data': '{}/content/{}.json'.format(BASE, cid),
        })
    items += [
        {'type': 'separator'},
        {'icon': 'info', 'label': 'О странице', 'data': '{}/content/info.json'.format(BASE)},
        {'type': 'settings'},
    ]
    return {
        'name': 'tvSA',
        'version': CATS['version'],
        'headline': 'tvSA',
        'extension': '{col:msx-white-soft}{ico:msx-white-soft:event} {now:date:dd.mm.yyyy}',
        'preload': 'next',
        'menu': items,
    }


# --------------------------------------------------------------------------
# category pages
# --------------------------------------------------------------------------
def page_start():
    """Home page: catalog entries and a local links shortcut."""
    return templated({
        'headline': 'Стартовые страницы',
        'underlay': underlay(),
    }, [title_row('{col:msx-white}Стартовые страницы{col} {txt:msx-white-soft:· лучшие каталоги MSX}')
        ] + [tile(e) for e in BY['start']] + [custom_tile('start')])


def page_movie():
    # This root contains two horizontal subpages (movies and Lampa builds).
    first = tile_page('Фильмы и сериалы', MOVIES)
    first['items'].append(custom_tile('movie'))
    second = tile_page('Lampa и сборки', LAMPASUB, 'Lampa')
    second['items'].append(custom_tile('lampa'))
    return top({
        'type': 'pages',
        'underlay': underlay(),
        'pages': [first, second],
    })


def page_lampa():
    return templated({'underlay': underlay()},
                     [tile(e, 'Lampa') for e in LAMPASUB] + [custom_tile('lampa')])


def page_iptv():
    return templated({'underlay': underlay()}, [tile(e) for e in BY['iptv']] + [custom_tile('iptv')])


def page_music():
    return templated({'underlay': underlay()}, [tile(e) for e in BY['music']] + [custom_tile('music')])


def page_tv():
    return templated({'underlay': underlay()}, [tile(e) for e in BY['tv']] + [custom_tile('tv')])


def page_web():
    return templated({'underlay': underlay()}, [tile(e) for e in BY['web']] + [custom_tile('web')])


def page_fxml():
    return templated({'underlay': underlay()}, [tile(e) for e in BY['fxml']] + [custom_tile('fxml')])


def page_other():
    return templated({'underlay': underlay()}, [tile(e) for e in BY['other']] + [custom_tile('other')])


def page_info():
    """About page: what the page is, how to install it, sources."""
    total = len(ENTRIES)
    text = (
        '{col:msx-white}Что это{col}{br}'
        'Стартовая страница tvSA для Media Station X: каталог приложений, кино, IPTV, '
        'радио и веб-сервисов, собранный в одну сетку. Всего разделов: {ncat}, '
        'записей: {n}.{br}{br}'
        '{col:msx-white}Как подключить{col}{br}'
        'Для установки плейлиста откройте Настройки → Плейлист → Установка и введите короткий код ниже. '
        'Путь с символом / на пульте набирать не нужно.{br}'
        'В браузере: ссылка «Ссылка для браузера» ниже.{br}{br}'
        '{col:msx-white}Ссылка для браузера{col}{br}'
        '{col:msx-blue}https://msx.benzac.de?start=menu:{base}/menu.json{col}{br}{br}'
        '{col:msx-white}Короткий код{col}{br}'
        '{col:msx-yellow}id:vgd:tvsastart{col} — код v.gd ведёт прямо на JSON стартового объекта (MSX 0.1.97+).{br}'
        'Для установки плейлиста не используйте коды, которые ведут на HTML-страницу MSX.{br}'
        'Ввод короткого кода не требует символа /; только цифры, строчные буквы и двоеточия.{br}{br}'
        '{col:msx-white}Источники каталога{col}{br}'
        'wals09.github.io/msx, tvru.github.io, msx.benzac.de (официальные сервисы), '
        'kraycik.github.io, msx.nnmtv.pw, msx.lh1.in, msx.cc.ua.{br}'
        'Ссылки ведут на сторонние ресурсы: tvSA не хранит медиаконтент и не отвечает '
        'за его доступность.{br}{br}'
        '{col:msx-white-soft}Обложки разделов и плиток сгенерированы локально '
        '(assets/gen_art.py). Фоны слайд-шоу — TMDb (image.tmdb.org).{col}'
    ).replace('{ncat}', str(len([c for c in CATS['categories'] if not c.get('sub')])))\
     .replace('{n}', str(total)).replace('{base}', BASE)

    return top({
        'headline': 'О странице',
        'pages': [{
            'items': [
                {'type': 'space', 'layout': '2,0,10,6',
                 'headline': 'tvSA для Media Station X',
                 'text': text, 'color': 'msx-glass',
                 'wrapperColor': 'msx-black-soft'},
                {'type': 'control', 'layout': '0,0,2,1', 'icon': 'home',
                 'label': 'На главную', 'action': 'home'},
                {'type': 'control', 'layout': '0,1,2,1', 'icon': 'settings',
                 'label': 'Стартовый параметр', 'action': 'settings:start'},
                {'type': 'control', 'layout': '0,2,2,1', 'icon': 'refresh',
                 'label': 'Перезагрузить', 'action': '[invalidate:content|reload:content]'},
                {'type': 'control', 'layout': '0,3,2,1', 'icon': 'code',
                 'label': 'Исходники', 'action': 'link:https://github.com/sekant242/tvSA'},
            ],
        }],
    })


PAGES = {
    'start': page_start,
    'movie': page_movie,
    'lampa': page_lampa,
    'iptv': page_iptv,
    'music': page_music,
    'tv': page_tv,
    'web': page_web,
    'fxml': page_fxml,
    'other': page_other,
    'info': page_info,
}


# --------------------------------------------------------------------------
# browser preview (index.html)
# --------------------------------------------------------------------------
CSS = """
:root{--bg:#07090d;--panel:#12161d;--panel2:#0d1117;--line:#1f2733;--text:#e8edf5;
--soft:#9fb0c6;--dim:#6b7a8d;--accent:#ffcf5a;--green:#5ad18a}
*{box-sizing:border-box}
body{margin:0;background:radial-gradient(1200px 700px at 80% -10%,#1a2333 0%,var(--bg) 60%);
color:var(--text);font:15px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Arial,sans-serif}
header{display:flex;align-items:center;gap:18px;padding:22px 28px 10px}
header h1{margin:0;font-size:26px;letter-spacing:.5px}
header h1 span{color:var(--accent)}
header p{margin:0;color:var(--soft);font-size:14px}
nav{display:flex;flex-wrap:wrap;gap:8px;padding:12px 28px 4px}
nav button{background:var(--panel);color:var(--soft);border:1px solid var(--line);
border-radius:999px;padding:7px 14px;font-size:13px;cursor:pointer}
nav button.on{background:var(--accent);color:#141414;border-color:var(--accent);font-weight:600}
main{max-width:1500px;margin:0 auto;padding:8px 28px 10px}
.hero{position:relative;display:flex;align-items:center;gap:26px;margin:14px 0 18px;
border:1px solid var(--line);border-radius:18px;overflow:hidden;min-height:210px;
background:#0b0f14 center/cover no-repeat}
.hero:before{content:"";position:absolute;inset:0;
background:linear-gradient(90deg,rgba(7,9,13,.94) 0%,rgba(7,9,13,.72) 45%,rgba(7,9,13,.25) 100%)}
.hero>*{position:relative}
.hero .txt{padding:24px 28px;max-width:720px}
.hero h2{margin:0 0 6px;font-size:30px}
.hero p{margin:0;color:var(--soft)}
.hero .badge{display:inline-block;margin-bottom:10px;padding:3px 10px;border-radius:999px;
background:rgba(255,207,90,.15);color:var(--accent);font-size:12px;letter-spacing:.4px}
.grid{display:grid;gap:14px;grid-template-columns:repeat(auto-fill,minmax(220px,1fr))}
.card{background:var(--panel);border:1px solid var(--line);border-radius:14px;overflow:hidden;
display:flex;flex-direction:column;transition:transform .12s ease,border-color .12s ease}
.card:hover{transform:translateY(-2px);border-color:#3a4a60}
.card .art{height:96px;background:#161c25 center/cover no-repeat;position:relative}
.card .art b{position:absolute;inset:auto auto 6px 10px;font-size:12px;letter-spacing:.4px;
color:#fff;text-shadow:0 1px 4px #000}
.card .body{padding:11px 13px 13px;display:flex;flex-direction:column;gap:6px;flex:1}
.card h3{margin:0;font-size:15px}
.card p{margin:0;color:var(--dim);font-size:12.5px;flex:1}
.card a{color:var(--accent);font-size:12.5px;word-break:break-all;text-decoration:none}
.card a:hover{text-decoration:underline}
footer{max-width:1500px;margin:0 auto;padding:6px 28px 30px;color:var(--dim);font-size:12.5px}
.about{max-width:900px;line-height:1.65}
.about code{background:#0d1117;border:1px solid var(--line);border-radius:6px;padding:1px 6px}
.about li{margin:4px 0}
"""

JS = """
const CATS = window.__CATS__, ITEMS = window.__ITEMS__;
let current = 'start';
const el = id => document.getElementById(id);
function card(e){
  const d = document.createElement('div'); d.className='card';
  d.innerHTML = `<div class="art" style="background-image:url('assets/tiles/${e.id}.jpg')">` +
    (e.badge?`<b>${e.badge}</b>`:'') + `</div><div class="body"><h3></h3><p></p>` +
    `<a target="_blank" rel="noopener"></a></div>`;
  d.querySelector('h3').textContent = e.name;
  d.querySelector('p').textContent = e.desc || '';
  const a = d.querySelector('a'); a.textContent = e.action; a.href = e.href;
  d.addEventListener('mouseenter', () => { el('hl').textContent = e.name; el('tx').textContent = e.desc || ''; });
  return d;
}
function render(){
  const c = CATS.find(x => x.id === current);
  document.querySelectorAll('nav button').forEach(b => b.classList.toggle('on', b.dataset.id === current));
  const hero = el('hero');
  hero.style.backgroundImage = "url('assets/cat/" + c.id + ".jpg')";
  el('hTitle').textContent = c.name;
  el('hDesc').textContent = c.desc + ' · ' + ITEMS.filter(e => e.folders.includes(c.id)).length + ' записей';
  el('hl').textContent = c.name; el('tx').textContent = c.desc;
  const grid = el('grid'); grid.innerHTML = '';
  if (c.id === 'info'){ el('about').style.display='block'; grid.innerHTML=''; return; }
  el('about').style.display='none';
  ITEMS.filter(e => e.folders.includes(c.id)).forEach(e => grid.appendChild(card(e)));
}
document.querySelectorAll('nav button').forEach(b => b.addEventListener('click', () => { current = b.dataset.id; render(); }));
render();
"""


def preview():
    data_cats = [{'id': c['id'], 'name': c['name'], 'desc': c['desc']}
                 for c in CATS['categories'] if not c.get('sub')]
    data_items = [{'id': e['id'], 'name': e['name'], 'desc': e['desc'],
                   'folders': e['folders'], 'badge': e.get('badge', ''),
                   'action': e['action'], 'href': href_of(e['action'])}
                  for e in ENTRIES]
    nav = '\n'.join('      <button data-id="{}">{}</button>'.format(c['id'], html.escape(c['name']))
                    for c in data_cats)
    about = """
      <div class="hero" id="hero"><div class="txt">
        <div class="badge">Media Station X</div>
        <h2 id="hTitle">Стартовые страницы</h2>
        <p id="hDesc"></p>
      </div></div>
      <div class="grid" id="grid"></div>
      <div class="about" id="about" style="display:none">
        <h2>Как подключить страницу</h2>
        <ol>
          <li>Настройки → <b>Плейлист</b> → <b>Установка</b> (Start Parameter → Setup).</li>
          <li>Введите короткий код <code>id:vgd:tvsastart</code> (MSX 0.1.97+).
              Он ведёт прямо на JSON стартового объекта, не на HTML-страницу.
              Символ <code>/</code> на пульте вводить не нужно.</li>
          <li>В браузере: <a href="https://msx.benzac.de?start=menu:{base}/menu.json" target="_blank" rel="noopener">
              msx.benzac.de?start=menu:{base}/menu.json</a>.</li>
        </ol>
        <p>Проверить страницу целиком: <code>https://msx.benzac.de?start=menu:{base}/menu.json&amp;welcome=none</code>.
        Изменения данных видны сразу; старые версии JSON MSX может держать в кэше —
        тогда помогите ему действием <code>release:menu</code> или очисткой данных приложения.</p>
        <h2>Что внутри</h2>
        <ul>
          <li>{n} записей в {ncat} разделах; каждая плитка ведёт на внешний ресурс
              (<code>link:</code>, <code>menu:</code>, <code>content:</code>) или в меню MSX.</li>
          <li>Фон — плагин <code>plugin/backdrop.html</code>: кадр TMDb меняется раз в 30 секунд,
              при выборе плитки на фон ставится её обложка и появляется описание
              (<code>selection</code> → <code>interaction:commit</code>).</li>
          <li>Обложки разделов и плиток нарисованы локально (<code>assets/gen_art.py</code>),
              поэтому страница не зависит от чужих картинок.</li>
        </ul>
        <h2>Источники</h2>
        <p>wals09.github.io/msx, tvru.github.io, msx.benzac.de, kraycik.github.io,
        msx.nnmtv.pw, msx.lh1.in, msx.cc.ua. Ссылки ведут на сторонние ресурсы:
        tvSA не хранит медиаконтент и не отвечает за его доступность.</p>
      </div>
""".format(base=BASE, n=len(ENTRIES),
           ncat=len([c for c in CATS['categories'] if not c.get('sub')]))

    doc = """<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>tvSA · стартовая страница для Media Station X</title>
<style>{css}</style>
</head>
<body>
<header>
  <h1>tv<span>SA</span></h1>
  <p>Стартовая страница для Media Station X · предпросмотр данных из <code>content/*.json</code></p>
</header>
<nav>
{nav}
</nav>
<main>
{about}
</main>
<footer>
  Онлайн-версия: <a href="https://msx.benzac.de?start=menu:{base}/menu.json" target="_blank" rel="noopener">msx.benzac.de?start=menu:{base}/menu.json</a> ·
  исходники: <a href="https://github.com/sekant242/tvSA" target="_blank" rel="noopener">github.com/sekant242/tvSA</a>
</footer>
<script>window.__CATS__ = {cats};
window.__ITEMS__ = {items};</script>
<script>{js}</script>
</body>
</html>
""".format(css=CSS, nav=nav, about=about, base=BASE, js=JS,
           cats=json.dumps(data_cats, ensure_ascii=False),
           items=json.dumps(data_items, ensure_ascii=False))
    with open(os.path.join(ROOT, 'index.html'), 'w', encoding='utf-8') as f:
        f.write(doc)
    print('index.html', os.path.getsize(os.path.join(ROOT, 'index.html')), 'B')


def href_of(action):
    """Browser counterpart of an MSX action (for the preview links)."""
    a = action.strip()
    for p in ('link:', 'menu:', 'content:', 'panel:'):
        if a.startswith(p):
            rest = a[len(p):]
            if p == 'link:':
                return rest
            if p in ('menu:', 'content:', 'panel:') and rest.startswith('http'):
                return rest
            return 'https://msx.benzac.de?start=' + a
    return 'https://msx.benzac.de?start=' + a


# --------------------------------------------------------------------------
def main():
    dump(os.path.join(ROOT, 'start.json'), start_object())
    dump(os.path.join(ROOT, 'menu.json'), menu_root())
    for cid, fn in PAGES.items():
        page = fn()
        dump(os.path.join(CONTENT, cid + '.json'), {k: v for k, v in page.items() if v is not None})
    dump(os.path.join(CONTENT, 'welcome.json'), welcome_page())
    preview()


if __name__ == '__main__':
    main()
