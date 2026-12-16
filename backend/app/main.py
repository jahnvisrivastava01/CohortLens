import io
import os
from pathlib import Path
import pandas as pd
from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import PlainTextResponse

from .validation import validate_uploaded_csv_df
from .analytics import (
    build_churn_drivers_and_watchlist,
    build_retention_from_ravenstack,
    build_retention_matrix,
    compute_rfm_from_ravenstack,
    compute_rfm_segments,
    evaluate_ab_pricing,
    evaluate_upgrade_vs_churn_ab,
    forecast_mrr_ltv,
    get_dataset_meta,
)

app = FastAPI(title="CohortLens Analytics API", version="1.5.1")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

BACKEND_DIR = Path(__file__).resolve().parents[1]
CANDIDATE_DATA_DIRS = [
    BACKEND_DIR.parent / "sample_data",
    BACKEND_DIR.parent.parent / "sample_data",
]


def resolve_data_dir() -> Path:
    for d in CANDIDATE_DATA_DIRS:
        if (d / "churn_data").exists() or (d / "subscriptions_sample.csv").exists():
            return d
    return CANDIDATE_DATA_DIRS[0]


BASE_DATA_DIR = resolve_data_dir()
CHURN_DATA_DIR = BASE_DATA_DIR / "churn_data"
FALLBACK_CSV = BASE_DATA_DIR / "subscriptions_sample.csv"

SAMPLE_CSV_TEXT = """customer_id,cohort_month,month_index,plan_tier,active_users,cohort_size,mrr_usd,ab_variant,ab_converted,ab_total,recency_days,frequency_orders,monetary_usd
CUST-1001,2026-07-01,0,Pro,120,120,11880,Control,42,400,6,8,1920
CUST-1002,2026-07-01,1,Pro,102,120,10098,Control,42,400,12,7,1680
CUST-1003,2026-07-01,2,Pro,89,120,8811,Treatment,58,400,4,10,2540
CUST-1004,2026-08-01,0,Growth,150,150,7350,Control,39,380,19,5,1150
CUST-1005,2026-08-01,1,Growth,124,150,6076,Treatment,54,380,8,9,2180
CUST-1006,2026-09-01,0,Enterprise,45,45,13455,Control,18,160,3,12,5400
CUST-1007,2026-09-01,1,Enterprise,41,45,12259,Treatment,27,160,2,14,7650
CUST-1008,2026-10-01,0,Pro,180,180,17820,Control,46,420,28,4,890
CUST-1009,2026-11-01,0,Growth,210,210,10290,Treatment,63,410,5,8,1990
CUST-1010,2026-12-01,0,Pro,240,240,23760,Treatment,71,450,2,11,2840"""


def ensure_sample_csv():
    if not FALLBACK_CSV.exists():
        FALLBACK_CSV.parent.mkdir(parents=True, exist_ok=True)
        FALLBACK_CSV.write_text(SAMPLE_CSV_TEXT + "\n", encoding="utf-8")


ACTIVE_UPLOAD_DF = None
LAST_PG_ERROR = None


def load_from_postgres():
    global LAST_PG_ERROR
    db_url = os.getenv("DATABASE_URL")
    if not db_url:
        LAST_PG_ERROR = "DATABASE_URL not set"
        return None
    try:
        from sqlalchemy import create_engine
        engine = create_engine(db_url)
        subs_df = pd.read_sql("SELECT * FROM ravenstack_subscriptions", engine)
        if subs_df.empty:
            LAST_PG_ERROR = "ravenstack_subscriptions table is empty"
            return None
        LAST_PG_ERROR = None
        return subs_df
    except Exception as exc:
        LAST_PG_ERROR = str(exc)
        return None


def load_ravenstack_bundle():
    data_dir = resolve_data_dir()
    churn_dir = data_dir / "churn_data"
    pg_subs = load_from_postgres()
    subs_path = churn_dir / "ravenstack_subscriptions.csv"
    accts_path = churn_dir / "ravenstack_accounts.csv"
    usage_path = churn_dir / "ravenstack_feature_usage.csv"
    churn_path = churn_dir / "ravenstack_churn_events.csv"
    tickets_path = churn_dir / "ravenstack_support_tickets.csv"

    subs_df = pg_subs if pg_subs is not None else (pd.read_csv(subs_path) if subs_path.exists() else None)
    accts_df = pd.read_csv(accts_path) if accts_path.exists() else None
    usage_df = pd.read_csv(usage_path) if usage_path.exists() else None
    churn_df = pd.read_csv(churn_path) if churn_path.exists() else None
    tickets_df = pd.read_csv(tickets_path) if tickets_path.exists() else None
    return subs_df, accts_df, usage_df, churn_df, tickets_df, (pg_subs is not None)


@app.get("/api/health")
def health():
    pg_active = load_from_postgres() is not None
    data_dir = resolve_data_dir()
    has_ravenstack = (data_dir / "churn_data" / "ravenstack_subscriptions.csv").exists()
    return {
        "status": "ok",
        "service": "CohortLens",
        "currency": "INR",
        "storage": "postgresql_pooler" if pg_active else ("csv_ravenstack" if has_ravenstack else "csv_sample"),
        "data_dir": str(data_dir),
        "pg_error": LAST_PG_ERROR,
    }


