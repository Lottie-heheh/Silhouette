# Силуэт · Silhouette 7.0.1

**Локальный журнал мерок и модель изменений тела для взрослых.** Сравнивай планы веса, тренировок и феминизирующей гормональной терапии. Приложение работает на русском и английском языках, в браузере или из одного файла HTML.

[Как обновить GitHub и сайт](DEPLOY.md) · [Что изменилось](CHANGELOG.md) · [Проверка модели](validation-6.3-ru.md) · [Приватность](PRIVACY.md) · [English](#english)

## Начало работы

1. Открой опубликованный сайт или скачай `release-7.0.1.html` из **Releases**. Для работы без интернета открой скачанный файл в современном браузере. Если релиз ещё не опубликован, скачай [docs/index.html](docs/index.html) через **Download raw file**. Это та же сборка.
2. На **Главной** сохрани возраст, рост и текущий вес. Можно вернуться позже и дополнить историю. В **Замерах** выбери область тела, посмотри иллюстрацию и введи одну или несколько мерок. Кнопка **?** запускает обучение.
3. Настрой **Мой план** и открой **Прогноз**. Для изучения вкладов модели выбери **О модели → Разбор прогноза**. В разделе **Пропорции тела** доступен подбор веса по единому Score.
4. Перед обновлением или сменой браузера выбери **Данные и копии → Скачать JSON**. Импорт заменяет журнал целиком. Храни JSON отдельно от кода и публичных обращений.

## Исправления в 7.0.1

В руководстве на обоих языках все абзацы шага идут под его заголовком. Это исправляет «Замеры» и четвёртый пункт раздела «Как работает модель». На узких экранах подписи в меню и карточках прогноза получили больше места. Формат журнала, Score и расчёт прогноза остались прежними.

## Новое в 7.0

Главная, прогноз, сравнение сценариев и подбор веса используют один Score. Талия относительно бёдер даёт 40%, обхват плеч относительно бёдер — 18%, грудь относительно обхвата под грудью — 42%. При переходе с 6.x на 7.0 числа могут измениться даже на том же журнале. Сравнивай даты, пересчитанные одной версией. [Методика Score](validation-7.0-ru.md) · [Score method](validation-7.0-en.md)

В журнале у каждой мерки своя шкала. Режимы ± и % отсчитывают изменения от первой точки. Предложенный по журналу вес отмечен знаком ≈. Срок просмотра прогноза больше не переносит дату достижения целевого веса. Данные и сценарии версий 6.0–6.3 поддерживаются. [Заметки к релизу](RELEASE.md)

**Подбор веса** сравнивает целые килограммы в пределах ИМТ 19–30 или 19–25. Для каждого варианта сохраняются срок, ГТ и тренировки. Вес меняется линейно. Выбранный вариант проходит полный пересчёт на срок плана. При равном Score предпочтение получает вес ближе к стартовому. Результат не учитывает медицинские ограничения и может оказаться на границе выбранного интервала.

## Что означает прогноз

Модель распределяет массу между тканями и областями тела, оценивает форму сечений и сопоставляет результат с журналом. Для разницы обхватов и объёма груди предусмотрены разные кривые. На графике показаны сценарии с неопределённостью. Приложение не предназначено для выбора терапии.

Уточнение механизма не гарантирует снижения ошибки. На 21 полном ряду при постоянном плане веса средняя абсолютная ошибка прогноза на три месяца составила 2,10 см для талии и 2,24 см для бёдер. Повтор последней мерки дал 2,14 и 2,00 см соответственно. Индивидуальная точность на горизонте нескольких лет пока неизвестна. [Методика и ограничения](validation-6.3-ru.md)

## Устройство проекта

| Путь | Назначение |
|---|---|
| [docs/index.html](docs/index.html) | Готовый сайт для GitHub Pages. Папка публикации — `/docs`. |
| [src/guide-ru.html](src/guide-ru.html) и [src/guide-en.html](src/guide-en.html) | Встроенное руководство на двух языках |
| [src/app.mjs](src/app.mjs) и [src/page.html](src/page.html) | Логика интерфейса и шаблон страницы |
| [src/shared7.mjs](src/shared7.mjs) и [src/ui.css](src/ui.css) | Общие элементы двух языковых версий, графики, подбор веса, обучение и оформление |
| [src/score7.mjs](src/score7.mjs) | Формула Score и нормировка для обеих языковых версий |
| [src/measure.png](src/measure.png) | Основа иллюстрации для снятия мерок. Координаты линий заданы в shared7.mjs |
| [src/engine](src/engine) | Модель, параметры и расчёт вкладов |
| [research](research) и [tests](tests) | Калибровка и проверки |
| [TESTS.md](TESTS.md) | Воспроизведение результатов |
| [RELEASE.md](RELEASE.md) | Текст для GitHub Releases |
| [NOTICE.md](NOTICE.md) | Авторы, источники и лицензии компонентов |

### Сборка

Для готовой страницы установка не нужна. Для пересборки из корня проекта нужны Python 3.12 и для тестов Node.js 24.

```sh
python3 build.py
node --check src/app.mjs
node --check src/shared7.mjs
node --check src/score7.mjs
node tests/score7.cjs docs/index.html
node tests/interface7.cjs docs/index.html
node tests/language.cjs docs/index.html
node tests/journal.cjs docs/index.html
node tests/engine.cjs docs/index.html
python3 package_release.py
```

Сборка встраивает руководства и отчёты, пересчитывает защитный хеш скрипта и создаёт одинаковые `docs/index.html` и `release-7.0.1.html`. В Git хранится первая копия. Упаковка проверяет состав дистрибутива и записывает в `dist/` два архива. В `Silhouette-7.0.1-GitHub.zip` лежат исходники и сайт для Pages. В `Silhouette-7.0.1-Release.zip` лежат автономная страница, описание выпуска, инструкция и контрольные суммы. При изменениях пересобери страницу до коммита.

## Участие в разработке

Концепция, постановка задач и редакторские решения принадлежат автору проекта. **ИИ-соавтор — ChatGPT (OpenAI)**. В проекте модель указана как **6.3 Astra**. Вклад охватывает формулы, реализацию, тестирование и документацию. Для запуска готового приложения подключение к ChatGPT и ключ API не нужны.

## English

Version 7.0.1 fixes the alignment of multi-paragraph steps in both guides and improves the header and forecast labels on narrow screens. Journal storage, Score and forecasts are unchanged from 7.0.

Silhouette is a private, bilingual measurement journal and scenario explorer for adults. It estimates changes in body measurements under different plans for weight, training and feminising hormone therapy. It cannot guide treatment. Individual long-term accuracy remains uncertain.

Open the published site or download `release-7.0.1.html` from **Releases**. The prebuilt [docs/index.html](docs/index.html) is identical. Use **Data & backups → Download JSON** before moving. **Open backup** replaces the current journal. Keep personal JSON files out of the repository, issues and releases.

See [release notes](RELEASE.md) for this patch and the [change log](CHANGELOG.md) for previous versions. Calibration remains at 6.3.

For GitHub Pages, publish the branch containing this build from `/docs`. Use the commands above to rebuild and test. Read [deployment notes](DEPLOY.md), [evaluation](validation-6.3-en.md), [privacy](PRIVACY.md) and [component notices](NOTICE.md).

**AI co-author — ChatGPT (OpenAI)**, credited in this project as **6.3 Astra**. Contributions included modelling, implementation, testing and documentation. The app runs on the device without an AI service.
