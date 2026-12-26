#!/usr/bin/env python3
"""Fetch the public leaderboards and archive the ones that changed.

Writes data/research/scores-<board>-weekly-<date>.json in the format of the
newest snapshot and registers it in compute.py's SCORE_FILES. Labels are mapped
to served models only through earlier snapshots and config/leaderboard-aliases.json;
anything else is printed as unmapped and never guessed. A source that fails, or
whose benchmark version changed, is reported and left alone (exit status 1).
Standard library only.
"""
from __future__ import annotations

import argparse
import copy
import html as htmllib
import json
import math
import re
import sys
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
RESEARCH = ROOT / "data" / "research"
COMPUTE = ROOT / "scripts" / "compute.py"
sys.path.insert(0, str(ROOT / "scripts"))
from benchmark_configs import configuration  # noqa: E402
from compute import SCORE_FILES, current_score_records  # noqa: E402

ALIASES = json.loads((ROOT / "config" / "leaderboard-aliases.json").read_text(encoding="utf-8"))["aliases"]
AA = "https://artificialanalysis.ai"
HF = "lmarena-ai/leaderboard-dataset"
DECODER = json.JSONDecoder()


# Constant, because every note needs an entry in data/i18n/adopted.en.json.
CARRIED_NOTE = "Carried from an earlier snapshot of the same benchmark version: the leaderboard page no longer lists this model."


class SourceChanged(Exception):
    """The page no longer has the structure or benchmark version we know."""


def get(url: str) -> str:
    request = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (real-api-pricing weekly refresh)"})
    with urllib.request.urlopen(request, timeout=90) as response:
        return response.read().decode("utf-8", "replace")


def r4(value):
    return None if value is None else round(value, 4)


# ---- Archives -------------------------------------------------------------

ARCHIVES = [(name, json.loads((RESEARCH / name).read_text(encoding="utf-8")))
            for name in SCORE_FILES if (RESEARCH / name).exists()]
CURRENT = [record for _, record in current_score_records(ARCHIVES)]


def newest(board_id: str) -> tuple[str, dict]:
    """The full snapshot that is current for a board."""
    return next((name, archive) for name, archive in reversed(ARCHIVES)
                if not archive.get("supplement") and any(b["boardId"] == board_id for b in archive["boards"]))


def labels(board_ids, *keys) -> dict[str, str]:
    """Label or entry id -> served model, newest snapshot last so that it wins."""
    out = {}
    for _, archive in ARCHIVES:
        for row in archive["scores"]:
            if row["boardId"] in board_ids:
                for value in (row["variantLabel"], *(row["secondary"].get(k) for k in keys)):
                    if value:
                        out[value] = row["model"]
    return out


def base_name(label: str) -> str:
    return re.sub(r"\s*\([^)]*\)$", "", label)


# Model name -> served models it stood for on any board.
FAMILIES: dict[str, set[str]] = {}
for _, _archive in ARCHIVES:
    for _row in _archive["scores"]:
        FAMILIES.setdefault(base_name(_row["variantLabel"]), set()).add(_row["model"])


def mapped(known: dict[str, str], *candidates) -> str | None:
    for value in filter(None, candidates):
        for names in (known, ALIASES):
            if value in names:
                return names[value]
    # A new effort level of a model that is already mapped.
    for value in filter(None, candidates):
        name = base_name(value)
        if name in ALIASES:
            return ALIASES[name]
        models = {model for label, model in known.items() if base_name(label) == name} or FAMILIES.get(name, set())
        if len(models) == 1:
            return next(iter(models))
    return None


# ---- Next.js payload helpers ----------------------------------------------

def flight(html: str) -> str:
    return "".join(json.loads(m[1]) for m in
                   re.finditer(r'self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)', html))


def grab(payload: str, key: str):
    """Decode the JSON value after the last occurrence of `key` that holds rows."""
    found = None
    for match in re.finditer(re.escape(key), payload):
        try:
            value = DECODER.raw_decode(payload[match.end():])[0]
        except json.JSONDecodeError:
            continue
        if isinstance(value, list) and value and (found is None or len(value) > len(found)):
            found = value
    if found is None:
        raise SourceChanged(f"no rows under {key}")
    return found


