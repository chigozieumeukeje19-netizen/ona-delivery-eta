"""export_model.py
Turns the three LightGBM models into compact JSON for the website,
plus meta.json (metrics, importance, input ranges). Also writes test cases
so web/model/predict.js can be checked against Python.
"""
import json, sys
from pathlib import Path
import joblib
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "src"))
from split import load_split  # noqa: E402


def flatten(tree):
    nodes = []
    def walk(n):
        i = len(nodes); nodes.append(None)
        if "leaf_value" in n:
            nodes[i] = round(n["leaf_value"], 6); return i
        assert n["decision_type"] == "<=", "only numeric splits expected"
        l, r = walk(n["left_child"]), walk(n["right_child"])
        nodes[i] = [n["split_feature"], n["threshold"], l, r]
        return i
    walk(tree["tree_structure"]); return nodes


b = joblib.load(ROOT / "models" / "model.pkl")
exp = lambda m: [flatten(t) for t in m.booster_.dump_model()["tree_info"]]
out = {"features": b["features"], "estimate": exp(b["model"]), "low": exp(b["low"]), "high": exp(b["high"])}
(ROOT / "web" / "model").mkdir(parents=True, exist_ok=True)
(ROOT / "web" / "model" / "model.json").write_text(json.dumps(out, separators=(",", ":")))

metrics = json.load(open(ROOT / "reports" / "metrics.json"))
meta = {"metrics": metrics, "road_factor": 1.47}   # median road distance / straight line distance in the Sendy data
(ROOT / "web" / "model" / "meta.json").write_text(json.dumps(meta, indent=1))

_, _, Xte, _, _ = load_split()
s = Xte.sample(500, random_state=1)
json.dump({"rows": s.values.tolist(), "estimate": b["model"].predict(s).tolist(),
           "low": b["low"].predict(s).tolist(), "high": b["high"].predict(s).tolist()},
          open(ROOT / "scripts" / "test_cases.json", "w"))
print("model.json", round((ROOT / "web/model/model.json").stat().st_size / 1e6, 2), "MB")
