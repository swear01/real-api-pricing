"""Check lossless records, exact modes, explicit mappings and unchanged price inputs."""
import csv
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts"))
from compute import SCORE_FILES, BOARDS, current_score_records
from merge_boards import MERGED, merge_boards
from benchmark_configs import candidates, configuration
from estimate_efforts import STUDY, estimate_efforts, expit, fit, logit

def read(name):
    return json.loads((ROOT / name).read_text(encoding="utf-8"))

every = read("derived/benchmark-configurations.json")
estimates = [c for c in every if c["estimated_from"]]
configs = [c for c in every if not c["estimated_from"]]
links = read("derived/benchmark-points.json")
points = read("derived/points.json")["points"]
expected = current_score_records([(file, read("data/research/" + file)) for file in SCORE_FILES])
# Updating a benchmark replaces the full snapshot, even when a removed model had
# a higher old score. Other boards and all efforts of the new snapshot survive.
old = {"boards": [{"boardId": "aa_intelligence_index"}, {"boardId": "arena_code"}],
       "scores": [{"boardId": "aa_intelligence_index", "model": "removed", "score": 99},
                  {"boardId": "arena_code", "model": "keep", "score": 1000}]}
new = {"boards": [{"boardId": "aa_intelligence_index"}],
       "scores": [{"boardId": "aa_intelligence_index", "model": "new", "score": 40},
                  {"boardId": "aa_intelligence_index", "model": "new", "score": 30}]}
assert current_score_records([("old", old), ("new", new)]) == [
    ("old", old["scores"][1]), *(('new', r) for r in new["scores"])]
assert current_score_records([("old", old), ("empty", {"boards": new["boards"], "scores": []})]) == [
    ("old", old["scores"][1])]
sources = {source for boards in MERGED.values() for source in boards}
merged = [c for c in configs if c["board"] in MERGED]
plain = [c for c in configs if c["board"] not in MERGED]
separate = [(name, record) for name, record in expected if configuration(record, name)["board"] not in sources]
assert len(plain) == len(separate)
supplement = {"boards": new["boards"], "supplement": True, "baseSnapshot": "old",
              "scores": [{"boardId": "aa_intelligence_index", "model": "new", "score": 90}]}
assert ("extra", supplement["scores"][0]) in current_score_records([("old", old), ("extra", supplement)])
assert current_score_records([("old", old), ("extra", supplement), ("new", new)]) == current_score_records([
    ("old", old), ("new", new)])
assert current_score_records([("old", old), ("extra", supplement),
                              ("empty", {"boards": new["boards"], "scores": []})]) == [("old", old["scores"][1])]
# A supplement without baseSnapshot belongs to the snapshot current at its position:
# a later full snapshot of the same (routed) board supersedes it, an earlier one does not.
loose = {"boards": new["boards"], "supplement": True,
         "scores": [{"boardId": "aa_intelligence_index", "model": "loose", "score": 70}]}
assert ("loose", loose["scores"][0]) in current_score_records([("old", old), ("loose", loose)])
assert current_score_records([("old", old), ("loose", loose), ("new", new)]) == current_score_records([("old", old), ("new", new)])
aa_row = {"boardId": "terminal_bench_4", "model": "m", "score": 1, "secondary": {"agentHarness": "Artificial Analysis"}}
tb_row = {"boardId": "terminal_bench_4", "model": "m", "score": 2, "secondary": {"agentHarness": "Codex"}}
routed = {"boards": [], "supplement": True, "scores": [aa_row, tb_row]}
assert current_score_records([("sup", routed), ("tb", {"boards": [{"boardId": "terminal_bench_4"}], "scores": []})]) == [("sup", aa_row)]
assert current_score_records([("sup", routed), ("aa", {"boards": [{"boardId": "aa_terminal_bench_4"}], "scores": []})]) == [("sup", tb_row)]
assert len({c["configuration_id"] for c in every}) == len(every)
# Every source row lands in exactly one merged row, and each source counts once in the averages.
feeding = {}
for name, record in expected:
    c = configuration(record, name)
    if c["board"] in sources:
        feeding[c["configuration_id"]] = c