def resolve(rows, **roots):
    """Follow "$..:<name>:<path>" references into the named row lists."""
    roots = roots or {}

    def walk(value):
        if isinstance(value, dict):
            return {k: walk(v) for k, v in value.items()}
        if isinstance(value, list):
            return [walk(v) for v in value]
        if isinstance(value, str) and value.startswith("$"):
            if value == "$undefined":
                return None
            for name, root in roots.items():
                marker = f":{name}:"
                if marker in value:
                    target = root
                    for part in value.split(marker, 1)[1].split(":"):
                        target = target[int(part)] if isinstance(target, list) else target[part]
                    return walk(target)
        return value
    return walk(rows)


# ---- Artificial Analysis ----------------------------------------------------

AA_BOARDS = ("aa_intelligence_index", "aa_terminal_bench_4", "aa_omniscience", "aa_coding_agent_index")


def effort_of(label: str | None):
    match = re.search(r"\((minimal|low|medium|high|xhigh|max|none|non-reasoning)\)$", label or "", re.I)
    return match[1].lower() if match else None


def refresh_aa(day: str):
    name, previous = newest("aa_intelligence_index")
    payload = flight(get(f"{AA}/leaderboards/models"))
    raw = grab(payload, '"initialModels":')
    raw = resolve(raw, initialModels=raw)
    known_version = re.search(r"v\d[\d.]*", next(b["name"] for b in previous["boards"]
                                                  if b["boardId"] == "aa_intelligence_index"))[0]
    versions = set(re.findall(r"Intelligence Index (v\d+(?:\.\d+)*)", payload))
    if versions and known_version not in versions:
        raise SourceChanged(f"Intelligence Index is now {sorted(versions)}, archive has {known_version}")
    page = get(f"{AA}/agents/coding-agents")
    payload = flight(page)
    known_version = re.search(r"v\d[\d.]*", next(b["name"] for b in newest("aa_coding_agent_index")[1]["boards"]
                                                  if b["boardId"] == "aa_coding_agent_index"))[0]
    versions = set(re.findall(r"Coding Agent Index (v\d+(?:\.\d+)*)", page + payload))
    if versions != {known_version}:
        raise SourceChanged(f"Coding Agent Index is now {sorted(versions) or 'unversioned'}, archive has {known_version}")
    best = grab(payload, '{"rows":')
    code = grab(payload, '"benchmarkRows":')
    code = resolve(code, **{"best:props:rows": best, "benchmarkRows": code})
    leftovers = re.findall(r'"\$[0-9a-zA-Z]+:[^"]*"', json.dumps([raw, code]))
    if leftovers or not all(isinstance(r, dict) for r in raw + code):
        raise SourceChanged(f"{len(leftovers)} unresolved page references")

    known = labels(AA_BOARDS, "modelId", "hostConfigId", "slug")
    for _, archive in ARCHIVES:
        for row in archive["scores"]:
            if row["boardId"] == "aa_coding_agent_index" and row["secondary"].get("displayModel"):
                known[base_name(row["secondary"]["displayModel"])] = row["model"]
    template = {row["boardId"]: row for row in reversed(previous["scores"])}
    scores, unmapped = [], []

    def add(board, model, label, score, secondary):
        row = {"model": model, "boardId": board, "variantLabel": label, "score": r4(score),
               "secondary": secondary, "source": template[board]["source"], "checkedAt": day}
        if "note" in template[board]:
            row["note"] = template[board]["note"]
        scores.append(row)

    value_of = {"aa_intelligence_index": lambda r: r["intelligenceIndex"],
                "aa_terminal_bench_4": lambda r: r["scores"].get("terminalbench-4-1"),
                "aa_omniscience": lambda r: r["omniscience"]}
    for board, value in value_of.items():
        rank = 0
        for r in sorted((r for r in raw if value(r) is not None), key=lambda r: -value(r)):
            score = value(r) * 100 if board == "aa_terminal_bench_4" else value(r)
            slug, label = r["release"]["slug"], r["shortName"]
            model = mapped(known, r["id"], slug, label)
            if not model:
                unmapped.append({"boardId": board, "label": label, "release": r["release"], "score": r4(score)})
                continue
            rank += 1
            secondary = {"configurationRank": rank, "modelId": r["id"], "slug": slug, "shortName": label}
            if board == "aa_terminal_bench_4":
                secondary.update(agentHarness="Artificial Analysis", reasoningEffort=effort_of(label),
                                 terminalBench41Fraction=value(r))
                add(board, model, f"Artificial Analysis - {label}", score, secondary)
                continue
            secondary["scoreRoundedDisplay"] = math.floor(score + 0.5)
            if board == "aa_intelligence_index":
                cost = r4(r.get("intelligenceIndexCostPerTask"))
                secondary.update(intelligenceIndexIsEstimated=bool(r.get("intelligenceIndexIsEstimated", False)),
                                 costPerTaskUsd=cost, meanCostUsdPerTask=cost)
            else:
                secondary.update(omniscienceNetScore=value(r),
                                 omniscienceAccuracy=r4(r["scores"]["omniscience-accuracy"] * 100),
                                 omniscienceNonHallucination=r4(r["scores"]["omniscience-non-hallucination"] * 100),
                                 evaluationVersion=template[board]["secondary"]["evaluationVersion"])
            secondary.update(isReasoning=r["isReasoning"], deprecated=r["deprecated"],
                             modelCreatorName=r["modelCreatorName"], reasoningEffort=effort_of(label))
            add(board, model, label, score, secondary)

    rank = 0
    for r in sorted((r for r in code if r.get("indexScore") is not None), key=lambda r: -r["indexScore"]):
        model = mapped(known, r["id"], base_name(r["display"]["model"]))
        if not model:
            unmapped.append({"boardId": "aa_coding_agent_index", "label": r["displayLabel"],
                             "release": (r.get("model") or {}).get("release"), "score": r4(r["indexScore"] * 100)})
            continue
        rank += 1
        effort = (r.get("model") or {}).get("effort")
        evals = {q["datasetIndexName"]: (q.get("mean") or {}).get("reward") for q in r["evals"]}
        mean = r["mean"]

        def reward(*names):
            return next((r4(evals[n] * 100) for n in names if evals.get(n) is not None), None)
        add("aa_coding_agent_index", model, r["displayLabel"], r["indexScore"] * 100, {
            "configurationRank": rank, "agentHarness": r["agentName"], "provider": r["provider"],
            "displayModel": r["display"]["model"],
            "reasoningEffort": effort["slug"].lower() if isinstance(effort, dict) and effort.get("slug") else None,
            "isUnavailable": r["isUnavailable"], "variantOf": r.get("variantOf"),
            "frontierCodeV2": reward("frontiercode-v2.0"),
            "terminalBenchV4": reward("terminal-bench-v4", "terminalbench-v4"), "sweAtlasQnA": reward("swe-atlas-qna"),
            "meanCostUsdPerTask": r4(mean.get("costUsd")),
            "medianCostPerTaskUsd": r4((r["percentiles"].get("costUsd") or {}).get("p50")),
            "agentWallTimeSec": r4(mean.get("agentWallTimeSec")), "meanSteps": r4(mean.get("steps")),
            "meanTotalTokens": r4(mean.get("totalTokens")), "cacheHitRate": r4(mean.get("cacheHitRate")),
            "hostConfigId": r["id"], "versions": r["versions"]})

    boards = copy.deepcopy(previous["boards"])
    for board in boards:
        old_day = board["snapshotDate"]
        board["snapshotDate"] = day
        board["note"] = re.sub(r"\d+ records", f"{len(raw)} records", board.get("note", "").replace(old_day, day))
    archive = {
        "collectedAt": day, "revises": f"data/research/{name}",
        "collectionMethod": f"scripts/refresh_leaderboards.py fetched {AA}/leaderboards/models and /agents/coding-agents "
                            f"on {day}; the Next.js payloads ({len(raw)} models, {len(code)} coding configurations) are "
                            "kept under rawRecords with their references resolved.",
        "boards": boards, "scores": scores, "unmappedPublicRows": unmapped,
        "rawRecords": {"note": previous["rawRecords"]["note"], "aa_intelligence_index": raw,
                       "aa_coding_agent_index": code,
                       "aa_omniscience": [r for r in raw if r["omniscience"] is not None]},
    }
    seen = {(u["boardId"], u["label"]) for u in previous["unmappedPublicRows"]}
    return AA_BOARDS, archive, [f"{u['boardId']}: {u['label']}" for u in unmapped
                                if (u["boardId"], u["label"]) not in seen], name


