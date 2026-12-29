import type { State, SiteData, Row, Point, PriceUnit, Group, FilterKey, Lang, Mapping } from "./types";
import feeBandDefinitions from "../../config/allowance-fee-bands.json";
import { channelColors, FALLBACK_COLOR } from "./palette";
export const feeBands = feeBandDefinitions;
export function matchesFeeBand(fee: number | null, id: string): boolean {
  if (id === "all") return true;
  const band = feeBands.find((b) => b.id === id);
  return (
    fee !== null &&
    !!band &&
    (band.minInclusive ? fee >= band.min : fee > band.min) &&
    (band.maxInclusive ? fee <= band.max : fee < band.max)
  );
}
/** Most items the allowance comparison lays over one another. */
export const COMPARE_MAX = 6;
/** Plan names replaced in 2026-12; old links, searches and cached CLI data still use them. */
const RENAMED_PLANS = new Map([
  ["Gemini 4 Argon API", "Gemini Argon API"],
  ["Gemini 4 Carbon API", "Gemini Carbon API"],
  ["Gemini 4 Neon API", "Gemini Neon API"],
  ["Gemini 4 Helium API", "Gemini Helium API"],
  ["Gemini 4 Hydrogen API", "Gemini Hydrogen API"],
  ["ChatGPT Pro 10x", "ChatGPT Pro 100"],
  ["ChatGPT Pro 20x", "ChatGPT Pro 200"],
  ["Claude Max 5x (9/14+)", "Claude Max"],
  ["Claude Max 20x (9/14+)", "Claude Ultra"],
  ["Droid Pro", "Factory Pro"],
  ["Droid Max", "Factory Max"],
  ["Kimi 会员 49", "Kimi Andante 49"],
  ["Kimi 会员 99", "Kimi Moderato 99"],
  ["Kimi 会员 199", "Kimi Allegretto 199"],
  ["Kimi 会员 699", "Kimi Allegro 699"],
  ["Muse Code Everyday", "Muse Code Everyday Usage"],
  ["Muse Code High", "Muse Code High Usage"],
  ["Muse Code Power", "Muse Code Power Usage"],
  ["Muse Code Maximum", "Muse Code Maximum Usage"],
  ["Muse Code Everyday (Contributor)", "Muse Code Everyday Usage (Contributor)"],
  ["Muse Code High (Contributor)", "Muse Code High Usage (Contributor)"],
  ["Muse Code Power (Contributor)", "Muse Code Power Usage (Contributor)"],
  ["Muse Code Maximum (Contributor)", "Muse Code Maximum Usage (Contributor)"],
]);
const FORMER_PLANS = new Map([...RENAMED_PLANS].map(([old, now]) => [now, old]));
/** The name a plan had before 2026-12 ("" if it never changed). */
const formerPlan = (plan: string) => (RENAMED_PLANS.has(plan) ? plan : (FORMER_PLANS.get(plan) ?? ""));
/** Everything a plan may be searched by besides its display name: full, traditional-character and former names. */
export function planSearchText(plan: string): string {
  const names = [plan, formerPlan(plan)].filter(Boolean);
  const traditional = names.map(toTraditional);
  return [...new Set([...names, ...traditional, ...traditional.map((n) => n.replace("老客", "舊客"))])].join(" ");
}
/** Prefix of a comparison slot that has a plan but no model yet. */
export const PLAN_SLOT = "plan:";
/** Shared by the pickers: plans with one name per plan_id stay apart. */
export const planKey = (p: Point) => `${p.plan_id}|${p.plan}`;
export const filterKeys: FilterKey[] = [
  "models",
  "vendors",
  "channels",
  "plans",
  "weights",
  "billing",
  "confidence",
  "harness",
  "effort",
  "modes",
];
export const colors = channelColors;
export const defaultState = (): State => ({
  feeBand: "all",
  layout: "list",
  per: "mtok",
  rank: "total",
  compare: [],
  picked: [],
  onlyPicked: false,
  cacheRate: null,
  lang: "en",
  view: "pareto",
  board: "aa_intelligence_index",
  selected: null,
  models: [],
  vendors: [],
  channels: [],
  plans: [],
  weights: [],
  billing: [],
  confidence: [],
  harness: [],
  effort: [],
  modes: [],
  configuration: "all",
  frontier: true,
  showSuperseded: false,
  cheapest: false,
  labels: "frontier",
  find: "",
  lock: null,
  query: "",
  sort: "price",
  direction: "asc",
});
export const color = (p: Point) => colors[p.channel] || FALLBACK_COLOR;
/** Channel colour at a given alpha, for search-hit rings. */
export function colorAlpha(p: Point, alpha: number): string {
  const hex = color(p);
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}
const matches = (items: string[], value: string | null) =>
  !items.length || items.includes(value ?? "unknown");
const EFFORTS = ["low", "medium", "high", "xhigh", "max"];
/** Filter value of an effort: levels that few models have share "other" with unstated ones. */
export const effortGroup = (effort: string | null) =>
  effort !== null && EFFORTS.includes(effort) ? effort : "other";
const weightsOf = (p: Point) => (p.open_weights === undefined ? null : p.open_weights ? "open" : "closed");
/** Efforts and confidence read from low to high, then the rest; names stay alphabetical. */
const LEVELS = [...EFFORTS, "other"];
const levelRank = (v: string) => (LEVELS.includes(v) ? LEVELS.indexOf(v) : LEVELS.length);
export function options(data: SiteData): Record<FilterKey, string[]> {
  const unique = (values: (string | null)[]) =>
    [...new Set(values.map((v) => v ?? "unknown"))].sort();
  const byLevel = (values: (string | null)[]) => unique(values).sort((a, b) => levelRank(a) - levelRank(b));
  return {
    models: unique(data.points.map((p) => p.model)),
    vendors: unique(data.points.map((p) => p.vendor)),
    channels: unique(data.points.map((p) => p.channel)),
    plans: unique(data.points.map((p) => p.plan)),
    weights: ["open", "closed"],
    billing: unique(data.points.map((p) => p.billing)),
    confidence: byLevel(data.points.map((p) => p.confidence)),
    harness: unique(data.mappings.map((m) => m.agent_harness)),
    effort: byLevel(data.mappings.map((m) => effortGroup(m.reasoning_effort))),
    modes: unique(data.mappings.map((m) => m.service_mode)),
  };
}
/** Test-setup filters whose values depend on the board. */
export const SETUP_KEYS = ["effort", "harness", "modes"] as const;
/** Setup values that the scores of one board actually have. */
export function boardSetups(data: SiteData, board: string): Pick<Record<FilterKey, string[]>, (typeof SETUP_KEYS)[number]> {
  const mappings = data.mappings.filter((m) => m.board === board);
  const { effort, harness, modes } = options({ ...data, points: [], mappings });
  // Most rows of a merged board average several harnesses, so filtering by one says little.
  return { effort, harness: harness.includes("Several") ? [] : harness, modes };
}
/** Switch boards; setup filters that the new board does not have would hide every score, so they go. */
export function switchBoard(data: SiteData, s: State, board: string): Partial<State> {
  const known = boardSetups(data, board);
  return { board, ...Object.fromEntries(SETUP_KEYS.map((k) => [k, s[k].filter((v) => known[k].includes(v))])) };
}
/** Model names of a plotted group, each with its effort. */
export const modelNames = (rows: Row[], lang: string) =>
  [
    ...new Set(
      rows.map((r) => {
        const effort = effortLabel(r.mapping?.reasoning_effort ?? null, lang);
        return r.point.model_display + (effort ? ` (${effort})` : "");
      }),
    ),
  ].join(" / ");
export function visiblePoints(data: SiteData, s: State): Point[] {
  const chosen = s.selected === null ? null : new Set(s.selected);
  return data.points.filter(
    (p) =>
      (!chosen || chosen.has(p.id)) &&
      // Picking an old model in the model filter is an explicit request to see it.
      (s.showSuperseded || !p.superseded_by || s.models.includes(p.model)) &&
      matches(s.models, p.model) &&
      matches(s.vendors, p.vendor) &&
      matches(s.channels, p.channel) &&
      matches(s.plans, p.plan) &&
      matches(s.weights, weightsOf(p)) &&
      matches(s.billing, p.billing) &&
      matches(s.confidence, p.confidence) &&
      (s.view !== "allowance" ||
        (p.billing !== "metered" &&
          p.monthly_yi !== null &&
          matchesFeeBand(p.price_usd, s.feeBand))),
  );
}
/** Tokens (in 亿, like monthly_yi) that $1 of the monthly fee buys. */
export const yiPerDollar = (p: Point): number | null =>
  p.monthly_yi !== null && p.price_usd ? p.monthly_yi / p.price_usd : null;
