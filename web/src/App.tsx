import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  ChartScatter,
  Check,
  CaretDown,
  DownloadSimple,
  GithubLogo,
  Info,
  LinkSimple,
  MagnifyingGlass,
  Moon,
  Scales,
  Sun,
  Rows,
  Stack,
  X,
} from "@phosphor-icons/react";
import { ThemeContext, type Theme } from "./theme";
import Chart from "./Chart";
import { unpackData } from "./loadData";
import Ranking from "./Ranking";
import AllowanceCompare from "./AllowanceCompare";
import FloatingWorkbench from "./FloatingWorkbench";
import SelectionCompareBar from "./SelectionCompareBar";
import "./glass.css";
import ResizeHandle from "./ResizeHandle";
import { useIncremental } from "./useIncremental";
import ProviderLogo, { BrandMarks } from "./ProviderLogo";
import { feeBands } from "./domain";
import type { ChartHandle } from "./Chart";
import Modal from "./Modal";
import Method from "./Method";
import type {
  FilterKey,
  Lang,
  Point,
  Row,
  SiteData,
  State,
  View,
} from "./types";
import { dotColors, FALLBACK_COLOR } from "./palette";
import {
  accessLine,
  allowance,
  applyCacheRate,
  barAxis,
  cacheScaleFactor,
  color,
  colors,
  csv,
  dataDateLine,
  defaultState,
  displayPlan,
  filterKeys,
  groups,
  isCacheAdjustable,
  manufacturer,
  modelFamilyLabel,
  number,
  options,
  pareto,
  PLAN_SLOT,
  planKey,
  pointMappingsIndex,
  price,
  priceExact,
  restore,
  rowsFor,
  safeUrl,
  serialize,
  tableRows,
  variantLabel,
  visiblePoints,
  isUnmetered,
  unmeteredNote,
  workloadLine,
  listPriceLine,
  metricLabel,
  effortLabel,
  firstUrl,
  mappingNoteLabel,
} from "./domain";