# ---- Terminal-Bench ---------------------------------------------------------

def refresh_terminal_bench(day: str):
    board = "terminal_bench_4"
    name, previous = newest(board)
    html = get("https://www.tbench.ai/leaderboard")
    payload = flight(html)
    if "4.1" not in html:
        raise SourceChanged("the page no longer mentions Terminal-Bench 4.1")
    rows = [r for r in grab(payload, '"rows":') if isinstance(r, dict) and "metadata" in r and "metrics" in r]
    if not rows:
        raise SourceChanged("no leaderboard rows")
    known = labels((board,), "entryId")
    by_model = {base_name(row["variantLabel"].split(" - ", 1)[-1]): row["model"]
                for _, a in ARCHIVES for row in a["scores"] if row["boardId"] == board}
    scores, unmapped = [], []
    for r in sorted(rows, key=lambda r: r["rank"]):
        meta, x = r["metadata"], r["metrics"]
        display = meta["model_display"]["label"]
        model = known.get(r["id"]) or mapped(by_model, display)
        effort = meta.get("reasoning_effort")
        label = f"{meta['agent_display']['label']} - {display}" + (f" ({effort})" if effort else "")
        if not model:
            unmapped.append(f"{board}: {label}")
            continue
        cost, trials, half = x["total_cost_usd"], x["n_trials"], x["accuracy_ci95_half_width"]
        scores.append({"boardId": board, "model": model, "variantLabel": label, "score": x["accuracy"], "secondary": {
            "configurationRank": r["rank"], "agentHarness": meta["agent_display"]["label"], "reasoningEffort": effort,
            "runDate": meta["date"], "nTasks": 66, "nTrials": trials, "successes": x["successes"],
            "ciMinus": half, "ciPlus": half,
            **{f"passAt{n}": x[f"pass_at_{n}"] for n in (2, 3, 4, 5)},
            "totalCostUsd": cost, "costUsdPerTrialTask": None if cost is None else round(cost / trials, 2),
            "meanCostUsdPerTask": None if cost is None else round(cost / trials, 6),
            "totalTokens": x["total_tokens"], "outputTokens": x["output_tokens"],
            "cachedInputTokens": x["cached_input_tokens"], "uncachedInputTokens": x["uncached_input_tokens"],
            "avgTrialDurationSec": x["avg_trial_duration_sec"], "displayAccuracy": x["display_accuracy"],
            "displayCost": x["display_cost"], "displayTotalCostUsd": x["display_total_cost_usd"],
            "displayTotalTokens": x["display_total_tokens"], "displayDate": meta["display_date"],
            "agentUrl": meta["agent_display"]["url"], "modelUrl": meta["model_display"]["url"],
            "agentOrganization": meta["agent_org"]["label"], "agentOrganizationUrl": meta["agent_org"]["url"],
            "modelOrganization": meta["model_org"]["label"], "modelOrganizationUrl": meta["model_org"]["url"],
            "entryId": r["id"], "entryStatus": r["status"], "entryCreatedAt": r["created_at"],
            "entryUpdatedAt": r["updated_at"]},
            "source": "https://www.tbench.ai/leaderboard", "checkedAt": day, "note": previous["scores"][0]["note"]})
    archive = copy.deepcopy(previous)
    latest = max(r["metadata"]["date"] for r in rows)
    archive.update(collectedAt=day, revises=f"data/research/{name}", scores=scores,
                   revisionNote=f"Complete refresh by scripts/refresh_leaderboards.py ({len(rows)} rows).")
    archive["extraction"].update(
        method=f"Rows parsed from the React Flight payload of https://www.tbench.ai/leaderboard on {day}.",
        rowCount=len(rows), latestRunDate=latest)
    archive["boards"][0].update(
        snapshotDate=latest,
        note=f"Official 66-task Terminal-Bench 4.1 leaderboard (Harbor dataset v4.1.0, {len(rows)} rows, latest run date {latest}).")
    return (board,), archive, unmapped, name