/** How many times its fee a plan's allowance is worth at the official API price. */
export const apiValueRatio = (p: Point): number | null =>
  p.billing !== "metered" && p.list_blended_usd_per_mtok !== null && p.real_usd_per_mtok > 0
    ? p.list_blended_usd_per_mtok / p.real_usd_per_mtok
    : null;
/** What the bars of the price and allowance lists measure. */
export type RankMetric = "price" | "task" | "total" | "value";
export const rankMetric = (data: SiteData, s: Pick<State, "board" | "view" | "per" | "rank">): RankMetric =>
  s.view === "allowance" ? s.rank : priceUnit(data, s) === "task" ? "task" : "price";
export const rankValue = (r: Row, metric: RankMetric): number | null =>
  metric === "total" ? r.point.monthly_yi : metric === "value" ? yiPerDollar(r.point) : r.price;
/**
 * Decade-aligned log axis for the ranking bars, spanning every value that the
 * unfiltered list could show, so a bar's length depends only on its own value.
 */
export function barAxis(
  data: SiteData,
  metric: RankMetric,
  board = "",
): { low: number; high: number } {
  const plans = data.points.filter((p) => p.billing !== "metered");
  const values = (
    metric === "task"
      ? data.mappings.filter((m) => m.board === board).map((m) => m.plan_cost_usd_per_task ?? null)
      : metric === "price"
        ? data.points.map((p) => p.real_usd_per_mtok)
        : plans.map((p) => (metric === "total" ? p.monthly_yi : yiPerDollar(p)))
  ).filter((v): v is number => v !== null && Number.isFinite(v) && v > 0);
  if (!values.length) return { low: 1, high: 10 };
  const low = Math.floor(Math.log10(Math.min(...values))),
    high = Math.ceil(Math.log10(Math.max(...values)));
  return { low: 10 ** low, high: 10 ** Math.max(high, low + 1) };
}
/** Bar length in percent on a log axis; values with no log position get 0. */
export function barWidth(
  value: number,
  axis: { low: number; high: number },
): number {
  if (!(value > 0)) return 0;
  const f =
    (Math.log10(value) - Math.log10(axis.low)) /
    (Math.log10(axis.high) - Math.log10(axis.low));
  return 100 * Math.min(1, Math.max(0, f));
}
/** Estimated by this site (scripts/estimate_efforts.py), unlike an estimate that a board publishes itself. */
export const isEstimate = (m: Pick<Mapping, "estimated_from"> | null | undefined) => !!m?.estimated_from;
/** The highest published score; an estimate counts only where nothing else is left. Ties keep the first. */
export function bestMapping(list: Mapping[]): Mapping {
  return list.reduce((a, b) =>
    isEstimate(a) !== isEstimate(b) ? (isEstimate(a) ? b : a) : a.score >= b.score ? a : b,
  );
}
export function pointMappingsIndex(
  data: SiteData,
  s: Pick<State, "board" | "harness" | "effort" | "modes" | "configuration">,
): Map<string, Mapping[]> {
  const byPoint = new Map<string, Mapping[]>();
  for (const m of data.mappings) {
    if (
      m.board === s.board &&
      matches(s.harness, m.agent_harness) &&
      // The website filters by group, the CLI by published level.
      (matches(s.effort, m.reasoning_effort) || s.effort.includes(effortGroup(m.reasoning_effort))) &&
      matches(s.modes, m.service_mode)
    ) {
      const list = byPoint.get(m.point_id);
      if (list) list.push(m);
      else byPoint.set(m.point_id, [m]);
    }
  }
  if (s.configuration === "summary") {
    for (const [id, list] of byPoint) {
      if (list.length > 1) {
        byPoint.set(id, [bestMapping(list)]);
      }
    }
  }
  return byPoint;
}

/** Boards that publish costs price the chart and the table per task instead of per token; the price list does on request. */
export const priceUnit = (data: SiteData, s: Pick<State, "board" | "view" | "per">): PriceUnit =>
  (s.view === "pareto" || s.view === "table" || (s.view === "price" && s.per === "task")) &&
  data.boards[s.board]?.cost_per_task
    ? "task"
    : "mtok";
/** Whether the view shows scores, so the board and the test-setup filters matter. */
export const isScored = (data: SiteData, s: Pick<State, "board" | "view" | "per">): boolean =>
  s.view === "pareto" || s.view === "table" || (s.view === "price" && priceUnit(data, s) === "task");
export function rowFor(point: Point, mapping: Mapping | null, unit: PriceUnit, key = point.id): Row {
  const price =
    unit === "mtok" ? point.real_usd_per_mtok : isUnmetered(point) ? 0 : (mapping?.plan_cost_usd_per_task ?? null);
  return { key, point, mapping, score: mapping?.score ?? null, price, unit };
}
/** "/task" or "/M tokens", as written after a price. */
export const unitSuffix = (unit: PriceUnit, lang: string) =>
  unit === "mtok" ? "/M tokens" : lang === "zh" ? "/題" : "/task";
export const priceName = (unit: PriceUnit, lang: string) =>
  unit === "mtok" ? (lang === "zh" ? "真實單價" : "Real price") : lang === "zh" ? "每題花費" : "Real cost per task";
/** Price of a row with its unit; rows without a cost per task fall back to the price per token. */
export const rowPrice = (r: Row, lang: string) =>
  r.price === null
    ? price(r.point.real_usd_per_mtok) + unitSuffix("mtok", lang)
    : price(r.price) + unitSuffix(r.unit, lang);

export function rowsFor(
  data: SiteData,
  s: State,
  indexedMappings?: Map<string, Mapping[]>,
): Row[] {
  const byPoint = indexedMappings ?? pointMappingsIndex(data, s);
  const unit = priceUnit(data, s);
  const rows = visiblePoints(data, s).flatMap((p) => {
    const mappings = byPoint.get(p.id) || [];
    if (!isScored(data, s)) return [rowFor(p, mappings.length ? bestMapping(mappings) : null, unit)];
    // The chart, the full table and the list by cost per task show every tested effort.
    const rows = mappings.length
      ? mappings.map((m) => rowFor(p, m, unit, `${p.id}|${m.configuration_id}`))
      : [rowFor(p, null, unit)];
    // The list has no place for a model without a cost.
    return s.view === "price" ? rows.filter((r) => r.price !== null) : rows;
  });
  return s.cheapest && s.view === "pareto" ? cheapestRows(rows, s.plans.length > 0) : rows;
}
/**
 * The rows with the lowest price of each tested model and effort; plans with the same price all stay.
 * A plan that nobody can buy anymore counts only if no other plan has the model, or if plans were picked.
 */
export function cheapestRows(all: Row[], picked = false): Row[] {
  const id = (r: Row) => `${r.point.model}|${r.mapping?.configuration_id ?? ""}`;
  const buyable = (r: Row) => r.price !== null && !isClosedPlan(r.point.plan);
  const sold = new Set(all.filter(buyable).map(id));
  const rows = picked ? all : all.filter((r) => buyable(r) || !sold.has(id(r)));
  // Without any price, all rows stay: the chart does not plot them but counts them in its note.
  const cost = (r: Row) => r.price ?? Infinity;
  const lowest = new Map<string, number>();
  for (const r of rows) lowest.set(id(r), Math.min(lowest.get(id(r)) ?? Infinity, cost(r)));
  return rows.filter((r) => cost(r) === lowest.get(id(r)));
}
const UNSTATED = "unknown";
/**
 * What ticking a row adds to the comparison: "point" where a row stands for the
 * whole plan and model, "point|effort" where every effort has its own row.
 */
export const pickId = (r: Row): string =>
  r.pick ?? (r.key === r.point.id ? r.point.id : `${r.point.id}|${r.mapping?.reasoning_effort ?? UNSTATED}`);
export function parsePick(pick: string): { id: string; effort: string | null } {
  const i = pick.indexOf("|");
  return i < 0 ? { id: pick, effort: null } : { id: pick.slice(0, i), effort: pick.slice(i + 1) };
}
/**
 * What the allowance comparison opens with before anything is chosen: the ticked
 * plans, else the best-scored model that several channels sell, on the cheapest
 * plan of each, largest allowance first. A model of one channel shows its cheapest plans.
 */
