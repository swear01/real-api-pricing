import { toTraditionalText } from "../scripts/traditional.mjs";
import test from "node:test";
import { wheelRange } from "./wheelZoom";
import { unpackData } from "./loadData";
import assert from "node:assert/strict";

test("Wheel zoom preserves cursor anchor and reversed logarithmic axis direction", () => {
  for (const range of [[1, -3], [1400, 1700]]) {
    const fraction = 0.27;
    const anchor = range[0] + (range[1] - range[0]) * fraction;
    const zoomed = wheelRange(range, fraction, -100);
    assert.ok(Math.abs(zoomed[0] + (zoomed[1] - zoomed[0]) * fraction - anchor) < 1e-9);
    assert.equal(Math.sign(zoomed[1] - zoomed[0]), Math.sign(range[1] - range[0]));
    assert.ok(Math.abs(zoomed[1] - zoomed[0]) < Math.abs(range[1] - range[0]));
    const restored = wheelRange(zoomed, fraction, 100);
    restored.forEach((n, i) => assert.ok(Math.abs(n - range[i]) < 1e-9));
  }
});
import { readdirSync, readFileSync } from "node:fs";
import { parse } from "csv-parse/sync";
import {
  matchesFeeBand,
  boardSetups,
  modelNames,
  switchBoard,
  feeBands,
  allowance,
  applyCacheRate,
  cacheScaleFactor,
  csv,
  dataDateLine,
  defaultState,
  accessLine,
  displayPlan,
  effortLabel,
  firstUrl,
  isCacheAdjustable,
  isThirdParty,
  manufacturer,
  mappingNoteLabel,
  frontierPath,
  groups,
  pareto,
  planKey,
  planSearchText,
  PLAN_SLOT,
  defaultCompare,
  price,
  priceExact,
  restore,
  rowsFor,
  apiValueLabel,
  apiValueRatio,
  barAxis,
  isScored,
  rankMetric,
  parsePick,
  pickId,
  pickedRow,
  picksOf,
  pointMappingsIndex,
  rankValue,
  tokensPerDollar,
  priceUnit,
  yiPerDollar,
  barWidth,
  type Lock,
  SEARCH_MARK_CAP,
  color,
  colorAlpha,
  modelFamilyLabel,
  searchCandidates,
  searchHits,
  searchMatches,
  serialize,
  tableRows,
  visiblePoints,
  workloadLine,
  rowPrice,
  isEstimate,
  isEstimateGroup,
  isClosedPlan,
  scoreTag,
} from "./domain";
import {
  FRONTIER_RADIUS,
  LONE_SIZE,
  fitLabel,
  segmentDistance,
  placeTextLabels,
  placementRect,
} from "./chartLabels";
import {
  boxToView,
  formatTickPrice,
  hitTest,
  homeView,
  badgeLayout,
  loneGroups,
  makeBox,
  niceStep,
  panBy,
  priceTicks,
  scoreTicks,
  toPixel,
  zoomAt,
} from "./chartScene";
import { channelColors, dotColors, luminance } from "./palette";
import { readFileSync as readConfig } from "node:fs";
import type { Group, Point, Row, SiteData, State } from "./types";
const data: SiteData = unpackData(JSON.parse(
  readFileSync(new URL("../public/data/site.json", import.meta.url), "utf8"),
));

// Completeness tests cover every adopted point, including models hidden by default.
const allState = (): State => ({ ...defaultState(), configuration: "summary", showSuperseded: true });

