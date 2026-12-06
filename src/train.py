"""train.py
Baselines, the tuned LightGBM model, and two range models (25th and 75th percentile).
Saves models/model.pkl, reports/metrics.json and charts in reports/
"""
import json, warnings
from pathlib import Path
import joblib
import numpy as np
import pandas as pd
import lightgbm as lgb
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from sklearn.linear_model import LinearRegression
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from split import load_split
from features import FEATURES

warnings.filterwarnings("ignore")
ROOT = Path(__file__).resolve().parent.parent
REP = ROOT / "reports"
Xtr, ytr, Xte, yte, _ = load_split()
print(f"Train {len(Xtr):,} orders (days 1 to 24), test {len(Xte):,} orders (days 25 to 31)")


def score(name, pred):
    return {"model": name, "MAE": round(mean_absolute_error(yte, pred), 2),
            "RMSE": round(float(np.sqrt(mean_squared_error(yte, pred))), 2), "R2": round(r2_score(yte, pred), 3)}


results = [score("Average trip time", np.full(len(yte), ytr.mean()))]
# Speed baseline: distance divided by the median speed seen in training
med_speed = np.median(Xtr["distance_km"] / (ytr / 60))
results.append(score("Distance at median speed", Xte["distance_km"] / med_speed * 60))
lin = LinearRegression().fit(Xtr, ytr)
results.append(score("Linear regression", lin.predict(Xte)))

best = json.load(open(ROOT / "models" / "best_params.json"))["params"]
model = lgb.LGBMRegressor(subsample_freq=1, random_state=7, verbose=-1, objective="l1", **best).fit(Xtr, ytr)
pred = model.predict(Xte)
results.append(score("LightGBM (tuned)", pred))

q = {k: v for k, v in best.items()}
low = lgb.LGBMRegressor(objective="quantile", alpha=0.25, subsample_freq=1, random_state=7, verbose=-1, **q).fit(Xtr, ytr)
high = lgb.LGBMRegressor(objective="quantile", alpha=0.75, subsample_freq=1, random_state=7, verbose=-1, **q).fit(Xtr, ytr)
lo, hi = np.minimum(low.predict(Xte), pred), np.maximum(high.predict(Xte), pred)
coverage = float(np.mean((yte >= lo) & (yte <= hi)))

for r in results:
    print(f"{r['model']:26s} MAE {r['MAE']:6.2f}  RMSE {r['RMSE']:6.2f}  R2 {r['R2']:.3f}")
print(f"Middle-half range holds the real time {coverage:.0%} of the time")

joblib.dump({"model": model, "low": low, "high": high, "features": FEATURES, "median_speed": med_speed}, ROOT / "models" / "model.pkl")
imp = model.booster_.feature_importance("gain")
json.dump({"train_rows": len(Xtr), "test_rows": len(Xte), "results": results, "range_coverage": round(coverage, 3),
           "median_speed_kmh": round(float(med_speed), 2), "params": best,
           "importance": dict(zip(FEATURES, (imp / imp.sum() * 100).round(1).tolist()))},
          open(REP / "metrics.json", "w"), indent=2)

GREEN = "#7FB800"
s = pd.Series(imp / imp.sum() * 100, index=FEATURES).sort_values()
plt.figure(figsize=(8, 5)); s.plot.barh(color=GREEN); plt.xlabel("Share of importance (%)")
plt.title("What drives Nairobi delivery time"); plt.tight_layout(); plt.savefig(REP / "feature_importance.png", dpi=150); plt.close()
plt.figure(figsize=(6, 6)); plt.scatter(yte, pred, s=4, alpha=0.2, color=GREEN); plt.plot([0, 100], [0, 100], "k--", lw=1)
plt.xlim(0, 100); plt.ylim(0, 100); plt.xlabel("Actual minutes"); plt.ylabel("Predicted minutes")
plt.title(f"Test week: actual vs predicted (MAE {results[-1]['MAE']} min)"); plt.tight_layout(); plt.savefig(REP / "actual_vs_predicted.png", dpi=150); plt.close()
plt.figure(figsize=(8, 4.5)); b = plt.bar([r["model"].replace(" (", "\n(") for r in results], [r["MAE"] for r in results], color=["#bbb"] * 3 + [GREEN])
plt.bar_label(b, fmt="%.2f"); plt.ylabel("MAE (minutes)"); plt.title("Model comparison on the test week")
plt.tight_layout(); plt.savefig(REP / "model_comparison.png", dpi=150); plt.close()
print("Saved models/model.pkl and reports/")
