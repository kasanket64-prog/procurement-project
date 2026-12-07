# ProcureAI: Evidence-Aware Procurement Decision Support

**Technical manuscript draft — not peer reviewed or published**

Provisional attribution: ProcureAI contributors. Final author identities, contributions, consent and order require verification.

## Abstract

The problem addressed is comparison of purchasing alternatives when product eligibility, commercial terms and costs are incomplete. The prototype separates discovery evidence from a documented purchasing decision. A React/TypeScript workspace uses either a Python HTTP API or Netlify Functions. Public-source and simulated supplier records have explicit labels. A separate local engine evaluates documented quotations using exact decimal arithmetic, identity and quantity checks, currency and expiry constraints. Historical model notes report 89.90% accuracy, 93.65% precision and 39.91% recall, but these have not been reproduced and possible leakage was identified. No real buyer outcomes are validated. Public awards are not current quotations.

## 1. Introduction and research objective

The problem addressed is comparison of purchasing alternatives when product eligibility, commercial terms and costs are incomplete. The prototype separates discovery evidence from a documented purchasing decision. The objective is to document the implemented software architecture and establish a reproducible evaluation protocol, not to assert independently demonstrated real-world effectiveness.

### Related research — selected references

De Boer, Labro and Morlacchi (2001) review decision methods for supplier selection. Their framing motivates separating requirement definition, qualification and selection rather than treating the lowest price as sufficient. ProcureAI implements a narrower evidence-aware cost comparison; it does not claim to reproduce their reviewed methods. Saito and Rehmsmeier (2015) explain the value of precision-recall analysis on imbalanced classification tasks, motivating future risk-model evaluation beyond accuracy.

- de Boer, L., Labro, E., & Morlacchi, P. (2001). A review of methods supporting supplier selection. https://doi.org/10.1016/S0969-7012(00)00028-9
- Saito, T., & Rehmsmeier, M. (2015). The precision-recall plot is more informative than the ROC plot when evaluating binary classifiers on imbalanced datasets. https://doi.org/10.1371/journal.pone.0118432

This is a focused background discussion, not a systematic literature review.

## 2. System design and implementation

A React/TypeScript workspace uses either a Python HTTP API or Netlify Functions. Public-source and simulated supplier records have explicit labels. A separate local engine evaluates documented quotations using exact decimal arithmetic, identity and quantity checks, currency and expiry constraints.

## 3. Existing evidence

The repository's API tests exercise pagination, grade matching, fixture isolation, provenance, quotation totals and rejection of unauthorized purchasing. In an illustrative 100-unit comparison, INR 100 per unit plus INR 1,500 freight yields INR 11,500; INR 108 with included freight yields INR 10,800. Unknown freight prevents a complete total. These are fixture expectations, not measured commercial savings.

### 3.1 Test design and expected outcomes

The Python HTTP tests use an in-memory socket abstraction rather than opening a network port. This isolates routing, request parsing and JSON serialization from hosting and network availability.

| Test method | Assertions exercised |
| --- | --- |
| test_discovery | Health, pagination, absent search term, invalid limit, supplier comparison and catalog lookup |
| test_totals | Four quotation arithmetic cases, including unknown freight |
| test_review | Reject synthetic demo submitted as real; exercise a permission-declared fixture; never authorize purchase |
| test_fixture_isolation_and_grade_filtering | Exclude test-only suppliers from discovery; validate pagination and confirmed/unconfirmed grade evidence |
| test_public_and_simulated_integration | Separate provenance labels, reject invalid source filter, mixed-source comparison and catalog search |

The test fixture temporarily declares permission to exercise the input contract. It is not evidence of a real buyer or genuine permission.

### 3.2 Controlled quotation arithmetic

Quantity is 100 in each fixture; tax and other charges are zero in the test inputs.

| Unit price (INR) | Freight (INR) | Expected total (INR) |
| ---: | ---: | ---: |
| 100 | 1,500 | 11,500 |
| 108 | 0 | 10,800 |
| 100 | 500 | 10,500 |
| 100 | Unknown | Unavailable |

These are assertions in the source code, not newly observed execution results. The first two cases demonstrate a cost difference of INR 700 despite the second unit price being higher. The fourth case prevents an incomplete quote from being treated as cheaper.

### 3.3 Dataset boundary

The integration test expects 248 public-source supplier records and 113 simulated records, totaling 361. It verifies provenance labels separately and checks that split shaft/bearing evidence does not qualify as confirmed bearing-grade evidence. The counts are fixture assertions, not an independently verified live inventory or a count of qualified real suppliers.

### 3.4 Reproducibility environment

The existing CI workflow specifies Ubuntu, Python 3.12 and Node.js 22. It executes the Python test discovery command, frontend/serverless Node tests, npm ci and the frontend production build. A successful workflow establishes only the scope of those checks. Record the exact commit and run URL for every reported outcome.

## 4. Evaluation methodology

Compare independently calculated quote totals, test missing-cost cases, replay equivalent fixtures across runtimes and independently label supplier matches. Evaluate any future risk model using chronological holdouts, leakage checks, recall and calibration.

For each experiment record the commit SHA, dependency versions, input provenance, environment, command, expected and observed outputs, failures and limitations. Freeze acceptance criteria before evaluation. Do not replace missing observations with estimated results.

## 5. Discussion and limitations

Historical model notes report 89.90% accuracy, 93.65% precision and 39.91% recall, but these have not been reproduced and possible leakage was identified. No real buyer outcomes are validated. Public awards are not current quotations.

## 6. Conclusion

The project provides a prototype and a basis for further evaluation. Its software implementation, historical evidence and proposed experiments must remain distinct. This draft is not a claim of peer review, validated operational performance, or publication.

## 7. Repository sources and reproducibility

- [docs/evaluation.md](https://github.com/kasanket64-prog/procurement-project/blob/main/docs/evaluation.md)
- [docs/portfolio-overview.md](https://github.com/kasanket64-prog/procurement-project/blob/main/docs/portfolio-overview.md)
- [ml/test_api.py](https://github.com/kasanket64-prog/procurement-project/blob/main/ml/test_api.py)

These are project sources, distinct from the selected scholarly references above. Pin repository references to the archived revision before submission. See the repository's release preparation checklist for author, rights, privacy and archive review. DOI and license remain pending.
