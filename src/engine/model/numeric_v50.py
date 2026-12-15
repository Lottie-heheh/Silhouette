"""Small numerical functions used by the runtime and weighted regressions."""
from statistics import NormalDist

import numpy as np

normal_quantile = NormalDist().inv_cdf


def expit(x):
    return np.exp(-np.logaddexp(0., -np.asarray(x)))


def logit(x):
    x = np.asarray(x)
    return np.log(x) - np.log1p(-x)