test("Every reasoning effort shows, also from links that kept only the best score", () => {
  assert.equal(restore("#lang=en", data).state.configuration, "all");
  const old = restore("#lang=en&config=summary", data);
  assert.equal(old.state.configuration, "all");
  assert.equal(old.warning, false);
});
test("Rare and unstated efforts share one filter value, and old links map to it", () => {
  for (const board of Object.keys(data.boards)) {
    const { effort } = boardSetups(data, board);
    const order = ["low", "medium", "high", "xhigh", "max", "other"];
    assert.deepEqual(effort, order.filter((v) => effort.includes(v)), board);
  }
  const { state, warning } = restore("#effort=persistent&effort=minimal&effort=unknown&effort=max", data);
  assert.deepEqual(state.effort, ["other", "max"]);
  assert.equal(warning, false);
  assert.equal(restore("#effort=bogus", data).warning, true);
  const shown = new Set(
    rowsFor(data, { ...state, effort: ["other"], showSuperseded: true }).filter((r) => r.mapping).map((r) => r.mapping!.reasoning_effort),
  );
  assert.ok(shown.has("persistent") && shown.has("minimal") && shown.has(null) && !shown.has("max"));
});
test("The weights filter splits every adopted model into open and closed", () => {
  const models = (weights: string[]) => new Set(visiblePoints(data, { ...allState(), weights }).map((p) => p.model));
  const open = models(["open"]);
  const closed = models(["closed"]);
  assert.ok(open.has("glm-5.4") && open.has("deepseek-v4.1-flash-1214") && open.has("hy4"));
  assert.ok(closed.has("gpt-6.3-astra") && closed.has("qwen3.8-max") && closed.has("step-5"));
  assert.ok([...open].every((m) => !closed.has(m)));
  assert.equal(open.size + closed.size, models([]).size);
  assert.deepEqual(restore(serialize({ ...allState(), weights: ["open"] }), data).state.weights, ["open"]);
  // A custom model of unknown origin belongs to neither side.
  const custom = { ...data, points: [{ ...data.points[0], open_weights: undefined }] };
  for (const v of ["open", "closed"]) assert.equal(visiblePoints(custom, { ...allState(), weights: [v] }).length, 0);
});
test("Packed website mappings restore every original field without data loss", () => {
  const raw = JSON.parse(readFileSync(new URL("../../derived/benchmark-points.json", import.meta.url), "utf8"));
  // Website-only display fields (translations, provenance inherited from the
  // shared configuration) are added on top of the original mapping records.
  assert.deepEqual(
    data.mappings.map(
      ({
        source_en: _se,
        archive: _a,
        archive_url: _au,
        checked_at: _c,
        board_label: _b,
        record_note_zh: _rz,
        record_note_en: _re,
        sources: _s,
        ...m
      }) => m,
    ),
    raw,
  );
});
test("Anthropic workload line prices the input share as cache writes", () => {
  const p = { workload: "anthropic" } as Point;
  const m = data.conventions.anthropicTokenMix;
  assert.equal(m.cache + m.cacheWrite + m.output, 1);
  assert.equal(
    workloadLine(p, data.conventions, "zh"),
    "用量比例：快取讀取 97% · 快取寫入 2.5% · 輸出 0.5%",
  );
  assert.equal(
    workloadLine(p, data.conventions, "en"),
    "Token mix: 97% cache read · 2.5% cache write · 0.5% output",
  );
  const api = data.points.find((q) => q.id === "anthropic_opus55_api::claude-opus-5.5");
  assert.equal(api?.workload, "anthropic");
  assert.ok(workloadLine(api!, data.conventions, "zh").includes("快取寫入"));
});
test("Gemini workload line applies 94% cache mix to active Gemini subscriptions while leaving APIs standard and 3.6 Flash lowCache", () => {
  const m = data.conventions.geminiTokenMix!;
  assert.ok(m);
  assert.equal(m.cache + m.input + m.output, 1);
  const p = { workload: "gemini" } as Point;
  assert.equal(
    workloadLine(p, data.conventions, "zh"),
    "用量比例：快取讀取 94% · 輸入 5.5% · 輸出 0.5%",
  );
  assert.equal(
    workloadLine(p, data.conventions, "en"),
    "Token mix: 94% cache read · 5.5% input · 0.5% output",
  );
  const ultraNeon = data.points.find((q) => q.id === "google_ai_ultra_20x_us::gemini-4-neon");
  assert.equal(ultraNeon?.workload, "gemini");
  assert.equal(ultraNeon?.confidence, "high");
  const legacy36 = data.points.find((q) => q.id === "google_ai_pro_us::gemini-3.6-flash");
  if (legacy36) assert.equal(legacy36.workload, "lowCache");
  const neonApi = data.points.find((q) => q.id === "google_ai_neon_api::gemini-4-neon");
  assert.equal(neonApi?.workload, "standard");
});
test("Gemini Helium workload line applies independent 90% cache mix", () => {
  const m = data.conventions.geminiHeliumTokenMix!;
  assert.ok(m);
  assert.equal(m.cache + m.input + m.output, 1);
  assert.equal(m.cache, 0.9);
  const p = { workload: "geminiHelium" } as Point;
  assert.equal(
    workloadLine(p, data.conventions, "zh"),
    "用量比例：快取讀取 90% · 輸入 9.5% · 輸出 0.5%",
  );
  assert.equal(
    workloadLine(p, data.conventions, "en"),
    "Token mix: 90% cache read · 9.5% input · 0.5% output",
  );
  const ultraHelium = data.points.find((q) => q.id === "google_ai_ultra_5x_us::gemini-4-helium");
  assert.equal(ultraHelium?.workload, "geminiHelium");
  assert.equal(ultraHelium?.confidence, "medium");
  const proHelium = data.points.find((q) => q.id === "google_ai_pro_us::gemini-4-helium")!;
  assert.equal(proHelium.workload, "geminiHelium");
  assert.deepEqual(proHelium.list_price, {
    cached: 0.075,
    input: 1.5,
    output: 7.5,
    currency: "USD",
  });
  const ultra20Helium = data.points.find((q) => q.id === "google_ai_ultra_20x_us::gemini-4-helium")!;
  assert.equal(ultra20Helium.workload, "geminiHelium");
  // Helium shares the Neon pool: allowance follows the same plan's Neon row by blended price.
  for (const helium of [proHelium, ultraHelium!, ultra20Helium]) {
    const neon = data.points.find((q) => q.id === helium.id.replace("helium", "neon"))!;
    assert.ok(Math.abs(helium.monthly_yi! / neon.monthly_yi! - 0.381 / 0.2475) < 1e-3);
  }
  assert.equal(ultra20Helium.confidence, "medium");
  assert.ok(ultraHelium?.list_price);
  assert.ok(ultra20Helium.list_price);

  // At 90% cache (baseline), Helium allowance/price stay unchanged while custom blend reflects 90%.
  assert.equal(cacheScaleFactor(proHelium, data.conventions, 0.9), 1);
  const at90 = applyCacheRate(data, 0.9);
  const proAt90 = at90.data.points.find((q) => q.id === proHelium.id)!;
  assert.equal(proAt90.monthly_yi, proHelium.monthly_yi);
  assert.equal(proAt90.real_usd_per_mtok, proHelium.real_usd_per_mtok);
  assert.equal(proAt90.list_blended_usd_per_mtok, 0.2475);

  // At 80% cache (80/19.5/0.5), blended rate rises $0.2475 -> $0.39/MTok.
  const expectedFactor = 0.39 / 0.2475;
  const factor80 = cacheScaleFactor(proHelium, data.conventions, 0.8)!;
  assert.ok(Math.abs(factor80 - expectedFactor) < 1e-12);
  const at80 = applyCacheRate(data, 0.8);
  const proAt80 = at80.data.points.find((q) => q.id === proHelium.id)!;
  assert.ok(Math.abs(proAt80.monthly_yi! - proHelium.monthly_yi! / expectedFactor) < 1e-4);
  assert.ok(
    Math.abs(proAt80.real_usd_per_mtok - proHelium.real_usd_per_mtok * expectedFactor) < 1e-6,
  );
  assert.equal(proAt80.list_blended_usd_per_mtok, 0.39);
});
test("Monthly fee bands have exact non-overlapping boundaries and preserve all eligible allowances", () => {
  for (const [fee, expected] of [
    [0, "0-30"],
    [30, "0-30"],
    [30.01, "30-100"],
    [99.99, "30-100"],
    [100, "30-100"],
    [300, "100-300"],
    [300.01, undefined],
  ] as const) {
    assert.deepEqual(
      feeBands.filter((b) => matchesFeeBand(fee, b.id)).map((b) => b.id),
      expected ? [expected] : [],
    );
  }
  assert.equal(matchesFeeBand(null, "0-30"), false);
  const s = { ...allState(), view: "allowance" as const };
  const all = visiblePoints(data, s);
  const split = feeBands.flatMap((b) =>
    visiblePoints(data, { ...s, feeBand: b.id }),
  );
  assert.equal(new Set(split.map((p) => p.id)).size, split.length);
  assert.deepEqual(
    new Set(split.map((p) => p.id)),
    new Set(
      all
        .filter(
          (p) => p.price_usd !== null && p.price_usd >= 0 && p.price_usd <= 300,
        )
        .map((p) => p.id),
    ),
  );
  const filtered = { ...s, feeBand: "100-300" };
  assert.equal(restore(serialize(filtered), data).state.feeBand, "100-300");
  assert.equal(
    visiblePoints(data, { ...filtered, view: "price" }).length,
    data.points.length,
  );
});
const adopted = parse(
  readFileSync(new URL("../../data/adopted.csv", import.meta.url), "utf8"),
  { columns: true, skip_empty_lines: true, bom: true },
) as Record<string, string>[];
test("All source point values and stable IDs survive the adapter, including null API fees", () => {
  assert.equal(data.points.length, adopted.length);
  assert.equal(new Set(data.points.map((p) => p.id)).size, adopted.length);
  for (const a of adopted) {
    const p = data.points.find(
      (p) => p.id === `${a.plan_id}::${a.served_model}`,
    )!;
    assert.ok(p);
    assert.equal(p.real_usd_per_mtok, Number(a.real_usd_per_mtok));
    assert.equal(p.price_usd, a.price_usd === "" ? null : Number(a.price_usd));
    assert.equal(
      p.monthly_tokens,
      a.monthly_tokens === "" ? null : Number(a.monthly_tokens),
    );
  }
});
test("DeepSeek V4.1 Flash uses official USD off-peak and peak API prices", () => {
  const offPeak = data.points.find((p) => p.id === "deepseek_v41_flash_1214_offpeak::deepseek-v4.1-flash-1214")!;
  const peak = data.points.find((p) => p.id === "deepseek_v41_flash_1214_peak::deepseek-v4.1-flash-1214")!;
  // Standard mix 97/2.5/0.5 × list $0.006/$0.30/$1.20 = $0.01932 peak; off-peak is half.
  assert.equal(offPeak.real_usd_per_mtok, 0.00966);
  assert.equal(peak.real_usd_per_mtok, 0.01932);
});
test("Step Plan CN uses official Credit pools and CNY list prices", (t) => {
  const mini35 = data.points.find((p) => p.id === "stepfun_mini_cn::step-3.5-flash");
  if (!mini35) {
    t.skip("retired step-3.5-flash removed");
    return;
  }
  const max37 = data.points.find((p) => p.id === "stepfun_max_cn::step-3.7-flash")!;
  const maxOld37 = data.points.find((p) => p.id === "stepfun_max_old_cn::step-3.7-flash")!;
  const plusStep5Off = data.points.find((p) => p.id === "stepfun_plus_cn_offpeak::step-5")!;
  const plusStep5Peak = data.points.find((p) => p.id === "stepfun_plus_cn_peak::step-5")!;
  // Low-cache mix 85/14.5/0.5 × ¥0.14/¥0.70/¥2.10 = ¥0.231/MTok against the ¥400 credit pool.
  assert.equal(mini35.monthly_yi, 17.316);
  // ¥49 ÷ 6.7787 = $7.2285 over 1,731.6 MTok, stored at full precision, shown short.
  assert.equal(mini35.real_usd_per_mtok, 0.0041744772);
  assert.equal(price(mini35.real_usd_per_mtok), "$0.00417");
  assert.equal(mini35.channel, "StepFun");
  assert.equal(max37.monthly_yi, 429.415);
  assert.equal(maxOld37.monthly_yi, 858.83);
  // Step 5 uses standard mix 97/2.5/0.5 × ¥0.70/¥7/¥20 = ¥0.954/MTok (peak = 2x burn).
  assert.equal(plusStep5Off.monthly_yi, 16.771);
  assert.equal(plusStep5Peak.monthly_yi, 8.386);
  assert.equal(accessLine(mini35), "StepFun");
});
test("Devin Pro SWE-2 is an unmetered $0 point that joins and leads a board frontier on a dedicated slot when scored", (t) => {
  const p = data.points.find((p) => p.id === "devin_pro::swe-2");
  if (!p) {
    t.skip("unmetered $0 points removed");
    return;
  }
  assert.equal(p.real_usd_per_mtok, 0);
  assert.equal(p.unmetered, true);
  assert.equal(p.promo_until, null);
  assert.equal(p.monthly_yi, null);
  assert.equal(p.channel, "Devin");
  assert.equal(accessLine(p), "Devin");
  // SWE-2 has no official TB 4.1 score yet (its prior self-report was TB 4.0), so
  // verify the dedicated $0 frontier slot using a synthetic score mapping.
  const synthetic = {
    ...data,
    mappings: [
      ...data.mappings,
      {
        point_id: p.id,
        board: "terminal_bench_4",
        configuration_id: "synthetic:swe-2-tb41",
        variant: "Devin - SWE-2 [synthetic]",
        score: 27.3,
        score_is_estimated: null,
        score_is_self_reported: true,
        agent_harness: "Devin",
        reasoning_effort: null,
        service_mode: null,
        score_low: null,
        score_high: null,
        mean_cost_usd_per_task: null,
        median_cost_usd_per_task: null,
        source: "https://example.com/swe-2",
        mapping_kind: "agent_configuration_reference",
        mapping_confidence: "low",
        mapping_note: "Exact served-model reference only; product harness and quota-measurement effort are unverified. Not a benchmark measurement of this subscription or API channel. Vendor self-reported score, not an official leaderboard run.",
        quota_effort_matched: null,
      },
    ],
  };
  const rows = rowsFor(synthetic, { ...allState(), board: "terminal_bench_4" });
  const gs = groups(rows);
  const zero = gs.find((g) => g.price === 0)!;
  assert.ok(zero, "unmetered group is plotted");
  assert.ok(zero.plotPrice > 0 && zero.plotPrice < Math.min(...gs.filter((g) => g.price > 0).map((g) => g.price)));
  assert.equal(zero.rows[0].mapping?.score_is_self_reported, true);
  const front = pareto(gs);
  assert.equal(front[0].key, zero.key);
  assert.ok(front.every((g, i) => i === 0 || g.price > 0));
  // Allowance ranking has no token denominator for it; price ranking keeps it.
  assert.ok(!rowsFor(data, { ...allState(), view: "allowance" }).some((r) => r.point.id === p.id));
  assert.ok(rowsFor(data, { ...allState(), view: "price" }).some((r) => r.point.id === p.id));
});
test.skip("DeepSWE keeps effort levels and vendor provenance through the adapter", () => {
  const state = { ...allState(), board: "deepswe_1_1", configuration: "all" as const };
  const rows = rowsFor(data, state);
  const astra = rows.filter((r) => r.point.id === "chatgpt_plus::gpt-6-astra");
  assert.equal(astra.length, 5);
  assert.equal(astra.reduce((best, r) => r.score! > best.score! ? r : best).mapping?.reasoning_effort, "xhigh");
  const low = rowsFor(data, { ...state, effort: ["low"] });
  assert.equal(low.filter((r) => r.point.id === "chatgpt_plus::gpt-6-astra").length, 1);
  const deepseek = rows.find((r) => r.point.id === "opencode_go::deepseek-v4.1-flash-1214")!;
  assert.equal(deepseek.score, 74.2);
  assert.equal(deepseek.mapping?.score_is_self_reported, true);
  assert.equal(deepseek.mapping?.agent_harness, "mini-SWE");
});
test("OpenCode Go DeepSeek V4.1 Flash uses the $100 per-model limit", () => {
  const p = data.points.find((p) => p.id === "opencode_go::deepseek-v4.1-flash-1214")!;
  // $100 / ($0.003*0.97 + $0.15*0.025 + $0.60*0.005) = 10,351.97M tokens.
  assert.equal(p.monthly_yi, 103.52);
  assert.equal(p.real_usd_per_mtok, 0.00096599691);
});
test("OpenCode Go includes paid Kimi and MiniMax models at standard workload", () => {
  const kimi = data.points.find((p) => p.id === "opencode_go::kimi-k3.1-pro")!;
  const minimax = data.points.find((p) => p.id === "opencode_go::minimax-m3.1-flash")!;
  // $60 / ($0.20*0.97 + $2.0*0.025 + $10.0*0.005) = 204.08M -> 2.041 亿.
  assert.equal(kimi.monthly_yi, 2.041);
  assert.equal(minimax.monthly_yi, 9.39);
  assert.equal(kimi.real_usd_per_mtok, 0.04899559);
  assert.equal(minimax.real_usd_per_mtok, 0.010649627);
});
test("Command Code GOAT DeepSeek V4.1 Flash uses the full $100 monthly pool", () => {
  const p = data.points.find((p) => p.id === "command_code_goat::deepseek-v4.1-flash-1214")!;
  // min($100 pool, $100 allowance) ÷ off-peak (97/2.5/0.5 × $0.003/$0.15/$0.60 = $0.00966/MTok).
  assert.equal(p.monthly_yi, 103.52);
  assert.equal(price(p.real_usd_per_mtok), "$0.00097");
});
test("Credit plans divide their pool by the published rates", () => {
  const yi = (id: string) => data.points.find((p) => p.id === id)!.monthly_yi;
  // 2,000 credits ÷ (97% × 0.70 + 2.5% × 33.98 + 0.5% × 137 = 2.2135 credits/MTok).
  assert.equal(yi("workbuddy_standard_cn::deepseek-v4.1-flash-1214"), 9.035);
  assert.equal(yi("volcengine_coding_pro_cn::kimi-k3.1-pro"), 3);
});
test("Default selection includes every adopted point, including unscored models", () => {
  const rows = rowsFor(data, allState());
  assert.equal(new Set(rows.map((r) => r.point.id)).size, data.points.length);
  assert.ok(rows.some((r) => r.score === null));
});
test("All boards preserve all references; optional summary takes only matching maximum", () => {
  for (const board of Object.keys(data.boards)) {
    const s = { ...allState(), board, configuration: "all" as const };
    const rows = rowsFor(data, s);
    assert.equal(
      rows.filter((r) => r.mapping).length,
      data.mappings.filter((m) => m.board === board).length,
    );
    const summary = rowsFor(data, { ...s, configuration: "summary" });
    assert.equal(summary.length, data.points.length);
    for (const r of summary) {
      const originals = rows.filter(
        (rr) => rr.point.id === r.point.id && rr.score !== null && !isEstimate(rr.mapping),
      );
      assert.equal(
        r.score,
        originals.length ? Math.max(...originals.map((rr) => rr.score!)) : null,
      );
    }
  }
});
test("Channels and model developers are separate, and filter dimensions intersect", () => {
  const s = {
    ...allState(),
    vendors: ["DeepSeek"],
    channels: ["OpenCode"],
    billing: ["subscription"],
  };
  const ps = visiblePoints(data, s);
  assert.ok(ps.length);
  assert.ok(
    ps.every((p) => p.vendor === "DeepSeek" && p.channel === "OpenCode"),
  );
  assert.equal(
    visiblePoints(data, { ...s, confidence: ["not-present"] }).length,
    0,
  );
});
test("Empty model selection stays empty; null selection means all; individual selection is exact", () => {
  assert.equal(rowsFor(data, { ...allState(), selected: [] }).length, 0);
  const id = data.points[0].id;
  assert.deepEqual(
    [
      ...new Set(
        rowsFor(data, { ...allState(), selected: [id] }).map(
          (r) => r.point.id,
        ),
      ),
    ],
    [id],
  );
});
test("Monthly allowance excludes APIs, preserves unscored subscriptions and does not duplicate configurations", () => {
  const rows = rowsFor(data, { ...allState(), view: "allowance" });
  assert.equal(
    rows.length,
    data.points.filter((p) => p.billing !== "metered" && p.monthly_yi !== null)
      .length,
  );
  assert.ok(rows.every((r) => r.point.billing !== "metered"));
  assert.equal(new Set(rows.map((r) => r.point.id)).size, rows.length);
});
test("Harness/effort/mode filters constrain scores without silently losing unscored plans", () => {
  const rows = rowsFor(data, {
    ...allState(),
    board: "aa_coding_agent_index",
    harness: ["Codex"],
    effort: ["xhigh"],
  });
  assert.equal(new Set(rows.map((r) => r.point.id)).size, data.points.length);
  assert.ok(rows.some((r) => r.mapping));
  assert.ok(
    rows
      .filter((r) => r.mapping)
      .every(
        (r) =>
          r.mapping!.agent_harness === "Codex" &&
          r.mapping!.reasoning_effort === "xhigh",
      ),
  );
});
const point = (id: string, price: number): Point => ({
  ...data.points[0],
  id,
  real_usd_per_mtok: price,
});
const row = (id: string, price: number, score: number | null): Row => ({
  key: id,
  point: point(id, price),
  score,
  mapping: null,
  price,
  unit: "mtok",
});
test("Strict dominance retains both identical plans and drops equal-price lower scores/equal-score dearer plans", () => {
  const rows = [
    row("a", 1, 10),
    row("b", 1, 10),
    row("c", 1, 9),
    row("d", 2, 10),
    row("e", 3, 12),
    row("f", 0.5, null),
  ];
  const gs = groups(rows);
  assert.equal(gs.length, 4);
  const front = pareto(gs);
  assert.deepEqual(
    front.flatMap((g) => g.rows.map((r) => r.key)),
    ["a", "b", "e"],
  );
});
test("All board frontiers agree with independent pairwise dominance", () => {
  for (const board of Object.keys(data.boards)) {
    const gs = groups(rowsFor(data, { ...allState(), board }));
    const expected = gs.filter(
      (g) =>
        !gs.some(
          (other) =>
            other.price <= g.price &&
            other.score >= g.score &&
            (other.price < g.price || other.score > g.score),
        ),
    );
    assert.deepEqual(
      pareto(gs)
        .map((g) => g.key)
        .sort(),
      expected.map((g) => g.key).sort(),
    );
  }
});
test("Frontier endpoints extend cheapest score right and highest score left on reversed log axis", () => {
  const f = pareto(groups([row("cheap", 1, 10), row("best", 3, 12)]));
  assert.deepEqual(frontierPath(f, 0.1, 10), {
    x: [0.1, 1, 3, 10],
    y: [10, 10, 12, 12],
  });
  assert.deepEqual(frontierPath([], 1, 2), { x: [], y: [] });
});
test("Share links round-trip language, board, exact empty selection and all view settings", () => {
  const s = {
    ...allState(),
    configuration: "all" as const,
    lang: "zh" as const,
    view: "allowance" as const,
    selected: [],
    board: "aa_coding_agent_index",
    channels: ["SpaceXAI", "OpenAI"],
    labels: "all" as const,
    frontier: false,
    query: "Luna / 中文 mix",
    direction: "desc" as const,
  };
  const hash = serialize(s);
  assert.ok(!hash.includes("%7B"), "short params, not a JSON blob");
  const restored = restore(hash, data);
  assert.deepEqual(restored.state, s);
  assert.equal(restored.warning, false);
});
test("Compare slots round-trip through the hash, including a plan-only and an empty slot", () => {
  const p = data.points.find(
    (q) => q.billing !== "metered" && q.monthly_yi !== null,
  )!;
  const cmp = [p.id, PLAN_SLOT + planKey(p), ""];
  const s = {
    ...allState(),
    view: "allowance" as const,
    layout: "compare" as const,
    compare: cmp,
  };
  const restored = restore(serialize(s), data);
  assert.equal(restored.warning, false);
  assert.deepEqual(restored.state.compare, cmp);
  // An untouched added slot serializes as a lone cmp= and restores the same.
  const empty = restore(serialize({ ...s, compare: ["", "", ""] }), data);
  assert.equal(empty.warning, false);
  assert.deepEqual(empty.state.compare, ["", "", ""]);
});
test("The comparison opens with ticked plans, else with one model on several channels", () => {
  const mappings = new Map<string, typeof data.mappings>();
  for (const m of data.mappings.filter((x) => x.board === "aa_intelligence_index"))
    mappings.set(m.point_id, [...(mappings.get(m.point_id) ?? []), m]);
  const points = rowsFor(data, { ...defaultState(), view: "allowance" }).map((r) => r.point);
  const example = defaultCompare(points, mappings, []).map((id) => points.find((p) => p.id === id)!);
  assert.ok(example.length >= 2);
  assert.equal(new Set(example.map((p) => p.model)).size, 1);
  assert.equal(new Set(example.map((p) => p.channel)).size, example.length);
  for (const p of example)
    assert.ok(points.every((q) => q.model !== p.model || q.channel !== p.channel || q.price_usd! >= p.price_usd!));
  const ticked = [points[3].id, `${points[5].id}|high`];
  assert.deepEqual(defaultCompare(points, mappings, ticked), [points[3].id, points[5].id]);
  assert.deepEqual(defaultCompare([], mappings, ticked), []);
  const lone = points.filter((p) => p.model === example[0].model && p.channel === example[0].channel);
  assert.equal(defaultCompare(lone, mappings, []).length, Math.min(3, lone.length));
});
test("Default state serializes to a minimal hash and selection states stay distinct", () => {
  assert.equal(serialize(defaultState()), "#lang=en");
  const ids = [data.points[0].id, data.points[1].id];
  assert.deepEqual(
    restore(serialize({ ...defaultState(), selected: ids }), data).state
      .selected,
    ids,
  );
  assert.deepEqual(
    restore(serialize({ ...defaultState(), selected: [] }), data).state
      .selected,
    [],
  );
  assert.equal(
    restore(serialize({ ...defaultState(), frontier: false }), data).state
      .frontier,
    false,
  );
  assert.equal(
    restore(serialize(defaultState()), data).state.selected,
    null,
  );
});
test("Legacy #s=<json> share links still restore with the same validation", () => {
  const legacy =
    "#s=" +
    encodeURIComponent(
      JSON.stringify({ v: 1, view: "price", channels: ["Cursor"] }),
    );
  const restored = restore(legacy, data);
  assert.equal(restored.warning, false);
  assert.equal(restored.state.view, "price");
  assert.deepEqual(restored.state.channels, ["SpaceXAI"]);
});
test("Share links using the old xAI name map to SpaceXAI without a warning", () => {
  const restored = restore("#channels=xAI&vendors=xAI", data);
  assert.equal(restored.warning, false);
  assert.deepEqual(restored.state.channels, ["SpaceXAI"]);
  assert.deepEqual(restored.state.vendors, ["SpaceXAI"]);
  const legacy =
    "#s=" + encodeURIComponent(JSON.stringify({ v: 1, channels: ["xAI"] }));
  const restoredLegacy = restore(legacy, data);
  assert.equal(restoredLegacy.warning, false);
  assert.deepEqual(restoredLegacy.state.channels, ["SpaceXAI"]);
});
test("The full-table view round-trips and keeps the chart's per-configuration rows", () => {
  const restored = restore("#lang=en&view=table", data);
  assert.equal(restored.warning, false);
  assert.equal(restored.state.view, "table");
  assert.equal(serialize(restored.state), "#lang=en&view=table");
  const all = { ...allState(), configuration: "all" as const };
  assert.deepEqual(
    rowsFor(data, { ...all, view: "table" }).map((r) => r.key),
    rowsFor(data, all).map((r) => r.key),
  );
});
test("Unknown enum values in a short link warn and fall back to defaults", () => {
  const restored = restore("#lang=zh&view=nope", data);
  assert.equal(restored.warning, true);
  assert.equal(restored.state.view, "pareto");
  assert.equal(restored.state.lang, "zh");
  assert.equal(restore("#board=__proto__", data).warning, true);
  assert.equal(restore("#board=__proto__", data).state.board, "aa_intelligence_index");
});
test("Invalid saved values are ignored with notice; explicit language overrides local preference", () => {
  const s = {
    ...allState(),
    selected: [data.points[0].id, "removed-id"],
    channels: ["removed-channel"],
    board: "__proto__",
  };
  const result = restore(serialize(s), data, "zh");
  assert.equal(result.warning, true);
  assert.equal(result.state.lang, "en");
  assert.equal(result.state.board, "aa_intelligence_index");
  assert.deepEqual(result.state.selected, [data.points[0].id]);
  assert.deepEqual(result.state.channels, []);
  assert.equal(restore("#s=%notjson", data).warning, true);
  assert.equal(restore("", data, "zh").state.lang, "zh");
});
test("Table search, numeric ordering and CSV reflect the entire selected table rather than a page", () => {
  const s = {
    ...allState(),
    query: "Luna",
    sort: "allowance",
    direction: "desc" as const,
  };
  const rs = tableRows(rowsFor(data, s), s);
  assert.ok(rs.length);
  assert.ok(rs.every((r) => r.point.label.includes("Luna")));
  assert.ok(rs[0].point.monthly_yi! >= rs.at(-1)!.point.monthly_yi!);
  const exported = parse(csv(rs, "en"), { bom: true, columns: true }) as Record<
    string,
    string
  >[];
  assert.equal(exported.length, rs.length);
  assert.equal(
    Number(exported[0]["Real price USD/MTok"]),
    rs[0].point.real_usd_per_mtok,
  );
});
test("Third-party access lines put the reseller before the model manufacturer", () => {
  const muse = data.points.find(
    (p) => p.vendor === "Muse" && p.channel === "OpenCode",
  )!;
  const glm = data.points.find(
    (p) => p.vendor === "Zhipu" && p.channel === "Zhipu",
  )!;
  assert.equal(manufacturer("Muse"), "Meta");
  assert.equal(isThirdParty(muse), true);
  assert.equal(accessLine(muse), "OpenCode | Meta");
  assert.equal(isThirdParty(glm), false);
  assert.equal(accessLine(glm), "Zhipu");
  const step = data.points.find(
    (p) => p.vendor === "StepFun" && p.channel === "Command Code",
  )!;
  assert.equal(step.model_display.includes("Step"), true);
  assert.equal(accessLine(step), "Command Code | StepFun");
});
test("Language conversion only changes display units and labels", () => {
  const p = { ...data.points[0], monthly_yi: 77.37 };
  assert.equal(allowance(p, "en"), "7.7 B");
  assert.equal(allowance(p, "zh"), "77.4 億");
  assert.equal(
    displayPlan("GLM (老客 ¥149) 闲时", "en"),
    "GLM v2 Off-peak",
  );
  // Every archived reasoning-effort level has a Chinese label.
  for (const e of new Set(data.configurations.map((c) => c.reasoning_effort)))
    if (e !== null) assert.notEqual(effortLabel(e, "zh"), e, `${e} is translated`);
  assert.equal(effortLabel("xhigh", "zh"), "超高");
  assert.equal(effortLabel("max", "en"), "Max");
  assert.equal(effortLabel(null, "zh"), null);
});
test("Chart names never overlap each other and leave the plot rather than collide", () => {
  const box = { left: 60, top: 20, right: 660, bottom: 420, width: 600, height: 400 };
  const group = (id: string, name: string): Group => {
    const r = row(id, 0.01, 1500);
    r.point = { ...r.point, model_display: name };
    return { key: id, price: 0.01, plotPrice: 0.01, score: 1500, rows: [r] };
  };
  const place = (
    spots: { x: number; y: number }[],
    names: string[],
    area = box,
  ) => {
    const gs = names.map((n, i) => group(`g${i}`, n));
    const markers = gs.map((g, i) => ({
      key: g.key,
      x: spots[i].x,
      y: spots[i].y,
      r: FRONTIER_RADIUS,
    }));
    const anchors = new Map(markers.map((m) => [m.key, m]));
    const placements = placeTextLabels(gs, anchors, markers, area, false);
    const rects = placements.map((p) => {
      const m = anchors.get(p.key)!;
      return placementRect(p, m.x, m.y);
    });
    return { placements, rects, markers };
  };
  const names = [
    "Claude Opus 5",
    "GPT 5.6 Luna",
    "GLM 5.3 Flash",
    "DeepSeek V4 Flash",
    "Kimi K3",
    "月之暗面 K2.7 标准",
  ];
  const spread = names.map((_, i) => ({ x: 120 + i * 95, y: 80 + (i % 3) * 90 }));
  const wide = place(spread, names);
  assert.equal(wide.placements.length, names.length);
  wide.rects.forEach((a, i) => {
    assert.ok(a.left >= box.left && a.right <= box.right, `${i} inside x`);
    assert.ok(a.top >= box.top && a.bottom <= box.bottom, `${i} inside y`);
    wide.rects.slice(i + 1).forEach((b) => {
      const overlap =
        a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
      assert.ok(!overlap, "names must not overlap");
    });
    // The name stays beside its own marker instead of floating away.
    const m = wide.markers[i];
    assert.ok(
      Math.hypot(
        Math.min(Math.abs(a.left - m.x), Math.abs(a.right - m.x)),
        Math.min(Math.abs(a.top - m.y), Math.abs(a.bottom - m.y)),
      ) <= FRONTIER_RADIUS + 60,
    );
  });
  // With no room left, names are dropped instead of stacked on each other.
  const tight = { left: 0, top: 0, right: 220, bottom: 90, width: 220, height: 90 };
  const crowded = place(
    names.map((_, i) => ({ x: 100 + (i % 2) * 10, y: 40 + i * 6 })),
    names,
    tight,
  );
  assert.ok(crowded.placements.length < names.length);
  crowded.rects.forEach((a, i) =>
    crowded.rects.slice(i + 1).forEach((b) => {
      const overlap =
        a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
      assert.ok(!overlap, "crowded names must not overlap");
    }),
  );
});
test("Labels yield to ordinary points when every candidate slot is occupied", () => {
  const r = row("blocked", 0.01, 1500);
  r.point = { ...r.point, model_display: "Claude Opus 5" };
  const g: Group = { key: r.key, price: 0.01, plotPrice: 0.01, score: 1500, rows: [r] };
  const anchor = { key: g.key, x: 120, y: 100, r: FRONTIER_RADIUS };
  const dots = [];
  for (let x = 6; x < 240; x += 12)
    for (let y = 6; y < 200; y += 12)
      dots.push({ key: `dot-${x}-${y}`, x, y, r: 6 });
  assert.deepEqual(placeTextLabels([g], new Map([[g.key, anchor]]), dots,
    { left: 0, top: 0, right: 240, bottom: 200, width: 240, height: 200 }, false), []);
});
test("Labels clear the visible frontier including its horizontal extension", () => {
  const r = row("opus", 0.01, 1500);
  r.point = { ...r.point, model_display: "Claude Opus 5.6" };
  const g: Group = { key: r.key, price: 0.01, plotPrice: 0.01, score: 1500, rows: [r] };
  const a = { key: g.key, x: 380, y: 100, r: FRONTIER_RADIUS };
  const box = { left: 0, top: 0, right: 400, bottom: 200, width: 400, height: 200 };
  const place = (line: { x: number; y: number }[]) =>
    placeTextLabels([g], new Map([[g.key, a]]), [a], box, true, "zh", undefined, line)[0];
  assert.equal(place([]).ay, 0);
  const label = place([{ x: -500, y: a.y }, a]);
  assert.ok(Math.abs(label.ay) > label.height / 2 + 4);
});

