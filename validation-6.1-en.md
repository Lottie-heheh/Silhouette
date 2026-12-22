# Silhouette 6.1 · Calibration and evaluation

21 December 2026

## What improved

All available measurements through the forecast origin inform the ensemble. The model learns persistent response parameters and a short-lived rate in the same update. Temporary rates decay over 1.25 months and weaken after long gaps. A second fit over the last eight readings is no longer used. Fat, lean tissue and training have variable time profiles. Limb circumferences and chest dimensions use experimental regional geometry. Wrist, seated height, biacromial breadth and specialised DXA variables retain baseline or journal-only restrictions.

## Three-month prediction

Of 22 baseline participants in Yaish, 21 had complete visits at months 0, 3 and 6. For each participant, we fitted group coefficients without that participant and predicted month 6 using weights and waist and hip measurements through month 3. Known weight uses the observed future weight. It is a conditional evaluation, not available in advance. Constant weight holds the last weight. The same people contributed to model selection. No independent external validation of the full system is available.

| Mean absolute error | Weight plan | 6.0 | 6.1 | 6.1 coverage of next measurement |
|---|---|---:|---:|---:|
| Waist, cm | Constant | 2.056 | 2.132 | 19/21 |
| Hips, cm | Constant | 2.152 | 2.176 | 18/21 |
| Waist, cm | Known | 1.778 | 1.753 | 19/21 |
| Hips, cm | Known | 1.837 | 1.814 | 20/21 |
| Fat mass, kg | Constant | 3.052 | 3.085 | 19/21 |
| Lean soft tissue, kg | Constant | 2.996 | 3.058 | 19/21 |
| Fat mass, kg | Known | 2.810 | 2.876 | 19/21 |
| Lean soft tissue, kg | Known | 2.796 | 2.858 | 19/21 |

All four paired 95% bootstrap intervals for changes in circumference error include zero. With constant weight the mean predicted hip change was +0.78 cm compared with −0.29 cm observed. Carrying the latest value forward gave 2.00 cm error for hips and 2.14 cm for waist. With only a baseline visit and constant weight the six-month P5–P95 bands contained 15 of 21 waist and 17 of 21 hip observations. Do not assume 90% coverage for an individual.

## Measurement uncertainty

Enter up to 30 space-separated readings per centimetre field. The model uses their mean as one observation. The pooled within-session variance uses six prior degrees of freedom and a starting SD of 0.5 cm or 75% of the single-reading default, whichever is smaller. Only the repeat variance is divided by the reading count. Day-to-day variation and a floor of 32% of baseline SD remain. A manually entered session SD takes precedence. Total defaults include 0.75 cm for bust and underbust, 0.85 for hips and 1.00 for waist. These are working assumptions. Body composition and 3D volume retain their own scales.

Separate geometry mismatch of 1 cm is combined in quadrature for hips, both waist protocols and abdomen. The measurement band for waist and hips also uses a cohort residual floor based on weight-adjusted three-month changes clipped to ±5 cm. Its variance grows with horizon up to six months. This extrapolation is provisional.

| SD setting | Waist, constant | Hips, constant | Waist, known | Hips, known |
|---|---:|---:|---:|---:|
| 0.5 cm | 2.105 | 2.179 | 1.763 | 1.845 |
| By site | 2.132 | 2.176 | 1.753 | 1.814 |
| 1.5 cm | 2.165 | 2.213 | 1.780 | 1.776 |

The table shows mean absolute forecast errors in cm. It cannot identify a universal technical measurement error.

## Breast development

A delayed Weibull curve allows individual variation in timing, capacity, onset and shape. The central difference curve uses a 3.803-month timescale and shape 1.2813. Volume has separate kinetics. In three reference profiles at stable weight the full simulator matched 1.82, 3.04, 3.52 and 3.70 cm at months 3, 6, 9 and 12 against approximate targets of 1.8, 3.1, 3.4 and 3.7 cm. The mean gain in volume per breast matched 72 mL at 36 months. These are calibration targets from two cohorts with distinct outcomes. Individual accuracy and links between relatives' measurements and hormone response remain unknown. Family scenarios shift a shared latent prior by up to one SD and default to zero.

- Yaish, visit data · https://doi.org/10.17605/OSF.IO/VNC54
- de Blok et al., 2018 · https://doi.org/10.1210/jc.2017-01927
- de Blok et al., 2021 · https://doi.org/10.1210/clinem/dgaa841
- Self-measurement study · https://doi.org/10.1186/s12874-016-0150-2

See TESTS.md for reproduction. No personal journal is distributed.
