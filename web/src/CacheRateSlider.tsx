import { memo, startTransition, useEffect, useRef, useState } from "react";
import type { Lang, SiteData } from "./types";

/** Overrides the cache-hit share that plans are converted with; null keeps each plan's own share. */
export default memo(function CacheRateSlider({
  cacheRate,
  onChange,
  conventions,
  lang,
  perTask,
}: {
  cacheRate: number | null;
  onChange: (next: number | null) => void;
  conventions: SiteData["conventions"];
  lang: Lang;
  /** The board prices tasks from its own token counts, which this setting does not change. */
  perTask: boolean;
}) {
  const zh = lang === "zh";
  // The local draft moves the thumb at once; the chart follows once per frame.
  const [draft, setDraft] = useState<number | null>(cacheRate);
  const raf = useRef(0);
  useEffect(() => setDraft(cacheRate), [cacheRate]);
  // A change still waiting for its frame is applied when the panel closes.
  const flush = useRef<(() => void) | null>(null);
  useEffect(
    () => () => {
      cancelAnimationFrame(raf.current);
      flush.current?.();
    },
    [],
  );

  const commit = (next: number | null) => {
    setDraft(next);
    cancelAnimationFrame(raf.current);
    flush.current = () => {
      flush.current = null;
      startTransition(() => onChange(next));
    };
    raf.current = requestAnimationFrame(() => flush.current?.());
  };
  const pct = Math.round((draft ?? conventions.standardTokenMix.cache) * 100);
  const title = zh ? "快取命中率" : "Cache hit rate";

  return (
    <div className="lg-more-group">
      <div className="lg-more-head">
        <span>{title}</span>
        {draft !== null && (
          <button type="button" className="lg-text-btn" onClick={() => commit(null)}>
            {zh ? "重設" : "Reset"}
          </button>
        )}
      </div>
      <div className={draft === null ? "cache-row" : "cache-row is-custom"}>
        <input
          type="range"
          className="cache-range"
          min={0}
          max={99}
          step={1}
          value={pct}
          style={{ "--pct": `${(pct / 99) * 100}%` } as React.CSSProperties}
          aria-label={title}
          onChange={(e) => commit(Number(e.target.value) / 100)}
        />
        <output>{draft === null ? (zh ? "自動" : "Auto") : `${pct}%`}</output>
      </div>
      <p className="cache-note">
        {draft === null
          ? zh
            ? `自動：多數方案按 ${pct}% 計算，Gemini 等按各自的實測值。`
            : `Auto: most plans use ${pct}%; Gemini and a few others use their measured rate.`
          : zh
            ? "所有能換算的方案都改用這個命中率。"
            : "Every plan that can be converted now uses this rate."}
        {perTask && (zh ? "每題花費用榜單實測的 token，不受影響。" : " Cost per task uses the board's own token counts and does not change.")}
      </p>
    </div>
  );
});
