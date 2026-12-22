# Проверка сборки 6.3

Сборка и автотесты работают из корня проекта. Для браузерного движка нужен Node 24, для локальных проверок Python 3.12 и NumPy. В автономном HTML библиотеки уже встроены.

```sh
python3 build.py
node --check src/app.mjs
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

После сборки проверь перенос демонстрационных данных из доверенной предыдущей версии. Тест исполняет встроенный код указанных HTML. Он проверяет перенос мерок, профиля, полей и сценариев и повторный экспорт JSON. Для ранней 6.0 отдельно проверяется перенос старой настройки прогестерона. Сами формулы и ключи хранения в релизной подготовке 6.3 не менялись.

```sh
node tests/upgrade.cjs docs/index.html /path/to/previous-release.html
python3 package_release.py
```

The transition test executes the supplied trusted releases with synthetic records in memory. The packaging check verifies the CSP digest, both guides, the linked evaluation files and the offline HTML. The manifest lists the public files explicitly. Update it when adding or retiring files. Never add private input to the manifest or to the model directory. Use the HTML from dist as the GitHub release asset.