assert sorted(feeding) == sorted(s["configuration_id"] for c in merged for s in c["sources"])
for c in merged:
    by_source = {}
    for s in c["sources"]:
        assert feeding[s["configuration_id"]]["model"] == c["model"] and feeding[s["configuration_id"]]["score"] == s["score"]
        assert all(feeding[s["configuration_id"]][k] == s[k] for k in ("score_low", "score_high"))
        by_source.setdefault(s["name"], []).append(s)
    for field, value in (("score", c["score"]), ("api_cost_usd_per_task", c["api_cost_usd_per_task"])):
        means = [sum(v) / len(v) for v in ([s[field] for s in rows if s[field] is not None] for rows in by_source.values()) if v]
        assert (value is None) == (not means)
        assert not means or abs(value - sum(means) / len(means)) <= max(0.0051 if field == "score" else 0, abs(value) * 1e-4), c["variant"]
assert len({(c["board"], c["model"], c["reasoning_effort"]) for c in merged}) == len(merged)


def runs(*rows):
    return merge_boards([{**configuration(dict(boardId=board, model="m", variantLabel=f"{board} {effort}", score=score, checkedAt="2026-01-01",
                                               secondary=dict(reasoningEffort=effort, agentHarness=board)), "test"),
                          "api_cost_usd_per_task": cost, "api_cost_basis": "reported"} for board, effort, score, cost in rows])


T, A, V = MERGED["terminal_bench_4"]
# A run without a level joins the single level that the other sources state...
one, = runs((T, "max", 60, 2), (A, None, 50, 4), (V, "none", 40, 6))
assert (one["reasoning_effort"], one["score"], one["api_cost_usd_per_task"], len(one["sources"])) == ("max", 50, 4, 3)
# ...but not when they state several, or when its own source also ran the model with a level.
assert {c["reasoning_effort"]: c["score"] for c in runs((T, "none", 10, 1), (A, "max", 50, 4), (A, "high", 40, 3))} == {
    None: 10, "max": 50, "high": 40}
assert {c["reasoning_effort"]: c["score"] for c in runs((T, "none", 10, 1), (T, "max", 30, 1), (A, "max", 50, 4))} == {
    "non-reasoning": 10, "max": 40}
# Two runs in one source count as one source, and a missing cost is left out instead of counted as zero.
two, = runs((T, "max", 60, 2), (T, "max", 40, 4), (A, "max", 30, None))
assert (two["score"], two["api_cost_usd_per_task"]) == (40, 3)
for c, (file, record) in zip(plain, separate):
    assert c["archive"] == file and c["raw_record"] == record
    sec = record.get("secondary", {})
    assert c["score_is_estimated"] == sec.get("intelligenceIndexIsEstimated", record.get("scoreIsEstimated"))
    assert c["mean_cost_usd_per_task"] == sec.get("meanCostUsdPerTask", sec.get("cost"))
    assert c["median_cost_usd_per_task"] == sec.get("medianCostPerTaskUsd")
    assert c["score_low"] == (record["score"] - sec["ciMinus"] if "ciMinus" in sec else None)
    assert c["score_high"] == (record["score"] + sec["ciPlus"] if "ciPlus" in sec else None)

adopted = list(csv.DictReader((ROOT / "data/adopted.csv").open(encoding="utf-8-sig")))
indexed = {p["id"]: p for p in points}
by_id = {c["configuration_id"]: c for c in every}
expected_links = set()
for row in adopted:
    pid = row["plan_id"] + "::" + row["served_model"]
    p = indexed[pid]
    assert p["real_usd_per_mtok"] == float(row["real_usd_per_mtok"])
    for board in BOARDS:
        matches = candidates(row, every, board)
        expected_links.update((pid, board, c["configuration_id"]) for c in matches)
        assert p[board + "__configuration_count"] == len(matches)
        measured = [c for c in matches if not c["estimated_from"]]
        assert bool(measured) == bool(matches)  # an estimate always stands next to a published score
        assert p[board + "__score"] == max((c["score"] for c in measured), default=None)
        if matches:
            selected = by_id[p[board + "__configuration_id"]]
            assert selected in matches
            assert p[board + "__variant"] == selected["variant"]
assert expected_links == {(p["point_id"], p["board"], p["configuration_id"]) for p in links}
assert len(expected_links) == len(links)
assert all(p["mapping_note"] and p["mapping_confidence"] and p["quota_effort_matched"] is None for p in links)

