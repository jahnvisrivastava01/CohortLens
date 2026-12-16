# CohortLens — Interactive SaaS Retention Lab & INR Revenue Simulator

Full-stack SaaS retention, churn driver intelligence, RFM segmentation, and 12-month INR (`₹`) MRR/LTV forecasting workbench built with **Python (FastAPI, Pandas, SciPy, Pydantic)**, **PostgreSQL**, and **React + Plotly**.

## Visual Preview (Screenshots & Demo)

> Drop your UI captures under `docs/assets/` so visitors and recruiters see the live interface immediately without running code:
> * `docs/assets/cohortlens-overview.png` — Full-width dashboard, dataset window banner, and KPI strip
> * `docs/assets/cohortlens-simulator-watchlist.png` — Interactive What-If INR revenue simulator and risk watchlist with retention playbooks

![CohortLens Overview](docs/assets/cohortlens-overview.png)
![CohortLens Simulator & Risk Watchlist](docs/assets/cohortlens-simulator-watchlist.png)

## Architecture Diagram

```mermaid
flowchart LR
    A["RavenStack / Uploaded CSVs"] --> B["PostgreSQL (Session Pooler / Local)"]
    A -->|"Auto-Fallback when DB empty/offline"| D["FastAPI Analytics Engine"]
    B --> C["SQL Cohort & Revenue Queries (CTEs, DATE_TRUNC, Indexes)"]
    C --> D["FastAPI Analytics Engine (Pandas, SciPy, Pydantic)"]
    D --> E["React + Plotly Modular Dashboard (INR)"]
```

## Business Problem & Sample Insights

SaaS teams often track top-line signups while missing **cohort retention drop-off**, **logo vs. revenue churn**, **refund leakage**, and **Net Dollar Retention (NDR)** pressure across billing frequencies. CohortLens turns raw subscription, account, churn-event, and support-ticket tables into actionable INR decisions:

* **Cohort Retention & Early Drop-Off:** Tracks active account persistence across tenure months (`Month +0` to `+3`) per signup cohort so onboarding or renewal friction stands out early.
* **Billing Cadence & Statistical Significance:** Evaluates retention differences between monthly and non-monthly billing using a two-proportion z-test (`scipy.stats`) and 95% confidence check (`p < 0.05`).
* **Churn Drivers & High-Risk Watchlist:** Aggregates `reason_code` and refund amounts in INR alongside account risk scores (`churn_flag`, `downgrade_flag`, and support `escalation_flag`) paired with concrete retention playbooks.
* **Interactive What-If Simulator:** Lets stakeholders adjust monthly growth, monthly churn, and INR price lift to compare a 12-month scenario curve against baseline MRR and M+12 INR delta.

## SQL & Query Performance Highlights

* **`sql/pg_schema_ravenstack.sql`:** Defines relational tables (`ravenstack_accounts`, `ravenstack_subscriptions`, `ravenstack_churn_events`, `ravenstack_feature_usage`, `ravenstack_support_tickets`) with foreign keys, typed numeric/date/boolean columns, and B-tree indexes on join/filter keys (`account_id`, `subscription_id`, `start_date`, `escalation_flag`) to speed up cohort grouping and account lookups.
* **`sql/cohort_retention.sql`:** Uses modular CTEs (`cohort_base`, `cohort_sizes`, `max_observed`, `sub_tenure`, `monthly_retention`), `DATE_TRUNC('month', ...)` to normalize signup cohorts, `COALESCE` for open-ended subscriptions, `generate_series(0, 3)` for uniform tenure buckets, and `NULLIF` division guards to prevent divide-by-zero errors while converting MRR to INR.

## Quick Start

### 1. Backend & Pytest Suite
```cmd
cd backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
python -m pytest -q
uvicorn app.main:app --reload --port 8000
```

### 2. Optional PostgreSQL Load
```cmd
set DATABASE_URL=postgresql://postgres:YOUR_PASSWORD@localhost:5432/cohortlens
python load_to_postgres.py
```

### 3. Frontend
```cmd
cd frontend
npm install
npm run dev
```
