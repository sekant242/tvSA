/* Собирает веб-версию Lampa для браузерных регрессий (tests/*.lampa.cjs).
 *
 *   node tools/build-lampa-web.cjs /path/to/lampa-source
 *
 * На входе — исходники Lampa (https://github.com/yumata/lampa-source), в них
 * должен быть выполнен `npm install`. На выходе — <source>/build/web с
 * index.html, app.js, css/ и vender/, как и ждёт LAMPA_PUBLIC_DIR.
 *
 * Скрипт повторяет шаги gulpfile.js Lampa (rollup + sass + копирование
 * public/), но без watch/browser-sync и без задач публикации.
 */
'use strict';

const path = require('path');
const fs = require('fs');

const source = process.argv[2] || process.env.LAMPA_SOURCE_DIR;
if (!source) {
  console.error('Укажите каталог исходников Lampa: node tools/build-lampa-web.cjs /path/to/lampa-source');
  process.exit(1);
}

const root = path.resolve(source);
const out = path.join(root, 'build', 'web');

function copyDir(from, to) {
  fs.mkdirSync(to, { recursive: true });
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    const src = path.join(from, entry.name);
    const dst = path.join(to, entry.name);
    if (entry.isDirectory()) copyDir(src, dst);
    else fs.copyFileSync(src, dst);
  }
}

function requireFrom(dir, name) {
  return require(require.resolve(name, { paths: [dir] }));
}

(async () => {
  const { rollup } = requireFrom(root, 'rollup');
  const { babel } = requireFrom(root, '@rollup/plugin-babel');
  const commonjs = requireFrom(root, '@rollup/plugin-commonjs');
  const { nodeResolve } = requireFrom(root, '@rollup/plugin-node-resolve');
  const worker = requireFrom(root, 'rollup-plugin-web-worker-loader');
  const sass = requireFrom(root, 'sass');

  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });

  console.log('rollup: src/app.js -> build/web/app.js');
  const presetEnv = require.resolve('@babel/preset-env', { paths: [root] });
  const bundle = await rollup({
    input: path.join(root, 'src', 'app.js'),
    cwd: root,
    plugins: [
      babel({ babelHelpers: 'bundled', presets: [presetEnv] }),
      commonjs(),
      nodeResolve(),
      worker()
    ],
    onwarn() { }
  });
  await bundle.write({ file: path.join(out, 'app.js'), format: 'iife', sourcemap: false });

  console.log('sass: src/sass/app.scss -> build/web/css/app.css');
  const css = sass.compile(path.join(root, 'src', 'sass', 'app.scss'), { style: 'expanded', quietDeps: true });
  fs.mkdirSync(path.join(out, 'css'), { recursive: true });
  fs.writeFileSync(path.join(out, 'css', 'app.css'), css.css);

  console.log('copy: public/ -> build/web/');
  const publicDir = path.join(root, 'public');
  for (const entry of fs.readdirSync(publicDir, { withFileTypes: true })) {
    if (entry.name === 'css') continue;
    const src = path.join(publicDir, entry.name);
    const dst = path.join(out, entry.name);
    if (entry.isDirectory()) copyDir(src, dst);
    else fs.copyFileSync(src, dst);
  }

  console.log('готово:', out);
  console.log('LAMPA_PUBLIC_DIR=' + out + ' npm run test:horror:lampa');
})().catch(error => { console.error(error); process.exit(1); });
