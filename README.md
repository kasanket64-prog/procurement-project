# (Project) ProcureAI — Procurement Intelligence

[![README views](https://hits.sh/github.com/kasanket64-prog/procurement-project.svg?label=README%20views)](https://hits.sh/github.com/kasanket64-prog/procurement-project/)

<sub>Third-party README hit counter; not GitHub unique visitors or historical traffic.</sub>

[![Engineering checks](https://github.com/kasanket64-prog/procurement-project/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/kasanket64-prog/procurement-project/actions/workflows/ci.yml)
[![Dependency audit](https://github.com/kasanket64-prog/procurement-project/actions/workflows/dependency-audit.yml/badge.svg?branch=main)](https://github.com/kasanket64-prog/procurement-project/actions/workflows/dependency-audit.yml)

ProcureAI is a procurement decision-support prototype that helps a buyer describe a purchasing requirement, discover potential suppliers, compare quotation terms and document a purchasing decision. It combines a browser workspace, two alternative API runtimes and a separate local quotation-review engine.

**Status:** implemented prototype with documented software tests and hosted demonstration; real buyer outcomes and predictive supplier-risk accuracy remain unvalidated.

[Open the demo](https://procureai-platform.netlify.app/) · [API health](https://procureai-platform.netlify.app/api/health) · [Deployment](DEPLOYMENT_GUIDE.md) · [Real quotation pilot](real-pilot/README.md)

## Contents

- [Problem and purpose](#problem-and-purpose)
- [How a buyer uses ProcureAI](#how-a-buyer-uses-procureai)
- [Worked quotation example](#worked-quotation-example)
- [Implemented capabilities](#implemented-capabilities)
- [Architecture](#architecture)
- [Data provenance](#data-provenance)
- [API overview](#api-overview)
- [Run locally](#run-locally)
- [Testing and research](#testing-and-research)
- [Limitations and roadmap](#limitations-and-roadmap)

## Problem and purpose

A purchasing decision cannot be made reliably from supplier names and unit prices alone. Product specifications, minimum order quantities, delivery terms, freight, taxes and quote expiry all influence whether an offer is suitable. Missing commercial terms can make a low-priced supplier appear cheaper than it actually is.

ProcureAI addresses this problem by separating discovery, eligibility checks, cost comparison and final human approval. It is designed as a research and demonstration workspace for procurement teams rather than a marketplace that automatically places orders.

## How a buyer uses ProcureAI

```mermaid
flowchart TD
    A[Define product quantity and destination] --> B[Discover supplier leads]
    B --> C[Check product and supplier evidence]
    C --> D[Shortlist candidates]
    D --> E[Prepare RFQ and enter quotations]
    E --> F{Comparable and complete?}
    F -->|Yes| G[Review documented total cost]
    F -->|No| H[Resolve missing terms or conflicts]
    H --> E
    G --> I[Record buyer decision]
```

An RFQ is a request for quotation. It asks suppliers to price a specific requirement. The workspace helps organize requirements, RFQs, quotation entries and decisions; it does not establish that a supplier was contacted or that a commercial agreement exists.

## Worked quotation example

Consider an illustrative purchase of 100 units, with taxes and other charges assumed equal and included. The example shows why unit price alone is insufficient.

| Cost component | Supplier A | Supplier B |
| --- | ---: | ---: |
| Quantity | 100 | 100 |
| Unit price (INR) | 100 | 108 |
| Subtotal (INR) | 10,000 | 10,800 |
| Additional freight (INR) | 1,500 | 0 (included) |
| Total (INR) | 11,500 | 10,800 |

Supplier B is INR 700 cheaper under these assumptions. If A's freight is unknown instead, its total cannot be determined; it must not silently become INR 10,000. This is an illustrative arithmetic example, not a real supplier quotation or measured savings claim.

## Implemented capabilities

| Capability | Scope |
| --- | --- |
| Requirements | Create, reopen and edit purchasing requirements |
| Supplier discovery | Search normalized public-source and simulated leads |
| Eligibility review | Check known specification and minimum-order conflicts; surface missing evidence |
| Comparison | Compare selected supplier records and their relevant terms |
| RFQ workspace | Organize and revise quotation requests |
| Quotation review | Calculate documented totals and identify missing costs |
| Decision records | Capture buyer decisions with browser-local persistence |
| Local real-record pilot | Evaluate exact documented quotations independently of synthetic risk models |
| Risk modeling | Experimental analysis and training modules; not an operational risk service |

The [deployment guide](DEPLOYMENT_GUIDE.md) records earlier browser checks for these flows. Those historical checks are not a fresh end-to-end test of the current deployed version.

## Architecture

```mermaid
flowchart LR
    U[Buyer] --> UI[React and TypeScript workspace]
    UI --> L[(Browser local storage)]
    UI --> A{API runtime}
    A --> P[Python HTTP server]
    A --> N[Netlify Functions]
    P --> D[(Supplier and catalog records)]
    N --> S[(Bundled data snapshot)]
    P --> Q[Quote evaluation]
    N --> Q
    Q --> UI
    R[Permissioned quote documents] --> X[Separate local review engine]
    X --> H[Review report]
```

The Python HTTP server and Netlify Functions are alternative deployments, not sequential stages. Both expose procurement endpoints. The real-record pilot is a separate local workflow; its integration into the public workspace is not assumed.

### Engineering choices

| Choice | Reason and trade-off |
| --- | --- |
| React, TypeScript and Vite | Interactive buyer workspace and typed domain logic; browser persistence is not enterprise storage |
| Python HTTP API | Local analysis and data tooling; a second runtime requires parity checks |
| Netlify Functions | Single-origin hosted demonstration; hosted data uses a bundled snapshot |
| Explicit provenance | Prevents simulated suppliers being mistaken for real commercial evidence |
| Decimal quotation arithmetic | Avoids floating-point rounding surprises in the documented total calculations |
| Human decision boundary | Keeps incomplete or uncertain evidence from automatically authorizing purchases |

## Data provenance

The deployment guide records a snapshot of 361 supplier records: 248 public-source leads and 113 simulated records. This is a historical documented count, not a live count verified for this README.

Public procurement awards and catalog entries are discovery evidence, not current supplier offers. Synthetic suppliers are useful for testing edge cases but cannot establish real supplier quality. See the [deployment guide](DEPLOYMENT_GUIDE.md) for the recorded dataset sources and the [evaluation protocol](docs/evaluation.md) for evidence handling.

## API overview

The following routes are documented in the deployment guide. Use synthetic inputs for the public demo.

| Method | Route | Purpose |
| --- | --- | --- |
| GET | /api/health | Service health |
| GET | /api/suppliers | Supplier discovery and filtering |
| GET | /api/catalog?q=bearing | Catalog search |
| GET | /api/compare?id=SIM-201&id=SUP-038 | Selected supplier comparison |
| GET | /api/quotes/demo | Quotation-review example |
| POST | /api/quotes/total | Quotation total calculation |
| POST | /api/quotes/review | Quotation review |

Request contracts and deployment details: [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md). API health alone does not establish that every feature works.

## Repository map

| Path | Responsibility |
| --- | --- |
| frontend/src/App.tsx | Landing page and workspace shell |
| frontend/src/Workspace.tsx | Buyer workflows and persistence |
| frontend/src/discovery.ts | Normalization and domain matching helpers |
| frontend/test/ | Frontend and serverless regression tests |
| ml/api.py | Local HTTP API and static frontend serving |
| netlify/functions/api.mjs | Hosted alternative API |
| netlify/functions/api-data.json | Hosted data snapshot |
| ml/real_procurement.py | Local documented quotation evaluation |
| ml/quotation_schema.py | Quotation record contract |
| dataset/ | Procurement and supplier data |
| real-pilot/ | Input templates and local review guide |
| static/ | Built frontend assets |
| docs/ | Engineering and evaluation documentation |

## Run locally

### Option A: browser workspace served by Python

Use Python 3.12 to match CI. From a clean checkout:

```sh
git clone https://github.com/kasanket64-prog/procurement-project.git
cd procurement-project
python ml/api.py
```

Use the address reported by the server. See the deployment guide for environment configuration and alternative hosting. The checked-in static bundle is distinct from the frontend source.

### Option B: frontend development

Use Node.js 22 and npm.

```sh
cd frontend
npm ci
npm run dev
```

Run the local API separately; consult the deployment guide for API-base resolution. Build with npm run build. The frontend is not a substitute for an operational API.

### Option C: standalone browser demo

From the repository root with Python 3.10 or later:

```sh
python ml/procurement_platform.py
```

This regenerates the tracked HTML file; preserve any local edits first. Alternatively download [the standalone HTML](ml/procurement_platform.html). Optional analysis dependencies are in requirements-terminal.txt and requirements-ml.txt. There is no documented universal training command.

### Option D: real quotation pilot

Use a completed copy of the provided global input template and genuine permissioned documents. The template deliberately fails validation until populated. See the [pilot guide](real-pilot/README.md) for exact quantity, currency, timezone, expiry and source requirements.

```sh
python ml/real_procurement.py real-pilot/my_request.json --output real-pilot/review-001.json
```

The input file must be created first. Use a new report filename each time. Eligible quotes receive a documented cost rank, not a supplier-risk score. Reports contain input and engine hashes for traceability, but are not a signed audit system.

## Testing and research

Run from the repository root:

```sh
python -m unittest discover -s ml -p 'test_*.py' -v
node --test frontend/test/*.test.mjs
```

The [CI workflow](.github/workflows/ci.yml) also builds the frontend. See [Actions](https://github.com/kasanket64-prog/procurement-project/actions) for recorded results. Tests cover software behavior; they do not prove commercial outcomes.

| Research question | Evaluation method |
| --- | --- |
| Are quote totals correct? | Compare against independently calculated fixtures |
| Are missing costs handled? | Remove required costs and check that totals are withheld |
| Is discovery relevant? | Independently label requirement/supplier pairs |
| Are runtimes consistent? | Replay equivalent Python and Netlify API fixtures |
| Does risk prediction generalize? | Chronological holdout, leakage checks, baselines, recall and calibration |

Historical model notes report 89.90% accuracy, 93.65% precision and 39.91% recall. These results were not reproduced here, and the notes flag possible leakage and a model-saving error. Accuracy alone is not sufficient, particularly with low recall. No operational risk claim is made.

## Limitations and roadmap

- Obtain permissioned real quotations and reconcile every eligibility decision and total against original documents.
- Verify the proposed what-if workflow end to end before describing it as complete.
- Reproduce risk experiments with chronological splits, baseline comparisons and documented uncertainty.
- Establish access controls, protected storage, backups and operational monitoring before real-data deployment.
- Retain buyer approval; the system does not place orders or pay suppliers.

## Further documentation

| Resource | Purpose |
| --- | --- |
| [System architecture](docs/portfolio-overview.md) | Responsibilities and release gates |
| [Evaluation](docs/evaluation.md) | Reproducibility and evidence |
| [Frontend design brief](docs/frontend-wireframes.md) | Planned design and buyer journey |
| [Deployment guide](DEPLOYMENT_GUIDE.md) | Runtime configuration and historical checks |
| [Real pilot](real-pilot/README.md) | Documented quote review |
| [Security](SECURITY.md) | Vulnerability reporting |
| [Privacy](PRIVACY.md) | Data handling |
| [Contributing](CONTRIBUTING.md) | Development process |
| [Changelog](CHANGELOG.md) | Recorded changes |

No repository-wide license or verified real-world performance claim is introduced by this documentation.
