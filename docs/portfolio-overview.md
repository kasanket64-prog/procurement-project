# Architecture

ProcureAI is a decision-support prototype with two alternative API runtimes.

```mermaid
flowchart LR
    UI[React buyer workspace] --> API{API deployment}
    API --> PY[Local Python HTTP API]
    API --> NF[Netlify Functions]
    PY --> DATA[(Public and simulated records)]
    NF --> SNAP[(Bundled data snapshot)]
    PY --> Q[Quote evaluation]
    NF --> Q
    Q --> R[Buyer review]
```

## Component responsibilities

| Component | Responsibility |
| --- | --- |
| frontend/src/Workspace.tsx | Buyer workspace |
| frontend/src/discovery.ts | Supplier normalization, evidence matching and comparison selection |
| ml/api.py | Local HTTP API, supplier/catalog loading and quote totals |
| netlify/functions/api.mjs | Alternative hosted API and decimal arithmetic |
| ml/real_procurement.py | Local quotation evaluation |
| ml/quotation_schema.py | Quotation record contract; integration is not assumed |
| dataset/ | Procurement records and source samples |

## Data and decision boundaries

Public records and simulated suppliers are distinct provenance categories. Missing freight, tax or other costs must not silently become zero; the total is withheld when costs are unknown. Evidence matching is not supplier certification. A buyer must review the underlying quotation and make the purchasing decision.

## Deployment and verification

The Python and Netlify APIs are alternatives, not successive services. See [deployment guide](../DEPLOYMENT_GUIDE.md). Run the backend and frontend test commands in the README, and compare both API runtimes on identical fixtures. Reproduce model metrics with chronological, leakage-safe evaluation before relying on predictions. No new test or production validation is claimed by this document.

## Release gates

Review data rights, verify clean installation and deployment health, reconcile permissioned quotes against source documents, and record actual test results and limitations before releasing.
