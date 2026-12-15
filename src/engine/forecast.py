"""Translate dated journal records into model calls. No file writes or network calls."""
from datetime import date, timedelta
from math import isfinite
from threading import RLock

import numpy as np

from anthropometry_v4 import weighted_quantile
from anthropometry_v52 import TILTS
from trajectory import JournalModel, measured_trend
from anthropometry_v42 import EXTRA
from anthropometry_v43 import STATIC
from metrics import METRICS, SPATIAL

DAYS_PER_MONTH = 365.2425 / 12
PARTICLES = 8000
SEED = 45
TAPES = {"waist", "hip", "abdomen", "waist_nhanes"}
STATIC_ONLY = (set(EXTRA) | set(STATIC)) - {"waist_breadth_navel", "waist_depth_navel"}
cache_lock = RLock()
cached_key = cached_model = None


def number(value, name, low, high, optional=False):
    if optional and value in (None, ""):
        return None
    if isinstance(value, bool):
        raise ValueError(f"{name} — требуется число.")
    try:
        result = float(value)
    except (ValueError, TypeError):
        raise ValueError(f"{name} — требуется число.") from None
    if not isfinite(result) or not low <= result <= high:
        raise ValueError(f"{name} — укажите значение от {low} до {high}.")
    return result


def read_date(value, name, optional=False):
    if optional and value in (None, ""):
        return None
    try:
        result = date.fromisoformat(value)
    except (ValueError, TypeError):
        raise ValueError(f"{name} — укажите дату.") from None
    if not date(1900, 1, 1) <= result <= date(2200, 12, 31):
        raise ValueError(f"{name} — дата вне диапазона 1900–2200.")
    return result


def months_since(a, b):
    return (b - a).days / DAYS_PER_MONTH


def exposure(d, start):
    return max(0., months_since(start, d)) if start else 0.


def prepare(profile, visits):
    ref = read_date(profile.get("referenceDate"), "Дата отсчёта")
    hrt = read_date(profile.get("hrtDate"), "Начало ГАНТ", optional=True)
    age = number(profile.get("age"), "Возраст на дату отсчёта", 18, 70)
    height = number(profile.get("height"), "Рост", 130, 220)
    weight = number(profile.get("referenceWeight"), "Исходный вес", 20, 350, optional=True)
    if hrt and hrt < ref:
        raise ValueError("Дата отсчёта должна быть не позже начала ГАНТ. Возраст указывается на дату отсчёта.")
    params = dict(cohort="trans_woman", age=age, height_cm=height)
    if weight is not None:
        params["reference_weight_kg"] = weight
    mode = profile.get("trainingFocus", "balanced")
    if mode not in ("lower", "balanced"):
        raise ValueError("Выберите фокус тренировок.")
    params["training_focus"] = mode
    if not isinstance(visits, list) or len(visits) > 400:
        raise ValueError("Один журнал поддерживает до 400 дат.")
    training_start = read_date(profile.get("trainingDate"), "Начало тренировок", optional=True)
    training_pace = number(profile.get("pastTrainingRate", .5), "Темп тренировок в прошлом", 0, 1)
    rows = []
    for visit in visits:
        stamp = read_date(visit.get("date"), "Дата измерения")
        if stamp < ref:
            raise ValueError("В журнале есть измерение раньше даты отсчёта.")
        elapsed = months_since(ref, stamp)
        h = number(visit.get("hrtMonths"), "Месяцы ГАНТ", 0, elapsed + .000001, optional=True)
        t = number(visit.get("trainingMonths"), "Месяцы тренировок", 0, min(600., elapsed + 12 * age), optional=True)
        state = dict(weight_kg=number(visit.get("weight"), "Вес визита", 20, 350),
                     elapsed_months=elapsed, hrt_months=exposure(stamp, hrt) if h is None else h)
        obs, sigma = {}, {}
        visit_height = number(visit.get("height"), "Рост на визите", 130, 220, optional=True)
        if visit_height is not None:
            state["height_cm"] = visit_height
        for key, value in visit.get("obs", {}).items():
            info = METRICS.get(key, {})
            if "sigma" not in info:
                raise ValueError(f"Модель не принимает поле {key} как наблюдение.")
            low, high = (-100, 100) if key == "breast_difference" else (.00001, 10000)
            if key == "fat_pct":
                high = 99.999
            obs[key] = number(value, info["label"], low, high)
            raw_sigma = visit.get("sigma", {}).get(key)
            if raw_sigma not in ("", None):
                sigma[key] = number(raw_sigma, f"Погрешность: {info['label']}", .00001, 10000)
        rows.append((stamp, state, obs, sigma, t, h))
    rows.sort(key=lambda row: row[0])
    if rows and weight is None:
        params["reference_weight_kg"] = rows[0][1]["weight_kg"]
    next_known_training = None
    training_ceiling = []
    for _, _, _, _, reported, _ in reversed(rows):
        if reported is not None:
            next_known_training = reported
        training_ceiling.append(next_known_training)
    training_ceiling.reverse()
    prior = None
    training = 0.
    training_origin = training_start
    records = []
    for (stamp, state, obs, sigma, t, h), ceiling in zip(rows, training_ceiling):
        if prior and hrt is None and h is None:
            state["hrt_months"] = prior[1]["hrt_months"]
        previous_training = prior[1]["training_months"] if prior else 0.
        if t is not None:
            training = t
            training_origin = max(training_start, stamp) if training_start else None
        elif training_origin:
            lower = max(training_origin, prior[0]) if prior else training_origin
            training = previous_training + max(0., months_since(lower, stamp)) * training_pace
            if ceiling is not None:
                training = min(training, ceiling)
        state["training_months"] = training
        if prior and stamp == prior[0]:
            raise ValueError("На одну дату нужен один визит. Объедините замеры этой даты.")
        if prior and (state["hrt_months"] < prior[1]["hrt_months"] or training < prior[1]["training_months"]):
            raise ValueError(f"{stamp}: накопленные месяцы ГАНТ и тренировок должны возрастать или оставаться прежними.")
        prior = (stamp, state)
        if obs:
            records.append(dict(month=state["elapsed_months"], state=state, obs=obs, sigma=sigma))
    return params, ref, hrt, prior, records


