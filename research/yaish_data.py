"""Read only anthropometry and DXA mass columns from the public OSF supplement."""
from dataclasses import dataclass
from math import isfinite
from zipfile import ZipFile
from io import BytesIO

from openpyxl import load_workbook


@dataclass(frozen=True)
class Visit:
    weight: float
    observations: dict

    def state(self, month):
        return dict(weight_kg=self.weight, hrt_months=month,
                    elapsed_months=month, training_months=0)


@dataclass(frozen=True)
class Participant:
    number: int
    age: float
    height: float
    visits: dict

    @property
    def profile(self):
        return dict(cohort="trans_woman", age=self.age, height_cm=self.height,
                    reference_weight_kg=self.visits[0].weight)


COLUMNS = {
    0: ("weight", "BL-Waist", "BL-Hip", "BL-Total Fat mass", "BL-TB lean mass"),
    3: ("3-Weight", "3-Waist", "3-Hip", None, None),
    6: ("6-weight", "6-Waist", "6-Hip", "6-Total fat mass", "6-Total Lean mass"),
}


def read_yaish(path):
    if path.suffix.lower() == ".zip":
        with ZipFile(path) as archive:
            return read_workbook(BytesIO(archive.read("Supplementary table.xlsx")))
    return read_workbook(path)


def read_workbook(source):
    book = load_workbook(source, read_only=True, data_only=True)
    try:
        rows = book["Data"].values
        header = next(rows)
        index = {x.strip(): i for i, x in enumerate(header) if isinstance(x, str)}
        people = []
        for row in rows:
            def value(key):
                x = row[index[key]] if key else None
                return float(x) if isinstance(x, (float, int)) and isfinite(x) else None

            number = value("Pt #")
            if number is None:
                continue
            visits = {}
            for month, (weight, *observations) in COLUMNS.items():
                measured_weight = value(weight)
                if measured_weight is None:
                    continue
                measured = {}
                for key, source_name in zip(("waist", "hip", "fat_kg", "lean_soft_kg"),
                                            observations):
                    observed = value(source_name)
                    if observed is not None:
                        measured[key] = observed / 1000 if key.endswith("_kg") else observed
                if month in (0,6):
                    names=('BL-%Android fat','BL gynoid fat%') if month==0 else ('6-% Android fat','6-% gynecoid fat')
                    for key,label in zip(('android','gynoid'),names):
                        pct=value(label)
                        if pct is not None and 0<pct<100:measured[key]=pct/100
                visits[month] = Visit(measured_weight, measured)
            people.append(Participant(int(number), value("age"), value("Height"), visits))
        if len(set(p.number for p in people)) != len(people):
            raise ValueError("Duplicate participant identifier in Yaish workbook")
        return people
    finally:
        book.close()
