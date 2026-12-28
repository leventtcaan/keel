#!/usr/bin/env python3
"""Open Food Facts' JSONL on stdin -> the same products with only the fields the app's filter reads (K-1581).

The nightly dump is 13 GB compressed because every product carries its pictures, ingredients and history. deploy/off_filter.py
reads a dozen fields of it. This keeps those, for every country, so the filter can be run again in minutes when it changes
(.github/workflows/food-quality.yml), and the energy in kJ, to see why a product was not taken. A field the filter
starts to read must be kept here too (tools/test_deploy.py compares the two). It decides nothing: which
products the app takes is the filter's alone.
"""
import json
import sys

FIELDS = ("code", "countries_tags", "product_name", "product_name_en", "product_name_tr", "brands", "serving_quantity", "serving_size")
NUTRIMENTS = ("energy-kcal_100g", "energy-kj_100g", "energy_100g", "proteins_100g", "carbohydrates_100g", "fat_100g")
MOVED = ("energy-kcal", "energy-kj", "proteins", "carbohydrates", "fat")


def compact(product):
    kept = {field: product[field] for field in FIELDS if product.get(field) not in (None, "", [])}
    nutriments = product.get("nutriments") or {}
    kept["nutriments"] = {key: nutriments[key] for key in NUTRIMENTS if nutriments.get(key) is not None}
    label = (product.get("nutrition") or {}).get("aggregated_set") or {}
    if label:
        given = label.get("nutrients") or {}
        kept["nutrition"] = {"aggregated_set": {
            "per": label.get("per"), "preparation": label.get("preparation"),
            "nutrients": {key: {k: given[key].get(k) for k in ("value", "unit", "source")} for key in MOVED if given.get(key)}}}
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
