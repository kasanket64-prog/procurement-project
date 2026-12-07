# ProcureAI: Evidence-Aware Procurement Decision Support

**Technical manuscript draft — not peer reviewed or published**

Provisional attribution: ProcureAI contributors. Final author identities, contributions, consent and order require verification.

## Abstract

The problem addressed is comparison of purchasing alternatives when product eligibility, commercial terms and costs are incomplete. The prototype separates discovery evidence from a documented purchasing decision. A React/TypeScript workspace uses either a Python HTTP API or Netlify Functions. Public-source and simulated supplier records have explicit labels. A separate local engine evaluates documented quotations using exact decimal arithmetic, identity and quantity checks, currency and expiry constraints. Historical model notes report 89.90% accuracy, 93.65% precision and 39.91% recall, but these have not been reproduced and possible leakage was identified. No real buyer outcomes are validated. Public awards are not current quotations.

## 1. Introduction and research objective

The problem addressed is comparison of purchasing alternatives when product eligibility, commercial terms and costs are incomplete. The prototype separates discovery evidence from a documented purchasing decision. The objective is to document the implemented software architecture and establish a reproducible evaluation protocol, not to assert independently demonstrated real-world effectiveness.

## 2. System design and implementation

A React/TypeScript workspace uses either a Python HTTP API or Netlify Functions. Public-source and simulated supplier records have explicit labels. A separate local engine evaluates documented quotations using exact decimal arithmetic, identity and quantity checks, currency and expiry constraints.

## 3. Existing evidence

The repository's API tests exercise pagination, grade matching, fixture isolation, provenance, quotation totals and rejection of unauthorized purchasing. In an illustrative 100-unit comparison, INR 100 per unit plus INR 1,500 freight yields INR 11,500; INR 108 with included freight yields INR 10,800. Unknown freight prevents a complete total. These are fixture expectations, not measured commercial savings.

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

These are project sources, not an external literature review. Pin references to the archived revision and add verified scholarly sources before submitting a research manuscript. See the repository's release preparation checklist for author, rights, privacy and archive review. DOI and license remain pending.