# ---- Arena (official Hugging Face dataset) ----------------------------------

def hf_rows(config: str) -> list[dict]:
    rows, total = [], 1
    while len(rows) < total:
        query = urllib.parse.urlencode({"dataset": HF, "config": config, "split": "latest",
                                        "offset": len(rows), "length": 100})
        page = json.loads(get(f"https://datasets-server.huggingface.co/rows?{query}"))
        if not page["rows"]:
            raise SourceChanged(f"{config}: got {len(rows)} of {total} rows")
        total = page["num_rows_total"]
        rows += [r["row"] for r in page["rows"]]
    return [r for r in rows if r["category"] == "overall"]


def refresh_arena(day: str, board: str):
    code = board == "arena_code"
    name, previous = newest(board)
    rows = sorted(hf_rows("webdev" if code else "agent_capability"), key=lambda r: r["rank"])
    if not rows:
        raise SourceChanged("no Overall rows")
    costs = [] if code else hf_rows("agent")
    cost_of = {r["model_name"]: r for r in costs}
    known = labels((board,))
    scores, unmapped = [], []
    old = {row["variantLabel"]: row for row in previous["scores"]}
    ignored = set(previous.get("notFound", []))
    for r in rows:
        label = r["model_name"]
        model = ALIASES.get(label) if label in ignored else mapped(known, label)
        if not model:
            unmapped.append(label)
            continue
        row = copy.deepcopy(old.get(label) or {**previous["scores"][0], "secondary": dict.fromkeys(previous["scores"][0]["secondary"])})
        value = r["rating"] if code else r["index_score"]
        low, high = (r["rating_lower"], r["rating_upper"]) if code else (r["index_score_ci_lower"], r["index_score_ci_upper"])
        row.update(model=model, variantLabel=label, score=round(value), checkedAt=day)
        x = row["secondary"]
        x.update(rank=r["rank"], ciPlus=round(high - value, 1), ciMinus=round(value - low, 1),
                 modelOrganization=r["organization"], license=r["license"],
                 leaderboardPublishDate=r["leaderboard_publish_date"])
        if code:
            x.update(ratingRaw=value, votes=r["vote_count"], variance=r["variance"])
        else:
            c = cost_of.get(label) or {}
            p50 = c.get("cost_per_task_p50")
            x.update(indexScoreRaw=value, rawAggregateScore=c.get("score"),
                     medianCostPerTaskUsd=None if p50 is None else round(p50, 2), medianCostPerTaskUsdRaw=p50,
                     outputTokensPerTaskP50=c.get("output_tokens_per_task_p50"), sessions=r["session_count"])
        scores.append(row)
    commit = json.loads(get(f"https://huggingface.co/api/datasets/{HF}"))["sha"]
    published = rows[0]["leaderboard_publish_date"]
    archive = copy.deepcopy(previous)
    archive.update(collectedAt=day, revises=f"data/research/{name}", notFound=unmapped, scores=scores,
                   rawLeaderboardPayload=rows)
    if costs:
        archive["rawCostStats"] = costs
    extraction = archive["extraction"]
    old_commit = extraction["datasetCommit"]
    for key in ("sourceFile", "sourceFiles"):
        if key in extraction:
            extraction[key] = json.loads(json.dumps(extraction[key]).replace(old_commit, commit))
    extraction.update(datasetCommit=commit, pageDate=published)
    extraction["totalModels" if code else "modelCount"] = len(rows)
    archive["boards"][0].update(
        snapshotDate=published, note=f"Official HF dataset: {published}, {len(rows)} Overall rows ({len(scores)} mapped).")
    return (board,), archive, [f"{board}: {u}" for u in unmapped if u not in ignored], name