def model_for(params, records, spatial):
    global cached_key, cached_model
    signature = (params, records, spatial, SEED, PARTICLES)
    if signature == cached_key:
        return cached_model
    model = JournalModel(params, n=PARTICLES, seed=SEED, spatial_response=spatial)
    history_only = {}
    for record in records:
        observed = record["obs"]
        optional = STATIC_ONLY.intersection(observed)
        if optional:
            available, _ = model.predict(record["state"])
            for key in sorted(optional - available.keys()):
                history_only[key] = history_only.get(key, 0) + 1
            observed = {key: value for key, value in observed.items() if key in available}
        if not observed:
            continue
        try:
            model.update({**record, "obs":observed})
        except (ValueError, KeyError, RuntimeError) as error:
            raise ValueError(f"Визит через {record['month']:.1f} мес. — {error}") from error
    cached_key, cached_model = signature, (model, history_only)
    return cached_model


# Amsterdam UMC / EPATH 2025, standard estradiol arms only.
# An illustrative mean of two contrasts, not a pooled causal estimate.
PROGESTERONE_PCT = (13. + 20.) / 2.

def progesterone_factor(hrt_months, start, pct, legacy=False):
    elapsed = max(0., hrt_months - start)
    # Old saved custom plateaus retain their original curve. For new
    # scenarios the assumed extra percentage reaches its cap in one year.
    x = min(1., elapsed / 12.)
    progress = float(-np.expm1(-elapsed/6.)) if legacy else x*(2.-x)
    return 1. + pct * progress / 100.

