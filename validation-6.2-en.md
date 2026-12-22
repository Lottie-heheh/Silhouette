# Silhouette 6.2 · Growth rate and saturation

21 December 2026 · Methods and limitations

## Reading the chart

Open “Breasts · when growth slows” under the forecast. Both panels show the fraction of modelled baseline gain from the beginning of continued GAHT. The dashed vertical line indicates the forecast origin when visible. Shading and parentheses show model percentiles 5–95. The timing table summarises landmarks computed for each draw. A median of individual peaks can differ from the peak of a median curve.

The peak rate marks the start of slowing. Reaching half the total gain differs from falling to half the maximum speed. T90 is a convention for approaching the asymptote. Growth can continue. Remaining baseline gain cannot be added directly to today's bust. The main chart separately includes changes in underbust, body weight, temporary trends and optional progesterone effects. Volume timing without direct volume measurements mostly reflects the cohort assumptions.

## Model

With time t in months, onset delay d, scale τ, shape k > 1, tail q and potential A, set x = max(0,t−d)/τ. The Burr XII curve gives

    F(t) = 1 − (1 + q x^k)^(−1/q)
    v(t) = A k x^(k−1) (1 + q x^k)^(−1−1/q) / τ
    t_peak = d + τ [(k−1)/(k+q)]^(1/k)
    T(p) = d + τ [((1−p)^(−q) − 1)/q]^(1/k)

The Weibull limit is q → 0. The log-logistic curve has q = 1. Half speed is found by bisection after the peak. Remaining baseline gain is A(1−F). Only the Weibull limit reaches 63.2% exactly one scale after onset. The interface uses the inverse for this duration.

The two endpoints have separate timing, shape and scale. Their amplitudes share one latent factor and have separate residuals. The optional family scenario shifts that factor before conditioning. This affects the rate throughout development. Measurements cannot identify heritability or an individual's genetic potential.

## Calibration

[de Blok et al., 2018](https://doi.org/10.1210/jc.2017-01927) reported 229 participants. We used cumulative difference changes of 1.8, 3.1, 3.4 and 3.7 cm at 3, 6, 9 and 12 months. The published annual value supersedes a 0.1 cm rounding discrepancy. All parameters of each alternative were refitted on three observations for each held-out mean.

| Unpenalised family | In-sample RMSE, cm | Leave-one-time-out MAE, cm | Month 12 error using months 3–9, cm |
|---|---:|---:|---:|
| Delayed exponential | 0.096 | 0.166 | +0.045 |
| Weibull | 0.061 | 0.225 | −0.267 |
| Burr, q = 0.5 | 0.054 | 0.247 | −0.223 |
| Log-logistic | 0.051 | 0.235 | −0.118 |

Only the last exclusion tests forward extrapolation. These are four related means. The exponential performed best on the exclusions but places the peak at onset by design. We kept a variable family to study peak timing. Higher accuracy has not been established.

The working fit adds [λ(k−1)]² to squared error, with λ = 0.15 cm or 2.5 mL. We interpolate k and τ between separate fits at q = 0, 0.25, 0.5, 0.75 and 1. Before final rescaling the regularised grid models had leave-one-time-out MAEs of 0.202–0.217 cm. Starting distributions use q = 0.5 + 0.499 tanh(Z), d = 0.35 + 0.30 tanh(Z) months, a log scale SD of 0.32 or 0.55 and a multiplier exp(0.28 tanh(Z)) on k−1. Each Z starts as a separate standard normal. Penalties and spreads are assumptions. Quarterly data do not establish precise early peak timing.

[de Blok et al., 2021](https://doi.org/10.1210/clinem/dgaa841) followed 69 participants. The difference levelled off around nine months in this sample. Its amplitude was kept separate. Volume gain per breast at month 36 was 72 mL. Approximate interim changes from Figure 3 were 26, 50, 71, 77, 80 and 89 mL at 3, 6, 9, 12, 18 and 24 months. Each received weight 0.05 against 1 for the published endpoint. This is a sensitivity assumption.

Full-engine rescaling used 8000 draws each for three constant-weight age/height/weight profiles (22/165/60, 26/177/76, 36/185/90). Mean difference gains were 1.82, 3.03, 3.50 and 3.70 cm. Volume gains were 29.4, 51.8, 61.0, 65.0, 69.2, 70.8 and 72.0 mL. Endpoints agree by construction. The monotone baseline misses the reported decrease from month 24 to month 36 and undershoots the approximate month 24 change by 18 mL.

## Journal and evaluation

The joint ensemble uses all available history up to the origin. Breast measurements no longer receive a second level reversion, so error in the final reading can persist. Other tapes retain the previous smoothing. Across 18 dynamic endpoints the 1.25-month transient can be accompanied by a 4.5-month component from three dates onward. Both integrate to finite changes. New entries never reset the GAHT clock.

Selected tapes gain a bounded personal weight slope and a causal adjustment with a 7-day half-life capped at 2 kg. The mass balance still uses actual weight. A spherical cap approximation maps regional breast fat volume deviations to an arc change capped at 2 cm in magnitude. Only the difference from a neutral fat ratio is added. A single bust or underbust reading has a working SD of 0.75 cm across days including a repeat component of 0.5 cm. Manual errors override estimates.

“Test against past measurements” uses up to 13 recent dates for the selected metric, with gaps up to five years. Each origin uses only measurements then available. The comparison assumes stable weight, continued GAHT, no new training and no progesterone, preserving profile and family settings. The baseline repeats the last value. Pairs overlap. Negative bias indicates underprediction.

[Yaish, OSF VNC54](https://doi.org/10.17605/OSF.IO/VNC54) provided 22 baseline records and 21 complete series. Group coefficients were refitted without each test participant. Month 6 waist and hip MAEs using months 0 and 3 were 2.132 and 2.174 cm with constant planned weight or 1.754 and 1.814 cm with known future weight. Changes from 6.1 are small. These checks do not validate breast development. Individual multi-year accuracy and interval coverage remain unknown.

See TESTS.md for reproduction. No personal journals are bundled. This is an exploratory tool for adults and cannot guide treatment.