# ---- FrontierCS -------------------------------------------------------------

def refresh_frontier_cs(day: str):
    board = "frontier_cs_2"
    name, previous = newest(board)
    page = get("https://frontier-cs.org/")
    match = re.search(r"fcs2-data\.js\?v=(\w+)", page)
    if not match:
        raise SourceChanged("fcs2-data.js is no longer linked")
    source = f"https://frontier-cs.org/assets/js/fcs2-data.js?v={match[1]}"
    script = get(source)

    def literal(constant: str) -> dict:
        body = re.search(rf"\b{constant}=\{{(.*?)\}}", script)
        if not body:
            raise SourceChanged(f"{constant} is missing")
        return {k.strip('"'): json.loads(re.sub(r"(?<!\d)\.(\d)", r"0.\1", v))
                for k, v in re.findall(r'("[^"]+"|[\w-]+):(\[[^\]]*\])', body[1])}
    index, passed, cost = literal("ECI"), literal("PASS"), literal("COST")
    entries = [dict(re.findall(r'(\w+):"([^"]*)"', m)) for m in re.findall(r'\{(id:"[^}]*)\}', script)]
    entries = {e["id"]: e for e in entries if "h" in e and e["id"] in index}
    old = {row["secondary"]["frontierModelId"]: row for row in previous["scores"]}
    by_name = {row["secondary"]["officialModelName"]: row["model"] for row in previous["scores"]}
    blank = dict.fromkeys(previous["scores"][0]["secondary"])
    fixed = ("reasoningEffortNote", "ciMethod", "costBasis", "fciTaskCount")
    scores, unmapped = [], []
    for key, (fci, low, high, *_) in index.items():
        row = copy.deepcopy(old.get(key))
        if row is None:
            entry = entries.get(key)
            model = entry and mapped(by_name, entry["name"])
            if not model:
                unmapped.append(f"{board}: {entry['name'] if entry else key}")
                continue
            first = previous["scores"][0]
            row = {**copy.deepcopy(first), "model": model, "variantLabel": f"{entry['h']} - {entry['name']}",
                   "secondary": {**blank, **{k: first["secondary"].get(k) for k in fixed}, "frontierModelId": key,
                                 "officialModelName": entry["name"], "agentHarness": entry["h"], "lab": entry.get("lab")}}
        x, c = row["secondary"], cost.get(key)
        if x.get("tasksPassed") != passed[key][1]:
            for field in ("meanFinalScore", "meanScoreMinusReference", "meanScoreNote", "failedRunCount", "failedTasks"):
                x[field] = None
        x.update(fciScore=fci, fciCiLow=low, fciCiHigh=high, ciMinus=round(fci - low, 1), ciPlus=round(high - fci, 1),
                 passRatePct=passed[key][0], tasksPassed=passed[key][1], totalTasks=passed[key][2],
                 meanCostUsdPerTask=c and c[0], meanCostUsdPerRun=c and c[0])
        row.update(score=fci, source=source, checkedAt=day)
        scores.append(row)
    scores.sort(key=lambda row: -row["score"])
    rates = sorted((row["secondary"]["passRatePct"] for row in scores), reverse=True)
    for rank, row in enumerate(scores, 1):
        row["secondary"].update(configurationRank=rank, passRateRank=rates.index(row["secondary"]["passRatePct"]) + 1)
    updated = re.search(r'\bUPDATED="([^"]+)"', script)
    updated_day = previous["boards"][0]["snapshotDate"]
    if updated:
        try:
            updated_day = datetime.strptime(updated[1], "%B %d, %Y").date().isoformat()
        except ValueError:
            pass
    archive = copy.deepcopy(previous)
    archive.update(collectedAt=day, revises=f"data/research/{name}", scores=scores,
                   collectionMethod=f"scripts/refresh_leaderboards.py parsed the ECI, PASS and COST literals of {source} on "
                                    f"{day} without executing the script. Per-run fields are carried only where the pass "
                                    "count is unchanged.")
    archive["extraction"].update(scriptVersion=match[1], entries=len(index), note="")
    if updated:
        archive["extraction"].update(pageLastUpdatedDisplayed=updated[1], dataJsUpdatedConstant=updated[1])
    archive["boards"][0].update(snapshotDate=updated_day,
                                note=f"48-task FrontierCS 2 leaderboard ({len(index)} configurations, page updated {updated_day}).")
    archive["rawPayload"].update({"eci": index, "pass": passed, "cost": cost, "models": list(entries.values())})
    return (board,), archive, unmapped, name