export function defaultCompare(points: Point[], mappings: Map<string, Mapping[]>, picked: string[]): string[] {
  const ids = new Set(points.map((p) => p.id));
  const ticked = [...new Set(picked.map((pick) => parsePick(pick).id))].filter((id) => ids.has(id));
  if (ticked.length > 1) return ticked.slice(0, COMPARE_MAX);
  const models = new Map<string, { score: number; channels: Map<string, Point> }>();
  for (const p of points) {
    if (p.price_usd === null) continue;
    const m = models.get(p.model) ?? { score: -Infinity, channels: new Map<string, Point>() };
    models.set(p.model, m);
    m.score = Math.max(m.score, ...(mappings.get(p.id) ?? []).map((x) => x.score));
    const held = m.channels.get(p.channel);
    if (!held || p.price_usd < held.price_usd!) m.channels.set(p.channel, p);
  }
  const sold = [...models.values()].filter((m) => m.channels.size > 1).sort((a, b) => b.score - a.score);
  const best = sold.find((m) => m.channels.size > 2) ?? sold[0];
  const top = [...models].sort((a, b) => b[1].score - a[1].score)[0]?.[0];
  const example = best
    ? [...best.channels.values()]
    : points.filter((p) => p.model === top && p.price_usd !== null).sort((a, b) => a.price_usd! - b.price_usd!).slice(0, 3);
  return example.sort((a, b) => b.monthly_yi! - a.monthly_yi!).slice(0, 3).map((p) => p.id);
}
/** The picks that a row stands for: its own, its whole plan and model, or any effort of it where the list has one row for all. */
export const picksOf = (picked: string[], r: Row): string[] =>
  picked.filter((pick) =>
    r.pick !== undefined
      ? pick === r.pick
      : pick === r.point.id || (r.key === r.point.id ? parsePick(pick).id === r.point.id : pick === pickId(r)),
  );
/** The row that a pick compares: the chosen effort, or the best score without one. */
export function pickedRow(point: Point, effort: string | null, mappings: Mapping[], unit: PriceUnit): Row {
  const list = effort === null ? mappings : mappings.filter((m) => (m.reasoning_effort ?? UNSTATED) === effort);
  const pick = effort === null ? point.id : `${point.id}|${effort}`;
  return { ...rowFor(point, list.length ? bestMapping(list) : null, unit), pick };
}
export function tableRows(rows: Row[], s: State): Row[] {
  const q = s.query.toLocaleLowerCase().trim();
  // An exact name wins; otherwise every word has to match, as in the chart's search.
  // The allowance list and the list per million tokens do not show an effort.
  const matches = (r: Row, words: string[]) =>
    rowMatches(r, words, s.lang, s.view === "table" || s.view === "pareto" || r.unit === "task");
  const named = q ? rows.filter((r) => matches(r, [q])) : rows;
  const found = named.length ? named : rows.filter((r) => matches(r, searchTokens(q)));
  const value = (r: Row): number | string | null =>
    s.sort === "model"
      ? r.point.model_display
      : s.sort === "plan"
        ? r.point.plan
        : s.sort === "score"
          ? r.score
          : s.sort === "allowance"
            ? r.point.monthly_yi
            : s.sort === "value"
              ? yiPerDollar(r.point)
              : s.sort === "fee"
                ? r.point.price_usd
                : r.price;
  return [...found]
    .sort((a, b) => {
      const av = value(a),
        bv = value(b);
      if (av === null) return bv === null ? 0 : 1;
      if (bv === null) return -1;
      const cmp =
        typeof av === "string"
          ? av.localeCompare(String(bv))
          : Number(av) - Number(bv);
      return (
        (s.direction === "asc" ? 1 : -1) * cmp || a.key.localeCompare(b.key)
      );
    });
}
/** Unmetered ($0) groups are drawn this far to the right of the cheapest priced group. */
export const ZERO_SLOT_RATIO = 3.5;
export const isUnmetered = (p: Point) =>
  !!p.unmetered && p.real_usd_per_mtok === 0;
