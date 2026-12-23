# Силуэт 7.0 · Silhouette 7.0

23 декабря 2026 года · Единый Score и обновлённый интерфейс

Перед переходом сохрани журнал через **Данные и копии → Скачать JSON**. Для локальной проверки открой `release-7.0.html` в браузере. Если в этом файле нет журнала, выбери **Данные и копии → Открыть резервную копию**. Импорт заменяет открытый журнал. Не прикладывай личные данные к отзывам.

## Новый Score

Одна формула для главной, прогноза, сравнения планов и подбора веса. Выбери дату в «Пропорциях тела», чтобы увидеть вклад талии (40%), обхвата плеч (18%) и груди (42%). Влияние крайних значений снижается. Индекс описывает пропорции тела. По нему нельзя предсказать оценку окружающих.

Журнал и сохранённые планы остаются в прежнем формате. Score рассчитывается заново, поэтому даже при прежних мерках значения и вес с максимальным баллом могут измениться. Сравнивай даты в одной версии.

## Что изменилось

- На **Главной** запиши возраст, рост и вес. Вернись к истории и замерам, когда будет удобно. Кнопка **?** запускает обучение для текущего раздела.
- Если ты раньше не тренировалась, отметь **Не тренировалась** в «Твоей истории» или «Моём плане». Стаж на старте прогноза будет нулевым. Будущие тренировки задаются отдельно.
- В **Замерах** выбери область тела на иллюстрации и добавь одну мерку. Сохрани несколько повторов. Для прошлой даты проверь предложенный вес. Подставленные значения отмечены знаком ≈.
- Сравни отдельные графики, изменения в исходных единицах и процентах. Закрепи дату нажатием, проверь стрелки и масштаб.
- В **Моём плане** задай срок и целевой вес. Измени срок просмотра **Прогноза**. Дата достижения цели сохранится. Под графиком остаются значения по датам. Механизмы и проверку по прошлым замерам ищи в **О модели → Разбор прогноза**.
- В **Пропорциях тела** сравни варианты веса при фиксированных тренировках и настройках ГТ. Поиск по единому Score возвращает один целый вес в выбранном диапазоне ИМТ. Применение требует подтверждения и заменяет траекторию веса линейной.

## Ограничения

Используется калибровка 6.3. Изменена привязка цели к сроку плана. Новая клиническая проверка не проводилась. Подставленный вес влияет на прогноз как введённое число. Поиск максимума Score не учитывает индивидуальную безопасность изменения веса и не даёт медицинских рекомендаций. Максимум может оказаться на границе диапазона. Результат зависит от допущений модели и полноты замеров.

Пожалуйста, проверяй удобство на своём устройстве. В отзыве укажи браузер, размер экрана и шаги на демонстрационном журнале.

## English

Back up your journal with **Data & backups → Download JSON** before trying `release-7.0.html`. A local file may have separate storage. Opening a backup replaces the current journal.

One Score now uses waist/hip (40%), shoulder girth/hip (18%) and bust/underbust (42%) throughout. Check the contributions in points for any forecast date. Scores and weight search results can change on an unchanged journal. The storage format is unchanged.

Home now supports repeat visits, optional history and section tours. Choose **I’ve never trained** on Home or in My plan to start with zero training history while keeping future workouts. Measurements includes illustrated instructions, repeated readings and marked weight suggestions. Explore separate charts, absolute or percentage changes and pinned dates. The forecast viewing horizon is independent of the weight deadline. Open About → Forecast details for model diagnostics.

Body proportions compares whole kilograms at plan end under unchanged HT and training settings. It maximizes the unified Score within BMI 19–30 or 19–25. Confirming replaces the weight path with a linear one. Score cannot determine a healthy weight or safe rate of change. Calibration remains at 6.3. No new clinical validation was performed.

ИИ-соавтор · AI co-author — ChatGPT (OpenAI) · 6.3 Astra
