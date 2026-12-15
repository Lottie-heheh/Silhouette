"""Experimental abdominal redistribution and personalized tape forecasts."""
import argparse
import json
from pathlib import Path

import numpy as np

from anthropometry_v4 import SIGMA, at12, weighted_quantile
from anthropometry_v51 import Model as V51
from torso_v51 import CREST, NAVEL, evaluate_curve

# Spatial sensitivities express log odds of the first vs third coefficient.
# They are deliberately large ablations, with identical regional tissue mass.
TILTS = {
    "neutral": (0., 0., 0.),
    "sat_lower": (-1., 0., 0.),
    "vat_upper": (0., 1., 0.),
    "counterflow": (-1., 1., 0.),
    "reverse": (1., -1., 0.),
}


def adipose_coordinates(sat, vat):
    """Same-slice area and allocation. Inputs must use the same area units."""
    sat, vat = np.broadcast_arrays(np.asarray(sat, float), np.asarray(vat, float))
    valid = np.isfinite(sat) & np.isfinite(vat) & (sat > 0) & (vat > 0)
    ratio = np.full(sat.shape, np.nan)
    ratio[valid] = np.log(vat[valid])-np.log(sat[valid])
    return np.where(valid, sat+vat, np.nan), ratio


class Model(V51):
    def __init__(self, *args, spatial_response=None, geometry=None, **kwargs):
        if spatial_response is not None and spatial_response not in TILTS:
            raise ValueError(f"Unknown spatial response {spatial_response}")
        if spatial_response is not None and geometry not in (None, "profile"):
            raise ValueError("A V5.2 spatial response requires the profile geometry")
        self.spatial_response = spatial_response
        super().__init__(*args, geometry=geometry or ("profile" if spatial_response else "legacy"), **kwargs)

    def _revision_options(self):
        return {**super()._revision_options(), "spatial_response": self.spatial_response}

    def torso_tilt(self, state):
        if self.spatial_response is None:
            return super().torso_tilt(state)
        months = float(state.get("hrt_months", 0.))
        return np.asarray(TILTS[self.spatial_response])*float(at12(months, 8.))*self.trans

    def torso_outputs(self, out, z, cross_section, tissue):
        if self.spatial_response is None:
            return
        for name, plane in (("navel", NAVEL), ("crest", CREST), ("minimum", z)):
            sat = evaluate_curve(tissue[:, 0], plane)
            vat = evaluate_curve(tissue[:, 1], plane)
            area, log_ratio = adipose_coordinates(sat, vat)
            out[f"{name}_sat_area_cm2"] = sat
            out[f"{name}_vat_area_cm2"] = vat
            out[f"{name}_adipose_area_cm2"] = area
            out[f"{name}_log_vat_sat"] = log_ratio
            outer = evaluate_curve(cross_section, plane)
            out[f"{name}_outer_area_cm2"] = outer
            out[f"{name}_nonadipose_area_cm2"] = outer-area

    def tape_draws(self, state, keys, response=1., stable_weight=False):
        """Posterior draws using most recent matching tape for each site.

        response scales the net change at fixed weight (including age/training).
        The weight-only step uses the median predicted weight.
        Future weight remains conditional on a supplied scenario, or is held
        at the preceding visit with stable_weight. This is a separate forecast
        endpoint so the journal's likelihood always sees the structural model.
        """
        response = float(response)
        if not np.isfinite(response):
            raise ValueError("Response must be finite")
        state = self.resolve(state)
        scenarios = {"weight_kg", "bmi"}
        keys = tuple(keys)
        hrt = float(state.get("hrt_months", 0.))
        elapsed = float(state.get("elapsed_months", max(hrt, float(state.get("training_months") or 0.))))
        age = float(state.get("age_years", self.age+elapsed/12))
        past = [v for v in self.records if v["state"]["age_years"] <= age+1e-9
                and v["state"]["hrt_months"] <= hrt+1e-9]
        if stable_weight and past and not scenarios.intersection(state):
            state = {**state, "weight_kg": past[-1]["state"]["weight_kg"]}
        future, valid = self.predict(state)
        result = {}
        reference_weight = weighted_quantile(future["weight_kg"], self.weights()*valid)[1]
        cache = {}
        for key in keys:
            visit = next((v for v in reversed(past) if key in v["obs"]), None)
            if visit is None or reference_weight is None:
                result[key] = (future[key], valid, False)
                continue
            before = visit["state"]
            if id(visit) not in cache:
                baseline, old_valid = self.predict(before)
                # Change weight at the baseline age, exposures and geometry.
                weight_only, weight_valid = self.predict(
                    {**before, "weight_kg": reference_weight}
                )
                cache[id(visit)] = baseline, old_valid, weight_only, weight_valid
            baseline, old_valid, weight_only, weight_valid = cache[id(visit)]
            estimate = (float(visit["obs"][key])+weight_only[key]-baseline[key]
                        +response*(future[key]-weight_only[key]))
            support = valid & old_valid & weight_valid & np.isfinite(estimate) & (estimate > 0)
            result[key] = (estimate, support, True)
        return future, valid, result

    def forecast_tape(self, state, keys=("waist", "hip"), response=1., stable_weight=False, seed=711):
        keys = tuple(keys)
        if any(k not in {"waist", "hip", "abdomen", "waist_nhanes"} for k in keys):
            raise ValueError("Tapes must be waist, hip, abdomen or waist_nhanes")
        future, valid, result = self.tape_draws(state, keys, response, stable_weight)
        rng = np.random.default_rng(seed)
        weights = self.weights()
        output = {"weight_kg_5_50_95": weighted_quantile(future["weight_kg"], weights*valid)}
        for key, (estimate, support, anchored) in result.items():
            draws = estimate[support, None]+SIGMA[key]*rng.standard_t(4, (support.sum(), 8))
            if anchored:
                draws -= SIGMA[key]*rng.standard_t(4, (support.sum(), 8))
            output[key] = {
                "estimate_5_50_95": weighted_quantile(estimate, weights*support),
                "measurement_5_50_95": weighted_quantile(draws.ravel(), np.repeat(weights[support], 8)),
                "anchor_used": anchored,
                "valid_posterior_mass": float(weights[support].sum()),
            }
        return output


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("scenario", type=Path)
    cli.add_argument("--spatial-response", choices=TILTS)
    cli.add_argument("--anchored-tape", action="store_true")
    cli.add_argument("--stable-weight", action="store_true")
    cli.add_argument("--response", type=float, default=1.)
    args = cli.parse_args()
    task = json.loads(args.scenario.read_text())
    model = Model(task.get("profile"), task.get("n", 10000), task.get("seed", 43),
                  spatial_response=args.spatial_response)
    for record in task.get("observations", []):
        model.update(record)
    outputs = []
    for state in task.get("forecasts", [{}]):
        summary = model.summarize(state, task.get("keys"))
        if args.anchored_tape:
            summary["anchored_tape"] = model.forecast_tape(
                state, response=args.response, stable_weight=args.stable_weight
            )
        outputs.append(summary)
    print(json.dumps({"forecasts": outputs, "spatial_response": args.spatial_response},
                     indent=2, allow_nan=False))