export function zeroSlot(prices: number[]): number {
  const priced = prices.filter((v) => v > 0);
  return (priced.length ? Math.min(...priced) : 0.001) / ZERO_SLOT_RATIO;
}
export function groups(rows: Row[]): Group[] {
  const map = new Map<string, Group>();
  for (const r of rows)
    if (
      r.score !== null &&
      Number.isFinite(r.score) &&
      r.price !== null &&
      (r.price > 0 || isUnmetered(r.point))
    ) {
      const key = `${r.price}|${r.score}`;
      const g = map.get(key);
      if (g) g.rows.push(r);
      else
        map.set(key, {
          key,
          price: r.price,
          plotPrice: r.price,
          score: r.score,
          rows: [r],
        });
    }
  const out = [...map.values()];
  const slot = zeroSlot(out.map((g) => g.price));
  for (const g of out) if (g.price === 0) g.plotPrice = slot;
  return out;
}
/** A group that holds nothing but estimates. */
export const isEstimateGroup = (g: Group) => g.rows.every((r) => isEstimate(r.mapping));
/** The frontier rests on published scores only. */
export function pareto(gs: Group[]): Group[] {
  let best = -Infinity;
  const result: Group[] = [];
  for (const g of gs.filter((g) => !isEstimateGroup(g)).sort(
    (a, b) => a.price - b.price || b.score - a.score,
  ))
    if (g.score > best) {
      result.push(g);
      best = g.score;
    }
  return result;
}
export function frontierPath(
  front: Group[],
  minPrice: number,
  maxPrice: number,
) {
  if (!front.length) return { x: [], y: [] };
  return {
    x: [minPrice, ...front.map((g) => g.plotPrice), maxPrice],
    y: [
      front[0].score,
      ...front.map((g) => g.score),
      front[front.length - 1].score,
    ],
  };
}
export type LockKind = "point" | "model" | "plan";
export interface Lock {
  kind: LockKind;
  value: string;
}
/** URL form "kind:value"; a point id itself contains "::", so split on the first colon only. */
export function serializeLock(l: Lock): string {
  return `${l.kind}:${l.value}`;
}
export function parseLock(raw: string): Lock | null {
  const i = raw.indexOf(":");
  if (i < 0) return null;
  const kind = raw.slice(0, i);
  const value = raw.slice(i + 1);
  if (kind !== "point" && kind !== "model" && kind !== "plan") return null;
  return value ? { kind, value } : null;
}
/** Marked hits are capped so a loose query cannot bury the chart in labels. */
export const SEARCH_MARK_CAP = 8;
/** Model name without the plan-generation tag: a model lock spans generations. */
export function modelFamilyLabel(p: Point): string {
  const tag = p.plan_gen ? ` (${p.plan_gen})` : "";
  return tag && p.model_display.endsWith(tag)
    ? p.model_display.slice(0, -tag.length)
    : p.model_display;
}
export function searchTokens(query: string): string[] {
  return query.toLocaleLowerCase().split(/\s+/).filter(Boolean);
}
export function rowMatches(r: Row, tokens: string[], lang: string, showsEffort = true): boolean {
  if (!tokens.length) return false;
  const haystack = [
    r.point.model_display,
    r.point.model,
    r.point.model.replaceAll("-", " "),
    r.point.label,
    displayPlan(r.point.plan, lang),
    planSearchText(r.point.plan),
    r.point.plan_en ?? "",
    r.point.channel,
    manufacturer(r.point.vendor),
    r.mapping?.variant ?? "",
  ]
    .join(" ")
    .toLocaleLowerCase();
  // Whole label only: 高 is also in 最高 and in plan names.
  const effort = showsEffort ? effortLabel(r.mapping?.reasoning_effort ?? null, lang)?.toLocaleLowerCase() : null;
  // AND semantics: "kimi 199" must hit the plan name and the model together.
  return tokens.every((t) => haystack.includes(t) || t === effort);
}
/** Matching rows across the plotted groups, deduped by point id, in display order. */
export function searchMatches(
  gs: Group[],
  query: string,
  lang: string,
): Row[] {
  const tokens = searchTokens(query);
  const seen = new Set<string>();
  const out: Row[] = [];
  for (const g of gs)
    for (const r of g.rows)
      if (!seen.has(r.point.id) && rowMatches(r, tokens, lang)) {
        seen.add(r.point.id);
        out.push(r);
      }
  const first = tokens[0] ?? "";
  return out.sort(
    (a, b) =>
      Number(b.point.model_display.toLocaleLowerCase().startsWith(first)) -
        Number(a.point.model_display.toLocaleLowerCase().startsWith(first)) ||
      a.price! - b.price! || // plotted rows always have a price
      a.point.model_display.localeCompare(b.point.model_display),
  );
}
export interface SearchHits {
  /** Group keys to annotate. */
  keys: Set<string>;
  /** Live mode: matching points before the cap. Locked: points the lock covers. */
  total: number;
  /** Resolved lock, for the chip and the status line. */
  locked: { kind: LockKind; label: string; points: number } | null;
  /** True when a lock is set but nothing it names is in the current selection. */
  lockMissing: boolean;
}
export function searchHits(
  gs: Group[],
  query: string,
  lock: Lock | null,
  lang: string,
  cap = SEARCH_MARK_CAP,
): SearchHits {
  // A lock ignores the live query and is uncapped: it marks exactly what the
  // user chose — one point, a model across plans, or a plan across models.
  if (lock) {
    const hit =
      lock.kind === "point"
        ? (r: Row) => r.point.id === lock.value
        : lock.kind === "model"
          ? (r: Row) => r.point.model === lock.value
          : (r: Row) => r.point.plan_id === lock.value;
    const keys = new Set<string>();
    const ids = new Set<string>();
    let first: Row | null = null;
    for (const g of gs)
      for (const r of g.rows)
        if (hit(r)) {
          keys.add(g.key);
          ids.add(r.point.id);
          first ??= r;
        }
    if (!first)
      return { keys: new Set(), total: 0, locked: null, lockMissing: true };
    const label =
      lock.kind === "point"
        ? `${first.point.model_display} · ${displayPlan(first.point.plan, lang)}`
        : lock.kind === "model"
          ? modelFamilyLabel(first.point)
          : displayPlan(first.point.plan, lang);
    return {
      keys,
      total: ids.size,
      locked: { kind: lock.kind, label, points: ids.size },
      lockMissing: false,
    };
  }
  const matches = searchMatches(gs, query, lang);
  const rowGroup = new Map<Row, Group>();
  for (const g of gs) for (const r of g.rows) rowGroup.set(r, g);
  const keys = new Set<string>();
  for (const r of matches) {
    if (keys.size >= cap) break;
    const g = rowGroup.get(r);
    if (g) keys.add(g.key);
  }
  return { keys, total: matches.length, locked: null, lockMissing: false };
}
export interface SearchGroupCandidate {
  kind: "model" | "plan";
  /** point.model or point.plan_id. */
  value: string;
  /** modelFamilyLabel for models; displayPlan(plan, lang) for plans. */
  label: string;
  /** Distinct points this lock would mark. */
  points: number;
  /** Lowest price among them, in the rows' unit. */
  cheapest: number;
  /** Representative row (the cheapest one) for logos and score. */
  row: Row;
  /** Best score among the points this lock covers. */
  score: number | null;
}
export interface SearchCandidates {
  models: SearchGroupCandidate[];
  plans: SearchGroupCandidate[];
  points: Row[];
}
export function searchCandidates(
  gs: Group[],
  query: string,
  lang: string,
): SearchCandidates {
  const tokens = searchTokens(query);
  // Scoped haystacks per candidate kind: matching "cursor" must list Cursor
  // plans but not the Grok model — locking that model would mark Grok points
  // served by other channels too.
  const modelHay = (r: Row) =>
    [r.point.model_display, r.point.model, manufacturer(r.point.vendor)]
      .join(" ")
      .toLocaleLowerCase();
  const planHay = (r: Row) =>
    [
      planSearchText(r.point.plan),
      displayPlan(r.point.plan, lang),
      r.point.plan_en ?? "",
      r.point.channel,
    ]
      .join(" ")
      .toLocaleLowerCase();
  const allIn = (hay: string) => tokens.every((t) => hay.includes(t));
  // The haystack decides only which slugs are listed; every statistic is
  // computed over all rows a lock would cover, so the subtitle never
  // promises less than locking delivers.
  const modelRows = new Map<string, Row[]>();
  const planRows = new Map<string, Row[]>();
  const modelHit = new Set<string>();
  const planHit = new Set<string>();
  for (const g of gs)
    for (const r of g.rows) {
      modelRows.set(r.point.model, [...(modelRows.get(r.point.model) || []), r]);
      planRows.set(r.point.plan_id, [...(planRows.get(r.point.plan_id) || []), r]);
      if (tokens.length && allIn(modelHay(r))) modelHit.add(r.point.model);
      if (tokens.length && allIn(planHay(r))) planHit.add(r.point.plan_id);
    }
  const cheapestRow = (rows: Row[]) =>
    rows.reduce((a, b) =>
      a.price! <= b.price! ? a : b,
    );
  const first = tokens[0] ?? "";
  const prefixed = (label: string) =>
    Number(label.toLocaleLowerCase().startsWith(first));
  const groupCandidate = (
    kind: "model" | "plan",
    value: string,
    label: string,
    rows: Row[],
  ): SearchGroupCandidate => {
    const row = cheapestRow(rows);
    const published = rows.filter((r) => !isEstimate(r.mapping));
    const scores = (published.length ? published : rows)
      .map((r) => r.score)
      .filter((s): s is number => s !== null);
    return {
      kind,
      value,
      label,
      points: new Set(rows.map((r) => r.point.id)).size,
      cheapest: row.price!,
      row,
      score: scores.length ? Math.max(...scores) : null,
    };
  };
  const models: SearchGroupCandidate[] = [...modelHit]
    .map((value) => {
      const rows = modelRows.get(value)!;
      return groupCandidate(
        "model",
        value,
        modelFamilyLabel(cheapestRow(rows).point),
        rows,
      );
    })
    .sort(
      (a, b) =>
        prefixed(b.label) - prefixed(a.label) ||
        (b.score ?? -Infinity) - (a.score ?? -Infinity) ||
        a.label.localeCompare(b.label),
    );
  const plans: SearchGroupCandidate[] = [...planHit]
    .map((value) => {
      const rows = planRows.get(value)!;
      return groupCandidate(
        "plan",
        value,
        displayPlan(cheapestRow(rows).point.plan, lang),
        rows,
      );
    })
    .sort(
      (a, b) =>
        prefixed(b.label) - prefixed(a.label) ||
        (a.row.point.price_usd ?? Infinity) -
          (b.row.point.price_usd ?? Infinity) ||
        a.label.localeCompare(b.label),
    );
  return { models, plans, points: searchMatches(gs, query, lang) };
}
export function serialize(s: State): string {
  const d = defaultState();
  const p = new URLSearchParams();
  // The URL language always wins over the stored preference, so it is written
  // even when it matches the default.
  p.set("lang", s.lang);
  if (s.view !== d.view) p.set("view", s.view);
  if (s.board !== d.board) p.set("board", s.board);
  if (s.labels !== d.labels) p.set("labels", s.labels);
  if (s.feeBand !== d.feeBand) p.set("fee", s.feeBand);
  if (s.layout !== d.layout) p.set("layout", s.layout);
  if (s.per !== d.per) p.set("per", s.per);
  if (s.rank !== d.rank) p.set("rank", s.rank);
  for (const id of s.compare) p.append("cmp", id);
  for (const id of s.picked) p.append("pick", id);
  if (s.onlyPicked && s.picked.length) p.set("only", "1");
  if (s.cacheRate !== null) p.set("cache", String(Math.round(s.cacheRate * 1000) / 10));
  if (s.query) p.set("q", s.query);
  if (s.find) p.set("find", s.find);
  if (s.lock) p.set("lock", serializeLock(s.lock));
  if (s.sort !== d.sort) p.set("sort", s.sort);
  if (s.direction !== d.direction) p.set("dir", s.direction);
  if (!s.frontier) p.set("frontier", "0");
  if (s.cheapest) p.set("cheapest", "1");
  // Written with every selection, pick and lock too: restore() reads those
  // without this parameter as a link from before old models were hidden.
  if (s.showSuperseded || s.selected !== null || s.picked.length > 0 || s.lock)
    p.set("old", s.showSuperseded ? "1" : "0");
  if (s.selected !== null) {
    // An explicit empty selection serializes as a lone "sel=" so it stays
    // distinct from an absent parameter (which means "select everything").
    if (s.selected.length)
      for (const id of s.selected) p.append("sel", id);
    else p.set("sel", "");
  }
  for (const k of filterKeys) for (const v of s[k]) p.append(k, v);
  return "#" + p.toString();
}
/** Gemini 4 Helium's id before 2026-12-24, still present in shared links. */
const OLD_HELIUM_ID = /gemini-helium(?![\w-])/g;
export function restore(
  hash: string,
  data: SiteData,
  storedLang: string | null = null,
): { state: State; warning: boolean } {
  const state = defaultState();
  if (storedLang === "zh") state.lang = "zh";
  if (!hash || hash === "#") return { state, warning: false };
  const params = new URLSearchParams(hash.slice(1).replace(OLD_HELIUM_ID, "gemini-4-helium"));
  const legacy = params.get("s");
  if (legacy !== null) return restoreLegacy(legacy, state, data);
  let warning = false;
  const enums: Record<string, [keyof State, string[]]> = {
    lang: ["lang", ["en", "zh"]],
    view: ["view", ["pareto", "price", "allowance", "table", "method"]],
    labels: ["labels", ["frontier", "all"]],
    fee: ["feeBand", ["all", ...feeBands.map((b) => b.id)]],
    layout: ["layout", ["list", "compare"]],
    per: ["per", ["mtok", "task"]],
    rank: ["rank", ["total", "value"]],
    sort: ["sort", ["price", "model", "plan", "score", "allowance", "fee"]],
    dir: ["direction", ["asc", "desc"]],
  };
  for (const [key, [field, values]] of Object.entries(enums)) {
    const value = params.get(key);
    if (value === null) continue;
    // Values from older links that were renamed or dropped.
    if (key === "layout" && value === "cards") {
      state.layout = "compare";
      continue;
    }
    if (key === "labels" && value === "none") continue;
    if (values.includes(value)) Object.assign(state, { [field]: value });
    else warning = true;
  }
  const board = renamedBoard(params.get("board"));
  if (board !== null) {
    if (Object.hasOwn(data.boards, board)) state.board = board;
    else warning = true;
  }
  const frontier = params.get("frontier");
  if (frontier !== null) {
    if (frontier === "0") state.frontier = false;
    else if (frontier === "1") state.frontier = true;
    else warning = true;
  }
  const cheapest = params.get("cheapest");
  if (cheapest === "1") state.cheapest = true;
  else if (cheapest !== null && cheapest !== "0") warning = true;
  const old = params.get("old");
  if (old !== null) {
    if (old === "1") state.showSuperseded = true;
    else if (old !== "0") warning = true;
  } else {
    const shared = new Set([...params.getAll("sel"), ...params.getAll("pick")]);
    const lock = parseLock(params.get("lock") ?? "");
    state.showSuperseded =
      data.points.some(
        (p) =>
          p.superseded_by &&
          (shared.has(p.id) ||
            (lock?.kind === "point" && lock.value === p.id) ||
            (lock?.kind === "model" && lock.value === p.model) ||
            (lock?.kind === "plan" && lock.value === p.plan_id)),
      );
  }
  const query = params.get("q");
  if (query !== null) state.query = query;
  const find = params.get("find");
  if (find !== null) state.find = find;
  const lock = params.get("lock");
  if (lock !== null) {
    const parsed = parseLock(lock);
    const known =
      parsed &&
      (parsed.kind === "point"
        ? data.points.some((p) => p.id === parsed.value)
        : parsed.kind === "model"
          ? data.points.some((p) => p.model === parsed.value)
          : data.points.some((p) => p.plan_id === parsed.value));
    if (known) state.lock = parsed;
    else warning = true;
  }
  const allowanceIds = new Set(
    data.points.filter((p) => p.billing !== "metered" && p.monthly_yi !== null).map((p) => p.id),
  );
  if (params.has("cmp")) {
    const planKeys = new Set(
      data.points.filter((p) => allowanceIds.has(p.id)).map((p) => PLAN_SLOT + planKey(p)),
    );
    // A plan slot is "plan:<plan_id>|<plan name>", so a former name needs the same mapping.
    const wanted = params.getAll("cmp").map((v) => {
      const at = v.startsWith(PLAN_SLOT) && !planKeys.has(v) ? v.indexOf("|") + 1 : 0;
      return at ? v.slice(0, at) + (RENAMED_PLANS.get(v.slice(at)) ?? v.slice(at)) : v;
    });
    const slots = wanted.filter((v) => v === "" || allowanceIds.has(v) || planKeys.has(v));
    if (slots.length !== wanted.length || slots.length > COMPARE_MAX) warning = true;
    state.compare = slots.slice(0, COMPARE_MAX);
  }
  if (params.has("card")) {
    const wanted = params.getAll("card");
    // The card layout is gone: its plans open in the comparison instead.
    const ids = [...new Set(wanted.filter((id) => allowanceIds.has(id)))];
    if (ids.length !== wanted.length || ids.length > COMPARE_MAX) warning = true;
    if (!state.compare.length) state.compare = ids.slice(0, COMPARE_MAX);
  }
  if (params.has("pick")) {
    const ids = new Set(data.points.map((p) => p.id));
    const efforts = new Set(data.mappings.map((m) => m.reasoning_effort ?? UNSTATED));
    const wanted = params.getAll("pick");
    state.picked = [
      ...new Set(
        wanted.filter((pick) => {
          const { id, effort } = parsePick(pick);
          return ids.has(id) && (effort === null || efforts.has(effort));
        }),
      ),
    ];
    if (state.picked.length !== wanted.length) warning = true;
    state.onlyPicked = params.get("only") === "1" && state.picked.length > 0;
  }
  const cacheParam = params.get("cache");
  if (cacheParam !== null) {
    const n = Number(cacheParam);
    if (cacheParam !== "" && Number.isFinite(n) && n >= 0 && n <= 99) {
      state.cacheRate = Math.round(n * 10) / 1000;
    } else {
      warning = true;
    }
  }
  if (params.has("sel")) {
    const wanted = params.getAll("sel").filter((id) => id !== "");
    if (!wanted.length) state.selected = [];
    else {
      const ids = new Set(data.points.map((p) => p.id));
      const kept = wanted.filter((id) => ids.has(id));
      if (kept.length !== wanted.length) warning = true;
      // Models that vendors drop are removed; a link that names only those shows everything.
      if (kept.length) state.selected = kept;
    }
  }
  const opts = options(data);
  for (const k of filterKeys) {
    if (!params.has(k)) continue;
    const wanted = [...new Set(params.getAll(k).map((v) => renameEntity(v, opts[k])))];
    state[k] = wanted.filter((v) => opts[k].includes(v));
    if (state[k].length !== wanted.length) warning = true;
  }
  return fitBoard(data, state, warning);
}
/** A setup filter that the link's board does not have would hide every score. */
function fitBoard(data: SiteData, state: State, warning: boolean): { state: State; warning: boolean } {
  const fitted = { ...state, ...switchBoard(data, state, state.board) };
  return { state: fitted, warning: warning || SETUP_KEYS.some((k) => fitted[k].length !== state[k].length) };
}
/** The Artificial Analysis run of Terminal-Bench was a board of its own until 2026-12-26. */
const renamedBoard = (board: string | null) => (board === "aa_terminal_bench_4" ? "terminal_bench_4" : board);
/** Display names that were renamed after links were shared (xAI → SpaceXAI; Cursor joined SpaceXAI in 2026-08). */
const RENAMED = new Map([
  ...RENAMED_PLANS,
  ["xAI", "SpaceXAI"],
  ["Cursor", "SpaceXAI"],
  // Agent setups got one spelling across boards on 2026-12-26 (HARNESS_NAMES in benchmark_configs.py).
  ["mini-swe-agent", "mini-SWE-agent"],
  ["Mini-SWE-agent", "mini-SWE-agent"],
  ["Codex CLI", "Codex"],
  ["Antigravity CLI", "Antigravity"],
  ["Kimi Code CLI", "Kimi Code"],
  ["Opencode", "OpenCode"],
  // Rare effort levels got one shared filter value on 2026-12-28.
  ...["persistent", "minimal", "non-reasoning", "thinking", "unknown"].map((v): [string, string] => [v, "other"]),
]);
/** Only names that are gone: "Cursor" is still the maker of Composer. */
const renameEntity = (v: string, known: string[]) => (known.includes(v) ? v : (RENAMED.get(v) ?? v));
/** The original "#s=<json>" share format; kept so old links still resolve. */
function restoreLegacy(
  s: string,
  state: State,
  data: SiteData,
): { state: State; warning: boolean } {
  try {
    const raw = JSON.parse(s);
    if (!raw || raw.v !== 1) return { state, warning: true };
    let warning = false;
    const enums = {
      feeBand: ["all", ...feeBands.map((b) => b.id)],
      lang: ["en", "zh"],
      view: ["pareto", "price", "allowance", "method"],
      labels: ["frontier", "all"],
      sort: ["price", "model", "plan", "score", "allowance", "fee"],
      direction: ["asc", "desc"],
    };
    for (const [key, values] of Object.entries(enums)) {
      if (key === "labels" && raw[key] === "none") continue;
      if (values.includes(raw[key])) Object.assign(state, { [key]: raw[key] });
      else if (raw[key] !== undefined) warning = true;
    }
    const board = typeof raw.board === "string" ? renamedBoard(raw.board)! : null;
    if (board !== null && Object.hasOwn(data.boards, board)) state.board = board;
    else if (raw.board !== undefined) warning = true;
    if (typeof raw.frontier === "boolean") state.frontier = raw.frontier;
    if (typeof raw.query === "string") state.query = raw.query;
    // These links predate hiding superseded models, so they always showed them.
    state.showSuperseded = true;
    if (Array.isArray(raw.selected)) {
      const ids = new Set(data.points.map((p) => p.id));
      const selected: string[] = raw.selected.filter(
        (id: unknown) => typeof id === "string" && ids.has(id),
      );
      if (selected.length || !raw.selected.length) state.selected = selected;
      if (selected.length !== raw.selected.length) warning = true;
    } else if (raw.selected !== null && raw.selected !== undefined)
      warning = true;
    const opts = options(data);
    for (const k of filterKeys) {
      if (Array.isArray(raw[k])) {
        const wanted = raw[k].map((v: unknown) => (typeof v === "string" ? renameEntity(v, opts[k]) : ""));
        state[k] = [...new Set<string>(wanted)].filter((v) => opts[k].includes(v));
        if (!wanted.every((v: string) => opts[k].includes(v))) warning = true;
      } else if (raw[k] !== undefined) warning = true;
    }
    return fitBoard(data, state, warning);
  } catch {
    return { state, warning: true };
  }
}
export const number = (n: number | null, lang = "en", digits = 3) =>
  n === null
    ? "—"
    : new Intl.NumberFormat(lang === "zh" ? "zh-CN" : "en-US", {
        maximumFractionDigits: digits,
      }).format(n);
