"""Turn a leaderboard's API cost per task into what the same task costs on a plan.

plan cost per task = API cost per task × (plan's real price ÷ API list price, same token mix)

A board's own cost is only ever paired with that board's own score.
"""
from __future__ import annotations

ANTHROPIC_CACHE_WRITE_FACTOR = 1.25
# Claude's own plans and API price Haiku 5.5 as 90% of tokens at list price and 10% in the
# >100K context tier, which costs 5x. Other channels are adopted at the <=100K list price.
HAIKU_TIER_FACTOR = 0.9 + 0.1 * 5


def sig(value: float) -> float:
    return float(f"{value:.6g}")


def token_cost_usd(price: dict, model: str, cached: float, fresh: float, output: float,
                   usd_per_cny: float, cache_write: bool) -> float:
    fresh_price = price["input"] * (ANTHROPIC_CACHE_WRITE_FACTOR if cache_write and model.startswith("claude") else 1)
    rate = usd_per_cny if price["currency"] == "CNY" else 1
    return (cached * price["cached"] + fresh * fresh_price + output * price["output"]) / rate


def list_price_at_mix(plan_id: str, model: str, workload: str, price: dict | None, conventions: dict) -> float | None:
    """The API list price in USD per million tokens at the token mix that the row's own price uses."""
    if not price:
        return None
    # A "measured" row has no known mix, so it is compared at the standard one.
    mix = conventions[{"anthropic": "anthropicTokenMix", "gemini": "geminiTokenMix",
                       "geminiHelium": "geminiHeliumTokenMix", "lowCache": "lowCacheTokenMix"}.get(workload, "standardTokenMix")]
    base = token_cost_usd(price, model, mix["cache"], mix.get("input", mix.get("cacheWrite")), mix["output"],
                          conventions["usdPerCny"], cache_write=workload == "anthropic")
    if model == "claude-haiku-5.5" and plan_id.startswith(("claude_", "anthropic_")):
        base *= HAIKU_TIER_FACTOR
    return base


def plan_price_ratio(real: float, list_price: float | None) -> float | None:
    """The plan's real price as a share of the API list price, both at the row's own token mix."""
    if real == 0:
        return 0.0
    return real / list_price if list_price else None


def api_cost(config: dict, prices: dict, usd_per_cny: float) -> tuple[float | None, str | None]:
    """API cost per task and where it comes from.

    Boards keep the cost of the day a model was run. When the archived token counts cost more
    at today's list price, an introductory price has ended and today's price is used. When they
    cost less, the gap is long-context pricing that the plain list price leaves out, so the
    board's figure stays.
    """
    reported = config["mean_cost_usd_per_task"]
    if reported is None:
        reported = config["median_cost_usd_per_task"]
    if reported is None:
        return None, None
    s = config["raw_record"].get("secondary", {})
    price = prices.get(config["model"])
    total, output, cached, uncached, trials = (s.get(k) for k in (
        "totalTokens", "outputTokens", "cachedInputTokens", "uncachedInputTokens", "nTrials"))
    if price and s.get("inputTokens") and s.get("nTasks"):  # Vals AI: totals over all tasks, input includes cache reads
        cached = s.get("cacheReadTokens") or 0
        now = token_cost_usd(price, config["model"], cached, max(0, s["inputTokens"] - cached), s["outputTokens"] or 0,
                             usd_per_cny, True) / 1e6 / s["nTasks"]
        if now > reported * 1.05:
            return sig(now), "current_list_price"
    elif price and all(isinstance(v, (int, float)) for v in (total, output, cached, uncached)) and trials:
        # The official Terminal-Bench board usually counts cached input inside "uncached".
        fresh = uncached - cached if abs(total - uncached - output) <= 2 else uncached
        if fresh >= 0:
            now = token_cost_usd(price, config["model"], cached, fresh, output, usd_per_cny, True) / 1e6 / trials
            if now > reported * 1.05:
                return sig(now), "current_list_price"
    return sig(reported), "reported"
