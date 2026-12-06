"""prepare.py
Joins Sendy's Train.csv with Riders.csv and removes impossible trips.
Output: data/clean.csv
"""
from pathlib import Path
import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"

MAX_SPEED_KMH = 60      # faster than this on a Nairobi motorbike is a logging error
MIN_MINUTES = 1         # trips logged as under a minute were marked delivered by mistake


def load_and_clean():
    orders = pd.read_csv(DATA / "Train.csv")
    riders = pd.read_csv(DATA / "Riders.csv")
    df = orders.merge(riders, on="Rider Id", how="left")

    df["minutes"] = df["Time from Pickup to Arrival"] / 60
    speed = df["Distance (KM)"] / (df["minutes"] / 60)
    before = len(df)
    df = df[(df["minutes"] >= MIN_MINUTES) & (speed <= MAX_SPEED_KMH)].copy()

    # Temperature is missing for about 1 in 5 orders: fill with the median
    df["Temperature"] = df["Temperature"].fillna(df["Temperature"].median())
    print(f"Kept {len(df):,} of {before:,} orders ({before - len(df):,} impossible trips removed)")
    return df


if __name__ == "__main__":
    clean = load_and_clean()
    clean.to_csv(DATA / "clean.csv", index=False)
    print("Saved data/clean.csv")