/** A leaderboard score at one precision everywhere: one decimal, none from 1,000 up. */
export const scoreText = (n: number | null, lang = "en") => {
  if (n === null) return "—";
  const d = Math.abs(n) >= 1000 ? 0 : 1;
  return new Intl.NumberFormat(lang === "zh" ? "zh-CN" : "en-US", {
    minimumFractionDigits: d,
    maximumFractionDigits: d,
  }).format(n);
};
/**
 * Short price with fixed decimals per size, so a column lines up: "$0.00300",
 * "$0.1157", "$16.59", "$103". The data keeps 6 significant digits, so
 * ordering and the frontier always use the exact value.
 */
export const price = (n: number | null) => {
  if (n === null) return "—";
  if (n === 0) return "≈$0";
  if (n < 0.00001) return "$" + new Intl.NumberFormat("en-US", { maximumSignificantDigits: 2 }).format(n);
  const d = n < 0.01 ? 5 : n < 1 ? 4 : Number.isInteger(n) || n >= 100 ? 0 : 2;
  return "$" + new Intl.NumberFormat("en-US", { minimumFractionDigits: d, maximumFractionDigits: d }).format(n);
};
/** Full-precision price for the detail dialog ("$0.000595538"). */
export const priceExact = (n: number | null) =>
  n === null
    ? "—"
    : n === 0
      ? "≈$0"
      : "$" +
        new Intl.NumberFormat("en-US", { maximumSignificantDigits: 6 }).format(n);
