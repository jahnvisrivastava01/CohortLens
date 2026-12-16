from typing import List
import pandas as pd
from pydantic import BaseModel, Field


class UploadValidationSummary(BaseModel):
    valid: bool
    rows: int = Field(ge=0)
    columns: List[str]
    detected_schema: str
    warnings: List[str] = Field(default_factory=list)


RAVENSTACK_SUBS_COLS = {"account_id", "start_date"}
SAMPLE_SUBS_COLS = {"cohort_month", "month_index"}


def validate_uploaded_csv_df(df: pd.DataFrame) -> UploadValidationSummary:
    if df is None or df.empty:
        raise ValueError("Uploaded CSV is empty and contains no rows.")

    cols = [str(c).strip() for c in df.columns]
    col_set = set(cols)
    warnings: List[str] = []

    if RAVENSTACK_SUBS_COLS.issubset(col_set):
        schema_type = "ravenstack_subscriptions"
        parsed_starts = pd.to_datetime(df["start_date"], errors="coerce")
        invalid_dates = int(parsed_starts.isna().sum())
        if invalid_dates == len(df):
            raise ValueError("All start_date values in the uploaded CSV are invalid or unparseable.")
        if invalid_dates > 0:
            warnings.append(f"{invalid_dates} row(s) had invalid start_date values and will be skipped.")
        if "mrr_amount" in col_set:
            nums = pd.to_numeric(df["mrr_amount"], errors="coerce")
            if int((nums < 0).sum()) > 0:
                warnings.append("Negative mrr_amount values detected; check refunds or credits.")
    elif SAMPLE_SUBS_COLS.issubset(col_set):
        schema_type = "sample_cohort_csv"
        if "mrr_usd" not in col_set and "mrr_inr" not in col_set:
            warnings.append("No mrr_usd or mrr_inr column found; MRR defaults to 0.")
    else:
        raise ValueError(
            "Unsupported CSV columns. Expected RavenStack columns (account_id, start_date) "
            "or sample cohort columns (cohort_month, month_index)."
        )

    return UploadValidationSummary(
        valid=True,
        rows=int(len(df)),
        columns=cols,
        detected_schema=schema_type,
        warnings=warnings,
    )
