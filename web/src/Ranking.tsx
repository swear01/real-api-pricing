import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check } from "@phosphor-icons/react";
import type { Lang, Row, State } from "./types";
import type { ChartHandle } from "./Chart";
import ProviderLogo from "./ProviderLogo";
import ResizeHandle from "./ResizeHandle";
import { useIncremental } from "./useIncremental";
import { useTheme } from "./theme";
import { dotColors } from "./palette";
import {
  accessLine,
  allowance,
  barWidth,
  color,
  displayPlan,
  manufacturer,
  price,
  tableRows,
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

const RankingRowItem = memo(function RankingRowItem({
  row,
  rank,
  isPrice,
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
  onToggleOthers: (model: string) => void;
  isPrice: boolean;
  lang: Lang;
  dark: boolean;
  decades: number;
  barPct: number;
  faded: boolean;
  isPicked: boolean;
  hasPick: boolean;
  onTogglePick?: (id: string) => void;
  onOpenDetail: (row: Row) => void;
}) {
  const zh = lang === "zh";
  const p = row.point;
  const fill = dotColors(color(p), dark).fill;
  const val = isPrice ? p.real_usd_per_mtok : p.monthly_yi!;
  const planName = displayPlan(p.plan, lang);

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
          aria-label={`${zh ? "勾選比較" : "Select to compare"} ${p.model_display} · ${planName}`}
          title={
            isPicked
              ? zh
                ? "移出比較"
                : "Remove from comparison"
              : zh
                ? "加入比較"
                : "Add to comparison"
          }
          onClick={() => onTogglePick(p.id)}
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
              {p.model_display}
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
          <strong>{isPrice ? price(val) : allowance(p, lang)}</strong>
        </span>
        <span className="rank-sub">
          {isPrice
            ? p.billing === "metered"
              ? zh
                ? "隨用隨付"
                : "Pay as you go"
              : p.monthly_yi === null
                ? unmeteredNote(p, lang)
                : allowance(p, lang)
            : price(p.price_usd)}
        </span>
      </button>
      {others > 0 ? (
        <button
          type="button"
          className="rank-others"
          aria-label={`${p.model_display}: ${zh ? `另 ${others} 個方案` : `${others} more plans`}`}
          aria-expanded={open}
          onClick={() => onToggleOthers(p.model)}
        >
          {open ? (
            zh ? "收起" : "Less"
          ) : (
            <>
              <span className="rank-others-long">{zh ? `另 ${others} 個方案` : `${others} more plans`}</span>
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
  axis: { low: number; high: number };
  highlight: string | null;
  onSelect: (rows: Row[]) => void;
  handle: React.RefObject<ChartHandle | null>;
  onQuery: (query: string) => void;
  picked?: string[];
  onTogglePick?: (id: string) => void;
  onlyPicked?: boolean;
}) {
  const zh = state.lang === "zh",
    isPrice = state.view === "price";
  const dark = useTheme() === "dark";
  const scrollRef = useRef<HTMLDivElement>(null);
  const pickedSet = useMemo(() => new Set(picked), [picked]);
  const openDetail = useCallback((r: Row) => onSelect([r]), [onSelect]);

  const baseSorted = useMemo(
    () =>
      tableRows(rows, {
        ...state,
        sort: isPrice ? "price" : "allowance",
        direction: isPrice ? "asc" : "desc",
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rows, state.query, state.lang, isPrice],
  );
  const sorted = useMemo(
    () =>
      onlyPicked && pickedSet.size > 0
        ? baseSorted.filter((r) => pickedSet.has(r.point.id))
        : baseSorted,
    [baseSorted, onlyPicked, pickedSet],
  );

  // One line per model, its best plan; the other plans open below it.
  const [openModels, setOpenModels] = useState<ReadonlySet<string>>(new Set());
  const toggleOthers = useCallback((model: string) => {
    setOpenModels((old) => {
      const next = new Set(old);
      if (!next.delete(model)) next.add(model);
      return next;
    });
  }, []);
  const { lines, modelCount } = useMemo(() => {
    const byModel = new Map<string, Row[]>();
    for (const r of sorted) {
      const list = byModel.get(r.point.model);
      if (list) list.push(r);
      else byModel.set(r.point.model, [r]);
    }
    const lines = [...byModel.values()].flatMap((list, i) => {
      const open = openModels.has(list[0].point.model);
      return (open ? list : list.slice(0, 1)).map((row, k) => ({
        row,
        rank: k ? null : i + 1,
        others: k ? 0 : list.length - 1,
        open,
      }));
    });
    return { lines, modelCount: byModel.size };
  }, [sorted, openModels]);
  const allOpen = lines.length === sorted.length;

  // Reset scroll position ONLY when switching views (Price <-> Allowance),
  // never when toggling subscriptions/models, adjusting cache hit rate, or picking rows.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTop = 0;
    el.scrollLeft = 0;
  }, [state.view]);

  const { limit, sentinel } = useIncremental(lines.length, state.view, scrollRef, 80);
  const value = (r: Row) => (isPrice ? r.point.real_usd_per_mtok : r.point.monthly_yi!);
  const bar = (r: Row) => barWidth(value(r), axis);
  const decades = Math.round(Math.log10(axis.high / axis.low));
  const scaleNote = zh ? "對數刻度 · 每格 10 倍" : "log scale · 10× per tick";
  // Header labels for the ten-fold gridlines behind the bars.
  const tick = (k: number) => {
    const v = axis.low * 10 ** k;
    return isPrice ? `$${+v.toPrecision(1)}` : zh ? `${+v.toPrecision(1)} 億` : `${+(v / 10).toPrecision(1)} B`;
  };
  const formatted = (r: Row) =>
    isPrice
      ? price(value(r)) + (value(r) === 0 ? " · " + unmeteredNote(r.point, state.lang) : "")
      : allowance(r.point, state.lang);
  const unit = isPrice ? "$/M tokens" : zh ? "token / 月" : "tokens / month";
  const heading = isPrice
    ? zh
      ? "真實單價排名"
      : "Real price ranking"
    : zh
      ? "月額度排名"
      : "Monthly allowance ranking";
  const band = feeBands.find((b) => b.id === state.feeBand);
  const title = heading + (!isPrice && band ? ` · ${zh ? "月費" : "Monthly fee"} ${band.label}` : "");
  const regionLabel = zh ? `${title}，可捲動清單` : `${title}, scrollable list`;

  useEffect(() => {
    handle.current = {
      download: async (format) => {
        const bg = dark ? "#0f1113" : "#ffffff";
        const ink = dark ? "#eceef1" : "#16191d";
        const muted = dark ? "#a0a8b3" : "#5b636e";
        const rule = dark ? "#262b31" : "#edf0f3";
        const track = dark ? "#23282e" : "#f0f2f5";
        const width = 1100,
          rowH = sorted.length > 40 ? 54 : 86,
          height = 130 + Math.max(sorted.length, 1) * rowH;
        const scale =
          format === "png"
            ? Math.max(1, Math.min(2, Math.floor(16384 / Math.max(height, 1))))
            : 1;
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="${bg}"/><g font-family="DM Sans, Segoe UI, PingFang SC, Microsoft YaHei, sans-serif" fill="${ink}"><text x="32" y="44" font-size="23" font-weight="600">${escape(title)}</text><text x="32" y="72" font-size="12" fill="${muted}">${escape(`${sorted.length} ${zh ? "筆篩選結果" : "filtered results"} · ${unit} · ${zh ? "長條為對數刻度，每格 10 倍" : "Bars use a logarithmic scale, 10× per tick"} · Real API Pricing`)}</text>${sorted
          .map((r, i) => {
            const y = 112 + i * rowH;
            const titleSize = rowH < 70 ? 14 : 16,
              metaSize = rowH < 70 ? 11 : 12,
              valueSize = rowH < 70 ? 16 : 18;
            const fill = dotColors(color(r.point), dark).fill;
            return `<text x="32" y="${y}" fill="${muted}" font-size="13">${i + 1}</text><text x="75" y="${y}" font-size="${titleSize}" font-weight="600">${escape(r.point.model_display)}</text><text x="75" y="${y + 20}" font-size="${metaSize}" fill="${muted}">${escape(displayPlan(r.point.plan, state.lang) + " · " + accessLine(r.point))}</text><rect x="580" y="${y - 9}" width="280" height="7" rx="3.5" fill="${track}"/><rect x="580" y="${y - 9}" width="${bar(r) * 2.8}" height="7" rx="3.5" fill="${fill}"/>${Array.from({ length: decades - 1 }, (_, k) => `<line x1="${580 + (280 * (k + 1)) / decades}" x2="${580 + (280 * (k + 1)) / decades}" y1="${y - 11}" y2="${y}" stroke="${muted}" stroke-opacity="0.35"/>`).join("")}<text x="1068" y="${y}" text-anchor="end" font-size="${valueSize}" font-weight="600">${escape(formatted(r))}</text><line x1="32" x2="1068" y1="${y + Math.min(40, rowH - 12)}" y2="${y + Math.min(40, rowH - 12)}" stroke="${rule}"/>`;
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
            canvas.width = width * scale;
            canvas.height = height * scale;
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
          link.download = `real-api-pricing-${state.view}-${state.lang}${!isPrice ? `-fee-${state.feeBand}` : ""}.${format}`;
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
      <div
        className="ranking-scroll"
        ref={scrollRef}
        tabIndex={0}
        role="region"
        aria-label={regionLabel}
      >
        <div className={`ranking-columns${hasPick ? " has-pick" : ""}`}>
          {hasPick && <span />}
          <span>#</span>
          <span className="rank-identity">
            <span>{zh ? "模型" : "Model"}</span>
            <span>{isPrice ? (zh ? "最便宜的方案" : "Cheapest plan") : zh ? "額度最多的方案" : "Largest plan"}</span>
          </span>
          <span className="rank-ticks" title={scaleNote}>
            {Array.from({ length: decades - 1 }, (_, k) => (
              <span key={k} style={{ left: `${(100 * (k + 1)) / decades}%` }}>
                {tick(k + 1)}
              </span>
            ))}
          </span>
          <span>{unit}</span>
          <span>{isPrice ? (zh ? "token / 月" : "Tokens / month") : zh ? "月費" : "Monthly fee"}</span>
          {modelCount < sorted.length ? (
            <button
              type="button"
              className="link-button"
              onClick={() =>
                setOpenModels(allOpen ? new Set() : new Set(sorted.map((r) => r.point.model)))
              }
            >
              {allOpen ? (zh ? "全部收起" : "Collapse all") : zh ? "全部展開" : "Expand all"}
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
                isPrice={isPrice}
                lang={state.lang}
                dark={dark}
                decades={decades}
                barPct={bar(r)}
                faded={highlight !== null && r.point.channel !== highlight}
                isPicked={pickedSet.has(r.point.id)}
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
            <button onClick={() => onQuery("")}>
              {zh ? "清除搜尋" : "Clear search"}
            </button>
          </div>
        )}
      </div>
      <ResizeHandle
        target={scrollRef}
        label={
          zh
            ? "拖曳調整高度 · 連點兩下重設"
            : "Drag to resize · double-click to reset"
        }
      />
      <small className="ranking-scale-note" aria-hidden="true">
        {scaleNote}
      </small>
    </section>
  );
});