@app.get("/api/overview")
def overview(fx_rate: float = 84.0):
    if ACTIVE_UPLOAD_DF is not None:
        df = ACTIVE_UPLOAD_DF.copy()
        source_label = "Uploaded CSV"
        retention = build_retention_matrix(df, fx_rate=fx_rate)
        rfm = compute_rfm_segments(df, fx_rate=fx_rate)
        mrr_forecast = forecast_mrr_ltv(current_mrr_inr=retention["total_mrr_inr"])
        ab_test = evaluate_ab_pricing(
            ctrl_conv=int(df[df["ab_variant"] == "Control"]["ab_converted"].sum()),
            ctrl_n=int(df[df["ab_variant"] == "Control"]["ab_total"].sum()),
            treat_conv=int(df[df["ab_variant"] == "Treatment"]["ab_converted"].sum()),
            treat_n=int(df[df["ab_variant"] == "Treatment"]["ab_total"].sum()),
        )
        drivers = build_churn_drivers_and_watchlist(df, fx_rate=fx_rate)
        return {
            "currency": "INR",
            "fx_rate": fx_rate,
            "meta": get_dataset_meta(df, source_label),
            "retention": retention,
            "rfm": rfm,
            "forecast": mrr_forecast,
            "ab_pricing": ab_test,
            "drivers": drivers,
        }

    subs_df, accts_df, usage_df, churn_df, tickets_df, from_pg = load_ravenstack_bundle()
    if subs_df is not None:
        source_label = "PostgreSQL Session Pooler" if from_pg else "Kaggle Historical CSV (RavenStack)"
        retention = build_retention_from_ravenstack(subs_df, accts_df, fx_rate=fx_rate)
        rfm = compute_rfm_from_ravenstack(subs_df, usage_df, fx_rate=fx_rate)
        mrr_forecast = forecast_mrr_ltv(current_mrr_inr=retention["total_mrr_inr"])
        ab_test = evaluate_upgrade_vs_churn_ab(subs_df)
        drivers = build_churn_drivers_and_watchlist(subs_df, churn_df, tickets_df, fx_rate=fx_rate, accounts_df=accts_df)
        return {
            "currency": "INR",
            "fx_rate": fx_rate,
            "meta": get_dataset_meta(subs_df, source_label),
            "retention": retention,
            "rfm": rfm,
            "forecast": mrr_forecast,
            "ab_pricing": ab_test,
            "drivers": drivers,
        }

    ensure_sample_csv()
    df = pd.read_csv(FALLBACK_CSV)
    source_label = "Sample Benchmark CSV"
    retention = build_retention_matrix(df, fx_rate=fx_rate)
    rfm = compute_rfm_segments(df, fx_rate=fx_rate)
    mrr_forecast = forecast_mrr_ltv(current_mrr_inr=retention["total_mrr_inr"])
    ab_test = evaluate_ab_pricing(
        ctrl_conv=int(df[df["ab_variant"] == "Control"]["ab_converted"].sum()),
        ctrl_n=int(df[df["ab_variant"] == "Control"]["ab_total"].sum()),
        treat_conv=int(df[df["ab_variant"] == "Treatment"]["ab_converted"].sum()),
        treat_n=int(df[df["ab_variant"] == "Treatment"]["ab_total"].sum()),
    )
    drivers = build_churn_drivers_and_watchlist(df, fx_rate=fx_rate)
    return {
        "currency": "INR",
        "fx_rate": fx_rate,
        "meta": get_dataset_meta(df, source_label),
        "retention": retention,
        "rfm": rfm,
        "forecast": mrr_forecast,
        "ab_pricing": ab_test,
        "drivers": drivers,
    }


@app.post("/api/upload-csv")
async def upload_csv(file: UploadFile = File(...)):
    global ACTIVE_UPLOAD_DF
    if not file.filename or not file.filename.lower().endswith(".csv"):
        raise HTTPException(status_code=400, detail="Only .csv files are accepted.")
    content = await file.read()
    if not content.strip():
        raise HTTPException(status_code=400, detail="Uploaded CSV file is empty.")
    try:
        parsed_df = pd.read_csv(io.BytesIO(content))
        summary = validate_uploaded_csv_df(parsed_df)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"CSV validation failed: {exc}") from exc

    ACTIVE_UPLOAD_DF = parsed_df
    return {
        "status": "loaded",
        "rows": summary.rows,
        "filename": file.filename,
        "schema": summary.detected_schema,
        "warnings": summary.warnings,
    }


@app.get("/api/export/csv", response_class=PlainTextResponse)
def export_csv():
    pg_subs = load_from_postgres()
    data_dir = resolve_data_dir()
    churn_path = data_dir / "churn_data" / "ravenstack_subscriptions.csv"
    if ACTIVE_UPLOAD_DF is not None:
        csv_text = ACTIVE_UPLOAD_DF.to_csv(index=False)
    elif pg_subs is not None:
        csv_text = pg_subs.to_csv(index=False)
    elif churn_path.exists():
        csv_text = churn_path.read_text(encoding="utf-8")
    else:
        ensure_sample_csv()
        csv_text = FALLBACK_CSV.read_text(encoding="utf-8")
    return PlainTextResponse(
        content=csv_text,
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=cohortlens_inr_report.csv"},
    )
