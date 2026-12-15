"""Research candidate preserving the V4.5 profile, visit and scenario schema."""
from copy import copy, deepcopy
import json
from pathlib import Path

import numpy as np

from anthropometry_v4 import SIGMA, sat, weighted_quantile
from anthropometry_v45 import Model as V45

CALIBRATION = Path(__file__).with_name("waist_calibration_v50.json")


def growth(month, tau=8.):
    """Residual timing prior, normalized at the six-month calibration horizon."""
    return sat(month, tau) / sat(6., tau)


class Model(V45):
    # The preferential weight-loss response uses the weight-only counterfactual.
    isolate_weight_loss = True

    def __init__(self, *args, site_parameters=None, lean_adjustment_6m=0., **kwargs):
        self._smc_history = ()
        self.lean_adjustment_6m = float(lean_adjustment_6m)
        if not np.isfinite(self.lean_adjustment_6m):
            raise ValueError("Invalid six-month lean adjustment")
        self.site_parameters = {} if site_parameters is None else deepcopy(site_parameters)
        if set(self.site_parameters) - {"waist", "hip"}:
            raise ValueError("This research calibration supports only waist and hip")
        for p in self.site_parameters.values():
            if not np.all(np.isfinite([p["mean_log_ratio"], p["individual_sd"], p["mean_se"]])):
                raise ValueError("Nonfinite site calibration")
            if min(p["individual_sd"], p["mean_se"]) < 0:
                raise ValueError("Scale must be nonnegative")
        super().__init__(*args, **kwargs)

    def recomposition_adjustment(self, months):
        return self.lean_adjustment_6m * growth(months) if self.trans else 0.

    def predict(self, state):
        out, valid = super().predict(state)
        months = float(state.get("hrt_months", 0))
        if self.trans and months and self.site_parameters:
            for site, index in (("waist", 124), ("hip", 125)):
                parameters = self.site_parameters.get(site)
                if parameters is None:
                    continue
                scale = np.hypot(parameters["individual_sd"], parameters["mean_se"])
                response = parameters["mean_log_ratio"] + scale * self.Z[:, index]
                out[site] *= np.exp(response * growth(months))
                valid &= np.isfinite(out[site]) & (out[site] > 0)
            out["wh_ratio"] = np.divide(out["waist"], out["hip"],
                                        out=np.full(self.n, np.nan), where=out["hip"] > 0)
        return out, valid

    def update(self, record, smc=True):
        """Commit a visit and RNG state only after the parent update succeeds."""
        pending = copy(self)
        pending.records = list(self.records)
        pending.logw = self.logw.copy()
        pending.rng = deepcopy(self.rng)
        diagnostics = V45.update(pending, record, smc)
        pending._smc_history += (smc,)
        self.__dict__.update(pending.__dict__)
        return diagnostics

    def _revision_records(self):
        return self.records

    def _revision_options(self):
        return {}

    def revise_profile(self, **changes):
        profile = {**self.input_profile, **changes}
        if self.reference_proxy and "reference_weight_kg" not in changes:
            profile.pop("reference_weight_kg", None)
        updated = type(self)(profile, self.n, self.seed, self.calibration_path,
                             self.nhanes_path, site_parameters=self.site_parameters,
                             lean_adjustment_6m=self.lean_adjustment_6m,
                             **self._revision_options())
        for record, smc in zip(self._revision_records(), self._smc_history):
            updated.update(record, smc=smc)
        return updated

    def summarize(self, state, keys=None):
        output = super().summarize(state, keys)
        output["warnings"].append(
            "V5 candidate: regional weight-loss allometry is evaluated on the weight-only partition."
        )
        if self.lean_adjustment_6m:
            output["warnings"].append("Experimental lean/fat recomposition mean calibrated at six months.")
        if self.site_parameters:
            output["warnings"].append(
                "Experimental tape calibration from a six-month pilot; mechanism and longer horizons unvalidated."
            )
        return output

    def predict_measurements(self, state, keys, sigma=None, *, draws=8, seed=711):
        """Marginal quantiles for a future measurement, with Student-t tape/DXA errors.

        The draw is independent of historical measurement errors and the SMC RNG.
        The input scales follow the existing visit likelihood. Quantiles summarize a
        measurement, including protocol noise. They do not model future weight uncertainty.
        """
        if draws < 1:
            raise ValueError("At least one measurement-error draw is required")
        sigma = {} if sigma is None else sigma
        rng = np.random.default_rng(seed)
        estimate, valid = self.predict(state)
        weights = self.weights()
        intervals = {}
        for key in keys:
            if key not in SIGMA or key not in estimate:
                raise ValueError(f"No measurement operator for {key}")
            scale = float(sigma.get(key, SIGMA[key]))
            if not np.isfinite(scale) or scale <= 0:
                raise ValueError("Invalid measurement error scale")
            supported = valid & np.isfinite(estimate[key])
            offset = rng.standard_t(4, size=(supported.sum(), draws)) * scale
            sample = estimate[key][supported, None] + offset
            intervals[key] = weighted_quantile(sample.ravel(), np.repeat(weights[supported], draws))
        return {"valid_posterior_mass": float(weights[valid].sum()), "measurement_5_50_95": intervals}


if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("scenario", type=Path)
    parser.add_argument("--research-site-calibration", action="store_true")
    parser.add_argument("--research-recomposition", action="store_true")
    args = parser.parse_args()
    obj = json.loads(args.scenario.read_text())
    calibration = json.loads(CALIBRATION.read_text()) if (args.research_site_calibration or args.research_recomposition) else {}
    parameters = calibration["parameters"] if args.research_site_calibration else None
    lean_adjustment = calibration["lean_adjustment_6m_kg"] if args.research_recomposition else 0.
    model = Model(obj.get("profile"), obj.get("n", 10000), obj.get("seed", 43),
                  site_parameters=parameters, lean_adjustment_6m=lean_adjustment)
    for record in obj.get("observations", []):
        model.update(record)
    print(json.dumps({"forecasts": [model.summarize(s, obj.get("keys"))
                                  for s in obj.get("forecasts", [{}])],
                      "latent": model.latent_summary()}, indent=2))
