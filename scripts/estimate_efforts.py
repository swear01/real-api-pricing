"""Estimate the reasoning efforts that Vibe Code Bench does not publish.

Vals AI lists one effort per model on the v1.1.1 leaderboard. Its reasoning-effort study ran ten of
these models at two to five efforts, but on part of the tasks and with the older v1.1 grading.

Score: logit(estimate) = logit(board score) + slope * (logit(study score) - logit(study score at the
board's effort)). The slope comes from the models that both leaderboards list and says how a
difference in v1.1 carries over to v1.1.1. Cost: the board's cost times the study's cost ratio.
The interval is one standard error either side, like the board's own: the sampling errors of the
board score and both study scores, plus the scatter of the models around the fit. They are added as if
independent; the board and the study may share runs, so the interval is rather too wide than too narrow.

The study fits one version of the board; a snapshot of another version gets no estimates.
An estimate never replaces a published effort, and never counts as a model's best score or as part
of the frontier.
"""
from __future__ import annotations

import hashlib
import json
import math
from pathlib import Path

from cost_per_task import sig

STUDY_FILE = "vals-effort-study-vibe-code-bench-2026-12-27.json"
STUDY = Path(__file__).resolve().parents[1] / "data" / "research" / STUDY_FILE
NOTE = ("Estimate, not a leaderboard result. Vals AI does not list this effort for the model; it is scaled from its "
        "reasoning-effort study, which used the older v1.1 grading and part of the tasks. The interval is one standard "
        "error either side.")


def logit(score: float) -> float:
    return math.log(score / (100 - score))


def expit(x: float) -> float:
    return 100 / (1 + math.exp(-x))


def logit_error(score: float, error: float) -> float:
    """A standard error in points, on the logit scale."""
    return error * 100 / (score * (100 - score))


def fit(pairs: list[dict]) -> tuple[float, float]:
    """Least-squares slope of logit(v1.1.1) on logit(v1.1), and the residual standard deviation."""
    xs, ys = ([logit(p[k]) for p in pairs] for k in ("v1_1", "v1_1_1"))
    mx, my = sum(xs) / len(xs), sum(ys) / len(ys)
    slope = sum((x - mx) * (y - my) for x, y in zip(xs, ys)) / sum((x - mx) ** 2 for x in xs)
    residuals = [y - my - slope * (x - mx) for x, y in zip(xs, ys)]
    return slope, math.sqrt(sum(r * r for r in residuals) / (len(xs) - 2))


def estimate_efforts(configs: list[dict], boards_meta: dict[str, dict]) -> list[dict]:
    """The estimated configurations to add to the published ones."""
    study = json.loads(STUDY.read_text(encoding="utf-8"))
    if f" v{study['boardVersion']}," not in boards_meta[study["boardId"]]["note"]:
        return []
    slope, scatter = fit(study["versionPairs"]["rows"])
    board = study["boardId"]
    published = [c for c in configs if c["board"] == board]
    taken = {(c["model"], c["reasoning_effort"]) for c in published}
    records: dict[str, dict[str, dict]] = {}
    for r in study["study"]["records"]:
        records.setdefault(r["entryId"], {})[r["reasoningEffort"]] = r
    out = []
    for anchor in published:
        entry = anchor["raw_record"].get("secondary", {}).get("entryId")
        base = records.get(entry, {}).get(anchor["reasoning_effort"])
        if not base or not all(0 < x["score"] < 100 for x in (anchor, base)):
            continue  # the logit has no value at 0 and 100
        for effort, r in records[entry].items():
            if (anchor["model"], effort) in taken or not 0 < r["score"] < 100:
                continue
            taken.add((anchor["model"], effort))
            center = logit(anchor["score"]) + slope * (logit(r["score"]) - logit(base["score"]))
            error = math.hypot(logit_error(anchor["score"], anchor["score_high"] - anchor["score"]), scatter,
                               *(slope * logit_error(s["score"], s["standardError"]) for s in (r, base)))
            ratio = r["meanCostUsdPerTask"] / base["meanCostUsdPerTask"]
            label = f"{anchor['agent_harness']} - {entry.split('/', 1)[1]} ({effort})"
            identity = json.dumps([board, anchor["model"], entry, effort, "estimate"])
            out.append({
                **anchor, "variant": f"{label} [estimated]", "reasoning_effort": effort,
                "configuration_id": f"{board}:{hashlib.sha256(identity.encode()).hexdigest()[:16]}",
                "score": round(expit(center), 1), "score_low": round(expit(center - error), 1),
                "score_high": round(expit(center + error), 1),
                "score_is_estimated": True, "estimated_from": anchor["configuration_id"],
                **{k: anchor[k] and sig(anchor[k] * ratio)
                   for k in ("mean_cost_usd_per_task", "median_cost_usd_per_task", "api_cost_usd_per_task")},
                "source": study["study"]["url"], "checked_at": study["collectedAt"], "archive": STUDY_FILE,
                "raw_record": {"variantLabel": label, "note": NOTE},
            })
    return out
