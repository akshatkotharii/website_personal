"""Fit and evaluate original models using locally supplied Lincoln Market supplements.

Run: python scripts/lincoln_forecast.py part-a.xlsx part-b.xlsx blog/data/lincoln-forecast.json
Dependencies: numpy, openpyxl. Input workbooks stay local. Output contains model
summaries and per-week errors, without reproducing workbook records or exhibits.
"""
import argparse
import json
from collections import defaultdict
from pathlib import Path

import numpy as np
from openpyxl import load_workbook

MODELS = {
    "mean": "Product average",
    "linear": "Price and temperature",
    "seasonal": "Price, temperature and last year",
}


def load_data(path):
    workbook = load_workbook(path, read_only=True, data_only=True)
    try:
        iterator = workbook["data"].values
        columns = next(iterator)
        return [dict(zip(columns, row)) for row in iterator if isinstance(row[0], int)]
    finally:
        workbook.close()


def run(history, future):
    by_product = defaultdict(dict)
    for row in history:
        weeks = by_product[row["Product"]]
        week = row["Week"]
        if week in weeks:
            raise ValueError(f"Duplicate product-week: {row['Product']}, {week}")
        weeks[week] = row
    future_by_product = {row["Product"]: row for row in future}
    if (len(by_product) != 15 or len(future) != 15 or
            future_by_product.keys() != by_product.keys() or
            any(row["Week"] != 158 for row in future)):
        raise ValueError("Expected a Week 158 row for each of the 15 products.")

    errors = {key: [[] for _ in range(20)] for key in MODELS}
    forecasts = {key: [] for key in MODELS}
    for product, product_history in sorted(by_product.items()):
        if set(product_history) != set(range(1, 157)):
            raise ValueError(f"Missing or unexpected week for {product}.")
        inputs = {**product_history, 158: future_by_product[product]}

        def features(week, model):
            row = inputs[week]
            values = [1, row["Price"], row["Average Temperature (oF)"]]
            if model == "seasonal":
                values.append(product_history[week - 52]["Units Sold"])
            return values

        def predict(cutoff, target_weeks, model):
            if model == "mean":
                average = np.mean([product_history[w]["Units Sold"] for w in range(1, cutoff + 1)])
                return [float(average)] * len(target_weeks)
            start = 53 if model == "seasonal" else 1
            train_weeks = range(start, cutoff + 1)
            design = np.array([features(week, model) for week in train_weeks])
            target = np.array([product_history[week]["Units Sold"] for week in train_weeks])
            coefficients, _, rank, _ = np.linalg.lstsq(design, target, rcond=None)
            if rank != design.shape[1]:
                raise ValueError(f"Rank deficient design for {product} ({model}).")
            return np.maximum(0, np.array([features(week, model) for week in target_weeks]) @ coefficients)

        for model in MODELS:
            holdout = range(137, 157)
            for week, prediction in zip(holdout, predict(136, holdout, model)):
                errors[model][week - 137].append(abs(prediction - product_history[week]["Units Sold"]))
            forecasts[model].append((inputs[158]["Subcategory"], float(predict(156, [158], model)[0])))

    payload = {"holdoutWeeks": list(range(137, 157)), "forecastWeek": 158, "models": {}}
    for model, title in MODELS.items():
        payload["models"][model] = {
            "label": title,
            "mae": round(float(np.mean(errors[model])), 2),
            "weeklyMae": [round(float(np.mean(week)), 2) for week in errors[model]],
            "forecast": round(sum(value for _, value in forecasts[model])),
            "sports": round(sum(value for group, value in forecasts[model] if group == "SPORT")),
        }
    return payload


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("history", type=Path)
    parser.add_argument("future", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    results = run(load_data(args.history), load_data(args.future))
    args.output.write_text(json.dumps(results, indent=2, allow_nan=False) + "\n")