test("Third-party labels reserve room for the maker mini-logo", () => {
  const box = { left: 0, top: 0, right: 400, bottom: 240, width: 400, height: 240 };
  const make = (channel: string, vendor: string, name: string): Group => {
    const r = row(`${channel}-${vendor}-${name}`, 0.01, 1500);
    r.point = { ...r.point, channel, vendor, model_display: name };
    return { key: r.key, price: 0.01, plotPrice: 0.01, score: 1500, rows: [r] };
  };
  const place = (g: Group) => {
    const anchor = { key: g.key, x: 200, y: 120, r: FRONTIER_RADIUS };
    return placeTextLabels([g], new Map([[g.key, anchor]]), [anchor], box, false)[0];
  };
  const first = place(make("Zhipu", "Zhipu", "GLM 5.3 Flash"));
  const third = place(make("Factory", "Zhipu", "GLM 5.3 Flash"));
  assert.equal(first.maker, null);
  assert.equal(third.maker, "Zhipu");
  // Desktop label: 12px logo + 4px gap on top of the first-party width.
  assert.equal(third.width, first.width + 16);
  // The same long name truncates earlier once logo room is reserved.
  const long = "GLM 5.3 Flash Ultra Max Pro Turbo Extended Edition";
  assert.ok(fitLabel(long, false, true).length < fitLabel(long, false).length);
});
test("Chart search AND-matches plan, channel and model fields and dedupes points", () => {
  const gs = groups(
    rowsFor(data, { ...allState(), board: "arena_code", configuration: "all" }),
  );
  // Multi-token AND is order-independent: the plan tier and vendor must both hit.
  const forward = searchMatches(gs, "kimi 199", "en");
  const backward = searchMatches(gs, "199 kimi", "en");
  const expectedKimi199 = [
    ...new Set(
      gs
        .flatMap((g) => g.rows)
        .filter((r) => r.point.channel === "Kimi" && r.point.plan.includes("199"))
        .map((r) => r.point.id),
    ),
  ].sort();
  assert.ok(expectedKimi199.includes("kimi_allegretto_cn::kimi-k3"));
  assert.ok(expectedKimi199.includes("kimi_pro_cn::kimi-k3"));
  assert.deepEqual(forward.map((r) => r.point.id).sort(), expectedKimi199);
  assert.deepEqual(
    backward.map((r) => r.point.id).sort(),
    forward.map((r) => r.point.id).sort(),
  );
  // Cross-field hits: localized plan name, channel and model slug.
  const allegretto = searchMatches(gs, "Allegretto", "en");
  assert.ok(allegretto.length);
  assert.ok(allegretto.every((r) => r.point.plan_en === "Kimi Allegretto"));
  const opencode = searchMatches(gs, "OpenCode", "en");
  assert.ok(opencode.length);
  assert.ok(opencode.every((r) => r.point.channel === "OpenCode"));
  const deepseek = searchMatches(gs, "deepseek", "en");
  assert.ok(deepseek.length);
  assert.ok(deepseek.every((r) => r.point.id.includes("deepseek")));
  // One row per point id even when a point maps to several configurations.
  const broad = searchMatches(gs, "glm", "en");
  assert.equal(new Set(broad.map((r) => r.point.id)).size, broad.length);
});
test("Chart search lock overrides the live match set and reports a missing lock", () => {
  const gs = groups(
    rowsFor(data, { ...allState(), board: "arena_code", configuration: "all" }),
  );
  const lockId = "kimi_allegretto_cn::kimi-k3";
  // A point id can map to several configurations, hence several groups.
  const expectedKeys = new Set(
    gs
      .filter((g) => g.rows.some((r) => r.point.id === lockId))
      .map((g) => g.key),
  );
  const locked = searchHits(gs, "opencode", { kind: "point", value: lockId }, "en");
  assert.deepEqual(locked.keys, expectedKeys);
  assert.equal(locked.total, 1);
  assert.equal(locked.locked?.kind, "point");
  assert.equal(locked.locked?.points, 1);
  assert.equal(locked.lockMissing, false);
  const missing = searchHits(gs, "", { kind: "point", value: "not-a-point" }, "en");
  assert.equal(missing.lockMissing, true);
  assert.equal(missing.keys.size, 0);
  assert.equal(missing.total, 0);
  assert.equal(missing.locked, null);
  // A loose query marks at most SEARCH_MARK_CAP groups but still counts all.
  const broad = searchHits(gs, "5", null, "en");
  assert.ok(broad.total > SEARCH_MARK_CAP);
  assert.ok(broad.keys.size <= SEARCH_MARK_CAP);
  const idle = searchHits(gs, "", null, "en");
  assert.equal(idle.keys.size, 0);
  assert.equal(idle.total, 0);
});
test("Chart search model and plan locks cover every matching group uncapped", () => {
  const gs = groups(
    // GLM 5.3 left the AA Intelligence Index with v5.1 (2026-12-18); the official
    // Terminal-Bench 4.1 board still scores it, so the fixture uses that board.
    rowsFor(data, { ...allState(), board: "terminal_bench_4", configuration: "all" }),
  );
  const modelIds = new Set(
    gs
      .flatMap((g) => g.rows)
      .filter((r) => r.point.model === "glm-5.3")
      .map((r) => r.point.id),
  );
  const modelHit = searchHits(gs, "zzz", { kind: "model", value: "glm-5.3" }, "en");
  assert.deepEqual(
    modelHit.keys,
    new Set(
      gs
        .filter((g) => g.rows.some((r) => r.point.model === "glm-5.3"))
        .map((g) => g.key),
    ),
  );
  assert.equal(modelHit.total, modelIds.size);
  assert.ok(modelHit.total > SEARCH_MARK_CAP);
  assert.equal(modelHit.locked?.kind, "model");
  assert.equal(modelHit.locked?.points, modelIds.size);
  assert.equal(modelHit.locked?.label, "GLM 5.3");
  assert.equal(modelHit.lockMissing, false);
  const planIds = new Set(
    gs
      .flatMap((g) => g.rows)
      .filter((r) => r.point.plan_id === "command_code_goat")
      .map((r) => r.point.id),
  );
  const planHit = searchHits(
    gs,
    "",
    { kind: "plan", value: "command_code_goat" },
    "en",
  );
  assert.deepEqual(
    planHit.keys,
    new Set(
      gs
        .filter((g) => g.rows.some((r) => r.point.plan_id === "command_code_goat"))
        .map((g) => g.key),
    ),
  );
  assert.equal(planHit.total, planIds.size);
  assert.ok(planHit.total > SEARCH_MARK_CAP);
  assert.equal(planHit.locked?.kind, "plan");
  assert.equal(planHit.locked?.points, planIds.size);
  assert.equal(planHit.locked?.label, displayPlan("Command Code GOAT", "en"));
  const gone = searchHits(gs, "", { kind: "model", value: "not-a-model" }, "en");
  assert.equal(gone.lockMissing, true);
  assert.equal(gone.locked, null);
});
test("Chart search candidates match each kind against its own scope", () => {
  const gs = groups(
    rowsFor(data, { ...allState(), configuration: "all" }),
  );
  // "cursor" is a plan family: it must list Cursor plans but never the Grok model,
  // whose model-level lock would mark Grok points on other channels too.
  const cursor = searchCandidates(gs, "cursor", "en");
  assert.ok(cursor.plans.length);
  assert.ok(cursor.plans.every((c) => c.row.point.plan_id.startsWith("cursor")));
  assert.equal(cursor.models.length, 0);
  assert.ok(searchCandidates(gs, "claude", "en").models.length);
  assert.ok(searchCandidates(gs, "anthropic", "en").models.length);
  const c = searchCandidates(gs, "kimi 199", "en");
  assert.deepEqual(
    c.points.map((r) => r.point.id),
    searchMatches(gs, "kimi 199", "en").map((r) => r.point.id),
  );
});
test("Links with the old names of agent setups keep their filter", () => {
  const current = new Set(boardSetups(data, "aa_coding_agent_index").harness);
  for (const [old, name] of [["Codex CLI", "Codex"], ["mini-swe-agent", "mini-SWE-agent"], ["Opencode", "OpenCode"],
    ["Antigravity CLI", "Antigravity"], ["Kimi Code CLI", "Kimi Code"]]) {
    if (!current.has(name)) continue;
    const { state, warning } = restore(`#board=aa_coding_agent_index&harness=${encodeURIComponent(old)}`, data);
    assert.equal(warning, false, old);
    assert.deepEqual(state.harness, [name]);
  }
  assert.ok(current.has("Codex"));
  // The merged board has no harness filter; keeping the value would hide every score.
  const merged = restore("#board=terminal_bench_4&harness=Codex", data);
  assert.equal(merged.warning, true);
  assert.deepEqual(merged.state.harness, []);
});
test("Links from before Cursor joined SpaceXAI and from the card layout still work", () => {
  const joined = restore("#channels=Cursor&channels=SpaceXAI&vendors=Cursor", data);
  assert.equal(joined.warning, false);
  assert.deepEqual(joined.state.channels, ["SpaceXAI"]);
  assert.deepEqual(joined.state.vendors, ["Cursor"]);
  const id = data.points.find((p) => p.monthly_yi !== null && p.billing === "subscription")!.id;
  const cards = restore(`#view=allowance&layout=cards&card=${id}`, data);
  assert.equal(cards.warning, false);
  assert.equal(cards.state.layout, "compare");
  assert.equal(restore("#view=allowance&layout=cards", data).state.layout, "compare");
  const noLabels = restore("#labels=none", data);
  assert.equal(noLabels.warning, false);
  assert.equal(noLabels.state.labels, "frontier");
  assert.deepEqual(cards.state.compare, [id]);
});
test("Model family labels strip only the plan-generation tag", () => {
  const k3 = data.points.find((p) => p.model_display === "Kimi K3 (v1)")!;
  assert.equal(k3.plan_gen, "v1");
  assert.equal(modelFamilyLabel(k3), "Kimi K3");
  const untagged = data.points.find((p) => !p.plan_gen)!;
  assert.equal(modelFamilyLabel(untagged), untagged.model_display);
  // A tag that does not match the display suffix is never stripped.
  assert.equal(
    modelFamilyLabel({ ...k3, plan_gen: "v9" }),
    "Kimi K3 (v1)",
  );
});
test("Model lock labels and coverage are generation-independent", () => {
  const gs = groups(
    // GLM 5.3 left the AA Intelligence Index with v5.1 (2026-12-18); the official
    // Terminal-Bench 4.1 board still scores it, so the fixture uses that board.
    rowsFor(data, { ...allState(), board: "terminal_bench_4", configuration: "all" }),
  );
  const candidate = searchCandidates(gs, "glm 5.3", "en").models.find(
    (c) => c.value === "glm-5.3",
  )!;
  const hits = searchHits(gs, "", { kind: "model", value: "glm-5.3" }, "en");
  assert.ok(!candidate.label.includes("(v"));
  assert.equal(candidate.label, hits.locked!.label);
  // A generation-bearing query narrows the matched rows, but the lock still
  // covers the whole family — the candidate's numbers must promise that.
  const genQuery = "glm 5.3 v3";
  const scoped = searchCandidates(gs, genQuery, "en").models.find(
    (c) => c.value === "glm-5.3",
  )!;
  assert.equal(scoped.points, hits.total);
  const matchedRows = gs
    .flatMap((g) => g.rows)
    .filter((r) => r.point.model === "glm-5.3" && r.point.plan_gen === "v3");
  assert.ok(matchedRows.length);
  assert.ok(scoped.points > matchedRows.length);
});
test("Point-level candidates and locks keep the generation tag", () => {
  const gs = groups(
    rowsFor(data, { ...allState(), board: "arena_code", configuration: "all" }),
  );
  const pointHits = searchHits(
    gs,
    "",
    { kind: "point", value: "kimi_allegretto_cn::kimi-k3" },
    "en",
  );
  assert.match(pointHits.locked!.label, /\(v\d\)/);
  const tagged = searchCandidates(gs, "allegretto k3", "en").points.find(
    (r) => r.point.id === "kimi_allegretto_cn::kimi-k3",
  )!;
  assert.match(tagged.point.model_display, /\(v\d\)/);
});
test("Share links round-trip the chart search query and lock", () => {
  const locks: Lock[] = [
    { kind: "point", value: data.points[0].id },
    { kind: "model", value: "glm-5.3" },
    { kind: "plan", value: "command_code_goat" },
  ];
  for (const lock of locks) {
    const s = { ...allState(), find: "kimi 199", lock };
    const restored = restore(serialize(s), data);
    assert.equal(restored.state.find, "kimi 199");
    assert.deepEqual(restored.state.lock, lock);
    assert.equal(restored.warning, false);
  }
  for (const hash of [
    "#find=x&lock=not-a-point",
    "#lock=bogus:x",
    "#lock=model:not-a-model",
  ]) {
    const bad = restore(hash, data);
    assert.equal(bad.state.lock, null);
    assert.equal(bad.warning, true);
  }
});
test("Forced search labels keep their least-bad slot when every slot is blocked", () => {
  const r = row("blocked", 0.01, 1500);
  r.point = { ...r.point, model_display: "Claude Opus 5" };
  const g: Group = {
    key: r.key,
    price: 0.01,
    plotPrice: 0.01,
    score: 1500,
    rows: [r],
  };
  const anchor = { key: g.key, x: 120, y: 100, r: FRONTIER_RADIUS };
  const dots = [];
  for (let x = 6; x < 240; x += 12)
    for (let y = 6; y < 200; y += 12)
      dots.push({ key: `dot-${x}-${y}`, x, y, r: 6 });
  const box = { left: 0, top: 0, right: 240, bottom: 200, width: 240, height: 200 };
  assert.deepEqual(
    placeTextLabels([g], new Map([[g.key, anchor]]), dots, box, false),
    [],
  );
  const forced = placeTextLabels(
    [g],
    new Map([[g.key, anchor]]),
    dots,
    box,
    false,
    "en",
    new Set([g.key]),
  );
  assert.equal(forced.length, 1);
});
test("CSV escapes formula-like text and embedded quotes without changing numeric source values", () => {
  const r = row("csv", 0.002, 20);
  r.point = { ...r.point, model_display: '=BAD("x")' };
  const parsed = parse(csv([r], "en"), { bom: true, columns: true }) as Record<
    string,
    string
  >[];
  assert.equal(parsed[0].Model, '\'=BAD("x")');
  assert.equal(parsed[0]["Real price USD/MTok"], "0.002");
});
test("colorAlpha renders a channel colour at the requested alpha", () => {
  const p = { ...data.points[0], channel: "SpaceXAI" };
  assert.equal(color(p), "#6EC1FF");
  assert.equal(colorAlpha(p, 0.3), "rgba(110, 193, 255, 0.3)");
  assert.equal(colorAlpha(p, 0.45), "rgba(110, 193, 255, 0.45)");
  // Unknown channels fall back to color()'s default hex without crashing.
  assert.equal(
    colorAlpha({ ...data.points[0], channel: "NoSuchChannel" }, 0.3),
    "rgba(138, 148, 166, 0.3)",
  );
});
test("Chart scale maps the reversed log price axis and round-trips pan, zoom and box zoom", () => {
  const box = makeBox(900, 500, { l: 60, r: 20, t: 20, b: 60 });
  const gs = groups([row("cheap", 0.001, 20), row("dear", 1, 60)]);
  const v = homeView(gs);
  const cheap = toPixel(v, box, 0.001, 20);
  const dear = toPixel(v, box, 1, 60);
  assert.ok(cheap.x > dear.x, "cheaper sits further right");
  assert.ok(dear.y < cheap.y, "higher scores sit higher");
  for (const p of [cheap, dear]) {
    assert.ok(p.x > box.left && p.x < box.right && p.y > box.top && p.y < box.bottom);
  }
  // Zoom keeps the data under the cursor fixed and is reversible.
  const z = zoomAt(v, box, cheap.x, cheap.y, 0.5);
  const still = toPixel(z, box, 0.001, 20);
  assert.ok(Math.abs(still.x - cheap.x) < 1e-6 && Math.abs(still.y - cheap.y) < 1e-6);
  const back = zoomAt(z, box, cheap.x, cheap.y, 2);
  for (const k of ["xl", "xr", "yb", "yt"] as const) assert.ok(Math.abs(back[k] - v[k]) < 1e-9);
  // Panning moves the data with the pointer.
  const moved = toPixel(panBy(v, box, 40, -25), box, 1, 60);
  assert.ok(Math.abs(moved.x - dear.x - 40) < 1e-6 && Math.abs(moved.y - dear.y + 25) < 1e-6);
  // Box zoom frames exactly the dragged rectangle.
  const framed = boxToView(v, box, dear.x, dear.y, cheap.x, cheap.y);
  const a = toPixel(framed, box, 1, 60);
  const b = toPixel(framed, box, 0.001, 20);
  assert.ok(Math.abs(a.x - box.left) < 1e-6 && Math.abs(a.y - box.top) < 1e-6);
  assert.ok(Math.abs(b.x - box.right) < 1e-6 && Math.abs(b.y - box.bottom) < 1e-6);
});
test("Price ticks use plain decimals, stay in view, keep their spacing and skip the $0 slot", () => {
  assert.equal(formatTickPrice(0.0005), "$0.0005");
  assert.equal(formatTickPrice(0.02), "$0.02");
  assert.equal(formatTickPrice(2), "$2");
  assert.equal(formatTickPrice(1000), "$1,000");
  const box = makeBox(1000, 500, { l: 60, r: 20, t: 20, b: 60 });
  const v = { xl: 0.5, xr: -3.5, yb: 0, yt: 100 };
  const ticks = priceTicks(v, box, 60);
  assert.ok(ticks.length >= 4);
  ticks.forEach((t, i) => {
    assert.ok(t.pos >= box.left - 1e-6 && t.pos <= box.right + 1e-6);
    if (i) assert.ok(t.pos - ticks[i - 1].pos >= 60 - 1e-6, "ticks keep their minimum gap");
  });
  assert.ok(!ticks.some((t) => t.label.includes("e")), "no exponent notation");
  // Nothing cheaper than the fence of the unmetered slot gets a tick.
  const fenced = priceTicks(v, box, 60, Math.log10(0.001));
  assert.ok(fenced.every((t) => Number(t.label.replace(/[$,]/g, "")) >= 0.001));
  // A narrow mobile plot thins whole decades rather than overlapping labels.
  const narrow = priceTicks({ xl: 1, xr: -5, yb: 0, yt: 1 }, makeBox(320, 300, { l: 40, r: 10, t: 10, b: 40 }), 54);
  narrow.forEach((t, i) => i && assert.ok(t.pos - narrow[i - 1].pos >= 54 - 1e-6));
  const y = scoreTicks({ xl: 1, xr: 0, yb: 1403, yt: 1517 }, box, "en");
  assert.ok(y.length >= 3 && y.every((t) => /^1,[45]\d\d$/.test(t.label)));
});
test("Score ticks stay unique and exact at every zoom depth, with decimals derived from the step", () => {
  const box = makeBox(800, 560, { l: 60, r: 20, t: 20, b: 60 }); // plot height 480
  for (const span of [40, 15, 1, 0.1, 0.01, 0.001, 1e-5]) {
    const v = { xl: 1, xr: 0, yb: 40, yt: 40 + span };
    const ticks = scoreTicks(v, box, "en");
    const step = niceStep(span, Math.max(2, Math.round(box.height / 64)));
    const k0 = Math.ceil(v.yb / step);
    const labels = ticks.map((t) => t.label);
    assert.equal(
      new Set(labels).size,
      labels.length,
      `span ${span} produced duplicate labels: ${labels}`,
    );
    ticks.forEach((t, i) => {
      const trueValue = (k0 + i) * step;
      const parsed = Number(t.label.replace(/,/g, ""));
      assert.ok(
        Math.abs(parsed - trueValue) <= 1e-9 * Math.max(1, Math.abs(trueValue)),
        `span ${span} tick ${i}: label ${t.label} vs true ${trueValue}`,
      );
    });
  }
  // span 20 / count 8 → raw 2.5 → step 2.5: ticks 40, 42.5, 45, … must keep
  // the half digit rather than rounding to "43".
  const half = scoreTicks({ xl: 1, xr: 0, yb: 40, yt: 60 }, box, "en");
  assert.ok(half.some((t) => t.label === "42.5"));
});
test("Hit testing prefers the nearest target relative to its size", () => {
  const items = [
    { key: "badge", x: 100, y: 100, r: 17 },
    { key: "dot", x: 108, y: 100, r: 9 },
  ];
  assert.equal(hitTest(items, 104, 100)?.key, "badge");
  assert.equal(hitTest(items, 110, 100)?.key, "dot");
  assert.equal(hitTest(items, 200, 200), null);
});
test("Channel palette is shared with the Python charts and keeps pale colours legible", () => {
  const config = JSON.parse(readConfig(new URL("../../config/channel-colors.json", import.meta.url), "utf8"));
  assert.deepEqual(channelColors, config.colors);
  assert.equal(channelColors.StepFun, "#00F4E5", "CONVENTIONS pins StepFun");
  for (const channel of new Set(data.points.map((p) => p.channel)))
    assert.ok(channelColors[channel], `${channel} has a colour`);
  for (const hex of Object.values(channelColors)) {
    const light = dotColors(hex, false);
    // Every dot outline is darker than its fill on white.
    assert.ok(luminance(light.stroke) < luminance(light.fill) || luminance(hex) < 0.05);
    // No dot disappears into the dark surface.
    assert.ok(luminance(dotColors(hex, true).fill) > 0.02);
  }
});
test("Real prices keep full precision for ordering; summaries stay short, details show the exact value", () => {
  // Every stored price reproduces fee ÷ tokens to 8 significant digits.
  for (const p of data.points)
    if (p.billing === "subscription" && p.monthly_tokens && p.price_usd && p.real_usd_per_mtok > 0) {
      const exact = (p.price_usd / p.monthly_tokens) * 1e6;
      assert.ok(Math.abs(exact - p.real_usd_per_mtok) / exact < 0.003, `${p.id} reproduces fee ÷ tokens`);
    }
  // Short display: fixed decimals per size; exact: 6 significant digits.
  assert.equal(price(0.000595501), "$0.00060");
  assert.equal(price(0.11574074), "$0.1157");
  assert.equal(price(103.117), "$103");
  assert.equal(priceExact(0.000595501), "$0.000595501");
  assert.equal(priceExact(0), "≈$0");
  // Two prices that look identical when shortened still sort by their true values.
  const s = { ...allState(), view: "price" as const, sort: "price", direction: "asc" as const };
  const ordered = tableRows(rowsFor(data, s), s).map((r) => r.point.real_usd_per_mtok);
  ordered.forEach((v, i) => i && assert.ok(v >= ordered[i - 1], "ascending by exact price"));
  // Since the $100 Pro tier moved to 10x Plus (2026-10-30), its per-token price
  // matches the 20x tier's ($0.0014/MTok) instead of Plus's ($0.0028/MTok).
  const pro10 = data.points.find((p) => p.id === "chatgpt_pro_10x::gpt-5.6-luna")!;
  const pro20 = data.points.find((p) => p.id === "chatgpt_pro_20x::gpt-5.6-luna")!;
  assert.equal(price(pro10.real_usd_per_mtok), price(pro20.real_usd_per_mtok));
  assert.notEqual(pro10.real_usd_per_mtok, pro20.real_usd_per_mtok);
});
test("Ranking bars sit on a fixed decade-aligned log axis, independent of filters", () => {
  const lists = [
    { view: "price", per: "mtok" },
    { view: "price", per: "task" },
    { view: "allowance", rank: "total" },
    { view: "allowance", rank: "value" },
  ] as const;
  assert.deepEqual(
    lists.map((l) => rankMetric(data, { ...allState(), ...l })),
    ["price", "task", "total", "value"],
  );
  for (const list of lists) {
    const s = { ...allState(), ...list };
    const metric = rankMetric(data, s);
    const axis = barAxis(data, metric, s.board);
    const lo = Math.log10(axis.low),
      hi = Math.log10(axis.high);
    assert.ok(Number.isInteger(Math.round(lo * 1e9) / 1e9) && Number.isInteger(Math.round(hi * 1e9) / 1e9));
    assert.ok(hi > lo);
    const listed = rowsFor(data, s);
    assert.ok(listed.length > 100, metric);
    for (const r of listed) {
      const v = rankValue(r, metric)!;
      assert.ok(Number.isFinite(v), r.point.id);
      if (v > 0) assert.ok(v >= axis.low && v <= axis.high, r.point.id);
    }
  }
  const axis = { low: 0.1, high: 10000 };
  assert.equal(barWidth(0.1, axis), 0);
  assert.equal(barWidth(10000, axis), 100);
  assert.ok(Math.abs(barWidth(10, axis) - 40) < 1e-9);
  assert.equal(barWidth(0, axis), 0);
  // Equal ratios give equal gaps: 10x apart is always one decade (20% here).
  assert.ok(Math.abs(barWidth(51.63, axis) - barWidth(5.163, axis) - 20) < 1e-9);
});
test("The price list can be priced per task", () => {
  const s = { ...allState(), view: "price" as const, per: "task" as const, sort: "price", direction: "asc" as const };
  const rows = tableRows(rowsFor(data, s), s);
  // Every tested effort of a model has its own row, and only where the board has a cost.
  const all = { ...s, configuration: "all" as const, showSuperseded: false };
  const keys = (view: "price" | "table") =>
    rowsFor(data, { ...all, view }).filter((r) => r.price !== null).map((r) => r.key).sort();
  assert.deepEqual(keys("price"), keys("table"));
  const efforts = rowsFor(data, all).filter((r) => r.point.id === "chatgpt_plus::gpt-6-luna").map((r) => r.mapping!.reasoning_effort);
  assert.ok(efforts.includes("low") && efforts.includes("medium"));
  assert.equal(new Set(efforts).size, efforts.length);
  assert.ok(rows.every((r) => r.unit === "task" && r.price !== null && r.score !== null));
  rows.forEach((r, i) => i && assert.ok(r.price! >= rows[i - 1].price!));
  assert.ok(isScored(data, s));
  // A board without costs falls back to the price per token, and other views ignore the switch.
  const plain = { ...s, board: "arena_code" };
  assert.equal(priceUnit(data, plain), "mtok");
  assert.equal(rowsFor(data, plain).length, visiblePoints(data, plain).length);
  assert.ok(!isScored(data, plain));
  assert.equal(priceUnit(data, { ...s, view: "allowance" }), "mtok");
});
test("A pick keeps the effort of the row it was ticked on", () => {
  const s = { ...defaultState(), view: "price" as const, per: "task" as const };
  const rows = rowsFor(data, s).filter((r) => r.point.id === "chatgpt_plus::gpt-6-luna");
  const low = rows.find((r) => r.mapping!.reasoning_effort === "low")!;
  const max = rows.find((r) => r.mapping!.reasoning_effort === "max")!;
  const picked = [pickId(low)];
  assert.deepEqual(rows.filter((r) => picksOf(picked, r).length), [low]);
  const { id, effort } = parsePick(picked[0]);
  const mappings = pointMappingsIndex(data, s).get(id)!;
  assert.equal(pickedRow(low.point, effort, mappings, "task").price, low.price);
  assert.notEqual(low.price, max.price);
  // Details opened from the comparison untick and tick that one effort only.
  const both = [pickId(low), pickId(max)];
  const docked = pickedRow(low.point, effort, mappings, "task");
  assert.deepEqual(picksOf(both, docked), picked);
  assert.equal(pickId(docked), picked[0]);
  assert.equal(pickId(pickedRow(low.point, "persistent", mappings, "task")), `${id}|persistent`);
  // The board has no such effort: nothing to show, rather than another effort's numbers.
  assert.equal(pickedRow(low.point, "persistent", mappings, "task").mapping, null);
  // A list with one row for all efforts marks and unticks each of them; a pick from there covers every effort.
  const plain = rowsFor(data, { ...s, per: "mtok" }).find((r) => r.point.id === id)!;
  assert.equal(pickId(plain), id);
  assert.equal(picksOf([pickId(low), pickId(max)], plain).length, 2);
  assert.ok(rows.every((r) => picksOf([id], r).length === 1));
  assert.deepEqual(restore(serialize({ ...s, picked }), data).state.picked, picked);
  assert.equal(restore(`#pick=${id}|bogus`, data).warning, true);
});
test("The allowance list can be ranked by what $1 of the fee buys", () => {
  const s = { ...allState(), view: "allowance" as const, rank: "value" as const };
  const rows = tableRows(rowsFor(data, s), { ...s, sort: "value", direction: "desc" });
  rows.forEach((r, i) => i && assert.ok(yiPerDollar(r.point)! <= yiPerDollar(rows[i - 1].point)!));
  const p = data.points.find((x) => x.id === "chatgpt_plus::gpt-6.2-sol")!;
  assert.ok(Math.abs(yiPerDollar(p)! - p.monthly_yi! / 20) < 1e-9);
  // $1 buys 1 / (price per million) million tokens.
  assert.ok(Math.abs((yiPerDollar(p)! * 100 * p.real_usd_per_mtok) - 1) < 0.001);
  assert.equal(tokensPerDollar({ ...p, monthly_yi: 8, price_usd: 20 }, "en"), "40.0 M");
  assert.equal(tokensPerDollar({ ...p, monthly_yi: 8, price_usd: 20 }, "zh"), "0.40 億");
  assert.equal(tokensPerDollar({ ...p, monthly_yi: null }, "en"), "—");
  assert.equal(apiValueLabel({ ...p, list_blended_usd_per_mtok: 0.5, real_usd_per_mtok: 0.04 }), "13×");
  assert.equal(apiValueLabel({ ...p, list_blended_usd_per_mtok: 0.3999, real_usd_per_mtok: 0.04 }), "10×");
  assert.equal(apiValueLabel({ ...p, list_blended_usd_per_mtok: null }), "");
  assert.equal(apiValueLabel(data.points.find((x) => x.billing === "metered")!), "");
});
test("The API price multiple compares a plan with the API price at the same token mix", () => {
  const plan = (id: string, d = data) => apiValueRatio(d.points.find((p) => p.id === id)!)!;
  // Haiku 5.5 counts cache writes and its long-context tier in both prices.
  const fixedPrice = data.points.filter(
    (p) => p.billing === "metered" && data.points.filter((q) => q.billing === "metered" && q.model === p.model).length === 1,
  );
  let compared = 0;
  for (const api of fixedPrice)
    for (const p of data.points)
      if (p.id.startsWith(p.vendor === "Anthropic" ? "claude_" : "") && p.billing !== "metered" && p.model === api.model && p.workload === api.workload && p.real_usd_per_mtok > 0) {
        assert.ok(Math.abs((apiValueRatio(p)! * p.real_usd_per_mtok) / api.real_usd_per_mtok - 1) < 0.001, p.id);
        compared++;
      }
  assert.ok(compared > 50 && plan("claude_pro::claude-haiku-5.5") > 60);
  // Both prices move with the cache rate, so the multiple of a dollar pool stays put.
  const custom = applyCacheRate(data, 0.8).data;
  assert.ok(Math.abs(plan("claude_pro::claude-haiku-5.5", custom) / plan("claude_pro::claude-haiku-5.5") - 1) < 0.001);
});
test("Links keep the price and allowance switches", () => {
  const s = { ...allState(), view: "price" as const, per: "task" as const, rank: "value" as const };
  const back = restore(serialize(s), data);
  assert.equal(back.warning, false);
  assert.equal(back.state.per, "task");
  assert.equal(back.state.rank, "value");
  // Older links have neither and open the lists as before.
  const old = restore("#view=allowance", data).state;
  assert.deepEqual([old.per, old.rank], ["mtok", "total"]);
  assert.equal(restore("#per=hour", data).warning, true);
});
test("Data date line renders the sample/official/derived kinds and stays empty without a date", () => {
  const p = data.points[0];
  assert.equal(
    dataDateLine({ ...p, data_date: "2026-09-27~2026-09-28", data_date_kind: "sample" }, "zh"),
    "2026-09-27 ~ 2026-09-28 · 實測取樣",
  );
  assert.equal(
    dataDateLine({ ...p, data_date: "2026-09-27~2026-09-28", data_date_kind: "sample" }, "en"),
    "2026-09-27 – 2026-09-28 · measured sample",
  );
  assert.equal(
    dataDateLine({ ...p, data_date: "2026-09-05", data_date_kind: "official" }, "zh"),
    "2026-09-05 · 官方來源日期",
  );
  assert.equal(
    dataDateLine({ ...p, data_date: "2026-09-05", data_date_kind: "official" }, "en"),
    "2026-09-05 · official source date",
  );
  const derived = {
    ...p,
    data_date: "2026-07-30",
    data_date_kind: "derived",
    data_date_from: "ChatGPT Plus · gpt-5.6-sol",
  };
  assert.equal(
    dataDateLine(derived, "zh"),
    "2026-07-30 · 衍生，沿用 ChatGPT Plus · gpt-5.6-sol 的資料日期",
  );
  assert.equal(
    dataDateLine(derived, "en"),
    "2026-07-30 · derived; uses the data date of ChatGPT Plus · gpt-5.6-sol",
  );
  assert.equal(dataDateLine({ ...p, data_date: null }, "zh"), "");
  assert.equal(dataDateLine({ ...p, data_date: null }, "en"), "");
});
test("Every published point carries a data date of a known kind", () => {
  const kinds = new Set(["sample", "official", "derived"]);
  const re = /^\d{4}-\d{2}(-\d{2})?(~\d{4}-\d{2}(-\d{2})?)?$/;
  for (const p of data.points) {
    assert.ok(p.data_date && re.test(p.data_date), p.id);
    assert.ok(p.data_date_kind && kinds.has(p.data_date_kind), p.id);
    assert.equal(p.data_date_kind === "derived", Boolean(p.data_date_from), p.id);
    assert.ok(dataDateLine(p, "zh") !== "" && dataDateLine(p, "en") !== "", p.id);
  }
});
const i18n = JSON.parse(
  readFileSync(new URL("../../data/i18n/adopted.en.json", import.meta.url), "utf8"),
) as { keepCJK: string[] };
const stripKeep = (s: string) =>
  (i18n.keepCJK ?? []).reduce((t, k) => t.replaceAll(k, ""), s);