# Estimated efforts: scaled from the published row of the same model, never in place of a published effort.
study = json.loads(STUDY.read_text(encoding="utf-8"))
vibe = {b["boardId"]: b for name in SCORE_FILES for b in read("data/research/" + name)["boards"]}
assert estimates == estimate_efforts(configs, vibe)
# A second published effort of a studied model removes that estimate and duplicates none; 0 and 100 are skipped.
first = estimates[0]
second = {**first, "estimated_from": None, "raw_record": by_id[first["estimated_from"]]["raw_record"]}
again = [c["configuration_id"] for c in estimate_efforts([*configs, second], vibe)]
assert sorted(again) == sorted(c["configuration_id"] for c in estimates[1:])
assert not estimate_efforts([{**c, "score": 100.0} for c in configs], vibe)
# Another version of the board gets no estimates.
assert not estimate_efforts(configs, {study["boardId"]: {"note": "Vals AI Vibe Code Bench v1.2, 70 models"}})
measured_efforts = {(c["board"], c["model"], c["reasoning_effort"]) for c in configs}
for c in estimates:
    anchor = by_id[c["estimated_from"]]
    assert not anchor["estimated_from"] and (anchor["board"], anchor["model"]) == (c["board"], c["model"])
    assert (c["board"], c["model"], c["reasoning_effort"]) not in measured_efforts
    assert c["score_is_estimated"] and c["variant"].endswith("[estimated]")
    assert 0 < c["score_low"] < c["score"] < c["score_high"] < 100 and c["api_cost_usd_per_task"] > 0
# The fit predicts each model's v1.1.1 score from its v1.1 score and the other models to about 3.4 points (RMS).
pairs, squares = study["versionPairs"]["rows"], []
for i, pair in enumerate(pairs):
    rest = pairs[:i] + pairs[i + 1:]
    slope, _ = fit(rest)
    mean = {k: sum(logit(p[k]) for p in rest) / len(rest) for k in ("v1_1", "v1_1_1")}
    squares.append((expit(mean["v1_1_1"] + slope * (logit(pair["v1_1"]) - mean["v1_1"])) - pair["v1_1_1"]) ** 2)
assert (sum(squares) / len(squares)) ** 0.5 < 4

# Removing a mode must leave that mode unscored, never borrow the other mode.
# Synthetic fixtures: AA Coding Agent Index v1.5 dropped Cursor CLI, so no live
# configuration carries a service mode any more. The rule still governs the six
# Composer rows in adopted.csv, which keep their price and allowance but score
# nowhere until a board covers Composer again.
composer = [configuration(dict(boardId="aa_coding_agent_index", model="composer-2.5",
                               variantLabel=label, score=38.3008), "test")
            for label in ("Cursor CLI - Composer 2.5", "Cursor CLI - Composer 2.5 Fast")]
for mode in ("standard", "fast"):
    row = dict(served_model="composer-2.5", plan_id="cursor_ultra" + ("_composer_fast" if mode == "fast" else ""))
    assert candidates(row, composer, "aa_coding_agent_index")
    assert not candidates(row, [c for c in composer if c["service_mode"] != mode], "aa_coding_agent_index")