def forecast(payload):
    options = payload.get("scenario", {})
    profile = payload.get("profile", {})
    visits = payload.get("visits", [])
    chosen_origin = read_date(profile.get("forecastOrigin"), "Дата старта прогноза", optional=True)
    if chosen_origin:
        if not isinstance(visits, list) or not any(visit.get("date") == chosen_origin.isoformat() for visit in visits):
            raise ValueError("Выбранная точка старта должна совпадать с датой анкеты.")
        visits = [visit for visit in visits if read_date(visit.get("date"), "Дата измерения") <= chosen_origin]
    params, ref, hrt, last, records = prepare(profile, visits)
    training_start = read_date(profile.get("trainingDate"), "Начало тренировок", optional=True)
    origin, last_state = last if last else (ref, {"weight_kg": params.get("reference_weight_kg", 72.3),
        "hrt_months": exposure(ref, hrt),
        "training_months": exposure(ref, training_start) * number(profile.get("pastTrainingRate", .5), "Темп тренировок в прошлом", 0, 1)})
    horizon = int(number(options.get("horizon", 12), "Горизонт", 1, 60))
    if params["age"] + (months_since(ref, origin) + horizon) / 12 > 79:
        raise ValueError("Выберите горизонт, который заканчивается до 79 лет.")
    keys = list(dict.fromkeys(payload.get("keys", ["waist", "hip", "bust"])))
    if not keys or len(keys) > len(METRICS) or any(key not in METRICS for key in keys):
        raise ValueError("Набор метрик неизвестен.")
    requested = keys.copy()
    for block in (("bust","underbust","breast_difference","breast_volume_ml"),
                  ("fat_kg","fat_pct","weight_kg","lean_kg")):
        if set(block).intersection(keys):
            keys += [k for k in block if k not in keys]
    if "wh_ratio" in keys:
        keys += [k for k in ("waist","hip") if k not in keys]
    spatial = options.get("spatial") or None
    if spatial is not None and spatial not in TILTS:
        raise ValueError("Выберите пространственный сценарий.")
    if not spatial and any(key in SPATIAL for key in keys):
        raise ValueError("Для пространственных показателей включите геометрию туловища.")
    mode = options.get("weightMode", "stable")
    if mode not in ("stable", "target", "model", "schedule"):
        raise ValueError("Неизвестный сценарий веса.")
    base_weight = last_state["weight_kg"]
    target_weight = number(options.get("targetWeight"), "Вес в конце горизонта", 20, 350) if mode == "target" else base_weight
    weight_schedule = [(0., base_weight)]
    if mode == "schedule":
        weight_points = options.get("weightSchedule")
        if not isinstance(weight_points, list) or not 1 <= len(weight_points) <= 24:
            raise ValueError("Добавь от одной до 24 точек траектории веса.")
        weight_schedule.extend((number(item.get("month"), "Месяц траектории веса", .01, 60),
                                number(item.get("weight"), "Вес в точке, кг", 20, 350)) for item in weight_points)
        weight_schedule.sort()
        if len({month for month, _ in weight_schedule}) != len(weight_schedule):
            raise ValueError("У точек веса должны быть разные месяцы.")
    weight_months, weight_values = zip(*weight_schedule)
    baseline_h = last_state["hrt_months"]
    baseline_t = last_state["training_months"]
    future_focus = options.get("futureFocus", "inherit")
    if future_focus == "inherit":
        future_focus = params["training_focus"]
    if future_focus not in ("lower", "balanced"):
        raise ValueError("Выберите фокус тренировок.")
    future_rates = options.get("trainingSchedule") or []
    if not isinstance(future_rates, list) or len(future_rates) > 24:
        raise ValueError("Добавьте не более 24 этапов тренировок.")
    schedule = [(0., number(options.get("trainingRate", .5 if options.get("continueTraining") else 0.),
                            "Будущий темп тренировок", 0, 1))]
    for item in future_rates:
        month = number(item.get("month"), "Месяц смены темпа", .001, 60)
        pace = number(item.get("rate"), "Темп нового этапа", 0, 1)
        schedule.append((month, pace))
    schedule.sort()
    if len({month for month, _ in schedule}) != len(schedule):
        raise ValueError("У этапов тренировок должны быть разные месяцы начала.")
    schedule_ends = [item[0] for item in schedule[1:]] + [float("inf")]
    response = options.get("tapeMode", "trend")
    progesterone = bool(options.get("progesterone"))
    progesterone_pct = number(options.get("progesteronePct", PROGESTERONE_PCT), "Дополнительный объём груди, %", 0, 100) if progesterone else 0.
    progesterone_start = number(options.get("progesteroneStartMonth", 18.), "Начало сценария прогестерона", 0, 732) if progesterone else 18.
    legacy = options.get("progesteroneBasis") == "plateau"
    if legacy:
        progesterone_start = max(progesterone_start, baseline_h)
    def prog_factor(months):
        return progesterone_factor(months, progesterone_start, progesterone_pct, legacy)
    # An observed breast volume already contains any response up to that
    # reading. The same applies independently to the tape measurement.
    def anchor_factor(keys):
        return prog_factor(max((r["state"]["hrt_months"] for r in records
                                if keys.intersection(r["obs"])), default=0.))
    volume_anchor = anchor_factor({"breast_volume_ml"})
    tape_anchor = anchor_factor({"bust","breast_difference"})
    if response not in ("trend", "structural", "weight", "full"):
        raise ValueError("Неизвестный режим прогноза по журналу.")
    points, minimum_mass = [], 1.
    with cache_lock:
        model, history_only = model_for(params, records, spatial)
        model._weight_origin53 = dict(last_state,age_years=params["age"]+months_since(ref,origin)/12.)
        weights = model.weights()
        trends = {}
        anchor_centers = {}
        if response == "trend":
            anchors = {}
            def past_center(rec,key):
                stamp=rec["month"]
                if stamp not in anchors:
                    old, keep=model.predict(rec["state"])
                    anchors[stamp]={k:weighted_quantile(old[k],weights*keep)[1]
                        for k in keys if k in old and (k in rec["obs"] or k=="breast_difference")}
                return anchors[stamp].get(key)
            for key in keys:
                if key in STATIC_ONLY or "sigma" not in METRICS[key] or key.endswith("_kg") or key=="fat_pct" or key.startswith(("fat_","muscle_")):
                    continue
                trend=measured_trend(model.records,key,past_center)
                if trend is not None:
                    trends[key]=trend
                    anchor_centers[key]=anchors[trend.last_month][key]
        sample_months = {horizon * index / 12 for index in range(13)}
        sample_months.update(month for month, _ in [*weight_schedule, *schedule] if 0 < month < horizon)
        # A graph segment crossing the start must not visually move the
        # response into the previous months. Preserve the existing date grid.
        if progesterone_pct and options.get("continueHrt",True) and (hrt or baseline_h>0):
            delay = months_since(origin,hrt) if hrt and hrt>origin else 0.
            dated = {round(m*DAYS_PER_MONTH) for m in sample_months}
            for offset in (0.,12.):
                boundary=delay+progesterone_start+offset-baseline_h
                day=int(np.floor(boundary*DAYS_PER_MONTH))
                if 0 < day < round(horizon*DAYS_PER_MONTH) and day not in dated:
                    sample_months.add(day/DAYS_PER_MONTH)
                    dated.add(day)
        for month in sorted(sample_months):
            fraction = month / horizon
            stamp = origin + timedelta(days=round(horizon * fraction * DAYS_PER_MONTH))
            elapsed = months_since(ref, stamp)
            growth = months_since(origin, stamp)
            if hrt and hrt > origin:
                additional_h = exposure(stamp, hrt)
            else:
                additional_h = growth if hrt or baseline_h > 0 else 0.
            training_growth = 0.
            training_delay = max(0., months_since(origin, training_start)) if training_start and not baseline_t else 0.
            for (begin, rate), end in zip(schedule, schedule_ends):
                training_growth += max(0., min(growth, end) - max(begin, training_delay)) * rate
            state = dict(elapsed_months=elapsed,
                         hrt_months=baseline_h + additional_h if options.get("continueHrt", True) else baseline_h,
                         training_months=baseline_t + training_growth,
                         training_at_origin=baseline_t, future_training_focus=future_focus)
            if last_state.get("height_cm") is not None:
                state["height_cm"] = last_state["height_cm"]
            if mode == "schedule":
                state["weight_kg"] = float(np.interp(month, weight_months, weight_values))
            elif mode != "model" or not month:
                state["weight_kg"] = base_weight + (target_weight - base_weight) * fraction
            prediction, valid = model.predict(state)
            support = float(weights[valid].sum())
            minimum_mass = min(minimum_mass, support)
            values = {key: weighted_quantile(prediction[key], weights * valid) if key in prediction else [None] * 3 for key in keys}
            measured = {}
            if response in ("weight", "full") and TAPES.intersection(keys):
                tapes = model.forecast_tape(state, tuple(k for k in keys if k in TAPES), response=float(response == "full"))
                for key in TAPES.intersection(keys):
                    if tapes[key]["anchor_used"]:
                        values[key] = tapes[key]["estimate_5_50_95"]
                        measured[key] = tapes[key]["measurement_5_50_95"]
            for key, trend in trends.items():
                if values[key][1] is not None:
                    values[key]=trend.adjust(elapsed,anchor_centers[key],values[key],key!="breast_difference")
            # Keep the displayed center of derived metrics consistent. Marginal
            # quantiles are not additive, so preserve each side's deviation.
            def align(k, center):
                lo, mid, hi = values[k]
                if mid is not None and np.isfinite(center):
                    values[k] = [lo+center-mid,float(center),hi+center-mid]

            if "breast_difference" in values and all(values[k][1] is not None for k in ("bust","underbust","breast_difference")):
                if ("breast_difference" in trends and
                    trends["breast_difference"].last_month >
                    max([trends[k].last_month for k in ("bust","underbust") if k in trends] or [-1.])):
                    align("bust",values["underbust"][1]+values["breast_difference"][1])
                align("breast_difference",values["bust"][1]-values["underbust"][1])
                if progesterone and progesterone_pct and state["hrt_months"]>progesterone_start:
                    factor = prog_factor(state["hrt_months"])
                    mult = factor / volume_anchor
                    volume = values["breast_volume_ml"][1]
                    if volume is not None and volume>0:
                        # Two exposed half-arcs, fixed bridge. Volume per breast in cm³.
                        # Geometric sensitivity only. No added whole-body mass.
                        base_radius = max(3.,values["underbust"][1]/16.)
                        def arc(v):
                            radius = max(base_radius,(1.5*v/np.pi)**(1./3.))
                            h = 2.*radius*np.sinh(np.arcsinh(3.*v/(np.pi*radius**3))/3.)
                            return 2.*(radius*radius+h*h)*np.arctan(h/radius)/h - 2.*radius
                        # Compare the same underlying volume at the two tape
                        # factors. A recorded bust at the origin stays exact.
                        extra = float(arc(volume*mult)-arc(volume*tape_anchor/volume_anchor))
                        for k in ("bust","breast_difference"):
                            align(k,values[k][1]+extra)
                        values["breast_volume_ml"] = [float(q*mult) for q in values["breast_volume_ml"]]
            if "wh_ratio" in values and values["waist"][1] and values["hip"][1]:
                align("wh_ratio",values["waist"][1]/values["hip"][1])
            if "fat_kg" in values and values["weight_kg"][1] and values["fat_kg"][1] is not None:
                w, fat = values["weight_kg"][1],values["fat_kg"][1]
                align("lean_kg",w-fat)
                align("fat_pct",100.*fat/w)
            if response=="trend":
                from anthropometry_v4 import SIGMA
                for k in trends:
                    lo,mid,hi=values[k]
                    if mid is not None:
                        # Independent future tape error, scaled by the documented typical protocol.
                        err=1.64485362695*SIGMA[k]
                        low=mid-np.hypot(mid-lo,err)
                        measured[k]=[float(low if k=="breast_difference" else max(0.,low)),mid,
                                     float(mid+np.hypot(hi-mid,err))]
            values = {k:values[k] for k in requested}
            measured = {k:v for k,v in measured.items() if k in requested}
            points.append(dict(date=stamp.isoformat(), values=values, measurement=measured,
                               hrtMonths=state["hrt_months"], trainingMonths=state["training_months"]))
        diagnostics = model.diagnostics()
        model_visits = len(model.records)
        model_observations = sum(len(record["obs"]) for record in model.records)
    return dict(points=points, origin=origin.isoformat(), inputVisits=len(visits),
                modelVisits=model_visits, observations=model_observations, historyOnly=history_only,
                compositionSupport=float(getattr(model,"support56",0.)), minimumMass=minimum_mass, ess=diagnostics["ESS"], trainingMonths=baseline_t,
                trendSD={k:v.slope_sd for k,v in trends.items()},
                trendTrust={k:v.reliability for k,v in trends.items()},
                fittedTrends={key:trend.slope for key, trend in trends.items()},
                progesteroneStart=progesterone_start if progesterone else None,
                progesteroneVolumePct=100.*(prog_factor(points[-1]["hrtMonths"])/volume_anchor-1.) if progesterone else 0.,
                referenceWeightUsed=params.get("reference_weight_kg", 72.3))