# ---- Vals AI Vibe Code Bench ------------------------------------------------

VALS_URL = "https://www.vals.ai/benchmarks/vibe-code-bench"
VALS_VERSION = "1.1.1"
VALS_NOTE = ("Vals AI Vibe Code Bench: accuracy on building web apps from scratch with the OpenHands harness. "
             "The interval is one standard error either side.")


def astro(value):
    """Astro props wrap every value as [0, value] or [1, [items]]."""
    if isinstance(value, list) and len(value) == 2 and value[0] in (0, 1):
        if value[0] == 1:
            return [astro(v) for v in value[1]]
        value = value[1]
    return {k: astro(v) for k, v in value.items()} if isinstance(value, dict) else value


def refresh_vibe_code_bench(day: str):
    board = "vibe_code_bench"
    page = get(VALS_URL)
    views = [astro(json.loads(htmllib.unescape(m[1])))["benchmarkView"]
             for m in re.finditer(r'<astro-island[^>]*? props="([^"]*)"', page)
             if "cost_per_test" in m[1] and "reasoning_effort" in m[1]]
    if not views:
        raise SourceChanged("no benchmark rows with reasoning effort")
    meta, rows = views[0]["metadata"], views[0]["tasks"]["overall"]
    if meta["version"] != VALS_VERSION:
        raise SourceChanged(f"Vibe Code Bench is now version {meta['version']}")
    known = labels((board,), "entryId")
    scores, unmapped = [], []
    for rank, (key, r) in enumerate(sorted(rows.items(), key=lambda kv: -kv[1]["accuracy"]), 1):
        slug = key.split("/", 1)[1]
        model = mapped(known, key, slug, slug.lower())
        effort = r.get("reasoning_effort")
        if not re.fullmatch(r"[a-z]+", effort or ""):  # some models take a number instead of a level
            effort = None
        if not model:
            unmapped.append(f"{board}: {key}")
            continue
        tokens = r.get("token_totals") or {}
        scores.append({"boardId": board, "model": model,
                       "variantLabel": f"{r['harness']} - {slug}" + (f" ({effort})" if effort else ""),
                       "score": r["accuracy"], "secondary": {
            "configurationRank": rank, "agentHarness": r["harness"], "reasoningEffort": effort,
            "ciMinus": r["stderr"], "ciPlus": r["stderr"], "intervalKind": "standard error",
            "meanCostUsdPerTask": r["cost_per_test"], "nTasks": r.get("token_tasks_measured"),
            "inputTokens": tokens.get("input_tokens"), "outputTokens": tokens.get("output_tokens"),
            "reasoningTokens": tokens.get("reasoning_tokens"), "cacheReadTokens": tokens.get("cache_read_tokens"),
            "cacheWriteTokens": tokens.get("cache_write_tokens"), "latencySec": r.get("latency"),
            "provider": r.get("provider"), "entryId": key},
            "source": VALS_URL, "checkedAt": day, "note": VALS_NOTE})
    archive = {
        "collectedAt": day,
        "collectionMethod": f"scripts/refresh_leaderboards.py read the benchmark view embedded in {VALS_URL} on {day}.",
        "boards": [{"boardId": board, "name": "Vibe Code Bench", "metric": "Accuracy %", "url": VALS_URL,
                    "snapshotDate": meta["updated"],
                    "note": f"Vals AI Vibe Code Bench v{VALS_VERSION}, {len(rows)} models, updated {meta['updated']}."}],
        "scores": scores, "unmappedPublicRows": unmapped}
    return (board,), archive, unmapped, "none"