/** Monthly tokens; estimates get one decimal, small ones two significant digits. */
export const allowance = (p: Point, lang: string) => {
  if (p.monthly_yi === null) return "—";
  const v = lang === "zh" ? p.monthly_yi : p.monthly_yi / 10;
  const d = v >= 1000 ? 0 : v >= 1 ? 1 : v >= 0.1 ? 2 : 3;
  return (
    new Intl.NumberFormat("en-US", { minimumFractionDigits: d, maximumFractionDigits: d }).format(v) +
    (lang === "zh" ? " 億" : " B")
  );
};
/** Tokens per $1 of the fee, always in one unit so that the column can be compared at a glance. */
export const tokensPerDollar = (p: Point, lang: string) => {
  const yi = yiPerDollar(p);
  if (yi === null) return "—";
  const v = lang === "zh" ? yi : yi * 100;
  const d = v >= 100 ? 0 : v >= 10 ? 1 : v >= 0.1 ? 2 : 3;
  return (
    new Intl.NumberFormat("en-US", { minimumFractionDigits: d, maximumFractionDigits: d }).format(v) +
    (lang === "zh" ? " 億" : " M")
  );
};
/** "13×", or "" without a list price to compare with. */
export const apiValueLabel = (p: Point) => {
  const v = apiValueRatio(p);
  return v === null ? "" : `${v.toFixed(v < 9.95 ? 1 : 0)}×`;
};
/** Anthropic 5-minute cache write surcharge over fresh input (platform.claude.com). */
export const ANTHROPIC_CACHE_WRITE_FACTOR = 1.25;

/** True when a point has 3-tier rates and a workload-normalized basis. */
export function isCacheAdjustable(p: Point): boolean {
  if (isUnmetered(p) || !(p.debit_rates ?? p.list_price)) return false;
  return (
    p.workload === "standard" ||
    p.workload === "anthropic" ||
    p.workload === "gemini" ||
    p.workload === "geminiHelium" ||
    p.workload === "lowCache"
  );
}

/** The adopted token mix for a point's workload, or null when not workload-normalized. */
export function baseTokenMix(
  p: Point,
  conventions: SiteData["conventions"],
): { cache: number; input: number; output: number } | null {
  if (p.workload === "standard") return conventions.standardTokenMix;
  if (p.workload === "gemini")
    return conventions.geminiTokenMix ?? conventions.lowCacheTokenMix;
  if (p.workload === "geminiHelium")
    return conventions.geminiHeliumTokenMix ?? conventions.geminiTokenMix ?? conventions.lowCacheTokenMix;
  if (p.workload === "lowCache") return conventions.lowCacheTokenMix;
  if (p.workload === "anthropic") {
    const m = conventions.anthropicTokenMix;
    return { cache: m.cache, input: m.cacheWrite, output: m.output };
  }
  return null;
}

/** Three-part workload at a custom cache-read share; output share stays fixed. */
export function customMixParts(
  cacheRate: number,
  outputShare = 0.005,
): { cache: number; input: number; output: number } {
  const cache = Math.max(0, Math.min(1 - outputShare, cacheRate));
  const input = Math.max(0, 1 - outputShare - cache);
  return { cache, input, output: outputShare };
}

/**
 * Multiplier applied to real_usd_per_mtok (and inverse to monthly allowance)
 * when evaluating `p` at a custom cache hit rate. Returns null when `cacheRate`
 * is null or the point cannot be rescaled (unmetered, raw measured, or missing
 * list prices).
 */
export function cacheScaleFactor(
  p: Point,
  conventions: SiteData["conventions"],
  cacheRate: number | null,
): number | null {
  if (cacheRate === null || !isCacheAdjustable(p)) return null;
  const base = baseTokenMix(p, conventions);
  const lp = p.debit_rates ?? p.list_price;
  if (!base || !lp) return null;
  const fresh =
    p.workload === "anthropic" && p.vendor === "Anthropic"
      ? lp.input * ANTHROPIC_CACHE_WRITE_FACTOR
      : lp.input;
  const b0 = base.cache * lp.cached + base.input * fresh + base.output * lp.output;
  if (!(b0 > 0)) return null;
  const next = customMixParts(cacheRate, base.output);
  if (Math.abs(next.cache - base.cache) < 1e-12) return 1;
  const b1 = next.cache * lp.cached + next.input * fresh + next.output * lp.output;
  if (!(b1 > 0)) return null;
  return b1 / b0;
}

