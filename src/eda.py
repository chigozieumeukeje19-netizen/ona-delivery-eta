"""eda.py  Exploration charts saved in reports/eda/"""
from pathlib import Path
import pandas as pd
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from prepare import load_and_clean
from features import build_features

ROOT = Path(__file__).resolve().parent.parent
out = ROOT / "reports" / "eda"; out.mkdir(parents=True, exist_ok=True)
df = load_and_clean(); X = build_features(df); X["minutes"] = df["minutes"].values
G = "#7FB800"

def save(name, title, xl, yl):
    plt.title(title); plt.xlabel(xl); plt.ylabel(yl); plt.tight_layout(); plt.savefig(out / name, dpi=150); plt.close()

plt.figure(figsize=(7, 4)); plt.hist(X["minutes"], bins=60, color=G); save("1_trip_minutes.png", "Pickup to drop off time", "Minutes", "Orders")
plt.figure(figsize=(7, 4)); X.groupby(pd.cut(X["distance_km"], range(0, 32, 2)), observed=True)["minutes"].median().plot(marker="o", color=G)
save("2_minutes_by_distance.png", "Further trips take longer", "Distance (km)", "Median minutes")
plt.figure(figsize=(7, 4)); X.groupby(X["pickup_hour"].astype(int))["minutes"].median().loc[8:19].plot(marker="o", color=G)
save("3_minutes_by_hour.png", "Time of day", "Pickup hour", "Median minutes")
plt.figure(figsize=(7, 4)); X.groupby("weekday")["minutes"].median().plot.bar(color=G)
save("4_minutes_by_weekday.png", "Day of week (Monday = 1)", "Weekday", "Median minutes")
plt.figure(figsize=(7, 4)); X.groupby(pd.cut(X["temperature"], [10, 18, 21, 24, 27, 33]), observed=True)["minutes"].median().plot.bar(color=G)
save("5_minutes_by_temperature.png", "Temperature", "Degrees Celsius", "Median minutes")
plt.figure(figsize=(7, 4)); X.groupby(pd.qcut(X["rider_orders"], 5, duplicates="drop"), observed=True)["minutes"].median().plot.bar(color=G)
save("6_minutes_by_rider_experience.png", "Rider experience", "Orders delivered (quintiles)", "Median minutes")
print("Saved charts to", out)