const CJK_CHAR = /[㐀-鿿]/;
const FULLWIDTH = /[　-︰＀-￯]/;
test("Every point's English plan/adoption fields contain no untranslated Chinese", () => {
  for (const p of data.points)
    for (const v of [
      displayPlan(p.plan, "en"),
      p.source_en,
      p.decision_note_en,
      p.note_en,
    ])
      if (v)
        assert.ok(
          !CJK_CHAR.test(stripKeep(v)) && !FULLWIDTH.test(stripKeep(v)),
          `${p.id}: ${v.slice(0, 80)}`,
        );
});
test("Every mapping note has a Chinese label and every mapping source yields a clean URL", () => {
  for (const m of data.mappings) {
    if (m.mapping_note)
      assert.notEqual(
        mappingNoteLabel(m.mapping_note, "zh"),
        m.mapping_note,
        m.mapping_note,
      );
    const url = firstUrl(m.source);
    assert.ok(url, `no URL in: ${m.source}`);
    assert.ok(!CJK_CHAR.test(url) && !FULLWIDTH.test(url), url);
  }
});
test("English CSV export has no Chinese in the Plan or source columns", () => {
  const rs: Row[] = data.points.map((p) => ({
    key: p.id,
    point: p,
    mapping: data.mappings.find((m) => m.point_id === p.id) ?? null,
    score: null,
    price: p.real_usd_per_mtok,
    unit: "mtok",
  }));
  const out = parse(csv(rs, "en"), { bom: true, columns: true }) as Record<
    string,
    string
  >[];
  for (const r of out)
    for (const col of ["Plan", "Adoption source", "Score source"])
      assert.ok(
        !CJK_CHAR.test(stripKeep(r[col] ?? "")),
        `${r["Point ID"]} ${col}: ${(r[col] ?? "").slice(0, 80)}`,
      );
});

