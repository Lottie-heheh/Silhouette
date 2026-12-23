# Silhouette 7.0 · Unified Score

23 December 2026

Score describes proportions. Higher scores indicate a shift towards the female reference group on the selected dimensions. This scale cannot predict how others will perceive someone, measure attractiveness or identify a healthy weight.

Use circumference ratios in consistent units. Waist/hips contributes 40%, shoulder girth/hips 18% and bust/underbust 42%. Hip girth affects two terms. Shoulder width and BMI are excluded. Weight can change the projected circumferences.

For each ratio r take x = ln(r). Compute its male and female means m and f in ANSUR I (US military, 1988, 1,773 men and 2,208 women). Scale with Z(x) = (2x − m − f)/(f − m). Apply g(z) = 0.8 tanh(z) + 0.2z. The slope decreases from 1 at the centre towards 0.2 at the extremes. This leaves room for further growth. Apply Z again using the group means of g, then weight and sum before rounding. Group means of −1 and +1 are reference points. Values beyond them are possible.

Use each forecast median, falling back to the last available measurement on or before the forecast origin. If any input is still unavailable, withhold Score. Contributions and totals interpolate linearly between dates. Home and weight search use plan end. Recalculate both dates in 7.0 before comparing them. Earlier reports describe previous formulas.

## Evidence and limits

Both weights and saturation are design assumptions. The shoulder/waist importance estimate of 0.444 uses the geometric mean of 0.22/0.84 and 0.49/0.65 as quoted by Johnson and Tassinary. The bust/waist estimate of 1.031 uses the geometric mean of the ratios of standard deviations of mean ratings across all five images (1.188) and across the three central images (0.895) in Fink et al. These are dependent estimates. Normalising 1, 0.444, 1.031 and rounding gives the project weights. Views, stimulus ranges and tasks differed. Widths only approximate relationships between circumferences. These studies did not validate the formula against observers’ ratings of whole bodies of trans women.

The tests in tests/score7.cjs cover 3,981 reference rows, contributions, slope, signs, scale and missing inputs. See TESTS.md for reproduction. Implementation checks do not validate perception.

- Lippa (1983), Sex typing and the perception of body outlines. https://pubmed.ncbi.nlm.nih.gov/6668535/
- Johnson & Tassinary (2005), Perceiving sex directly and indirectly, p. 891. https://pubmed.ncbi.nlm.nih.gov/16262776/
- Fink et al. (2014), Female physical characteristics and intra-sexual competition in women, p. 139–140, Table 1. https://doi.org/10.1016/j.paid.2013.10.015
- ANSUR I. https://www.openlab.psu.edu/datasets/ansur/