const REPO = "https://github.com/swear01/real-api-pricing";
const boardLabels: Record<string, string> = {
  arena_code: "Code Arena",
  arena_agent_mode: "Agent Arena",
  aa_intelligence_index: "AA Intelligence",
  aa_omniscience: "AA-Omniscience v1.1",
  aa_coding_agent_index: "AA Coding Agent",
  terminal_bench_4: "Terminal-Bench 4.1",
  aa_terminal_bench_4: "Terminal-Bench 4.1 (AA)",
  frontier_cs_2: "FrontierCS 2",
};
const boardZh: Record<string, string> = {
  arena_code: "Code Arena · 網頁開發",
  arena_agent_mode: "Agent Arena",
  aa_intelligence_index: "AA 智力榜",
  aa_omniscience: "AA 全知榜（世界知識）",
  aa_coding_agent_index: "AA 程式設計 Agent",
  terminal_bench_4: "Terminal-Bench 4.1 終端榜",
  aa_terminal_bench_4: "TB4.1（AA 實測）",
  frontier_cs_2: "FrontierCS 2",
};
const filterLabels: Record<FilterKey, [string, string]> = {
  models: ["Model", "模型"],
  vendors: ["Model developer", "模型廠商"],
  channels: ["Access channel", "訂閱渠道"],
  plans: ["Plan", "套餐"],
  billing: ["Billing", "計費方式"],
  confidence: ["Quota confidence", "額度可信度"],
  harness: ["Agent harness", "Agent 框架"],
  effort: ["Reasoning effort", "推理強度"],
  modes: ["Service mode", "服務模式"],
};
function localLanguage() {
  try {
    return localStorage.getItem("pricing-language");
  } catch {
    return null;
  }
}
function saveLanguage(lang: Lang) {
  try {
    localStorage.setItem("pricing-language", lang);
  } catch {
    /* Storage is optional. */
  }
}
function storedTheme(): Theme | null {
  try {
    const value = localStorage.getItem("pricing-theme");
    return value === "dark" || value === "light" ? value : null;
  } catch {
    return null;
  }
}
function localTheme(): Theme {
  const stored = storedTheme();
  return stored ?? "dark";
}
function saveTheme(theme: Theme) {
  try {
    localStorage.setItem("pricing-theme", theme);
  } catch {
    /* Storage is optional. */
  }
}
function downloadText(content: string, filename: string, mime: string) {
  const url = URL.createObjectURL(new Blob([content], { type: mime }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function CheckBox({
  checked,
  mixed = false,
  onChange,
  label,
}: {
  checked: boolean;
  mixed?: boolean;
  onChange: () => void;
  label: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = mixed;
  }, [mixed]);
  return (
    <input
      ref={ref}
      type="checkbox"
      checked={checked}
      onChange={onChange}
      aria-label={label}
    />
  );
}
const TableRowItem = memo(function TableRowItem({
  row,
  rank,
  lang,
  dark,
  isFrontier,
  isPicked,
  onTogglePick,
  onOpenDetail,
}: {
  row: Row;
  rank: number;
  lang: Lang;
  dark: boolean;
  isFrontier: boolean;
  isPicked: boolean;
  onTogglePick: (id: string) => void;
  onOpenDetail: (row: Row) => void;
}) {
  const zh = lang === "zh";
  const p = row.point;
  const planName = displayPlan(p.plan, lang);
  const config = row.mapping
    ? [
        row.mapping.agent_harness,
        effortLabel(row.mapping.reasoning_effort, lang),
        row.mapping.service_mode,
      ]
        .filter(Boolean)
        .join(" · ")
    : "";
  const confText =
    (zh
      ? { high: "高", medium: "中", low: "低" }
      : { high: "High", medium: "Medium", low: "Low" })[p.confidence] ??
    p.confidence;
  const rowClass = [
    isFrontier ? "frontier-row" : "",
    isPicked ? "is-picked" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <tr onClick={() => onOpenDetail(row)} className={rowClass || undefined}>
      <td className="pick-col" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          className="table-check-btn"
          role="checkbox"
          aria-checked={isPicked}
          aria-label={`${zh ? "對比選擇" : "Select"} ${p.model_display} · ${planName}`}
          onClick={() => onTogglePick(p.id)}
        >
          <span className={`ui-check${isPicked ? " is-checked" : ""}`} aria-hidden="true">
            {isPicked && <Check size={11} weight="bold" />}
          </span>
        </button>
      </td>
      <td className="row-number">{rank}</td>
      <td>
        <button
          type="button"
          className="model-cell"
          onClick={(e) => {
            e.stopPropagation();
            onOpenDetail(row);
          }}
        >
          <ProviderLogo provider={manufacturer(p.vendor)} size={18} />
          <strong>{p.model_display}</strong>
          {config && <small>{config}</small>}
        </button>
      </td>
      <td>
        <span className="plan-cell">
          <i
            className="vendor-dot"
            style={{ background: dotColors(color(p), dark).fill }}
          />
          {planName}
          {p.billing === "metered" && <small>{zh ? "按量計費" : "Pay as you go"}</small>}
        </span>
      </td>
      <td className="numeric real-price">
        {price(p.real_usd_per_mtok)}
      </td>
      <td className="numeric">
        {p.billing === "metered" ? "—" : price(p.price_usd)}
      </td>
      <td className="numeric">{allowance(p, lang)}</td>
      <td className="numeric">
        {number(row.score, lang, 2)}
        {row.mapping?.score_is_estimated && (
          <small>{zh ? "AA 估計值" : "AA estimate"}</small>
        )}
        {row.mapping?.score_is_self_reported && (
          <small>{zh ? "廠商自報" : "vendor self-report"}</small>
        )}
      </td>
      <td>
        <span className={`confidence ${p.confidence}`}>
          {confText}
        </span>
      </td>
    </tr>
  );
});

/** Channel legend clamped to one line; a toggle reveals the wrapped rest. */
function OneLineLegend({
  label,
  signature,
  zh,
  trailing,
  children,
}: {
  label: string;
  signature: string;
  zh: boolean;
  trailing: React.ReactNode;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [hidden, setHidden] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const items = [...el.children] as HTMLElement[];
      const top = items[0]?.offsetTop ?? 0;
      setHidden(items.filter((item) => item.offsetTop > top + 4).length);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [signature]);
  return (
    <div className={open ? "legend-row is-open" : "legend-row"}>
      <div ref={ref} className="legend" role="group" aria-label={label}>
        {children}
      </div>
      {hidden > 0 && (
        <button
          className="legend-more"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
        >
          {open ? (zh ? "收起" : "Less") : `+${hidden}`}
          <CaretDown size={11} />
        </button>
      )}
      {trailing}
    </div>
  );
}

export default function App() {
  const [data, setData] = useState<SiteData | null>(null);
  const [loadError, setLoadError] = useState("");
  const [theme, setTheme] = useState<Theme>(localTheme);
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme;
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", theme === "dark" ? "#0f1113" : "#f5f3ed");
  }, [theme]);
  // Until the user picks a theme explicitly, follow the OS preference.
  useEffect(() => {
    if (typeof matchMedia === "undefined") return;
    const media = matchMedia("(prefers-color-scheme: dark)");
    const change = () => {
      if (!storedTheme()) setTheme(media.matches ? "dark" : "light");
    };
    media.addEventListener("change", change);
    return () => media.removeEventListener("change", change);
  }, []);
  useEffect(() => {
    let cancelled = false;
    // index.html starts this request before the bundle arrives; reuse it.
    const early = (window as { __siteData?: Promise<unknown> }).__siteData;
    (early ?? fetch(import.meta.env.BASE_URL + "data/site.json").then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json();
    }))
      .then((raw) => unpackData(raw as Parameters<typeof unpackData>[0]))
      .then((d) => !cancelled && setData(d))
      .catch((e) => !cancelled && setLoadError(String(e)));
    return () => {
      cancelled = true;
    };
  }, []);
  const zhBoot = localLanguage() === "zh" || /[#&]lang=zh/.test(location.hash);
  if (loadError)
    return (
      <main className="boot" role="alert">
        <ChartScatter size={32} />
        <h1>{zhBoot ? "資料暫時無法載入" : "Data is unavailable"}</h1>
        <p>{loadError}</p>
        <div className="boot-actions">
          <button className="primary" onClick={() => location.reload()}>
            {zhBoot ? "重試" : "Try again"}
          </button>
          <a href={REPO}>{zhBoot ? "開啟源資料" : "Open the source data"}</a>
        </div>
      </main>
    );
  if (!data) return <BootSkeleton />;
  return (
    <ThemeContext.Provider value={theme}>
      <Explorer
        data={data}
        theme={theme}
        onThemeChange={(next) => {
          saveTheme(next);
          document.documentElement.dataset.theme = next;
          setTheme(next);
        }}
      />
    </ThemeContext.Provider>
  );
}
/** Layout-shaped placeholder while site.json loads (no spinner, no layout jump). */
function BootSkeleton() {
  return (
    <div className="skeleton" aria-busy="true" aria-label="Loading">
      <div className="skeleton-header" />
      <div className="page">
        <div className="skeleton-hero">
          <span style={{ width: "46%" }} />
          <span style={{ width: "62%", height: 14 }} />
        </div>
        <div className="skeleton-card" />
      </div>
    </div>
  );
}
function Explorer({
  data,
  theme,
  onThemeChange,
}: {
  data: SiteData;
  theme: Theme;
  onThemeChange: (theme: Theme) => void;
}) {
  const initial = useMemo(() => {
    const r = restore(location.hash, data, localLanguage());
    if (!location.hash) {
      r.state.effort = ["medium", "high", "xhigh"];
    }
    return r;
  }, [data]);
  const [state, setState] = useState<State>(initial.state);
  const [warning, setWarning] = useState(initial.warning);
  const [panel, setPanel] = useState<
    "models" | "filters" | "display" | "download" | "share" | "providers" | null
  >(null);
  const [detail, setDetail] = useState<Row[] | null>(null);
  const [modelSearch, setModelSearch] = useState("");
  const [onlyPicked, setOnlyPicked] = useState(false);
  const tableScroll = useRef<HTMLDivElement>(null);
  const [toast, setToast] = useState("");
  const chart = useRef<ChartHandle | null>(null);
  const zh = state.lang === "zh";
  const t = (en: string, cn: string) => (zh ? cn : en);
  const patch = useCallback(
    (update: Partial<State>) => setState((s) => ({ ...s, ...update })),
    [],
  );
  const openSingleRow = useCallback((r: Row) => setDetail([r]), []);
  useEffect(() => {
    if (!state.picked.length && onlyPicked) setOnlyPicked(false);
  }, [state.picked.length, onlyPicked]);
  const {
    data: activeData,
    adjustedCount,
    totalCount,
  } = useMemo(
    () => applyCacheRate(data, state.cacheRate),
    [data, state.cacheRate],
  );
  useEffect(() => {
    document.documentElement.lang = state.lang === "zh" ? "zh-CN" : "en";
    document.title = zh
      ? "真實 API 定價 · 價格背後的能力"
      : "Real API Pricing · The cost behind the capability";
    saveLanguage(state.lang);
  }, [state.lang, zh]);
  useEffect(() => {
    // Debounced: typing in a search box or dragging a slider must not flood the History API.
    const timer = setTimeout(() => {
      const hash = serialize(state);
      if (location.hash !== hash)
        history.replaceState(null, "", location.pathname + location.search + hash);
    }, 240);
    return () => clearTimeout(timer);
  }, [state]);
  useEffect(() => {
    const change = () => {
      const parsed = restore(location.hash, data, localLanguage());
      setState(parsed.state);
      setWarning(parsed.warning);
    };
    window.addEventListener("hashchange", change);
    return () => window.removeEventListener("hashchange", change);
  }, [data]);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(""), 5000);
    return () => clearTimeout(timer);
  }, [toast]);
  const {
    board, harness, effort, modes, configuration, view, selected, showSuperseded,
    models: selectedModels, vendors, channels, plans, billing, confidence, feeBand,
  } = state;
  // Pre-index the 2,469 benchmark mappings once per board/config change so
  // dragging the cache-rate slider or toggling model/plan filters skips it.
  const indexedMappings = useMemo(
    () => pointMappingsIndex(data, { board, harness, effort, modes, configuration }),
    [data, board, harness, effort, modes, configuration],
  );
  const rows = useMemo(
    () => rowsFor(activeData, state, indexedMappings),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [activeData, indexedMappings, view, selected,
      selectedModels, vendors, channels, plans, billing, confidence, feeBand, showSuperseded],
  );
  const shown = useMemo(
    () => tableRows(rows, state),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rows, state.query, state.sort, state.direction, state.lang],
  );
  const pickedSet = useMemo(() => new Set(state.picked), [state.picked]);
  const tableShown = useMemo(
    () =>
      onlyPicked && pickedSet.size > 0
        ? shown.filter((r) => pickedSet.has(r.point.id))
        : shown,
    [shown, onlyPicked, pickedSet],
  );
  const pts = useMemo(
    () => visiblePoints(activeData, state),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [activeData, view, selected, selectedModels, vendors, channels, plans, billing, confidence, feeBand, showSuperseded],
  );
  const axis = useMemo(() => barAxis(activeData, view), [activeData, view]);
  const allowancePoints = useMemo(
    () =>
      activeData.points.filter(
        (p) =>
          p.billing !== "metered" &&
          p.monthly_yi !== null &&
          (showSuperseded ||
            !p.superseded_by ||
            state.compare.includes(p.id) ||
            state.compare.includes(PLAN_SLOT + planKey(p))),
      ),
    [activeData, showSuperseded, state.compare],
  );
  // Only slots with both a plan and a model count as compared items.
  const completeCompare = state.compare.filter((v) =>
    allowancePoints.some((p) => p.id === v),
  ).length;
  const gs = useMemo(() => groups(rows), [rows]);
  const front = useMemo(() => pareto(gs), [gs]);
  const frontRows = useMemo(
    () => new Set(front.flatMap((g) => g.rows.map((r) => r.key))),
    [front],
  );
  const [highlight, setHighlight] = useState<string | null>(null);
  // Legend counts ignore the channel filter itself, so every channel stays
  // listed (and clickable) while one or more are isolated.
  const legendCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of visiblePoints(data, { ...state, channels: [] }))
      counts.set(p.channel, (counts.get(p.channel) ?? 0) + 1);
    return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, view, selected, selectedModels, vendors, plans, billing, confidence, feeBand, showSuperseded]);
  const opts = useMemo(() => options(data), [data]);
  const selectedIds = useMemo(
    () => new Set(state.selected ?? data.points.map((p) => p.id)),
    [state.selected, data],
  );
  const models = useMemo(() => {
    const map = new Map<string, Point[]>();
    for (const p of activeData.points)
      if (showSuperseded || !p.superseded_by)
        map.set(p.model, [...(map.get(p.model) || []), p]);
    return [...map].sort((a, b) =>
      a[1][0].model_display.localeCompare(b[1][0].model_display),
    );
  }, [activeData, showSuperseded]);
  // Tallies cover the points this panel lists, not the hidden old models.
  const listedCount = models.reduce((n, [, ps]) => n + ps.length, 0);
  const selectedCount = models.reduce(
    (n, [, ps]) => n + ps.filter((p) => selectedIds.has(p.id)).length,
    0,
  );
  const modelNameBySlug = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of data.points)
      if (!map.has(p.model)) map.set(p.model, modelFamilyLabel(p));
    return map;
  }, [data]);
  const activeFilters = filterKeys.flatMap((k) =>
    state[k].map((v) => ({ k, v })),
  );
  const togglePick = useCallback((id: string) => {
    setState((s) => ({
      ...s,
      picked: s.picked.includes(id)
        ? s.picked.filter((x) => x !== id)
        : [...s.picked, id],
    }));
  }, []);
  const removePick = useCallback((id: string) => {
    setState((s) => ({ ...s, picked: s.picked.filter((x) => x !== id) }));
  }, []);
  const clearPicked = useCallback(() => {
    setState((s) => ({ ...s, picked: [] }));
    setOnlyPicked(false);
  }, []);
  const viewPickedInChart = useCallback(() => {
    setState((s) => {
      if (!s.picked.length) return s;
      return {
        ...s,
        selected: [...s.picked],
        models: [],
        plans: [],
        showSuperseded:
          s.showSuperseded ||
          data.points.some((p) => p.superseded_by && s.picked.includes(p.id)),
        view: "pareto",
      };
    });
    setOnlyPicked(false);
  }, [data]);
  const changeSelection = (ids: string[], checked: boolean) => {
    const next = new Set(selectedIds);
    for (const id of ids) checked ? next.add(id) : next.delete(id);
    patch({ selected: next.size === data.points.length ? null : [...next] });
  };
  const subFeeTiers = useMemo(() => {
    const tiers = [
      { id: "0-20", label: "$0–20", match: (usd: number) => usd >= 0 && usd <= 20 },
      { id: "20-60", label: ">$20–$60", match: (usd: number) => usd > 20 && usd <= 60 },
      { id: "60-100", label: ">$60–$100", match: (usd: number) => usd > 60 && usd <= 100 },
      { id: "100-200", label: ">$100–$200", match: (usd: number) => usd > 100 && usd <= 200 },
      { id: "200+", label: ">$200", match: (usd: number) => usd > 200 },
    ];
    return tiers
      .map((tier) => ({
        ...tier,
        plans: [
          ...new Set(
            activeData.points
              .filter((p) => p.billing !== "metered" && p.price_usd !== null && tier.match(p.price_usd))
              .map((p) => p.plan),
          ),
        ],
      }))
      .filter((tier) => tier.plans.length > 0);
  }, [activeData.points]);
  const togglePlanFeeTier = useCallback((tierPlans: string[]) => {
    setState((s) => {
      const allSelected = tierPlans.every((pl) => s.plans.includes(pl));
      const next = allSelected
        ? s.plans.filter((pl) => !tierPlans.includes(pl))
        : [...new Set([...s.plans, ...tierPlans])];
      return { ...s, plans: next };
    });
  }, []);
  const toggleFilter = useCallback((k: FilterKey, v: string) => {
    setState((s) => ({
      ...s,
      [k]: s[k].includes(v) ? s[k].filter((x) => x !== v) : [...s[k], v],
    }));
  }, []);
  const reset = useCallback(() => {
    setState((s) => ({
      ...defaultState(),
      lang: s.lang,
      view: s.view,
      board: s.board,
      layout: s.layout,
      compare: s.compare,
      picked: s.picked,
    }));
    setOnlyPicked(false);
    setWarning(false);
  }, []);
  const filterValue = (v: string, key?: FilterKey) =>
    key === "models"
      ? (modelNameBySlug.get(v) ?? v)
      : key === "effort" && v !== "unknown"
        ? (effortLabel(v, state.lang) ?? v)
        : v === "unknown"
          ? t("Unknown / unreported", "未知 / 未報告")
          : v === "subscription"
            ? t("Subscription", "訂閱")
            : v === "metered"
              ? t("Metered API", "按量 API")
              : v === "high"
                ? t("High", "高")
                : v === "medium"
                  ? t("Medium", "中")
                  : v === "low"
                    ? t("Low", "低")
                    : displayPlan(v, state.lang);
  // Built from state, not location.href: the hash is written on a debounce.
  const shareUrl = location.origin + location.pathname + location.search + serialize(state);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setToast(
        t(
          "Link copied. Your current view and filters are included.",
          "已複製連結，包含當前檢視和篩選。",
        ),
      );
    } catch {
      setPanel("share");
    }
  };
  const tabs: {
    view: View;
    en: string;
    cn: string;
    shortEn: string;
    shortCn: string;
    hintEn: string;
    hintCn: string;
  }[] = [
    {
      view: "pareto",
      en: "Price × capability",
      cn: "價格 × 能力",
      shortEn: "Capability",
      shortCn: "價格×能力",
      hintEn: "Scored models and the current frontier",
      hintCn: "全部有分模型與當前前沿",
    },
    {
      view: "price",
      en: "Real price",
      cn: "真實單價",
      shortEn: "Price",
      shortCn: "真實單價",
      hintEn: "Every subscription and API, cheapest first",
      hintCn: "全部訂閱與 API，由低到高",
    },
    {
      view: "allowance",
      en: "Monthly allowance",
      cn: "月額度",
      shortEn: "Allowance",
      shortCn: "月額度",
      hintEn: "Adopted subscription allowances",
      hintCn: "全部已採用訂閱額度",
    },
    {
      view: "table",
      en: "Full table",
      cn: "完整資料表",
      shortEn: "Table",
      shortCn: "資料表",
      hintEn: "Every plan, configuration and source",
      hintCn: "每個套餐、評測配置與來源",
    },
  ];
  const scored = state.view === "pareto" || state.view === "table";
  const sort = (key: string) =>
    patch({
      sort: key,
      direction:
        state.sort === key && state.direction === "asc" ? "desc" : "asc",
    });
  const sortHead = (key: string, en: string, cn: string, numeric = false) => (
    <th
      className={numeric ? "numeric" : undefined}
      aria-sort={
        state.sort === key
          ? state.direction === "asc"
            ? "ascending"
            : "descending"
          : "none"
      }
    >
      <button onClick={() => sort(key)}>
        {t(en, cn)}
        {state.sort === key ? (
          state.direction === "asc" ? (
            <ArrowUp size={12} />
          ) : (
            <ArrowDown size={12} />
          )
        ) : (
          <CaretDown size={11} className="faint" />
        )}
      </button>
    </th>
  );
  // Reset table scroll ONLY when switching view, leaderboard, or explicit column sort —
  // never when toggling subscriptions/models, sliding cache rate, or picking rows!
  const tableSortKey = `${state.view}|${state.board}|${state.sort}|${state.direction}`;
  useEffect(() => {
    if (tableScroll.current) tableScroll.current.scrollTop = 0;
  }, [tableSortKey]);
  const { limit: tableLimit, sentinel: tableSentinel } = useIncremental(
    tableShown.length,
    `${state.view}|${state.board}`,
    tableScroll,
  );
  const boardInfo = activeData.boards[state.board];
  const boardVersion = boardInfo.name.match(/\bv\d+(?:\.\d+)+/)?.[0];
  return (
    <>
      <a className="skip-link" href="#workspace">
        {t("Skip to the data", "跳到資料")}
      </a>
      <header className="site-header">
        <div className="header-inner">
          <a
            className="brand"
            href="#"
            onClick={(e) => {
              e.preventDefault();
              patch({ view: "pareto" });
            }}
          >
            <ChartScatter size={22} weight="bold" />
            <span>Real API Pricing</span>
          </a>
          <nav aria-label={t("Main navigation", "主導航")}>
            {tabs.map((tab) => (
              <button
                key={tab.view}
                className={state.view === tab.view ? "nav-link current" : "nav-link"}
                aria-current={state.view === tab.view ? "page" : undefined}
                title={t(tab.hintEn, tab.hintCn)}
                onClick={() => patch({ view: tab.view })}
              >
                <span className="tab-long">{t(tab.en, tab.cn)}</span>
                <span className="tab-short" aria-hidden="true">
                  {t(tab.shortEn, tab.shortCn)}
                </span>
              </button>
            ))}
            <button
              className={state.view === "method" ? "nav-link current" : "nav-link"}
              aria-current={state.view === "method" ? "page" : undefined}
              onClick={() => patch({ view: "method" })}
            >
              {t("Method", "計算方法")}
            </button>
          </nav>
          <div className="header-actions">
            <button
              className="icon-button theme-toggle"
              onClick={() => onThemeChange(theme === "dark" ? "light" : "dark")}
              aria-label={
                theme === "dark"
                  ? t("Switch to light mode", "切換為淺色模式")
                  : t("Switch to dark mode", "切換為深色模式")
              }
              title={theme === "dark" ? t("Light mode", "淺色模式") : t("Dark mode", "深色模式")}
            >
              {theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}
            </button>
            <button
              className="language"
              lang={zh ? "en" : "zh-CN"}
              onClick={() => patch({ lang: zh ? "en" : "zh" })}
              title={zh ? "Switch to English" : "切換為中文"}
            >
              {zh ? "EN" : "中文"}
            </button>
            <a
              href={REPO}
              className="icon-button github"
              target="_blank"
              rel="noreferrer"
              aria-label="GitHub"
            >
              <GithubLogo size={19} />
            </a>
          </div>
        </div>
      </header>
      <main className="page" id="main">
        {warning && (
          <div className="notice" role="status">
            <Info size={18} />
            {t(
              "Some saved settings are no longer available and were ignored. Review the selection below.",
              "部分分享設定已失效並被忽略，請檢查當前選擇。",
            )}
            <button
              className="icon-button"
              aria-label={t("Dismiss", "關閉")}
              onClick={() => setWarning(false)}
            >
              <X />
            </button>
          </div>
        )}
        {state.view === "method" ? (
          <Method data={data} lang={state.lang} />
        ) : (
          <>
            <section
              className="workspace workspace-solo"
              id="workspace"
              tabIndex={-1}
              aria-label={t("Data explorer", "資料瀏覽器")}
            >
                {scored && (
                  <div className="workspace-subbar">
                    <div className="board-tabs" role="group" aria-label={t("Leaderboards", "榜單")}>
                      {Object.keys(activeData.boards).map((id) => (
                        <button
                          key={id}
                          className={state.board === id ? "board-tab selected" : "board-tab"}
                          aria-pressed={state.board === id}
                          onClick={() => patch({ board: id })}
                        >
                          {(zh ? boardZh : boardLabels)[id] || activeData.boards[id].name}
                        </button>
                      ))}
                    </div>
                    <div className="subbar-right">
                      <p className="view-context">
                        <span>
                          {metricLabel(boardInfo.metric, state.lang)}
                          {boardVersion ? ` ${boardVersion}` : ""}
                        </span>
                        <a href={boardInfo.url} target="_blank" rel="noreferrer" title={`${t("Snapshot", "快照")} ${boardInfo.snapshot}`}>
                          {boardInfo.snapshot}
                          <ArrowUpRight size={12} />
                        </a>
                      </p>
                    </div>
                  </div>
                )}
              <div className="workspace-top">
                <div className="workspace-controls">
                  <FloatingWorkbench
                    baseData={data}
                    activeData={activeData}
                    state={state}
                    theme={theme}
                    opts={opts}
                    adjustedCount={adjustedCount}
                    totalCount={totalCount}
                    selectedCount={selectedCount}
                    listedCount={listedCount}
                    onPatch={patch}
                    onToggleFilter={toggleFilter}
                    onOpenExactModal={() => setPanel("models")}
                    onResetAll={reset}
                  />

                  <div className="chart-actions">
                    {state.view !== "pareto" && (
                      <label className="search toolbar-search">
                        <MagnifyingGlass size={15} />
                        <input
                          type="search"
                          aria-label={t("Search", "搜尋")}
                          placeholder={t("Filter rows…", "過濾列表…")}
                          value={state.query}
                          onChange={(e) => patch({ query: e.target.value })}
                        />
                        {state.query && (
                          <button
                            className="icon-button"
                            onClick={() => patch({ query: "" })}
                            aria-label={t("Clear search", "清空搜尋")}
                          >
                            <X size={13} />
                          </button>
                        )}
                      </label>
                    )}
                    <span className="results-count">
                      {state.view === "pareto" ? (
                        <>
                          <b>{pts.length}</b> {t("pts", "點")}
                        </>
                      ) : state.view === "allowance" && state.layout === "compare" ? (
                        <>
                          <b>{completeCompare}</b> {t("cmp", "項")}
                        </>
                      ) : (
                        <>
                          <b>{state.view === "table" ? tableShown.length : shown.length}</b>{" "}
                          {t("rows", "條")}
                        </>
                      )}
                    </span>
                    <button
                      className="icon-button"
                      title={t("Copy a link to this view", "複製當前檢視連結")}
                      aria-label={t("Copy a link to this view", "複製當前檢視連結")}
                      onClick={() => void copy()}
                    >
                      <LinkSimple size={17} />
                    </button>
                    <button
                      className="icon-button"
                      title={t("Download", "下載")}
                      aria-label={t("Download", "下載")}
                      onClick={() => setPanel("download")}
                    >
                      <DownloadSimple size={17} />
                    </button>
                  </div>
                </div>
              </div>

                {state.view === "allowance" && (
                  <div className="workspace-subbar allowance-subbar">
                    <div className="fee-bands" role="group" aria-label={t("Monthly subscription fee", "訂閱月費分檔")}>
                      <span className="fee-label">{t("Monthly fee", "月費")}</span>
                      <div className="segmented">
                        <button aria-pressed={state.feeBand === "all"} onClick={() => patch({ feeBand: "all" })}>
                          {t("All", "全部")}
                        </button>
                        {feeBands.map((b) => (
                          <button
                            key={b.id}
                            aria-pressed={state.feeBand === b.id}
                            title={zh ? b.labelZh : b.labelEn}
                            onClick={() => patch({ feeBand: b.id })}
                          >
                            {b.label}
                          </button>
                        ))}
                      </div>
                      <span
                        className="fee-note"
                        tabIndex={0}
                        role="note"
                        title={t(
                          "USD per month · CNY plans use the project exchange rate. All includes plans over $300.",
                          "美元 / 月 · 人民幣套餐按專案匯率折算；全部包含超過 $300 的套餐。",
                        )}
                        aria-label={t(
                          "USD per month · CNY plans use the project exchange rate. All includes plans over $300.",
                          "美元 / 月 · 人民幣套餐按專案匯率折算；全部包含超過 $300 的套餐。",
                        )}
                      >
                        <Info size={15} />
                      </span>
                    </div>
                    <div className="layout-switch segmented" role="group" aria-label={t("Layout", "展示方式")}>
                      {(
                        [
                          ["list", <Rows size={15} />, "Ranking", "排行"],
                          ["compare", <Stack size={15} />, "Compare", "分欄對比"],
                        ] as const
                      ).map(([layout, icon, en, cn]) => (
                        <button
                          key={layout}
                          aria-pressed={state.layout === layout}
                          onClick={() => patch({ layout })}
                        >
                          {icon}
                          <span>{t(en, cn)}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {(activeFilters.length > 0 || state.selected !== null || state.cacheRate !== null) && (
                  <div className="chips">
                    {state.cacheRate !== null && (
                      <button onClick={() => patch({ cacheRate: null })}>
                        {t("Cache hit", "快取命中率")}: {Math.round(state.cacheRate * 100)}%
                        <X size={12} />
                      </button>
                    )}
                    {state.selected !== null && (
                      <button onClick={() => patch({ selected: null })}>
                        {selectedCount} {t("selected points", "已選資料點")}
                        <X size={12} />
                      </button>
                    )}
                    {activeFilters.map(({ k, v }) => (
                      <button key={k + v} onClick={() => toggleFilter(k, v)}>
                        {filterLabels[k][zh ? 1 : 0]}: {filterValue(v, k)}
                        <X size={12} />
                      </button>
                    ))}
                    <button className="clear-all" onClick={reset}>
                      {t("Reset all", "重置全部")}
                    </button>
                  </div>
                )}

                <OneLineLegend
                  label={t("Access channels", "訂閱渠道")}
                  signature={legendCounts.map(([c, n]) => c + n).join("|")}
                  zh={zh}
                  trailing={
                    state.view === "pareto" && state.frontier ? (
                      <span className="frontier-legend">
                        <i />
                        {t("Frontier", "當前前沿")}
                      </span>
                    ) : null
                  }
                >
                  {legendCounts.map(([c, n]) => {
                    const active = state.channels.includes(c);
                    const muted = state.channels.length > 0 && !active;
                    return (
                      <button
                        key={c}
                        className={`legend-item${active ? " active" : ""}${muted ? " muted" : ""}`}
                        aria-pressed={active}
                        title={
                          active
                            ? t(`Stop filtering by ${c}`, `取消只看 ${c}`)
                            : t(`Show only ${c}`, `只看 ${c}`)
                        }
                        onMouseEnter={() => setHighlight(c)}
                        onMouseLeave={() => setHighlight(null)}
                        onFocus={() => setHighlight(c)}
                        onBlur={() => setHighlight(null)}
                        onClick={() => {
                          setHighlight(null);
                          toggleFilter("channels", c);
                        }}
                      >
                        <i
                          style={{
                            background: dotColors(colors[c] ?? FALLBACK_COLOR, theme === "dark").fill,
                          }}
                        />
                        {c}
                        <span className="legend-count">{n}</span>
                      </button>
                    );
                  })}
                </OneLineLegend>

                {(!pts.length || (state.view === "pareto" && !gs.length)) &&
                !(
                  state.view === "allowance" &&
                  state.layout === "compare"
                ) ? (
                  <div className="empty">
                    <ChartScatter size={35} />
                    <h3>{t("No points to plot", "沒有可繪製的資料點")}</h3>
                    <p>
                      {pts.length
                        ? t(
                            "These models have no matching score for this benchmark configuration. Their data is still in the table.",
                            "當前模型沒有匹配的榜單配置分數，仍可在表格中檢視。",
                          )
                        : t(
                            "Try another selection or clear your filters.",
                            "請調整選擇或清除篩選。",
                          )}
                    </p>
                    <button onClick={reset}>
                      {t("Reset selection", "恢復全部資料")}
                    </button>
                  </div>
                ) : state.view === "table" ? null : state.view === "allowance" && state.layout === "compare" ? (
                  <AllowanceCompare
                    points={allowancePoints}
                    rows={rows}
                    state={state}
                    onChange={(compare) => patch({ compare })}
                    onSelect={setDetail}
                  />
                ) : state.view !== "pareto" ? (
                  <Ranking
                    rows={rows}
                    state={state}
                    axis={axis}
                    highlight={highlight}
                    onSelect={setDetail}
                    handle={chart}
                    onQuery={(query) => patch({ query })}
                    picked={state.picked}
                    onTogglePick={togglePick}
                    onlyPicked={onlyPicked}
                  />
                ) : (
                  <Chart
                    rows={rows}
                    state={state}
                    data={activeData}
                    theme={theme}
                    highlight={highlight}
                    onSelect={setDetail}
                    onSearch={(find, lock) => patch({ find, lock })}
                    handle={chart}
                  />
                )}


                {state.view === "table" && pts.length > 0 && (
                  <div className="table-view">
                    <div
                      className="table-scroll"
                      ref={tableScroll}
                      role="region"
                      tabIndex={0}
                      aria-label={t("Scrollable data table", "可滾動資料明細表")}
                    >
                      <table>
                        <thead>
                          <tr>
                            <th className="pick-col">{t("Pick", "對比")}</th>
                            <th className="row-number">#</th>
                            {sortHead("model", "Model", "模型")}
                            {sortHead("plan", "Plan · channel", "套餐 · 渠道")}
                            {sortHead("price", "Real price / MTok", "真實單價 / MTok", true)}
                            {sortHead("fee", "Monthly fee", "訂閱月費", true)}
                            {sortHead("allowance", "Monthly tokens", "月 token", true)}
                            {sortHead("score", "Score", "分數", true)}
                            <th>{t("Quota confidence", "額度可信度")}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {tableShown.slice(0, tableLimit).map((r, i) => (
                            <TableRowItem
                              key={r.key}
                              row={r}
                              rank={i + 1}
                              lang={state.lang}
                              dark={theme === "dark"}
                              isFrontier={frontRows.has(r.key)}
                              isPicked={pickedSet.has(r.point.id)}
                              onTogglePick={togglePick}
                              onOpenDetail={openSingleRow}
                            />
                          ))}
                          {tableLimit < tableShown.length && (
                            <tr className="sentinel-row" aria-hidden="true">
                              <td colSpan={9}>
                                <span ref={(el) => void (tableSentinel.current = el)}>
                                  {t("Loading more rows…", "正在載入更多行…")}
                                </span>
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                      {!tableShown.length && (
                        <div className="empty table-empty">
                          <h3>{t("No matching rows", "沒有匹配的行")}</h3>
                          <button
                            onClick={() => {
                              patch({ query: "" });
                              setOnlyPicked(false);
                            }}
                          >
                            {t("Clear the search", "清除搜尋")}
                          </button>
                        </div>
                      )}
                    </div>
                    <ResizeHandle
                      target={tableScroll}
                      label={t("Drag to resize the table · double-click to reset", "拖動調整表格高度，雙擊恢復")}
                    />
                  </div>
                )}
            </section>

            {state.picked.length > 0 && (
              <SelectionCompareBar
                points={activeData.points}
                rows={rows}
                picked={state.picked}
                view={state.view}
                lang={state.lang}
                onlyPicked={onlyPicked}
                onToggleOnlyPicked={() => setOnlyPicked((v) => !v)}
                onRemove={removePick}
                onClear={clearPicked}
                onSelect={setDetail}
                onViewInChart={viewPickedInChart}
              />
            )}

          </>
        )}
      </main>
      <footer className="site-footer">
        <div className="footer-inner">
          <span>
            {t("Updated", "資料更新")} {String(data.generatedAt).slice(0, 10)} · {data.points.length}{" "}
            {t("plan and model combinations", "個方案與模型組合")}
          </span>
          <nav aria-label={t("Footer", "頁尾")}>
            <a href={`${REPO}/blob/main/SOURCES.md`} target="_blank" rel="noreferrer">
              {t("Sources", "資料來源")}
            </a>
            <a href={import.meta.env.BASE_URL + "data/points.json"} download>
              {t("Open data", "開放資料")}
            </a>
            <a href={`${REPO}/blob/main/LICENSE`} target="_blank" rel="noreferrer">
              MIT
            </a>
          </nav>
        </div>
      </footer>
      {toast && (
        <div className="toast" role="status">
          <Check size={18} />
          {toast}
        </div>
      )}
      {panel && (
        <Modal
          title={
            panel === "models"
              ? t("Choose models & plans", "選擇模型與套餐")
              : panel === "filters"
                ? t("Refine your view", "篩選資料")
                : panel === "share"
                  ? t("Share this view", "分享當前檢視")
                  : t("Take the data with you", "下載圖表與資料")
          }
          onClose={() => setPanel(null)}
          wide={panel === "models" || panel === "filters"}
          closeLabel={t("Close", "關閉")}
        >
          {panel === "models" && (
            <>
              <p className="panel-description">
                {t(
                  "Choose a model, then refine its access channels and plans. All selections update the chart and table together.",
                  "選擇整個模型，或展開選擇具體渠道和套餐。圖表與表格同步更新。",
                )}
              </p>
              <label className="search">
                <MagnifyingGlass size={18} />
                <input
                  autoFocus
                  value={modelSearch}
                  onChange={(e) => setModelSearch(e.target.value)}
                  placeholder={t(
                    "Search any model, channel or plan…",
                    "搜尋模型、渠道或套餐…",
                  )}
                  aria-label={t("Search model selection", "搜尋模型選擇")}
                />
              </label>
              <div className="selection-actions">
                <span>
                  {selectedCount} / {listedCount}{" "}
                  {t("selected", "已選擇")}
                </span>
                <button onClick={() => patch({ selected: null })}>
                  {t("Select all", "全選")}
                </button>
                <button onClick={() => patch({ selected: [] })}>
                  {t("Clear", "清空")}
                </button>
                <button
                  onClick={() => {
                    patch({ selected: null });
                    setModelSearch("");
                  }}
                >
                  {t("Restore default", "恢復預設")}
                </button>
              </div>
              <div className="model-list">
                {models
                  .filter(([, points]) =>
                    points.some((p) =>
                      `${p.model_display} ${p.channel} ${displayPlan(p.plan, state.lang)}`
                        .toLowerCase()
                        .includes(modelSearch.toLowerCase()),
                    ),
                  )
                  .map(([id, points]) => {
                    const selected = points.filter((p) =>
                      selectedIds.has(p.id),
                    ).length;
                    return (
                      <details key={id} className="model-group">
                        <summary>
                          <span onClick={(e) => e.stopPropagation()}>
                            <CheckBox
                              checked={selected === points.length}
                              mixed={selected > 0 && selected < points.length}
                              onChange={() =>
                                changeSelection(
                                  points.map((p) => p.id),
                                  selected !== points.length,
                                )
                              }
                              label={points[0].model_display}
                            />
                          </span>
                          <span className="model-summary">
                            <strong className="model-with-logo">
                              <ProviderLogo provider={manufacturer(points[0].vendor)} />
                              {points[0].model_display}
                            </strong>
                            <small>
                              {manufacturer(points[0].vendor)} · {points.length}{" "}
                              {t("plans", "個套餐")}
                            </small>
                          </span>
                          <span className="selection-fraction">
                            {selected}/{points.length}
                          </span>
                          <CaretDown size={14} />
                        </summary>
                        <div className="plan-options">
                          {[...new Set(points.map((p) => p.channel))].map(
                            (channel) => (
                              <div key={channel}>
                                <h4>{channel}</h4>
                                {points
                                  .filter((p) => p.channel === channel)
                                  .map((p) => (
                                    <label key={p.id}>
                                      <input
                                        type="checkbox"
                                        checked={selectedIds.has(p.id)}
                                        onChange={() =>
                                          changeSelection(
                                            [p.id],
                                            !selectedIds.has(p.id),
                                          )
                                        }
                                      />
                                      <span>
                                        {displayPlan(p.plan, state.lang)}
                                      </span>
                                      <small>
                                        {price(p.real_usd_per_mtok)} / MTok
                                      </small>
                                    </label>
                                  ))}
                              </div>
                            ),
                          )}
                        </div>
                      </details>
                    );
                  })}
              </div>
              <div className="panel-bottom">
                <button className="primary" onClick={() => setPanel(null)}>
                  {t("Show selection", "檢視所選資料")}
                  <ArrowUpRight size={16} />
                </button>
              </div>
            </>
          )}
          {panel === "filters" && (
            <>
              <p className="panel-description">
                {t(
                  "Selections within a group are combined. Different groups narrow the results together. Configuration filters affect score references; unscored plans remain in the table.",
                  "同組條件取並集，不同組共同篩選。評測配置篩選影響分數參考，無匹配分數的套餐仍保留在表格中。",
                )}
              </p>
              <div className="filter-grid">
                {filterKeys.map((k) => (
                  <fieldset key={k}>
                    <legend>
                      {filterLabels[k][zh ? 1 : 0]}{" "}
                      {state[k].length > 0 && (
                        <button onClick={() => patch({ [k]: [] })}>
                          {t("Clear", "清除")}
                        </button>
                      )}
                    </legend>
                    {k === "plans" && subFeeTiers.length > 0 && (
                      <div className="segmented plan-fee-tiers" role="group" aria-label={t("By subscription price", "依訂閱月費快選")}>
                        {subFeeTiers.map((tier) => {
                          const allSelected = tier.plans.every((pl) => state.plans.includes(pl));
                          return (
                            <button
                              key={tier.id}
                              type="button"
                              aria-pressed={allSelected}
                              onClick={() => togglePlanFeeTier(tier.plans)}
                            >
                              {tier.label}
                            </button>
                          );
                        })}
                      </div>
                    )}
                    <div className="filter-options">
                      {opts[k].map((v) => (
                        <label key={v}>
                          <input
                            type="checkbox"
                            checked={state[k].includes(v)}
                            onChange={() => toggleFilter(k, v)}
                          />
                          {filterValue(v, k)}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                ))}
              </div>
              <div className="panel-bottom">
                <button
                  onClick={() =>
                    patch(Object.fromEntries(filterKeys.map((k) => [k, []])))
                  }
                >
                  {t("Clear all filters", "清除全部篩選")}
                </button>
                <button className="primary" onClick={() => setPanel(null)}>
                  {t("Show results", "檢視結果")} · {pts.length}
                </button>
              </div>
            </>
          )}
          {panel === "download" && (
            <div className="download-list">
              <h3>{t("Current selection", "當前選擇")}</h3>
              {(state.view === "price" || state.view === "allowance") && (
                <p className="panel-description">
                  {t(
                    "Ranking images include every filtered row, not only the rows on screen.",
                    "排名圖片包含全部篩選行，不只是螢幕上可見的行。",
                  )}
                </p>
              )}
              {state.view !== "table" && (["png", "svg"] as const).map((format) => (
                <button
                  key={format}
                  disabled={!chart.current || state.view === "method"}
                  onClick={async () => {
                    try {
                      await chart.current?.download(format);
                      setToast(t("Chart exported.", "圖表已匯出。"));
                    } catch {
                      setToast(
                        t(
                          "Could not export the chart. Please try again.",
                          "圖表匯出失敗，請重試。",
                        ),
                      );
                    }
                  }}
                >
                  <DownloadSimple />
                  {t("Chart", "圖表")} · {format.toUpperCase()}
                  <ArrowUpRight />
                </button>
              ))}
              <button
                onClick={() =>
                  downloadText(
                    csv(shown, state.lang),
                    "real-api-pricing-selection.csv",
                    "text/csv;charset=utf-8",
                  )
                }
              >
                <DownloadSimple />
                {t("Table", "表格")} · CSV
                <ArrowUpRight />
              </button>
              <h3>{t("Complete source data", "完整源資料")}</h3>
              {[
                "adopted.csv",
                "points.csv",
                "points.json",
                "benchmark-configurations.json",
                "benchmark-points.json",
                "conventions.json",
              ].map((f) => (
                <a key={f} href={import.meta.env.BASE_URL + "data/" + f} download>
                  <DownloadSimple />
                  {f}
                  <ArrowUpRight />
                </a>
              ))}
            </div>
          )}
          {panel === "share" && (
            <>
              <p>
                {t(
                  "Copy this link to restore the same view and filters.",
                  "複製連結即可恢復相同檢視和篩選。",
                )}
              </p>
              <textarea
                className="share-url"
                readOnly
                value={shareUrl}
                onFocus={(e) => e.target.select()}
                aria-label={t("Share link", "分享連結")}
              />
            </>
          )}
        </Modal>
      )}
      {detail && (
        <Modal
          title={t("Behind the number", "資料依據")}
          wide
          onClose={() => setDetail(null)}
          closeLabel={t("Close", "關閉")}
        >
          <Details
            rows={detail}
            data={activeData}
            baseData={data}
            cacheRate={state.cacheRate}
            lang={state.lang}
            pickedSet={pickedSet}
            onTogglePick={togglePick}
          />
        </Modal>
      )}
    </>
  );
}
function Details({
  rows,
  data,
  baseData,
  cacheRate,
  lang,
  pickedSet,
  onTogglePick,
}: {
  rows: Row[];
  data: SiteData;
  baseData: SiteData;
  cacheRate: number | null;
  lang: Lang;
  pickedSet: Set<string>;
  onTogglePick: (id: string) => void;
}) {
  const zh = lang === "zh";
  const t = (en: string, cn: string) => (zh ? cn : en);
  const points = [...new Map(rows.map((r) => [r.point.id, r.point])).values()];
  const baseById = new Map(baseData.points.map((p) => [p.id, p]));
  return (
    <div className="details-content">
      {rows.length > 1 && (
        <p className="reference-note">
          {t(
            "This coordinate contains multiple plan/configuration references. Each is retained below.",
            "此座標包含多個套餐或評測配置，以下逐一保留。",
          )}
        </p>
      )}
      {points.map((p) => {
        const basePoint = baseById.get(p.id) ?? p;
        const scale = cacheScaleFactor(basePoint, data.conventions, cacheRate);
        const adjustable = isCacheAdjustable(basePoint);
        const inCompare = pickedSet.has(p.id);
        return (
        <article key={p.id}>
          <div className="detail-title">
            <BrandMarks point={p} />
            <h3>{p.model_display}</h3>
            <button
              type="button"
              className={`detail-pick-btn${inCompare ? " is-picked" : ""}`}
              onClick={() => onTogglePick(p.id)}
            >
              {inCompare ? <Check size={13} weight="bold" /> : <Scales size={13} />}
              {inCompare
                ? t("In compare dock", "已在對比臺")
                : t("Add to compare", "加入對比臺")}
            </button>
          </div>
          <p className="detail-sub">
            <i className="vendor-dot" style={{ background: color(p) }} />
            {displayPlan(p.plan, lang)} · {accessLine(p)}
          </p>
          {dataDateLine(p, lang) !== "" && (
            <p className="detail-date">
              <small>{t("Data date", "資料日期")}</small> {dataDateLine(p, lang)}
            </p>
          )}
          {cacheRate !== null && (
            <p className={adjustable ? "detail-cache-note is-adjusted" : "detail-cache-note"}>
              {adjustable && scale !== null
                ? zh
                  ? `自定義快取命中率 ${Math.round(cacheRate * 100)}%：單價為預設口徑的 ${number(scale, "zh", 2)}×（原 ${priceExact(basePoint.real_usd_per_mtok)}/MTok${basePoint.monthly_yi !== null ? ` · 原月額度 ${allowance(basePoint, "zh")}` : ""}）`
                  : `Custom ${Math.round(cacheRate * 100)}% cache hit rate: ${number(scale, "en", 2)}× default unit price (adopted ${priceExact(basePoint.real_usd_per_mtok)}/MTok${basePoint.monthly_yi !== null ? ` · adopted ${allowance(basePoint, "en")}` : ""})`
                : zh
                  ? "此項為未折算 raw 口徑、不計額度或缺少三段標價，未隨自定義快取命中率重算。"
                  : "Unchanged by custom cache hit rate (raw measured, unmetered, or missing 3-tier list prices)."}
            </p>
          )}
          <div className="detail-metrics">
            <div>
              <small>{t("Real price / MTok", "真實單價 / MTok")}</small>
              <strong>{priceExact(p.real_usd_per_mtok)}</strong>
            </div>
            <div>
              <small>{t("Monthly tokens", "月 token")}</small>
              <strong>{allowance(p, lang)}</strong>
            </div>
            <div>
              <small>{t("Quota confidence", "額度可信度")}</small>
              <strong>
                {(zh
                  ? { high: "高", medium: "中", low: "低" }
                  : { high: "High", medium: "Medium", low: "Low" })[p.confidence] ?? p.confidence}
              </strong>
            </div>
          </div>
          <div className="formula">
            {p.billing === "metered" ? (
              cacheRate !== null && adjustable ? (
                t(
                  `Metered API · public token prices re-weighted at ${Math.round(cacheRate * 100)}% cache reads.`,
                  `按量 API · 三段公開標價按自定義 ${Math.round(cacheRate * 100)}% 快取命中率重算。`,
                )
              ) : p.workload === "anthropic" ? (
                t(
                  "Metered API · public token prices weighted by the Anthropic workload (input share at the 5-minute cache-write rate).",
                  "按量 API · 三段公開標價按 Anthropic 統一負載加權（普通輸入份額按 5 分鐘快取寫價計）。",
                )
              ) : (
                t(
                  "Metered API · public token prices weighted by the project standard workload.",
                  "按量 API · 三段公開標價按專案標準負載加權。",
                )
              )
            ) : isUnmetered(p) ? (
              <>
                {price(p.price_usd)} {t("/ month", "/ 月")} ÷{" "}
                {t("unbounded usage", "無界可用量")} → ≈$0 / MTok ·{" "}
                {unmeteredNote(p, lang)} ·{" "}
                {t(
                  "promotional price, not a permanent allowance",
                  "促銷價，非永久口徑",
                )}
              </>
            ) : (
              <>
                {price(p.price_usd)} {t("/ month", "/ 月")}
                {p.currency === "CNY" ? ` (¥${p.original_price})` : ""} ÷{" "}
                {number(p.monthly_tokens, lang, 0)} tokens × 1,000,000 ≈{" "}
                {priceExact(p.real_usd_per_mtok)} / MTok
              </>
            )}
          </div>
          {p.billing === "subscription" && !isUnmetered(p) && (
            <div className="basis">
              <small>{t("Quota basis", "額度怎麼來")}</small>
              {p.workload ? (
                <p>{workloadLine(p, data.conventions, lang, cacheRate)}</p>
              ) : null}
              {p.list_price ? (
                <p>
                  {listPriceLine(p, lang)}
                  {p.list_blended_usd_per_mtok != null &&
                    t(
                      ` · ${cacheRate !== null && adjustable ? "custom-load" : "standard-load"} blended ≈ ${price(p.list_blended_usd_per_mtok)}/MTok`,
                      `；${cacheRate !== null && adjustable ? "自定義負載" : "標準負載"}加權 ≈ ${price(p.list_blended_usd_per_mtok)}/MTok`,
                    )}
                </p>
              ) : null}
            </div>
          )}
          <details className="evidence-fold">
            <summary>
              {t(
                "Adoption evidence · source and rationale (translated from the Chinese record)",
                "取捨理由與來源",
              )}
            </summary>
            <p className="original-text">
              {zh ? p.source : (p.source_en ?? p.source)}
            </p>
            {p.decision_note && (
              <p className="original-text">
                {zh ? p.decision_note : (p.decision_note_en ?? p.decision_note)}
              </p>
            )}
            {p.note && p.note !== p.decision_note && (
              <p className="original-text">
                {zh ? p.note : (p.note_en ?? p.note)}
              </p>
            )}
            <div className="source-links">
              {p.evidence.map((e, i) => (
                <a key={i} href={safeUrl(e.url)} target="_blank" rel="noreferrer">
                  {e.label}
                  <ArrowUpRight size={13} />
                </a>
              ))}
              <a
                href={`${REPO}/tree/main/data/research`}
                target="_blank"
                rel="noreferrer"
              >
                {t("Browse the public evidence archive", "瀏覽公開證據存檔")}
                <ArrowUpRight size={13} />
              </a>
            </div>
          </details>
          <h4>{t("Capability score", "能力分數")}</h4>
          {rows
            .filter((r) => r.point.id === p.id && r.mapping)
            .map((r) => {
              const m = r.mapping!;
              const srcText = zh ? m.source : (m.source_en ?? m.source);
              const srcUrl = firstUrl(srcText ?? "");
              const srcAnnotation = srcUrl
                ? (srcText ?? "").split(srcUrl).slice(1).join("").trim()
                : srcText;
              const recordNote = zh ? m.record_note_zh : m.record_note_en;
              return (
                <section className="configuration-detail" key={r.key}>
                  <strong>{variantLabel(m.variant, lang)}</strong>
                  <dl>
                    <dt>{t("Score", "分數")}</dt>
                    <dd>{number(m.score, lang, 4)}{m.score_is_estimated ? t(" · AA estimate; independent evaluation pending", " · AA 估計值，獨立評測待完成") : ""}{m.score_is_self_reported ? t(" · vendor self-report, not an official leaderboard run", " · 廠商自報成績，非官方榜單資料") : ""}</dd>
                    {(m.score_low != null || m.score_high != null) && (
                      <>
                        <dt>{t("Score interval", "分數區間")}</dt>
                        <dd>{`${number(m.score_low, lang)} – ${number(m.score_high, lang)}`}</dd>
                      </>
                    )}
                    {(m.agent_harness || m.reasoning_effort || m.service_mode) && (
                      <>
                        <dt>{t("Tested with", "測試設定")}</dt>
                        <dd>
                          {[m.agent_harness, effortLabel(m.reasoning_effort, lang), m.service_mode]
                            .filter(Boolean)
                            .join(" · ")}
                        </dd>
                      </>
                    )}
                    <dt>{t("Match to this model", "與此模型的對應")}</dt>
                    <dd>
                      {(zh
                        ? { high: "高", medium: "中", low: "低" }
                        : { high: "High", medium: "Medium", low: "Low" })[m.mapping_confidence] ??
                        m.mapping_confidence}
                    </dd>
                    {(m.mean_cost_usd_per_task ?? m.median_cost_usd_per_task) != null && (
                      <>
                        <dt>{t("API cost per test task", "每個測試任務的 API 成本")}</dt>
                        <dd>{price((m.mean_cost_usd_per_task ?? m.median_cost_usd_per_task)!)}</dd>
                      </>
                    )}
                  </dl>
                  <p className="original-text">{mappingNoteLabel(m.mapping_note, lang)}</p>
                  <a href={safeUrl(firstUrl(m.source) ?? m.source)} target="_blank" rel="noreferrer">
                    {data.boards[m.board]?.name ?? m.board}
                    <ArrowUpRight size={14} />
                  </a>
                  <details className="evidence-fold">
                    <summary>
                      {t("Score source · original record", "分數來源 · 原始記錄")}
                    </summary>
                    <dl>
                      <dt>{t("Source page", "來源頁面")}</dt>
                      <dd>
                        {srcUrl ? (
                          <a href={safeUrl(srcUrl)} target="_blank" rel="noreferrer">
                            {srcUrl}
                            <ArrowUpRight size={12} />
                          </a>
                        ) : null}
                        {srcAnnotation ? ` ${srcAnnotation}` : null}
                      </dd>
                      <dt>{t("Checked", "核對日期")}</dt>
                      <dd>{m.checked_at}</dd>
                      <dt>{t("Board label", "榜單原名")}</dt>
                      <dd>{m.board_label}</dd>
                      <dt>{t("Archived snapshot", "存檔快照")}</dt>
                      <dd>
                        <a href={m.archive_url} target="_blank" rel="noreferrer">
                          {m.archive}
                          <ArrowUpRight size={12} />
                        </a>
                      </dd>
                      {recordNote ? (
                        <>
                          <dt>{t("Record note", "原始記錄備註")}</dt>
                          <dd className="original-text">{recordNote}</dd>
                        </>
                      ) : null}
                    </dl>
                  </details>
                </section>
              );
            })}
          {!rows.some((r) => r.point.id === p.id && r.mapping) && (
            <p>
              {t(
                "No score matches the selected benchmark and configuration filters.",
                "所選榜單與配置篩選沒有匹配分數。",
              )}
            </p>
          )}
        </article>
        );
      })}
    </div>
  );
}