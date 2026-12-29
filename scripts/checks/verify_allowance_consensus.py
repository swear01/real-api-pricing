"""多来源额度综合算法的不变量检查（scripts/allowance_consensus.py + allowance-observations-*.json）。"""
from __future__ import annotations

import io
import math
import sys
from contextlib import redirect_stdout
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import allowance_consensus as c  # noqa: E402
import build_adopted as b  # noqa: E402

D = date(2026, 12, 19)


def o(v, g, method="gateway_median", **k):
    base = {"value": v, "unit": "usd_per_4w_month", "group": g, "method": method, "date": "2026-12-19", "n": 5}
    base.update(k)
    base["usd4w"] = c.to_usd4w(base)
    return base


# 单位换算
assert c.to_usd4w({"value": 100, "unit": "usd_per_week"}) == 400
assert abs(c.to_usd4w({"value": 1300, "unit": "usd_per_avg_month"}) - 1200) < 1e-9
# 单一有效组不合成；下游来源与纯度 < 60% 权重为 0
r = c.combine([o(100, "a"), o(500, "b", downstream=True), o(500, "c", purity=0.5)], D, 0.97)
assert not r["applied"] and r["groups"] == 1
# 同组不叠票：a 组两条 + b 组一条 → 2 组
r = c.combine([o(100, "a"), o(100, "a"), o(121, "b")], D, 0.97)
assert r["applied"] and r["groups"] == 2 and abs(r["usd4w"] - 110) < 0.5
# 偏离 >2× 的组被剔除（剔除后仍 ≥2 组）
r = c.combine([o(100, "a"), o(110, "b"), o(400, "x")], D, 0.97)
assert r["droppedGroups"] == ["x"] and r["confidence"] == "high"
# 只有两组且冲突 >2×：不剔除、给 low
r = c.combine([o(100, "a"), o(300, "b")], D, 0.97)
assert r["applied"] and r["droppedGroups"] == [] and r["confidence"] == "low"
# 时效半衰：45 天前权重减半
w_now, _ = c.obs_weight(o(1, "a"), D, 0.97)
w_old, _ = c.obs_weight(o(1, "a", date="2026-11-04"), D, 0.97)
assert math.isclose(w_old, w_now / 2, rel_tol=1e-9)

# 观测文件：asOf 与文件名日期一致（漏改会让新读数的时效算错），且没有晚于它的读数
doc = c.load(b.CONSENSUS_FILE)
assert b.CONSENSUS_FILE.stem.endswith(doc["asOf"]), f"{b.CONSENSUS_FILE.name}: asOf {doc['asOf']}"
# 文件名写成未来日期会一直盖过之后每周的新文件（以 UTC+8 的今天为准）
today = datetime.now(timezone(timedelta(hours=8))).date().isoformat()
assert doc["asOf"] <= today, f"{b.CONSENSUS_FILE.name}: dated after today ({today})"
late = [(x["plan"], x["model"], x["date"]) for x in doc["observations"] if x["date"][-10:] > doc["asOf"]]
assert not late, f"observations after asOf: {late}"

# 构建结果：每个被综合的单元格都写回 adopted 行，且值、置信度与报告一致
with redirect_stdout(io.StringIO()):
    b.main()
import csv  # noqa: E402

ADOPTED = Path(__file__).resolve().parents[2] / "data" / "adopted.csv"
rows = {(x["plan_id"], x["served_model"]): x for x in csv.DictReader(open(ADOPTED, encoding="utf-8-sig"))}
applied = 0
for key, res in b.CONSENSUS_REPORT.items():
    for d in res["detail"]:
        if d.get("downstream"):
            assert d["weight"] == 0, key
    if not res["applied"]:
        continue
    applied += 1
    blend, _ = b.consensus_blend(*key)
    row = rows[key]
    assert abs(float(row["monthly_yi"]) - round(res["usd4w"] / blend / 100, 3)) < 1e-6, key
    assert row["confidence"] == res["confidence"], key
    assert row["decision_note"].startswith("多来源综合："), key
print(f"PASS: consensus algorithm invariants; {applied} cells synthesised from {len(b.CONSENSUS_REPORT)} observed cells")
