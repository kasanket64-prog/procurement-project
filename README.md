# (Project) ProcureAI — Procurement Intelligence

ProcureAI is a prototype for supplier discovery, quotation comparison and purchasing review. It separates public-source and simulated data and keeps purchasing decisions with the buyer.

[Live demo](https://procureai-platform.netlify.app/) · [Deployment guide](DEPLOYMENT_GUIDE.md) · [System overview](docs/portfolio-overview.md)

**Technology:** React, TypeScript, Vite, Python, Netlify Functions

Public source repository for ProcureAI, a procurement workspace for supplier discovery, comparison and quotation review.


## Procurement workflow

The central problem is that supplier lists and quoted unit prices do not provide enough evidence to make a purchasing decision. Freight, taxes, minimum order quantities and missing terms can change the comparison.

```mermaid
flowchart LR
    A[Buyer requirement] --> B[Supplier discovery]
    B --> C[Evidence review]
    C --> D[Quotation comparison]
    D --> E{Required costs known?}
    E -->|Yes| F[Comparable landed cost]
    E -->|No| G[Request clarification]
    F --> H[Buyer decision]
    G --> H
```

| Capability | Scope |
| --- | --- |
| Supplier discovery | Search and normalize supplier/catalog records with explicit provenance |
| Comparison | Review eligible alternatives using documented quotation terms |
| Cost analysis | Distinguish known totals from incomplete cost information |
| Risk research | Experimental modeling; not a validated operational risk score |
| Real quotation pilot | Separate local workflow using buyer-reviewed source documents |

## System design

The React workspace communicates with either the Python HTTP API or the hosted Netlify Functions runtime. These are alternative backends, not successive processing stages.

```mermaid
flowchart LR
    UI[React buyer workspace] --> API{Runtime}
    API --> P[Python HTTP API]
    API --> N[Netlify Functions]
    P --> D[(Supplier and catalog records)]
    N --> S[(Bundled snapshot)]
    P --> R[Quote evaluation]
    N --> R
    R --> H[Human review]
```

## Evidence and reproducibility

The [evaluation protocol](docs/evaluation.md) defines separate checks for quote arithmetic, missing cost handling, supplier relevance, API parity and leakage-safe model assessment. Public procurement records are not supplier quotations; synthetic records must not be counted as real commercial evidence. CI results can be inspected in [Actions](https://github.com/kasanket64-prog/procurement-project/actions). Real buyer outcomes, current hosted availability and model generalization are not established by those checks.

## Live Deployment & Quick Start

- **Live Website (Netlify):** https://procureai-platform.netlify.app/
- **Live API Health:** https://procureai-platform.netlify.app/api/health
- **Full Deployment Guide:** [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md)

### Project Structure & Commands
- `frontend/`: React + TypeScript + Vite procurement application (`src/`, `public/`, `test/`, `vite.config.ts`)
- `static/`: Prebuilt production frontend assets served directly by `ml/api.py`, GitHub Pages, or Netlify
- `netlify/functions/`: Serverless Netlify Functions runtime (`api.mjs` + `api-data.json`) serving `/api/*`
- `ml/api.py`: Python HTTP server serving `/api/*` endpoints and `static/`
- **Run Python backend tests (`5/5`):** `python -m unittest discover -s ml -p "test_*.py" -v`
- **Run frontend & Netlify Function tests (`13/13`):** `node --test frontend/test/*.test.mjs`

Download [the self-contained website](ml/procurement_platform.html) and open it in a browser. See the [frontend and wireframe brief](docs/frontend-wireframes.md) for the planned design and buyer journey.

**Status (13 November 2026): prototype.** The main branch contains procurement datasets, Python analysis and matching modules, an offline HTML demo, and a separately documented real-quotation pilot. This repository snapshot does not establish production readiness or validation against real buyer outcomes.

## Start the browser demo

From the repository root with Python 3.10 or later, run: `python ml/procurement_platform.py`.

The script generates and opens `ml/procurement_platform.html` using the Python standard library. It rewrites that tracked HTML file; save local edits to it first.

Optional command-line/data tools: `python -m pip install -r requirements-terminal.txt`.
Optional machine-learning and semantic-matching dependencies: `python -m pip install -r requirements-ml.txt`.
The ML requirements include the terminal requirements. Install them only for those modules; the browser demo does not need them. The repository does not document one universal training command.

## What is in the repository

- `dataset/`: procurement records, supplier history, supplier-item data, and a public-procurement sample.
- `ml/`: procurement analysis, supplier discovery/matching, catalog search, risk and training experiments, and the browser demo.
- `real-pilot/`: input templates and a guided quotation-review pilot. Start with [real-pilot/README.md](real-pilot/README.md).

## Current limits and known issues

The real-pilot guide describes a local quotation-review engine tested with fixtures, but no real buyer records or supplier-risk outcomes have been validated. It ranks eligible quotes by documented cost only; risk remains unavailable, and a person must review source documents and make every purchasing decision.

Historical project notes reported an experimental model with 89.90% accuracy, 93.65% precision and 39.91% recall. Those figures are not reproduced or verified here. The same notes flagged low recall, possible same-day data leakage, and a prior model-saving error. Recheck the current implementation and evaluation before relying on any model result. The demo and synthetic data are not evidence of supplier performance.

## Decisions to preserve

- Keep synthetic examples clearly separate from real buyer records.
- Do not put credentials or private supplier/buyer information in GitHub.
- Do not let model scores or quote rankings make purchasing decisions.
- Keep the real-quotation pilot alongside the synthetic prototype until real-data permissions and validation are established.

## Next steps

1. Clone this public repository and review the current main branch before continuing.
2. Run the browser demo and record setup or output issues.
3. Verify whether the planned What-If simulation is complete and connected end to end; an earlier project checkpoint listed it as upcoming.
4. Reproduce model results with a chronological, leakage-safe evaluation and document recall/calibration limitations.
5. Define a small, permissioned buyer pilot; reconcile each quote and eligibility result against original documents before considering any risk prediction.

For another GitHub account, this public repository can be viewed and cloned without an invitation. Pushing changes still requires write access. This commit does not change repository visibility or access.


## Engineering documentation

| Resource | Purpose |
| --- | --- |
| [Architecture and release gates](docs/portfolio-overview.md) | Logical system architecture and validation priorities |
| [Evaluation and reproducibility](docs/evaluation.md) | Test commands, evaluation methods and evidence requirements |
| [Security policy](SECURITY.md) | Responsible vulnerability reporting |
| [Privacy guidance](PRIVACY.md) | Responsible data handling |
| [Contributing](CONTRIBUTING.md) | Development and review expectations |
| [Changelog](CHANGELOG.md) | Recorded project changes |