test("Every mapping exposes score provenance: checked date, archive file, board label, localized record note", () => {
  const evidenceDir = new Set(
    readdirSync(new URL("../public/data/evidence", import.meta.url)),
  );
  const researchDir = new Set(
    readdirSync(new URL("../../data/research", import.meta.url)),
  );
  for (const m of data.mappings) {
    assert.ok(m.checked_at, `${m.point_id}/${m.board}`);
    assert.ok(m.board_label, `${m.point_id}/${m.board}`);
    assert.ok(m.archive, `${m.point_id}/${m.board}`);
    assert.equal(m.archive_url, `/data/evidence/${m.archive}`);
    assert.ok(
      evidenceDir.has(m.archive!) || researchDir.has(m.archive!),
      `archive not shipped: ${m.archive}`,
    );
    if (m.record_note_en != null || m.record_note_zh != null) {
      assert.ok(
        m.record_note_en && !CJK_CHAR.test(m.record_note_en),
        `record_note_en: ${m.record_note_en}`,
      );
      assert.ok(
        m.record_note_zh && CJK_CHAR.test(m.record_note_zh),
        `record_note_zh: ${m.record_note_zh}`,
      );
    }
  }
});

test("Model filter intersects with plan filter and round-trips through the hash", () => {
  const s = {
    ...allState(),
    models: ["claude-opus-5.5", "deepseek-v4.1-flash"],
    plans: ["OpenCode Go", "Devin Max"],
  };
  const pts = visiblePoints(data, s);
  assert.ok(pts.length > 0);
  assert.ok(
    pts.every(
      (p) =>
        s.models.includes(p.model) && s.plans.includes(p.plan),
    ),
  );
  const restored = restore(serialize(s), data);
  assert.equal(restored.warning, false);
  assert.deepEqual(restored.state.models, s.models);
  assert.deepEqual(restored.state.plans, s.plans);
});

