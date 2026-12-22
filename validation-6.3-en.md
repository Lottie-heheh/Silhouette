# Silhouette 6.3 · Structural model audit

21 December 2026

## What the forecast contains

The tissue model predicts mass, regional allocation, section area and circumference. It can now run without the group tape corrections or temporary trajectory adjustments. Journal observations still update the tissue parameters. Optional progesterone remains a separate scenario. The former structural mode retains the group tape correction. Measurement trend remains the default.

Open “What drives the change” under the chart. The contributions are averages on draws valid at both endpoints. A change in section area Aᵢ contributes C₀·ΔAᵢ/[A₀·(√(A₁/A₀)+√(A₂/A₀))]. The remainder from changing ellipse aspect is shown separately. Fat area is split into overall mass change and local redistribution, including section-profile and breast-fat effects. Alignment includes measurement anchoring, smoothing and conversion of mean changes to chart medians. Changing mode refits the latent state. The components describe an accounting identity, not a causal identification strategy.

## Evidence and assumptions

- [Hall](https://pubmed.ncbi.nlm.nih.gov/17367567/) and [Lee](https://pubmed.ncbi.nlm.nih.gov/10966902/) inform weight partition and initial muscle mass. The fraction of lean change assigned to muscle is uncertain.
- [NHANES DXA](https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2017/DataFiles/DXX_J.htm) informs initial regional shares. The previous clinical branch bypassed the conditional regional model. The new separate fit retains the clinical total and transfers half of the regional estimate, tapering above age 59. Using male records, ages 18–59, BMI 16–45, with examination weights, 4473 records from 2011–2016 were used to fit log ratios and 1075 from 2017–2018 to evaluate them. Trunk and leg share MAEs fell from 5.16 to 3.23 and 4.20 to 3.19 percentage points relative to constant shares. Arm share error was 0.88 against 0.87, so the arm centre remains constant with residual variation. This choice used the evaluation results.
- [Mid-arm circumference](https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2017/DataFiles/BMX_J.htm) error for age and height alone was 3.40 cm versus 1.06 with actual arm fat and lean tissues. The estimated elasticities 0.166 and 0.380 are half-weighted in log space with the section model. These tests are cross-sectional. Thigh and shoulder area fractions remain assumptions.
- [Klaver regional DXA](https://doi.org/10.1530/EJE-17-0496) supplies annual regional contrasts. Normalisation uses exp(H·gᵢ·log(mᵢ/1.28)) with factors 1.21, 1.42, 1.33 and 1.28. Android and gynoid regions overlap other compartments. They cannot be counted as extra mass. Starting muscle mass is multiplied by relative lean response weights 2/2/3/4/6/3 and normalised over upper torso, core, pelvis, remaining legs, arms and other. The conversion of lean to muscle response is approximate. [Longitudinal MRI](https://doi.org/10.1111/joim.20039) motivates slowing beyond year one. The attenuation is a hypothesis.
- In [Yaish](https://doi.org/10.17605/OSF.IO/VNC54), 21 paired DXA observations showed a mean 0.185 change in logit(gynoid fraction) minus logit(android fraction). The external one-year proxy log[(1.34/0.97)/1.18] is 0.158. The ratio is shrunk towards 0.60 with 42 prior equivalents and bounded between 0.45 and 0.90. This yields 0.791 of the annual contrast by month six. H(t) = [1−exp(−λ(t/6)^k)]/[1−exp(−λ·2^k)], with central λ = 1.520 and k = 1.45. Leave-one-participant-out contrast MAE was 0.151 versus 0.162 at fixed 0.60 and 0.214 for no change. This tests the proxy only.
- [Visceral fat on GAHT](https://doi.org/10.1210/clinem/dgab616) and [loss allometry](https://doi.org/10.1038/sj.ijo.0803783) inform distinct mechanisms. The median visceral loss exponent is 1.3 for weight-only fat loss. A separate GAHT contrast is fitted to −1% visceral fat at 79 to 81.34 kg, 178.6 cm and age 28. The VAT exchange conserves total abdominal fat. Weight gain is less well supported. ENIGI samples may overlap.
- [CIRC MRI](https://doi.org/10.1148/radiol.251939), [DXA sections](https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2017/DataFiles/DXXAG_J.htm) and ANSUR inform geometry. The legacy navel dimensions no longer overwrite updated sections. [Training MRI](https://doi.org/10.3389/fphys.2023.1279170) supports regional specificity. The programme coefficients and training ceiling are assumptions.
- [Breast tape](https://doi.org/10.1210/jc.2017-01927) and [volume](https://doi.org/10.1210/clinem/dgaa841) have distinct growth clocks. A quarter of the neutral spherical-cap arc change now contributes directly to tape growth. This weight is an assumption. Regional fat deviations remain separate. The remaining amplitude was refitted, giving 1.81/3.02/3.50/3.70 cm at 3/6/9/12 months and 72 mL per breast at month 36. Matching the endpoints is by construction.

## Mechanism tests

Group tape residuals are frozen on a reference profile instead of being fitted to each user's anatomy. The GAHT component follows smooth six- and twelve-month anchors and stops expanding after one year. At age 29, 178.8 cm and weight 74.5 to 76.71 kg, raw annual waist change is +1.78 cm. The group correction is −2.48 cm. Hip change is +2.11 plus 1.09 cm. These outcomes remain calibration targets.

The test suite switches off 13 mechanisms separately across three plans with the same 8000 draws. Paired median effects of regional allocation were −1.72 cm at the waist and +0.66 cm at the hips. The visceral contrast affected VAT by −0.26 kg. Local muscle weighting affected arm circumference by −0.38 cm. Direct projection added 0.14 cm to the breast difference. At stable weight, lower-body training added 1.51 kg of muscle and 0.66 cm of hip circumference (P5–P95 −0.44 to +3.00 cm). These effects interact and cannot be summed. Full results are in research/mechanisms63.json.

## Forecast check

There were 22 baseline participants and 21 complete series. Body, timing and reference coefficients were refitted excluding each test participant. Other external assumptions and breast curves stayed fixed. Changes from month 3 to month 6 were compared at constant planned weight.

| Mode | Waist MAE, cm | Hip MAE, cm | Median absolute hip error, cm |
|---|---:|---:|---:|
| Last reading | 2.143 | 2.000 | 2.000 |
| Tissues and geometry | 2.316 | 2.149 | 1.659 |
| With group correction | 1.989 | 2.233 | 1.653 |
| Full trend | 2.104 | 2.237 | 1.479 |

Version 6.2 had MAEs of 2.132 and 2.174 cm. With known future weight, errors changed from 1.754 and 1.814 to 1.765 and 1.830 cm. Removing final level smoothing improved constant-weight waist MAE but raised known-weight errors to 1.942 and 1.987 cm, so smoothing was retained for these sites. Hip MAE still exceeds simple carry-forward. Several designs were explored on the same small sample. No independent longitudinal cohort validates the complete model. See TESTS.md for reproduction. This research tool cannot guide treatment.
