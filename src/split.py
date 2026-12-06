"""split.py
The data covers one month. Days 1 to 24 train the model; days 25 to 31,
the last week, test it, so it is always judged on days it has not seen.
"""
from prepare import load_and_clean
from features import build_features, TARGET

TEST_FROM_DAY = 25


def load_split():
    df = load_and_clean()
    X, y = build_features(df), df[TARGET].values
    is_test = (df["Pickup - Day of Month"] >= TEST_FROM_DAY).values
    return X[~is_test], y[~is_test], X[is_test], y[is_test], df
