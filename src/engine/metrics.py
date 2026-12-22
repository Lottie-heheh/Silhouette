"""Public web metadata for the operators exposed by the V5.2 engine."""
from anthropometry_v52 import Model  # Initializes observation operators from inherited modules.
from anthropometry_v4 import SIGMA
import individual

GROUPS = {
    "Основные обхваты": {
        "waist": "Естественная талия",
        "hip": "Бёдра",
        "bust": "Грудь",
        "underbust": "Под грудью",
        "abdomen": "Живот на уровне пупка",
        "waist_nhanes": "Талия над подвздошным гребнем (NHANES)",
        "upper_hip": "Верхний обхват бёдер",
        "shoulder_girth": "Обхват плеч",
        "thigh_proximal": "Обхват верхней части бедра",
        "arm_girth_nhanes": "Обхват середины плеча (NHANES)",
        "wrist": "Обхват запястья",
        "breast_difference": "Грудь минус под грудью",
    },
    "Линейные размеры": {
        "shoulder_width": "Ширина плеч по наружному контуру",
        "biacromial": "Биакромиальная ширина плеч",
        "hip_breadth": "Ширина бёдер",
        "chest_breadth": "Ширина грудной клетки",
        "chest_depth": "Глубина грудной клетки",
        "buttock_depth": "Глубина ягодичной области",
        "waist_breadth_navel": "Ширина живота на уровне пупка",
        "waist_depth_navel": "Глубина живота на уровне пупка",
        "sitting_height": "Рост сидя",
    },
    "Состав тела": {
        "fat_pct": "Доля жира",
        "fat_kg": "Жировая масса",
        "lean_kg": "Безжировая масса с костным минералом",
        "lean_soft_kg": "Безжировая мягкая масса",
        "muscle_kg": "Масса скелетных мышц",
        "bone_mineral_kg": "Масса костного минерала",
        "appendicular_lean_soft_kg": "Безжировая мягкая масса конечностей",
        "android_gynoid_fat_ratio": "Отношение жира андроидной и гиноидной зон",
        "dxa_vat_kg": "Висцеральный жир в области DXA",
        "breast_volume_ml": "Объём одной груди по 3D-замеру",
    },
    "Региональный жир": {
        "fat_upper_torso": "Жир верхней части туловища",
        "fat_abdominal_sat": "Подкожный жир живота",
        "fat_vat": "Висцеральный жир",
        "fat_gluteopelvic": "Жир ягодично-тазовой области",
        "fat_legs_other": "Жир остальной части ног",
        "fat_arms": "Жир рук",
        "fat_other": "Жир прочих областей",
    },
    "Региональные мышцы": {
        "muscle_upper_torso": "Мышцы верхней части туловища",
        "muscle_core": "Мышцы центральной части туловища",
        "muscle_gluteopelvic": "Мышцы ягодично-тазовой области",
        "muscle_legs_other": "Мышцы остальной части ног",
        "muscle_arms": "Мышцы рук",
        "muscle_other": "Мышцы прочих областей",
    },
}
TIPS = {
    "waist": "Самое узкое место туловища.",
    "hip": "Горизонтально по наиболее выступающей части ягодиц.",
    "bust": "Горизонтально по наиболее выступающим точкам груди.",
    "underbust": "Лента непосредственно под грудью.",
    "abdomen": "Лента горизонтально через пупок.",
    "waist_nhanes": "Используйте протокол NHANES и сохраняйте его между визитами.",
    "breast_difference": "Только если обхваты груди и под грудью отдельно не записаны.",
    "dxa_vat_kg": "Показатель зоны сканирования, отдельно от общего VAT.",
    "breast_volume_ml": "Миллилитры на одну грудь по сопоставимому протоколу.",
    "waist_depth_navel": "Переднезадняя глубина именно в плоскости пупка.",
}
UNITS = {"fat_pct": "%", "breast_volume_ml": "мл", "android_gynoid_fat_ratio": ""}
EXTRA = {
    "weight_kg": ("Вес", "кг"), "height_cm": ("Рост", "см"),
    "age_years": ("Возраст", "лет"), "bmi": ("ИМТ", "кг/м²"),
    "wh_ratio": ("Талия / бёдра", ""), "ffmi": ("Индекс безжировой массы", "кг/м²"),
    "training_fraction": ("Доля тренировочного плато", ""),
    "gland_gain_kg": ("Прирост железистой ткани груди", "кг"),
    "breast_fat_kg_subset": ("Жировая составляющая груди", "кг"),
    "other_lean_kg": ("Прочая безжировая масса", "кг"),
    "navel_equivalent_ellipse_area_cm2": ("Эквивалентная площадь сечения в плоскости пупка", "см²"),
    "navel_shape_factor": ("Поправка формы сечения в плоскости пупка", ""),
    "navel_aspect_ratio": ("Ширина / глубина в плоскости пупка", ""),
}
SPATIAL = {"waist_minimum_position_fraction": ("Положение минимума талии на вспомогательном профиле", "")}
for plane, label in (("navel", "у пупка"), ("crest", "у гребня"), ("minimum", "в минимуме талии")):
    for key, name, unit in (
        ("sat_area_cm2", "Площадь подкожного жира", "см²"),
        ("vat_area_cm2", "Площадь висцерального жира", "см²"),
        ("adipose_area_cm2", "Суммарная площадь жира", "см²"),
        ("outer_area_cm2", "Площадь внешнего контура", "см²"),
        ("nonadipose_area_cm2", "Площадь остальных тканей", "см²"),
        ("log_vat_sat", "Логарифм отношения VAT / SAT", ""),
    ):
        SPATIAL[f"{plane}_{key}"] = (f"{name} {label}", unit)

SECTIONS={}
for level,title in (("hip","Бёдра"),("upper_hip","Верх таза"),("waist","Талия"),
                    ("abdomen","Живот у пупка"),("waist_nhanes","Талия у гребня"),("underbust","Под грудью"),("shoulder_girth","Плечи")):
    for label,desc in (("total","весь контур"),("sat","подкожный жир"),("vat","висцеральный жир"),
                       ("muscle","мышцы"),("other","остальные ткани и полости")):
        if label=="vat" and level not in ("waist","abdomen","waist_nhanes"):continue
        SECTIONS[f"{level}_{label}_cm2"]=(f"{title} · {desc} (оценка)","см²")
METRICS = {}
for group, names in GROUPS.items():
    for key, label in names.items():
        unit = UNITS.get(key, "кг" if group in ("Состав тела", "Региональный жир", "Региональные мышцы") else "см")
        METRICS[key] = dict(label=label, unit=unit, group=group, sigma=float(SIGMA[key]), tip=TIPS.get(key, ""))
for category, keys in (("Расчётные показатели", EXTRA), ("Сечения",SECTIONS), ("Пространственная модель", SPATIAL)):
    for key, (label, unit) in keys.items():
        METRICS[key] = dict(label=label, unit=unit, group=category)
assert set(SIGMA) == {key for key, meta in METRICS.items() if "sigma" in meta}
