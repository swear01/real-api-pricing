#!/usr/bin/env python3
"""Take the new removals out of a weekly refresh so that they can merge on their own.

  split_removals.py WEEKLY_JSON

WEEKLY_JSON is data/removed-plan-models.json from the weekly pull request. Its new
entries are added to this checkout's file. Prints a Markdown list of them, or
nothing when there are none. Used by .github/workflows/weekly-gate.yml.
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

TARGET = Path(__file__).resolve().parents[1] / "data/removed-plan-models.json"


def pairs(entry: dict) -> set[tuple[str, str]]:
    return {(plan, model) for plan in entry["plans"] for model in entry["models"]}


def check(entry: dict) -> None:
    """The file comes from a pull request, so accept only the expected shape."""
    patterns = {"checked": r"\d{4}-\d\d-\d\d", "source": r"https://[^\s<>()\[\]]+", "reason": r"[^\r\n]{1,500}"}
    lists = {"plans": r"[a-z0-9_]+", "models": r"[a-z0-9.-]+"}
    good = isinstance(entry, dict) and entry.keys() == patterns.keys() | lists.keys() \
        and all(isinstance(entry[k], str) and re.fullmatch(p, entry[k]) for k, p in patterns.items()) \
        and all(isinstance(entry[k], list) and entry[k]
                and all(isinstance(v, str) and re.fullmatch(p, v) for v in entry[k]) for k, p in lists.items())
    if not good:
        raise ValueError(f"unexpected entry: {entry!r}")


def split(current: str, weekly: str) -> tuple[str, list[dict]]:
    """Return the new file text and the entries that it adds to the current one."""
    old, new = json.loads(current), json.loads(weekly)
    for entry in new["removed"]:
        check(entry)
    known = set().union(*map(pairs, old["removed"]))
    added = [entry for entry in new["removed"] if pairs(entry) - known]
    if not added:
        return current, []
    # The weekly text itself, when it keeps every current entry, so that both pull requests make the same edit.
    if new["_doc"] == old["_doc"] and known <= set().union(*map(pairs, new["removed"])):
        return weekly, added
    old["removed"] += added
    return json.dumps(old, ensure_ascii=False, indent=2) + "\n", added


def main() -> None:
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    text, added = split(TARGET.read_text(encoding="utf-8"), Path(sys.argv[1]).read_text(encoding="utf-8"))
    TARGET.write_text(text, encoding="utf-8")
    for entry in added:
        print(f"- {', '.join(entry['models'])}: {', '.join(entry['plans'])} ([source]({entry['source']}), checked {entry['checked']})")


if __name__ == "__main__":
    main()
