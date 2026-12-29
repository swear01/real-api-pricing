#!/usr/bin/env python3
"""Check that removals are taken out of a weekly refresh correctly (scripts/split_removals.py)."""
from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts"))
from split_removals import TARGET, check, split

current = TARGET.read_text(encoding="utf-8")
data = json.loads(current)
for entry in data["removed"]:
    check(entry)
new = {"plans": ["example_plan"], "models": ["example-1.0"], "checked": "2026-12-29", "source": "https://example.com/models", "reason": "Gone"}


def text(entries: list[dict]) -> str:
    return json.dumps({"_doc": data["_doc"], "removed": entries}, ensure_ascii=False)


assert split(current, current, current) == (current, [])
weekly = text(data["removed"] + [new])
assert split(current, current, weekly) == (weekly, [new])
# A weekly branch that is behind main must not undo what main already removed.
merged, added = split(current, text([]), text([new]))
assert added == [new] and json.loads(merged)["removed"] == data["removed"] + [new]
assert split(current, current, text([])) == (current, [])
# An entry that main deleted because the model is back stays deleted, and edits to accepted entries stay behind.
back = {**new, "models": ["back-1.0"]}
edited = [{**data["removed"][0], "reason": "Edited"}] + data["removed"][1:]
merged, added = split(current, text(data["removed"] + [back]), text(edited + [back, new]))
assert added == [new] and json.loads(merged)["removed"] == data["removed"] + [new]
for bad in ({"source": "http://example.com"}, {"source": "https://a.b) @x"}, {"plans": "example_plan"}, {"models": []}, {"reason": "a\nb"}, {"extra": "x"}):
    try:
        split(current, current, text(data["removed"] + [{**new, **bad}]))
    except ValueError:
        continue
    raise AssertionError(f"accepted {bad}")
print(f"PASS: {len(data['removed'])} removal entries are well formed; new ones split off without touching the rest")
