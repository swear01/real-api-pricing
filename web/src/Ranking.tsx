import { memo, useCallback, useEffect, useMemo, useState } from "react";
import { Check } from "@phosphor-icons/react";
import type { Lang, Row, State } from "./types";
import type { ChartHandle } from "./Chart";
import ProviderLogo from "./ProviderLogo";
import { useIncremental } from "./useIncremental";
import { useTheme } from "./theme";
import { dotColors } from "./palette";
import {
  accessLine,
  allowance,
  apiValueLabel,
  barWidth,
  color,
  displayPlan,
  effortLabel,
  manufacturer,
  picksOf,
  price,
  rankValue,
  scoreTag,
  scoreText,
  tableRows,
  tokensPerDollar,
  type RankMetric,
  feeBands,
  unmeteredNote,
} from "./domain";

const escape = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&apos;",
      })[c]!,
  );

/** The number a row is ranked by. */
const mainText = (r: Row, metric: RankMetric, lang: Lang) =>
  metric === "total"
    ? allowance(r.point, lang)
    : metric === "value"
      ? tokensPerDollar(r.point, lang)
      : price(r.price);
/** The number that puts it in proportion. */
const sideText = (r: Row, metric: RankMetric, lang: Lang) => {
  const p = r.point;
  if (metric === "total") return price(p.price_usd);
  if (metric === "value") return [price(p.price_usd), apiValueLabel(p)].filter(Boolean).join(" · ");
  if (metric === "task")
    return [
      scoreText(r.score, lang),
      // An estimated or self-reported score must not pass for a leaderboard result.
      scoreTag(r.mapping, lang),
    ]
      .filter(Boolean)
      .join(" · ");
  if (p.billing === "metered") return lang === "zh" ? "隨用隨付" : "Pay as you go";
  return p.monthly_yi === null ? unmeteredNote(p, lang) : allowance(p, lang);
};

/** Lines of the list: one per model, or one per tested effort where the cost depends on it. */
const lineKey = (r: Row, metric: RankMetric) =>
  metric === "task" ? `${r.point.model}|${r.mapping?.configuration_id ?? ""}` : r.point.model;
const lineEffort = (r: Row, metric: RankMetric, lang: Lang) =>
  metric === "task" ? effortLabel(r.mapping?.reasoning_effort ?? null, lang) : null;

const RankingRowItem = memo(function RankingRowItem({
  row,
  rank,
  metric,
  lang,
  dark,
  decades,
  barPct,
  faded,
  isPicked,
  hasPick,
  onTogglePick,
  onOpenDetail,
  others,
  open,
  onToggleOthers,
}: {
  row: Row;
  /** null for the further plans of the model above. */
  rank: number | null;
  others: number;
  open: boolean;
  onToggleOthers: (line: string) => void;
  metric: RankMetric;
  lang: Lang;
  dark: boolean;
  decades: number;
  barPct: number;
  faded: boolean;
  isPicked: boolean;
  hasPick: boolean;
  onTogglePick?: (row: Row) => void;
  onOpenDetail: (row: Row) => void;
}) {
  const zh = lang === "zh";
  const p = row.point;
  const fill = dotColors(color(p), dark).fill;
  const planName = displayPlan(p.plan, lang);
  const effort = lineEffort(row, metric, lang);
  const name = p.model_display + (effort ? ` (${effort})` : "");

  return (
    <div
      className={`ranking-row-wrap${hasPick ? " has-pick" : ""}${faded ? " is-faded" : ""}${isPicked ? " is-picked" : ""}${rank === null ? " is-other" : ""}`}
    >
      {hasPick && onTogglePick && (
        <button
          type="button"
          className="rank-check-btn"
          role="checkbox"
          aria-checked={isPicked}
          aria-label={`${zh ? "勾選比較" : "Select to compare"} ${name} · ${planName}`}
          title={
            isPicked
              ? zh
                ? "移出比較"
                : "Remove from comparison"
              : zh
                ? "加入比較"
                : "Add to comparison"
          }
          onClick={() => onTogglePick(row)}
        >
          <span className={`ui-check${isPicked ? " is-checked" : ""}`} aria-hidden="true">
            {isPicked && <Check size={11} weight="bold" />}
          </span>
        </button>
      )}
      <button
        type="button"
        className="ranking-row"
        onClick={() => onOpenDetail(row)}
      >
        <span className="rank-number">{rank}</span>
        <span className="rank-identity">
          {rank !== null && (
            <strong>
              <ProviderLogo provider={manufacturer(p.vendor)} size={18} />
              <span>
                {p.model_display}
                {effort && <>{"\u2002"}<small>{effort}</small></>}
              </span>
            </strong>
          )}
          <span className="rank-plan">
            <i className="vendor-dot" style={{ background: fill }} />
            {planName}
          </span>
        </span>
        <span
          className="rank-bar"
          aria-hidden="true"
          style={{ "--decade": `${100 / decades}%` } as React.CSSProperties}
        >
          <span style={{ width: `${barPct}%`, background: fill }} />
        </span>
        <span className="rank-value">
          <strong>{mainText(row, metric, lang)}</strong>
        </span>
        <span className="rank-sub">{sideText(row, metric, lang)}</span>
      </button>
      {others > 0 ? (
        <button
          type="button"
          className="rank-others"
          aria-label={`${name}: ${
            open
              ? zh ? `收起另 ${others} 個方案` : `Less, hide ${others} more ${others === 1 ? "plan" : "plans"}`
              : zh ? `另 ${others} 個方案` : `${others} more ${others === 1 ? "plan" : "plans"}`
          }`}
          aria-expanded={open}
          onClick={() => onToggleOthers(lineKey(row, metric))}
        >
          {open ? (
            zh ? "收起" : "Less"
          ) : (
            <>
              <span className="rank-others-long">{zh ? `另 ${others} 個方案` : `${others} more ${others === 1 ? "plan" : "plans"}`}</span>
              <span className="rank-others-short" aria-hidden="true">+{others}</span>
            </>
          )}
        </button>
      ) : (
        <span className="rank-others" />
      )}
    </div>
  );
});

