"""Audit CIRC cross-sectional reference grids and transport a two-bin tissue profile."""
import argparse
import csv
import io
import json
from pathlib import Path
from zipfile import ZipFile

import numpy as np

from numeric_v50 import expit, logit


def read_grid(archive, ages=(25, 30, 40, 60, 75), heights=(1.65, 1.75, 1.79, 1.88)):
    data = {}
    with ZipFile(archive) as source:
        entries = {Path(key).stem: key for key in source.namelist()
                   if Path(key).parent.name == "data" and key.endswith(".csv")}
        for age in ages:
            with source.open(entries[str(age)]) as content:
                for row in csv.DictReader(io.TextIOWrapper(content)):
                    height = round(float(row["Height"]), 2)
                    if height not in heights or row["Measure"] not in ("SAT", "VAT", "Muscle"):
                        continue
                    mean = float(row["Mean"])
                    var = float(row["Variance"])
                    transformed = row["Measure"] in ("SAT", "VAT")
                    data[age, height, row["Sex"], row["Measure"], row["Structure"]] = {
                        "median_native": float(np.exp(mean)) if transformed else mean,
                        "variance_on_model_scale": var,
                    }
    return data


def spatial_summary(data):
    profiles = []
    for age, height, sex, tissue in sorted({k[:4] for k in data}):
        section = {k[-1]: data[k]["median_native"] for k in data
                   if k[:4] == (age, height, sex, tissue)}
        profiles.append(dict(age=age, height_m=height, sex=sex, tissue=tissue,
            upper_abdomen_over_abdomen=section["Upper Abdomen"]/section["Abdomen"],
            pelvis_over_abdomen=section["Pelvis"]/section["Abdomen"],
            thorax_over_body=section.get("Thorax", 0)/section["Body"] if "Thorax" in section else None,
            l3_over_abdomen_native=section["L3 Area"]/section["Abdomen"],
            l3_native=section["L3 Area"], abdominal_liters=section["Abdomen"]))
    comparisons = []
    lookup = {(r["age"],r["height_m"],r["sex"],r["tissue"]): r for r in profiles}
    for age, height, tissue in sorted({(x["age"],x["height_m"],x["tissue"]) for x in profiles}):
        male = lookup[age,height,"male",tissue]
        female = lookup[age,height,"female",tissue]
        comparisons.append(dict(age=age, height_m=height, tissue=tissue,
            female_over_male_upper_fraction=female["upper_abdomen_over_abdomen"]/male["upper_abdomen_over_abdomen"],
            female_over_male_l3_concentration=female["l3_over_abdomen_native"]/male["l3_over_abdomen_native"]))
    return {"profiles":profiles, "contrasts":comparisons,
            "note":"Ratios of marginal predictions, not a joint share distribution. L3 area native CSV scale kept; the HTML cm² labels and typical numeric magnitudes require independent verification before area conversion."}


def layer_split(total, fraction, odds_shift):
    """Split rectangular profile bins without losing or creating tissue mass."""
    if not 0 < fraction < 1:
        raise ValueError("Reference fraction outside (0,1)")
    localized = total * expit(logit(fraction) + odds_shift)
    return localized, total - localized


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    args = parser.parse_args()
    print(json.dumps(spatial_summary(read_grid(args.archive)), indent=2))
