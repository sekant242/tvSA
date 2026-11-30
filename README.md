# tvSA / Для телевизора

## Обзор
Репозиторий содержит 8 плагинов для платформы Lampa (Smart TV), оптимизированных под ES5 и реальные API платформы.

## Плагины

### 1. Ladd Test (`ladd/test.js`, v1.1.0)
- **Назначение**: Диагностический плагин и шаблон.
- **Особенности**:
  - Реализация через `Lampa.Menu.addButton(svg, title, action)`.
  - Использование `Lampa.Manifest.plugins`.
  - Поддержка `Noty` для уведомлений.
  - Диагностическое модальное окно.
- **Установка**: [https://sekant242.github.io/tvSA/ladd/test.js](https://sekant242.github.io/tvSA/ladd/test.js)

### 2. Ladd Export (`ladd/export.js`, v2.0.0)
- **Назначение**: Экспорт/импорт закладок, фаворитов и истории в формате JSON.
- **Особенности**:
  - Полный или по категориям экспорт.
  - Импорт файлов/текста с режимами «слить» или «заменить».
  - Статистическое модальное окно.
  - Иконка в шапке и интеграция с `Lampa.SettingsApi`.
- **Установка**: [https://sekant242.github.io/tvSA/ladd/export.js](https://sekant242.github.io/tvSA/ladd/export.js)

### 3. Ladd Themes (`ladd/themes.js`, v1.2.0)
- **Назначение**: Плагин «Радикальные темы» (10 макетов карточек).
- **Особенности**:
  - Совместимость со Smart TV CSS (`top/right/bottom/left`, `min-height`).
  - Исправление наложения `carousel`.
  - Необязательный переключатель заголовка.
  - `Lampa.Manifest.plugins`.
- **Установка**: [https://sekant242.github.io/tvSA/ladd/themes.js](https://sekant242.github.io/tvSA/ladd/themes.js)

### 4. Ladd DevLog (`ladd/devlog.js`, v2.0.0)
- **Назначение**: Консоль/перехватчик ошибок и просмотрщик.
- **Особенности**:
  - Форматирование ошибок (безопасно для циклических ссылок, стек вызовов).
  - Навигация по D-pad через `Lampa.Controller`.
  - Фильтры, метаданные, прокрутка, копирование, загрузка, очистка.
  - FAB-кнопка с количеством ошибок, кнопка меню.
  - `Lampa.SettingsApi`.
- **Установка**: [https://sekant242.github.io/tvSA/ladd/devlog.js](https://sekant242.github.io/tvSA/ladd/devlog.js)

### 5. Ladd Lite (`ladd/lite.js`, v2.0.0)
- **Назначение**: Оптимизатор для слабых Smart TV/приставок.
- **Особенности**:
  - Реальные селекторы Lampa.
  - Резервное копирование/восстановление нативных флагов.
  - Ленивые изображения.
  - Ограниченный кэш постеров (Cache API).
  - Диагностическое модальное окно устройства.
  - `Lampa.SettingsApi` и `window.LampaLite`.
- **Установка**: [https://sekant242.github.io/tvSA/ladd/lite.js](https://sekant242.github.io/tvSA/ladd/lite.js)

### 6. Ladd Horror (`ladd/horror.js`, v4.6.0)
- **Назначение**: Унифицированный каталог «Ужасы» (100 уникальных фильмов).
- **Особенности**:
  - Анимации CSS `shake`/`wobble`/`pulse`.
  - Слои FX `top/right/bottom/left`.
  - Восстановление темы при загрузке.
  - Пагинация `onMore`.
  - `Lampa.Manifest.plugins`.
- **Установка**: [https://sekant242.github.io/tvSA/ladd/horror.js](https://sekant242.github.io/tvSA/ladd/horror.js)

### 7. Ladd Games (`ladd/games.js`, v2.0.0)
- **Назначение**: Плагин «Games20» (Активность/Canvas) с 20 аркадными играми.
- **Игры**: Тетрис, 2048, Змейка, Арканоид, Пинг-понг, Flappy, Найди пару, Крестики-нолики, Саймон, Реакция, Ударь крота, Сапёр, Космо-защита, Астероиды, Сокобан, Пакман, Разрушитель (Ballz-style `BricksBreaker`), Тир, Башня, Угадай число.
- **Особенности**:
  - Сохранение рекордов в `Lampa.Storage` (`games20_records`).
  - Синглярный триггер `Lampa.Controller` + ввод с клавиатуры (`SPACE`/`WASD`/`F`).
  - Масштабированные координаты касания/клика (подавление синтетических кликов).
  - `_gen`-защищенные таймеры в `TicTacToe`/`Simon`/`Sokoban`.
  - Флаги «Минотавр» (`onLongEnter`/`Space`/`F`/переключатель холста).
  - Настоящий Ballz-style `BricksBreaker` с номерами.
  - Прицел `Clicker`.
  - Нажатие `Stack`/`GuessNumber`.
  - `Lampa.Menu.addButton` и `Lampa.Manifest.plugins`.
- **Установка**: [https://sekant242.github.io/tvSA/ladd/games.js](https://sekant242.github.io/tvSA/ladd/games.js)

### 8. Lampa Games (`g.js`)
- **Назначение**: Плагин «Lampa Games» (Modal) с 20 играми.
- **Игры**: Тетрис, Змейка, 2048, Пасьянс, Арканоид, Понг, Покер, 21, Пятнашки, Трубопровод, Xonix, Sokoban, Судоку, Шашки, Шахматы, Маджонг, Морской бой, Три в ряд, Party, Пазл.
- **Особенности**:
  - **Реальные API**: `Lampa.Manifest.plugins`, `Lampa.Menu.addButton` (с повторными попытками), `Lampa.Modal.open` (jQuery HTML + `onBack` + `Lampa.Controller`), `Lampa.Favorite.get` + `Lampa.TMDB.image` + процедурный фалбэк для пазла, `Lampa.Storage` (рекорды), `Lampa.SettingsApi`.
  - **Управление**: D-pad/OK/Back (телевизионный пульт), клавиатура, мышь/касание.
  - **Звук**: WebAudio эффекты.
  - **Важно**: это демо-версия модального окна с играми — все 20 игр пока заглушки (только текст и обработчики ввода). Рабочие версии игр — в `ladd/games.js`. Подробности: [AUDIT.md](AUDIT.md).
- **Установка**: [https://sekant242.github.io/tvSA/g.js](https://sekant242.github.io/tvSA/g.js)

## Установка
Скопируйте ссылки выше в раздел «Плагины» приложения Lampa или используйте менеджер плагинов.

## Контроль и настройки
- **Пульт**: D-pad (перемещение), OK (выбор/действие), Back (назад).
- **Клавиатура**: `SPACE`/`WASD`/`F` (игры), `Enter` (выбор), `Esc` (назад).
- **Настройки**: Доступны через `Lampa.SettingsApi` в соответствующих плагинах.

## Лицензия
MIT (см. репозиторий).
