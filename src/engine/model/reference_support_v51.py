"""Smooth empirical support in age, log height and log mass."""
import json
from pathlib import Path

import numpy as np

SUPPORT_FILE = Path(__file__).with_name("reference_support_v51.json")


def coordinates(x):
    x = np.asarray(x, dtype=float)
    return np.concatenate([x[..., :1], np.log(x[..., 1:])], axis=-1)


def smoothstep(t):
    t = np.clip(t, 0., 1.)
    return t*t*(3.-2.*t)


def support(model, joint, point, *, narrow=False):
    """Treat joint distance as a graded support heuristic, not a population density."""
    point = np.asarray(point, dtype=float)
    lo, hi = np.array(model["support_min"]), np.array(model["support_max"])
    fitted = np.clip(point, lo, hi)
    if "bmi_range" in model:
        scale = (fitted[1]/100)**2
        fitted[2] = np.clip(
            fitted[2], model["bmi_range"][0]*scale, model["bmi_range"][1]*scale)
    outside_width = [8.,.045,.18] if narrow else [12.,.065,.27]
    outside = np.linalg.norm((coordinates(point) - coordinates(fitted)) / outside_width)
    delta = coordinates(point) - joint["center"]
    distance = float(np.sqrt(delta @ np.asarray(joint["precision"]) @ delta))
    q95, q995 = joint["distance_q95_q995"]
    tail = ((distance-q95) / max(1., q995-q95) if narrow
            else (distance-q995) / max(1.5,q995-q95))
    return fitted, float((1-smoothstep(outside)) * (1-smoothstep(tail)))


def read_support():
    return json.loads(SUPPORT_FILE.read_text())
