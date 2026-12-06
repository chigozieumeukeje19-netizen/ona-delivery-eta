# Ona: Nairobi Delivery Time Estimator

Predicts how many minutes a motorbike delivery in Nairobi takes **from pickup to drop off**, with a LightGBM model
trained on real Sendy orders from Zindi's Sendy Logistics Challenge.

**Live site:** https://chigozieumeukeje19-netizen.github.io/ona-delivery-eta/
**Notebook:** `notebooks/Ona_Nairobi_Delivery_Time.ipynb` (Google Colab, pandas)

## Results on the test week (days 25 to 31, never seen in training)

| Model | MAE (minutes) | R² |
|---|---|---|
| Guess the average trip time | 11.78 | -0.001 |
| Distance at median speed | 9.35 | 0.22 |
| Linear regression | 8.69 | 0.364 |
| **LightGBM (tuned)** | **7.83** | **0.362** |

Distance carries about two thirds of the model's weight, followed by rider experience, time of day and temperature.
The "likely window" on the site comes from two extra quantile models (25th and 75th percentile); on the test week
48% of real trips fell inside it.

## Data

Download from Zindi (free account): https://zindi.world/competitions/sendy-logistics-challenge/data
Put `Train.csv` and `Riders.csv` in `data/`. They are not committed here because the data belongs to the competition.

* 21,201 orders joined with 960 rider profiles (orders delivered, days on Sendy, average rating, number of ratings)
* 1,089 impossible trips removed: under 1 minute, or faster than 60 km/h
* Rain was missing for 97% of orders and customer type had almost no effect, so both were left out

## Run it

```bash
pip install -r requirements.txt
cd src
python prepare.py   # join and clean
python eda.py       # exploration charts
python tune.py      # random search, validated on days 19 to 24
python train.py     # baselines, final model, charts
cd .. && python scripts/export_model.py   # trees to JSON for the website
```

Preview the site: `cd web && python -m http.server 8000`, then open http://localhost:8000.

## How the website works

The trees are exported to JSON and evaluated in `web/model/predict.js`, which matches Python to within 0.0001 minutes,
so the site needs no server and is hosted on GitHub Pages. Map distance is a straight line scaled by 1.47, the median
ratio of road distance to straight line distance in the Sendy data.

## Limits

Riders log pickup and drop off by tapping in the app, so times are noisy and the model explains only about a third of the
variation. The data covers bikes in Nairobi only, and weather was measured every three hours.
