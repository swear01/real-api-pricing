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
  planSearchText,
  filterKeys,
  filterLabels,
  filterValueLabel,
  groups,
  isCacheAdjustable,
  manufacturer,
  modelFamilyLabel,
  bestMapping,
  parsePick,
  pickId,
  picksOf,
  isEstimate,
  pareto,
  PLAN_SLOT,
  defaultCompare,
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
  scoreText,
  workloadLine,
  listPriceLine,
  metricLabel,
  effortLabel,
  harnessLabel,
  boardSetups,
  switchBoard,
  firstUrl,
  mappingNoteLabel,
  number,
  priceUnit,
  isScored,
  rankMetric,
  rowFor,
  rowPrice,
  unitSuffix,
} from "./domain";

const REPO = "https://github.com/swear01/real-api-pricing";
const boardLabels: Record<string, string> = {
  arena_code: "Code Arena",
  arena_agent_mode: "Agent Arena",
  aa_intelligence_index: "AA Intelligence",
  aa_omniscience: "AA-Omniscience v1.1",
  aa_coding_agent_index: "AA Coding Agent",
  terminal_bench_4: "Terminal-Bench 4.1",
  vibe_code_bench: "Vibe Code Bench",
};
const boardZh: Record<string, string> = {
  ...boardLabels,
  aa_intelligence_index: "AA 智力榜",
  aa_omniscience: "AA 全知榜",
};
/** The reference board comes first; the rest keep the data order. */
const FIRST_BOARD = "aa_intelligence_index";
const boardOrder = (ids: string[]) =>
  [...ids].sort((a, b) => Number(b === FIRST_BOARD) - Number(a === FIRST_BOARD));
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
  onTogglePick: (row: Row) => void;
  onOpenDetail: (row: Row) => void;
}) {
  const zh = lang === "zh";
  const p = row.point;
  const planName = displayPlan(p.plan, lang);
  const config = row.mapping
    ? [
        // A merged row averages several setups; the detail panel lists them.
        row.mapping.agent_harness === "Several" ? null : row.mapping.agent_harness,
        // The top effort is the usual setup; only name the exceptions.
        row.mapping.reasoning_effort === "max" ? null : effortLabel(row.mapping.reasoning_effort, lang),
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
          aria-label={`${zh ? "選取比較" : "Select to compare"} ${p.model_display}${config && ` (${config})`} · ${planName}`}
          onClick={() => onTogglePick(row)}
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
          {p.billing === "metered" && <small>{zh ? "隨用隨付" : "Pay as you go"}</small>}
        </span>
      </td>
      <td className="numeric real-price">
        {row.price === null ? (
          <>
            {price(p.real_usd_per_mtok)}
            <small>/M tokens</small>
          </>
        ) : (
          price(row.price)
        )}
      </td>
      <td className="numeric">
        {p.billing === "metered" ? "—" : price(p.price_usd)}
      </td>
      <td className="numeric">{allowance(p, lang)}</td>
      <td className="numeric">
        {scoreText(row.score, lang)}
        {row.mapping?.score_is_estimated && (
          <small>
            {isEstimate(row.mapping) ? (zh ? "估計" : "estimated") : zh ? "AA 估計值" : "AA estimate"}
          </small>
        )}
        {row.mapping?.score_is_self_reported && (
          <small>{zh ? "廠商自報" : "vendor self-report"}</small>
        )}
      </td>
      <td className="conf-col">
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
      ?.setAttribute("content", theme === "dark" ? "#141518" : "#f9f9fc");
  }, [theme]);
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
/** Marks the history entries that this page wrote. */
const OWN_ENTRY = { app: true };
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
  const initial = useMemo(() => restore(location.hash, data, localLanguage()), [data]);
  const [state, setState] = useState<State>(initial.state);
  const [warning, setWarning] = useState(initial.warning);
  const [panel, setPanel] = useState<
    "models" | "download" | "share" | null
  >(null);
  const [detail, setDetailGroups] = useState<Row[][] | null>(null);
  const setDetail = useCallback((rows: Row[] | null) => setDetailGroups(rows ? [rows] : null), []);
  const [modelSearch, setModelSearch] = useState("");
  const tableTop = useRef<HTMLDivElement>(null);
  const [toast, setToast] = useState("");
  const chart = useRef<ChartHandle | null>(null);
  const zh = state.lang === "zh";
  const t = (en: string, cn: string) => (zh ? cn : en);
  const patch = useCallback(
    (update: Partial<State>) => setState((s) => ({ ...s, ...update })),
    [],
  );
  const openSingleRow = useCallback((r: Row) => setDetail([r]), []);
  const onlyPicked = state.onlyPicked && state.picked.length > 0;
  const unit = priceUnit(data, state);
  // A cost per task has the board's own token mix, so the cache rate waits there unused.
  const cacheRate = unit === "mtok" ? state.cacheRate : null;
  const { data: activeData } = useMemo(
    () => applyCacheRate(data, cacheRate),
    [data, cacheRate],
  );
  useEffect(() => {
    document.documentElement.lang = state.lang === "zh" ? "zh-Hant" : "en";
    document.title = zh
      ? "真實 API 定價 · 能力背後的成本"
      : "Real API Pricing · The cost behind the capability";
    saveLanguage(state.lang);
  }, [state.lang, zh]);
  // The state the address was last asked to show; null right after the browser moved to another entry.
  const written = useRef<State | null>(null);
  useEffect(() => {
    const before = written.current;
    written.current = state;
    const url = (s: State) => location.pathname + location.search + serialize(s);
    if (before && before.view !== state.view) {
      // Another tab is a step that Back returns from, with the settings it had.
      history.replaceState(OWN_ENTRY, "", url(before));
      history.pushState(OWN_ENTRY, "", url(state));
      return;
    }
    // Debounced: typing in a search box or dragging a slider must not flood the History API.
    const timer = setTimeout(() => {
      if (location.hash !== serialize(state) || !history.state) history.replaceState(OWN_ENTRY, "", url(state));
    }, 240);
    return () => clearTimeout(timer);
  }, [state]);
  useEffect(() => {
    const change = () => {
      const parsed = restore(location.hash, data, localLanguage());
      written.current = null;
      // Back keeps the language chosen since; only a link from elsewhere sets it.
      setState((s) => (history.state ? { ...parsed.state, lang: s.lang } : parsed.state));
      setWarning(parsed.warning);
      setDetail(null);
      setPanel(null);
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
    board, harness, effort, modes, configuration, view, selected, showSuperseded, cheapest,
    models: selectedModels, vendors, channels, plans, weights, billing, confidence, feeBand,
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
    [activeData, indexedMappings, view, state.per, selected,
      selectedModels, vendors, channels, plans, weights, billing, confidence, feeBand, showSuperseded, cheapest],
  );
  // Every point with its best score, for prices shown outside the filtered rows.
  const pointRows = useMemo(
    () =>
      new Map(
        activeData.points.map((p) => {
          const ms = indexedMappings.get(p.id) ?? [];
          const best = ms.length ? bestMapping(ms) : null;
          return [p.id, rowFor(p, best, unit)];
        }),
      ),
    [activeData, indexedMappings, unit],
  );
  // A picked effort stays in the comparison when the test-setup filters hide it.
  const boardMappings = useMemo(
    () => pointMappingsIndex(activeData, { board, harness: [], effort: [], modes: [], configuration }),
    [activeData, board, configuration],
  );
  const shown = useMemo(
    () => tableRows(rows, state),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rows, state.query, state.sort, state.direction, state.lang],
  );
  const tableShown = useMemo(
    () =>
      onlyPicked
        ? shown.filter((r) => picksOf(state.picked, r).length > 0)
        : shown,
    [shown, onlyPicked, state.picked],
  );
  const pts = useMemo(
    () => visiblePoints(activeData, state),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [activeData, view, selected, selectedModels, vendors, channels, plans, weights, billing, confidence, feeBand, showSuperseded],
  );
  const metric = rankMetric(data, state);
  const axis = useMemo(() => barAxis(activeData, metric, board), [activeData, metric, board]);
  const allowancePoints = useMemo(() => {
    const listed = activeData.points.filter((p) => p.billing !== "metered" && p.monthly_yi !== null);
    const current = new Set(listed.filter((p) => !p.superseded_by).map(planKey));
    return listed.filter(
      (p) =>
        showSuperseded ||
        !p.superseded_by ||
        selectedModels.includes(p.model) ||
        state.compare.includes(p.id) ||
        // A shared plan slot stays usable when the plan only has old models.
        (!current.has(planKey(p)) && state.compare.includes(PLAN_SLOT + planKey(p))),
    );
  }, [activeData, showSuperseded, selectedModels, state.compare]);
  const comparing = state.view === "allowance" && state.layout === "compare";
  const compare = useMemo(
    () =>
      !comparing || state.compare.length
        ? state.compare
        : defaultCompare(rows.map((r) => r.point), indexedMappings, state.picked),
    [comparing, state.compare, rows, indexedMappings, state.picked],
  );
  // The capability chart ignores the list search and "Picked only", so its CSV does too.
  const csvRows = () =>
    state.view === "pareto"
      ? tableRows(rows, { ...state, query: "" })
      : comparing
        ? comparedRows
        : tableShown;
  const comparedRows = compare.flatMap((id) => pointRows.get(id) ?? []);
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
    const all = { ...state, channels: [] };
    // The price list leaves out models without a cost per task.
    const points =
      view === "price"
        ? new Set(rowsFor(data, all, indexedMappings).map((r) => r.point))
        : visiblePoints(data, all);
    // A chosen channel stays listed at 0, so it can be switched off where it was switched on.
    for (const c of state.channels) counts.set(c, 0);
    for (const p of points) counts.set(p.channel, (counts.get(p.channel) ?? 0) + 1);
    return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, indexedMappings, view, state.per, channels, selected, selectedModels, vendors, plans, weights, billing, confidence, feeBand, showSuperseded]);
  const setups = useMemo(() => boardSetups(data, state.board), [data, state.board]);
  const selectedIds = useMemo(
    () => new Set(state.selected ?? data.points.map((p) => p.id)),
    [state.selected, data],
  );
  const models = useMemo(() => {
    const map = new Map<string, Point[]>();
    for (const p of activeData.points)
      if (showSuperseded || !p.superseded_by || selectedModels.includes(p.model))
        map.set(p.model, [...(map.get(p.model) || []), p]);
    return [...map].sort((a, b) =>
      a[1][0].model_display.localeCompare(b[1][0].model_display),
    );
  }, [activeData, showSuperseded, selectedModels]);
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
  const togglePick = useCallback((row: Row) => {
    setState((s) => {
      const own = picksOf(s.picked, row);
      const picked = own.length ? s.picked.filter((x) => !own.includes(x)) : [...s.picked, pickId(row)];
      return { ...s, picked, onlyPicked: s.onlyPicked && picked.length > 0 };
    });
  }, []);
  const removePick = useCallback((id: string) => {
    setState((s) => {
      const picked = s.picked.filter((x) => x !== id);
      return { ...s, picked, onlyPicked: s.onlyPicked && picked.length > 0 };
    });
  }, []);
  const clearPicked = useCallback(() => {
    setState((s) => ({ ...s, picked: [], onlyPicked: false }));
  }, []);
  const viewPickedInChart = useCallback(() => {
    setState((s) => {
      if (!s.picked.length) return s;
      const ids = [...new Set(s.picked.map((pick) => parsePick(pick).id))];
      return {
        ...s,
        selected: ids,
        models: [],
        plans: [],
        showSuperseded:
          s.showSuperseded ||
          data.points.some((p) => p.superseded_by && ids.includes(p.id)),
        view: "pareto",
        // Two ticked plans of one model both have to be drawn.
        cheapest: false,
        labels: s.cheapest ? "frontier" : s.labels,
        onlyPicked: false,
      };
    });
  }, [data]);
  const changeSelection = (ids: string[], checked: boolean) => {
    const next = new Set(selectedIds);
    for (const id of ids) checked ? next.add(id) : next.delete(id);
    // Judge "all" and "none" by the listed points, so hidden old models never linger in the selection.
    const listed = models.flatMap(([, ps]) => ps.map((p) => p.id));
    const on = listed.filter((id) => next.has(id)).length;
    patch({ selected: on === 0 ? [] : on === listed.length ? null : [...next] });
  };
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
      per: s.per,
      rank: s.rank,
      compare: s.compare,
      picked: s.picked,
    }));
    setWarning(false);
  }, []);
  // Built from state, not location.href: the hash is written on a debounce.
  const shareUrl = location.origin + location.pathname + location.search + serialize(state);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setToast(
        t(
          "Link copied with current view and filters.",
          "已複製連結（含目前畫面與篩選條件）。",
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
      en: "All plans",
      cn: "全部方案",
      shortEn: "All plans",
      shortCn: "全部方案",
      hintEn: "Every plan, configuration and source",
      hintCn: "每個方案、測試設定與來源",
    },
  ];
  const current = tabs.find((n) => n.view === state.view);
  const heading = current && (zh ? current.cn : current.en);
  const scored = isScored(data, state);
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
  // Return to the first row ONLY after switching view, leaderboard, or column sort —
  // never when toggling subscriptions/models, sliding cache rate, or picking rows!
  const tableSortKey = `${state.view}|${state.board}|${metric}|${state.sort}|${state.direction}`;
  useEffect(() => {
    const el = tableTop.current;
    const top = el?.getBoundingClientRect().top ?? 0;
    if (top < 0) window.scrollBy(0, top);
  }, [tableSortKey]);
  const { limit: tableLimit, sentinel: tableSentinel } = useIncremental(
    tableShown.length,
    `${state.view}|${state.board}`,
  );
  const boardInfo = activeData.boards[state.board];
  const boardVersion = boardInfo.name.match(/\bv\d+(?:\.\d+)+/)?.[0];
  return (
    <>
      <a
        className="skip-link"
        href="#workspace"
        onClick={(e) => {
          // The hash holds the page's settings, so the link must not replace it.
          e.preventDefault();
          (document.getElementById("workspace") ?? document.getElementById("main"))?.focus();
        }}
      >
        {t("Skip to the data", "跳到資料")}
      </a>
      <header className="site-header">
        <div className="header-inner">
          <a
            className="brand"
            href="#"
            aria-label="Real API Pricing"
            onClick={(e) => {
              e.preventDefault();
              patch({ view: "pareto" });
            }}
          >
            <ChartScatter size={22} weight="bold" />
            <span>Real API Pricing</span>
          </a>
          <nav aria-label={t("Main navigation", "主要導覽")}>
            {tabs.map((tab) => (
              <button
                key={tab.view}
                className={state.view === tab.view ? "nav-link current" : "nav-link"}
                aria-current={state.view === tab.view ? "page" : undefined}
                title={t(tab.hintEn, tab.hintCn)}
                onClick={() => patch({ view: tab.view })}
              >
                <span className="tab-long">{t(tab.en, tab.cn)}</span>
                <span className="tab-short">{t(tab.shortEn, tab.shortCn)}</span>
              </button>
            ))}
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
              lang={zh ? "en" : "zh-Hant"}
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
      <main className="page" id="main" tabIndex={-1}>
        {heading && <h1 className="sr-only">{heading}</h1>}
        {warning && (
          <div className="notice" role="status">
            <Info size={18} />
            {t(
              "Some settings are no longer available and were ignored. Review the selection below.",
              "部分設定已失效並略過，請確認下方選擇。",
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
                {(scored || state.view === "price") && (
                  <div className="workspace-subbar">
                    {state.view === "price" && (
                      <div className="rank-switch" role="group" aria-label={t("Price per", "計價單位")}>
                        <span className="fee-label">{t("Price per", "計價單位")}</span>
                        <div className="segmented">
                          <button aria-pressed={unit === "mtok"} onClick={() => patch({ per: "mtok" })}>
                            {t("1M tokens", "百萬 token")}
                          </button>
                          <button
                            aria-pressed={unit === "task"}
                            title={t(
                              "What one benchmark task costs on the plan, from the tokens the test really used",
                              "跑完一題評測，在這個方案上實際要花多少",
                            )}
                            onClick={() =>
                              patch({
                                per: "task",
                                ...(boardInfo.cost_per_task ? {} : switchBoard(data, state, FIRST_BOARD)),
                              })
                            }
                          >
                            {t("Task", "每題")}
                          </button>
                        </div>
                      </div>
                    )}
                    {scored && (
                      <>
                        <div className="board-tabs" role="group" aria-label={t("Leaderboards", "榜單")}>
                          {boardOrder(Object.keys(activeData.boards))
                            // A board without costs has nothing to list per task.
                            .filter((id) => state.view !== "price" || activeData.boards[id].cost_per_task)
                            .map((id) => (
                              <button
                                key={id}
                                className={state.board === id ? "board-tab selected" : "board-tab"}
                                aria-pressed={state.board === id}
                                onClick={() => patch(switchBoard(data, state, id))}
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
                      </>
                    )}
                  </div>
                )}
              <div className="workspace-top">
                <div className="workspace-controls">
                  <FloatingWorkbench
                    baseData={data}
                    activeData={activeData}
                    pointRows={pointRows}
                    state={state}
                    theme={theme}
                    setups={setups}
                    selectedCount={selectedCount}
                    listedCount={listedCount}
                    onPatch={patch}
                    onToggleFilter={toggleFilter}
                    onOpenExactModal={() => setPanel("models")}
                    onResetAll={reset}
                  />

                  <div className="chart-actions">
                    {state.view !== "pareto" && !comparing && (
                      <label className="search toolbar-search">
                        <MagnifyingGlass size={15} />
                        <input
                          type="search"
                          aria-label={t("Search", "搜尋")}
                          placeholder={t("Search…", "搜尋…")}
                          value={state.query}
                          onChange={(e) => patch({ query: e.target.value })}
                        />
                        {state.query && (
                          <button
                            className="icon-button"
                            onClick={() => patch({ query: "" })}
                            aria-label={t("Clear search", "清除搜尋")}
                          >
                            <X size={13} />
                          </button>
                        )}
                      </label>
                    )}
                    {!comparing && (
                      <span className="results-count">
                        {state.view === "pareto" ? (
                          <>
                            <b>{rows.filter((r) => r.mapping).length}</b> {t("pts", "點")}
                          </>
                        ) : (
                          <>
                            <b>{tableShown.length}</b>{" "}
                            {t("rows", "列")}
                          </>
                        )}
                      </span>
                    )}
                    <button
                      className="icon-button"
                      title={t("Copy link to this view", "複製目前畫面連結")}
                      aria-label={t("Copy link to this view", "複製目前畫面連結")}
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
                    <div className="fee-bands" role="group" aria-label={t("Monthly fee", "月費")}>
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
                          "USD/mo · CNY plans converted at project exchange rate. “All” includes plans over $300.",
                          "美元 / 月 · 人民幣方案依專案匯率換算；「全部」包含超過 $300 的方案。",
                        )}
                        aria-label={t(
                          "USD/mo · CNY plans converted at project exchange rate. “All” includes plans over $300.",
                          "美元 / 月 · 人民幣方案依專案匯率換算；「全部」包含超過 $300 的方案。",
                        )}
                      >
                        <Info size={15} />
                      </span>
                    </div>
                    {state.layout === "list" && (
                      <div className="rank-switch" role="group" aria-label={t("Rank by", "排序依據")}>
                        <span className="fee-label">{t("Rank by", "排序依據")}</span>
                        <div className="segmented">
                          <button aria-pressed={state.rank === "total"} onClick={() => patch({ rank: "total" })}>
                            {t("Monthly total", "每月總額度")}
                          </button>
                          <button aria-pressed={state.rank === "value"} onClick={() => patch({ rank: "value" })}>
                            {t("Per $1", "每 $1 額度")}
                          </button>
                        </div>
                      </div>
                    )}
                    <div className="layout-switch segmented" role="group" aria-label={t("Layout", "顯示方式")}>
                      {(
                        [
                          ["list", <Rows size={15} />, "Ranking", "排行"],
                          ["compare", <Stack size={15} />, "Compare", "並排比較"],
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

                {(activeFilters.length > 0 || state.selected !== null || cacheRate !== null) && (
                  <div className="chips">
                    {cacheRate !== null && (
                      <button onClick={() => patch({ cacheRate: null })}>
                        {t("Cache hit rate", "快取命中率")}: {Math.round(cacheRate * 100)}%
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
                        {filterLabels[k][zh ? 1 : 0]}:{" "}
                        {k === "models" ? (modelNameBySlug.get(v) ?? v) : filterValueLabel(k, v, state.lang)}
                        <X size={12} />
                      </button>
                    ))}
                    <button className="clear-all" onClick={reset}>
                      {t("Reset all", "全部重設")}
                    </button>
                  </div>
                )}

                {!comparing && <OneLineLegend
                  label={t("Channels", "管道")}
                  signature={legendCounts.map(([c, n]) => c + n).join("|")}
                  zh={zh}
                  trailing={
                    state.view === "pareto" && state.frontier ? (
                      <span className="frontier-legend">
                        <i />
                        {t("Frontier", "前沿")}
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
                </OneLineLegend>}

                {(!pts.length || (state.view === "pareto" && !gs.length) || (state.view === "price" && !rows.length)) &&
                !comparing ? (
                  <div className="empty">
                    <ChartScatter size={35} />
                    <h3>{t("No points to plot", "沒有可繪製的資料點")}</h3>
                    <p>
                      {pts.length
                        ? t(
                            "These models have no matching score for this benchmark and test setup. Their data is still in the table.",
                            "這些模型在此評測與測試設定下沒有符合的分數，資料仍保留在表格中。",
                          )
                        : t(
                            "Try another selection or clear your filters.",
                            "請調整選擇或清除篩選。",
                          )}
                    </p>
                    <button onClick={reset}>
                      {t("Reset selection", "重設選擇")}
                    </button>
                  </div>
                ) : state.view === "table" ? null : comparing ? (
                  <AllowanceCompare
                    points={allowancePoints}
                    rows={rows}
                    state={state}
                    compare={compare}
                    onChange={(compare) => patch({ compare })}
                    onSelect={setDetail}
                  />
                ) : state.view !== "pareto" ? (
                  <Ranking
                    rows={rows}
                    state={state}
                    metric={metric}
                    boardName={(zh ? boardZh : boardLabels)[state.board] || boardInfo.name}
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
                    onSelect={(rows, nearby = []) => setDetailGroups([rows, ...nearby.map(g => g.rows)])}
                    onSearch={(find, lock) => patch({ find, lock })}
                    handle={chart}
                  />
                )}


                {state.view === "table" && pts.length > 0 && (
                  <div className="table-view">
                    <div
                      className="table-wrap"
                      ref={tableTop}
                    >
                      <table aria-label={t("All plans", "全部方案")}>
                        <thead>
                          <tr>
                            <th className="pick-col" aria-label={t("Compare", "比較")} />
                            <th className="row-number">#</th>
                            {sortHead("model", "Model", "模型")}
                            {sortHead("plan", "Plan", "方案")}
                            {sortHead("price", `$${unitSuffix(unit, "en")}`, `$${unitSuffix(unit, "zh")}`, true)}
                            {sortHead("fee", "Monthly fee", "月費", true)}
                            {sortHead("allowance", "Tokens / month", "token / 月", true)}
                            {sortHead("score", "Score", "分數", true)}
                            <th className="conf-col">{t("Confidence", "可信度")}</th>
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
                              isPicked={picksOf(state.picked, r).length > 0}
                              onTogglePick={togglePick}
                              onOpenDetail={openSingleRow}
                            />
                          ))}
                          {tableLimit < tableShown.length && (
                            <tr className="sentinel-row" aria-hidden="true">
                              <td colSpan={9}>
                                <span ref={(el) => void (tableSentinel.current = el)}>
                                  {t("Loading more rows…", "載入更多資料列…")}
                                </span>
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                      {!tableShown.length && (
                        <div className="empty table-empty">
                          <h3>{t("No matching rows", "沒有符合的資料列")}</h3>
                          <button
                            onClick={() => {
                              patch({ query: "", onlyPicked: false });
                            }}
                          >
                            {state.query ? t("Clear search", "清除搜尋") : t("Show all", "顯示全部")}
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                )}
            </section>

            {state.picked.length > 0 && (
              <SelectionCompareBar
                points={activeData.points}
                mappings={indexedMappings}
                allMappings={boardMappings}
                unit={unit}
                picked={state.picked}
                view={state.view}
                lang={state.lang}
                onlyPicked={onlyPicked}
                onToggleOnlyPicked={() => patch({ onlyPicked: !onlyPicked })}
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
          <nav aria-label={t("Footer", "頁尾")}>
            <a href={`#lang=${state.lang}&view=method`} target="_blank" rel="noreferrer">
              {t("How prices are calculated", "計算方法")}
            </a>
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
              ? t("Choose models & plans", "選擇模型與方案")
              : panel === "share"
                ? t("Share view", "分享畫面")
                : t("Download chart & data", "下載圖表與資料")
          }
          onClose={() => setPanel(null)}
          wide={panel === "models"}
          closeLabel={t("Close", "關閉")}
        >
          {panel === "models" && (
            <>
              <p className="panel-description">
                {t(
                  "Select models, or expand to choose specific channels and plans.",
                  "選擇模型，或展開勾選個別管道與方案。",
                )}
              </p>
              <label className="search">
                <MagnifyingGlass size={18} />
                <input
                  autoFocus
                  value={modelSearch}
                  onChange={(e) => setModelSearch(e.target.value)}
                  placeholder={t(
                    "Search models, channels, or plans…",
                    "搜尋模型、管道或方案…",
                  )}
                  aria-label={t("Search models", "搜尋模型")}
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
                  {t("Clear", "清除")}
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
                      `${p.model_display} ${p.channel} ${displayPlan(p.plan, state.lang)} ${planSearchText(p.plan)}`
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
                              {t("plans", "個方案")}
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
                                        {rowPrice(pointRows.get(p.id)!, state.lang)}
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
                  {t("Show selection", "顯示所選項目")}
                  <ArrowUpRight size={16} />
                </button>
              </div>
            </>
          )}
          {panel === "download" && (
            <div className="download-list">
              <h3>{t("Current selection", "目前選擇")}</h3>
              {(state.view === "price" || state.view === "allowance") && !comparing && (
                <p className="panel-description">
                  {t(
                    "Ranking images hold the whole list. Expand a model first to include its other plans.",
                    "排名圖包含整份清單。要包含模型的其他方案，請先展開。",
                  )}
                </p>
              )}
              {state.view !== "table" && !comparing && (["png", "svg"] as const).map((format) => (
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
                          "Could not export chart.",
                          "圖表匯出失敗。",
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
                    csv(csvRows(), state.lang),
                    "real-api-pricing-selection.csv",
                    "text/csv;charset=utf-8",
                  )
                }
              >
                <DownloadSimple />
                {t("Table", "表格")} · CSV
                <ArrowUpRight />
              </button>
              <h3>{t("Complete raw data", "完整原始資料")}</h3>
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
                  "Copy link to share this view and filters.",
                  "複製連結以分享目前畫面與篩選條件。",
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
          {detail.length > 1 && (
            <p className="reference-note">{t("Nearby points at this zoom level", "目前縮放比例下的重疊資料點")}</p>
          )}
          {detail.map(rows => (
            <Details
              key={rows[0].key}
              rows={rows}
              data={activeData}
              baseData={data}
              cacheRate={cacheRate}
              lang={state.lang}
              picked={state.picked}
              onTogglePick={togglePick}
            />
          ))}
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
  picked,
  onTogglePick,
}: {
  rows: Row[];
  data: SiteData;
  baseData: SiteData;
  cacheRate: number | null;
  lang: Lang;
  picked: string[];
  onTogglePick: (row: Row) => void;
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
            "Multiple plans or test setups share this point.",
            "多個方案或測試設定共用此資料點。",
          )}
        </p>
      )}
      {points.map((p) => {
        const basePoint = baseById.get(p.id) ?? p;
        const scale = cacheScaleFactor(basePoint, data.conventions, cacheRate);
        const adjustable = isCacheAdjustable(basePoint);
        const row = rows.find((r) => r.point.id === p.id)!;
        const inCompare = picksOf(picked, row).length > 0;
        const priced = rows.find((r) => r.point.id === p.id && r.unit === "task" && r.price !== null);
        const perTask = priced !== undefined;
        const cost = priced?.price ?? null;
        const efforts = perTask
          ? [...new Set(rows.filter((r) => r.point.id === p.id).map((r) => effortLabel(r.mapping?.reasoning_effort ?? null, lang)))]
          : [];
        return (
        <article key={p.id}>
          <div className="detail-title">
            <BrandMarks point={p} />
            <h3>{[p.model_display, efforts.length === 1 && efforts[0]].filter(Boolean).join(" · ")}</h3>
            <button
              type="button"
              className={`detail-pick-btn${inCompare ? " is-picked" : ""}`}
              onClick={() => onTogglePick(row)}
            >
              {inCompare ? <Check size={13} weight="bold" /> : <Scales size={13} />}
              {inCompare
                ? t("In comparison", "已加入比較")
                : t("Add to comparison", "加入比較")}
            </button>
          </div>
          <p className="detail-sub">
            <i className="vendor-dot" style={{ background: color(p) }} />
            {[displayPlan(p.plan, lang), accessLine(p), dataDateLine(p, lang)].filter(Boolean).join(" · ")}
          </p>
          {cacheRate !== null && !perTask && (
            <p className={adjustable ? "detail-cache-note is-adjusted" : "detail-cache-note"}>
              {adjustable && scale !== null
                ? t(
                    `Cache hit rate: ${Math.round(cacheRate * 100)}% (${priceExact(basePoint.real_usd_per_mtok)}/M tokens at default rate).`,
                    `快取命中率：${Math.round(cacheRate * 100)}%（預設命中率下為 ${priceExact(basePoint.real_usd_per_mtok)}/M tokens）。`,
                  )
                : t(
                    "Not affected by cache hit rate: measured directly or no list price for conversion.",
                    "不受快取命中率影響：此為直接實測值，或無官方定價可換算。",
                  )}
            </p>
          )}
          <div className="detail-metrics">
            <div>
              <small>
                {perTask
                  ? t("Real cost per task", "每題花費")
                  : t("Real price ($/M tokens)", "真實單價（$/M tokens）")}
              </small>
              <strong>{price(perTask ? cost : p.real_usd_per_mtok)}</strong>
            </div>
            {p.billing !== "metered" && (
              <>
                <div>
                  <small>{t("Monthly fee", "月費")}</small>
                  <strong>
                    {price(p.price_usd)}
                    {p.currency === "CNY" ? ` (¥${p.original_price})` : ""}
                  </strong>
                </div>
                <div>
                  <small>{t("Tokens per month", "每月 token")}</small>
                  <strong>{allowance(p, lang)}</strong>
                </div>
                <div>
                  <small>{t("Allowance confidence", "額度可信度")}</small>
                  <strong>
                    {(zh
                      ? { high: "高", medium: "中", low: "低" }
                      : { high: "High", medium: "Medium", low: "Low" })[p.confidence] ?? p.confidence}
                  </strong>
                </div>
              </>
            )}
          </div>
          {isUnmetered(p) && <p className="basis">{unmeteredNote(p, lang)}</p>}
          <details className="evidence-fold">
            <summary>{t("How this number was derived", "數值推算依據")}</summary>
            {!isUnmetered(p) && (
              <p>
                {workloadLine(p, data.conventions, lang, cacheRate)}
                {p.list_price && (
                  <>
                    <br />
                    {listPriceLine(p, lang)}
                  </>
                )}
              </p>
            )}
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
                    <dd>{scoreText(m.score, lang)}{isEstimate(m) ? t(" · estimated, not a leaderboard result", " · 估計值，非榜單成績") : m.score_is_estimated ? t(" · AA estimate; independent evaluation pending", " · AA 估計值，獨立評測待完成") : ""}{m.score_is_self_reported ? t(" · vendor self-report, not an official leaderboard run", " · 廠商自報成績，非官方榜單結果") : ""}</dd>
                    {(m.score_low != null || m.score_high != null) && (
                      <>
                        <dt>{t("Score interval", "分數區間")}</dt>
                        <dd>{`${scoreText(m.score_low, lang)} – ${scoreText(m.score_high, lang)}`}</dd>
                      </>
                    )}
                    {(m.agent_harness || m.reasoning_effort || m.service_mode) && (
                      <>
                        <dt>{t("Test setup", "測試設定")}</dt>
                        <dd>
                          {[harnessLabel(m.agent_harness, lang), effortLabel(m.reasoning_effort, lang), m.service_mode]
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
                    {m.api_cost_usd_per_task != null && (
                      <>
                        <dt>{isEstimate(m) ? t("API cost per task (estimated)", "每題 API 成本（估計）") : t("API cost per task", "每題 API 成本")}</dt>
                        <dd>
                          {price(m.api_cost_usd_per_task)}
                          {data.boards[m.board]?.cost_per_task === "median" && t(" · median", " · 中位數")}
                          {m.api_cost_basis === "current_list_price" &&
                            t(
                              ` · at today's list price; the board shows ${price(m.mean_cost_usd_per_task ?? null)}`,
                              ` · 按現行標價重算，榜單為 ${price(m.mean_cost_usd_per_task ?? null)}`,
                            )}
                        </dd>
                      </>
                    )}
                    {m.api_cost_usd_per_task != null && m.plan_cost_usd_per_task != null && (
                      <>
                        <dt>{t("On this plan", "用此方案")}</dt>
                        <dd>
                          {price(m.plan_cost_usd_per_task)}
                          {t(
                            ` · ${number((100 * m.plan_cost_usd_per_task) / m.api_cost_usd_per_task, lang, 1)}% of the API cost`,
                            ` · API 成本的 ${number((100 * m.plan_cost_usd_per_task) / m.api_cost_usd_per_task, lang, 1)}%`,
                          )}
                        </dd>
                      </>
                    )}
                  </dl>
                  {m.sources && m.sources.length > 1 && (
                    <table className="score-sources">
                      <thead>
                        <tr>
                          <th>{t("Averaged from", "平均自")}</th>
                          <th className="numeric">{t("Score", "分數")}</th>
                          <th className="numeric">{t("API $/task", "API $/題")}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {m.sources.map((s) => (
                          <tr key={s.name + s.variant}>
                            <th scope="row">
                              <a href={safeUrl(s.url)} target="_blank" rel="noreferrer">{s.name}</a>
                              <small>{s.variant}</small>
                            </th>
                            <td className="numeric">
                              {scoreText(s.score, lang)}
                              {s.score_low !== null && s.score_high !== null && (
                                <small>{`${scoreText(s.score_low, lang)} – ${scoreText(s.score_high, lang)}`}</small>
                              )}
                            </td>
                            <td className="numeric">
                              {s.api_cost_usd_per_task === null ? "—" : price(s.api_cost_usd_per_task)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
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
                        {(m.sources?.map((s) => s.url) ?? (srcUrl ? [srcUrl] : [])).map((url) => (
                          <a key={url} href={safeUrl(url)} target="_blank" rel="noreferrer">
                            {url}
                            <ArrowUpRight size={12} />
                          </a>
                        ))}
                        {srcAnnotation ? ` ${srcAnnotation}` : null}
                      </dd>
                      <dt>{t("Checked", "核對日期")}</dt>
                      <dd>{m.checked_at}</dd>
                      <dt>{t("Leaderboard label", "榜單原名")}</dt>
                      <dd>{m.sources?.map((s) => s.variant).join(" · ") ?? m.board_label}</dd>
                      <dt>{t("Archived snapshot", "存檔快照")}</dt>
                      <dd>
                        {(m.sources ?? [{ archive: m.archive, archive_url: m.archive_url }]).map((s) => (
                          <a key={s.archive} href={safeUrl(s.archive_url ?? "")} target="_blank" rel="noreferrer">
                            {s.archive}
                            <ArrowUpRight size={12} />
                          </a>
                        ))}
                      </dd>
                      {recordNote ? (
                        <>
                          <dt>{t("Note", "備註")}</dt>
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
                "No score matches the selected benchmark and test setup.",
                "所選評測與測試設定沒有符合的分數。",
              )}
            </p>
          )}
        </article>
        );
      })}
    </div>
  );
}