test("Picked list items and custom cache hit rate round-trip through the hash and reject invalid inputs", () => {
  const ids = [data.points[0].id, data.points[1].id];
  const s = {
    ...allState(),
    view: "price" as const,
    picked: ids,
    cacheRate: 0.8,
  };
  const hash = serialize(s);
  assert.ok(hash.includes("cache=80"));
  assert.ok(hash.includes("pick="));
  const restored = restore(hash, data);
  assert.equal(restored.warning, false);
  assert.deepEqual(restored.state.picked, ids);
  assert.equal(restored.state.cacheRate, 0.8);

  const badCache = restore("#cache=150&pick=missing-id", data);
  assert.equal(badCache.warning, true);
  assert.equal(badCache.state.cacheRate, null);
  assert.deepEqual(badCache.state.picked, []);
});

test("Custom cache hit rate rescales workload-normalized points accurately and preserves raw/unmetered/unpriced points", () => {
  // Null returns the original dataset unchanged.
  const noop = applyCacheRate(data, null);
  assert.equal(noop.data, data);
  assert.equal(noop.adjustedCount, 0);

  // At 97% cache, standard and anthropic points keep their exact adopted prices.
  const at97 = applyCacheRate(data, 0.97);
  assert.ok(at97.adjustedCount > 200);
  const dsOff = data.points.find((p) => p.id === "deepseek_v41_flash_1214_offpeak::deepseek-v4.1-flash-1214")!;
  const dsOff97 = at97.data.points.find((p) => p.id === dsOff.id)!;
  assert.equal(dsOff97.real_usd_per_mtok, dsOff.real_usd_per_mtok);

  const anthApi = data.points.find((p) => p.id === "anthropic_opus55_api::claude-opus-5.5")!;
  const anthApi97 = at97.data.points.find((p) => p.id === anthApi.id)!;
  assert.equal(anthApi97.real_usd_per_mtok, anthApi.real_usd_per_mtok);

  // At the configured Gemini mix cache rate, Gemini workload points match their adopted value.
  const geminiSub = data.points.find((p) => p.workload === "gemini" && p.list_price)!;
  assert.equal(cacheScaleFactor(geminiSub, data.conventions, data.conventions.geminiTokenMix!.cache), 1);

  // At 85% cache, lowCache points match their adopted value.
  const lowSub = data.points.find((p) => p.workload === "lowCache" && p.list_price);
  if (lowSub) assert.equal(cacheScaleFactor(lowSub, data.conventions, 0.85), 1);

  // At 50% cache, metered APIs scale by exact 3-tier re-weighting (preserving off-peak 0.5x discount).
  const at50 = applyCacheRate(data, 0.5);
  const dsOff50 = at50.data.points.find((p) => p.id === dsOff.id)!;
  // Peak list $0.006/$0.30/$1.20 -> at 50/49.5/0.5 = 0.003 + 0.1485 + 0.006 = $0.1575; off-peak = half = $0.07875.
  assert.ok(Math.abs(dsOff50.real_usd_per_mtok - 0.07875) < 1e-6);

  // Subscription with list_price: monthly_yi shrinks by 1/factor, real_usd_per_mtok grows by factor, pool fee stays invariant.
  const opencodeDs = data.points.find((p) => p.id === "opencode_go::deepseek-v4.1-flash-1214")!;
  const opencodeDs50 = at50.data.points.find((p) => p.id === opencodeDs.id)!;
  const f = cacheScaleFactor(opencodeDs, data.conventions, 0.5)!;
  assert.ok(f > 1);
  assert.ok(Math.abs(opencodeDs50.real_usd_per_mtok / opencodeDs.real_usd_per_mtok - f) < 1e-4);
  assert.ok(Math.abs(opencodeDs.monthly_yi! / opencodeDs50.monthly_yi! - f) < 1e-4);

  // Raw measured, unmetered, and unpriced rows stay completely untouched.
  const measured = data.points.find((p) => p.workload === "measured")!;
  const unmetered = data.points.find((p) => p.unmetered);
  const unpriced = data.points.find((p) => !p.list_price && !p.unmetered && p.workload === "standard")!;
  for (const fixed of [measured, ...(unmetered ? [unmetered] : []), unpriced]) {
    assert.equal(isCacheAdjustable(fixed), false);
    const after = at50.data.points.find((p) => p.id === fixed.id)!;
    assert.equal(after.real_usd_per_mtok, fixed.real_usd_per_mtok);
    assert.equal(after.monthly_yi, fixed.monthly_yi);
  }

  // Custom workloadLine reflects the active custom cache rate.
  assert.ok(workloadLine(anthApi, data.conventions, "zh", 0.8).includes("80%"));
  assert.ok(workloadLine(anthApi, data.conventions, "zh", 0.8).includes("快取寫入"));
  assert.ok(workloadLine(dsOff, data.conventions, "en", 0.8).includes("80%"));
});

