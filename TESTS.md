# Проверка сборки 7.0.1

Сборка и автотесты работают из корня проекта. Для браузерного движка нужен Node 24, для локальных проверок Python 3.12 и NumPy. В автономном HTML библиотеки уже встроены.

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
python3 tests/progesterone.py
python3 tests/personalization.py
python3 tests/timing.py
python3 research/fit_curve.py
```

Сценарии проверяют баланс массы, производные показатели, интервалы, временные границы, выбор языка, перенос JSON, повторы, ручную погрешность, настройку семейного сценария и исключение будущих записей. Проверка 400 дат с 44 полями относится к сохранению и чтению JSON. Полный прогноз на 400 датах не тестировался.

Для повторения проверки Yaish скачай архив [OSF VNC54](https://doi.org/10.17605/OSF.IO/VNC54) с Supplementary table.xlsx. Нужны также openpyxl и pandas. Сырые данные в исходники не включены.

```sh
python3 research/fit_body.py /path/to/vnc54-osfstorage-archive.zip --test
python3 research/fit_body.py /path/to/vnc54-osfstorage-archive.zip --test --sigma 0.5
python3 research/fit_body.py /path/to/vnc54-osfstorage-archive.zip --test --sigma 1.5
```

Без ключа --write программы калибровки проверяют согласие с сохранёнными коэффициентами. С ключом --write они перезаписывают соответствующие параметры. После изменения пересобери HTML. Годовые исходы отдельного пользователя в эту проверку не входят.

# Reproduction

Run the commands above from the project root using Node 24 and Python 3.12 with NumPy. For the participant-level check add pandas and openpyxl and use the original OSF archive or the unmodified workbook. The --test flag excludes each participant in turn when fitting the group coefficients. Use --write only to replace saved calibration parameters, then rebuild the HTML. The 400-entry stress case tests backup handling only. The browser worker runs under Node. No live deployment is tested.

## Аудит 6.3 и воспроизведение / Reproduction

Run in order. The source archives and individual DXA rows are intentionally absent. Use the Yaish OSF archive above. For the NHANES input directory use CDC public [NHANES downloads](https://wwwn.cdc.gov/nchs/nhanes/). Supply DEMO, BMX and DXX files for cycles G, H, I, J (2011–2018) in a single directory, for example DEMO_G.XPT, BMX_G.XPT, DXX_G.XPT. Lowercase .xpt extensions also work.

```sh
python3 research/fit_regions.py /path/to/nhanes
python3 research/fit_body.py /path/to/vnc54-osfstorage-archive.zip
python3 research/fit_reference.py
python3 research/fit_curve.py
python3 research/fit_reference.py
python3 research/mechanisms.py
python3 tests/tissues.py
python3 research/fit_body.py /path/to/vnc54-osfstorage-archive.zip --test
python3 research/layers.py /path/to/vnc54-osfstorage-archive.zip
```

Append --write to the first six commands only when regenerating calibration and perturbation files. The reference is evaluated again after volume calibration because breast fat is a subset of torso fat. Rebuild after writing. The two evaluation commands do not overwrite saved parameters. Body and reference terms are refitted per person. Parameters estimated from external studies, the region reference and the breast calibration stay fixed. Group comparisons are descriptive.

Первые шесть команд без --write сверяют результаты с сохранёнными файлами. Повторный запуск fit_reference.py учитывает обновлённую калибровку груди. Для проверки самих отключений и инвариантов не нужны исходные данные участников. Достаточно research/mechanisms.py и tests/tissues.py. Полный состав проверок и ограничения приведены в validation-6.3-ru.md.

## Подготовка выпуска · Release checks

После сборки проверь перенос демонстрационных данных из доверенной предыдущей версии. Тест исполняет встроенный код указанных HTML. Он проверяет перенос мерок, профиля, полей и сценариев и повторный экспорт JSON. Для ранней 6.0 отдельно проверяется перенос старой настройки прогестерона. Ключ хранения журнала и калибровка 6.3 сохранены. Для целевого веса появился независимый срок плана.

```sh
node tests/upgrade.cjs docs/index.html /path/to/previous-release.html
python3 package_release.py
```

The transition test executes the supplied trusted releases with synthetic records in memory. The packaging check verifies the CSP digest, both guides, the linked evaluation files and the offline HTML. The manifest lists the public files explicitly. Update it when adding or retiring files. Never add private input to the manifest or to the model directory. Use the HTML from dist as the GitHub release asset.

## Проверка 7.0

`interface7.cjs` проверяет перенос даты отсчёта и исходного веса, конфликт двух весов и подстановку с учётом времени. `engine.cjs` проверяет в том числе прогнозы на 3, 12 и 24 месяца при одной годовой цели и соответствие сокращённого расчёта Score полному прогнозу на тестовых данных. Это проверки программы. Они не оценивают клиническую точность.

Отдельные проверки охватывают нулевой стаж при ранее введённых дате и месяцах, тренировки в будущем, снятие отметки и перенос состояния через JSON между двумя языковыми версиями.

Перед публикацией проверь интерфейс в обычном браузере и на телефоне.

1. На чистом профиле открой обучение с кнопки «?». Пройди шаги вперёд и назад. Закрой обучение и вернись на главную.
2. Запиши одну мерку, добавь повтор, затем более раннюю дату. Проверь иллюстрации всех шести групп, источники веса и три режима графика.
3. Проверь выбор точки, поворот экрана, изменение масштаба, закрепление и возврат из полноэкранного вида. Под прогнозом должна остаться только таблица по датам.
4. На примере запусти подбор веса для обоих диапазонов. Отмени применение результата, затем подтверди его и проверь неизменность параметров ГТ и тренировок.
5. Повтори проверку на английском, выгрузи и открой копию. Сверь исходные повторы и сценарии.

Проверка обновления на демонстрационных данных — `node tests/upgrade.cjs docs/index.html /path/to/6.3.html /path/to/7.0-pre.html /path/to/7.0.html`. Используй только доверенные сборки. Тест Score сверяет коэффициенты, симметрию шкалы, насыщение, независимость от единиц длины и отсечение будущих мерок.

## Вёрстка 7.0.1

Тест `node tests/interface7.cjs docs/index.html` проверяет наличие многоабзацных пунктов в обоих списках на двух языках и отдельного отступа для номера шага. Геометрию проверяй в браузере.

1. В «Как пользоваться» проверь все абзацы шага 2 «Замеры». Раскрой «Как работает модель» и проверь шаг 4. Начало каждого абзаца должно совпадать по горизонтали с началом заголовка шага. Новые абзацы идут ниже предыдущих, номер остаётся слева.
2. Проверь ширину 320, 390, 670, 671, 768, 1024 и 1440 пикселей с обычным размером текста и размером корневого шрифта 20 пикселей. Страница должна помещаться по ширине. Таблицы могут прокручиваться внутри своих блоков.
3. Проверь подсказку «?», форму нового замера, подписи на графиках и три карточки в прогнозе. Перейди по ссылкам руководства в журнал и в план. Повтори на английском.
