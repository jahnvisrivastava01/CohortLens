import sys
from pathlib import Path

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

import pandas as pd
import pytest

from app.analytics import (
    build_churn_drivers_and_watchlist,
    build_retention_from_ravenstack,
    compute_rfm_from_ravenstack,
    evaluate_upgrade_vs_churn_ab,
    forecast_mrr_ltv,
)
from app.validation import validate_uploaded_csv_df


def test_zero_retention_and_missing_dates():
    df = pd.DataFrame(
        [
            {
                "subscription_id": "S-1",
                "account_id": "A-1",
                "start_date": "2024-01-10",
                "end_date": "2024-01-15",
                "plan_tier": "Pro",
                "mrr_amount": 100.0,
                "is_trial": False,
                "churn_flag": True,
                "downgrade_flag": False,
                "billing_frequency": "monthly",
            },
            {
                "subscription_id": "S-2",
                "account_id": "A-2",
                "start_date": "not-a-date",
                "end_date": None,
                "plan_tier": "Growth",
                "mrr_amount": 50.0,
                "is_trial": False,
                "churn_flag": False,
                "downgrade_flag": False,
                "billing_frequency": "annual",
            },
        ]
    )
    res = build_retention_from_ravenstack(df, fx_rate=84.0)
    assert res["total_accounts"] == 1
    assert res["matrix"][0][0] == 100.0
    assert res["matrix"][0][1] == 0.0


def test_forecast_zero_churn_guard():
    fc = forecast_mrr_ltv(current_mrr_inr=100000.0, monthly_growth_rate=0.05, monthly_churn_rate=0.0, months=6)
    assert len(fc["projections"]) == 6
    assert fc["implied_ltv_pool_inr"] > 0


def test_rfm_and_ab_evaluation():
    df = pd.DataFrame(
        [
            {"subscription_id": "S-1", "account_id": "A-1", "start_date": "2024-05-01", "mrr_amount": 200, "churn_flag": False, "billing_frequency": "annual"},
            {"subscription_id": "S-2", "account_id": "A-2", "start_date": "2024-04-01", "mrr_amount": 100, "churn_flag": True, "billing_frequency": "monthly"},
            {"subscription_id": "S-3", "account_id": "A-3", "start_date": "2024-03-01", "mrr_amount": 50, "churn_flag": False, "billing_frequency": "annual"},
        ]
    )
    rfm = compute_rfm_from_ravenstack(df, fx_rate=84.0)
    assert len(rfm["segments"]) >= 1
    ab = evaluate_upgrade_vs_churn_ab(df)
    assert "p_value" in ab and 0.0 <= ab["p_value"] <= 1.0


def test_watchlist_includes_healthy_tier():
    subs = pd.DataFrame(
        [
            {"account_id": "A-1", "plan_tier": "Enterprise", "mrr_amount": 500, "churn_flag": True, "downgrade_flag": True},
            {"account_id": "A-2", "plan_tier": "Pro", "mrr_amount": 200, "churn_flag": False, "downgrade_flag": False},
        ]
    )
    accts = pd.DataFrame([{"account_id": "A-1", "account_name": "Alpha Corp"}, {"account_id": "A-2", "account_name": "Beta SaaS"}])
    out = build_churn_drivers_and_watchlist(subs, accounts_df=accts, fx_rate=84.0)
    tiers = {item["risk_tier"] for item in out["watchlist"]}
    assert "Healthy" in tiers
    assert any("Beta SaaS" in item["display_label"] for item in out["watchlist"])


def test_upload_validation_rejects_bad_csv():
    bad_df = pd.DataFrame([{"foo": 1, "bar": 2}])
    with pytest.raises(ValueError):
        validate_uploaded_csv_df(bad_df)
