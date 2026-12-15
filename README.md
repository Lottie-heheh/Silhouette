# Силуэт 6.0 · Silhouette 6.0

**[Открыть руководство по размещению](DEPLOY.md) · [Privacy / Приватность](PRIVACY.md) · [English](#english)**

«Силуэт» помогает сравнивать сценарии изменения обхватов и состава тела с учётом веса, силовых тренировок и феминизирующей гормональной терапии. В журнале можно хранить несколько анкет и проверять прогноз по следующему замеру. Интерфейс работает на русском и английском языках.

Это исследовательская модель для взрослых. Результат зависит от предположений о будущем. Особая осторожность нужна при интерпретации ранних изменений бёдер и интервалов прогноза. [Результаты проверок](validation-6.0-ru.md).

## Как пользоваться

- Для автономной работы скачай файл **release-6.0.html** из релиза и открой в современном браузере. Предварительный просмотр кода на GitHub не запускает приложение.
- Для веб-версии открой адрес сайта. При первой загрузке браузер получает около 15 МБ до сжатия. Все расчёты выполняются на устройстве.
- Для переноса открой «Данные и копии» → «Скачать JSON». В другой версии выбери «Открыть резервную копию». Импорт заменяет журнал целиком после подтверждения. Сохрани текущий журнал, если он ещё нужен.

В сборке нет серверной базы анкет, внешнего API расчёта или аналитики. Хостинг видит запрос страницы. Незашифрованный JSON содержит личные данные. Не прикладывай его к публичным сообщениям, issues и pull requests.

## English

Silhouette compares scenarios for body measurements and composition under changes in weight, strength training and feminising hormone therapy. The interface supports English and Russian. This research tool for adults cannot guarantee individual outcomes. [Validation and limitations](validation-6.0-en.md).

Download **release-6.0.html** and open the file in a recent browser, or serve **docs/index.html** over HTTPS. Both entry points contain the same code. No API credentials, database or external CDN are needed. To transfer entries, choose **Data & backups → Download JSON** in the old copy, then **Open backup** in the new one. Import replaces the current journal after confirmation. JSON is plain text. Keep it private.

## Build and test

The checked-in static site works as delivered. To rebuild both editions from local sources, use Python 3.12. Tests use Node 24 and its built-in modules. Run from the repository root.

```sh
python3 build.py
node --check src/app.mjs
node tests/language.cjs docs/index.html
node tests/journal.cjs docs/index.html
node tests/engine.cjs docs/index.html
```

- **src/page.html**, **src/app.mjs** and **src/offline-*.json** contain the interface, translations, documentation and reference data.
- **src/engine/** contains the Python model and its parameter files. **src/vendor/** contains the pinned browser runtime and worker.
- **build.py** embeds the code and regenerates the Content Security Policy script digest. A hand edit of the generated module can prevent startup. Rebuild and commit both HTML files together.
- **docs/** alone is the web root. No build step is required on the host. **release-6.0.html** is the portable edition.
- **tests/** exercises both languages, the backup handlers and the WebAssembly engine with synthetic profiles. See [test notes](TESTS.md).

## Terms and attribution

See [component notices](NOTICE.md). The existing MIT grant covers the website implementation and usage instructions only. The model, datasets and third-party components have their own terms.
