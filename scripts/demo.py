"""Generate reproducible fictitious weekday data. Never write into a configured market root."""

from pathlib import Path
import shutil
import tempfile
import duckdb
import numpy as np
import polars as pl

ROOT = Path(__file__).resolve().parents[1]


def generate(dest: Path, n=200):
    if dest.exists():
        raise FileExistsError(f"Existing directory left untouched: {dest}")
    dest.mkdir(parents=True)
    rng = np.random.default_rng(20261216)
    days = np.arange("2006-01-01", "2026-11-26", dtype="datetime64[D]")
    days = days[np.is_busday(days)]
    m = len(days)
    close = 60 * np.exp(np.cumsum(rng.normal(0.00005, 0.015, (n, m)), axis=1))
    op = np.column_stack((np.full(n, 60.0), close[:, :-1])) * np.exp(
        rng.normal(0, 0.005, (n, m))
    )
    vol = rng.integers(500_000, 4_000_000, (n, m)).astype(float)
    quotes = pl.DataFrame(
        {
            "date": np.tile(days, n).astype("datetime64[us]"),
            "id": np.repeat(np.arange(n), m),
            "c": close.ravel(),
            "o": op.ravel(),
            "qty": vol.ravel(),
        }
    )
    parquet = dest / "daily_clean_all.parquet"
    with duckdb.connect(str(dest / "us_equity_clean.duckdb")) as db:
        db.register("quotes", quotes.to_arrow())
        db.sql(
            """
        CREATE TABLE synthetic_marker AS SELECT 'Fictitious weekday data only' AS note;
        CREATE TABLE daily_all AS
          SELECT date::DATE AS date, 'SIM'||id AS entity_id, 'SIM'||id AS ticker,
             o AS tr_o, c AS tr_c, greatest(o,c)*1.01 AS tr_h, least(o,c)*.99 AS tr_l,
             (o+c)/2 AS tr_vw, qty AS v, o AS raw_o, c AS raw_c,
             tr_h AS raw_h, tr_l AS raw_l, qty AS raw_v, tr_vw*qty AS dollar_vol,
             (qty/100)::BIGINT AS n, false AS otc, false AS is_zero_vol,
             false AS is_vwap_outlier, true AS is_clean FROM quotes;
        CREATE VIEW daily_clean AS SELECT * FROM daily_all WHERE is_clean;
        CREATE VIEW daily_pit_clean_panel AS SELECT * FROM daily_clean;
        CREATE TABLE trading_dates AS SELECT DISTINCT date FROM daily_clean ORDER BY date;
        CREATE TABLE entity_epochs AS SELECT 'SIM'||i AS entity_id, 'SIM'||i AS ticker,
            'Synthetic '||i AS name, ((10+i%10)*100)::VARCHAR AS sic_code,
            'SIM' AS primary_exchange, 'CS' AS type, true AS active,
            DATE '2099-12-31' AS epoch_end, NULL::VARCHAR AS delisted_utc
            FROM range(__N__) t(i);
        CREATE TABLE union_pit_intervals_clean AS
            SELECT entity_id, index_name, DATE '2006-01-01' AS start_date,
                   DATE '2099-12-31' AS end_date FROM entity_epochs
            CROSS JOIN (VALUES ('SP500'),('NDX100'),('R2000')) t(index_name)
            WHERE index_name='SP500' OR (hash(entity_id)%2=0)=(index_name='NDX100');
        CREATE TABLE macro_treasury_yields_clean AS SELECT date, 2.0::DOUBLE AS yield_3_month,
            2.5::DOUBLE AS yield_2_year, 3+sin(epoch(date)/1e7) AS yield_10_year FROM trading_dates;
        CREATE TABLE index_vix_daily AS SELECT date, 19+8*sin(epoch(date)/1e6) AS vix_c,
            21+4*sin(epoch(date)/1e6) AS vix3m_c, vix3m_c/vix_c-1 AS vix_term_slope_3m,
            vix_c*4 AS vvix_c, 100+vix_c AS skew_c FROM trading_dates;
        CREATE TABLE macro_inflation_clean AS SELECT date AS cpi_available_date,
            date AS pce_available_date, 2+sin(epoch(date)/1e7) AS cpi_year_over_year,
            2+cos(epoch(date)/1e7) AS pce_core FROM trading_dates;
        CREATE VIEW short_volume_clean AS SELECT entity_id,date,(n%70)*.01 AS short_volume_ratio,
            v*short_volume_ratio AS short_volume FROM daily_clean;
        CREATE TABLE short_interest_clean AS SELECT entity_id,date AS settlement_date,
            date+8 AS available_date,n*50 AS short_interest,n*50/v AS days_to_cover
            FROM daily_clean WHERE day(date) IN (5,19);
        CREATE TABLE financials_v2_qa_legacy_clean AS SELECT entity_id,date AS pit_available_date,
            dollar_vol AS revenues, revenues*.1 AS netIncome, revenues*.08 AS freeCashFlow,
            revenues*2 AS assets, revenues*.8 AS shareholdersEquity, v*tr_c AS marketCapitalization,
            assets+revenues AS enterpriseValue, tr_c/1000 AS roe_quarterly_calc,
            tr_o/1000 AS roa_quarterly_calc, n/1e5 AS grossMargin, tr_c/20 AS priceToBookValue
            FROM daily_clean WHERE month(date) IN (2,5,8,11) AND day(date) BETWEEN 1 AND 7 AND weekday(date)=1;
        CREATE VIEW ticker_snapshot_latest AS SELECT ticker FROM entity_epochs;
        CREATE VIEW float_shares_snapshot AS SELECT entity_id FROM entity_epochs;
        """.replace("__N__", str(int(n)))
        )
        db.execute("COPY daily_all TO ? (FORMAT PARQUET)", [str(parquet)])


if __name__ == "__main__":
    target = ROOT / "var/US_Equity/clean"
    if not target.exists():
        target.parent.mkdir(parents=True, exist_ok=True)
        with tempfile.TemporaryDirectory(dir=target.parent) as stage:
            generate(Path(stage) / "clean")
            (Path(stage) / "clean").rename(target)
    with duckdb.connect(str(target / "us_equity_clean.duckdb"), read_only=True) as con:
        print(con.sql("SELECT note FROM synthetic_marker").fetchall()[0][0])
    example = ROOT / "projects/demo.afproj.json"
    example.parent.mkdir(exist_ok=True)
    if not example.exists():
        shutil.copyfile(ROOT / "examples" / example.name, example)
    print("Synthetic fixture ready:", target)
