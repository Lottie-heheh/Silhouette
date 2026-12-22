# Силуэт · Silhouette 6.3

**Локальный журнал мерок и модель изменений тела для взрослых.** Сравнивай планы веса, тренировок и феминизирующей гормональной терапии. Приложение работает на русском и английском языках, в браузере или из одного файла HTML.

[Как обновить GitHub и сайт](DEPLOY.md) · [Что изменилось](CHANGELOG.md) · [Проверка модели](validation-6.3-ru.md) · [Приватность](PRIVACY.md) · [English](#english)

## Начало работы

1. Открой опубликованный сайт или скачай `release-6.3.html` из **Releases**. Для работы без интернета открой скачанный файл в современном браузере. Если релиз ещё не опубликован, скачай [docs/index.html](docs/index.html) через **Download raw file**. Это та же сборка.
2. Выбери язык. Для знакомства открой демонстрационный журнал. Для своего прогноза укажи дату, возраст и рост, затем добавь измерения и план.
3. Под графиком открой **Из чего складывается изменение**. Сравни расчёт по тканям с результатом после групповой поправки. Если есть несколько дат, проверь прошлые прогнозы на более поздних мерках.
4. Перед обновлением или сменой браузера выбери **Данные и копии → Скачать JSON**. Импорт заменяет журнал целиком. Храни JSON отдельно от кода и публичных обращений.

## Что означает прогноз

Модель распределяет массу между тканями и областями тела, оценивает форму сечений и сопоставляет результат с журналом. Для разницы обхватов и объёма груди предусмотрены разные кривые. На графике показаны сценарии с неопределённостью. Приложение не предназначено для выбора терапии.

Уточнение механизма не гарантирует снижения ошибки. На 21 полном ряду при постоянном плане веса средняя абсолютная ошибка прогноза на три месяца составила 2,10 см для талии и 2,24 см для бёдер. Повтор последней мерки дал 2,14 и 2,00 см соответственно. Индивидуальная точность на горизонте нескольких лет пока неизвестна. [Методика и ограничения](validation-6.3-ru.md)

## Устройство проекта

| Путь | Назначение |
|---|---|
| [docs/index.html](docs/index.html) | Готовый сайт для GitHub Pages. Папка публикации — `/docs`. |
| [src/guide-ru.html](src/guide-ru.html) и [src/guide-en.html](src/guide-en.html) | Встроенное руководство на двух языках |
| [src/app.mjs](src/app.mjs) и [src/page.html](src/page.html) | Логика интерфейса и шаблон страницы |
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
node tests/language.cjs docs/index.html
node tests/journal.cjs docs/index.html
node tests/engine.cjs docs/index.html
python3 package_release.py
```

Сборка встраивает руководства и отчёты, пересчитывает защитный хеш скрипта и создаёт одинаковые `docs/index.html` и `release-6.3.html`. В Git хранится первая копия. Упаковка проверяет состав дистрибутива и записывает файлы в `dist/`. При изменениях пересобери страницу до коммита.

## Участие в разработке

Концепция, постановка задач и редакторские решения принадлежат автору проекта. **ИИ-соавтор — ChatGPT (OpenAI)**. В проекте модель указана как **6.3 Astra**. Вклад охватывает формулы, реализацию, тестирование и документацию. Для запуска готового приложения подключение к ChatGPT и ключ API не нужны.

## English

Silhouette is a private, bilingual measurement journal and scenario explorer for adults. It estimates changes in body measurements under different plans for weight, training and feminising hormone therapy. It cannot guide treatment. Individual long-term accuracy remains uncertain.

Open the published site or download `release-6.3.html` from **Releases**. The prebuilt [docs/index.html](docs/index.html) is identical. Use **Data & backups → Download JSON** before moving. **Open backup** replaces the current journal. Keep personal JSON files out of the repository, issues and releases.

For GitHub Pages, publish the branch containing this build from `/docs`. Use the commands above to rebuild and test. Read [deployment notes](DEPLOY.md), [evaluation](validation-6.3-en.md), [privacy](PRIVACY.md) and [component notices](NOTICE.md).

**AI co-author — ChatGPT (OpenAI)**, credited in this project as **6.3 Astra**. Contributions included modelling, implementation, testing and documentation. The app runs on the device without an AI service.
