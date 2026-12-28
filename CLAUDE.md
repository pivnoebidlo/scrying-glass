# Scrying Glass

Electron-приложение для мастера D&D: окно управления у мастера и экран игроков на втором мониторе
(портреты, фон, карты с туманом войны, музыка и атмосфера, сцены, трекер инициативы).

## Общение и стиль
- Пользователь говорит по-русски, обращаться на «ты».
- In user-facing copy, always spell out “Scrying Glass” in every language.
- Since 0.27.0 the project is going multilingual (decided 2026-10-16):
  - commit messages — in English (title + list of changes + the `Co-Authored-By` line, see git log);
  - code comments — in English for new and changed code (old Russian comments are not rewritten en masse);
  - interface text — never hard-coded: `t('key')` (see «Локализация» below); English and Russian are written
    together; Russian UI text — на «вы»/безличные, English — plain and short;
  - README — English `README.md` + Russian `README.ru.md`; a feature change updates both.
- Интерфейс в духе Obsidian.

## Локализация
- Core — `src/shared/i18n/core.ts`: languages `LANGS` (en, ru), `resolveLang` ('auto' → OS language if we have it,
  else **English**), plural forms through `Intl.PluralRules` (`{ one, few, many, other }`, picked by `params.count`),
  `{placeholders}`. Messages: `src/shared/i18n/app.ts` (shell, module titles, tile actions, badges) — `en` is the
  source of truth, `ru: Messages<typeof en>` (a missing key fails the type check); merged in `shared/i18n/index.ts`
  (`tr(lang, key, params)`, non-reactive `t` for the main process and plain code).
- Dictionaries by part: `shared/i18n/app.ts`, `modules/<module>/i18n.ts` (key prefix — the module or a short form:
  `adv.`, `init.`, `cmpui.`, `best.`…), `systems/i18n.ts` (`pack.`, `sys.`), a system plugin's own (`systems/dnd5e/i18n.ts`:
  `dnd.`, its tools, compendium types, `best.lss*` — all D&D text lives there), `main/i18n.ts` (`core.` —
  system dialogs, errors, default file names). New dictionary — import and spread into `en` / `ru` in
  `shared/i18n/index.ts`.
- Windows: `t` from `renderer/lib/i18n.svelte.ts` (reactive `locale.lang`, set by `store.svelte.ts` from
  `vault.lang`). Module titles and file actions in `control.ts` are getters (`get title() { return t(…) }`).
  Shared code (`shared/`, `systems/`, module `main.ts`, anything the main process or tests import) uses the shared
  `t` from `shared/i18n`; it is still reactive in the windows: `trackLang` makes it read `locale.lang`.
- Label tables in shared code are getters, not values: `labels(keys, prefix)` (record of getters — abilities,
  ladders, ratings), `get title()` in object literals. Never spread a getter (`...obj` evaluates it once).
- What is not translated: data (names, folder names, entry files, select options of compendium fields, conditions
  already set on a combatant), stat block labels (`systems/dnd5e/stats.ts` `dict(card.lang)` — the card language),
  spellcasting text of a card (`spells.ts`). Tests that check Russian text call `setLang('ru')` in `beforeAll`.
- Updates: `main/updates.ts` (GitHub `/releases/latest`), compare — `shared/updates.ts` (`isNewer`); setting
  `settings.updates` (`check`, `skip`), IPC `updates:*`; on launch (5 s later) — event `updates:available` →
  `renderer/control/UpdateBanner.svelte`; the General settings section has the switch and «Check now».
- Theme of the control window: `settings.theme` ('auto' | 'dark' | 'light' | 'parchment' | 'space' | 'neon' | 'gothic' | 'western' | 'wasteland', `THEMES` in shared/vault.ts),
  action `vault/setTheme`, state `vault.theme`; an adventure's own theme — `adventures.themes[папка | '']` (действие `setTheme`, null — как в настройках; меню `Switcher`), важнее настройки: `adventureTheme` (shared/adventures.ts) в `store.svelte.ts` и `themeNow` в main/index.ts (`broadcastState` переключает фон окна и `nativeTheme`), уходит в корзину (`AdventureData.theme`) и в .sgpack (`manifest.theme`, `validManifest` берёт только известную открытую); the core sets `nativeTheme.themeSource` and the window background
  (`applyTheme`), the window — `<html data-theme>` (`applyTheme` in store.svelte.ts, the last one cached in
  localStorage for the next launch). Colours — only tokens in `renderer/lib/theme.css` (incl. `--warning`,
  `--success`, `--on-accent` — text on an accent background: dark on the cyan of space); hard-coded colours only on pictures and on the player screen.
- Заголовок окна: полоса вкладок — заголовок (`settings.titleBar`, нет — вкл. в macOS, выкл. (бета) в Windows/Linux;
  IPC `window:titleBar` / `window:setTitleBar`; режим ставится при создании окна — смена пересоздаёт окно мастера
  (`recreateControlWindow`, на том же месте; новое окно открывает настройки — `openSettings` в localStorage, App.svelte)). `createControlWindow(frame)`
  в `main/windows.ts`: 'mac' — `titleBarStyle: 'hidden'`, светофор в строке заголовка (`trafficLightPosition`), 'overlay' —
  системные кнопки поверх правого верхнего угла (`titleBarOverlay`, цвета темы шлёт `applyTheme` в store.svelte.ts →
  `window:titleBarColors`). Окно узнаёт режим из `--sg-frame` (`window.api.frame`) → `<html data-frame>`, полноэкранный
  macOS — `data-fullscreen`. Высота строки — `--title-h` (38px = полоса вкладок); перетаскивают `.drag` (полоса
  вкладок, строки над полосой модулей и боковой панелью, заголовок правой панели, полоса в `Welcome`), кнопки и поля в
  них — нет (`theme.css`). Области перетаскивания не видят слоёв: всё `position: fixed` поверх них помечено
  `-webkit-app-region: no-drag` — новому всплывающему окну нужна та же строка. Строка заголовка есть во всех режимах:
  над боковой панелью справа — поиск ⌘K (`openQuickSearch`, renderer/lib/quicksearch.svelte.ts), журнал бросков
  (`rolls.open`, пустой — с подсказкой), корзина (`openTrash` из vault/ui/ui.svelte.ts, число — `trashCount`) и «Скрыть» (слева в macOS — светофор, туда ничего не ставить), при скрытой панели
  «Показать» — в начале полосы вкладок (`Tabs.svelte`). В конце полосы — список вкладок (меню под стрелкой). Правая
  панель скрывается (`workspace.panelOpen`); состояние экрана игроков — `ScreenStatus.svelte` (точка + быстрые кнопки) в
  её заголовке, а при скрытой панели — в конце полосы вкладок. Windows/Linux: правый край строки отдан системным
  кнопкам — `--controls-w` (theme.css, из `env(titlebar-area-*)`).
- Горячие клавиши: один реестр — `shared/hotkeys.ts` (`HOTKEYS`: id, группа, сочетание «Mod+Shift+A» по месту клавиши —
  `e.code`, раскладка не важна; Mod — ⌘ на Mac, Ctrl в остальных, ⌘ и Ctrl оба считаются Mod). Обработчик проверяет
  `matches(e, id)`; переназначаемые (`edit`: настройки, поиск, затемнение, музыка, ряд сцен — `range`, `rowNumber`,
  `combosOf`, `normalizeCombo`: меняется модификатор всего ряда) мастер меняет в «Настройки» →
  «Горячие клавиши» (`renderer/control/Hotkeys.svelte`, запись нажатием, `comboProblem` — без модификатора, системные
  `RESERVED`, занятые; `alsoUsedBy` — предупреждение о местных) → `settings.hotkeys` → `vault.hotkeys` → `setHotkeys`
  (ядро — и меню: `accelerator('settings')`). Остальные — только для справки; сделать переназначаемым — `edit` и
  `matches()` в обработчике. Подсказки у кнопок — `hint(подпись, id)` («Поиск · ⌘K»), подпись — `hotkeyLabel` /
  `comboLabel`; в текстах — `{mod}` (`modKey()`), ⌘ в строки перевода не писать. Окна читают сочетания реактивно
  (`trackHotkeys` в store.svelte.ts, как `trackLang`).
- Пасхалка «Старая школа» (не раскрывать в README): в «Настройки» → «О программе» набрать «oldschool» или «nc\nc» (по
  `e.code` — любая раскладка; `About.svelte`, `WORDS`) → скрытая тема `oldschool` (`HIDDEN_THEMES` в shared/vault.ts; в списке тем — только
  найденные: `settings.themesFound` → `vault.themesFound`; `themeBefore` — тема до неё). Вид — `theme.css` (синие
  панели DOS-менеджера, шрифт PxPlus IBM VGA 8x16 — `renderer/lib/fonts/oldschool/`, VileR, CC BY-SA 4.0, в `CREDITS`),
  полоса F-клавиш внизу — `control/FKeys.svelte` (F1 — горячие клавиши, F2 — настройки, F7 — поиск, F10 — назад к
  `themeBefore`). Название «Norton Commander» в интерфейсе не писать (чужая марка). Код Konami (↑↑↓↓←→←→BA вне полей ввода,
  `renderer/lib/eggs/konami.ts`) — дождь к20 и золотая натуральная 20 в окне мастера (`control/KonamiRain.svelte`, canvas
  поверх всего, только у мастера; при `prefers-reduced-motion` — одна подпись). Мимик в редакторе карт: двойной щелчок по сундуку в режиме «Выбрать» — вид предмета `mimic` (`swapKind`; в палитре его нет, `PROP_KINDS` с 0.106, рисуется сундуком — игроки не отличат), у мастера поверх — глаза следят за курсором, при пробуждении — зубы (`chomp` в `MapCanvas`); снова двойной — сундук. Новые пасхалки — по теме игры
  (три натуральные 20 подряд, «Тарраска» в поиске, 7 щелчков по 🔮, мимик 1 апреля).
- About: `shared/about.ts` (addresses, `CREDITS` — attribution the CC BY licenses require; only these links open,
  IPC `app:openLink`), section `renderer/control/About.svelte` (settings section `about`). The app menu — `main/menu.ts`
  (`buildMenu`, in the interface language, rebuilt on a language change; «About» / «Settings…» → event
  `app:openSettings`; the macOS About panel — `setAboutPanelOptions`).
- Setting: `settings.language` in settings.json ('auto' | lang), action `vault/setLanguage`, state `vault.language`
  (setting) and `vault.lang` (resolved); section «General / Общие» in the settings window (`Settings.svelte`).
- Migration plan: 1) foundation + shell (done); 2) modules, systems, main process (done); 3) built-in content in English (done: compendium
  SRD, random tables, Fate; the bestiary was bilingual already); 4) README in English + README.ru.md (done).
- Built-in content by language: compendium books of installed packages
  (`content/<id>/compendium/`; a window shows the
  interface language, else English; `en` / `ru` — the title in the other language, found by search and [[links]]),
  built-in sounds — the file name is the id, the title is `builtinSoundTitle` (`shared/sounds.ts`, keys `sounds.builtin.*`).

## Команды
    npm run dev        # разработка (окна перезагружаются при сохранении)
    npm run build      # сборка в out/
    npm start          # запуск собранной версии
    npm run typecheck  # svelte-check: проверка типов .ts и .svelte
    npm test           # тесты ядра (vitest, tests/*.test.ts): кубы, порядок, инициатива, карты, хранилище
    npm run import-srd # пересобрать бестиарий SRD D&D content/dnd5e-srd/bestiary/ (нужен интернет)
    npm run import-compendium # пересобрать справочник SRD D&D content/dnd5e-srd/compendium/ (нужен интернет)
    npm run import-pf2e # данные Pathfinder 2e: content/pf2e-core/ из данных pf2e для Foundry (только ORC; нужны git и интернет)
    npm run build-content # упаковать content/<id>/ → dist/content/<id>.sgcontent (скачиваемое содержимое систем)
    npm run build-fate # справочник Fate: content/fate-core/compendium/fate-core.<lang>.json из scripts/fate-core.<lang>.md
    npm run build-fitd # справочник FitD: content/fitd/compendium/fitd.<lang>.json из scripts/fitd.<lang>.md
    npm run dist       # установщик для своей системы в dist/ (настройки — electron-builder.yml)
    npm run icon       # build/icon.png из build/icon-dragon.png

Перед коммитом: `npm run typecheck`, `npm test` и `npm run build` без ошибок. Тесты — для чистых функций и
действий модулей (`tests/helpers.ts`: контекст без Electron, дерево хранилища из путей, вызов действия); Electron
и окна в них не поднимаются. Vitest 3.2 — он работает поверх Vite 7, который нужен electron-vite.

## Выпуск
- GitHub, публичный репозиторий, лицензия GPL-3.0-or-later. Сборки только 64-битные: macOS arm64 и x64 (dmg),
  Windows x64 (nsis), Linux x64 (deb, rpm, AppImage). Тег `v<версия>` (равна version в package.json) запускает
  `.github/workflows/release.yml` → черновик релиза. `check.yml` — типы, тесты и сборка на каждый push в main.
- Не подписываем (пользователь решил пока так): macOS — ad-hoc подпись (`identity: '-'`), без нотаризации.
- В package-lock.json однажды оказалась испорченная версия caniuse-lite (`1.0.4.001815` вместо `1.0.30001815`):
  локально всё ставилось из кэша, а `npm ci` на GitHub упал с 404. Если npm пишет EINVALIDTAGNAME или 404 на
  странную версию — чинить запись в lock-файле, а не обходить через `overrides`.

## Стек и версии (не обновлять вслепую)
- Electron 44, electron-vite 5 (требует Vite ≤ 7), Svelte 5 + @sveltejs/vite-plugin-svelte 6, Lucide (@lucide/svelte),
  pdf.js (pdfjs-dist 6.3.289 — точная версия; обновлять — проверить PDF в журнале).
- TypeScript 6, а не 7: svelte-check пока не поддерживает TS 7 (у него нет старого JS API).
- Electron 44 не скачивает бинарник при установке, это делает `postinstall` (`node node_modules/electron/install.js`).

## Устройство
- `src/main/` — ядро: единое состояние, хранилище (vault), сохранение, окна (`windows.ts`), отдача файлов
  по протоколу `sg-asset://v/<путь>` с поддержкой Range (`assets.ts`), перенос данных 0.3 (`migrate.ts`).
  `?w=<ширина>` — миниатюра (`thumbs.ts`, кэш в `<userData>/thumbs`, адрес даёт `thumb()` из `shared/vault.ts`):
  в плитках и списках окна мастера; на экране игроков — только полные картинки.
- `src/preload/` — `window.api`. `src/shared/` — типы; `AppState` и типы действий выводятся из списка модулей.
- `src/renderer/control/` — оболочка окна управления (полоса модулей, боковая панель, вкладки, правая панель
  «Экран игроков», настройки ⌘,). `src/renderer/display/` — окно игроков. `src/renderer/lib/` — общее:
  `store.svelte.ts`, `Stage.svelte` (сцена игроков, она же превью), `ImageCard`, `Slider`, `contrib.ts`, `nav.ts`.
  Плитки картинок и записок по щелчку игрокам ничего не показывают (только кнопки на плитке). Ничего не прячется до
  наведения: на плитке всегда `TileBar` (renderer/lib) — главное действие вкладки (`primary` у `ImageCard`) кнопкой с
  подписью и «⋯» со всеми действиями (`ContextMenu`, правый щелчок — то же); в списках (карты, сцены, журнал) главная
  кнопка видна всегда, остальное — меню (правый щелчок, «⋯» у выбранного; позиция — `menuAt`).
  Пояснения в интерфейсе: видимая подсказка — не длиннее строки; длиннее — `renderer/lib/Lead.svelte` (`<p class="faint"><Lead
  text={t('…')} /></p>`: первая строка с «…» и «(?)» со всем текстом) или просто «(?)» — `renderer/lib/HelpTip.svelte`
  (щелчок, не наведение; Esc и щелчок мимо закрывают). Целиком остаются предупреждения, текст диалогов, пустые состояния.
  Подсказки пустых блоков правой панели — одна строка. Плейсхолдер — пример, а не инструкция (кроме больших полей).
  Правило: у всего, с чем можно что-то сделать (строка списка, плитка, папка дерева, фишка подборки), правый щелчок
  открывает меню с теми же действиями, что «⋯» или кнопки этого пункта (`ContextMenu` + `menuAt`); общие наборы —
  `cardMenu` (`bestiary/ui/menu.svelte.ts`), `entryMenu` (`compendium/ui/menu.svelte.ts`), `folderMenu`
  (`vault/ui/folderMenu.svelte.ts`). Новому списку — сразу и меню. Новым кнопкам —
  не `display: none` / `opacity: 0` до `:hover`; двойной щелчок по картинке — просмотр крупно у мастера: `viewImage(путь, плитка)` из
  `lib/view-image.svelte.ts` (соседние — элементы `data-view` той же сетки), окно — `Lightbox.svelte` в `App.svelte`
  (← →, Esc, ⌘C — копировать картинку: IPC `files:copyImage` → `copyImageFile` в `main/files.ts`, PNG; те же `imageActions`; короткие подписи кнопок — `FileAction.tip`). Двойной щелчок по записке —
  редактор. Подборка правой панели по щелчку по-прежнему показывает.
  Название под плиткой — `lib/NameField.svelte` (правка на месте). Переименование файла — IPC `vault:rename`
  (`renameFile`): `renamePath` (shared/vault.ts) правит путь в состоянии всех модулей синхронно, до того как
  наблюдатель увидит пропажу, и `renameVaultImage` — портреты карточек. Портрет: есть своя карточка — меняется её
  название (`bestiary.rename`), иначе файл (`portraits/ui/rename.ts`); `portraits.names` (ручные подписи) больше не
  пополняются, старые показываются и стираются при переименовании. `prettyName` не трогает регистр имени, где уже
  есть заглавные. Вид подписи у игроков — `portraits.plate` (тень, лента, свиток, табличка, камень, картуш, мазок кистью — маска SVG, свечение; цвет; шрифт из
  `NOTE_FONTS`), рисует `portraits/ui/NamePlate.svelte` (размеры в em — и на экране, и образцом в настройках; у игроков — во всю ширину
  картинки: `--pw` от `imageWidth` в `Layer.svelte`).
  Стрелки в списках боковой панели — действие `listNav` (`lib/listnav.ts`) на всей панели: модуль только помечает
  пункты `data-nav` (+ `data-depth` в деревьях, `aria-expanded` у папок; ↑ ↓ выбирают щелчком, папку — только
  наводят). Дерево «Файлов» обрабатывает стрелки само (`Tree.svelte`, пункты без `data-nav`).
- `src/modules/<имя>/`:
  - `main.ts` — `defineModule`: состояние, действия, хуки `init` / `onTreeChange`, `persist`.
  - `control.ts` — `defineControl`: иконка, `view`, `sidebar`, `screen` (блок в правой панели) и `screenEmpty`
    (строка «нет» — пустой блок свёрнут; свёрнутые мастером блоки помнит `workspace.screenClosed`), `settings`,
    `imageActions` / `audioActions`, `background` (невидимый компонент: проигрыватель, горячие клавиши).
  - `display.ts` — `defineDisplay`: слой экрана игроков с `order` (фон 10, карта 15, портреты 20, раздатка 25, инициатива 30).
  - `ui/` — Svelte-компоненты.
- Новый модуль: папка + одна строка в `src/modules/index.ts`; `control.ts` / `display.ts` подхватываются сами.
- Карточки (монстры, NPC, позже персонажи): формат в `src/shared/cards.ts` — общая обёртка (`system`, `lang`,
  `origin` — перевод/вариант, портреты, заметки) + блок `stats`, который описывает система (`src/systems/<система>/`:
  типы, подписи на разных языках, статблок; реестры `systems/index.ts` и `systems/ui.ts`). Неизвестная система
  показывается как «поле — значение». Одна карточка — один язык, перевод — отдельная карточка с `origin`.
