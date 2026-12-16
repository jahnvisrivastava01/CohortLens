import os
from pathlib import Path
import pandas as pd
from sqlalchemy import create_engine, text


def main():
    db_url = os.getenv("DATABASE_URL")
    if not db_url:
        raise RuntimeError("Set DATABASE_URL first, e.g. postgresql://postgres:password@localhost:5432/cohortlens")

    base_dir = Path(__file__).resolve().parents[1]
    schema_sql = (base_dir / "sql" / "pg_schema_ravenstack.sql").read_text(encoding="utf-8")
    churn_dir = base_dir / "sample_data" / "churn_data"

    engine = create_engine(db_url)

    drop_order = [
        "ravenstack_feature_usage",
        "ravenstack_support_tickets",
        "ravenstack_churn_events",
        "ravenstack_subscriptions",
        "ravenstack_accounts",
    ]
    with engine.begin() as conn:
        for tbl in drop_order:
            conn.execute(text(f"DROP TABLE IF EXISTS {tbl} CASCADE;"))
        for stmt in [s.strip() for s in schema_sql.split(";") if s.strip()]:
            conn.execute(text(stmt))

    table_files = [
        ("ravenstack_accounts", churn_dir / "ravenstack_accounts.csv"),
        ("ravenstack_subscriptions", churn_dir / "ravenstack_subscriptions.csv"),
        ("ravenstack_churn_events", churn_dir / "ravenstack_churn_events.csv"),
        ("ravenstack_feature_usage", churn_dir / "ravenstack_feature_usage.csv"),
        ("ravenstack_support_tickets", churn_dir / "ravenstack_support_tickets.csv"),
    ]

    for table_name, csv_path in table_files:
        if csv_path.exists():
            df = pd.read_csv(csv_path)
            df.to_sql(table_name, engine, if_exists="append", index=False, method="multi", chunksize=500)
            print(f"Loaded {len(df)} rows into {table_name}")
        else:
            print(f"Skipped missing file: {csv_path}")


if __name__ == "__main__":
    main()
