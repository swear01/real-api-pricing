import { useEffect, useState } from "react";
import { Plus, X } from "@phosphor-icons/react";
import type { Point, Row, State } from "./types";
import PlanModelPicker, { planOptions } from "./PlanModelPicker";
import { useTheme } from "./theme";
import { dotColors } from "./palette";
import { COMPARE_MAX, PLAN_SLOT, allowance, color, displayPlan, number, planKey, price, rowFor } from "./domain";

/** One compared item; `id` stays empty until a model has been picked. */
type Slot = { plan: string; id: string };
const EMPTY: Slot = { plan: "", id: "" };

/** Slots restored from a `cmp` list: point ids, `plan:`-only slots, or "". */
function slotsFrom(compare: string[], byId: Map<string, Point>): Slot[] {
  const saved = compare.map((v): Slot => {
    const p = byId.get(v);
    if (p) return { plan: planKey(p), id: v };
    return v.startsWith(PLAN_SLOT) ? { plan: v.slice(PLAN_SLOT.length), id: "" } : EMPTY;
  });
  return [...saved, EMPTY, EMPTY].slice(0, Math.max(2, saved.length));
}
const serializeSlots = (slots: Slot[]) => slots.map((s) => s.id || (s.plan ? PLAN_SLOT + s.plan : ""));

/** Allowances side by side, one dense row per plan and model, as in the ranking lists. */
export default function AllowanceCompare({
  points,
  rows,
  state,
  compare,
  onChange,
  onSelect,
}: {
  /** Every allowance point, so a chosen item survives later filtering. */
  points: Point[];
  /** Filtered rows: they narrow the plan lists offered in the pickers. */
  rows: Row[];
  state: State;
  /** The chosen items, or the example shown until something is chosen. */
  compare: string[];
  onChange: (ids: string[]) => void;
  onSelect: (rows: Row[]) => void;
}) {
  const zh = state.lang === "zh";
  const dark = useTheme() === "dark";
  const byId = new Map(points.map((p) => [p.id, p]));
  const [slots, setSlots] = useState<Slot[]>(() => slotsFrom(compare, byId));
  // Links, Back and the filters behind the example change `compare` while the
  // component stays mounted; our own update() serializes to the same key.
  const compareKey = compare.join("|");
  useEffect(() => {
    setSlots((cur) => (serializeSlots(cur).join("|") === compareKey ? cur : slotsFrom(compare, byId)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [compareKey]);
  const update = (next: Slot[]) => {
    setSlots(next);
    onChange(serializeSlots(next));
  };
  const setSlot = (i: number, slot: Slot) => update(slots.map((s, k) => (k === i ? slot : s)));

  // Chosen points and the plans of still-unfinished slots stay listed even when
  // the filters now hide all of their models; otherwise the filters hold.
  const chosenIds = new Set(slots.map((s) => s.id).filter(Boolean));
  const openPlans = new Set(slots.filter((s) => s.plan && !s.id).map((s) => s.plan));
  const listed = rows.map((r) => r.point);
  const listedPlans = new Set(listed.map(planKey));
  const options = planOptions([
    ...listed,
    ...points.filter(
      (p) => chosenIds.has(p.id) || (openPlans.has(planKey(p)) && !listedPlans.has(planKey(p))),
    ),
  ]);
  /** A new plan keeps the model being compared when it has it. */
  const setPlan = (i: number, plan: string) => {
    const model = byId.get(slots[i].id)?.model;
    const offered = options.plans.get(plan) ?? [];
    const same = offered.find((p) => p.model === model) ?? (offered.length === 1 ? offered[0] : undefined);
    setSlot(i, { plan, id: same?.id ?? "" });
  };

  const items = slots.map((s) => byId.get(s.id));
  const values = items.flatMap((p) => (p ? [p.monthly_yi!] : []));
  const max = Math.max(...values);
  const base = values[0];

  return (
    <section className="web-ranking" aria-label={zh ? "月額度比較" : "Monthly allowance comparison"}>
      <div className="cmp-row cmp-columns">
        <span />
        <span>{zh ? "方案" : "Plan"}</span>
        <span>{zh ? "模型" : "Model"}</span>
        <span />
        <span>{zh ? "月費" : "Monthly fee"}</span>
        <span>$/M tokens</span>
        <span>{zh ? "token / 月" : "Tokens / month"}</span>
        <span>{zh ? "對第一列" : "vs. first"}</span>
        <span />
      </div>
      {slots.map((s, i) => {
        const p = items[i];
        const fill = p && dotColors(color(p), dark).fill;
        return (
          <div className="cmp-row" key={i} role="group" aria-label={`${zh ? "項目" : "Item"} ${i + 1}`}>
            <i className="vendor-dot" style={{ background: fill ?? "var(--line-strong)" }} />
            <PlanModelPicker
              options={options}
              plan={s.plan}
              model={s.id}
              zh={zh}
              onPlan={(plan) => setPlan(i, plan)}
              onModel={(id) => setSlot(i, { plan: s.plan, id })}
            />
            <span className="rank-bar" aria-hidden="true">
              {p && <span style={{ width: `${(100 * p.monthly_yi!) / max}%`, background: fill }} />}
            </span>
            <span className="cmp-side">{p && price(p.price_usd)}</span>
            <span className="cmp-side">{p && price(p.real_usd_per_mtok)}</span>
            {p ? (
              <button
                className="link-button cmp-value"
                title={zh ? "資料依據" : "Behind the number"}
                aria-label={`${p.model_display} · ${displayPlan(p.plan, state.lang)}: ${allowance(p, state.lang)}`}
                onClick={() => onSelect([rows.find((r) => r.point.id === p.id) ?? rowFor(p, null, "mtok")])}
              >
                {allowance(p, state.lang)}
              </button>
            ) : (
              <span className="cmp-value" />
            )}
            <span className="cmp-side">
              {p && values.length > 1 && `${number((100 * p.monthly_yi!) / base, state.lang, p.monthly_yi! < base / 10 ? 1 : 0)}%`}
            </span>
            <button
              className="icon-button"
              aria-label={`${zh ? "移除項目" : "Remove item"} ${i + 1}`}
              disabled={slots.length <= 2 && !s.plan}
              onClick={() =>
                update(slots.length > 2 ? slots.filter((_, k) => k !== i) : slots.map((x, k) => (k === i ? EMPTY : x)))
              }
            >
              <X size={14} />
            </button>
          </div>
        );
      })}
      {slots.length < COMPARE_MAX && (
        <button className="cmp-add" onClick={() => update([...slots, EMPTY])}>
          <Plus size={14} />
          {zh ? "新增方案" : "Add a plan"}
        </button>
      )}
    </section>
  );
}
