# Silhouette 6.0 · forecast checks
15 December 2026

## Changes since 5.9

When the latest two waist or hip measurements are more than six months apart, the model is more cautious about carrying the individual rate of change forward. The recorded measurement stays intact. The regional tissue, cross-section, HRT, training and score models are unchanged.

We rejected a version that damped trends in every short journal. Over three months with known final weight it reduced mean hip error from 1.84 to 1.81 cm but got the direction right in 11 of 14 cases instead of 12. With a constant weight plan the equivalent waist count fell from 10 to 8 of 17.

## Annual visits · test of the trend rule alone

Siriraj, 102 people on antiretroviral therapy. This separate clinical population was used to test widely spaced measurements only. No effects of feminising HRT were estimated here.

Two annual readings were used to forecast a third. The possible windows were months 0, 12, 24 and months 12, 24, 36. After excluding incomplete records, 184 hip windows and 190 waist windows remained. Errors were averaged per person before averaging across people so that two overlapping windows did not give one person extra weight. Each pair of BMI scenarios uses the same people.

Mean absolute error in cm. The final column shows the change from 5.9 to 6.0 with a 95% interval based on 20,000 paired bootstrap resamples of people.

Measure and future BMI      5.9      6.0      Change and interval
Hips, held constant        3.065    3.011    −0.055 [−0.091, −0.019]
Hips, observed             2.452    2.358    −0.094 [−0.128, −0.061]
Waist, held constant       3.414    3.390    −0.024 [−0.061, +0.013]
Waist, observed            2.524    2.481    −0.043 [−0.077, −0.008]

The equal-weight average of the four rows fell from 2.864 to 2.810 cm. The gain is small. For waist at constant BMI, the interval includes zero. Using these data to select the rule may have made this result optimistic. Intervals do not account for rule selection or multiple comparisons.

Here we approximated the weight response by multiplying initial girth by the ratio of current to initial BMI raised to 0.34 for hips or 0.47 for waist. This replaces the full tissue calculation for this test only. Unknown future BMI was held at the last value. The observed BMI scenario is conditional on knowing the weight change in advance.

## Early HRT · full model

Yaish et al., 21 participants with visits at baseline and months three and six. We left each participant out when refitting group parameters and predicted their six-month reading from the first two entries. This cohort informed development. This is an internal check. Independent external validation of the full model remains outstanding.

Measure and weight plan    MAE in 5.9 and 6.0    Direction    In measurement band
Hips, held constant              2.15 cm           6/14             18/21
Waist, held constant             2.06 cm          10/17             20/21
Hips, observed                   1.84 cm          12/14             20/21
Waist, observed                  1.78 cm          14/17             19/21

Direction was evaluated for changes of at least 1 cm in either direction. At constant planned weight, predicted mean hip change was +0.67 cm versus −0.29 cm observed. Carrying the last reading forward gave 2.00 cm mean absolute error for hips and 2.14 cm for waist. The model still tends to overpredict hip growth. The P5–P95 band cannot guarantee 90% coverage for an individual.

The versions also agreed with just a baseline entry and with two entries using the modelled weight trajectory. In a separate circuit training group of 49 people the gap was about 4.6 months. The new adjustment stays inactive there.

## Reproducing the adjustment

The model uses up to eight observations of each measurement in the previous year. Waist and hip histories now include day 366 to retain annual pairs across leap years. With two or three observations the coefficient g increases linearly from 0 to 1 as the latest gap increases from 6 to 12 months. The prior standard deviation of residual drift is multiplied by 1 − g × (1 − 4/(8 − n)), where n is the observation count. At a one-year gap the multiplier is 2/3 for two observations and 4/5 for three. This is a modelling choice. The annual test covers two readings. The transition and three-entry rule need further evidence.

The adjustment affects the joint estimate of level and slope and the contribution of slope uncertainty to the forecast band. It reduces the influence of a final deviation that looks like noise. The entered value is preserved on the measurement date.

## Robustness checks

36 profiles based on initial ANSUR I measurements, with simulated changes and missing values over two or three entries. We ran 180 scenarios over 13 dates each, giving 2,340 points. Checks covered quantile order, initial readings, mass balance, bust minus underbust and waist-to-hip ratio. Against a constant weight plan, gaining 3 kg gave an average of +2.15 cm at the waist and +1.76 cm at the hips. Losing 3 kg gave −2.19 and −1.77 cm respectively. These are simulation results.

A further 81 combinations covered gaps of 7, 91 and 365 days, different measurement errors and ±3 cm changes to the final reading. The checks passed. They detect software problems but cannot establish accuracy in new people.

## Data

Yaish visits — https://doi.org/10.17605/OSF.IO/VNC54
Siriraj — https://doi.org/10.6084/m9.figshare.30032515
Circuit training — https://doi.org/10.1371/journal.pone.0202390
ANSUR I — https://www.openlab.psu.edu/datasets/ansur/
