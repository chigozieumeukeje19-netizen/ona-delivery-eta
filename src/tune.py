"""tune.py
Random search over LightGBM settings. Days 19 to 24 act as validation,
so the test week stays untouched. Writes models/best_params.json
"""
import json, random, warnings
from pathlib import Path
import lightgbm as lgb
from sklearn.metrics import mean_absolute_error
from split import load_split

warnings.filterwarnings("ignore")
ROOT = Path(__file__).resolve().parent.parent
Xtr, ytr, _, _, df = load_split()
day = df.loc[df["Pickup - Day of Month"] < 25, "Pickup - Day of Month"].values
fit, val = day < 19, day >= 19

space = {"num_leaves": [7, 15, 31, 63], "learning_rate": [0.01, 0.02, 0.03, 0.05],
         "min_child_samples": [20, 40, 80, 160], "subsample": [0.7, 0.8, 0.9, 1.0],
         "colsample_bytree": [0.6, 0.8, 1.0], "reg_lambda": [0.0, 1.0, 5.0, 10.0]}
random.seed(7)
best = None
for i in range(30):
    p = {k: random.choice(v) for k, v in space.items()}
    m = lgb.LGBMRegressor(n_estimators=4000, subsample_freq=1, random_state=7, verbose=-1, objective="l1", **p)
    m.fit(Xtr[fit], ytr[fit], eval_set=[(Xtr[val], ytr[val])], eval_metric="l1",
          callbacks=[lgb.early_stopping(150, verbose=False)])
    mae = mean_absolute_error(ytr[val], m.predict(Xtr[val]))
    p["n_estimators"] = int(m.best_iteration_)
    print(f"trial {i + 1:2d}  validation MAE {mae:.2f} min")
    if best is None or mae < best[0]:
        best = (mae, p)
print(f"Best validation MAE: {best[0]:.2f} min")
json.dump({"val_mae": round(best[0], 3), "params": best[1]}, open(ROOT / "models" / "best_params.json", "w"), indent=2)