/** The API list price at a custom cache hit rate; a context-tier surcharge in it scales along. */
function customListBlend(p: Point, cacheRate: number, base: ReturnType<typeof customMixParts>): number | null {
  const lp = p.list_price;
  if (!lp || p.list_blended_usd_per_mtok === null) return null;
  const fresh =
    p.workload === "anthropic" && p.vendor === "Anthropic"
      ? lp.input * ANTHROPIC_CACHE_WRITE_FACTOR
      : lp.input;
  const at = (mix: typeof base) => mix.cache * lp.cached + mix.input * fresh + mix.output * lp.output;
  const ratio = at(customMixParts(cacheRate, base.output)) / at(base);
  return ratio > 0 && Number.isFinite(ratio) ? p.list_blended_usd_per_mtok * ratio : null;
}

/**
 * Return a copy of `data` whose workload-normalized points reflect `cacheRate`.
 * Metered APIs scale linearly with the new blended price; dollar/credit-pool
 * subscriptions keep the same pool worth, so usable tokens scale by 1/factor
 * and real unit price scales by factor. Unadjustable points keep their adopted
 * values untouched.
 */
export function applyCacheRate(
  data: SiteData,
  cacheRate: number | null,
): { data: SiteData; adjustedCount: number; totalCount: number } {
  if (cacheRate === null) {
    return { data, adjustedCount: 0, totalCount: data.points.length };
  }
  let adjustedCount = 0;
  const points = data.points.map((p) => {
    const factor = cacheScaleFactor(p, data.conventions, cacheRate);
    if (factor === null) return p;
    adjustedCount++;
    const base = baseTokenMix(p, data.conventions);
    const customBlend = base && customListBlend(p, cacheRate, base);
    const nextListBlended = customBlend === null ? p.list_blended_usd_per_mtok : Number(customBlend.toPrecision(6));
    if (Math.abs(factor - 1) < 1e-12) {
      return nextListBlended === p.list_blended_usd_per_mtok
        ? p
        : { ...p, list_blended_usd_per_mtok: nextListBlended };
    }
    return {
      ...p,
      real_usd_per_mtok: Number((p.real_usd_per_mtok * factor).toPrecision(6)),
      monthly_yi:
        p.monthly_yi === null
          ? null
          : Number((p.monthly_yi / factor).toPrecision(6)),
      monthly_tokens:
        p.monthly_tokens === null
          ? null
          : Math.round(p.monthly_tokens / factor),
      list_blended_usd_per_mtok: nextListBlended,
    };
  });
  return {
    data: { ...data, points },
    adjustedCount,
    totalCount: data.points.length,
  };
}

/** The token mix a converted price assumes, for the detail panel. */
export function workloadLine(
  p: Point,
  conventions: SiteData["conventions"],
  lang: string,
  cacheRate: number | null = null,
): string {
  const zh = lang === "zh";
  const base = baseTokenMix(p, conventions);
  if (!base)
    return zh
      ? "直接採用實測或官方 token 總數，不另換算。"
      : "Uses the measured or official token total as is, without conversion.";
  const m = cacheRate !== null && isCacheAdjustable(p) ? customMixParts(cacheRate, base.output) : base;
  const pct = (n: number) => `${+(n * 100).toFixed(2)}%`;
  // A custom rate prices only Anthropic's own models with cache writes.
  const writes = p.workload === "anthropic" && (m === base || p.vendor === "Anthropic");
  return zh
    ? `用量比例：快取讀取 ${pct(m.cache)} · ${writes ? "快取寫入" : "輸入"} ${pct(m.input)} · 輸出 ${pct(m.output)}`
    : `Token mix: ${pct(m.cache)} cache read · ${pct(m.input)} ${writes ? "cache write" : "input"} · ${pct(m.output)} output`;
}

/** Data-date line for the detail panel: when this quota data was sampled or published. */
export function dataDateLine(p: Point, lang: Lang): string {
  if (!p.data_date) return "";
  const zh = lang === "zh";
  const date = p.data_date.replace("~", zh ? " ~ " : " – ");
  const kind =
    p.data_date_kind === "sample"
      ? zh
        ? "實測取樣"
        : "measured sample"
      : p.data_date_kind === "official"
        ? zh
          ? "官方來源日期"
          : "official source date"
        : p.data_date_kind === "derived"
          ? zh
            ? `衍生，沿用 ${p.data_date_from} 的資料日期`
            : `derived; uses the data date of ${p.data_date_from}`
          : null;
  return kind ? `${date} · ${kind}` : date;
}

/** Official metered API list prices, shown next to the workload basis. */
export function listPriceLine(p: Point, lang: string): string {
  const lp = p.list_price;
  if (!lp) return "";
  const sym = lp.currency === "CNY" ? "¥" : "$";
  const f = (n: number) =>
    sym + new Intl.NumberFormat("en-US", { maximumSignificantDigits: 4 }).format(n);
  const parts = `${f(lp.cached)} / ${f(lp.input)} / ${f(lp.output)}`;
  return lang === "zh"
    ? `API 標價（${sym}/M tokens）：快取讀取 / 輸入 / 輸出 ＝ ${parts}`
    : `API list price (${sym}/M tokens): cache read / input / output = ${parts}`;
}
const METRIC_ZH: Record<string, string> = {
  "Intelligence Index": "智力指數",
  "Net Score": "淨分",
  "Resolution Rate %": "解決率 %",
  "Arena Score": "Arena 分數",
  "Agent Arena Index": "Agent Arena 指數",
  "Net Improvement %": "淨提升 %",
  "Coding Agent Index": "程式設計 Agent 指數",
  "Average task score": "平均任務分",
  "Pass@1 %": "Pass@1 %",
  "Accuracy %": "正確率 %",
};
const EFFORT: Record<string, [string, string]> = {
  none: ["None", "無推理"],
  "non-reasoning": ["Non-reasoning", "非推理"],
  minimal: ["Minimal", "極低"],
  low: ["Low", "低"],
  medium: ["Medium", "中"],
  high: ["High", "高"],
  xhigh: ["xhigh", "超高"],
  max: ["Max", "最高"],
  thinking: ["Thinking", "思考"],
  persistent: ["Persistent", "持續模式"],
  other: ["Other", "其他"],
};
/** Reasoning-effort level in the reader's language; unknown levels stay as published. */
export const effortLabel = (effort: string | null, lang: string) =>
  effort === null ? null : (EFFORT[effort]?.[lang === "zh" ? 1 : 0] ?? effort);
export const filterLabels: Record<FilterKey, [string, string]> = {
  models: ["Model", "模型"],
  vendors: ["Model developer", "模型廠商"],
  channels: ["Channel", "管道"],
  plans: ["Plan", "方案"],
  weights: ["Model weights", "模型權重"],
  billing: ["Billing", "計費方式"],
  confidence: ["Allowance confidence", "額度可信度"],
  harness: ["Agent harness", "Agent 框架"],
  effort: ["Reasoning effort", "推理強度"],
  modes: ["Service mode", "服務模式"],
};
const FILTER_VALUES: Record<string, [string, string]> = {
  unknown: ["Not stated", "未標示"],
  open: ["Open", "開源"],
  closed: ["Closed", "閉源"],
  subscription: ["Subscription", "訂閱"],
  metered: ["Metered API", "計量 API"],
};
/** Reader-facing name of a filter value; model names need the data and stay with the caller. */
export const filterValueLabel = (key: FilterKey, v: string, lang: string): string =>
  FILTER_VALUES[v]?.[lang === "zh" ? 1 : 0] ??
  (key === "effort" || key === "confidence" ? effortLabel(v, lang) : key === "harness" ? harnessLabel(v, lang) : null) ??
  displayPlan(v, lang);
/** Merged rows come from several agent harnesses; real names stay as published. */
export const harnessLabel = (harness: string | null, lang: string) =>
  harness === "Several" ? (lang === "zh" ? "多種框架" : "Several harnesses") : harness;
/** Leaderboard metric in the reader's language; unknown metrics stay as published. */
export const metricLabel = (metric: string, lang: string) =>
  lang === "zh" ? (METRIC_ZH[metric] ?? metric) : metric;
