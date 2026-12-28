import { memo, useCallback, useMemo, useState } from "react";
import { CaretDown, CaretUp, ChartScatter, FunnelSimple, Scales, X } from "@phosphor-icons/react";
import type { Lang, Mapping, Point, PriceUnit, Row, View } from "./types";
import { useTheme } from "./theme";
import { dotColors } from "./palette";
import {
  allowance,
  color,
  displayPlan,
  effortLabel,
  isEstimate,
  scoreTag,
  scoreText,
  price,
  priceName,
  parsePick,
  pickedRow,
} from "./domain";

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
    return raw.map(({ pick, effort, p }) => {
      const listed = pickedRow(p, effort, mappings.get(p.id) ?? [], boardUnit);
      const row = listed.mapping ? listed : pickedRow(p, effort, allMappings.get(p.id) ?? [], boardUnit);
      // A cost per task and a picked row belong to one effort, so name it.
      const shown = effort ?? (boardUnit === "task" ? (row.mapping?.reasoning_effort ?? null) : null);
      return {
        pick,
        p,
        row,
        title: [p.model_display, effortLabel(shown === "unknown" ? null : shown, lang)].filter(Boolean).join(" · "),
        fill: dotColors(color(p), dark).fill,
      };
    });
  }, [picked, byId, mappings, allMappings, boardUnit, dark, lang]);
  // One unit for the whole comparison: per task only when every item has that cost.
  const unit = items.every((x) => x.row.unit === "task" && x.row.price !== null) ? "task" : "mtok";
  const priceOf = (x: { p: Point; row: Row }) => (unit === "task" ? x.row.price! : x.p.real_usd_per_mtok);
  const name = priceName(unit, lang);

  if (!items.length) return null;

  const canCompare = items.length >= 2;

  const renderComparison = () => {
    const priced = items.map(priceOf);
    const bestPrice = priced.length ? Math.min(...priced) : null;
    const allowances = items.map((x) => x.p.monthly_yi).filter((v): v is number => v !== null);
    const bestAllowance = allowances.length ? Math.max(...allowances) : null;
    const scores = items.filter((x) => !isEstimate(x.row.mapping)).map((x) => x.row.score).filter((v): v is number => v !== null);
    const bestScore = scores.length ? Math.max(...scores) : null;

    const best = (hit: boolean) => (hit ? "is-best" : undefined);
    const maxPrice = Math.max(...priced);
    /** A number with its bar, from zero to the largest of the compared items. */
    const measured = (text: string, value: number | null, max: number | null, fill: string) => (
      <span className="cmp-measure">
        <span className="rank-bar" aria-hidden="true">
          {value !== null && !!max && <span style={{ width: `${(100 * value) / max}%`, background: fill }} />}
        </span>
        <span>{text}</span>
      </span>
    );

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
                <td className={best(priceOf({ p, row }) === bestPrice)}>
                  {measured(price(priceOf({ p, row })), priceOf({ p, row }), maxPrice, fill)}
                </td>
                <td className="cmp-fee">
                  {p.billing === "metered" ? (zh ? "計量" : "Metered") : price(p.price_usd)}
                </td>
                <td className={best(bestAllowance !== null && p.monthly_yi === bestAllowance)}>
                  {measured(allowance(p, lang), p.billing === "metered" ? null : p.monthly_yi, bestAllowance, fill)}
                </td>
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
          {!(canCompare && expanded) && (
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

      {canCompare && expanded && renderComparison()}
    </section>
  );
});