# ---- Compare, write, register -------------------------------------------------

PUBLISHED = ("model", "score", "score_low", "score_high", "score_is_estimated", "score_is_self_reported", "agent_harness",
             "reasoning_effort", "service_mode", "mean_cost_usd_per_task", "median_cost_usd_per_task")


def numbers(rows, boards) -> dict:
    """What readers see per configuration."""
    out = {}
    for row in rows:
        if row["boardId"] in boards:
            x = row["secondary"]
            out[(row["boardId"], row["variantLabel"], x.get("entryId") or x.get("hostConfigId") or x.get("modelId"))] = (
                tuple(r4(v) if isinstance(v, float) else v for v in map(configuration(row, None).get, PUBLISHED)))
    return out


def carried(boards, archive: dict, previous_name: str, day: str) -> dict | None:
    """Rows of models a page stopped listing, kept while the benchmark version is unchanged."""
    if boards != AA_BOARDS:
        return None
    listed = {(row["boardId"], row["model"]) for row in archive["scores"]}
    rows = [copy.deepcopy(row) for row in CURRENT
            if row["boardId"] in ("aa_intelligence_index", "aa_terminal_bench_4", "aa_omniscience")
            and (row["boardId"], row["model"]) not in listed and "modelId" in row["secondary"]]
    for row in rows:
        if CARRIED_NOTE not in row.get("note", ""):
            row["note"] = f"{row.get('note', '')} {CARRIED_NOTE}".strip()
    return rows and {"collectedAt": day, "supplement": True, "boards": [], "scores": rows,
                     "collectionMethod": f"Rows carried from the data current before {day} (newest snapshot {previous_name}): the "
                                         "leaderboard page dropped these models while the benchmark version is unchanged."}


