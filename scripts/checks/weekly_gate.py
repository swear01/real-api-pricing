#!/usr/bin/env python3
"""Decide whether a weekly refresh may merge without the maintainer.

  weekly_gate.py files BASE_DIR HEAD_DIR   source changes, before any head code runs
  weekly_gate.py data  BASE_DIR HEAD_DIR   rebuilt data/adopted.csv and derived/points.json

Prints one line per reason that needs the maintainer. Exit status 0 means
nothing was found, 3 means the maintainer decides. Run the copy from main.
"""
from __future__ import annotations

import ast
import csv
import json
import re
import subprocess
import sys
from pathlib import Path

MAX_CHANGE = 0.15
# Models gone from a vendor's list are removed without asking. More rows than this at once
# looks like a page that failed to load.
MAX_REMOVED = 40
# Everything else, including workflows, this gate and the website, needs the maintainer.
LITERALS_ONLY = {"scripts/build_adopted.py", "scripts/compute.py"}
# Changes to these two data files are judged by the rows that they add, change or remove.
FREE = {"data/credit-plans.json", "data/removed-plan-models.json", "data/i18n/adopted.en.json", "DECISIONS.md", "SOURCES.md"}
FILE_LISTS = {"SCORE_FILES", "LIST_PRICE_FILES"}


class Shape(ast.NodeTransformer):
    """Code without literal values and archive lists, so only its structure remains."""

    def visit_Constant(self, node):
        number = isinstance(node.value, (int, float)) and not isinstance(node.value, bool)
        return ast.Constant(value="number" if number else type(node.value).__name__)

    def visit_Assign(self, node):
        if any(isinstance(t, ast.Name) and t.id in FILE_LISTS for t in node.targets):
            names = [e.value for e in getattr(node.value, "elts", []) if isinstance(e, ast.Constant)]
            if len(names) == len(getattr(node.value, "elts", [None])) and all(
                    isinstance(n, str) and "/" not in n and n.endswith(".json") for n in names):
                node.value = ast.Constant(value="files")
                return node
        return self.generic_visit(node)


def shape(path: Path) -> str:
    return ast.dump(Shape().visit(ast.parse(path.read_text(encoding="utf-8"))))


def only_date_moved(base: Path, head: Path) -> bool:
    old, new = (json.loads(p.read_text(encoding="utf-8")) for p in (base, head))
    date = new.get("updatedAt")
    return isinstance(date, str) and re.fullmatch(r"\d{4}-\d\d-\d\d", date) is not None and {**old, "updatedAt": date} == new


def check_files(base: Path, head: Path) -> list[str]:
    commit = subprocess.run(["git", "-C", str(base), "rev-parse", "HEAD"], capture_output=True, text=True, check=True).stdout.strip()
    out = subprocess.run(["git", "-C", str(head), "diff", "--no-renames", "--name-status", "-z", commit, "HEAD"],
                         capture_output=True, text=True, check=True).stdout.split("\0")
    reasons = []
    for status, path in zip(out[::2], out[1::2]):
        if (head / path).is_symlink():
            reasons.append(f"{path}: symbolic link")
        elif path.startswith("data/research/") and path.endswith(".json"):
            if status != "A":
                reasons.append(f"{path}: existing research archives are not edited automatically")
        elif path in LITERALS_ONLY:
            if status != "M" or shape(base / path) != shape(head / path):
                reasons.append(f"{path}: more than literal values changed")
        elif path == "data/conventions.json":
            if status != "M" or not only_date_moved(base / path, head / path):
                reasons.append(f"{path}: more than the snapshot date changed")
        elif path not in FREE or status != "M":
            reasons.append(f"{path}: outside the files that a weekly refresh may change")
    return reasons


def rows(root: Path) -> dict[tuple[str, str], dict]:
    with (root / "data/adopted.csv").open(encoding="utf-8-sig", newline="") as handle:
        return {(r["plan_id"], r["served_model"]): r for r in csv.DictReader(handle)}


def removals(root: Path) -> list[dict]:
    return json.loads((root / "data/removed-plan-models.json").read_text(encoding="utf-8"))["removed"]


def list_prices(root: Path) -> dict[str, object]:
    points = json.loads((root / "derived/points.json").read_text(encoding="utf-8"))["points"]
    return {p["model"]: p["list_price"] for p in points}


def check_data(base: Path, head: Path) -> list[str]:
    before, after = rows(base), rows(head)
    reasons = [f"new row: {' / '.join(k)}" for k in sorted(after.keys() - before.keys())]
    removed, plans_left = before.keys() - after.keys(), {plan for plan, _ in after}
    listed = {(plan, model) for entry in removals(head) for plan in entry["plans"] for model in entry["models"]}
    reasons += [f"removed row not in removed-plan-models.json: {' / '.join(k)}" for k in sorted(removed - listed)]
    reasons += [f"no models left: {plan}" for plan in sorted({plan for plan, model in removed & listed
                                                              if before[plan, model]["billing"] == "subscription"} - plans_left)]
    if len(removed & listed) > MAX_REMOVED:
        reasons.append(f"{len(removed & listed)} rows removed at once (limit {MAX_REMOVED})")
    for key in sorted(before.keys() & after.keys()):
        old, new, name = before[key], after[key], " / ".join(key)
        for field in ("billing", "price", "currency", "price_usd", "unmetered", "promo_until"):
            if old[field] != new[field]:
                reasons.append(f"{name}: {field} {old[field] or '-'} -> {new[field] or '-'}")
        if new["billing"] == "metered" and old["real_usd_per_mtok"] != new["real_usd_per_mtok"]:
            reasons.append(f"{name}: API price {old['real_usd_per_mtok']} -> {new['real_usd_per_mtok']} USD per million tokens")
            continue
        a, b = (float(r["monthly_yi"] or 0) for r in (old, new))
        c, d = (float(r["real_usd_per_mtok"] or 0) for r in (old, new))
        for label, x, y in (("allowance (100M tokens/month)", a, b), ("USD per million tokens", c, d)):
            if x != y and (not x or not y or abs(y / x - 1) > MAX_CHANGE):
                change = f" ({y / x - 1:+.0%})" if x else ""
                reasons.append(f"{name}: {label} {x:g} -> {y:g}{change}")
    old_prices, new_prices = list_prices(base), list_prices(head)
    reasons += [f"{model}: API list price changed" for model in sorted(old_prices.keys() & new_prices.keys())
                if old_prices[model] != new_prices[model]]
    return reasons


def main() -> int:
    if len(sys.argv) != 4 or sys.argv[1] not in ("files", "data"):
        sys.exit(__doc__)
    check = check_files if sys.argv[1] == "files" else check_data
    reasons = check(Path(sys.argv[2]), Path(sys.argv[3]))
    for reason in reasons:
        print(f"- {reason}")
    return 3 if reasons else 0


if __name__ == "__main__":
    sys.exit(main())