- Пакет игры — «содержимое» в коде (с 0.66; `shared/content.ts`, ядро — `main/content.ts`): `.sgcontent` — ZIP с `content.json`
  (`ContentManifest`: id, family, release, cards, books, license), `system/<id>.json` (`SystemPack`; у семейства плагина нет), `bestiary/<система>.json`, `compendium/<система>.<lang>.json`, `generators/<имя>.json`;
  незнакомую папку ZIP старое приложение просто не берёт. Ставится в `<библиотека>/content/<id>/` (`installContent`: во временную папку, проверка, только известные файлы),
  в установщике ничего игрового нет: системы, карточки и книги читаются только отсюда (`contentDirs`; при установке, удалении, смене библиотеки —
  `contentChanged` в main/index.ts: `loadSystemPacks`, `reloadBuiltin`, `resetBuiltinEntries`), список — `vault.content`. Система из пакета — только чтение, своя копия мастера с тем же id
  (`<библиотека>/systems/`) её заменяет; скачанная отдельно от официального автора уступает пакету (`supersedePacks`, файл — в корзину). Исходники пакетов — `content/<id>/` (`cover.jpg` — обложка для публикации, в пакет не идёт). В «Сообществе» —
  вид `content` (`system` — семейство; сервис 0.8.0, `features: ['content']`), IPC `repo:installContent` /
  `repo:publishContent`, `content:installFile` / `content:remove`, пометки — `settings.repo.content`. Окно: раздел
  каталога «Системы» (рядом с системами, «Данные системы»; не путать с бестиариями — свои карточки мастеров), строки в «Ролевых системах», подсказка `repo/ui/ContentHint.svelte` в «Карточках» и
  справочнике (`SystemPlugin.content` — официальное содержимое семейства, D&D — `dnd5e-srd`), `autoContent` — один раз
  скачать недостающее официальное содержимое включённых систем (обновление с 0.65 и с 0.82, первый запуск; localStorage
  `sg.content.auto`). SRD D&D — `content/dnd5e-srd/` в репозитории (не в установщике), упаковка — `npm run build-content`,
  публикует официальный автор.
- Где карточки: встроенные — в пакетах (Mausritter; SRD D&D: собирает
  `scripts/import-srd.ts` из 5e-bits/5e-database + русского перевода OmnisGM, оба под CC BY 4.0, авторство —
  `content/dnd5e-srd/README.md`; только чтение),
  библиотека `<userData>/library/cards/`, в хранилище — *.json в папках бестиария (роль `bestiary`: monsters / монстры /
  bestiary / …) любого приключения; картинки с диска копируются рядом с карточкой. Место своей карточки — `Place`
  (библиотека или папка бестиария), выбирается в окне `PlacePicker`. Карточки NPC лежат в папках characters рядом
  с портретом; карточка привязана к портрету, если он у неё основной (`bestiary.cardFor`). Добавление в инициативу —
  `bestiary/ui/combat.ts` (портреты карточки раздаются по очереди; у участника своя картинка, сменить — `AvatarPick`). Портреты из characters вместе с карточкой не удаляются (это файлы пользователя).
  Портреты встроенных карточек — в `<библиотека>/srd.json` (ключ — оригинал, общий для переводов), картинки в
  `images/` библиотеки; поэтому корень SRD для картинок = корень библиотеки (`scopeRoot`, `cardAsset`).
  Правка встроенной карточки (как у справочника): `saveCard('srd', …)` пишет карточку библиотеки с полем
  `overrides: <id SRD>` (портреты — по-прежнему в srd.json); `loadLibrary` убирает такие файлы из карточек
  библиотеки в `overrides`, `applySrd` подставляет их содержимое под ссылкой `srd:<id>` (origin и source — от
  встроенной), в списке — `edited`. «Вернуть как в SRD» — `revertSrd` (IPC `cards:revertSrd`, файл — в корзину).
  Редактор встроенной — `Draft.scope = 'srd'`, картинки — через `imageScope`. Перенос .sgpack правки не берёт. Ядро держит их в
  `src/main/cards.ts` вне `AppState` (их сотни, а состояние рассылается после каждого действия); окна берут
  краткий список и полную карточку через `window.api.listCards()` / `getCard(ref)`, пишут через `saveCard` и др.
  id своей карточки хранится в файле (нет или повторяется — производный от пути), файл называется по названию
  карточки. Карточки 0.9 из `.scrying-glass/cards` переносятся в `monsters/` в корне (`migrateHiddenCards`). Картинки карточек: пути от корня библиотеки (`sg-asset://l/…`) или хранилища.
  Вкладка модуля bestiary называется «Карточки» (в ней и NPC, и персонажи партии); «бестиарий» — роль папок и SRD.
  Редактор: `modules/bestiary/ui/CardEditor.svelte` (общая часть) + редактор системы из `systems/ui.ts`.
  Просмотр карточки — `CardView.svelte` (сам грузит карточку по ссылке): во вкладке бестиария и в выдвижной панели
  `CardDrawer` (`bestiary.show(ref)` — открыть её откуда угодно; рисует фоновый компонент бестиария).
- Колдовство в статблоке D&D: `Dnd5eStats.spellcasting` (`systems/dnd5e/spells.ts`: характеристика, СЛ и атака —
  пусто = от характеристики и БМ, группы «заговоры» / «по желанию» / «N/день» / «уровень и ячейки»). Статблок
  показывает его последним блоком особенностей или действий (`spellBlock`, курсивные названия → ссылки `spellLinks`,
  кнопка атаки), редактор — `SpellEditor.svelte` (подсказки названий — `knownNames` из `shared/nameindex.ts`;
  колдовство, записанное текстом, как в SRD, переносит `parseSpellcasting`). Встроенные карточки SRD не переделаны:
  у них колдовство — текстом (в английском SRD 2024 списки дописывает `import-srd.ts` из структуры `spellcasting`
  базы 5e-database — `spellLines`; в `desc` там только вступление).
- Броски: `shared/dice.ts` (разбор «2d6+5», к20 с преимуществом/помехой, крит, 4dF — `rollFate`; лестница Fate —
  `labels` броска пакета), журнал `renderer/lib/rolls.svelte.ts`
  + `RollLog.svelte` — только в окне управления, вне `AppState` (игрокам не показываются). Кнопки — в `StatBlock` и
  `CharacterSheet` (атака — `Block.attack`, у персонажа бонус и урон разбираются из строк листа).
- Картинки вне хранилища (библиотека карточек) в портретах и инициативе — строки «library:<путь>», адрес даёт
  `assetUrl` из `shared/vault.ts`. Переводы карточек группируются по `origin.id` между местами хранения.
- Персонажи игроков: карточка `kind: 'character'`, в `stats` — лист (`systems/dnd5e/character.ts`, вид
  `CharacterSheet.svelte`); система различает лист и статблок по форме (`isCharacter`). Лежат в папках роли
  `party`, сторона «партия». Импорт из Long Story Short — `systems/dnd5e/lss.ts` (тексты LSS — документы
  TipTap/ProseMirror), повторный импорт и «Обновить из LSS…» у карточки
  обновляют её через окно «Что изменилось» (`systems/dnd5e/ImportUpdate.svelte`, разница листов — `systems/dnd5e/diff.ts`; как слияние в git — галочки у
  изменений и строк списков, итог — `mergeCharacter`, уходит в `updateFromExport(…, merged)`; заклинания-карточки LSS
  в экспорте — только id: названия — из таблицы мастера `<библиотека>/lss-spells.json` (пополняет аккаунт мастера —
  ниже; `collectLssSpells` находит заклинания в ответе API LSS, IPC `importers:*`; загрузки из файлов больше нет, блок в настройках «Интеграции» — `LssSettings.svelte`; в репозиторий
  её не кладём — это данные LSS), ненайденные — в `warnings` `fromLss`):
  `importCards` не трогает персонажа, у которого есть карточка (`exportMatch`: `links.lss` — id LSS есть только в адресе
  аватарки, иначе то же имя в той же папке), а возвращает `matches`; `updateFromExport` (IPC `cards:updateFromExport`,
  `cards:pickExport`, `cards:readExport`) пишет новый лист, прежний файл — в корзину. Редактор листа —
  `CharacterEditor.svelte` (смена вида карточки в редакторе переключает статблок и лист).
- Обмен карточками: один JSON `{ scryingGlass: 'cards', version: 1, cards, images }` с картинками в base64
  (`exportCards` / `importCards` в `main/cards.ts`); при импорте id новые, `origin` внутри файла переписывается.
- Хранилище — папка пользователя с деревом любой глубины. Назначение папок по названию: characters, party, backgrounds,
  handouts, maps, music, bestiary. Названия по умолчанию — `DEFAULT_ROLES` в `shared/vault.ts`; свои пользователь задаёт
  в настройках «Файлы» (`settings.roles` в settings.json приложения, общие для всех хранилищ, действие `vault/setRoles`).
  `folderRole()` читает текущие названия из `setRoleNames`: ядро ставит их из настроек, окна — из `vault.roles` при
  каждом обновлении состояния. Первое название роли — основное: с ним приложение создаёт папки. В подсказках писать
  названия через `RoleFolderNames.svelte`, а не вручную.
  Данные приложения — `<хранилище>/.scrying-glass/state.json`, пути относительные. Файлы пользователя приложение
  само не меняет и не удаляет. Исключения: файлы карточек (их создаёт и правит редактор) и удаление по явной
  команде пользователя — только в корзину приложения, с подтверждением (действие `vault/trash`).
- Корзина приложения, как в Obsidian (`main/trash.ts`, типы — `shared/trash.ts`): удалённое переезжает в скрытую
  `.trash` своего места — хранилища или библиотеки (`.trash/<id>/.meta.json` + файлы по прежним путям); системная
  корзина не используется. Туда идут файлы хранилища (`vault/trash`), записи справочника библиотеки (`library:trash`),
  карточки с их картинками (`deleteCard`; при переносе карточки — насовсем) и приключения (`adventures:delete`:
  в `data` — его сцены, заготовки, разметка карт, порядок, подписи; `trash:restore` возвращает их, `remap` при
  занятом названии). Окно — «Файлы» → «Корзина» (`vault/ui/TrashView.svelte`, список — `trash.svelte.ts`, событие
  `trash:changed`). Снимки и полные копии `.trash` не берут (скрытые папки пропускаются). Удалять — через `discard`:
  он смотрит настройки (`settings.trash` в settings.json, `TrashSettings`: `keep: false` — сразу насовсем, `days` —
  автоочистка `pruneTrash` при открытии хранилища, смене настроек и раз в час); тексты подтверждений — `deleteWords`.
  Настройки — «Файлы» → «Корзина» (`TrashSettings.svelte`), IPC `trash:settings` / `trash:setSettings`.
- Приключения (`modules/adventures`, правила — `shared/adventures.ts`): отмеченные папки первого уровня и текущее
  приключение (в `state.json`). Вкладки фильтруют содержимое через `visibleIn` (своё приключение + «общее» вне
  приключений), подписи групп — `placeTitle`; «Файлы» показывают всё (дерево — стрелки в `Tree.svelte`; выбор папки
  приключения или папки внутри него делает его текущим — `followAdventure` в `vault/ui/ui.svelte.ts`). Стандартные папки (`STANDARD_FOLDERS`, на
  английском) создаёт действие `ensureFolders` при открытии хранилища. Сцена хранит `adventure` (нет — общая) и части `include` (фон, карта, портреты, раздатка, музыка, атмосфера;
  старые сцены дополняет `init` модуля scenes).
  Переключатель — `header` модуля, оболочка рисует его над любой боковой панелью: только `recentAdventures` (текущее,
  потом `adventures.recent` — пишут `select` / `mark` / `create` через `withRecent`, без дополнений; старые хранилища —
  по алфавиту), пять штук, остальное — «Все приключения…» (вкладка «Приключения»). Дополнение текущим становится
  (страница дополнения), но в переключателе его нет.
  Вкладка «Приключения» — `view` модуля (`ui/Page.svelte`, `order: -1` — первая в полосе; `ui/Sidebar.svelte` — список): плитки (щелчок по обложке — открыть, двойной — выбрать обложку, «⋯» — остальное; стрелки ← → ↑ ↓ — `onkeydown` страницы);
  обложка — `cover.jpg` в папке (`COVER_FILE`, IPC `adventures:setCover` — любая картинка → JPEG до 1600; публикация
  без выбранной обложки берёт её); переименование — IPC `adventures:rename`: папка, `renameAdventurePaths` (shared/adventures.ts:
  пути «from/…», ключи и значение `adventure` / `current` / список) во всех модулях синхронно, пути в .json и `image:` .md папки,
  пометки репозитория переезжают — новая версия той же записи.
  Дополнения: `adventures.supplements` (папка из `list` → вид `SupplementKind`: bestiary / spells / items / rules / tables / collection —
  только подпись, содержимое любое; в папке — роли bestiary и compendium, `missingFolders(f, true)`; `create` / `mark` с
  `supplement`, `setSupplementKind`), `adventures.uses` (приключение → дополнения, `setUses`): `visibleIn` показывает в
  приключении и подключённые (`placeTitle` / `placeOrder` — после своего). Страница дополнения — `ui/Supplement.svelte`
  (`advUi.supplement` в `ui/ui.svelte.ts`; открывает щелчок по плитке и боковая панель): существа — `CardView` / `CardEditor`
  на месте (`bestiary.host = 'adventures'`: `open` / `create` не уходят во вкладку «Карточки»), записи — `EntryCard` /
  `EntryEditor` через `ui` справочника (`cmp.open` — путь и после переименования); новое — сразу в его папки, без
  `PlacePicker`. Публикация — как приключения (`repo.publish = <папка>`, `PublishDialog`: только
  репозитории с `features` 'supplements'): .sgpack с `manifest.supplement` (вид), запись `kind: 'supplement'` + `subkind`
  (`checkPublish` берёт только у дополнения и только слово); импорт (`importPack`) отмечает папку дополнением; каталог —
  раздел «Дополнения», сервис 0.7.0 (тег `repo-v0.7.0`), приложение просит `?kinds=…,supplement`; в корзине —
  `AdventureData.supplement`. Экспорт в файл — тот же `packs:export` (слова — `core.exportSupplement*`).
  Таблицы с броском (`shared/rolltable.ts`): запись справочника типа `table` (поля `roll`, `crit`, `fumble`; текст —
  таблица Markdown с диапазонами, сетка — диапазоны и в заголовке, нумерованные строки или список; `parseRollTable`,
  `runTable` — цепочка по [[ссылкам]] на таблицы, `{2d6}` — `rollInline`; модель редактора — `tableModel` /
  `modelMarkdown`, `splitTable` отделяет описание; перенос строки в ячейке — `<br>`, как в Obsidian: `cellsOf` / `cellText`,
  `entryHtml` рисует его в таблицах; строка без номера сразу после нумерованной продолжает её — вставка из PDF). Визуальный редактор — `compendium/ui/TableEditor.svelte` (внутри
  `EntryEditor` у типа `table`, поле `roll` пишет он); список «Таблицы с броском» на странице дополнения; инструмент
  «Таблицы с броском» — `tools/rolltables/RollTables.svelte` (`ui.tool = 'rollTables'`, общий, выбор — `cmp.open`). Кнопка «Бросить» — в `EntryCard` (не у
  игроков; там же «Выпало» и щелчок по клетке первой таблицы текста — `TablePick`: числа игроков вместо броска, `runTable(…, pick)`), журнал — `rolls.table` / `RollEntry.table`; справочник даёт журналу `rolls.tables` (`resolve`, `offered` —
  таблицы с полем события `TABLE_EVENTS` (`crit` / `fumble` под натуральной 20 / 1, `combat`, `round`, `down`, `watch`;
  в редакторе — группа «Предлагать в журнале бросков»); ставит `EntryDrawer`; события игры — `gameEvents` в
  `compendium/events.ts` по разнице состояний, следит `compendium/ui/TableEvents.svelte` → `rolls.event` — строка
  `RollEntry.event`, только если есть таблицы), Telegram — `rolls.telegram` (фон модуля
  telegram); игрокам — `handouts/toggleEntry` с путём `roll:<id>` (`ROLL_RESULT`; в подборку и сцену не попадает).
- D&D остаётся плагином (решение пользователя 2026-11-06): в 0.93 сравнили лист и статблок с видом пакета, старый лучше «вообще во всём». Ядро игр не знает, плагин выключаемый; перевод D&D на пакет не планируется. Из общего от той работы остались вкладки, таблицы полей, `auto`, ссылки, кнопки атаки, вариант угрозы. В данных D&D — только содержимое пакета SRD: путь, события, таблицы.
- Системы-плагины (решение 2026-10-29: ядро не знает систем по имени, D&D — подключаемая система). Система кодом —
  папка `src/systems/<система>/` и строка в `systems/plugins.ts` (`PLUGINS`) и `systems/ui.ts` (`systemUis`). Общая
  часть — `SystemPlugin` (`systems/plugin.ts`; ядро и окна): `family`, `systems` (`SystemDef`: `short` — метка
  редакции, `about` — строка в настройках систем, `shape` — разная форма stats по виду карточки), `legacy` — система
  данных до выбора систем (`LEGACY_SYSTEM`, у D&D — 2024), `entryTypes` / `entrySubtitle` — типы записей справочника
  (помощники — `shared/entrytypes.ts`: не импортирует системы, иначе цикл). Часть окна — `SystemUi` (`systems/ui.ts`):
  `view` / `editor` (stats по форме), `trackerCells` (нет — `systems/HpCells.svelte`, подписи из полей трекера),
  `tools` (с `families` и `page`) и `claims` (общие генераторы ядра, которые система считает своими: имена, NPC,
  таверны, поселения), `cardActions` (кнопки карточки, `run` может вернуть строку состояния), `newCard` («По образцу
  статблока…» в «+» и под портретом), `paper` (бумажный лист для Telegram), `encounter` (над боем и заготовкой —
  плашка сложности), `entryList` (тип справочника со своим фильтром и группами — заклинания по кругам), `background`
  (невидимый компонент, рисует `App.svelte`). Неизвестная система — `genericTracker` (`systems/tracker.ts`). D&D:
  `systems/dnd5e/plugin.ts` + `ui.ts`, инструменты — `systems/dnd5e/tools/`, бой — `encounter/`, справочник —
  `entries.ts`, `spellfilter.ts`, `spells.svelte.ts`, ссылки на заклинания — `links.ts` поверх `shared/nameindex.ts`; `isDnd` —
  только внутри плагина (`here.ts`). Новое про D&D — в плагин, не проверками в модулях. Импорт персонажей из других
  сервисов — `SystemPlugin.importers` (`CardImporter`, `systems/importer.ts`: `id` — ключ в `card.links`, `detect`,
  `read(json, table)`, `url`, `table` — данные мастера в библиотеке, у LSS — `lss-spells.json`); ядро — `main/cards.ts`
  (`readExport`, `exportMatch`, `updateFromExport`, `importCharacter`, таблица — `fillImporterTable`), IPC
  `cards:pickExport` / `readExport` / `updateFromExport`, `importers:*`; кнопка «Обновить из {short}…» — в `CardView`
  у персонажа системы с импортёром (`importersOf`); окно «Что изменилось» — `SystemUi.importUpdate` (D&D —
  `systems/dnd5e/ImportUpdate.svelte`; нет — `confirm` в фоне бестиария), блок раздела настроек «Интеграции»
  (модуль `modules/integrations` без состояния) — `SystemUi.integrations` (D&D — `LssSettings.svelte`). Аккаунт мастера в
  сервисе — `CardImporter.account` (`ImporterAccount`: страница входа, токен из cookies, `user`, `wanted` — запросы
  недостающего для экспорта, `everything` — вся таблица); ядро — `main/accounts.ts` (окно входа на странице сервиса
  с сеансом `persist:account-<id>`, токен — из его cookies, пароль не видим; запросы — только при импорте и по кнопке),
  дозапрос — `topUp` / `fetchIntoTable` в `main/cards.ts` (`readExport` и `importCards`), IPC `importers:account` /
  `signIn` / `signOut` / `fetchTable`. Персонажи аккаунта — `ImporterAccount.characters` (`AccountCharacters`: адрес списка,
  листа, `idOf` ссылки, `rows`, `asExport`): ядро (`accountCharacters`, `accountExport` в `main/cards.ts`, IPC
  `importers:characters` / `importers:character`) пишет ответ API файлом экспорта во временную папку — дальше путь файла
  (`importInto` в `bestiary/ui/cards.svelte.ts`: совпадение, «Что изменилось»); окно «Из {source}…» — меню «+» «Карточек» и меню кнопки «Импорт персонажа…» «Персонажей» (`portraits/ui/View.svelte`),
  `bestiary/ui/AccountImport.svelte` (`bestiary.accountImport`, в папку партии — `partyPlace`); «Обновить из…» у привязанной
  карточки при входе берёт лист из аккаунта. «Вставить персонажа» (меню «+» и «Импорт персонажа…») — JSON любого импортёра из буфера:
  `clipboardExport` (IPC `importers:clipboard`, `clipboardText` в main/files.ts) → `bestiary.importClipboard`. У карточки без привязки к аккаунту «Обновить из…» —
  меню «из файла» / «из буфера» (`updateFromExport(…, from)`). Экспорт импортёра чужой системы не принимается (`wrongSystem` в
  main/cards.ts: `importCards(…, system)`, `clipboardExport(system)` — система приключения); «Вставить персонажа» — только
  если у системы есть импортёры. Pathbuilder по
  номеру не берём: json.php закрыт проверкой Cloudflare от ботов (решение пользователя — только буфер). LSS: `GET /character/list/` — свои целиком, `GET /character/<id>/` — и чужой,
  открытый по ссылке или выданный мастеру (без входа — 401, без доступа — 403/404 → `core.noAccess`); id листа — `_id`. LSS: JWT — cookie `lss-jwt` (в кавычках, ~30 дней), `/spells/list/?ids=…&edition=`
  (и свои заклинания игроков — копии PHB с `playerId`; общие — только своей редакции, спрашиваем обе),
  `/spells/?edition=` — весь «Гримуар», `/auth/user/`. Русские названия LSS — официальный перевод, у SRD — OmnisGM («Огненные ладони» / «Огненные руки»):
  лист хранит названия LSS, ссылки ведут на запись по английскому — псевдонимы `setNameIndex(names, aliases)` из
  таблицы LSS (`systems/dnd5e/Background.svelte`, IPC `importers:table`, событие `importers:tableChanged`). LSS — `systems/dnd5e/importer.ts` поверх `lss.ts`. Строки плагина — его словарь (`systems/dnd5e/i18n.ts`). Описание
  системы — `SystemDef.about`, у пакета — поле `about` (`Loc`; конструктор — «О системе»). С выключенным D&D его не видно нигде,
  кроме «Ролевых систем» (включить) и «О программе» (атрибуция): разделы настроек и инструменты других систем — только
  включённых.