def write(name: str, archive: dict) -> None:
    compact = "rawRecords" in archive
    text = json.dumps(archive, ensure_ascii=False, **({"separators": (",", ":")} if compact else {"indent": 2}))
    (RESEARCH / name).write_text(text + "\n", encoding="utf-8")


def unused(stem: str) -> str:
    """A new archive name; an existing archive is evidence and is never overwritten."""
    name, n = f"{stem}.json", 2
    while (RESEARCH / name).exists():
        name, n = f"{stem}-{n}.json", n + 1
    return name


def register(names: list[str]) -> None:
    source = COMPUTE.read_text(encoding="utf-8")
    head, tail = source.split("SCORE_FILES = (\n", 1)
    body, rest = tail.split("\n)\n", 1)
    body += "".join(f'\n    "{n}",' for n in names if f'"{n}"' not in body)
    COMPUTE.write_text(f"{head}SCORE_FILES = (\n{body}\n)\n{rest}", encoding="utf-8")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--dry-run", action="store_true", help="report differences without writing files")
    parser.add_argument("--date", default=(datetime.now(timezone.utc) + timedelta(hours=8)).date().isoformat())
    parser.add_argument("--only", metavar="BOARD", help="refresh one source, e.g. terminal-bench41")
    args = parser.parse_args()
    day, failed, written = args.date, False, []
    for slug, refresh in (("aa", refresh_aa), ("terminal-bench41", refresh_terminal_bench),
                          ("code-arena", lambda d: refresh_arena(d, "arena_code")),
                          ("agent-arena", lambda d: refresh_arena(d, "arena_agent_mode")),
                          ("frontier-cs2", refresh_frontier_cs),
                          ("vibe-code-bench", refresh_vibe_code_bench)):
        if args.only not in (None, slug):
            continue
        try:
            boards, archive, unmapped, previous = refresh(day)
        except Exception as error:  # one broken source must not stop the others
            print(f"FAILED {slug}: {type(error).__name__}: {error}")
            failed = True
            continue
        extra = carried(boards, archive, previous, day)
        before = numbers(CURRENT, boards)
        after = numbers(archive["scores"] + (extra["scores"] if extra else []), boards)
        before = {k: v for k, v in before.items() if k in after or not is_supplement_only(k)}
        added, removed = sorted(map(str, after.keys() - before.keys())), sorted(map(str, before.keys() - after.keys()))
        changed = [k for k in after.keys() & before.keys() if after[k] != before[k]]
        old_rows, new_rows = len(before), len(after)
        if new_rows < old_rows * 0.8:
            print(f"FAILED {slug}: only {new_rows} rows, the archive has {old_rows}")
            failed = True
            continue
        print(f"{slug}: {len(added)} added, {len(removed)} removed, {len(changed)} changed of {new_rows}")
        for line in [f"  + {a}" for a in added] + [f"  - {r}" for r in removed]:
            print(line)
        for key in sorted(changed, key=str)[:15]:
            print(f"  ~ {key[1]}: " + ", ".join(f"{field} {old} -> {new}" for field, old, new
                                                in zip(PUBLISHED, before[key], after[key]) if old != new))
        for label in unmapped:
            print(f"  ? unmapped {label}")
        if not (added or removed or changed) or args.dry_run:
            continue
        written.append(unused(f"scores-{slug}-weekly-{day}"))
        write(written[-1], archive)
        if extra:
            written.append(unused(f"scores-{slug}-weekly-carry-{day}"))
            write(written[-1], extra)
    register(written)
    print("wrote " + (", ".join(written) if written else "nothing"))
    return 1 if failed else 0


SUPPLEMENT_KEYS = {(row["boardId"], row["variantLabel"]) for _, a in ARCHIVES if a.get("supplement") for row in a["scores"]}


def is_supplement_only(key) -> bool:
    return key[:2] in SUPPLEMENT_KEYS


if __name__ == "__main__":
    sys.exit(main())
