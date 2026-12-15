# Размещение «Силуэта» 6.0

Выбери один постоянный HTTPS-адрес. Браузер разделяет журналы между адресами. До переезда сохрани JSON через «Данные и копии». После переезда импортируй копию и проверь последнюю дату, мерки и планы.

## GitHub Pages

1. Создай пустой репозиторий или используй свой проверенный репозиторий. Загрузи туда содержимое проекта с сохранением структуры. Рабочая ветка называется main. Не загружай личный журнал и исследовательские архивы с исходными записями участников.
2. В Settings → Pages → Build and deployment выбери Deploy from a branch, ветку main и папку /docs. Сохрани настройки. Для проекта подойдёт путь вида https://OWNER.github.io/REPOSITORY/. Публичный доступ к Pages проверяй отдельно от видимости исходников.
3. Открой ссылку из Pages, выбери язык, дождись расчёта на демонстрационных данных. Для постоянного размещения лучше выделить отдельный поддомен. Проекты под разными путями одного адреса могут иметь доступ к одному localStorage.
4. Для релиза используй тег 6.0 и название «Силуэт 6.0». Приложи release-6.0.html и нужные отчёты. Текст заготовки находится в RELEASE.md. Если тег уже существует, сначала сверь содержимое и историю.

## Собственный домен на GitHub Pages

Для поддомена вида silhouette.example.org сначала подтверди владение доменом в GitHub, укажи адрес в Settings → Pages → Custom domain. После этого в DNS создай CNAME на OWNER.github.io без протокола и пути к проекту. Следуй подсказкам для своего аккаунта или организации. Дождись проверки и сертификата, затем включи Enforce HTTPS. Не оставляй неиспользуемую DNS-запись при отключении площадки.

Для корневого домена записи отличаются. Используй актуальные адреса из инструкции GitHub. Файл CNAME намеренно отсутствует, пока реальный домен не выбран. При обновлении docs сохрани созданный GitHub файл CNAME.

## Любой статический HTTPS-хостинг

Загрузи содержимое архива хостинга в корень сайта. В нём index.html уже лежит на верхнем уровне. Если хостинг подключён к репозиторию, корневая папка публикации — docs. Команда сборки не нужна. Файл .nojekyll служит только для GitHub Pages.

- Настрой выдачу index.html как text/html с UTF-8. Разреши сжатие Brotli или gzip и проверку обновлений по ETag. Для HTML подходит Cache-Control: no-cache.
- Используй отдельный origin без сторонних приложений. Отключи автоматическую вставку скриптов, инструментов аналитики, баннеров, минификацию HTML и переписывание JavaScript. Они могут менять защитный хеш скрипта. Веб-воркер запускается из blob, модель использует WebAssembly.
- Если хост поддерживает заголовки ответа, можно дополнительно задать Referrer-Policy: no-referrer, X-Content-Type-Options: nosniff и Content-Security-Policy: frame-ancestors 'none'. Проверь совместимость с правилами площадки. В HTML уже заданы запрет сетевых запросов из приложения и запрет отправки форм.
- Для публикации нужны только статические файлы. Не загружай всю рабочую папку на веб-сервер.

## Проверка после публикации

Открой сайт в чистом профиле браузера, выбери язык и проверь прогноз на примере. В сетевой панели после загрузки измени план и пересчитай прогноз. При работе с анкетами приложение не должно отправлять запросов. Скачай тестовый JSON и восстанови его в другом чистом профиле. Убедись, что даты, поля, планы и язык интерфейса ведут себя ожидаемо. Проверь обновление страницы.

## English quick start

For GitHub Pages, publish main → /docs via Settings → Pages → Deploy from a branch. For any other static host, serve the contents of docs over HTTPS with index.html at the web root. Use a dedicated origin, avoid injected scripts and keep the HTML intact. Set your actual domain in your host’s settings before pointing DNS at it. Export your journal before switching origins. Test with sample data in a clean browser profile first.

## Справка

- [Настройка публикации Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)
- [Управление собственным доменом](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/managing-a-custom-domain-for-your-github-pages-site)
- [Подтверждение домена](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/verifying-your-custom-domain-for-github-pages)