/** Mapping notes are published in English; Chinese shows the translation. */
const MAPPING_NOTE_ZH: Record<string, string> = {
  "Exact served-model reference; quota-measurement effort is unverified.":
    "精確對應所服務的模型；額度實測的推理強度未經驗證。",
  "Exact served-model reference only; product harness and quota-measurement effort are unverified. Not a benchmark measurement of this subscription or API channel.":
    "僅精確對應所服務的模型；產品框架和額度實測的推理強度未經驗證。並非該訂閱或 API 管道的評測結果。",
  "Exact served-model reference only; product harness and quota-measurement effort are unverified. Not a benchmark measurement of this subscription or API channel. Vendor self-reported score, not an official leaderboard run.":
    "僅精確對應所服務的模型；產品框架和額度實測的推理強度未經驗證。並非該訂閱或 API 管道的評測結果。廠商自報成績，非官方榜單資料。",
  "Exact served-model reference only; product harness and quota-measurement effort are unverified. Not a benchmark measurement of this subscription or API channel. Estimated score, not a leaderboard run.":
    "僅精確對應所服務的模型；產品框架和額度實測的推理強度未經驗證。並非該訂閱或 API 管道的評測結果。分數為估計值，非榜單成績。",
};
export const mappingNoteLabel = (note: string, lang: string) =>
  lang === "zh" ? (MAPPING_NOTE_ZH[note] ?? note) : note;
export const safeUrl = (url: string) =>
  /^https?:\/\//i.test(url)
    ? url
    : url.startsWith("/data/")
      ? (import.meta.env?.BASE_URL ?? "/") + url.slice(1)
      : undefined;
/** First URL inside a source text (same match regex as build-data.mjs — the
    character class already excludes CJK and fullwidth punctuation), with
    trailing ASCII sentence punctuation trimmed so the href is clean. */
export const firstUrl = (text: string) =>
  text.match(/https?:\/\/[^\s<>"'\u3000-\u9fff\uff00-\uffef]+/)?.[0]?.replace(/[;,.]+$/, "");

export const manufacturer = (vendor: string) =>
  vendor === "Muse" ? "Meta" : vendor === "Cognition" ? "Devin" : vendor;
/** Short promo/unmetered qualifier for a $0 point, or "" for priced points. */
export function unmeteredNote(p: Point, lang: string): string {
  if (!isUnmetered(p)) return "";
  const until = p.promo_until;
  if (!until) return lang === "zh" ? "不計額度" : "unmetered";
  return lang === "zh"
    ? `促銷至 ${until}，不計額度`
    : `promo until ${until}, unmetered`;
}
/** Short badge for a vendor self-reported score. */
export function selfReportTag(lang: string): string {
  return lang === "zh" ? "廠商自報" : "vendor-reported";
}
/** What a reader must know about a score that is not a leaderboard run. */
export function scoreTag(m: Mapping | null | undefined, lang: string): string | null {
  if (isEstimate(m)) return lang === "zh" ? "估計" : "estimated";
  return m?.score_is_self_reported ? selfReportTag(lang) : null;
}
/** Localize the bracketed provenance tags baked into variant names. */
export function variantLabel(variant: string, lang: string): string {
  if (lang !== "zh") return variant;
  return variant
    .replace(/^Average of /, "平均：")
    .replaceAll("[vendor self-report]", "[廠商自報]")
    .replaceAll("[AA estimate]", "[AA 估計值]")
    .replaceAll("[estimated]", "[估計]");
}
export const isThirdParty = (p: Point) => p.channel !== manufacturer(p.vendor);
export const accessLine = (p: Point) =>
  isThirdParty(p)
    ? `${p.channel} | ${manufacturer(p.vendor)}`
    : p.channel;
/** Characters of the archived plan names that differ in Traditional Chinese. */
const TRADITIONAL: Record<string, string> = {
  时: "時", 闲: "閒", 间: "間", 会: "會", 员: "員", 云: "雲", 炼: "煉",
};
const toTraditional = (s: string) => [...s].map((c) => TRADITIONAL[c] ?? c).join("");
/** The name people use for a plan: details that other columns or the tier name already give are dropped. */
function shortPlan(plan: string): string {
  return plan
    .replace(/^(GLM .*?)\((老客|新客) ¥\d+\)/, (_, name, gen) => `${name}${gen === "老客" ? "v2" : "v3"}`)
    .replace(/ \(¥\d+\)/, "")
    .replace(/ \(老客 ¥\d+\)/, " (老客)")
    .replace(/^(Kimi [A-Z][a-z]+) \d+$/, "$1")
    .replace(/^(Muse Code \w+) Usage\b/, "$1")
    .replace(/^MiniMax M Plan (\w+) \(CN Annual\)$/, "MiniMax $1 (CN) 年付")
    .replace(/^MiniMax M Plan /, "MiniMax ")
    .replace(/^MiMo Token Plan /, "MiMo ")
    .replace("夜间0.8×", "夜间");
}
/** No longer sold; existing subscribers keep them (docs.grok.com, kimi.com and platform.minimax.cn, 2026-12). */
const LEGACY_PLAN = /^(Cursor|SuperGrok|Kimi (Andante|Moderato|Allegretto|Allegro)|MiniMax Token Plan)\b/;
/** Whether new customers cannot buy the plan. */
export const isClosedPlan = (plan: string) =>
  plan.includes("(老客") || LEGACY_PLAN.test(shortPlan(RENAMED_PLANS.get(plan) ?? plan));
export function displayPlan(plan: string, lang: string): string {
  plan = RENAMED_PLANS.get(plan) ?? plan;
  plan = shortPlan(plan);
  if (lang === "zh") plan = plan.replace("阿里云百炼", "百炼").replace("火山方舟", "方舟").replace(/^(MiniMax (?:Go|Explore|Build|Scale)) \(CN\)/, "$1");
  else plan = plan.replace(/^Kimi Andante$/, "Kimi Andante (CN)");
  if (LEGACY_PLAN.test(plan))
    plan += lang === "zh" ? "（舊制）" : " (legacy)";
  if (lang === "zh")
    return toTraditional(plan).replace("老客", "舊客").replace("忙時", "尖峰").replace("閒時", "離峰");
  const words: Record<string, string> = {
    阿里云百炼: "Alibaba CN",
    火山方舟: "Volcengine",
    標準版: "Standard",
    高級版: "Premium",
    旗艦版: "Flagship",
    新客: "New",
    老客: "Existing",
    闲时: "Off-peak",
    中间值: "Midpoint",
    忙时: "Peak",
    " 日间": " (Day)",
    " 夜间": " (Night)",
    " (CN) 年付": " (CN, annual)",
    "促销至 ": "promo until ",
    "导入价至 ": "intro until ",
  };
  return Object.entries(words).reduce(
    (s, [from, to]) => s.replaceAll(from, to),
    plan,
  );
}
export function csv(rows: Row[], lang: string): string {
  const headings =
    lang === "zh"
      ? [
          "資料點ID",
          "模型",
          "管道",
          "方案",
          "計費",
          "月費 USD",
          "原幣價格",
          "幣種",
          "月 token",
          "真實單價 USD/MTok",
          "每題花費 USD",
          "額度可信度",
          "評測配置",
          "分數",
          "估計值",
          "廠商自報",
          "Harness",
          "Effort",
          "分數來源",
          "採用依據",
        ]
      : [
          "Point ID",
          "Model",
          "Channel",
          "Plan",
          "Billing",
          "Monthly fee USD",
          "Original price",
          "Currency",
          "Monthly tokens",
          "Real price USD/MTok",
          "Real cost per task USD",
          "Quota confidence",
          "Benchmark configuration",
          "Score",
          "Estimated score",
          "Vendor self-reported",
          "Harness",
          "Effort",
          "Score source",
          "Adoption source",
        ];
  const escape = (v: unknown) => {
    let t = String(v ?? "");
    if (/^[=+\-@\t\r]/.test(t)) t = "'" + t;
    return '"' + t.replaceAll('"', '""') + '"';
  };
  return (
    "\uFEFF" +
    [
      headings,
      ...rows.map((r) => [
        r.point.id,
        r.point.model_display,
        r.point.channel,
        displayPlan(r.point.plan, lang),
        r.point.billing,
        r.point.billing === "metered" ? null : r.point.price_usd,
        r.point.original_price,
        r.point.currency,
        r.point.monthly_tokens,
        r.point.real_usd_per_mtok,
        r.unit === "task" ? r.price : null,
        r.point.confidence,
        r.mapping?.variant,
        r.score,
        r.mapping?.score_is_estimated,
        r.mapping?.score_is_self_reported,
        r.mapping?.agent_harness,
        r.mapping?.reasoning_effort,
        lang === "zh" ? r.mapping?.source : (r.mapping?.source_en ?? r.mapping?.source),
        lang === "zh" ? r.point.source : (r.point.source_en ?? r.point.source),
      ]),
    ]
      .map((row) => row.map(escape).join(","))
      .join("\r\n")
  );
}
