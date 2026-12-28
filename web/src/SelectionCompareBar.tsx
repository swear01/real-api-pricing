import { memo, useCallback, useMemo, useState } from "react";
import { CaretDown, CaretUp, ChartScatter, FunnelSimple, Scales, X } from "@phosphor-icons/react";
import type { Lang, Mapping, Point, PriceUnit, Row, View } from "./types";
import { BrandMarks } from "./ProviderLogo";
import { useTheme } from "./theme";
import { dotColors, mix, readableInk } from "./palette";
import {
  allowance,
  color,
  displayPlan,
  effortLabel,
  isEstimate,
  isUnmetered,
  number,
  scoreTag,
  scoreText,
  price,
  priceName,
  parsePick,
  pickedRow,
  unitSuffix,
  unmeteredNote,
} from "./domain";

const LANE_H = 24;
const LANE_GAP = 8;
const LANE_STEP = LANE_H + LANE_GAP;

type CompareMode = "price" | "allowance" | "matrix";

/** 1-2-5 step close to `range`. */
function niceStep(range: number): number {
  const e = 10 ** Math.floor(Math.log10(range));
  const f = range / e;
  return (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * e;
}

/**
 * Linear axis for the compared values. When zoomed, the axis starts above
 * zero so the shortest bar fills about 40% of the track and small gaps stay
 * visible; the caller must label the truncated start.
 */
function compareAxis(values: number[], zoom: boolean) {
  const max = Math.max(...values),
    min = Math.min(...values);
  const raw = (min - 0.4 * max) / 0.6;
  const zoomed = zoom && max > min && raw > 0;
  const step = niceStep((max - (zoomed ? raw : 0)) / 4 || max || 1);
  const start = zoomed ? Math.floor(raw / step) * step : 0;
  // Half-step headroom keeps the longest bar near the right edge.
  const end = Math.max(Math.ceil(max / (step / 2)) * (step / 2), start + step);
  const ticks: number[] = [];
  for (let k = 0; start + k * step <= end + step / 1e6; k++) ticks.push(start + k * step);
  return { start, end, step, ticks, pct: (v: number) => (100 * (v - start)) / (end - start) };
}

function itemLetter(index: number) {
  return String.fromCharCode(65 + (index % 26)) + (index >= 26 ? String(Math.floor(index / 26)) : "");
}

export default memo(function SelectionCompareBar({
  points,
  mappings,
  allMappings,
  unit: boardUnit,
  picked,
  view,
  lang,
  onlyPicked,
  onToggleOnlyPicked,
  onRemove,
  onClear,
  onSelect,
  onViewInChart,
}: {
  points: Point[];
  mappings: Map<string, Mapping[]>;
  /** Scores of the current board without the test-setup filters, for picks that those hide. */
  allMappings: Map<string, Mapping[]>;
  unit: PriceUnit;
  picked: string[];
  view: View;
  lang: Lang;
  onlyPicked: boolean;
  onToggleOnlyPicked: () => void;
  onRemove: (id: string) => void;
  onClear: () => void;
  onSelect: (rows: Row[]) => void;
  onViewInChart: () => void;
}) {
  const zh = lang === "zh";
  const dark = useTheme() === "dark";
  const [expanded, setExpanded] = useState(true);
  const [zoom, setZoom] = useState(true);
  const [mode, setMode] = useState<CompareMode>("matrix");
  const [plotW, setPlotW] = useState(0);

  const plotRef = useCallback((el: HTMLDivElement | null) => {
    if (!el) {
      setPlotW(0);
      return;
    }
    const update = () => setPlotW(el.clientWidth);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // The page ends below the dock, whatever its height.
  const dockRef = useCallback((el: HTMLElement | null) => {
    if (!el) return;
    const root = document.documentElement;
    const ro = new ResizeObserver(() => root.style.setProperty("--dock-h", `${el.offsetHeight}px`));
    ro.observe(el);
    return () => {
      ro.disconnect();
      root.style.removeProperty("--dock-h");
    };
  }, []);

  const byId = useMemo(() => new Map(points.map((p) => [p.id, p])), [points]);
  const items = useMemo(() => {
    const raw = picked.flatMap((pick) => {
      const { id, effort } = parsePick(pick);
      const p = byId.get(id);
      return p ? [{ pick, effort, p }] : [];
    });
    const fills = raw.map(({ p }) => dotColors(color(p), dark).fill);
    fills.forEach((f, i) => {
      if (f && fills.slice(0, i).includes(f)) {
        fills[i] = mix(f, dark ? "#ffffff" : "#000000", 0.28 * ((i % 3) + 1));
      }
    });
    return raw.map(({ pick, effort, p }, i) => {
      const listed = pickedRow(p, effort, mappings.get(p.id) ?? [], boardUnit);
      const row = listed.mapping ? listed : pickedRow(p, effort, allMappings.get(p.id) ?? [], boardUnit);
      // A cost per task and a picked row belong to one effort, so name it.
      const shown = effort ?? (boardUnit === "task" ? (row.mapping?.reasoning_effort ?? null) : null);
      return {
        pick,
        p,
        row,
        title: [p.model_display, effortLabel(shown === "unknown" ? null : shown, lang)].filter(Boolean).join(" · "),
        fill: fills[i],
        letter: itemLetter(i),
      };
    });
  }, [picked, byId, mappings, allMappings, boardUnit, dark, lang]);
  // One unit for the whole comparison: per task only when every item has that cost.
  const unit = items.every((x) => x.row.unit === "task" && x.row.price !== null) ? "task" : "mtok";
  const priceOf = (x: { p: Point; row: Row }) => (unit === "task" ? x.row.price! : x.p.real_usd_per_mtok);
  const name = priceName(unit, lang);
  const suffix = unitSuffix(unit, lang);

  if (!items.length) return null;

  const yi = (v: number) =>
    zh ? `${number(v, "zh", 3)} 億` : `${number(v / 10, "en", 3)} B`;

  const allowanceItems = items.filter(
    (x) => x.p.monthly_yi !== null && x.p.billing !== "metered",
  );
  const canCompare = items.length >= 2;
  const activeMode =
    mode === "allowance" && allowanceItems.length < 2 ? "price" : mode;

  const renderAllowanceComparison = () => {
    const values = allowanceItems.map((x) => x.p.monthly_yi!);
    const axis = compareAxis(values, zoom);
    const tickDigits = Math.max(0, Math.ceil(-Math.log10(zh ? axis.step : axis.step / 10)));
    const max = Math.max(...values);
    const min = Math.min(...values);
    const base = values[0];
    const plotH = allowanceItems.length * LANE_H + (allowanceItems.length - 1) * LANE_GAP;

    const delta = (v: number) => {
      const diff = v - base;
      if (diff === 0) return zh ? "基準" : "baseline";
      return `${diff > 0 ? "+" : "−"}${yi(Math.abs(diff))} (${diff > 0 ? "+" : "−"}${number(
        Math.abs((100 * diff) / base),
        lang,
        1,
      )}%)`;
    };

    return (
      <div className="dock-body">
        <div className="dock-subhead">
          <span>
            {max > min ? (
              <>
                {zh ? "月額度差距 " : "Monthly allowance gap "}
                <strong>{yi(max - min)}</strong>
                {" · "}
                {max / min >= 1.1
                  ? `${zh ? "最高為最低的 " : "largest / smallest: "}${number(max / min, lang, 2)}×`
                  : `${zh ? "最高比最低多 " : "largest is "}${number((100 * (max - min)) / min, lang, 1)}%${zh ? "" : " more"}`}
              </>
            ) : zh ? (
              "月額度相同"
            ) : (
              "Same monthly allowance"
            )}
            {axis.start > 0 && (
              <em className="inline-cmp-trunc">
                {zh ? ` · 軸從 ${yi(axis.start)} 起` : ` · axis from ${yi(axis.start)}`}
              </em>
            )}
          </span>
          <div className="segmented compare-scale" role="group" aria-label={zh ? "座標軸" : "Axis"}>
            <button type="button" aria-pressed={zoom} onClick={() => setZoom(true)}>
              {zh ? "放大差距" : "Zoom to gap"}
            </button>
            <button type="button" aria-pressed={!zoom} onClick={() => setZoom(false)}>
              {zh ? "從 0 開始" : "From zero"}
            </button>
          </div>
        </div>
        <div className="compare-track inline-cmp-track">
          <div className="compare-plot" ref={plotRef} style={{ height: plotH }}>
            {axis.ticks.map((v) => (
              <i key={v} className="compare-grid" style={{ left: `${axis.pct(v)}%` }} />
            ))}
            {max > min && (
              <span
                className="compare-gap"
                style={{ left: `${axis.pct(min)}%`, width: `${axis.pct(max) - axis.pct(min)}%` }}
              />
            )}
            {allowanceItems.map(({ pick, title, p, row, fill, letter }, i) => {
              const value = p.monthly_yi!;
              return (
                <button
                  type="button"
                  key={pick}
                  className="compare-bar"
                  style={{
                    top: i * LANE_STEP,
                    height: LANE_H,
                    width: `${axis.pct(value)}%`,
                    background: fill,
                    borderRadius: axis.start > 0 ? "0 6px 6px 0" : "6px",
                  }}
                  title={`${letter} · ${title} · ${displayPlan(p.plan, lang)} · ${yi(value)}`}
                  onClick={() => onSelect([row])}
                />
              );
            })}
            {allowanceItems.map(({ pick, p, letter, fill }, i) => {
              const value = p.monthly_yi!;
              const pct = axis.pct(value);
              const inside = pct > 78 || (plotW > 0 && ((100 - pct) / 100) * plotW < 108);
              return (
                <span
                  key={pick}
                  className={`compare-tag${inside ? " compare-tag-in" : ""}`}
                  style={{
                    left: `${pct}%`,
                    top: i * LANE_STEP + LANE_H / 2,
                    color: inside ? readableInk(fill) : undefined,
                  }}
                >
                  <small>{letter}</small>
                  {yi(value)}
                </span>
              );
            })}
            {axis.start > 0 && (
              <svg className="compare-break" width="14" height={plotH + 8} aria-hidden="true">
                <path d={`M3 0 L11 ${(plotH + 8) / 2} L3 ${plotH + 8}`} />
              </svg>
            )}
          </div>
          <div className="compare-axis" aria-hidden="true">
            {axis.ticks.map((v) => (
              <span key={v} style={{ left: `${axis.pct(v)}%` }}>
                {number(zh ? v : v / 10, lang, tickDigits)}
              </span>
            ))}
          </div>
        </div>
        <div className="inline-cmp-legend">
          {allowanceItems.map(({ pick, title, p, row, fill, letter }, i) => (
            <button
              type="button"
              key={pick}
              className="inline-cmp-item"
              onClick={() => onSelect([row])}
            >
              <span className="compare-key">
                <i style={{ background: fill }} />
                {letter}
              </span>
              <BrandMarks point={p} size={18} />
              <span className="inline-cmp-name">
                <strong>{title}</strong>
                <small>
                  {displayPlan(p.plan, lang)} · {price(p.price_usd)}
                  {zh ? "/月" : "/mo"} · {price(priceOf({ p, row }))}{suffix}
                </small>
              </span>
              <span className="inline-cmp-stat">
                <strong>{yi(p.monthly_yi!)}</strong>
                <small>{i === 0 ? (zh ? "基準" : "baseline") : delta(p.monthly_yi!)}</small>
              </span>
            </button>
          ))}
        </div>
      </div>
    );
  };

  const renderPriceComparison = () => {
    const priced = items.map(priceOf).filter((v) => v > 0);
    const maxPrice = priced.length ? Math.max(...priced) : 1;
    const minPrice = priced.length ? Math.min(...priced) : 0;
    const sorted = [...items].sort((a, b) => priceOf(a) - priceOf(b));

    return (
      <div className="dock-body">
        <div className="dock-subhead">
          <span>
            {priced.length >= 2 && maxPrice > minPrice ? (
              <>
                {zh ? `最低${name} ` : `Lowest ${name.toLowerCase()} `}
                <strong>{price(minPrice)}{suffix}</strong>
                {" · "}
                {zh
                  ? `最高為最低的 ${number(maxPrice / minPrice, lang, 2)}×`
                  : `highest is ${number(maxPrice / minPrice, lang, 2)}× cheapest`}
              </>
            ) : zh ? (
              `按${name}由低到高排列`
            ) : (
              `Ordered by ${name.toLowerCase()}, cheapest first`
            )}
          </span>
        </div>
        <div className="inline-cmp-bars">
          {sorted.map(({ pick, title, p, row, fill }) => {
            const val = priceOf({ p, row });
            const widthPct = val > 0 && maxPrice > 0 ? Math.max(3, (val / maxPrice) * 100) : 0;
            const isCheapest = val === priceOf(sorted[0]);
            const diffText = isUnmetered(p)
              ? unmeteredNote(p, lang)
              : isCheapest
                ? zh
                  ? "最省"
                  : "cheapest"
                : minPrice > 0
                  ? `${number(val / minPrice, lang, 2)}×`
                  : "";
            return (
              <button
                type="button"
                key={pick}
                className={`inline-cmp-price-row${isCheapest ? " is-best" : ""}`}
                onClick={() => onSelect([row])}
              >
                <span className="inline-cmp-price-id">
                  <BrandMarks point={p} size={20} />
                  <span>
                    <strong>{title}</strong>
                    <small>
                      {displayPlan(p.plan, lang)}
                      {p.billing === "metered"
                        ? zh
                          ? " · 計量 API"
                          : " · Metered API"
                        : p.monthly_yi !== null
                          ? ` · ${price(p.price_usd)}${zh ? "/月" : "/mo"} · ${allowance(p, lang)}`
                          : ` · ${price(p.price_usd)}${zh ? "/月" : "/mo"}`}
                    </small>
                  </span>
                </span>
                <span className="inline-cmp-price-track" aria-hidden="true">
                  <span style={{ width: `${widthPct}%`, background: fill }} />
                </span>
                <span className="inline-cmp-price-val">
                  <strong>{price(val)}</strong>
                  <small>{diffText}</small>
                </span>
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  const renderMatrixComparison = () => {
    const priced = items.map(priceOf);
    const bestPrice = priced.length ? Math.min(...priced) : null;
    const allowances = items.map((x) => x.p.monthly_yi).filter((v): v is number => v !== null);
    const bestAllowance = allowances.length ? Math.max(...allowances) : null;
    const scores = items.filter((x) => !isEstimate(x.row.mapping)).map((x) => x.row.score).filter((v): v is number => v !== null);
    const bestScore = scores.length ? Math.max(...scores) : null;

    const best = (hit: boolean) => (hit ? "is-best" : undefined);

    return (
      <div className="dock-body">
        <table className="cmp-table">
          <thead>
            <tr>
              <th scope="col">{zh ? "模型 · 方案" : "Model · plan"}</th>
              <th scope="col">{name}</th>
              <th scope="col" className="cmp-fee">{zh ? "月費" : "Monthly fee"}</th>
              <th scope="col">{zh ? "月額度" : "Monthly allowance"}</th>
              <th scope="col">{zh ? "分數" : "Score"}</th>
              <th scope="col" aria-label={zh ? "移出" : "Remove"} />
            </tr>
          </thead>
          <tbody>
            {items.map(({ pick, title, p, row, fill }) => (
              <tr key={pick}>
                <th scope="row">
                  <button type="button" className="cmp-open" onClick={() => onSelect([row])}>
                    <strong>{title}</strong>
                    <small>
                      <i className="vendor-dot" style={{ background: fill }} />
                      {displayPlan(p.plan, lang)}
                    </small>
                  </button>
                </th>
                <td className={best(priceOf({ p, row }) === bestPrice)}>{price(priceOf({ p, row }))}</td>
                <td className="cmp-fee">
                  {p.billing === "metered" ? (zh ? "計量" : "Metered") : price(p.price_usd)}
                </td>
                <td className={best(bestAllowance !== null && p.monthly_yi === bestAllowance)}>{allowance(p, lang)}</td>
                <td className={best(bestScore !== null && row.score === bestScore && !isEstimate(row.mapping))}>{scoreText(row.score, lang)}{scoreTag(row.mapping, lang) && <small> {scoreTag(row.mapping, lang)}</small>}</td>
                <td>
                  <button
                    type="button"
                    className="cmp-remove"
                    aria-label={zh ? `移出 ${title}` : `Remove ${title}`}
                    onClick={() => onRemove(pick)}
                  >
                    <X size={12} weight="bold" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  };

  return (
    <section
      ref={dockRef}
      className={`compare-dock${expanded && canCompare ? " is-expanded" : ""}`}
      aria-label={zh ? "比較欄" : "Comparison dock"}
    >
      <div className="dock-head">
        <div className="dock-left">
          <span className="dock-title">
            <Scales size={15} weight="duotone" />
            {zh ? `比較 (${items.length})` : `Compare (${items.length})`}
          </span>
          {!(canCompare && expanded && activeMode === "matrix") && (
          <div className="pick-bar-pills">
            {items.map(({ pick, title, p, fill }) => (
              <span key={pick} className="pick-pill">
                <i className="vendor-dot" style={{ background: fill }} />
                <span>
                  {title} · {displayPlan(p.plan, lang)}
                </span>
                <button
                  type="button"
                  aria-label={zh ? `移出 ${title}` : `Remove ${title}`}
                  onClick={() => onRemove(pick)}
                >
                  <X size={11} weight="bold" />
                </button>
              </span>
            ))}
          </div>
          )}
          {!canCompare && (
            <span className="dock-hint">
              {zh ? "再選 1 項即可並排比較" : "Pick 1 more item to compare side by side"}
            </span>
          )}
        </div>
        <div className="dock-actions">
          {canCompare && expanded && (
            <div className="segmented dock-mode-switch" role="group" aria-label={zh ? "比較指標" : "Compare metric"}>
              <button
                type="button"
                aria-pressed={activeMode === "matrix"}
                onClick={() => setMode("matrix")}
              >
                {zh ? "總覽" : "Overview"}
              </button>
              <button
                type="button"
                aria-pressed={activeMode === "price"}
                onClick={() => setMode("price")}
              >
                {name}
              </button>
              {allowanceItems.length >= 2 && (
                <button
                  type="button"
                  aria-pressed={activeMode === "allowance"}
                  onClick={() => setMode("allowance")}
                >
                  {zh ? "月額度" : "Monthly allowance"}
                </button>
              )}
            </div>
          )}
          {view !== "pareto" && (
            <button
              type="button"
              className={onlyPicked ? "pick-action is-active" : "pick-action"}
              aria-pressed={onlyPicked}
              onClick={onToggleOnlyPicked}
            >
              <FunnelSimple size={13} />
              {zh ? "只看已選" : "Picked only"}
            </button>
          )}
          {view !== "pareto" && (
            <button
              type="button"
              className="pick-action"
              onClick={onViewInChart}
              title={zh ? "在價格 × 能力散佈圖中聚焦已選項目" : "Focus picked items on the price × capability scatter plot"}
            >
              <ChartScatter size={13} />
              {zh ? "散佈圖聚焦" : "Focus on plot"}
            </button>
          )}
          {canCompare && (
            <button
              type="button"
              className="pick-action"
              aria-expanded={expanded}
              onClick={() => setExpanded((e) => !e)}
            >
              {expanded ? <CaretDown size={13} /> : <CaretUp size={13} />}
              {expanded ? (zh ? "收起" : "Collapse") : zh ? "展開" : "Expand"}
            </button>
          )}
          <button type="button" className="pick-clear" onClick={onClear}>
            {zh ? "清空" : "Clear"}
          </button>
        </div>
      </div>

      {canCompare && expanded && (
        activeMode === "allowance"
          ? renderAllowanceComparison()
          : activeMode === "matrix"
            ? renderMatrixComparison()
            : renderPriceComparison()
      )}
    </section>
  );
});
