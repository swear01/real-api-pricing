"""多来源订阅额度综合（consensus）算法。

每个 (plan_id, served_model) 单元格收集多条「额度观测」：本项目自身采用值（baseline）+ 第三方实测/估算
（Wokey、SemiAnalysis、quota-index、ModelDial 等，见 data/research/allowance-observations-*.json 与 SOURCES.md 来源登记表）。

1. 统一单位：全部换成「本项目 4 周月的 API 等值美元」（vendor 计量池按 API 标价折美元，视为与负载无关），
   周值 ×4；ModelDial/SemiAnalysis 等「平均月」（52/12 周）×12/13；30 天 ×28/30。
   采用值 token = 美元 ÷ 本项目该负载档混合价。
2. 单条权重 w = 方法 Q × 样本 S × 时效 R × 负载 M × 模型纯度 P × 核验 V：
   - Q：受控实测/多账号网关中位 1.0，额度上限实验 0.8，单账号 0.5，缩放推算 0.25，官方倍率外推 0.15；
     本项目自身采用值按置信度 high 1.0 / medium 0.8 / low 0.3（low 多为派生，不当作独立实测）。
   - S = min(1, sqrt(n/5))，n 为账号数（未知 0.6）；本项目自身 high 1 / medium 0.8 / low 0.5。
   - R = 0.5 ** (距 asOf 天数 / 45)：额度政策变动频繁，旧样本半衰。
   - M：观测负载缓存占比与本项目档位差 > 3pp 时 ×0.5（计量对缓存读的折算未知，存在系统偏差）。
   - P：观测中目标模型的价值占比（<0.6 直接剔除）；V：未在原始出处核验（转述）×0.7。
   - 下游来源（数据抄自本项目，如 aiplandiff、BenchLeader）与早于计量变更事件的观测权重为 0，只留档。
3. 独立性去重：同一 group（同一测量者/数据链）内先按权重做对数加权平均合为一条，group 权重取成员最大值
   （同一来源多条不叠加票数）。
4. 稳健合成（对数空间）：先取加权中位数 c0；偏离 c0 超过 2×（|ln| > ln2）的 group 剔除（剔除后至少留 2 组才剔）；
   余下做加权几何平均得综合值；离散度 = 加权对数标准差。
5. 置信度：≥2 个独立实测组（Q ≥ 0.8 且权重 ≥ 0.15）且离散度 ≤ 0.15 → high；离散度 ≤ 0.35 → medium；否则 low。
   只有 1 个有效 group 时不合成（保留原值与原置信度）。
"""
from __future__ import annotations

import json
import math
from datetime import date
from pathlib import Path

UNIT_TO_4W_MONTH = {
    "usd_per_week": 4.0,
    "usd_per_4w_month": 1.0,
    "usd_per_avg_month": 12.0 / 13.0,  # 平均月 = 52/12 周
    "usd_per_30d": 28.0 / 30.0,
}
METHOD_Q = {"controlled": 1.0, "gateway_median": 1.0, "ceiling_test": 0.8, "single_account": 0.5,
            "scaled": 0.25, "official_multiple": 0.15}
OWN_Q = {"high": 1.0, "medium": 0.8, "low": 0.3}
OWN_S = {"high": 1.0, "medium": 0.8, "low": 0.5}
HALF_LIFE_DAYS = 45.0
MIX_TOLERANCE = 0.03
OUTLIER_LN = math.log(2.0)
MEASURED_Q = 0.8
MEASURED_MIN_W = 0.15


def _d(s: str) -> date:
    return date.fromisoformat(s[-10:])  # 区间取结束日


def load(path: Path) -> dict:
    return json.loads(path.read_text(encoding="utf-8"))


def obs_weight(o: dict, as_of: date, our_cache: float) -> tuple[float, str]:
    """返回 (权重, 剔除原因或空串)。"""
    if o.get("downstream"):
        return 0.0, "下游（数据源自本项目）"
    if o.get("excludedReason"):
        return 0.0, o["excludedReason"]
    p = o.get("purity", 1.0)
    if p < 0.6:
        return 0.0, f"模型纯度 {p:.0%} < 60%"
    if o["method"] == "own":
        q, s = OWN_Q[o["confidence"]], OWN_S[o["confidence"]]
    else:
        q = METHOD_Q[o["method"]]
        n = o.get("n")
        s = min(1.0, math.sqrt(n / 5)) if n else 0.6
    age = max(0, (as_of - _d(o["date"])).days)
    r = 0.5 ** (age / HALF_LIFE_DAYS)
    cache = o.get("cacheShare")
    m = 0.5 if cache is not None and abs(cache - our_cache) > MIX_TOLERANCE else 1.0
    v = 1.0 if o.get("verified", True) else 0.7
    return q * s * r * m * p * v, ""


def _wmedian(pairs: list[tuple[float, float]]) -> float:
    pairs = sorted(pairs)
    tot = sum(w for _, w in pairs)
    acc = 0.0
    for x, w in pairs:
        acc += w
        if acc >= tot / 2:
            return x
    return pairs[-1][0]


def combine(observations: list[dict], as_of: date, our_cache: float) -> dict:
    """observations：已带 usd4w（4 周月美元）。返回合成结果与逐条明细。"""
    detail, groups = [], {}
    for o in observations:
        w, why = obs_weight(o, as_of, our_cache)
        detail.append({**o, "weight": round(w, 4), "excluded": why})
        if w > 0:
            groups.setdefault(o["group"], []).append((o, w))
    gl = []  # (group, ln_usd, weight, measured?)
    for g, mem in groups.items():
        wsum = sum(w for _, w in mem)
        ln = sum(w * math.log(o["usd4w"]) for o, w in mem) / wsum
        wmax = max(w for _, w in mem)
        measured = any((OWN_Q.get(o["confidence"], 0) if o["method"] == "own" else METHOD_Q[o["method"]]) >= MEASURED_Q
                       for o, _ in mem)
        gl.append([g, ln, wmax, measured])
    if len(gl) < 2:
        return {"applied": False, "groups": len(gl), "detail": detail}
    c0 = _wmedian([(ln, w) for _, ln, w, _ in gl])
    kept = [x for x in gl if abs(x[1] - c0) <= OUTLIER_LN]
    dropped = [] if len(kept) < 2 else [x[0] for x in gl if x not in kept]
    if len(kept) < 2:
        kept = gl
    W = sum(x[2] for x in kept)
    mu = sum(x[1] * x[2] for x in kept) / W
    sd = math.sqrt(sum(x[2] * (x[1] - mu) ** 2 for x in kept) / W)
    n_meas = sum(1 for x in kept if x[3] and x[2] >= MEASURED_MIN_W)
    conf = "high" if n_meas >= 2 and sd <= 0.15 else "medium" if sd <= 0.35 and n_meas >= 1 else "low"
    return {"applied": True, "usd4w": math.exp(mu), "spread": sd, "confidence": conf, "groups": len(gl),
            "kept": [(x[0], round(math.exp(x[1]), 2), round(x[2], 4)) for x in kept], "droppedGroups": dropped,
            "detail": detail}


def to_usd4w(o: dict) -> float:
    return o["value"] * UNIT_TO_4W_MONTH[o["unit"]]
