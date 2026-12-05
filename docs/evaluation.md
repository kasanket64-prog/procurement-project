# Evaluation and reproducibility

ProcureAI is a procurement decision-support prototype. Public procurement records and simulated supplier examples must be evaluated separately.

## Evaluation plan

| Question | Method | Metric |
| --- | --- | --- |
| Are quote totals correct? | Compare identical fixtures with independently calculated totals | Exact agreement |
| Are incomplete quotes handled safely? | Remove freight, tax or other costs from fixtures | Missing-cost detection; no invented totals |
| Is supplier matching useful? | Independently label requirement/supplier pairs | Precision, recall, coverage |
| Do API implementations agree? | Replay equivalent fixtures against Python and Netlify runtimes | Response parity |
| Does risk prediction generalize? | Chronological holdout, leakage checks and simple baselines | PR-AUC, recall, calibration |

## Reproduction

From the repository root:

```sh
python -m unittest discover -s ml -p 'test_*.py' -v
node --test frontend/test/*.test.mjs
```

Use Node 22 and Python 3.12 for the proposed CI environment. Record the commit, dependencies, dataset provenance, split definition, command, result and failures. Existing historical model metrics are not newly reproduced here. Real purchasing outcomes and operational validity remain unestablished.

## Evidence and release policy

Do not pool public awards with genuine quotations or synthetic data without explicit labels. Keep confidential buyer records out of Git. Freeze evaluation protocols before collecting results, report negative outcomes and retain only redistributable evidence.