export default memo(function Ranking({
  rows,
  state,
  metric,
  boardName,
  axis,
  highlight,
  onSelect,
  handle,
  onQuery,
  picked = [],
  onTogglePick,
  onlyPicked = false,
}: {
  rows: Row[];
  state: State;
  metric: RankMetric;
  /** The benchmark behind a cost per task, named in the exported image. */
  boardName: string;
  axis: { low: number; high: number };
  highlight: string | null;
  onSelect: (rows: Row[]) => void;
  handle: React.RefObject<ChartHandle | null>;
  onQuery: (query: string) => void;
  picked?: string[];
  onTogglePick?: (row: Row) => void;
  onlyPicked?: boolean;
}) {
  const zh = state.lang === "zh",
    isPrice = metric === "price" || metric === "task";
  const dark = useTheme() === "dark";
  const openDetail = useCallback((r: Row) => onSelect([r]), [onSelect]);

  const baseSorted = useMemo(
    () =>
      tableRows(rows, {
        ...state,
        sort: isPrice ? "price" : metric === "value" ? "value" : "allowance",
        direction: isPrice ? "asc" : "desc",
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rows, state.query, state.lang, metric],
  );
  const sorted = useMemo(
    () =>
      onlyPicked && picked.length > 0
        ? baseSorted.filter((r) => picksOf(picked, r).length > 0)
        : baseSorted,
    [baseSorted, onlyPicked, picked],
  );

  // One line per model (and effort), its best plan; the other plans open below it.
  // A lone line always shows all its plans, so the list is never one line long.
  // Plans chosen by name are there to be compared: rank each of them, hide none.
  const flat = state.plans.length > 0 || (onlyPicked && picked.length > 0);
  const [openLines, setOpenLines] = useState<ReadonlySet<string>>(new Set());
  const toggleOthers = useCallback((line: string) => {
    setOpenLines((old) => {
      const next = new Set(old);
      if (!next.delete(line)) next.add(line);
      return next;
    });
  }, []);
  const { lines, lineCount } = useMemo(() => {
    const byLine = new Map<string, Row[]>();
    for (const r of sorted) {
      const key = lineKey(r, metric);
      const list = byLine.get(key);
      if (list) list.push(r);
      else byLine.set(key, [r]);
    }
    if (flat)
      return {
        lines: sorted.map((row, i) => ({ row, rank: i + 1, others: 0, open: false })),
        lineCount: sorted.length,
      };
    const lone = byLine.size === 1;
    const lines = [...byLine].flatMap(([key, list], i) => {
      const open = lone || openLines.has(key);
      return (open ? list : list.slice(0, 1)).map((row, k) => ({
        row,
        rank: k ? null : i + 1,
        others: k || lone ? 0 : list.length - 1,
        open,
      }));
    });
    return { lines, lineCount: byLine.size };
  }, [sorted, openLines, metric, flat]);
  const allOpen = lines.length === sorted.length;

  const { limit, sentinel } = useIncremental(lines.length, metric, 80);
  const bar = (r: Row) => barWidth(rankValue(r, metric) ?? 0, axis);
  const decades = Math.round(Math.log10(axis.high / axis.low));
  const scaleNote = zh ? "對數刻度 · 每格 10 倍" : "log scale · 10× per tick";
  // Header labels for the ten-fold gridlines behind the bars.
  const tick = (k: number) => {
    const v = axis.low * 10 ** k;
    if (isPrice) return `$${+v.toPrecision(1)}`;
    if (zh) return `${+v.toPrecision(1)} 億`;
    return metric === "value" ? `${+(v * 100).toPrecision(1)} M` : `${+(v / 10).toPrecision(1)} B`;
  };
  const pick = (en: string, cn: string) => (zh ? cn : en);
  /** Second line under the value in the image; the web list has a column for it. */
  const formattedSide = (r: Row) =>
    metric === "task"
      ? `${pick("Score", "分數")} ${sideText(r, metric, state.lang)}`
      : metric === "value"
        ? sideText(r, metric, state.lang)
        : "";
  const formatted = (r: Row) =>
    mainText(r, metric, state.lang) +
    (metric === "price" && r.price === 0 ? " · " + unmeteredNote(r.point, state.lang) : "");
  const words: Record<RankMetric, { heading: string; unit: string; side: string; plan: string }> = {
    price: {
      heading: pick("Real price ranking", "真實單價排名"),
      unit: "$/M tokens",
      side: pick("Tokens / month", "token / 月"),
      plan: pick("Cheapest plan", "最便宜的方案"),
    },
    task: {
      heading: pick("Real cost per task", "每題花費排名"),
      unit: pick("$/task", "$/題"),
      side: pick("Score", "分數"),
      plan: pick("Cheapest plan", "最便宜的方案"),
    },
    total: {
      heading: pick("Monthly allowance ranking", "月額度排名"),
      unit: pick("tokens / month", "token / 月"),
      side: pick("Monthly fee", "月費"),
      plan: pick("Largest plan", "額度最多的方案"),
    },
    value: {
      heading: pick("Allowance per $1", "每 $1 額度排名"),
      unit: "tokens / $1",
      side: pick("Fee · vs API price", "月費 · 官方價倍數"),
      plan: pick("Best value plan", "最划算的方案"),
    },
  };
  const { heading, unit } = words[metric];
  const band = feeBands.find((b) => b.id === state.feeBand);
  const title = heading + (metric === "task" ? ` · ${boardName}` : "") + (!isPrice && band ? ` · ${zh ? "月費" : "Monthly fee"} ${band.label}` : "");

  useEffect(() => {
    handle.current = {
      download: async (format) => {
        const bg = dark ? "#141518" : "#f9f9fc";
        const ink = dark ? "#e3e4e8" : "#1b1c20";
        const muted = dark ? "#a3a8b2" : "#555b66";
        const rule = dark ? "#23262b" : "#e7e9ee";
        const track = dark ? "#1c1e22" : "#f0f1f6";
        const width = 1100,
          rowH = lines.length > 40 ? 54 : 86,
          height = 130 + Math.max(lines.length, 1) * rowH;
        const scale =
          format === "png"
            ? // Browsers draw nothing on a canvas over 65,535 pixels.
              Math.min(65535 / height, Math.max(1, Math.min(2, Math.floor(16384 / height))))
            : 1;
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="${bg}"/><g font-family="DM Sans, Segoe UI, PingFang TC, Noto Sans TC, Microsoft JhengHei, PingFang SC, Microsoft YaHei, sans-serif" fill="${ink}"><text x="32" y="44" font-size="23" font-weight="600">${escape(title)}</text><text x="32" y="72" font-size="12" fill="${muted}">${escape(`${lines.length} ${zh ? "列" : "rows"} · ${unit} · ${zh ? "長條為對數刻度，每格 10 倍" : "Bars use a logarithmic scale, 10× per tick"} · Real API Pricing`)}</text>${lines
          .map(({ row: r, rank }, i) => {
            const y = 112 + i * rowH;
            const titleSize = rowH < 70 ? 14 : 16,
              metaSize = rowH < 70 ? 11 : 12,
              valueSize = rowH < 70 ? 16 : 18;
            const fill = dotColors(color(r.point), dark).fill;
            return `<text x="32" y="${y}" fill="${muted}" font-size="13">${rank ?? ""}</text><text x="75" y="${y}" font-size="${titleSize}" font-weight="600">${escape([r.point.model_display, lineEffort(r, metric, state.lang)].filter(Boolean).join(" · "))}</text><text x="75" y="${y + 20}" font-size="${metaSize}" fill="${muted}">${escape(displayPlan(r.point.plan, state.lang) + " · " + accessLine(r.point))}</text><rect x="580" y="${y - 10}" width="280" height="14" fill="${track}"/><rect x="580" y="${y - 10}" width="${bar(r) * 2.8}" height="14" fill="${fill}"/>${Array.from({ length: decades - 1 }, (_, k) => `<line x1="${580 + (280 * (k + 1)) / decades}" x2="${580 + (280 * (k + 1)) / decades}" y1="${y - 10}" y2="${y + 4}" stroke="${muted}" stroke-opacity="0.35"/>`).join("")}<text x="1068" y="${y}" text-anchor="end" font-size="${valueSize}" font-weight="600">${escape(formatted(r))}</text>${formattedSide(r) && `<text x="1068" y="${y + 20}" text-anchor="end" font-size="${metaSize}" fill="${muted}">${escape(formattedSide(r))}</text>`}<line x1="32" x2="1068" y1="${y + Math.min(40, rowH - 12)}" y2="${y + Math.min(40, rowH - 12)}" stroke="${rule}"/>`;
          })
          .join("")}</g></svg>`;
        const blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
        let url = URL.createObjectURL(blob);
        try {
          if (format === "png") {
            const img = new Image();
            img.src = url;
            await img.decode();
            const canvas = document.createElement("canvas");
            canvas.width = Math.floor(width * scale);
            canvas.height = Math.floor(height * scale);
            const ctx = canvas.getContext("2d")!;
            ctx.scale(scale, scale);
            ctx.drawImage(img, 0, 0);
            const png = await new Promise<Blob>((resolve, reject) =>
              canvas.toBlob(
                (b) => (b ? resolve(b) : reject(new Error("PNG export failed"))),
                "image/png",
              ),
            );
            URL.revokeObjectURL(url);
            url = URL.createObjectURL(png);
          }
          const link = document.createElement("a");
          link.href = url;
          link.download = `real-api-pricing-${state.view}${metric === "task" ? `-per-task-${state.board}` : metric === "value" ? "-per-dollar" : ""}-${state.lang}${!isPrice ? `-fee-${state.feeBand}` : ""}.${format}`;
          link.click();
        } finally {
          setTimeout(() => URL.revokeObjectURL(url), 1000);
        }
      },
    };
    return () => {
      handle.current = null;
    };
  });

  const hasPick = Boolean(onTogglePick);

  return (
    <section className="web-ranking" aria-label={title}>
      <div className="ranking-list">
        <div className={`ranking-columns${hasPick ? " has-pick" : ""}`}>
          {hasPick && <span />}
          <span>#</span>
          <span className="rank-identity">
            <span>{zh ? "模型" : "Model"}</span>
            <span>
              {flat || lineCount === 1
                ? zh ? "方案" : "Plan"
                : words[metric].plan}
            </span>
          </span>
          <span className={`rank-ticks${decades > 4 ? " is-dense" : ""}`} title={scaleNote}>
            {Array.from({ length: decades - 1 }, (_, k) => (
              <span key={k} style={{ left: `${(100 * (k + 1)) / decades}%` }}>
                {tick(k + 1)}
              </span>
            ))}
          </span>
          <span>{unit}</span>
          <span
            title={
              metric === "value"
                ? pick(
                    "The allowance is worth this many times the fee at the official API price",
                    "額度換算成官方 API 價格，是月費的幾倍",
                  )
                : undefined
            }
          >
            {words[metric].side}
          </span>
          {lineCount > 1 && lineCount < sorted.length ? (
            <button
              type="button"
              className="link-button"
              onClick={() =>
                setOpenLines(allOpen ? new Set() : new Set(sorted.map((r) => lineKey(r, metric))))
              }
            >
              <span className="rank-others-long">
                {allOpen ? (zh ? "全部收起" : "Collapse all") : zh ? "全部展開" : "Expand all"}
              </span>
              <span className="rank-others-short" aria-hidden="true">
                {allOpen ? (zh ? "收起" : "Less") : zh ? "展開" : "All"}
              </span>
            </button>
          ) : (
            <span />
          )}
        </div>
        {sorted.length ? (
          <>
            {lines.slice(0, limit).map(({ row: r, rank, others, open }) => (
              <RankingRowItem
                key={r.key}
                row={r}
                rank={rank}
                others={others}
                open={open}
                onToggleOthers={toggleOthers}
                metric={metric}
                lang={state.lang}
                dark={dark}
                decades={decades}
                barPct={bar(r)}
                faded={highlight !== null && r.point.channel !== highlight}
                isPicked={picksOf(picked, r).length > 0}
                hasPick={hasPick}
                onTogglePick={onTogglePick}
                onOpenDetail={openDetail}
              />
            ))}
            {limit < lines.length && (
              <div className="sentinel-row" aria-hidden="true">
                <span ref={(el) => void (sentinel.current = el)}>
                  {zh ? "載入更多…" : "Loading more…"}
                </span>
              </div>
            )}
          </>
        ) : (
          <div className="empty">
            <h3>{zh ? "無符合結果" : "No matches"}</h3>
            {state.query ? (
              <button onClick={() => onQuery("")}>{zh ? "清除搜尋" : "Clear search"}</button>
            ) : (
              <p>{pick("The picked plans have nothing to show in this list.", "勾選的方案在這份排行裡沒有資料。")}</p>
            )}
          </div>
        )}
      </div>
    </section>
  );
});