test("superseded models are hidden by default and can be shown again", () => {
  const old = data.points.filter((p) => p.superseded_by);
  assert.ok(old.length > 0);
  const ids = (s: State) => new Set(visiblePoints(data, s).map((p) => p.id));
  const byDefault = ids(defaultState());
  assert.ok(old.every((p) => !byDefault.has(p.id)));
  assert.equal(byDefault.size, data.points.length - old.length);
  assert.equal(ids({ ...defaultState(), showSuperseded: true }).size, data.points.length);
  const model = old[0].model;
  assert.ok([...ids({ ...defaultState(), models: [model] })].length > 0);
  // Every successor is itself in the data and current.
  for (const p of old)
    assert.ok(data.points.some((q) => q.model === p.superseded_by && !q.superseded_by), p.id);
});
test("superseded setting survives links, and links from before it keep their points", () => {
  const old = data.points.find((p) => p.superseded_by)!;
  const on = { ...defaultState(), showSuperseded: true };
  assert.equal(restore(serialize(on), data).state.showSuperseded, true);
  assert.equal(restore(serialize(defaultState()), data).state.showSuperseded, false);
  const hidden = { ...defaultState(), selected: [old.id] };
  assert.equal(restore(serialize(hidden), data).state.showSuperseded, false);
  const picked = { ...defaultState(), picked: [old.id] };
  assert.equal(restore(serialize(picked), data).state.showSuperseded, false);
  const locked = { ...defaultState(), lock: { kind: "model" as const, value: old.model } };
  assert.equal(restore(serialize(locked), data).state.showSuperseded, false);
  for (const link of [`#sel=${old.id}`, `#pick=${old.id}`, `#lock=point:${old.id}`, `#lock=model:${old.model}`, `#lock=plan:${old.plan_id}`, `#s=${encodeURIComponent(JSON.stringify({ v: 1 }))}`])
    assert.equal(restore(link, data).state.showSuperseded, true, link);
  const current = data.points.find((p) => !p.superseded_by)!;
  for (const link of [`#sel=${current.id}`, "#sel="])
    assert.equal(restore(link, data).state.showSuperseded, false, link);
});
test("Google plans' Carbon consensus uses the standing price", () => {
  const p = data.points.find((q) => q.id === "google_ai_ultra_20x_us::gemini-4-carbon")!;
  assert.ok(p.monthly_yi! > 55 && p.monthly_yi! < 70, String(p.monthly_yi));
});
test("credit plans rescale by their own debit rates", () => {
  const at = (id: string, rate: number) => applyCacheRate(data, rate).data.points.find((p) => p.id === id)!.monthly_yi;
  const flat = "volcengine_coding_lite_cn::glm-5.3-flash";
  assert.equal(at(flat, 0), data.points.find((p) => p.id === flat)!.monthly_yi);
  // Synthetic debits 0.02 / 0.1 / 0.25 per M tokens: 28 ÷ (0.995 × 0.1 + 0.005 × 0.25) M tokens.
  assert.ok(Math.abs(at("synthetic_standard::glm-5.3-flash", 0)! - 28 / 0.10075 / 100) < 0.002);
});
test("derived rows keep the low confidence of the plan they copy", () => {
  for (const pid of ["opendesign_go_pro", "opendesign_go_max"])
    assert.equal(data.points.find((p) => p.id === `${pid}::deepseek-v4.1-flash-1214`)!.confidence, "low");
});
test("links with a plan's former name still resolve", () => {
  for (const [old, now] of [
    ["ChatGPT Pro 20x", "ChatGPT Pro 200"], ["Claude Max 5x (9/14+)", "Claude Max"],
    ["Claude Max 20x (9/14+)", "Claude Ultra"], ["Droid Max", "Factory Max"],
    ["Kimi 会员 199", "Kimi Allegretto 199"], ["Muse Code High", "Muse Code High Usage"],
  ]) {
    const r = restore("#" + new URLSearchParams({ view: "price", plans: old }), data);
    assert.equal(r.warning, false, old);
    assert.deepEqual(r.state.plans, [now], old);
  }
  const slot = restore("#" + new URLSearchParams({ view: "allowance", cmp: "plan:droid_max|Droid Max" }), data);
  assert.equal(slot.warning, false);
  assert.deepEqual(slot.state.compare, ["plan:droid_max|Factory Max"]);
});
test("A search in the lists takes the exact phrase, else every word, across model, plan and channel", () => {
  const ids = (query: string) => {
    const s = { ...defaultState(), view: "price" as const, query };
    return tableRows(rowsFor(data, s), s).map((r) => r.point.id);
  };
  assert.ok(ids("Astra Pro").includes("chatgpt_pro_20x::gpt-6.3-astra"));
  assert.ok(ids("haiku claude pro").includes("claude_pro::claude-haiku-5.5"));
  assert.ok(ids("haiku claude pro").every((id) => id.includes("haiku")));
  assert.equal(ids("astra nosuchplan").length, 0);
  assert.equal(ids("  ").length, ids("").length);
});
test("A search finds the effort and plan names as the page shows them", () => {
  const rows = (query: string, lang: "en" | "zh") => {
    const s = { ...defaultState(), view: "price" as const, per: "task" as const, lang, query };
    return tableRows(rowsFor(data, s), s);
  };
  for (const effort of ["low", "xhigh"]) {
    const found = rows(effortLabel(effort, "zh")!, "zh");
    assert.ok(found.length > 0 && found.some((r) => r.mapping?.reasoning_effort === effort), effort);
  }
  assert.ok(rows("luna 高", "zh").every((r) => r.mapping?.reasoning_effort !== "xhigh"));
  assert.ok(rows("luna 高", "zh").length > 0);
  const table = { ...defaultState(), view: "table" as const, board: "arena_code", lang: "zh" as const, query: "超高" };
  assert.ok(tableRows(rowsFor(data, table), table).length > 0, "also on a board without costs");
  assert.ok(planSearchText("GLM Coding Pro (老客 ¥149)").includes("舊客"));
});
test("The notes on the Chinese page are in traditional characters", () => {
  assert.equal(toTraditionalText("按同套餐缓存负载推算，高级版 5 周用量；默认数据"), "按同套餐快取負載推算，高級版 5 週用量；預設資料");
  assert.equal(toTraditionalText("并点仅作价位展示，不合并不平均；导入价；算法与换算法；积分系数；未舍入"), "併點僅作價位展示，不合併不平均；導入價；演算法與換算法；積分係數；未捨入");
  for (const p of data.points)
    for (const text of [p.source, p.decision_note, p.note]) assert.equal(text, toTraditionalText(text), p.id);
});
test("Picked only travels with the link, but not without a pick", () => {
  const picked = [data.points[0].id];
  assert.equal(restore(serialize({ ...defaultState(), picked, onlyPicked: true }), data).state.onlyPicked, true);
  assert.equal(restore(serialize({ ...defaultState(), picked }), data).state.onlyPicked, false);
  assert.equal(restore("#only=1", data).state.onlyPicked, false);
});
test("searching for a plan's former name finds the renamed plan", () => {
  for (const [old, id] of [["Droid Max", "droid_max"], ["Max 20x", "claude_max_20x"], ["Pro 20x", "chatgpt_pro_20x"], ["會員 199", "kimi_allegretto_cn"]]) {
    const s = { ...allState(), view: "table" as const, query: old };
    const found = tableRows(rowsFor(data, s), s);
    assert.ok(found.length, old);
    assert.ok(found.every((r) => r.point.plan_id === id), old);
    assert.ok(searchCandidates(groups(rowsFor(data, allState())), old, "en").plans.some((c) => c.value === id), old);
  }
  // Data cached before the rename still shows the current name.
  assert.equal(displayPlan("Kimi 会员 199", "en"), "Kimi Allegretto (legacy)");
  assert.equal(displayPlan("Droid Max", "en"), "Factory Max");
  assert.equal(planSearchText("Droid Max"), "Droid Max");
  assert.equal(displayPlan("constructor", "en"), "constructor");
});
test("plans that are no longer sold are marked in both languages", () => {
  assert.equal(displayPlan("Kimi Allegretto 199", "zh"), "Kimi Allegretto（舊制）");
  assert.equal(displayPlan("Kimi Allegretto 199", "en"), "Kimi Allegretto (legacy)");
  assert.equal(displayPlan("Kimi Pro 199", "zh"), "Kimi Pro");
  assert.equal(displayPlan("Kimi Pro 199", "en"), "Kimi Pro");
  assert.equal(displayPlan("MiniMax Token Plan Max", "zh"), "MiniMax Token Plan Max（舊制）");
  assert.equal(displayPlan("MiniMax M Plan Go (CN)", "en"), "MiniMax Go (CN)");
});
test("plan names are shortened without making two plans look alike", () => {
  for (const [plan, zh, en] of [
    ["GLM Coding Lite (新客 ¥118) 闲时", "GLM Coding Lite v3 離峰", "GLM Coding Lite v3 Off-peak"],
    ["Step Plan Max (老客 ¥699) 忙时", "Step Plan Max (舊客) 尖峰", "Step Plan Max (Existing) Peak"],
    ["阿里云百炼 Token Plan Lite (¥39)", "百煉 Token Plan Lite", "Alibaba CN Token Plan Lite"],
    ["火山方舟 Coding Plan Pro", "方舟 Coding Plan Pro", "Volcengine Coding Plan Pro"],
    ["MiniMax M Plan Scale (CN Annual)", "MiniMax Scale 年付", "MiniMax Scale (CN, annual)"],
    ["Muse Code High Usage (Contributor)", "Muse Code High (Contributor)", "Muse Code High (Contributor)"],
  ]) {
    assert.equal(displayPlan(plan, "zh"), zh);
    assert.equal(displayPlan(plan, "en"), en);
  }
  const plans = [...new Set(data.points.map((p) => p.plan))];
  for (const lang of ["zh", "en"])
    assert.equal(new Set(plans.map((p) => displayPlan(p, lang))).size, plans.length, lang);
  // The full name still finds the plan.
  const s = { ...allState(), view: "table" as const, query: "阿里雲百煉" };
  assert.ok(tableRows(rowsFor(data, s), s).length);
  const gemini = { ...allState(), view: "table" as const, query: "Gemini 4 Neon" };
  assert.ok(tableRows(rowsFor(data, gemini), gemini).length);
});
test("links with Helium's former id still resolve", () => {
  const id = "google_ai_pro_us::gemini-4-helium";
  const old = "google_ai_pro_us::gemini-helium";
  for (const link of [`#view=price&sel=${old}`, `#view=price&sel=${encodeURIComponent(old)}`]) {
    const r = restore(link, data);
    assert.equal(r.warning, false, link);
    assert.deepEqual(r.state.selected, [id], link);
  }
  assert.deepEqual(restore(`#compare=${old}`, data).state.compare, restore(`#compare=${id}`, data).state.compare);
});
test("same-tier successors at an unchanged price keep the Claude subscription allowance", () => {
  const yi = (id: string) => data.points.find((p) => p.id === id)?.monthly_yi;
  for (const plan of ["claude_pro", "claude_max_5x", "claude_max_20x"])
    for (const tier of ["opus", "sonnet"]) {
      assert.ok(yi(`${plan}::claude-${tier}-5.6`));
      assert.equal(yi(`${plan}::claude-${tier}-5.6`), yi(`${plan}::claude-${tier}-5.5`));
    }
});

