"""features.py
Model inputs, all known at the moment the rider picks up the package.
"""
import pandas as pd

FEATURES = ["distance_km", "pickup_hour", "weekday", "temperature",
            "rider_orders", "rider_days", "rider_rating", "rider_ratings"]
TARGET = "minutes"


def build_features(df: pd.DataFrame) -> pd.DataFrame:
    t = pd.to_datetime(df["Pickup - Time"], format="%I:%M:%S %p")
    return pd.DataFrame({
        "distance_km": df["Distance (KM)"].astype(float),
        "pickup_hour": t.dt.hour + t.dt.minute / 60,
        "weekday": df["Pickup - Weekday (Mo = 1)"].astype(float),   # Monday = 1
        "temperature": df["Temperature"].astype(float),
        "rider_orders": df["No_Of_Orders"].astype(float),
        "rider_days": df["Age"].astype(float),                      # days since the rider's first delivery
        "rider_rating": df["Average_Rating"].astype(float),
        "rider_ratings": df["No_of_Ratings"].astype(float),
    })[FEATURES]
