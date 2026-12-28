#!/usr/bin/env python3
"""Open Food Facts' JSONL on stdin -> the same products with only the fields the app's filter reads (K-1581).

The nightly dump is 13 GB compressed because every product carries its pictures, ingredients and history. deploy/off_filter.py
reads a dozen fields of it. This keeps those, for every country, so the filter can be run again in minutes when it changes
(.github/workflows/food-quality.yml), and the energy in kJ, to see why a product was not taken. It decides nothing: which
products the app takes is the filter's alone.
"""
import json
import sys

FIELDS = ("code", "countries_tags", "product_name", "product_name_en", "product_name_tr", "brands", "serving_quantity", "serving_size")
NUTRIMENTS = ("energy-kcal_100g", "energy-kj_100g", "energy_100g", "proteins_100g", "carbohydrates_100g", "fat_100g")


def compact(product):
    kept = {field: product[field] for field in FIELDS if product.get(field) not in (None, "", [])}
    nutriments = product.get("nutriments") or {}
    kept["nutriments"] = {key: nutriments[key] for key in NUTRIMENTS if nutriments.get(key) is not None}
    return kept


def main():
    for line in sys.stdin:
        try:
            product = json.loads(line)
        except ValueError:
            continue
        if isinstance(product, dict) and product.get("code"):
            sys.stdout.write(json.dumps(compact(product), ensure_ascii=False, separators=(",", ":")) + "\n")


if __name__ == "__main__":
    main()