unknown = configuration(dict(boardId="arena_code", model="unknown", variantLabel="unknown-preview", score=1), "test")
assert unknown["reasoning_effort"] is None and unknown["agent_harness"] is None
assert unknown["score_low"] is None and unknown["mean_cost_usd_per_task"] is None
unknown_mode = configuration(dict(boardId="aa_coding_agent_index", model="composer-2.5", variantLabel="Cursor CLI - Composer 2.5 Turbo", score=99), "test")
assert unknown_mode["service_mode"] is None
assert not candidates(dict(served_model="composer-2.5", plan_id="cursor_ultra"), [unknown_mode], "aa_coding_agent_index")
assert configuration(dict(boardId="arena_code", model="a", variantLabel="a-xHigh (codex-harness)", score=1), "test")["reasoning_effort"] == "xhigh"
assert not any(c["board"] == "open_design_arena" for c in configs)
assert indexed["deepseek_v41_flash_offpeak::deepseek-v4.1-flash"]["real_usd_per_mtok"] == 0.00966
assert indexed["deepseek_v41_flash_peak::deepseek-v4.1-flash"]["real_usd_per_mtok"] == 0.01932
# Scores change with every refresh, so these check the mapping and not the values.
# DeepSeek V4.1 Flash 1017 (2026-10-17) is a dated build of the same served model; its official
# Terminal-Bench 4.1 row maps to deepseek-v4.1-flash. AA v5.1 (2026-12-18) no longer lists the 1017
# build, so it stays unscored there rather than borrowing the separate 1214 served model's score;
# older models absent from the AA snapshot (such as GPT-6 Astra) stay unscored too.
assert not any("1214" in c["variant"] for c in configs if c["model"] == "deepseek-v4.1-flash")
assert indexed["opencode_go::deepseek-v4.1-flash-1214"]["aa_intelligence_index__score"] is not None
assert indexed["opencode_go::deepseek-v4.1-flash-1214"]["terminal_bench_4__score"] is not None
assert indexed["opencode_go::deepseek-v4.1-flash"]["terminal_bench_4__score"] is not None
assert indexed["opencode_go::deepseek-v4.1-flash"]["terminal_bench_4__score_is_self_reported"] is False
assert indexed["claude_pro::claude-opus-5.5"]["aa_intelligence_index__score"] is not None
assert indexed["claude_pro::claude-opus-5.5"]["aa_intelligence_index__configuration_count"] >= 1
# The 2026-12-24 AA leaderboard page replaced Claude 5.5 with 5.6; the 5.5 rows above come from the carry supplement.
assert indexed["claude_pro::claude-opus-5.6"]["aa_intelligence_index__score"] is not None
assert indexed["claude_pro::claude-opus-5.6"]["terminal_bench_4__score"] is not None
assert indexed["stepfun_plus_cn_offpeak::step-5"]["aa_intelligence_index__score"] is not None
assert indexed["stepfun_plus_cn_offpeak::step-5"]["terminal_bench_4__score"] is not None
assert indexed["google_ai_ultra_5x_us::gemini-4-helium"]["aa_intelligence_index__score"] is not None
assert indexed["google_ai_ultra_5x_us::gemini-4-helium"]["terminal_bench_4__score"] is not None
# AA-Omniscience v1.1 (Net Score, -100..100).
omni = [c for c in configs if c["board"] == "aa_omniscience"]
assert omni and any(c["score"] < 0 for c in omni)
assert indexed["claude_pro::claude-opus-5.5"]["aa_omniscience__score"] > 0
assert not any(c["board"] == "frontier_cs_2" for c in configs)  # retired 2026-12-26
# Archived reasoningEffort fields win over display labels, and "Max" in a Qwen model
# name never leaks into reasoning_effort when no effort suffix is declared.
assert next(c for c in configs if c["board"] == "aa_coding_agent_index" and c["model"] == "kimi-k3.1-pro")["reasoning_effort"] == "max"
assert next(c for c in configs if c["board"] == "aa_intelligence_index" and c["model"] == "qwen4-max")["reasoning_effort"] is None
assert next(c for c in configs if c["board"] == "aa_coding_agent_index" and c["model"] == "qwen3.8-max")["reasoning_effort"] is None
# Cost per task: an official API pays the board's API cost, and a point's row repeats its best configuration.
boards = read("derived/points.json")["boards"]
for board, meta in boards.items():
    kind = meta["cost_per_task"]
    assert (kind is not None) == any(c["api_cost_usd_per_task"] is not None for c in configs if c["board"] == board)
    for c in (c for c in configs if c["board"] == board and c["api_cost_usd_per_task"] is not None):
        shown = c[f"{kind}_cost_usd_per_task"]
        assert shown is not None, f"{board} mixes mean and median costs: {c['variant']}"
        restated = 1 if board in MERGED else 1.04  # an average may restate only one of its sources
        assert c["api_cost_usd_per_task"] > shown * restated if c["api_cost_basis"] == "current_list_price" else abs(c["api_cost_usd_per_task"] / shown - 1) < 1e-4
links_by_key = {(x["point_id"], x["configuration_id"]): x for x in links}
for p in points:
    official = p["billing"] == "metered" and not p["id"].startswith(("deepseek_v41_flash_offpeak", "deepseek_v41_flash_1214_offpeak"))
    for board in BOARDS:
        cost, api = p[board + "__plan_cost_usd_per_task"], p[board + "__api_cost_usd_per_task"]
        if p[board + "__score"] is not None:
            assert links_by_key[(p["id"], p[board + "__configuration_id"])]["plan_cost_usd_per_task"] == cost
        if p["unmetered"]:
            assert cost in (0, None)
        elif cost is not None:
            assert cost > 0
            if official:
                assert abs(cost / api - 1) < 0.005, (p["id"], board, cost, api)
print(f"PASS: {len(configs)} configurations preserved, {len(estimates)} efforts estimated, {len(links)} explicit mappings, exact modes, source CIs/costs and price inputs verified")