test("Boards with costs price the chart and table per task; other boards and views stay per token", () => {
  const unitOf = (view: State["view"], board: string) =>
    new Set(rowsFor(data, { ...allState(), view, board }).map((r) => r.unit));
  assert.deepEqual([...unitOf("pareto", "terminal_bench_4")], ["task"]);
  assert.deepEqual([...unitOf("table", "terminal_bench_4")], ["task"]);
  assert.deepEqual([...unitOf("price", "terminal_bench_4")], ["mtok"]);
  assert.deepEqual([...unitOf("pareto", "arena_code")], ["mtok"]);

  const rows = rowsFor(data, { ...allState(), view: "table", board: "terminal_bench_4" });
  // An official API pays exactly the board's API cost.
  const api = rows.find((r) => r.point.id === "anthropic_opus56_api::claude-opus-5.6")!;
  assert.ok(Math.abs(api.price! / api.mapping!.api_cost_usd_per_task! - 1) < 0.005);
  // A plan pays that cost times its discount: same model, same ratio as the prices per token.
  const plan = rows.find((r) => r.point.id === "claude_max_20x::claude-opus-5.6")!;
  const ratio = plan.point.real_usd_per_mtok / api.point.real_usd_per_mtok;
  assert.ok(Math.abs(plan.price! / api.price! / ratio - 1) < 0.005);
  // Rows without a cost are not plotted, sort last and show their price per token.
  const none = rows.find((r) => r.price === null)!;
  assert.ok(!groups(rows).some((g) => g.rows.includes(none)));
  assert.equal(tableRows(rows, { ...allState(), view: "table" }).at(-1)!.price, null);
  assert.match(rowPrice(none, "zh"), /\/M tokens$/);
  assert.match(rowPrice(plan, "zh"), /\/題$/);
});
test("The cache-rate setting does not change a cost per task", () => {
  const state = { ...allState(), view: "table" as const, board: "terminal_bench_4" };
  const at = (d: SiteData) => new Map(rowsFor(d, state).map((r) => [r.key, r.price]));
  assert.deepEqual(at(applyCacheRate(data, 0.5).data), at(data));
});
test("Terminal-Bench 4.1 averages its sources, and its old Artificial Analysis link still works", () => {
  const merged = data.configurations.filter((c) => c.board === "terminal_bench_4");
  assert.ok(merged.some((c) => c.sources!.length > 1));
  for (const c of merged) {
    const bySource = new Map<string, number[]>();
    for (const s of c.sources!) bySource.set(s.name, [...(bySource.get(s.name) ?? []), s.score]);
    const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
    assert.ok(Math.abs(c.score - mean([...bySource.values()].map(mean))) < 0.0051, c.variant);
    assert.ok(c.sources!.every((s) => s.archive_url === `/data/evidence/${s.archive}`));
  }
  assert.equal(new Set(merged.map((c) => `${c.model}|${c.reasoning_effort}`)).size, merged.length);
  const { state, warning } = restore("#board=aa_terminal_bench_4", data);
  assert.equal(state.board, "terminal_bench_4");
  assert.equal(warning, false);
  assert.equal(restore("#board=frontier_cs_2", data).warning, true);
});
test("The filter panel offers only setups of the current board, and switching boards drops the others", () => {
  const setups = boardSetups(data, "aa_coding_agent_index");
  assert.ok(setups.harness.includes("Codex") && !setups.harness.includes("OpenHands"));
  assert.ok(!data.mappings.some((m) => ["Codex CLI", "mini-swe-agent"].includes(m.agent_harness ?? "")));
  assert.deepEqual(boardSetups(data, "terminal_bench_4").harness, []);
  const s = { ...allState(), board: "aa_coding_agent_index", harness: ["Codex"], effort: ["max", "minimal"] };
  assert.deepEqual(switchBoard(data, s, "aa_coding_agent_index"), {
    board: "aa_coding_agent_index", harness: ["Codex"], effort: ["max"], modes: [],
  });
  assert.deepEqual(switchBoard(data, s, "terminal_bench_4").harness, []);
});
test("Showing every effort level plots each one and names it", () => {
  const s = { ...allState(), view: "pareto" as const, board: "terminal_bench_4", configuration: "all" as const };
  const opus = rowsFor(data, s).filter((r) => r.point.id === "claude_max_20x::claude-opus-5.6");
  assert.deepEqual(new Set(opus.map((r) => r.mapping!.reasoning_effort)), new Set(["max", "xhigh", "high", "medium", "low"]));
  assert.ok(modelNames([opus.find((r) => r.mapping!.reasoning_effort === "low")!], "en").endsWith("(Low)"));
});

test("Estimated efforts are plotted but never count as best, frontier or a model's score", () => {
  const state = { ...allState(), board: "vibe_code_bench", configuration: "all" as const };
  const published = data.mappings.filter((m) => !m.estimated_from);
  const base = published.find((m) => m.board === state.board && (m.plan_cost_usd_per_task ?? 0) > 0)!;
  // An estimate that beats every published score at the same price.
  const estimate = {
    ...base, configuration_id: "estimate", estimated_from: base.configuration_id, score_is_estimated: true, score: 99,
  };
  const without = { ...data, mappings: published };
  const withIt = { ...data, mappings: [estimate, ...published] };
  const gs = groups(rowsFor(withIt, state));
  assert.equal(gs.filter(isEstimateGroup).length, 1);
  assert.deepEqual(pareto(gs).map((g) => g.key), pareto(groups(rowsFor(without, state))).map((g) => g.key));
  assert.ok(!rowsFor(withIt, { ...state, configuration: "summary" }).some((r) => isEstimate(r.mapping)));
  const model = data.points.find((p) => p.id === base.point_id)!.model;
  const found = searchCandidates(gs, model, "en").models.find((m) => m.value === model)!;
  assert.ok(found.score !== null && found.score < 99);
  assert.equal(scoreTag(estimate, "zh"), "估計");
  assert.equal(scoreTag(base, "zh"), null);
});
test("A link that names only removed models opens the full list with a warning", () => {
  const gone = "cursor_ultra::gpt-5.6-sol";
  for (const link of [`#sel=${encodeURIComponent(gone)}`, `#s=${encodeURIComponent(JSON.stringify({ v: 1, selected: [gone] }))}`]) {
    const { state, warning } = restore(link, data);
    assert.equal(warning, true, link);
    assert.equal(state.selected, null, link);
  }
  assert.deepEqual(restore("#sel=", data).state.selected, []);
});
test("Cheapest plan only keeps the lowest price of each model and effort, and the same frontier", () => {
  for (const board of Object.keys(data.boards)) {
    const s = { ...defaultState(), board };
    const all = rowsFor(data, s).filter((r) => r.score !== null && r.price !== null);
    const kept = rowsFor(data, { ...s, cheapest: true }).filter((r) => r.score !== null && r.price !== null);
    const id = (r: (typeof all)[number]) => `${r.point.model}|${r.mapping!.configuration_id}`;
    assert.deepEqual(new Set(kept.map(id)), new Set(all.map(id)));
    assert.ok(kept.length < all.length / 2, board);
    const keys = new Set(kept.map((r) => r.key));
    const sold = new Set(all.filter((r) => !isClosedPlan(r.point.plan)).map(id));
    const offered = all.filter((r) => !isClosedPlan(r.point.plan) || !sold.has(id(r)));
    for (const r of all) {
      const low = Math.min(...offered.filter((o) => id(o) === id(r)).map((o) => o.price!));
      assert.equal(keys.has(r.key), offered.includes(r) && r.price === low);
    }
    assert.deepEqual(pareto(groups(kept)).map((g) => g.key), pareto(groups(offered)).map((g) => g.key));
  }
  // A plan closed to new customers wins only when the visitor picked plans.
  const old = data.points.find((p) => p.plan.startsWith("Step Plan Max (老客"))!;
  assert.ok(isClosedPlan(old.plan) && !isClosedPlan("ChatGPT Plus") && !isClosedPlan("GLM Coding Pro (新客 ¥538) 闲时"));
  for (const { plan } of data.points)
    assert.equal(isClosedPlan(plan), /舊制|舊客|v2/.test(displayPlan(plan, "zh")), plan);
  const step = { ...defaultState(), models: [old.model], cheapest: true };
  assert.ok(rowsFor(data, step).every((r) => !isClosedPlan(r.point.plan)));
  assert.ok(rowsFor(data, { ...step, plans: [old.plan] }).every((r) => r.point.plan === old.plan));
  // The cheapest among the plans that the filters leave.
  const plans = ["ChatGPT Plus", "Claude Pro"];
  const mine = rowsFor(data, { ...defaultState(), plans, cheapest: true });
  assert.ok(mine.length > 0 && mine.every((r) => plans.includes(r.point.plan)));
  // Only the chart has this option; it survives a shared link.
  const table = { ...defaultState(), view: "table" as const };
  assert.equal(rowsFor(data, { ...table, cheapest: true }).length, rowsFor(data, table).length);
  const link = restore(serialize({ ...defaultState(), cheapest: true }), data);
  assert.deepEqual([link.state.cheapest, link.warning], [true, false]);
  assert.equal(restore("#cheapest=x", data).warning, true);
});
test("Dots off the frontier get a small logo only where it hides no other dot and no frontier line", () => {
  let logos = 0;
  for (const board of Object.keys(data.boards))
    for (const cheapest of [false, true]) {
      const gs = groups(rowsFor(data, { ...defaultState(), board, cheapest }));
      const front = pareto(gs);
      const view = homeView(gs);
      const box = makeBox(1300, 520, { l: 60, r: 18, t: 18, b: 64 });
      const lone = loneGroups(gs, front, new Set(), view, box);
      logos += lone.length;
      const at = (g: (typeof gs)[number]) => toPixel(view, box, g.plotPrice, g.score);
      for (const g of lone) {
        assert.ok(!front.includes(g) && !isEstimateGroup(g));
        const a = at(g);
        for (const o of gs) {
          const b = at(o);
          assert.ok(o === g || Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) >= LONE_SIZE);
        }
        for (let i = 1; i < front.length; i++) {
          const [p, q] = [at(front[i - 1]), at(front[i])];
          assert.ok(segmentDistance({ x1: p.x, y1: p.y, x2: q.x, y2: q.y }, a.x, a.y) >= LONE_SIZE / 2);
        }
      }
      // A search gives logos to its hits only.
      assert.equal(loneGroups(gs, front, new Set([gs[0].key]), view, box).length, 0);
    }
  assert.ok(logos > 50);
});

test("Logo collisions preserve groups, respect priority and separate on zoom", () => {
  const gs = groups([row("a", 1, 50), row("b", 1, 51), row("c", 1, 52.5)]);
  const [a, b, c] = gs;
  const view = { xl: 1, xr: -1, yt: 60, yb: 40 };
  const box = makeBox(200, 200, { l: 0, r: 0, t: 0, b: 0 });
  const layout = badgeLayout(gs, [a, b, c], view, box);
  assert.deepEqual(layout.badges, [a]);
  assert.deepEqual(layout.covered.get(a.key), [b]);
  assert.ok(!layout.hidden.has(c.key)); // still room for a fallback dot
  const focused = badgeLayout(gs, [a, b, c], view, box, b.key);
  assert.deepEqual(focused.covered.get(b.key), [a, c]);
  const zoom = badgeLayout(gs, gs, { ...view, yt: 53, yb: 49 }, box);
  assert.deepEqual(zoom.badges, gs);
  assert.equal(zoom.hidden.size, 0);
});

test("A fallback search hit cannot disappear beneath an unrelated frontier logo", () => {
  const gs = groups([row("a", 1, 50), row("b", 1, 52.5), row("c", 1, 53)]);
  const [a, b, c] = gs;
  const view = { xl: 1, xr: -1, yt: 60, yb: 40 };
  const box = makeBox(200, 200, { l: 0, r: 0, t: 0, b: 0 });
  const layout = badgeLayout(gs, gs, view, box, null, new Set([a.key, b.key]));
  assert.deepEqual(layout.badges, [a]);
  assert.ok(!layout.hidden.has(b.key));
  const hollow = badgeLayout(gs, [c], view, box, null, new Set([b.key]));
  assert.equal(hollow.badges.length, 0);
});
