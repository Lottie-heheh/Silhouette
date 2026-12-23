# Приватность · Privacy

## Что остаётся на устройстве

Замеры, профиль, настройки плана и сохранённые сценарии хранятся в localStorage текущего браузера под ключом silhouette-anthropometry-v1. Выбор языка хранится отдельно под ключом silhouette-release-welcome-v1. Браузер передаёт расчёт локальному Web Worker. Функция offlineFetch обрабатывает пути /api/forecast и /api/meta в памяти. Серверные обработчики для них отсутствуют.

При открытии веб-версии хостинг обрабатывает запрос страницы и может записывать IP-адрес, время и сведения о браузере. Закрытая площадка может требовать авторизации. Переход по ссылке на исследование открывает внешний сайт. Приложение не передаёт анкету вместе с запросом. Загруженная страница рассчитывает прогноз без сети. Для повторного открытия без интернета сохрани автономный HTML.

## Как сохранить данные

- Файл JSON содержит профиль, даты, мерки, указанные погрешности, выбранные поля и сценарии. Экспортируются сохранённые данные. Несохранённые изменения формы, язык, графики и временные настройки просмотра в копию не входят.
- Файл не защищён паролем. Папка загрузок может синхронизироваться с облаком по настройкам устройства. Проверяй место сохранения. Удаление журнала из браузера не удаляет ранее скачанные файлы.
- Смена домена, протокола, порта, браузера или профиля браузера даёт отдельное хранилище. В режиме приватного просмотра данные могут исчезнуть при закрытии. Поведение отдельных файлов file:// зависит от браузера.
- Скрипты с того же origin и люди с доступом к профилю браузера могут получить доступ к журналу. Доверяй владельцу размещения и обновлений. Если предпочитаешь проверенную фиксированную копию, скачай HTML и открой локально.

## English

The app keeps the journal and saved scenarios in browser localStorage. A separate preference stores language. Calculations run locally inside a Web Worker. The hosting provider can log normal page requests, including IP address and time. Private previews can require sign-in. Publications open external sites. The app does not send journal entries to those sites or to a forecast service.

A JSON export contains saved profile data, dates, measurements, error estimates, selected fields and plans. It excludes unsaved edits, language and temporary visual settings. Downloads are unencrypted and may be synced by your device. Deleting the browser journal does not delete exports. Changing browser, profile, protocol, port or domain can make previous entries inaccessible. Back up before moving. Same-origin scripts and anyone using your browser profile may access local data. Use a dedicated HTTPS origin you trust or a verified local copy.

[Web Storage](https://developer.mozilla.org/en-US/docs/Web/API/Window/localStorage) · [Content Security Policy](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/connect-src)

## Публичные обновления · Public updates

В репозиторий и релиз входят код, демонстрационные записи, параметры и сводные результаты проверок. Файл silhouette-journal.json остаётся у тебя. В обращении об ошибке используй демонстрационные данные и укажи версию приложения, браузер и шаги воспроизведения. Перед отправкой снимка экрана проверь даты, адрес страницы и поля с мерками.

The public distribution includes code, sample data, parameters and aggregate checks. Keep silhouette-journal.json private. Use the demo to reproduce issues and review screenshots for dates, addresses and personal measurements before sharing.

## Обучение и подстановки · Tours and suggestions

Ключи `silhouette-help-7-…` хранят отметку показа подсказки для каждого раздела. Эти отметки не попадают в резервную копию. В журнале поле `weightSource` отмечает вес по предыдущей дате (`previous`), по следующей (`next`) или между датами (`between`). Поле сохраняется в JSON. При ручном вводе веса отметка снимается. Ранее подставленные числа не участвуют в новых подстановках.

Local storage also records whether the tour prompt has appeared in a section. These flags stay out of JSON backups. The optional `weightSource` field in JSON identifies suggested weights. Manual input clears it.