- Pathfinder 2e — пакет с 0.89 (`content/pf2e-core/system/pf2e.json`, id и семейство `pf2e`; в 0.67–0.88 — плагин с кодом). Правка системы — в конструкторе или JSON. Название — по Community Use Policy Paizo, правила — ORC (атрибуция дословно — `about.credit.pf2e`, `content/pf2e-core/README.md`). От плагина осталось то, что данными не описать: `systems/pf2e/plugin.ts` без систем (`systems: []`, семейство приносит пакет: `FAMILIES` берёт только плагины с системами) — импортёр `pathbuilder.ts` (`ImportedCard.lang`), `sheetEntries`, `content`; `ui.ts` — `claims` общих генераторов и добавление сложных опасностей в инициативу.
  Карточки: новые поля лежат рядом со старыми, ничего не убрано (`pf2eFields` в `shared/oldcards.ts`, зовут `upgradeCard`, импорт Pathbuilder и `scripts/import-pf2e.ts`) — поэтому 0.88 и раньше читают тот же пакет своим кодом, а пакет `pf2e` пропускают (id занят плагином). Признак старой карточки — нет ключа `fort`. Ключи полей только строчные (`save_note`, `hp_note`, `class_dc`, `spell_text`, `feat_text`). Колдовство и черты на листе — Markdown со [[ссылками]], бросок атаки заклинанием — `{1d20+N}`.
  Типы записей с префиксом (`pf2e-spell`, `pf2e-condition`, `pf2e-action`, `pf2e-ability`…) — `SystemPack.entryTypes`; `act` в полях записи — значок действий для строки под названием. За столом (с 0.98, release 7 пакета): хиты `live`, раздел `table` — очки героизма, Очки Фокусировки (`focus` до `focus_max`), ячейки `slot1`…`slot10` до скрытых `slotN_max`; сбросы `daily` / `refocus` / `session`; импорт Pathbuilder заполняет их — `tableFields`. Трекер — `tracker` пакета (`conditions.entries`: состояние открывает запись справочника, значение отбрасывает `conditionValue`), угроза боя — `threat`. Степени успеха — `degreeOf` в `shared/dice.ts`. Данные — `scripts/import-pf2e.ts`: частичный клон foundryvtt/pf2e в `node_modules/.cache/pf2e`, только `publication.license === 'ORC'` из Player Core, Player Core 2, GM Core, Monster Core, Monster Core 2, NPC Core и Howl of the Wild; HTML и обогащения Foundry → наша разметка; лор существ не берём — Reserved Material. Сама система скриптом не пересобирается.
  Новая встроенная система приходит выключенной (`settings.systemsKnown`, `meetNewSystems` в main/index.ts; первый запуск отмечает только D&D). Русский текст — перевод модуля Foundry «Русский перевод Pathfinder 2e и Starfinder 2e» (Доктор#0353, gitlab.com/gnuraco/pf2r; OGL 1.0a, с разрешения автора): `import-pf2e.ts` берёт его файлы Babele по английскому названию (у существ — способности по id предмета) → `compendium/pf2e.ru.json` (`en`) и карточки `<id>.ru` в `bestiary/pf2e.json`; атрибуция — `about.credit.pf2eru`. Часть структурированных полей русских записей берётся из словаря Foundry. Дополнительные книги можно подключать по мере необходимости.
- Ролевая система: у приключения своя (`adventures.systems`, ключ — папка, '' — всё хранилище и общее; нет —
  `LEGACY_SYSTEM`), выбор — `SystemSelect` в меню приключения и при создании. Системы и семейства (`family`: редакции
  D&D 2014/2024 — одно семейство) — `systems/index.ts` (`FAMILIES`, `familyOf`; из плагинов и пакетов); правила —
  `systemFor` / `currentSystem` / `inCurrentFamily` в `shared/adventures.ts`. По семейству текущего приключения
  фильтруются: карточки бестиария (фильтр — только редакции семейства), подсказки боя и меток (`suggest`), ⌘K,
  справочник (`fitsHere`: поле `system` записи, иначе `family` типа — заклинания и т. п. D&D, правила и заметки —
  любые; встроенные книги — своего семейства, выбор редакции — `editionsHere`, когда у семейства несколько систем с
  книгами; типы — `typesHere`). Инструменты системы и `encounter` — только в её приключениях. Система уходит в .sgpack (`manifest.system`) и в корзину с
  приключением.
  Справочник Fate — `content/fate-core/compendium/fate-core.<lang>.json` (`npm run build-fate` из
  `scripts/fate-core.<lang>.md`, тексты свои по Fate Core SRD, CC BY 3.0; тип `skill` — в пакете, `SystemPack.entryTypes`); встроенные записи показываются по семейству
  системы приключения (`editionShown` в store справочника), выбор редакции — у семейства из нескольких систем с книгами.
  Fate Core — пакет системы (`content/fate-core/system/fate-core.json`, id `fate-core`, семейство `fate`; кода системы больше
  нет): аспекты, 18 навыков числами (`hideZero`, бросок `fate` с `labels` — лестница), трюки, восстановление, дорожки
  стресса по формулам от Телосложения и Воли, последствия текстом (ячейки трекера — `Combatant.texts`); «Партия»
  модуля aspects берёт `refresh` из полей карточки.
- Возможности ядра (`shared/features.ts`, с 0.83): ядро не спрашивает, какая это игра. `FEATURES` — реестр: `id` (инструмент с тем же id принадлежит возможности), `since` — формат пакета. Система перечисляет свои в `uses`: пакет — `SystemPack.uses`, плагин — `SystemPlugin.uses`, спросить — `usesHere(adventures, id)` / `usesOf(system)`; инструмент возможности — `USED` в `tools/ui/registry.svelte.ts`. Новая возможность — строка в `FEATURES`, поднять `PACK_FORMAT` и `since`, подписи `sb.feat.<id>` + `.desc`: конструктор (вкладка «Возможности», `FeaturesPanel.svelte`; под включёнными счётчиком и фракциями — их правила: `ExplorationPanel.svelte`, `FactionRulesPanel.svelte` пишут `kit.exploration` / `goalRoll` / `warband`, правила пакета содержимого копируются сюда кнопкой, своё важнее, значение карточки строкой — `templateText` / `templateValue`) покажет её с пометкой «новое» у пакетов старого формата (`freshFeatures`); мастер включает, сохраняет (формат обновится сам) и публикует новую версию, систему переделывать не нужно. Проверки по названию семейства в модулях не писать. Пакеты формата 1 без `uses` получают список по семейству (`oldUses`). Незнакомые id в `uses` сохраняются: поэтому в пакете Mausritter остались id `mouse`, `mausTables`, `mausShop`, `build` — по ним 0.83 показывает свои инструменты-код, новые версии их не знают и берут генераторы.
- Пакеты систем (система — JSON-файл, не код; первая версия): формат, проверка, формулы и броски — `shared/syspack.ts`
  (`SystemPack`: `sections` → поля `FieldDef` типов number / text / textarea / select / dots / track (`boxes` — число или
  ключ поля) / tags / list (`columns`) / formula; `roll` у поля — `RollSpec`: d20, under (к100 со ступенями `levels`),
  bands (PbtA), pool (`success` — счёт успехов, `best` — FitD, `push` — переброс YZE; Year Zero — `kind` основных кубов
  и `groups` (`PoolKind`: base / skill / gear / stress / artifact — к8–к12 с несколькими успехами), единица на base / gear /
  stress — беда (при перебросе остаётся, `kindsResult`), стресс — паника, `pushStress` — переброс добавляет куб стресса;
  `RollChange` — что исход меняет на листе (`bands[].change`, `under.onSuccess` / `onFail`: поле и «1», «-1», «-1к6»), `PackRollResult.change`: лист применяет сразу, если поле отмечается за столом (`apply` в `pack/Sheet.svelte`), журнал показывает и отменяет (`RollEntry.changed`, `rolls.undoChange`), конструктор — `ChangeInput.svelte`; `marked` — часть кубов пула особые (`SpecialPool`, `specialResult`: считаются как обычные, переброс их не трогает, `top` — слова при паре верхних граней с ними, `one` — при провале с единицей, `PackRollResult.onFail` журнал показывает по полю «Нужно»), `pairs` — лишние успехи за пару верхних граней, `pushMax` — предел переброса; `pair` — разделы второй черты: при броске полоса `.ask` предлагает их поля, значение добавляется к пулу, название — «Сила + Драка» (`pairFields`); пример — `samples/systems/blood-pool.json`; у дорожки `heavy` — ключ другой дорожки, тяжёлые отметки в тех же клетках (лёгкий и тяжёлый урон: `heavyOf`, `insideTracks` — её отдельно не рисуют, `boxMark`, щелчок — `clickMarks`, урон сверх полной дорожки — `addMarks`, лёгкая отметка — косая черта; трекер — `trackerCells` добавляет её строку, `pack/TrackerCells.svelte` рисует одну ячейку; старое приложение видит две дорожки); `ask` — кубы ±3 при броске (`askRange` — до ±10), полоса `.ask` в `pack/Sheet.svelte`; `max` — предел кубов; у простого пула
  успехов `need` — поле «Нужно» в журнале (`RollEntry.dc`), `tweak` — правка после броска: `tally` / `tweakPool` (+/− успех, куб
  щелчком, провальные и единицы заново, «5 = успех»), `rolls.tweak`), fate, sum, explode; у d20 — `degrees` ('two' / 'four':
  в журнале бросков поле «КС» и исход — `RollEntry.degrees` / `pack.dc`, `rolls.setDc`, `degreeOf`; Pathfinder — 'four');
  `entryTypes` — типы записей справочника семейства (`setPackTypes`, у формата ниже 3 — `oldEntryTypes`); `tracker` — `init` roll / value / none, `hp`, `cells`, `conditions` (`valued` — состояния с числом; в конструкторе — « #» в
  конце строки); `validatePack` берёт только известное — пакет может быть чужим; `format` — версия формата (`PACK_FORMAT`, нет — 1): пакет помнит, под какую версию сохранён, `forSaving` ставит текущую и отказывается переписывать более новый (`version` остаётся 1 — иначе старые приложения его не прочтут);
  формулы — свой маленький язык `parseFormula` / `evalFormula`: числа, поля, `row.<колонка>`, + − × ÷, floor/ceil/round/
  abs/min/max). Раздел строками (статблок): `SectionDef.view: 'lines'`, `noTitle`; у поля `join` (',' / ';' — на строке предыдущего, `lineGroups`), `signed`, `bare`, `chips` (tags); `rowLines` (строка списка — своя строка); `SectionDef.tab` — вкладки карточки (`tabsOf`), `FieldDef.hidden` — только в редакторе, `links` у textarea и колонки `long` — названия справочника в ссылки (`renderer/lib/namelinks.ts`); абзац с числом и кубами — кнопки «Атака» и урона (`rolls.attack`); колонка `long` (текст с разметкой: строка списка — абзац, `longColumn`), `signed`, `show` (strong / note / label / hidden), `crit` (у `dice`: ячейка бросает `{кубы}`, ×2 — `cellDice`); `d20.steps` — кнопки следующих атак (+17 / +12 / +7), шаг — скрытая колонка; `tracker.defence` — поле защиты, столбец трекера; `PackEntryType.subtitle` — шаблон строки под названием (`entryLine`, `TypeDef.line`); `filters` (chips / tri) и `groupBy` — фильтр и группы списка справочника (`filterMatches`, `groupOfEntry`, `compendium/ui/PackFilters.svelte`, `packlist.svelte.ts`); `threat` — плашка угрозы боя данными (`shared/threat.ts`: опыт по разнице уровней, бюджеты; нужен `rank`; вариант D&D — `xpField` и `perHero`, `threatByHeroes`), вид — `systems/ThreatBadge.svelte`, `aboutFight` в systems/ui.ts; раздел `view: 'grid'` + `grid` — таблица, поля заполняют её строка за строкой; `FieldDef.auto` у number — пусто = формула, введённое важнее; длинный текст листа — `entryHtml` с [[ссылками]] и {кубами} (`onText` в `pack/Sheet.svelte`). Статы карточки — плоский объект по ключам полей. Системы приходят пакетами (см. «Пакет игры»); пробные — `samples/systems/` (в приложение не входят, публикуются в официальном репозитории; тест
  сверяет формулы с полями у них и у `content/*/system/`), свои и скачанные отдельным файлом — `<библиотека>/systems/` (удалить — «Настройки» → «Ролевые системы»); читает ядро `main/syspacks.ts` (`loadSystemPacks`,
  при смене библиотеки — `useLibrary`), отдаёт в `vault.systems`; регистрирует `systems/packs.ts` (`registerPacks`:
  `SystemDef` и семейство в `systems` / `FAMILIES`, `packOf`, `isPackFamily`, `packTracker`) — ядро и окна
  (`store.svelte.ts`, до `setSystemsOff`). Вид — `systems/pack/Sheet.svelte`, редактор — `pack/Editor.svelte` (`kind` из
  `CardEditor`), трекер — `pack/TrackerCells.svelte` (хиты — `hp`/`maxHp`, дорожки — `stress` по ключу, числа — `attrs`);
  броски — `rolls.packRoll` / `pushRoll`, в журнале — `RollEntry.pack`. Встроенные системы остаются кодом (решение
  пользователя). Конструктор — «Инструменты» → «Конструктор систем» (`tools/syspack/`: `SystemBuilder.svelte` — вкладки шагов
`builder.step` (О системе · Лист · Трекер · Возможности · Справочник · Генераторы · Проба); «Лист» — `SheetCanvas` (плитки полей на пробных значениях,
щелчок — `builder.sel`) (поле перетаскивается — `onmove`) и инспектор `FieldPanel` (вид плитками, бросок — рецепты фразой, «Для знатоков», «Пробный бросок» —
`rolls.packRoll` по `previewStats`; ключ нового поля идёт за названием, ключи — в «Дополнительно»); «Проба» — `pack/Sheet` и
`pack/Editor` с `draft`; «Новая система» — окно `TemplatePick` с образцами `templates.ts` (`fromTemplate`: blank, pool, d20, pbta, fitd,
under, fate; тест проверяет каждый); `FormulaInput` показывает поля названиями в скобках («[Тело] + [Сила] − 1»; в файле — ключи: `formulaToText` /
`formulaFromText`, `formulaLabels` — одинаковые названия с ключом, числовые поля — первыми), проверяет формулы на лету и читает их словами (`readFormula`: названия полей,
min(15, x) — «x, не больше 15»), вставка — числовые поля по названию, `LocInput` правит текст на языке интерфейса; состояние — `store.svelte.ts`, `openBuilder(id?)` — и из
настроек систем); ядро — IPC `systems:save` / `delete` / `import` / `export` (`savePack`, свой пакет — `own`, встроенный —
только копией), ошибки `syspack:<код>` → `sb.err.*`. `fieldMap` не кэшируется: конструктор правит пакет на месте.
Справочник пакета — `compendium` (`PackEntry`: title, category, text): ядро отдаёт его встроенными книгами
(`packBooks`, тип `rule` с `category`, по языкам `packLangs`), `reloadSystems` шлёт `compendium:changed`; состояние в
трекере с записью того же названия открывает её (`conditions.entry`); в конструкторе — `CompendiumPanel` (на всю ширину, без дерева: группы по `category`, поиск, `MarkdownToolbar`, «Как увидит
мастер» — `entryHtml`; «Виды записей» — `EntryTypesPanel.svelte` (`SystemPack.entryTypes`, id с приставкой id пакета), у записи — `PackEntry.type` и `fields`, `packBooks` кладёт их в книгу; импорт .md — `entriesFromMarkdown` в `shared/syspack.ts`: «#» — группа, «##» — запись). В «Сообществе»:
запись `kind: 'system'` (`system` — id пакета), сервис отдаёт системы только по `?kinds=all` (`features: ['systems']`;
старые приложения их не видят); публикация — IPC `repo:publishSystem` (окно `SystemPublishDialog.svelte` — только
репозитории с `features` 'systems'), установка — `repo:installSystem` (`savePack`, чужая поверх своей — с вопросом);
пометки — `settings.repo.systems` (`published` / `installed`, `RepoInfo.systems`, `setSystemMark`); в каталоге —
«Приключения / Системы», `systemVersion`, у приключения без системы — «Нужна система» (`missingSystem`); обновления
систем — в той же плашке (`updatesHere`, ключ `system:<id>`). Сервис 0.5.0 (тег `repo-v0.5.0`) нужен до выпуска. Зависимости (сервис 0.9.0, `features: ['needs']`): `RepoEntry.needs` — `Need` (вид, автор, id, версия) записей того же источника; считает ядро при публикации — `needsFor` в main/index.ts (система: свой пакет — запись системы, пакет из содержимого — запись содержимого, у плагина — ничего; дополнения из `adventures.uses`; только то, что есть в каталоге), окно — `needsOf` / `neededFor` в `repo.svelte.ts` (статусы ok / old / missing / gone; у записей без `needs` — догадка `providerOf` по id системы), `install` ставит недостающее первым и подключает скачанные дополнения (`setUses`); блок «Нужно» в `Catalog.svelte`. .sgpack несёт их в `manifest.needs` с адресом репозитория (`localNeeds`, `sourceUrl`; проверка — `validManifest`), импорт отдаёт `needs` → `offerNeeds` (Switcher) → окно `repo.wanted` в `Background.svelte`, `installWanted`. Публикация без пометки в хранилище ищет свою запись в каталоге по
  названию (`byName` в `PublishDialog`, «как новое» — галочка; ядру уходит `id`). Две копии приложения на одном
  хранилище затирают `state.json` друг друга: открывая хранилище, ядро кладёт метку `.scrying-glass/lock.json` (pid,
  версия; `claimVault` / `releaseVault`), метка живого чужого процесса — предупреждение. Первый запуск (нет
  settings.json → `settings.systemsChosen: false` → `vault.chooseSystems`): `Welcome` сначала показывает
  `renderer/control/ChooseSystems.svelte` — редакции D&D и пакеты официального автора (`OFFICIAL_AUTHOR` в shared/repo.ts)
  из официального каталога; отмеченные ставит `repoInstallSystem`, неотмеченные D&D — `setSystemsOff`, итог — действие
  `vault/systemsChosen` (поле из настроек убирается). Бестиарии: запись `kind: 'bestiary'` (`system` — система
  большинства карточек), файл — формат «экспорта карточек» (`exportCards`); каталог просит виды явно
  (`?kinds=adventure,system,bestiary`, `all` для 0.59 — только приключения и системы; приключения — записи без `kind`);
  IPC `repo:publishBestiary` (окно `BestiaryPublishDialog.svelte`: свои карточки галочками, новое или новая версия
  своего — `settings.repo.bestiaries.published[id]` с карточками), `repo:installBestiary` (`importCards` в библиотеку,
  отдаёт `refs`; новая версия — старые карточки в корзину), `repo:removeBestiary`; пометки установленных —
  `bestiaries.installed["источник/автор/id"]`. Пункты — в «+» «Карточек». Сервис 0.6.0 (тег `repo-v0.6.0`).
- «Девяностые» (Time to RP!, @time_to_rp — игра свободная, имя автора указывать) — пакет `samples/systems/nineties.json`
  (id и семейство `nineties`, только по-русски): пулы к6 до 15 кубов, дебафы — поля `track` на 1 клетку, вычитаются в формуле
  пула вместе со штрафом за два дебафа группы, справочник — правила, 84 карточки умений, субкультуры, предметы, 30 локаций;
  тексты переписаны со страниц PDF (текст в нём кривыми), сборщика в репозитории нет — правка в конструкторе или в JSON.
- Mausritter — пакет системы (`content/mausritter/system/mausritter.json`, id и семейство `mausritter`; кода системы больше нет;
  SRD 2.3.1, CC BY 4.0 — атрибуция дословно в `about.credit.mausritter`): hp, str/dex/wil (бросок `under` к20 с
  преимуществом и помехой), armour, warband, attacks (строки name/dice, бросок `sum` с `dice: 'row.dice'`), critical,
  abilities, wants; у мыши (`kinds: character`) — level, xp, pips, прошлое и прочее, inventory (поле `slots`: лапы 2,
  тело 2, рюкзак 6), grit. Трекер — без инициативы, hp и ячейки str/dex/wil (`attrs`): урон сверх защиты уходит в
  ячейку `tracker.overflow` = `str` (`TrackerSpec.overflow`, `Combatant.overflow`, `changeHp`), выбыл при её 0 (`down`).
  Встроенное: `npm run build-mausritter` (`scripts/build-mausritter.ts` из `scripts/mausritter-srd.<lang>.md` — SRD
  2.3.1 целиком, CC BY 4.0, и наш перевод) → `content/mausritter/bestiary/mausritter.json` (поля пакета — `toPack` в скрипте; 11 существ × 2 языка, русские —
  `<id>.ru` с `origin`, числа и кубы — из английского статблока; таблицы вариантов — в `description` жирными
  строками: заголовков разметка карточек не знает) и `content/mausritter/compendium/mausritter.<lang>.json` (главы →
  `category`, разделы `##` → записи, у главы — запись-оглавление; заклинания — тип `mspell` пакета с `recharge`; «Terms of
  use» не копируется). Русский файл повторяет заголовки оригинала один в один: пары записей — по порядку (`en` / `ru`),
  скрипт сверяет число записей и существ. Глоссарий перевода: защита (ЗЩ), СИЛ/ЛОВ/ВОЛ, пипсы (п), ход / раунд /
  стража, состояния «Измотан / Напуган / Голоден / Ранен / Опустошён», к6, [СУММА] / [КУБЫ]. У русской карточки кубы
  показываются «к8» (`Sheet.svelte`). [[Ссылка]] на карточку по имени —
  `bestiary.named` (сначала системы приключения: «Owl» есть и в D&D).
- Часы прогресса — модуль `modules/clocks` (возможность `clocks`: блок `screenWhen`, слой
  игроков тоже; из коробки — только в FitD, в D&D, Fate, Mausritter их нет — решение пользователя): `byAdventure[приключение | '']` — `Clock` (`segments`
  2–12, `filled`, `tone` danger / progress / neutral, `shown`), `place` (угол, `CornerPick` из aspects) и `size`; действия
  `add` / `update` / `tick` / `remove` / `reorder`. Блок правой панели `ui/OnScreen.svelte` (щелчок — вперёд, правый —
  назад), слой игроков `ui/Layer.svelte` (order 33), круг — `ui/ClockFace.svelte` + `draw.ts`. В .sgpack —
  `PackSlices.clocks`, в корзину — `AdventureData.clocks`.
- Forged in the Dark — пакет системы с 0.64 (`content/fitd/system/fitd.json`, id и семейство `fitd`; SRD Blades in the Dark,
  CC BY 3.0 — атрибуция дословно в `about.credit.fitd`; нельзя: «Blades in the Dark» в названии, их логотип, мир Даскволла
  и всё вне SRD; кода системы больше нет — собирает пакет скрипт в истории, правка — в конструкторе или JSON): роль,
  происхождение, прошлое, порок, `tier`; 12 действий `dots` (max 4, бросок `pool` с `best`), атрибуты — `formula`
  `min(1, …)` сумма с бросками `pool` + `resist` (стресс = грани − лучший, крит снимает 1 — `RollWords.stress`; исходы
  лучшего куба — `full` / `partial` / `bad`); стресс — `track` 9, броня — `track` 1, травмы — `tags`, вред — `harm1`…`harm5`
  (лёгкий ×2, средний ×2, тяжёлый), способности — `list`, снаряжение — `tags`, монеты / тайник / опыт (только `character`).
  Трекер — без инициативы, ячейки `stress` и `harm1`…`harm5`. Карточки старого вида (`actions`, `harm[]`) переводит при
  чтении `upgradeCard` (`shared/oldcards.ts`, вызывают `loadCards` и импорт карточек в `main/cards.ts`). Пул к6
  `rollPool` / `poolOutcome` в `shared/dice.ts` остался для банды (неприятности). Свои русские термины (официальный
  перевод закрыт): Проницательность / Удаль / Решимость; Выслеживать, Изучать, Осматривать, Мастерить; Ловкость,
  Красться, Драться, Крушить; Чуять, Командовать, Знаться, Убеждать.
  Справочник — `content/fitd/compendium/fitd.<lang>.json` (`npm run build-fitd` из `scripts/fitd.<lang>.md`, общий разбор
  с Fate — `scripts/book-md.ts`; пересказ SRD без мира Blades; тип `fability` (в пакете) — особые способности, `category`
  персонаж / банда; названия действий, атрибутов и травм — как в карточке, тест сверяет). Свои русские термины: дело,
  банда, жар, розыск, хватка, ноша, передышка, неприятности (entanglements), подручные, владения, бросок завязки.
  Банда — модуль `modules/crew` (`byAdventure[приключение | '']` — `Crew`; правила — чистые функции `types.ts`:
  `withHeat` (9 → розыск, излишек переходит), `withRep` / `repNeeded` (12 − территория), `develop` (слабая хватка →
  крепкая, крепкая → уровень за (уровень + 1) × 8), `repFor`, `heatFor`, `entanglementsFor`; действия `update`, `heat`,
  `rep`, `develop`, `payoff`, `entanglement` (четвёртый аргумент — пул, для тестов), подручные и фракции). Страница
  «Банда» в «Инструментах» (`ui/CrewSheet.svelte`, инструмент `crew` семейства fitd), блок правой панели
  `ui/Panel.svelte` (возможность `crew`); названия неприятностей `crew.ent.*` — синонимы записи «Неприятности» справочника
  (тест сверяет). В .sgpack — `PackSlices.crew`, в корзину — `AdventureData.crew`.
- Аспекты сцены и жетоны судьбы — модуль `modules/aspects` (до 0.95 — `fate`) (состояние: `aspects` с `invokes` / `hidden`, `holders` —
  персонажи с `points` / `refresh`, `gm` — запас мастера, `show`). Блок правой панели `OnScreen.svelte` и слой игроков
  `Layer.svelte` (order 32; угол — `place`, выбор — `CornerPick.svelte`, в одном углу встают друг под другом) — возможность `aspects` (блок
  прячет `screenWhen` из контрибуции). «Партия» — `ui/party.ts` (карточки Fate в папках партии, восстановление из
  карточки), «Новая сессия» — до восстановления, «Новая сцена» у мастера — по жетону на персонажа.
  Ненужные системы отключаются в настройках — раздел «Ролевые системы» модуля приключений (`settingsTitle` в `contrib.ts`, `adventures/ui/Settings.svelte`): `settings.systemsOff` в
  settings.json приложения → `vault.systemsOff` → `setSystemsOff` в `systems/index.ts` (ядро — из настроек, окна — в
  `store.svelte.ts`, как названия ролей; все отключить нельзя). Контента отключённой системы не видно нигде:
  `SystemSelect` её не предлагает (`enabledSystems`), `inCurrentFamily` скрывает карточки, справочник — редакции SRD
  (`editionsHere` / `editionNow`). Приключение с отключённой системой скрыто целиком (`adventureHidden`,
  `shownAdventures`; и неустановленной системы — пакет удалён или не скачан): переключатель, дерево «Файлов», `visibleIn` (и во «Всём хранилище»), `scenesFor`, заготовки,
  списки выбора приключения; открытое — `Ensure.svelte` переключает на всё хранилище. Приключение без своей системы —
  с системой хранилища, а без неё — `LEGACY_SYSTEM` (старые приключения — D&D); само «Всё хранилище» с отключённой
  системой берёт `defaultSystem()` (первую включённую). Ядро (экспорт, снимки) ничего не скрывает.
- Трекер системы (`SystemDef.tracker`, тип — `systems/tracker.ts`; `dnd5e/tracker.ts`, `fate/tracker.ts`): подписи
  очерёдности и бонуса, кнопка «Бросить за NPC» (`roll.value` — действие `rollNpcs` получает `system`), состояния
  (список D&D или свободные аспекты Fate), числа участника `fields` (быстрое добавление и заготовка; складывать —
  `fromFields`), участник из карточки — `fromCard`. Ячейки строки боя — компонент `trackerCells` из `systems/ui.ts`
  (рисует свои `<td>`, `head` — `<th>`; стили таблицы в `View.svelte` поэтому `:global`). У участника Fate —
  `stress` (дорожки клеток), `consequences`, `out`; действия `toggleStress`, `setConsequence`. Выбыл и насколько
  ранен — `down` / `woundOf` в `initiative/order.ts` (полоса игроков и жетоны), новый бой — `refreshed`.
- Карты (`modules/maps`): у карты (`MapData`, по пути) туман операциями, обзор игроков, сетка и метки `pins`
  (доли размера карты; `shown` — видят игроки, заметка только у мастера; старые сохранения дополняет `init`).
  Рисование — `render.ts` (`drawMap`, `drawPins`) общее для редактора и экрана игроков; метки у игроков поверх
  тумана. Панель меток в редакторе — `PinPanel.svelte`, выбранная метка — `ui.pin`. Значки меток — контуры Lucide
  в `maps/icons.ts` (собраны из файлов @lucide/svelte: canvas нужны строки путей). `cards` метки — ссылки на
  карточки (`PinCards.svelte`, поиск — `suggest` из инициативы). Жетоны `tokens` (`maps/tokens.ts`): копия
  участника боя + `combatant`, живые имя/портрет/ход/ранения берёт `tokenViews` из `app.initiative`; рисуются в
  `drawMap` через `underFog` (у игроков туман их прячет), привязка к сетке — `snap`, панель — `TokenPanel.svelte`.
  Форма сетки — `Grid.shape` (квадраты / гексы вершиной или гранью вверх; геометрия — `maps/grid.ts`: шаг — расстояние между центрами соседей, сдвиг `ox` / `oy` — доля периода узора `periodOf`, у гексов по одной оси √3 шага; `gridPath` рисует для редактора и игроков, `nearestHex` — привязка жетонов). Вид сетки — `Grid.width` / `color` / `alpha` (`GRID_STYLE` по умолчанию, панелька под кнопкой-палитрой в редакторе).
  Панель редактора — две строки: разделы `ui.tab` (туман, обзор, сетка, жетоны, метки; `TABS` / `TAB_TOOLS` в `Editor.svelte`) и их инструменты; «Как у меня» — переключатель `ui.follow` (`followSoon` из `draw` шлёт `setView` после каждого сдвига и масштаба).
  Крыши поверх карты (с 0.110) — `MapData.covers` (`MapCover`: картинка «Имя.cover.png» рядом с картой — `COVER_SUFFIX` в shared/vault.ts, `fileKind` её не берёт; `area` — прямоугольники в долях, `lifted`; одна картинка на все крыши карты), рисует `drawMap` (`covers`, `coverPicture` — загрузка один раз, `coverPath` / `inCover`), действие `liftCover` (без id — все); раздел «Крыши» в `Editor.svelte` — только у карты с крышами, инструмент `cover`; экспорт редактора — `roofLayer` в mapgen/draw.ts (крыши отдельно, с часом суток; карта — `layoutPng(l, { roofs: false })`), IPC `maps:addImage` с `cover`; удаление карты уносит её крыши (`vault/trash`). Этажи — тоже покрытия: «Имя.storeyN.cover.png» и его крыши «Имя.storeyN-roof.cover.png», порядок снизу вверх; подземные уровни — покрытия с `below` («Имя.underN.cover.png»), видны, когда сняты (`lifted` — спустились), рисуются над картой, глубже — позже (`shownCovers`); щелчок раздела «Уровни» — `coverStep` в render.ts: снимает верхнюю неснятую крышу или этаж, потом спускается вниз, правая кнопка (или щелчок, когда дальше некуда) — шаг обратно; «Снять всё сверху» подземелья не трогает. Подземные уровни — `Layout.below` (вся карта под землёй: постройка или пещера под пещерой, `addBelow`, `underOf`, `underLayers`; уровень в окне — отрицательный, `levelRange`), призраки лестниц соседних уровней (`STAIRWAYS` в `MapCanvas`). Этажи в редакторе карт — `Layout.levels` (раскладки того же размера и вида, `NOTHING` '_' — пусто, виден нижний; тон, мир и час — карты: `storeyOf`), `addLevel` / `removeLevel` / `withLevel` / `levelOf`, `MAX_LEVELS`; окно — `editor.root` (весь черновик, отмена по нему) и `editor.level`, `editor.layout` — правимый этаж, `change` / `changeRoot`; рисует `drawStoreys` (нижние приглушены), выгружает `storeyLayers` (каждый отдельный кусок пола — своё покрытие); ластик этажа оставляет `NOTHING`, `addRoom` в помещении обводит комнату скалой, `misfit` 'air'. Масштаб жетонов карты — `tokenScale` (`tokenCell`); жетоны не из боя — по карточке (`CardSearch.svelte`, общий
  с метками) и «Партия»; место — `placeTokens` в редакторе (свободные клетки вокруг середины обзора).
- Музыка боя (`modules/music`): `music.battle[приключение | '']` — папка или трек (`setBattle`; меню плейлиста в `Sidebar.svelte`, кнопка «Для боя» в `View.svelte`); хук `afterAction` модуля следит за `initiative.round`: 0 → больше — `fightBegins` (прежнее — в `beforeFight`), больше → 0 — `fightEnds` (`resume` — seq трека, который продолжается с места: `positions` в `Player.svelte`, переход в бой и обратно — 2 с); `playFolder` / `playTrack` / `clear` во время боя снимают `beforeFight` — выбор мастера остаётся; «Вернуть» — `fightBack` (`MiniPlayer.svelte`). Генератор музыки пробовали (2026-11-12, прототип вне репозитория) и отложили: усреднённая синтезированная музыка проигрывает настоящей, ценной оказалась только смена музыки по событиям игры.
- Инициатива: текущий бой (`combatants`) и заготовки боёв (`encounters`, у каждой `adventure`). Действия `add` /
  `update` / `remove` принимают `encounter` — тогда меняют заготовку; `startEncounter` копирует участников в бой.
  Какая заготовка открыта — `initiative/ui/ui.svelte.ts` (не в состоянии). Быстрое добавление и «Партия» —
  `QuickAdd.svelte` + `quick.ts`, общие для боя и заготовки. `window.prompt` в Electron не работает.
  Стороны: партия, союзник, нейтрал, противник (`CardSide`, подписи — `SIDE_TITLES`). Полоса на экране игроков —
  `initiative/ui/Layer.svelte`, вид — `display` в состоянии (размер, имена, ранения, положение; старые сохранения
  дополняет `init`), быстрые кнопки — `StripControls.svelte`; `hideWounds` у участника скрывает его ранения. Превью в правой панели при
  закрытом экране затемнено: для снимка снять класс `closed` у `.preview` и увеличить `.stage-box`.
- Инструменты (`modules/tools`, без своего состояния): мастерская для подготовки к игре, первый инструмент — записки.
  Общие генераторы (имена, NPC, таверны, поселения, завязки) — возможности `uses`, `claims` остаётся только у Pathfinder до новой версии пакета. Список инструментов — `tools/ui/registry.svelte.ts` (`TOOLS`: id, значок, название, `families` — системы; без них —
  общий). Боковая панель рисует по разделам: записки, общие, раздел семейства приключения, «Другие системы» (включённые
  вручную — `extra`, localStorage окна, раздел настроек `tools/ui/Settings.svelte`); страница — `PAGES` в `View.svelte`,
  скрытый в этой системе инструмент открывает записки (`shown`). Новый инструмент ядра — строка в `CORE` и в `PAGES`;
  инструмент системы — в `SystemUi.tools` (страница — `page`); генератор нескольких систем — `families: SOME`, его
  семейства — плагины, у которых он в `claims`.
  Записка — файл `….note.json` в папке раздатки (формат и подписи — `shared/notes.ts`, `FileKind` 'note'), ядро
  читает и пишет её через `main/notes.ts` (IPC `notes:*`, после записи — пересканирование хранилища и событие
  `vault:rescanned`, по нему окна перечитывают записки — `renderer/lib/note/notes.svelte.ts`). Вид — `NotePaper.svelte`
  (бумага SVG-фильтрами, размеры в cqw — одинаково на плитке и у игроков), разметка — `note/markup.ts`; следы
  (`marks`: кровь, отпечатки, подпалины, дыры… — виды и цвета `NOTE_MARKS` / `NOTE_TINTS`) и складки (`crease`) рисует
  `note/marks.ts` SVG-строками по зерну (слои multiply и normal поверх текста; дыры — CSS-маска `data:`, поэтому в CSP
  окон `img-src … data:`); ставят и двигают их в редакторе (проп `edit` у `NotePaper`). Перо — `Note.strokes` (`NoteStroke`: чернила `NOTE_INKS`, толщина `STROKE_WIDTHS`, точки
  в долях листа; линия — `strokePath`), слой SVG между текстом и следами; рисование и ластик — `edit.pen` у `NotePaper`.
  Холст — `….sketch.json` в папке раздатки (`FileKind` 'sketch', формат и ластик `itemAt` — `shared/sketch.ts`: основа
  `base` бумага / цвет / картинка, `aspect`, `items` — pen (`marker`), line, arrow, rect, ellipse (`fill`, `fillColor`), area (`fill`, `bucket`,
  `holes`), text, всё в долях холста, рисуется и вводится только внутри холста; ведёрко — `walls` в `SketchView` (линии в сетку 600 клеток)
  → `bucketArea` (`floodFill`, `grow`, `traceOutline`, `holesOf`, `simplify`), залитое под рисунком, перекраска — `fillTargetAt`), ядро — `main/sketches.ts` (IPC `sketches:*`, переименование — общий `moveHandout` с записками),
  вид — `renderer/lib/sketch/SketchView.svelte` (бумага — `NotePaper` без текста; `edit` — рисование), редактор —
  `tools/ui/SketchEditor.svelte` (`ui.tool = 'sketches'`, `ui.note` — путь; у игроков сохраняется сразу — видно, как
  рисуют), у игроков — `handouts.sketch` (ядро читает файл, как записку). Плитка и подборка — `NoteCard` / `TrayNote`
  (по суффиксу), «Рисовать поверх» — `imageActions` модуля tools. Печать и штамп — тоже следы
  (`text`, `emblem` — знаки из `shared/emblems.ts`, собраны из Lucide; `broken`), печать — в слое `top` без обрезки
  краем; старые поля `seal` / `sealLetter` `parseNote` превращает в след. Неровный почерк `shaky` — буквы в
  inline-block с поворотом (`shake` в `NotePaper`), шрифты (OFL,
  с кириллицей; готические шрифты Google Fonts — только латиница) — `note/fonts/` + `fonts.css`. Игрокам записку
  показывает раздатка: ядро кладёт её содержимое в `handouts.note` (окно игроков файлов не читает). Плитка —
  `tools/ui/NoteCard.svelte` (в «Раздатке», «Файлах» и «Инструментах»), редактор — `NoteEditor.svelte`, сохраняет сам.
  Таблицы случайностей сняты (0.33): их заменили генераторы; роли папок `tables` больше нет, файлы пользователя
  в таких папках и в `<библиотека>/tables` приложение не трогает (просто не показывает). Место для копии записки —
  `ui/CopyToMenu.svelte`.
  Сложность боя: бюджеты 2024 (SRD 5.2) — `systems/dnd5e/difficulty.ts`, расчёт по участникам — `systems/dnd5e/encounter/analyze.ts`
  (партия: из боя → приключения → `initiative.party` из настроек), опыт монстра — `CombatStats.xp`, уровень героя —
  `rank` карточки (`encounter/heroes.ts`). Плашка — `encounter/Difficulty.svelte` (`SystemUi.encounter`, в бою и заготовке),
  подробности — `DifficultyDetails.svelte`, калькулятор — `systems/dnd5e/tools/difficulty/Calculator.svelte` (набросок — `calc.svelte.ts`).
  Генератор имён: правила и генерация — `shared/names.ts` (`parseListName`: файл `раса_пол_вид.txt`, `generateNames`,
  фильтры `lengthOf` / `soundOf`; народы людей Забытых Королевств — `PEOPLES` (в списках — свои «расы»,
  `calishite_man_names.txt`; в генераторе — строка «Происхождение», `peoplesIn`), `MIXED` — тетирцы берут имена
  чондатанцев и калишитов, `surnameFirst` — шу; генератор NPC делает человека из народа в половине случаев), страница — `tools/names/NameGenerator.svelte`, окно — `names/store.svelte.ts`
  (настройки и история — localStorage окна, избранное — `<библиотека>/names.json`). Встроенные списки —
  `tools/names/builtin/<lang>/*.txt` (написаны для приложения); свои — `<библиотека>/names/<lang>/` (`main/names.ts`, IPC
  `names:*`), в репозиторий не кладём — это могут быть списки чужих сайтов (папка `/names/` в корне — в .gitignore).
  Выгрузка TXT / CSV — общий IPC `files:saveText`.
  Дикая магия (только D&D): записи-таблицы справочника SRD «Всплеск дикой магии» и «…: эффекты» палочки чудес (`scripts/dnd5e-tables.json`, `import-compendium.ts` дописывает их в книги), инструмент — «Таблицы с броском». Таблицы мастера из старого `wild-magic.json` один раз переносятся в справочник библиотеки (`tools/wildmagic/migrate.ts`, файл остаётся).
  Путь (только D&D): форма пакета `content/dnd5e-srd/generators/travel.json`.
  Генераторы → заготовка боя: `tools/encounter.ts` (`findCard` — карточка по названию: язык текста, система
  приключения, свои важнее встроенных; `toEncounter` — `createEncounter` + `addToInitiative`, открывает «Инициативу»;
  без числа — `groupSize` по ПО). Кнопки — у комнат подземелья и у встреч в «Случайных событиях».
  Генератор подземелий: `systems/dnd5e/tools/dungeon/` — `content.ts` (en и ru парами; существа — названия карточек SRD обеих
  редакций с ПО и видами подземелий, тест проверяет; ловушки — из генератора ловушек), `generate.ts` (всё — индексы,
  поэтому текст на языке интерфейса; роли комнат «пяти комнат», ПО рядовых и босса по уровню, урон ловушек
  по SRD, клад — `generateTreasure`), `text.ts`, `DungeonGenerator.svelte`.
  Генератор карт (общий; своей страницы нет с 0.105 — генерирует окно «Новая карта» редактора, `NewMapDialog`: предпросмотр, «Другая», выбор помнит localStorage `sg.mapedit.new`): `tools/mapgen/` — `layout.ts` (чистое и без систем: `Layout` — клетки строками, комнаты, двери, колонны, `seed`; картинка — только вид этих данных, будущие стили, ассеты и правка — поверх них; `generateLayout(style, { rooms, chain, big })`: `building` — комнаты рядом с родительской, Г-образные коридоры выходят из стены сразу, двери только в проходе; `cave` — пятна + извилистые туннели, лишнее отсекается; ряд комнат — запасной вариант, который не падает; `WILD_STYLES` forest / meadow / shore / swamp, `isWild`, `BIOMES` — поляны и тропы, знаки клеток см. `Layout.cells`, ходить можно — `walkable`; река и тропа — брод '=', у болота поляна на тверди; `roomReveal` под открытым небом — круг вокруг поляны; `town` — городской квартал, `isOpenAir`: каждое третье место — площадь 'P', остальные — перекрёстки, улицы ',' в две клетки, дороги к краю, дома `Layout.houses` ('H') рядами вдоль улиц, не касаются друг друга, поэтому проходы связаны; дом в круге открытия виден целиком; колодцы — `pillars`; `Layout.landmarks` — особые здания `LANDMARKS` (таверна, храм, лавка, ратуша, кузница) у мест, вид — `drawLandmark`, метки с названием таверны и главным — `landmarkPins` (`mapgen/landmarks.ts`) через `helpers` генератора поселений), `draw.ts` (`drawLayout` — рисует приложение: `drawIndoor` / `drawWild` / `drawTown`, контуры пещер, воды и троп — `contour`, marching squares со сдвигом точек от их положения, шум — от `seed`; в картинке ничего секретного: номера — только в предпросмотре, `layoutPng`), `toMaps.ts` (`layoutToMaps`: IPC `maps:addImage` в папку карт приключения, действие `maps/generated` — сетка по клеткам (`cells = l.w`) и скрытые метки `shown: false`), `LayoutCanvas.svelte`. Комнат — `MIN_ROOMS`…`MAX_ROOMS` (`roomCount`). Метка комнаты — с `MapPin.area` (`roomReveal`: пол комнаты, её двери и камень рядом, проходы дальше не видны; строки клеток для шага тумана `kind: 'rects'`): кнопка «Снять туман здесь» в `PinPanel` снимает там туман по форме комнаты. У подземелья — `Dungeon.map` (часть `map`, цепочкой по порядку комнат; вид — `MAP_STYLE`), число комнат любое (`rolesFor`), что где стоит — `dungeonSpots` (от `seed`, одно и то же в предпросмотре и на карте): существа — жетоны по размеру (`groupCells(…, size)`, размер — пятое поле `MONSTERS` по карточке SRD 2024, тест сверяет; `cellCentre(l, c, size)`), ловушка — своя скрытая метка на месте по `Trap.place` (`trapCell`, заметка `trapNote`), клад; метка комнаты — `roomNote`, цвет и значок по роли, карточка существ. Обстановка — данные раскладки `Layout.props` (`furnish.ts`: `furnish(l, themes)` от своего зерна `l.seed`, назначение комнаты `RoomTheme` — `LayoutOptions.themes`, иначе случайное; ничего в дверях и у входов в комнату — `entries`, ковёр `under` лежит под другими; поляны свободны), рисует `draw-props.ts` (`drawProps`: каждая вещь в своей рамке «передом вверх», поворот `face`; свои цвета, тёмный контур, как двери и дома); у подземелья назначение по роли — `themeOf` в `dungeon/generate.ts`. Свободных ассетов в нашем стиле нет (Kenney — набросок или пиксели, 2-Minute Tabletop и Forgotten Adventures раздавать нельзя) — решено рисовать самим. Городская стена — `LayoutOptions.walls` (галочка в `NewMapDialog` у квартала): `walled` в layout.ts расширяет квартал полосой `BAND`, кольцо клеток 'W' (сквозь не пройти) на `WALL_AT`, дороги с края квартала продолжаются к краю карты, где пересекают стену — ворота; `Layout.wall` — `towers` и `gates` (середина ворот), рисует `drawWall` в draw.ts. Дальше: свои ассеты мастера из папки; полноценный редактор — далёкое будущее (решение пользователя 2026-11-04).
  Редактор карт (общий, `ui.tool = 'mapeditor'`): `tools/mapeditor/` — черновик = `Layout` генератора в файле «….map.json» в папке карт (`MapDraft`, проверка чужого — `parseDraft`; сканер хранилища его не берёт — ядро ищет само: `main/mapdrafts.ts`, IPC `mapdrafts:*`, удаление — в корзину), правка — чистые функции `edit.ts` (ластик `wipe` — предметы, двери, колонны, башни и земля под ним: кисть `erase`, кнопка в шапке палитры и E, правая кнопка в режиме кисти, в других — верхний предмет, а без предмета тоже `wipe`; `paint` + `tidy`: что больше не стоит на своём — прочь; `addRoom` / `addHouse`, `toggleDoor` / `togglePillar` / `toggleTower`, `placeProp` / `rotateProp` / `moveProp` / `removeProp` (предметы ставятся и друг на друга; `propAt` — верхний, ковёр — последним, рисуется первым), `stretchProp` (`STRETCH`, до `MAX_STRETCH`; россыпи — `TILED` в draw-props.ts, по клетке), `tintProp` (цвета на выбор — `TINTS` / `tintOf` в draw-props.ts), почему не встаёт — `misfit` (край, дверь, скала, вода, стена, дом, лава/пропасть/ров): рамка под курсором красная, причина — `editor.tell` в строке под картой (`mapedit.misfit.*`; пустая «Постройка» — сплошная скала, ставить можно только после пола), несколько сразу — `removeProps` / `moveProps` (все или ни один) / `propsIn` (окно: `editor.picked`, `selected` — последний), цвет земли — `setTone` (`Layout.tone`, `TONES` / `tonesFor` в layout.ts, рисует `lookOf` / `FLOOR_TONES` в draw.ts), поверхности 'L' лава, 'I' лёд, 'M' грязь, 'X' пропасть — только редактор, на любой карте (`drawSurfaces`; в постройке стены обходят их); дома (`addHouse`) — и в городе, и на природе (`drawWild` рисует `houses`); постройка из частей на улице — клетки 'F' пол и 'B' стена (`isBuilt`, `buildingAt` в layout.ts — постройка = связные F/B), кисти `build` (`addBuilding`: стены вокруг пола, общая стена с соседней), `timber`, `planks`, `door` (на улице — только в стене: клетка становится 'F' + дверь, убрать — снова 'B'), `roof` (`toggleRoof` → `Layout.roofs` — по клетке на постройку, `tidy` / `roofsOf` чистит; постройка с 0.110 — пол, связанный дверями (не через тонкую стену без двери), и стены вокруг: два дома с общей стеной — две крыши, дверь между ними — одна, `reroof`); рисуют `drawBuilt` (до деревьев) и `drawRoofs` (после предметов, в `drawLayout`); время суток — `Layout.light` (`LIGHTS`: dawn / dusk / night, `setLight`), `drawHour` в конце `drawLayout`: картинка умножается на цвет часа маской 8 px на клетку (OffscreenCanvas — полноразмерная не влезет), свет — `lightsOf` (предметы `LIGHT_OF`, лава, окна домов с `power`), сверху — его цвет режимом screen; `addRoom` на улице их не стирает; снег — `Look.snow` у тона winter: деревья, валуны и крыши; с 0.108 на улице — 'C' мостовая, 'K' каменная дорога, 'V' пашня (`drawGround`), 'O' море (в `drawWater`, песок под ним), 'A' горы (`drawMountains`: вершины по глубине в хребте, снег на высоких), 'N' ель, 'J' пальма, 'Q' сухостой (`drawGrowth` — все деревья и валуны сверху вниз, общий для природы и города); предметы встают и на деревья, валуны, горы (`standable`); растягивание за любую сторону или угол — `stretchProp(…, x, y)`, ручки `SIDES` в `MapCanvas`; тонкие стены по краям клеток (с 0.110) — `Layout.edges` (`LayoutEdge`: `side` top / left клетки, `kind` из `EDGE_KINDS` — '#', стены и ограды без крепостной стены и баррикады, `door`; `edgePath` — от угла к углу, `setEdges`, `nearestSide`, `toggleEdgeDoor` в edit.ts; `wipe` и `resize` их убирают), рисует `drawEdges` в draw.ts (перед предметами; обводка — полосой под всеми, углы оград — по направлениям), в редакторе — «По краю» у толщины (`editor.thin`, T), `edgeStroke` в `MapCanvas` (шаг к углу только вблизи него — дрожь руки не уводит); полы и стены материалов на любой карте — `FLOORS` ('F' доски, 's' плиты, 't' плитка, 'c' ковровый пол, 'd' земля, 'm' мрамор) и `WALLS` ('B' дерево, 'k' камень, 'r' кирпич) в layout.ts (`isFloor` / `isWall`, `isBuilt` — оба), рисует `drawBuilt` (внутри — `outdoors = false`: без тени пола и без обводки, двери рисует `drawIndoor`), дверь в любой стене — `toggleDoor` (клетка становится полом рядом, убрали — стена большинства соседей), настенное — `WALL_DECOR` (встаёт где угодно, как ассет; группа «На стенах»); группы кистей «Полы» / «Стены и двери» (`FLOOR_IDS` / `WALL_IDS`), кисть '#' внутри — «Скала»; мир карты — `Layout.genre` (`GENRES`: fantasy (нет поля) / scifi / gothic / steampunk / western / noir / modern / wasteland, `genreOf`, `setGenre`; выбор — `NewMapDialog` и панель): группы палитры с `genres` (без — любой мир), земли — `TONE_GENRE` (тон → миры) / `tonesIn` (mars, moon, metal, grating, barrow, asphalt, lino — шахматка, soot, brass — стимпанк, prairie — запад), у фантастики в постройке переборки вместо скалы (`drawIndoor`); наборы предметов — `draw-sets.ts` (кухня и трактир; корабль и колония; `SET_TINTS`, `SET_TILED`, цепочка `drawProps` → `drawMore` → `drawSets` → `drawSets2`; `draw-sets2.ts` — лес и дорога, порт, храм и магия, тюрьма, деревня и ферма (→ `drawSets3`); `draw-sets3.ts` — лаборатория, город будущего, пришельцы; поместье и склеп (готика); контора, бар, улица (нуар) (→ `drawSets4`); `draw-sets4.ts` — джунгли и пустыня, парусник; дом сегодня (современность); пустошь (→ `drawSets5`); `draw-sets5.ts` — север, Восток, звездолёт и ангар, алхимик и портной, библиотека и банк (→ `drawSets6`); `draw-sets6.ts` — мельница, конюшня, кузня; чудеса природы; рынок, арена, театр (→ `drawSets7`); `draw-sets7.ts` — подводный мир, небо и дирижабли, стимпанк, кочевники, пираты (земля seabed); укрепления — клетки 'p' частокол, 'g' крепостная стена (зубцы на краях, которые не продолжаются стеной), 'z' баррикада, 'y' изгородь, с 0.109 ограды 'f' штакетник, 'l' плетень, 'e' каменная ограда, 'i' кованая, 'b' колючая проволока, 'n' сетка-рабица (все — `WALLS`; ограды — `FENCES` / `isFence`: без сплошной заливки и обводки; частокол и `FENCE_LINES` рисуются по направлениям к соседним стенам и дверям — `fenceArms`, углы и перекрёстки; `drawFence`, тени — отдельным проходом раньше, чтобы тень соседней клетки не ложилась поверх); группа палитры «Ограды и укрепления» (`FENCE_IDS`), 'w' дорожка по стене (`FLOORS`), 'h' сухой ров (поверхность); дорожку делает `walkways` в `paint` (середина стены в три клетки или промежуток в одну клетку между стенами; не держится с двух сторон — снова стена); башни и осада — `draw-sets8.ts` (`roundtower`, `squaretower`, `watchtower` встают на стену — `FREE`; → `drawSets9`); `draw-sets9.ts` — военный лагерь, магические места, праздник, городская площадь (→ `drawSets10`); `draw-sets10.ts` — кладбище, гавань, базар, логово дракона, шахта, эльфийский лес, канализация (→ 11 → … → 26); `draw-sets11.ts` — болото ведьмы, храм в джунглях, ледяной замок, кузня вулкана; `draw-sets12.ts` — космическая станция, колония на Марсе, детективное бюро и казино, офис и метро, убежище (без чужих марок: не Fallout, не Vault-Tec, не «power armor» — «бронированный экзоскелет», группа — «Bomb shelter»); `draw-sets13.ts` — монастырь, зачарованная библиотека, гоблинский лагерь, пещера тролля, гробница фараона; `draw-sets14.ts` — киберпанк-квартал, улей пришельцев, лаборатория безумца, больница, полицейский участок; `draw-sets15.ts` — бродячий цирк, гнёзда гарпий, бальный зал вампира, подводный храм; `draw-sets16.ts` — мостик звездолёта, школа, супермаркет, автозаправка (навес `canopy` — поверх колонок, `FREE`); `draw-sets17.ts` — гномий чертог, нора кобольдов, сокровищница дракона, логово мага, чумной квартал; `draw-sets18.ts` — база на астероиде, кибер-клиника, ночной клуб, аэропорт (авиалайнер 8 × 8), кинотеатр (свой `stripes` в конце файла); `draw-sets19.ts` — мост тролля, рыцарский турнир, королевская кухня, сад алхимика, заброшенная лечебница; `draw-sets20.ts` — ангар мехов, стройка, контейнерный порт, парк аттракционов (случайный разброс — `hash(k)` в конце файла: `k * a % b` выстраивает точки в линию); `draw-sets21.ts` — эльфийский дворец, орочья крепость, затонувший корабль, пещера йети, логово культистов; `draw-sets22.ts` — станция терраформирования, подпольный бар, спортзал, библиотека и газета; `draw-sets23.ts` — стимпанк: лаборатория изобретателя, паровой город (мир `steampunk` с 0.108: прежние подходящие группы получили его в `genres`); `draw-sets24.ts` — гнездо грифона, чумной доктор, корабль-тюрьма, станция во льдах, ресторан, морг, военная база, кемпинг; `draw-sets25.ts` — стимпанк: вокзал дирижаблей, паровая фабрика; `draw-sets26.ts` — Дикий запад (мир `western`): салун, банк, контора шерифа, железная дорога, прерия (в группах и прежние `cactus`, `rails`, `piano`); проверка наборов — скрипты `.dev/sets/shoot.sh` / `done.sh`; полосы вдоль стены (иероглифы, кабели, граффити) не `TILED`, а рисуются по клетке без поворота; у одинаковых по-русски названий — уточнение («Канализационный люк», «Сигнальный огонь»); россыпь `TILED` поворачивает клетки случайно — то, что идёт рядами (скамьи, баррикада), рисуется по всей длине; на воду и стены встают `FREE` в edit.ts: ассеты, настенное, мостик, пирс, буй, решётка), `footprint`, `resize`, кисти по виду карты — `brushesFor`), окно — `store.svelte.ts` (`editor`: черновики приключения по `visibleIn`, отмена — снимки раскладки, `change(next, merge)` — один штрих одна отмена, сохранение через 600 мс), `MapCanvas.svelte` (картинка — `drawLayout`, поверх — сетка, курсор, выбранное, рамка выбора; рука — `editor.viewing`, пробел, средняя кнопка); вид: колесо прокручивает `.scroll` (вокруг карты поле в полэкрана — `.room`), щипок и ⌘ + колесо — `editor.wheelZoom` (масштаб вокруг курсора: `zoomTo` с `flushSync` и сдвигом прокрутки), `fit` / `centre`, при открытии — вся карта; клавиши — группа `mapedit` реестра `shared/hotkeys.ts` (только для справки, обработчик `onkeydown` в `MapEditor` проверяет `matches`), `MapEditor.svelte` (палитра — кисти списком в группах «Поверхности» / «Постройки» (`brushGroups`, `BUILDING`), потом предметы группами `GROUPS`; свёрнутые — localStorage окна, поиск находит и кисти; шапка палитры с цветами закреплена; над картой — только режим, толщина, земля, сетка), `NewMapDialog.svelte`, `PropIcon.svelte`; рисунки предметов — `draw-props.ts` и `draw-more.ts` (кисти — `prop-paint.ts`). Свои ассеты мастера (с 0.107) — картинки в `<библиотека>/assets/` (`ASSET_DIR`): имена и варианты — `shared/mapassets.ts` (`parseAssetPath`: «Name_B1_2x3.png» → название, вариант с первого слова-варианта, размер в клетках; `assetThings` склеивает варианты; `safeAssetPath` — путь из чужого файла), указатель в ядре — `main/mapassets.ts` (обход один раз, `fs.watch` → событие `mapassets:changed`, до `MAX_ASSETS`; IPC `mapassets:list` / `reveal`), окно — `mapeditor/assets.svelte.ts` (миниатюры `thumb(…, w, true)` — PNG с прозрачностью `&a=1` в `main/thumbs.ts`; картинки карты — `Image` с `crossOrigin`, чтобы холст сохранялся, `loadFor` перед «В карты», `setAssetPictures` в draw-props.ts); на карте — предмет `kind: 'asset'` с `Prop.asset` (`placeAsset`, `setAssetVariant`; встаёт куда угодно, поворот меняет местами w/h); в палитре — «Мои ассеты» (группы по папкам свёрнуты — localStorage `sg.mapedit.assetsOpen`, поиск до `FOUND_MAX`, варианты в шапке, «?» — случайный). Полная копия (.sgbackup) берёт `assets/` только с картинками и музыкой (`archive.ts`), снимки — никогда. Пакеты ассетов (с 0.111) — файл «.sgassets» (ZIP: `assets.json` — `AssetPackManifest`, `validAssetPack`; `pictures/…` — только картинки, `packPicture`); установленный пакет — папка `assets/<название>` с `.sgassets.json` (`PACK_MARK`, точка — указатель её не видит), поэтому палитра и карты его не отличают от своей папки; ядро — `main/assetpacks.ts` (`exportAssetPack` — та же папка снова: тот же id, версия +1; `installAssetPack` — новая версия того же id заменяет папку, старая — в корзину библиотеки, чужие файлы ZIP не берутся; `removeAssetPack`, `installedPacks`), IPC `mapassets:exportPack` / `installPack` / `removePack`, ошибки `assetpack:<код>`; окно — `mapeditor/AssetPacks.svelte` (кнопка с коробкой у «Моих ассетов»). В «Сообществе» (сервис 0.10.0, `features: ['assets']`, тег `repo-v0.10.0`) — запись `kind: 'assets'`, `system: 'assets'`, id записи = id пакета (`repo:publishAssets` — только в источник с этой возможностью: старый сервис сохранил бы её приключением; `repo:installAssets`), пометки — `settings.repo.assets` (`setAssetsMark`, по id пакета), в окне — раздел каталога «Ассеты для карт», `assetsVersion` (только пока пакет в библиотеке — `repo.assetPacks`), обновления — в `updatesHere`; публикация — из `AssetPacks.svelte`. Проверено на 22 000 картинок: указатель 90 мс, поиск ~20 мс. Набор Forgotten Adventures в `.dev` — только для проверки, раздавать нельзя; в официальный репозиторий несвободное не класть (в свои пользователи грузят что хотят). Текстура картинки — своя случайность у каждой клетки (`cellNoise` в draw.ts), чтобы мазок не менял остальную карту.
  Генератор ловушек: `systems/dnd5e/tools/trap/` — `content.ts` (механизмы `MECHANISMS` en и ru парами: места, спасбросок или атака,
  `success` half / none, тип урона, навыки заметить и обезвредить; запуски `TRIGGERS` по виду и месту, обходы, осложнения, кто
  поставил, что осталось), `generate.ts` (всё — индексы; числа SRD: `TRAP_DAMAGE` по опасности и уровню, СЛ и бонус атаки), `text.ts` (`trapLabels` — подписи и строки правил, `trapFacts` / `trapLines` — общие с подземельем), `TrapRoll.svelte` (бросок урона или атаки — журнал бросков), `TrapGenerator.svelte` (кнопки Telegram нет — это секрет мастера).
  Встреча на местности (D&D, `ui.tool = 'skirmish'`): `systems/dnd5e/tools/skirmish/` — `content.ts` (существа `WILD_FOES`: en, ru, ПО и размер по SRD 2024, местности, `talks`; тест сверяет с карточками обеих редакций; сцены `SCENES`: где враги `at` — ahead / behind / flanks / around, чьё место `heroes`, `talks` — сцена только с говорящими, `inTown` — другой текст в городе; местности `TERRAINS` — открытые и `town`; мотивы, осложнения, правила местности — парами), `generate.ts` (всё — индексы; `pickFoes`: один вид или вожак со свитой, `rate` бюджета 2024 ровно на выбранную сложность, иначе ближайшее ниже; карта — `generateLayout` на три места, `skirmishSpots` от `seed`: герои на своём месте, враги вне `roomReveal` этого места), `text.ts`, `SkirmishGenerator.svelte` («В карты»: партия приключения — `maps/ui/party.ts`, иначе «Герой N»; `MapExtras.open` снимает туман с места героев действием `maps/generated`; у `layout.ts` для этого `routeBetween`, `ringCells`, `inReveal`, `middleCell`).
  Ловушка комнаты подземелья — та же `Trap` (`Room.trap`, `dungeonTrap`: опасная по уровню; `upgradeDungeon` заменяет запомненные до 0.78; переброс — у самой комнаты).
  Генератор магических предметов: `systems/dnd5e/tools/relic/` — `content.ts` (en и ru парами; по-русски название «предмет +
  владелец в родительном», в текстах предмет — «вещь», чтобы не согласовывать род), `generate.ts` (`pickBase` —
  предмет справочника по редкости силы и категории вида), `RelicGenerator.svelte`.
  Генератор лавок: `systems/dnd5e/tools/shop/` — `content.ts` (en и ru парами, товары с ценой в медяках по SRD), `generate.ts`
  (`shopGoods`: потолок цены по достатку, магические — из справочника по `MAGIC_VALUE` SRD 5.2, зелья — `isConsumable`),
  страница `ShopGenerator.svelte`; хозяин — `helpers` из store генератора поселений, цены — `coins` таверн.
  Генератор поселений: `tools/settlement/` — как NPC (`types.ts`, `generate.ts`, `content/{en,ru}.ts` — русские
  названия из основы и суффикса `fitsSuffix` или «прилагательное + существительное» по родам, `text.ts`,
  `store.svelte.ts`); таверна и жители — через `Helpers` из генераторов таверн и NPC.
  Завязки приключений: `tools/hooks/` — как поселения (`types.ts`: темы `THEMES`, части `HOOK_PARTS`; `generate.ts`,
  `content/{en,ru}.ts` — списки парами строка в строку, по-русски глаголы в настоящем времени — подходят заказчику любого
  пола; `text.ts`, `store.svelte.ts`); заказчик — из генератора NPC через `helpers` поселений; инструмент `hooks` — `SOME`,
  его берут D&D и Pathfinder (`claims`).
  Корабли и гильдии с культами (`ui.tool = 'ships'` / `'orgs'`, `SOME`, возможности `ships` / `orgs` с формата пакета 12, `claims` D&D и Pathfinder): общий движок частей `tools/lore/engine.ts` (`PartSpec` — часть пишет строки результата, следующая читает предыдущие; `generate` / `reroll` / `rerollOne`, `loreMarkdown`), окно — `lore/store.svelte.ts` (`loreStore`: вид, результат, закреплённое — localStorage окна; люди — генератор NPC через `helpers` поселений) и `LorePage.svelte` (страница даёт слова и `view` — части с подписями); содержимое — `lore/ships/{en,ru}.ts` (виды парами, название — прилагательное по роду существительного) и `lore/orgs/{en,ru}.ts` (ремёсла и сущности парами со своими названиями, целями, обрядами). Новый генератор частей — содержимое, `parts.ts` и страница-обёртка.
  Загадки и головоломки (общий, `ui.tool = 'riddles'`): `tools/riddles/` — `logic.ts` (чистое: шифры `encipher` /
  `decipher` (reverse, numbers, caesar, atbash; Ё → Е), порядок — `orderClues` (условия по весам, пока не останется одна
  перестановка, потом лишние выкидываются; `at` — не больше `maxAt`), шкатулки — `casketPuzzle` / `casketSolutions`
  (перебор места и правдивости надписей, «на X лжёт» — ссылки на другие надписи; одинаковые надписи о третьей — заново)),
  `generate.ts` (весь текст — сразу на языке содержимого), `content/{en,ru}.ts` (загадки свои; формы слов `Word` n/g для
  условий, `Casket` n/p; числа в сценах — через тире: «Ниш — {count}», `{items}` — все предметы: условие может кого-то не
  назвать), `text.ts` (Markdown, записка — `puzzleNote` без ответа), `store.svelte.ts` (localStorage окна), `RiddleGenerator.svelte`.
  Плитки — `mosaic.ts` (`MosaicGrid` в `Puzzle.grid`; знаки `SIGNS` — форма со своим цветом): мозаика — латинский квадрат,
  клетки вынимаются, пока `latinCompletions` = 1; тропа — `walk` снизу вверх + заполнение без соблазнов рядом с путём,
  `pathWays` должен найти ровно этот путь; переключатели — `press`, `solveSwitches` (перебор масок до 4 × 4, меньше всего
  нажатий). Рисунок — холст (`mosaicSketch`: тот же у мастера через `SketchView` и в раздатке — `createSketch`; `answer` —
  с решением), щелчок по плите — `cellAt` → `riddles.play` (`Play`: `cells` переключателей, `placed` мозаики —
  `placeNext` / `mosaicStatus`, `steps` тропы — `stepOn` / `pathStatus`); в журнал — таблица `mosaicTable`. Раздатка
  испытания одна (`riddles.handout`: холст или записка, создаётся при первом «В раздатку» / «Показать игрокам»); каждый
  ход переписывает холст (`writeSketch`) — ядро перечитывает его в `handouts.sketch`, игроки видят сразу (правки холста
  в редакторе при этом затираются).
  Сокровища: `systems/dnd5e/tools/treasure/` — `generate.ts` (монеты, ценности, вещи, редкости магических предметов по источнику
  и уровню; `pickItems` берёт предметы из `allEntries()` справочника по `rarityOf`), тексты `content.ts` (en и ru
  парами), `text.ts`. Вне D&D — диковины из генератора NPC, без цен.
  Случайные события (D&D): генератор пакета `content/dnd5e-srd/generators/events.json`: строка с `pick` (`GenPick`: фильтр по меткам `where`, веса видов `weights`, `prefer`, без повторов `unique`, бой `fight`; `pickRow`, `rerollLine`), слухи в той же таблице. `group: 'pick'` у этой строки — намеренно: 0.91 и старше не знают `pick`, отвергают такой шаг и пропускают файл, а не показывают сломанный генератор (при `pick` поле не читается).
  Генератор погоды: `systems/dnd5e/tools/weather/` — модель `generate.ts` (климат по местности и сезону, дни связаны: температура
  тянется к среднему, дождь затягивается; день — коды, слова — в словаре `weather.*`), текст `text.ts` (`daySummary`,
  `dayFlavor`, `dayRules` — правила SRD только в D&D), страница `WeatherGenerator.svelte` (последняя погода — localStorage).
  Переделка статблока (только D&D, `ui.tool = 'reshape'`): правила — `systems/dnd5e/reshape.ts` (`TEMPLATES` — возраст,
  сложение, роль, народ en/ru, по одному в группе; возраст — только гуманоидам, народ — тем, у кого нет своего (`peopleFits`: подвид пуст, «любая раса», класс или наш народ; `templateFits`); свои шаблоны мастера — `OwnTemplate` в `<библиотека>/reshape-templates.json` (`parseOwnTemplates`, `ownTemplate` → `Template` группы `own`, с `people` — группы `people` (их подвиды — знакомые народы для `peopleFits(s, own)`), `reshape(…, own)`; окно — `own` / `loadOwn` / `saveOwn` в store, редактор `OwnTemplates.svelte`); `Reshape.names` — другие названия атак (идут и в мультиатаку, и в снаряжение), `NO_WEAPON` — атака убрана (и из снаряжения); `Reshape.added` — добавленное оружие (атакой или в снаряжение), `gear` — прочие вещи; `WEAPONS` — оружие SRD, своё оружие мастера — `OwnWeapon` (`parseOwnWeapons`, `ownWeapon`, в том же
  `reshape-templates.json` поле `weapons`; редактор `systems/dnd5e/tools/reshape/OwnWeapons.svelte`; `reshape(…, own, weapons)`; у оружия
  `bonus` — магия, `extra` — урон другого типа; типы урона — `DAMAGE_TYPES`, по-русски прилагательным, как в SRD); `reshape` пересчитывает спасброски, навыки, пассивную Внимательность,
  инициативу, хиты по кости размера, КД по доспеху (`armourDex`), атаки и урон в текстах блоков по характеристике,
  чей модификатор в уроне (`attackAbility`), СЛ — если её даёт ровно одна характеристика; `weaponBlock` — атака на языке
  и в редакции карточки; `changesOf` — список изменений), страница `systems/dnd5e/tools/reshape/Reshape.svelte`, состояние и
  `empower` — сила по ПО (`BY_CR` — медианы существ SRD, сглаженные; хиты и первый урон блока — сдвиг на разницу
  типичных, кубы — `scaleDice`), `Reshape.cr`; `reshapeFrom(ref)` — `store.svelte.ts` (кнопка «Переделать…» в `CardView`), `reshapeNew()` — пункт меню «+» в «Карточках» (`bestiary/ui/Sidebar.svelte`), `reshapeFor(portrait, name)` — для портрета без карточки (`portraits/ui/CardBar.svelte`: «Создать карточку» в D&D — меню «С нуля» / «По образцу статблока…», `rs.target` → `bestiary.createFor(…, prefill)`); карточка — `bestiary.create(…, { stats })`.
  Генераторы из пакетов (`ui.tool = 'generators'`, показываются там, где пакет их привёз): данные — `generators/<имя>.json` пакета (`GeneratorFile`: таблицы по языкам + рецепты), движок — `shared/generators.ts` (шаги `let` / `line` / `repeat` / `if` / `put` (вещь в ячейки: `at`, потом `pack`, потом за край) / `push` (строка списка для карточки), `sub`, `notes`, `card` у строки и `Generator.card` — всего результата, `genCardOf` собирает её на нужном языке; числа — язык формул с `d(n)` и сравнениями `eq lt le gt ge not`; `validateGenerators`, лимиты вложенности и шагов — файл может быть чужим, никакого кода), ядро — `main/generators.ts` (IPC `generators:list`, вне состояния), страница — `tools/generators/Generators.svelte` (игр не знает; в том же файле пакета — формы `forms` (`GenForm`, `runForm`, `Form.svelte`: числа, выбор, галочки, `lets`, текст результата, `only` — системы семейства; в конструкторе — `FormPanel.svelte`, варианты текстом «название | speed=3, note=слова» — `optionsOfText`; повторы `each`, `words`, `picks`, `only` там не показываются и сохраняются как есть), прайс-листы `lists`: `PriceList.svelte`, `priceItems`, строки таблицы [название, цена текстом, числом], и калькуляторы `calculators`: `Calculator.svelte`, `runCalculator`), `store.svelte.ts` (localStorage окна). Результат — ячейки `{ table, row, col }`: текст идёт за языком интерфейса. Mausritter: рецепты, лавка и постройки — `scripts/mausritter-generators.json`, таблицы — из `WANT` и `scripts/mausritter-mouse-*.ts` (`build-mausritter`: правила вещей мыши читаются из английской строки при сборке — таблица `mouseItems`; примеры фракций и шаблон отряда — там же, `tools/maus/srd.ts` больше нет). Официальные пакеты обновляются сами (`autoContent`). Система одним файлом приносит то же сама: `SystemPack.kit` (`PackKit` — тот же формат без шапки, `kitOf`, `packFile`, формат пакета 4; `generatorFiles` в `main/generators.ts` берёт и пакеты, и `kit` систем), редактор — вкладка конструктора «Генераторы» (`tools/syspack/GeneratorsPanel.svelte`): таблица — текст по строке (`rowsOfText`, `textOfRows`, `diceOfRows`), генератор — `GeneratorEditor.svelte`: строка-фраза «подпись, бросить кубик или число, по таблице, сколько раз» с чипами условия (`StepWhen`, `whenFormula` / `whenOf`) и места в инвентаре (`into`, группа ячеек поля `slots`), сверху по требованию числа (`numberOf` / `numberStep`, подписи — `Generator.names`) и вопросы (`options`); карточка — `linkCard`: числа и строки находят поля листа по названию, `as` у строки; единственная правда — шаги рецепта (`simpleStep` / `stepOf`), что не простая строка — остаётся как есть («Сложный шаг»), «Пробный бросок» — `runGenerator` прямо по черновику. Прайс-лист — `ListPanel.svelte` («название | цена», `priceRowsOfText`), калькулятор — `CalcPanel.svelte` («название | значение», `kindsOfText`, числа мастера, итоги формулами), просмотр — настоящие `PriceList` / `Calculator` по черновику; опции и множители прайс-листа конструктор пока не правит, они сохраняются как есть.
  Фракции и счётчик исследования — модуль `modules/factions` (до 0.95 — `mausritter`, старые имена читает `shared/oldstate.ts`: `renamedModules` для state.json, `factionsOf` для пакета и корзины; пакет пишет оба ключа — `factionsSlice`, для 0.94 и старше) (`byAdventure[приключение | '']`: `factions`
  с целями `FactionGoal` (`marks`, `progress`, `relevant`, `rival`), `session` — итог «между сессиями» (`betweenSessions`: куб и пороги — `GeneratorFile.goalRoll` пакета, нет — без броска), `clock` — ход / стража / день, `last` — бросок встречи (правила — `GeneratorFile.exploration`: окно передаёт их действию `rules`, без них счётчик только считает); у бросающих действий
  четвёртый аргумент — куб, для тестов). Страница «Фракции» в «Инструментах» (`ui/Factions.svelte`, примеры — `GeneratorFile.factions` пакета), блок «Исследование» в правой панели (`ui/Clock.svelte`, возможность `exploration`, страница — `factions`). Данные
  приключения уходят в `.sgpack` (`PackSlices.factions`) и в корзину (`AdventureData.factions`). Наёмники — генератор `hirelings` пакета.
  Отряды (`Warband` в `byAdventure[…].warbands`: `formed` — день счётчика, `paid` — оплаченные недели, `card` — ссылка;
  `weeksDue` / `weeksOwed`, цена недели — `GeneratorFile.warband.upkeep` пакета, `warbandUpkeep`, нет — без содержания; действия `formWarband` / `updateWarband` / `payWarband` / `disbandWarband`):
  блок `ui/Warbands.svelte` под фракциями — только если пакет привёз шаблон `GeneratorFile.warband` (`fillTemplate`; карточку пишет окно — `saveCard` в папку бестиария приключения, иначе
  в библиотеку; «В бой» — `addToInitiative`), долг — строкой в `ui/Clock.svelte`.
  Генератор NPC: `tools/npc/` — как таверны (`types.ts`, `generate.ts`, `content/{en,ru}.ts` — занятия и черты берёт у
  таверн, `text.ts` — Markdown и карточка, `store.svelte.ts` — с историей); «Создать карточку» — `bestiary.create(place,
  prefill)`.
  Генератор таверн: `tools/tavern/` — меню `menu.ts` (en и ru парами, достаток «от–до», виды заведений; `menuFor` —
  что подают, своё для вида заведения — вес 3), раздатка из меню — `handout.ts` (`menuNote`: записка, бумага и почерк по
  достатку); типы `types.ts`, генерация `generate.ts` (части `TAVERN_PARTS`, переброска с
  закреплёнными, `withPeople` — события и просьбы с именами здешних людей), содержимое `content/{en,ru}.ts` (написано
  для приложения; по-русски черты и секреты — в настоящем времени, чтобы подходили любому полу; прилагательные
  названия — по родам), Markdown для журнала — `markdown.ts`, окно — `store.svelte.ts` (таверна и закреплённое —
  localStorage окна), имена — `fullBook` из генератора имён.
  Telegram — модуль `modules/telegram` (без состояния): ядро `main/telegram.ts` (свой бот мастера, Bot API напрямую;
  токен — `settings.telegram`, шифруется `safeStorage`; опрос `getUpdates` узнаёт чаты — /start игрока, бот в группе;
  новый чат выключен, включает мастер; отправка — `sendPhoto` / `sendDocument` больше 10 МБ / `sendMessage` HTML),
  IPC `telegram:*` (снимок части окна — `capturePage`: записка картинкой — `SendDialog` на миг рисует её крупно поверх окна), чистые функции — `shared/telegram.ts`
  (`markdownToTelegram` — ещё ~~s~~, __u__, _i_, ||спойлер||; `safeTgHtml` — показ своего `html` в окне; `sortChats` —
  группы первыми; `splitMessage`, `entryToTelegram`). Входящие: опрос отдаёт `message` в `receive` —
  `incoming` (shared, только включённые чаты, без команд и ботов) → `<userData>/telegram/inbox.json` (`addToInbox`,
  последние `INBOX_MAX`; фото — `getFile`, размер `photoSize`, файлом рядом, в окно — data: URL `telegram:photo`);
  группа, ставшая супергруппой (новый id): `migrate_to_chat_id` / `migrate_from_chat_id` в обновлениях и
  `parameters.migrate_to_chat_id` в ошибке отправки (`Migrated`) — чат переезжает (`migrateChats`, `migrateInbox`),
  отправка повторяется; отправленное тоже пишется туда (`mine`, `tgIds` — номера сообщений в Telegram для `deleteSent` → `deleteMessage`,
  48 часов; картинка — уменьшенная копия `previewOf` через nativeImage); событие `telegram:inbox`, IPC
  `telegram:inbox` / `markRead` / `clearInbox` / `delete` / `hide` / `sendBytes` (вставленная или перетащенная
  картинка; при «Все» — задание `image` окна отправки). Клавиша отправки — `prefs.enterSends` (localStorage окна,
  настройки Telegram); `use:markdownKeys={{ enter, telegram }}` уступает Enter полю, где Enter отправляет, и
  добавляет клавиши Telegram Desktop (⌘U, ⌘⇧M, ⌘⇧P). Столы: `TgTable` в `settings.telegram.tables`, у чата `table`
  (`setTables` / IPC `telegram:setTables`, `withTables`); текущий стол и стол приключения — localStorage окна
  (`table`, `setTable`, `followAdventure` в tg.svelte.ts, ключ «хранилище|приключение», следит `Background.svelte`);
  видимые чаты — `chatsAt` (его и без стола) через `enabledChats` / `visibleChat`.
  Бумажный лист выбирает `paperOf(card)` (systems/ui.ts): персонаж пакета — общий `systems/pack/PaperSheet.svelte` (лист пакета в две колонки, `showOnly()`, цвета — `PARCHMENT` из `pack/parchment.ts`, общие с листом на экране игроков), иначе `SystemUi.paper`.
  Лист персонажа D&D в Telegram: задание `{ kind: 'card', ref }` (кнопка в `CardView`), `SendDialog` рисует
  `systems/dnd5e/PaperSheet.svelte` (бумажный лист, ширина 1180, подписи — `tr(card.lang)`, ключи `pap.*`) поверх окна,
  ужимает `zoom` до окна и снимает `telegramSendCapture`.
  Окно: `ui/tg.svelte.ts` (`sendToTelegram(job)`, `tg.inbox`, `unread`, `tg.toast`), фон модуля `Background.svelte`
  (`SendDialog.svelte` + `Toast.svelte`), `Settings.svelte`, `Compose.svelte` (страница в «Инструментах» — переписка
  с выбором чата, ответ — `reply_parameters`, «Все» — через окно отправки); кнопка на
  картинках — `imageActions` с `visible` (новое поле `FileAction`); открыть раздел настроек — `openSettings` из nav.ts.
  Расписание — модуль `modules/schedule` (без состояния; правила — `shared/schedule.ts`: `Game` с повтором `week` /
  `2weeks`, `until`, `skip`, `occurrences` по местным дням, ключ игры `occKey`, `reminderDue`, `tally`), ядро —
  `main/schedule.ts` (`<userData>/schedule.json`, общий для хранилищ; анонс — `sendButtons` с callback `rsvp:<ключ>:<ответ>`,
  ответ — `pressed` из `callback_query` бота, анонсы правятся `editButtons`; запись: `seatsOf` (`Game.seats`, иначе верхнее число `players`), `roster` / `isFull`
  (участвуют первые «yes» до числа мест, остальные — в резерве; полная игра — `show_alert`, кнопка «Мест нет»;
  освободилось место — `tellReserve`: `sendDirect` каждому из резерва, не дошло — упоминание `tg://user?id` под анонсом); напоминания — раз в минуту, `tableChats`),
  IPC `schedule:*`. Анонс собирает `announcementText` (shared: строки по заполненным полям, `clockEmoji`, описание —
  `markdownToTelegram`; с картинкой — подпись к фото до 1024 знаков, иначе фото и текст отдельно; `Announced.caption`);
  снимок анонсированной игры — `announcedAs`, что изменилось — `announceDiff`, правка — `updateAnnouncement`
  (`editMessageCaption` / `editMessageText`, с `notify` — ответ `changesText`); смена времени — `rekey` в `saveGames`.
  Окно: страница `SchedulePage.svelte` в «Инструментах» (блока в правой панели нет — на игре он не нужен),
  загрузка — фоновый `Load.svelte`, «Начать игру» — `startGame` (приключение, `setTable`, `journal/pin`, вкладка сцен).
  Время в игре — модуль `modules/worldtime` (`byAdventure[приключение | '']` — `minutes` от начала дня 1 и `shown`;
  правила — `types.ts`: `clockOf`, `partOf`, `nextMorning`; действия `advance` / `untilMorning` / `set` / `show` / `reset` /
  `setPlace`): блок правой панели `ui/OnScreen.svelte` (возможность `worldtime`; у Mausritter её нет — там свой счётчик), слой игроков `ui/Layer.svelte`
  (order 34, только день и время суток); в корзину — `AdventureData.worldtime`, в .sgpack не идёт (это ход игры, не содержимое). Календарь мира — `worldtime.calendars[приключение | '']` (`Calendar` в `worldtime/calendar.ts`: месяцы с `of` — форма в дате, неделя, год, `month` / `day` дня 1, `era`, луны `cycle` / `offset`, праздники; `dateOf`, `phaseOf` — 8 фаз, `dateText`; текст мастера — `monthsOfText` и др.; чужое — `validCalendar`), образцы — `presets.ts` (fantasy / earth из `Intl` / simple), окно — `ui/CalendarDialog.svelte`, действие `setCalendar`; `reset` его не трогает; уходит в .sgpack (`PackSlices.calendar`) и в корзину (`AdventureData.calendar`).
  Таймер — свой модуль `modules/timer` (без вкладки: блок в правой панели, слой игроков order 35, фоновый `Background` —
  `Chime` (сигнал WebAudio на устройство вывода музыки) и `GmBar` (плашка мастера вверху окна: `TimerState.gm` — off / end / always)); время — от часов ядра (`endsAt` идёт / `remaining` на паузе, `timeLeft`),
  окна только пересчитывают остаток по `setInterval`. Страница в «Инструментах» — `timer/ui/TimerTool.svelte`.
  Покупка характеристик: правила, расы SRD 2014 и проверка готовых значений (перебор допустимых бонусов) —
  `systems/dnd5e/pointbuy.ts` (расы — раса + подрасы, `combine`), страница — `systems/dnd5e/tools/pointbuy/PointBuy.svelte`
  (набросок — `state.svelte.ts`); свои расы и подрасы — `races.svelte.ts` + `RaceEditor.svelte`, файл
  `<библиотека>/pointbuy.json` (IPC `library:readData` / `writeData`, имена файлов — по списку в main/index.ts).
- Резервные копии: снимки данных приложения — `main/backups.ts` (`<userData>/backups/<время>/`: state.json, записки,
  карточки хранилища, библиотека без `images/`, settings.json; без изменений — не делается; хранятся
  последние 20 + по одному на день за 30 дней + ручные). Когда — `snapshotNow` в main/index.ts: при открытии
  хранилища, раз в 30 минут, при выходе, вручную, перед восстановлением. Восстановление пишет файлы поверх (новые не
  трогает) и перечитывает хранилище (`openVault`) и библиотеку. Раздел настроек — модуль `backup` (без состояния).
  Приключение одним файлом: `main/packs.ts` (.sgpack = ZIP через fflate, потоком: manifest.json, state.json — срезы
  сцен/карт/заготовок/порядка/подписей, files/<приключение>/…, library/ — общие карточки по ссылкам), IPC
  `packs:export` / `packs:pick` + `packs:import` в main/index.ts (импорт в два шага: название из manifest.json без
  распаковки — `readEntry`, занято — окно в `Switcher` спрашивает другое; потом распаковка в `.scrying-glass/import-*`,
  `remap` путей, новые id сцен и заготовок, слияние в состояние модулей, `adventures/mark`). Меню —
  `adventures/ui/Switcher.svelte`. Удаление приключения — IPC `adventures:delete` (подтверждение, снимок, папка — в
  Корзину, чистка сцен / заготовок / карт / порядка / подписей, `adventures/unmark`).
  Папка снимков — `settings.backups` (`backupsDir()`; IPC `backups:dir` / `backups:chooseDir`, снимки переезжают).
  Полная копия одним файлом: `main/archive.ts` (.sgbackup: settings.json, library/… целиком,
  vault/… — структура папок всегда, файлы приложения всегда, картинки и музыка по `media`), IPC `archive:*`;
  восстановление — в текущее хранилище или выбранную папку (`placeFiles`, затем `openVault`), из настроек — только
  роли папок. Партия: «Экспорт партии…» / «Импорт персонажей…» в `Switcher.svelte` — через `exportCards` и
  `bestiary.importFiles` в папку партии приключения. ZIP потоком — общий `main/zip.ts` (`writeZip`, `readZip` с проверкой путей, `folderFiles`, `folderDirs`).
- Репозиторий приключений: протокол — `shared/repo.ts` (без импортов: сервис запускает его как есть), сервис —
  `server/` (Node 24 без зависимостей, type stripping: в коде сервера — без параметров-свойств и enum, импорты с `.ts`;
  `s3.ts` — свой SigV4 и presigned-ссылки, `repo.ts` — каталог `catalog.json` в бакете, версии, `http.ts` — API v1,
  подпись Ed25519 `x-sg-key` / `x-sg-sig` по `signedText`; Dockerfile из корня, Helm-чарт `server/chart`, образ —
  `.github/workflows/repo-image.yml`, тег `repo-v<версия>`). Автор = открытый ключ, запись = автор + id; одна реплика; в бакете — только текущая версия (`currentFiles`; старые
  версии чистит `load`), брошенные загрузки — `sweep` (раз в минуту, через 3 часа).
  Приложение: `main/repo.ts` (источники — официальный `OFFICIAL_SOURCE` (`DEFAULT_REPO_URL`, можно только выключить —
  `officialOff`) и свои репозитории `settings.repo.sources` (`addSource` проверяет каталог по адресу; у источника `kind` —
  пока только 'repo', дальше — облачные диски); каждый вызов называет источник; ключ в `settings.repo` (`keySaved` — сохранён в файл / загружен из файла / «Уже сохранён»: `keyKept`, IPC
  `repo:keyKept`; без него при опубликованном — плашка `KeyReminder.svelte`, «Позже» — `remindKey`, публикация снимает
  отсрочку), закрытая часть
  через `safeStorage`; слова восстановления — сам ключ: 32 байта = 24 слова BIP39 (английский список, `@scure/bip39`,
  `shared/keywords.ts`: `keyWords`, `readWords` — номера, регистр, первые 4 буквы, `checkWords`, `wordsKey`), ядро —
  `recoveryWords` / `loadKeyWords` (PKCS#8 из байтов, чужой ключ — вопрос), IPC `repo:recoveryWords` / `repo:loadKeyWords`,
  окно `KeyWords.svelte` (`repo.words`: 'show' / 'restore'); каталог, обложки — кэш `<userData>/repo/covers` (с хэшем адреса), публикация: `buildPack` (музыка и PDF — галочками; картинки легче — `shrinker` из `main/shrink.ts`: PNG без прозрачности → JPEG 85, сторона до 4096, копия только если легче на 20 %; новое имя `writePack` переписывает в срезах состояния (`renameFiles`) и в .json / .md папки (`renameInText`); файлы мастера не меняются; в окне — «до {size}», `tooBig` считает картинки за 20 %) → publish → PUT в S3 → commit; скачивание во временную
  папку → `importPack`), IPC `repo:*`, ошибки — `repo:<код>` → `repo.err.<код>`. Модуль `modules/repo`:
  `published` / `installed` по папке приключения, с `source` (нет — официальный; id приключения один во всех
  источниках, пометка — последний; в .sgpack — `PackSlices.repo`; при установке чужого — снимается). Каталог — окно
  «Найти приключения» как в Obsidian (`Catalog.svelte`, `repo.browsing` / `openRepo`; записи всех включённых
  источников — `allFound`, `Found` = запись + источник), открывается из меню приключения (`Switcher.svelte`) и
  настроек; раздел настроек «Сообщество» (`Settings.svelte`; там же будут авторские системы, `settingsTitle`); окно публикации («Куда» —
  при нескольких источниках) и вопрос названия — фоновый `Background.svelte`, ход работы — плашка `Busy.svelte`.
  Адрес официального — `DEFAULT_REPO_URL` (https://sg.sbin.ru). Жалобы: `POST /api/v1/report` (любой, одна с адреса — хэш; хранятся у
  записи в `catalog.json`, наружу не отдаются, переживают новую версию), администратор — `admin/reports`, `admin/remove`,
  `admin/dismiss`, `admin/blocked` / `admin/unblock` (снять блокировку; файлы снятого не возвращаются); в приложении — токен администратора у источника (`settings.repo.admin`, `safeStorage`; `setAdmin`
  проверяет его вызовом `admin/reports`), окно жалобы `ReportDialog.svelte`, в каталоге — фильтры «Жалобы», «Заблокированные» (`unblock`) и блок
  «Администратор» (`isAdmin`, `reportsOf`, `adminRemove`, `dismiss`). Обновления скачанного — при запуске (`checkUpdates` через 6 с, плашка
  `UpdatesNotice.svelte`, о версии — один раз: localStorage `sg.repo.announced`; выключить — `sg.repo.checkUpdates`),
  фильтр «Обновления» каталога (`updatesHere`). Версия сервиса — `appVersion` чарта (тег `repo-v…`). Пакет из чужих рук: `validManifest` (название — одна часть пути), пути портретов
  карточек — `safeEntry`. Локально: S3 — `chrislusf/seaweedfs server -s3` в Docker (образы MinIO с Docker Hub
  недоступны), сервис — `node server/src/main.ts`.
- Справочник (`modules/compendium`, без состояния): запись — Markdown с YAML-шапкой (`shared/compendium.ts`: свой
  разбор подмножества YAML — скаляры, «[a, b]», списки «- a»; ключи полей английские, подписи и типы — `TYPES`;
  название = имя файла). Роль папок `compendium`, `FileKind` 'entry' (.md только в таких папках, `main/scan.ts`).
  Ядро — `main/compendium.ts` поверх общего `main/textstore.ts` (он же у журнала: чтение, запись, создание,
  переименование, список библиотеки), IPC `compendium:*`, библиотека — `<библиотека>/compendium` («library:compendium/…»,
  событие `compendium:changed`). Окно — `compendium/ui/store.svelte.ts` (`resolveEntry` для [[ссылок]]: приключение →
  общее → библиотека; не нашлось — карточка по имени), `ui.svelte.ts` (`openEntry` — открыть откуда угодно).
  Вид записи — `renderer/lib/entry/EntryCard.svelte` (у игроков — `players`, шрифт уменьшается до помещения),
  разметка — `entry/markup.ts`. Игрокам — через раздатку: `handouts/toggleEntry` кладёт запись целиком в
  `handouts.entry` (запись может лежать в библиотеке), `updateEntry` — после правки, `move` — после переименования.
  Встроенные записи — книги пакетов (SRD 5.1 / 5.2.1 —
  `content/dnd5e-srd/compendium/`: английский оригинал и перевод OmnisGM, собирает `scripts/import-compendium.ts` из Markdown OmnisGM-Rules; статблоки существ внутри предметов остаются в тексте
  предмета). Ядро отдаёт их целиком (`compendium:builtin`), окно держит только книги включённых систем (`loadBuiltin`, ключ — с `systemsOff`), пути «srd:<система>/<тип>/<название>». Сами файлы
  не меняются: «Править» сохраняет правку — запись библиотеки с полем `overrides: <система>/<тип>/<название>`
  (`OVERRIDES`, `overrideOf` в store), она заменяет встроенную в `allEntries` / `entryAt` и видна с её редакцией;
  удалить её — «Вернуть как в SRD». «Копия в…» убирает `overrides` (отдельная запись), у записи есть `en` (английское название — для поиска и ссылок). Редакция — фильтр
  `srd.edition` в store (localStorage окна, по умолчанию 2024); ссылка находит встроенную и в скрытой редакции.
  Связи: общее состояние — `renderer/lib/entry/peek.svelte.ts` (`peekEntry(названия)` / `peekEntryAt(путь)` —
  выдвижная панель записи откуда угодно). Указатель названий для ссылок — `shared/nameindex.ts` (`setNameIndex`,
  заполняет фон плагина `systems/dnd5e/Background.svelte` из `entryNames('spell')`). Действие `use:spellLinks`
  (`systems/dnd5e/links.ts`): 'em' — курсив с названием заклинания в `StatBlock`, 'text' — названия в `.spells` листа;
  MutationObserver пересобирает ссылки после перерисовки. Фоновый компонент справочника `EntryDrawer.svelte` грузит
  записи и рисует панель (с панелью карточки — одна из двух, «назад» к карточке), в нём же
  `QuickSearch.svelte` (⌘K: записи + `bestiary.all`). Состояния трекера → записи — `CONDITION_ENTRY` в
  `systems/dnd5e/conditions.ts` (через `tracker.conditions.entry`). Другие названия — поле `aliases` (`altNames` в store: английское + aliases).
  Картинка записи — поле `image` (`IMAGE_FIELD`, `entryImage`; путь хранилища, выбор — `FilePicker` в `EntryEditor`), у игроков — вместе с текстом.
  Свои типы: `CustomType` (id = значение `type:` в файле, поля `FieldDef` с `subtitle` — значение в строке под
  названием), разбор и проверка — `parseCustomTypes`, ключ из подписи — `keyFrom` (транслитерация); файл
  `<библиотека>/compendium-types.json` (IPC `library:readData` / `writeData`). В окне — `renderer/lib/entry/types.svelte.ts`
  (`typeDef` вместо `typeOf` там, где нужны свои типы; `serializeEntry` / `entrySubtitle` принимают описание типа);
  страница «Типы записей» — `TypesEditor.svelte` (`ui.page = 'types'`, кнопка в боковой панели). Окно игроков
  библиотеку не читает: запись уходит в раздатку через `forPlayers` — со снимком описания своего типа в `entry.def`.
  Фильтр заклинаний (как на dnd.su) — `systems/dnd5e/SpellFilters.svelte` (`SystemUi.entryList.spell`) в боковой панели
  при типе «Заклинания»: уровень, класс, школа, время (`castingKind`), концентрация, ритуал; правила — `spellMatches` в
  `systems/dnd5e/spellfilter.ts`, состояние — `spells` в `spells.svelte.ts` (`byLevel` — группы с заголовками).
  Приключение одним файлом (.sgpack) свои типы не переносит — записи там покажутся как «поле — значение».
- Журнал мастера (`modules/journal`): заметки к приключению — Markdown в папках роли `journal` (`FileKind` 'page',
  `main/scan.ts`), название = имя файла, папки внутри — свои. Ядро — `main/journal.ts` поверх `textstore.ts` (у него
  же `move` и `mkdir`), IPC `journal:*`; переименование и перенос — ещё и действие `journal/move` (закреплённая
  заметка); папки внутри журнала — `renameFolder` (`journal:renameFolder`, саму папку роли — нельзя) и перенос папки
  перетаскиванием (`movePage`). Чистые функции — `shared/journal.ts` (свойства Obsidian `splitProps`, флажки `toggleTask`), разметка —
  общая со справочником `entryHtml(текст, { tasks, dice })`: цитата «>» — текст для зачитывания, «- [ ]» —
  `data-task` (номер задачи по порядку), {1d20} — кнопка броска (`rolls.damage`). Окно — `journal/ui/store.svelte.ts`
  (тексты всех видимых заметок, перечитываются по `notes.rev`), вид — `PageBody.svelte` ([[ссылка]]: карточка системы
  приключения → заметка → `peekEntry` (запись или любая карточка)), правка — `PageEditor.svelte` (сохраняет сам). Клавиши Markdown-полей (журнал, `EntryEditor` справочника, текстовые поля редакторов карточек) — действие
  `use:markdownKeys` (`renderer/lib/markdownKeys.ts`): Enter продолжает «>», списки, задачи и номера — `continueMarkup`,
  ⌘B / ⌘I / ⌘⇧X — `toggleWrap` из `shared/journal.ts`, ⌘⇧. — цитата (`toggleLinePrefix`), Tab — отступ; панель кнопок над
  текстом — `renderer/lib/MarkdownToolbar.svelte` (журнал и справочник; `journal` — ещё задача и бросок; выключается в
  «Настройки» → «Журнал», `editorPrefs.toolbar` в localStorage окна); правки через `execCommand('insertText')` — ⌘Z работает. В состоянии — только
  `pinned` (приключение → пути, по порядку; до 0.56 — один путь, `init` переводит), действия `pin` / `unpin`: блок
  правой панели `OnScreen.svelte` — только названия, щелчок — выдвижная панель журнала (повторный — закрыть) (`peek` / `peekJournal` в
  `journal/ui/ui.svelte.ts` → фоновый `Drawer.svelte`: заметка — `PageBody`, PDF — `PdfView`). Заметки — в ⌘K (`QuickSearch` справочника).
  PDF (книги и приключения) — тоже в папках журнала: `FileKind` 'pdf' (`main/scan.ts`, `PDF` в shared/vault.ts),
  переименование и перенос — `textstore` (`other` у `textKind`: файл не читается как текст); перетаскивание и ⌘V на
  «Журнал» (`roleAccepts` 'journal'), на папку дерева — `data-drop-folder` (FileDrop). Боковая панель журнала без кнопок
  при наведении: «Заметка» / «Папка» сверху — в `ui.selected` (или папку открытой), действия строки — контекстное меню
  `renderer/lib/ContextMenu.svelte` (правый щелчок или «⋯» у выбранной; `items` — вложенный список, «Перенести в…»). Просмотр — pdf.js (`pdfjs-dist`, точная версия): `renderer/lib/pdf/PdfView.svelte`
  (страницы, поиск — `PDFFindController`, масштаб; `compact` — узкий вид без масштаба), место в файле — `pdf.svelte.ts`
  (localStorage окна), выдвижная панель — `peekJournal` → фоновый `journal/ui/Drawer.svelte` (z-index ниже
  карточки и записи). [[Книга#12]] — `pdfLink`, якорь ссылки — `data-anchor` (`entry/markup.ts`). Файл — по
  `sg-asset://v/…` через fetch: в `serveFile` заголовки CORS (окна — file://), в CSP окна мастера `connect-src
  sg-asset:`; данные pdf.js (CMaps, шрифты, ICC, wasm) — плагин `pdfjsData` в electron.vite.config.ts кладёт их в
  out/renderer/pdfjs/, ядро отдаёт `sg-asset://p/…` (`main/pdfjs.ts`, в разработке — из node_modules).
  Сам журнал игрокам не показывается; в .sgpack файлы уходят с папкой приключения, `pinned` — тоже
  (`PackSlices.pinned`, и в корзину — `AdventureData.pinned`).
- Листы на телефонах — модуль `modules/players` (без состояния; только за одним столом, приложение офлайновое): приложение мастера — сервер
  в локальной сети, у игрока страница в браузере (без магазинов и своих приложений). Чистое — `shared/players.ts`: что уходит игроку —
  белый список `playerCard` (не `notes`, не `links`, не пути), `playerLive` (только свой участник боя), `lanAddresses`.
  Сервер `main/playerserver.ts` без Electron (тесты запускают его как есть): `/p/<токен>` — страница, `/assets/*`,
  `/api/<токен>/view|portrait|entry|events` (SSE, heartbeat). Вход один — POST `/api/<токен>/action`: только JSON до 1 КБ, `checkAction`
  (shared/players.ts) пропускает только то, что есть в листе (`SheetResources` из `SystemPlugin.sheetResources`: ресурс — счётчик от 0 до предела, сброс — именованное событие; игрового смысла ядро не знает), дальше — действие модуля, как у окна мастера;
  новое действие игрока — случай в `checkAction` и `actOn` (main/players.ts). Общее состояние наружу не идёт никогда.
  Потраченное за столом — состояние модуля `players.used[id карточки]` (`state.json`, не в карточке: импорт из сервиса сравнивает листы), ключи `slot:<уровень>`,
  нет ключа — значение листа, сброс возвращает к нему; лишнее сверх предела считается потраченным до отдыха. У пакетов — `FieldDef.live` ('both' / 'gm': track, dots, number с `max`, formula) и
  `SystemPack.resets` (`packResources`; может не быть вовсе); `sheetResources(card)` в `systems/packs.ts` выбирает пакет или плагин; `pack/Sheet.svelte` подставляет значения стола и в формулы; в конструкторе — `FieldPanel`, `TrackerPanel`.
  Значения стола и трекер — одно значение: истина — `players.used`, участник хранит копию для `down` / `woundOf` / полосы игроков, `syncTable` (`initiative/table.ts`) подтягивает её после любого действия (`afterAction` с `ownActions`), поэтому новый бой их не лечит. Ячейка трекера — формула без `live` (дебафы «Девяностых»): `TableKeys.derived`, у героя за столом пересчитывается по карточке со значениями стола (`statsAtTable`; карточки даёт ядро — `setTableCards(getCard)`), показывается без правки (`derivedHere` в `pack/TrackerCells.svelte`); правка карточки — действие `initiative/resync` из `onCardsChanged` (хуки `afterAction` идут, только если действие что-то изменило). Запись из `TrackerCells` для героя идёт в `players/setUsed` (`atTable`: сторона партии и одна карточка на участника; два гоблина одной карточки стола не делят). Стол — только у `kind: 'character'` (`packResources`). `FieldDef.live` — ещё и у `formula`: предел — значение формулы (хиты, ПМ), значение стола подставляется в `evalFormula` через stats. Лист спрашивает хозяина окна — `sheetUsage.host` (`renderer/lib/sheetusage.svelte.ts`):
  у мастера ставит фон модуля, у игрока — `Player.svelte` (сразу показывает нажатие, отказ возвращает правду). Пакеты — поля `live`; у числа без `max` предел — его значение в карточке (хиты Pathfinder).
  `main/players.ts`: токены — `<userData>/players.json` (на персонажа и хранилище, переживают перезапуск, «Новая ссылка» — `renewPlayer`),
  порт `PLAYER_PORT` (занят — следующий), партия — `character` в хранилище, `visibleIn`; `playersChanged` зовут `broadcastState` и `onCardsChanged`.
  Включает только мастер, по кнопке, при запуске сервер выключен. IPC `players:*`. Окно: `ui/players.svelte.ts`, блок `OnScreen.svelte`,
  `QrDialog.svelte`, `Qr.svelte` (uqr). Страница — вход `renderer/player/` (без `window.api` и `store`; лист грузит `systems/sheets.ts` —
  новому плагину строка в `SHEETS`; броски локальные, `LastRoll.svelte`). В разработке страницу отдаёт сборка: сначала `npm run build`.
  Справочник на телефоне — `shared/playerbook.ts` + `bookOf` в `main/players.ts`: в `PlayerView.entries` только названия, найденные в тексте листа
  (`sheetText`, `namesInText`; типы — `SystemPlugin.sheetEntries`, русские названия сервиса — `importer.table.aliases`), `conditions` — состояния с записью;
  `/api/<токен>/entry?name=` отдаёт `publicEntry` только для них, весь справочник не листается. Записи читаются с диска раз в `BOOK_LIFE` (30 с): правка мастера доходит с задержкой.
  На странице — те же `spellLinks` / `peekEntry`, панель `renderer/player/EntrySheet.svelte`. Бросок с телефона уходит в журнал мастера: страница шлёт `rollAction` (`LastRoll.svelte`, `type: 'roll'`, только слова и числа, «кто» — имя карточки ссылки), ядро — событие `players:roll`, окно — `rolls.fromPhone` (`RollEntry.phone`); переброса и правки у таких строк нет. Коды на экране игроков: `players.codes` (действие `showCodes`, `init` сбрасывает — сервер после запуска выключен) и сеть ссылок `players.address` (`setAddress`; общая для окна мастера и экрана), слой `players/ui/Codes.svelte` (order 40, статус — `connectPlayers` один раз на окно, галочка — `clients`), кнопки — блок правой панели и `QrDialog`.
  Лист на экране игроков: раздатка с путём `card:<scope>:<id>` (`cardHandout` / `handoutRef` в `handouts/types.ts`), действие `toggleCard`; ядро кладёт в `handouts.card` `playerCard` с id (`withCard`, после изменения карточек — `refreshCard` из `onCardsChanged` в main/index.ts); в подборку и сцены не попадает. Слой рисует `statsView`, `fit` выбирает 1–4 колонки по 640px и масштабирует весь лист (листы считают в px), цвета — свои токены пергамента. Лист внутри слоя только показывает: `showOnly()` (контекст) → `sheetHost()` даёт хозяина с `view: true` (без отметок и сбросов, значения стола — да); окно игроков ставит хозяина в `display/main.ts`. Кнопка — в `CardView` (`best.sheetToPlayers`).
  Расходники (D&D, Pathfinder и пакеты с возможностью `inventory`): `Card.inventory` хранит остатки. В PF2e первое изменение переносит остатки из списка `consumables` пакета v9 и `players.used`. Лист мастера и POST телефонного листа вызывают `updateInventory` ядра, которая меняет последний сохранённый список. Повторный импорт и редактор сохраняют список; подсказки для новых строк берутся из встроенных книг системы. Остальные списки с числовой колонкой `live` используют `players/count` и предел карточки.
  Загадки с телефона: мозаика, маршрут и переключатели, ход живёт в окне мастера.
- Части приложения (`shared/parts.ts`): мастер скрывает модули (`optional: true` в `control.ts`) и инструменты (`tool:<id>`) — `settings.partsOff` → `vault.partsOff`, действие `vault/setPartsOff`, список — `renderer/control/PartsList.svelte` (раздел настроек и второй шаг `ChooseSystems`). Скрытое — только не видно: `Ribbon`, `ScreenPanel`, `Settings`, `imageActionsOn` / `audioActionsOn`, `placeOf` у инструментов; состояние, фоновые компоненты и слои игроков работают, ссылка из другой части открывает вкладку. Модули систем (`aspects`, `clocks`, `crew`, `factions`) не выключаются: их показывает `uses`.
- Подборка правой панели (`modules/scenes/tray.ts`, вид — `scenes/ui/Tray.svelte` в блоках фона, карты, портретов и
  раздатки, `TrayChips.svelte` + `renderer/lib/ListPicker.svelte` — в музыке (плейлисты и треки; трек — действие
  `music/playTrack`, тогда `playlist` — путь трека) и инициативе (id заготовок; `Combatant.encounter` от
  `startEncounter` — какой бой идёт; из панели — `replace`: бой вместо идущего, повторный щелчок — `stopEncounter`));
  записки в подборке — `TrayNote.svelte` (лист в миниатюре), записи справочника с картинкой — картинкой; «Сохранить текущее» передаёт подборку в `scenes/create` (`tray`),
  выход из сцены — `markActive` null; порядок — `use:sortable` с `onmove` (действие `traySet`); звёздочка в музыке —
  основная музыка сцены (`music` + `include.music` сцены); имя новой сцены и переименование — поле в `QuickBar`;
  атмосфера — часть `ambience`, свой блок правой панели (модуль `modules/ambience` без состояния: `ui/OnScreen.svelte`, данные — `music.ambience`, играет `music/ui/Player.svelte`); звуки — модуль `modules/sounds` (без вкладки: команда `play` растёт
  `last.seq`, играет фоновый `Sfx.svelte` на устройство вывода музыки, что звучит — `ui/playing.svelte.ts`), часть
  `sounds` (сыгранный попадает в подборку по смене `seq`); встроенные звуки — `resources/sounds/{sfx,ambience}`
  (источники и лицензии — README там; название файла = подпись), пути «sound:…» (`shared/sounds.ts`, `assetUrl` →
  `sg-asset://s/…`, ядро — `main/sounds.ts`, IPC `sounds:builtin`, окно — `sounds/ui/builtin.svelte.ts`); очистка
  музыки и подборок их не трогает: у сцены `tray`, без включённой сцены — `scenes.trays[приключение]` ('' — всё хранилище); чья —
  `trayOwner` (включённая сцена, если видна в приключении). Показанное на экран попадает туда само — хук ядра
  `afterAction` модуля (действие другого модуля, состояние до и после; выполняется в очереди модуля-хозяина хука);
  поэтому `activate` сцены сначала `markActive`. Перетаскивание из вкладок — `file` в `use:sortable` (`draggedFile`),
  «+» — общий `renderer/lib/FilePicker.svelte` (`multi`). Подборка приключения уходит в .sgpack (`slices.tray`) и в
  корзину (`AdventureData.tray`).
- Файлы снаружи: перетаскивание из Finder / Проводника и ⌘V — `renderer/control/FileDrop.svelte` (цель — значок
  модуля `data-drop-module` в полосе или открытая вкладка; модули → роли `ROLE_OF`: scene, portraits, maps, handouts,
  music; папка — `roleFolderHere`; путь файла — `window.api.pathForFile` через `webUtils`; что роль принимает —
  `roleAccepts` в shared/vault.ts) → действие `vault/addFiles`; ⌘V — `vault/pasteImage` с `role` (все файлы из буфера —
  `clipboardFiles` в main/files.ts, иначе картинка). `PasteButton` — только кнопка, сочетание ловит FileDrop.
- Порядок плиток, заданный перетаскиванием («Персонажи», «Фоны», «Раздатка», «Файлы»): модуль `order` (ключ — группа: путь папки
  или `monsters:<папка>`, значение — id плиток), `applyOrder` в `shared/order.ts`, перетаскивание — действие
  `use:sortable` (`renderer/lib/sortable.ts`), только внутри группы. «Файлы» пишут в те же ключи (путь папки,
  `monsters:<папка>` для карточек), но видят папку без вложенных — `sortable` дописывает остальные сохранённые id следом.
- Любое изменение состояния — через действие модуля: `dispatch(модуль, действие, данные)`. Действия одного модуля
  выполняются по очереди. Состояние целиком рассылается во все окна после каждого действия.

## Грабли, на которые уже наступали
- Модули не импортируют `renderer/control/workspace.svelte.ts`: он зависит от реестра модулей, получается цикл
  и ошибка «Cannot access … before initialization». Для связи с оболочкой — `renderer/lib/nav.ts`.
- Проп компонента нельзя называть `state` (конфликт с руной `$state`), поэтому в модулях он называется `app`.
- Переходы Svelte 5 локальные: внутри `{#key}` нужен `transition:…|global`, иначе не сработают.
- `requestAnimationFrame` стоит в перекрытых/свёрнутых окнах: анимации нужен гарантированный последний кадр
  по таймеру; громкость звука плавно меняется через `setInterval`. У обоих окон `backgroundThrottling: false`.
- macOS не различает регистр: `player.svelte.ts` и `Player.svelte` — одно и то же имя для импорта.
- `offsetX` у программных событий неточен — координаты мыши считать от `clientX` и `getBoundingClientRect()`.
- Svelte 5 ловит события делегированием: в тестах события должны всплывать (`bubbles: true`).
- Через IPC нельзя передать реактивный прокси Svelte (`$state`): «An object could not be cloned». То, что уходит
  в `window.api`, держать в `$state.raw` или передавать `$state.snapshot(...)`.
- Системные диалоги через AppleScript: `keystroke` печатает в текущей раскладке (у пользователя бывает русская) —
  для сочетаний использовать `key code` (G = 5, V = 9), путь вставлять через буфер (`pbcopy`, ⌘⇧G, ⌘V).
- `npx electron` запускать из папки проекта: из другой папки подхватывается глобальный Electron (Homebrew) другой
  версии — в нём, например, не работает буфер обмена.
- `$effect`, который читает `app.…` в компоненте модуля, перезапускается после каждого действия (проп `app`
  каждый раз новый): нужное значение сначала взять в `$derived`.
- В Electron 44 буфер обмена асинхронный, как в браузере: `clipboard.read()` → `ClipboardItem` с `types` и
  `getType()`; `readImage` и `read(формат)` больше нет. Картинка — `image/png`, файл из Finder — `text/uri-list`
  (`clipboardImage` в `main/files.ts`). Проверять: картинку в буфер — `osascript -e 'set the clipboard to (read
  (POSIX file "…") as «class PNGf»)'`, файл как из Finder — JXA с `NSPasteboard.writeObjects([NSURL…])`;
  главный процесс смотреть через `--inspect=9229` и `process.mainModule.require('electron')`.
- canvas с картинками из `sg-asset://` «заражён» (другой источник): пиксели читать нельзя, и это нормально.
- Чужой CSS глобально не подключать: в `pdf_viewer.css` pdf.js есть `.sidebar`, `.toolbar`, `.dialog` — в 0.55.0 он
  перекрасил левую панель (рамка, скругление, сдвиг на светофор). Стили pdf.js — `?inline` внутри `@scope (.sg-pdf)`
  (`PdfView.svelte`, `:root` → `:scope`).

## Как проверять изменения
- Тестовый набор — `.dev/` в проекте (в .gitignore): `.dev/vault` — хранилище, `.dev/ud` — папка данных
  (`SG_USER_DATA=$PWD/.dev/ud`), скрипты CDP `.dev/cdp.mjs` (`eval` / `shot`), `.dev/keys2.mjs` (нажатия),
  `.dev/mouse.mjs`, `.dev/main-eval.mjs` (главный процесс через `--inspect=9229`). Перед тестом скопировать
  `.dev/vault/.scrying-glass/state.json` и `.dev/ud/settings.json`, после — вернуть.
- Пустой `SG_USER_DATA` = настоящая папка данных пользователя и его хранилище. В скриптах сначала задать путь,
  потом запускать, и проверять его (`[ -d "$S/ud" ] && …`). Состояние в `state.json` — под ключом `modules`.
- Своя папка данных, чтобы не трогать настоящую кампанию: `SG_USER_DATA=/tmp/путь npm run dev`
  (там `settings.json` с путём к хранилищу; хранилище для тестов — любая папка с подпапками characters/maps/music).
- Запуск с отладкой: `SG_USER_DATA=… npx electron . --remote-debugging-port=9333` (после `npm run build`) или
  `npx electron-vite dev --remoteDebuggingPort 9333`. Дальше через Chrome DevTools Protocol
  (`http://127.0.0.1:9333/json/list`, `Runtime.evaluate`, `Page.captureScreenshot`) — проверять DOM, состояние
  (`window.api.getState()`), вызывать действия и снимать скриншоты окон. Скриншоты экрана macOS недоступны.
- Кнопки, видные только при наведении, проверять через `Input.dispatchMouseEvent` (`mouseMoved` на координаты элемента)
  и потом `Page.captureScreenshot`.
- Тестовую музыку можно сделать так: `say -o x.aiff "…"` и `afconvert -f m4af -d aac x.aiff x.m4a`.
- Системные диалоги (sheet) нажимаются через AppleScript: `click button "…" of sheet 1 of window 1`.

## План
Сделано: хранилище, портреты, фон, музыка и атмосфера, карты с туманом, сцены, инициатива, бестиарий с визуальным
редактором карточек, приключения, NPC рядом с портретами, лист персонажа игрока с редактором и импортом из LSS,
названия папок ролей в настройках, броски из статблока и листа, перетаскивание плиток,
быстрое добавление в бой и заготовки боёв, метки на картах (значки, карточки), сдвиг сетки, жетоны,
записки, генераторы, сложность боя, таймер и покупка характеристик (раздел «Инструменты»),
справочник (заклинания, предметы, черты, правила, заметки), журнал мастера (заметки к приключению), автоматические снимки данных (резервные копии), экспорт и импорт приключения одним файлом, полная резервная копия в файл, устройство вывода музыки (`music/ui/output.svelte.ts`, в localStorage окна) и горячие клавиши (музыка — в `Player.svelte`,
⌘B — в `App.svelte`, сцены — `scenes/ui/Hotkeys.svelte`).
Карточки, изменённые снаружи: хранилище перечитывает `watchVault` (main/index.ts), библиотеку — `watchLibrary`
(main/cards.ts); открытая в редакторе — `bestiary.checkExternal` → плашка в `CardEditor` (`external`).
Записки: «почерк безумца» — неподвижный вариант Shantell Sans (оси BNCE / INFM на максимуме, `fonttools varLib.instancer`; OFL без зарезервированного имени), «исчирканный» и «обугленный» — Rubik Marker Hatch и Rubik Burned (сделано 2026-11-10). Следы, помятость, печати, штампы, неровный почерк и жуткие шрифты — сделаны.
Настоящей фрактуры с русскими буквами под OFL не нашлось (Fruktur — только кириллица других языков; Drei Fraktur —
без первоисточника).
Возможное продолжение бестиария: синхронизация чисел перевода с оригиналом, подписи статблока на других языках (сейчас ru/en, остальные —
английские).
Вторая ролевая система — Fate Core (0.18.0 и после): система у приключения, трекер, карточка, аспекты и жетоны,
отключение систем, встроенный справочник Fate.
Тексты справочника — только SRD (OmnisGM, CC BY 4.0): у ttg.club под Apache 2.0 лишь код, тексты — переводы
официальных книг без открытой лицензии; dnd.su — тоже.
На будущее: другие генераторы по образцу rpgd100.ru (NPC, поселения, подземелья, магические предметы, сокровища, лавки,
таверны, события, погода) — как генератор имён: свои встроенные списки en/ru, свои списки пользователя — в библиотеку
(тексты сайта без лицензии в репозиторий не брать).
Атмосфера: палуба корабля, шторм в море и джунгли — Pirate Pack Vol 1 (JC Sounds, CC BY 4.0), 2026-11-10. Свободного шума боя и тишины библиотеки так и не нашлось (на OpenGameArt под этими словами — музыка).
