"""Merge the three public runs of Terminal-Bench 4.1 into one board.

tbench.ai, Artificial Analysis and Vals AI run the same 66 tasks. A row of the merged board is one
model at one reasoning effort: its score and its API cost are plain averages in which every source
counts once. Averaging, instead of taking the best run, keeps models that were tested more often
from gaining an advantage. The source rows stay in the archives and, shortened, under "sources".
So do their score intervals: Artificial Analysis publishes none and the others define theirs
differently, so an average has no interval of its own.
"""
from __future__ import annotations

import hashlib
import json
from collections import defaultdict

from cost_per_task import sig

MERGED = {"terminal_bench_4": ("terminal_bench_4", "aa_terminal_bench_4", "vals_terminal_bench_4")}
SOURCE_NAMES = {"terminal_bench_4": "tbench.ai", "aa_terminal_bench_4": "Artificial Analysis",
                "vals_terminal_bench_4": "Vals AI"}
NOTE = ("One model at one reasoning effort. When several sources ran it, score and cost are averages in which "
        "each source counts once; the sources use different agent harnesses.")
SEVERAL = "Several"


def _mean(values):
    values = [v for v in values if v is not None]
    return sum(values) / len(values) if values else None


def merge_key(rows: list[dict]) -> dict[str, str | None]:
    """configuration_id -> reasoning effort of the merged row, for the rows of one model.

    "none" on tbench.ai means that no level was passed, except next to a row of the same model with
    a level, where it means reasoning is off. A run without a stated level used the model's default;
    it joins the other sources only when they agree on a single level.
    """
    stated = defaultdict(set)
    for r in rows:
        if r["reasoning_effort"] not in (None, "none"):
            stated[r["board"]].add(r["reasoning_effort"])
    out = {}
    for r in rows:
        effort = r["reasoning_effort"]
        if effort in (None, "none"):
            others = set().union(*(levels for board, levels in stated.items() if board != r["board"]))
            if r["board"] in stated:
                effort = "non-reasoning" if effort == "none" else None
            else:
                effort = next(iter(others)) if len(others) == 1 else None
        out[r["configuration_id"]] = effort
    return out


def merge_boards(configs: list[dict]) -> list[dict]:
    """Replace the source boards' configurations by the merged ones; other boards pass through."""
    merged = {source: target for target, sources in MERGED.items() for source in sources}
    out = [c for c in configs if c["board"] not in merged]
    by_model = defaultdict(list)
    for c in configs:
        if c["board"] in merged:
            by_model[merged[c["board"]], c["model"]].append(c)
    for (board, model), rows in by_model.items():
        efforts, groups = merge_key(rows), defaultdict(list)
        for r in rows:
            groups[efforts[r["configuration_id"]]].append(r)
        out += [_merge(board, model, effort, group) for effort, group in groups.items()]
    return out


def _merge(board: str, model: str, effort: str | None, rows: list[dict]) -> dict:
    by_source = defaultdict(list)
    for r in rows:
        by_source[r["board"]].append(r)
    order = [s for s in MERGED[board] if s in by_source]

    def average(field):
        return _mean([_mean([r[field] for r in by_source[s]]) for s in order])
    rows = [r for s in order for r in by_source[s]]
    first, harnesses = rows[0], {r["agent_harness"] for r in rows}
    mean_cost, cost = average("mean_cost_usd_per_task"), average("api_cost_usd_per_task")
    if len(rows) == 1:
        variant = first["variant"]
    else:
        variant = "Average of " + ", ".join(
            f"{SOURCE_NAMES[s]} {_mean([r['score'] for r in by_source[s]]):.1f}" for s in order)
    identity = json.dumps([board, model, effort])
    return {
        **first, "board": board, "variant": variant, "reasoning_effort": effort,
        "configuration_id": f"{board}:{hashlib.sha256(identity.encode()).hexdigest()[:16]}",
        "score": round(average("score"), 2),
        "score_low": first["score_low"] if len(rows) == 1 else None,
        "score_high": first["score_high"] if len(rows) == 1 else None,
        "score_is_self_reported": any(r["score_is_self_reported"] for r in rows),
        "agent_harness": first["agent_harness"] if len(harnesses) == 1 else SEVERAL,
        "mean_cost_usd_per_task": None if mean_cost is None else sig(mean_cost), "median_cost_usd_per_task": None,
        "api_cost_usd_per_task": None if cost is None else sig(cost),
        "api_cost_basis": None if cost is None else "current_list_price"
        if any(r["api_cost_basis"] == "current_list_price" for r in rows) else "reported",
        "checked_at": max(r["checked_at"] for r in rows),
        "raw_record": {"variantLabel": variant, "note": NOTE},
        "sources": [dict(name=SOURCE_NAMES[r["board"]], variant=r["variant"], score=r["score"],
                         score_low=r["score_low"], score_high=r["score_high"],
                         agent_harness=r["agent_harness"], reasoning_effort=r["reasoning_effort"],
                         api_cost_usd_per_task=r["api_cost_usd_per_task"], api_cost_basis=r["api_cost_basis"],
                         url=r["source"], archive=r["archive"], configuration_id=r["configuration_id"]) for r in rows],
    }
