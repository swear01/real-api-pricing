import { memo, startTransition, useEffect, useRef, useState } from "react";
import { ArrowCounterClockwise, Info } from "@phosphor-icons/react";
import type { Lang, SiteData } from "./types";
import { customMixParts } from "./domain";

const PRESETS: { value: number | null; labelZh: string; labelEn: string; tipZh: string; tipEn: string }[] = [
  { value: null, labelZh: "預設", labelEn: "Default", tipZh: "各渠道實測預設檔（標準 97% / Gemini 94%）", tipEn: "Adopted per-channel mix (Standard 97% / Gemini 94%)" },
  { value: 0.92, labelZh: "92%", labelEn: "92%", tipZh: "Codex 連續會話 P25 實測 92.3%（不含冷啟，短任務/高切檔下界）", tipEn: "Codex continuation P25 92.3% excl. cold starts (lower quartile)" },
  { value: 0.94, labelZh: "94%", labelEn: "94%", tipZh: "Gemini CLI / Antigravity 實測（87.85 億 tok 命中率 94.6%–94.9%）", tipEn: "Gemini CLI / Antigravity measured (94.6%–94.9% hit rate)" },
  { value: 0.965, labelZh: "96.5%", labelEn: "96.5%", tipZh: "Codex 連續會話中位 96.5%（不含冷啟，四分位 92.3%–97.8%）", tipEn: "Codex continuation median 96.5% excl. cold starts (IQR 92.3%–97.8%)" },
  { value: 0.975, labelZh: "97.5%", labelEn: "97.5%", tipZh: "OpenCode 連續會話中位 97.5%（不含冷啟，與 14 樣本中位 96.8% 同區）", tipEn: "OpenCode continuation median 97.5% excl. cold starts" },
  { value: 0.98, labelZh: "98%", labelEn: "98%", tipZh: "Claude Code 連續會話中位 97.8%（社群 96.5%–98.7%）/ Cursor 熱快取", tipEn: "Claude Code continuation 97.8% (community 96.5%–98.7%) / Cursor warm" },
];

export default memo(function CacheRateSlider({
  cacheRate,
  onChange,
  adjustedCount,
  totalCount,
  conventions,
  lang,
}: {
  cacheRate: number | null;
  onChange: (next: number | null) => void;
  adjustedCount: number;
  totalCount: number;
  conventions: SiteData["conventions"];
  lang: Lang;
}) {
  const zh = lang === "zh";
  const stdPct = Math.round(conventions.standardTokenMix.cache * 100);
  const gemPct = Math.round(
    (conventions.geminiTokenMix?.cache ?? conventions.lowCacheTokenMix.cache) * 100,
  );
  const heliumPct = conventions.geminiHeliumTokenMix
    ? Math.round(conventions.geminiHeliumTokenMix.cache * 100)
    : null;
  const lowPct = Math.round(conventions.lowCacheTokenMix.cache * 100);

  // Local optimistic state keeps thumb & readout at 0ms latency while heavy
  // chart/table updates run inside startTransition once per animation frame.
  const [draft, setDraft] = useState<number | null>(cacheRate);
  const rafRef = useRef<number>(0);

  useEffect(() => {
    setDraft(cacheRate);
  }, [cacheRate]);

  useEffect(() => () => cancelAnimationFrame(rafRef.current), []);

  const commit = (next: number | null, immediate = false) => {
    setDraft(next);
    cancelAnimationFrame(rafRef.current);
    if (immediate) {
      startTransition(() => onChange(next));
      return;
    }
    rafRef.current = requestAnimationFrame(() => {
      startTransition(() => onChange(next));
    });
  };

  const custom = draft !== null;
  const pct = custom ? Math.round(draft * 100) : stdPct;
  const mix = customMixParts(custom ? draft : conventions.standardTokenMix.cache);
  const formatPct = (n: number) => `${+(n * 100).toFixed(1)}%`;

  const helpText = zh
    ? "拖動滑桿模擬不同快取命中率下的真實單價與月可用額度（輸出佔比固定 0.5%，餘量計為未命中新輸入；Anthropic 模型依 5 分鐘快取寫入價 1.25× 計算）。預設快捷檔位皆為不含冷啟動的 Coding Agent 連續會話實測（Wokey / Codex / OpenCode / Claude Code / Gemini CLI）；僅重算具三段公開標價且依負載折算的點位，實測 raw 與不計額度專案維持原值。"
    : "Drag to model effective unit price and monthly allowance at any cache hit rate (output fixed at 0.5%, remainder billed as fresh input; Anthropic models price fresh input at 1.25× 5-min cache write). Presets reflect coding-agent continuation telemetry excluding cold starts (Wokey / Codex / OpenCode / Claude Code / Gemini CLI). Rescales workload-normalized points with 3-tier list prices; raw measured, unmetered, and unpriced rows stay unchanged.";

  return (
    <section
      className={`wb-cache${custom ? " is-custom" : ""}`}
      aria-label={zh ? "快取命中率假設" : "Cache hit rate assumption"}
    >
      <div className="wb-cache-head">
        <span className="wb-section-title">
          {zh ? "快取命中率" : "Cache hit rate"}
          <span className="fee-note" tabIndex={0} role="note" title={helpText} aria-label={helpText}>
            <Info size={13} />
          </span>
        </span>
        <div className="wb-cache-readout">
          {custom && (
            <button
              type="button"
              className="wb-cache-reset"
              onClick={() => commit(null, true)}
              title={zh ? "恢復各渠道預設口徑" : "Restore per-channel defaults"}
            >
              <ArrowCounterClockwise size={12} />
              {zh ? "恢復預設" : "Reset"}
            </button>
          )}
          <strong className={custom ? "wb-cache-badge is-custom" : "wb-cache-badge"}>
            {custom ? `${pct}%` : zh ? "預設口徑" : "Default"}
          </strong>
        </div>
      </div>

      <div className="wb-slider-row">
        <input
          type="range"
          className="cache-range"
          min={0}
          max={99}
          step={1}
          value={pct}
          style={{ "--pct": `${(pct / 99) * 100}%` } as React.CSSProperties}
          aria-label={zh ? "自定義快取命中率（百分比）" : "Custom cache hit rate percentage"}
          onChange={(e) => commit(Number(e.target.value) / 100)}
        />
      </div>

      <div className="wb-mix-strip" aria-hidden="true">
        <span className="mix-seg-cache" style={{ width: `${mix.cache * 100}%` }} />
        <span className="mix-seg-input" style={{ width: `${mix.input * 100}%` }} />
        <span className="mix-seg-output" style={{ width: `${Math.max(1.5, mix.output * 100)}%` }} />
      </div>

      <div className="wb-cache-presets" role="group" aria-label={zh ? "常用快取命中率預設" : "Presets"}>
        {PRESETS.map((preset) => {
          const active =
            preset.value === null
              ? draft === null
              : draft !== null && Math.abs(draft - preset.value) < 0.0005;
          return (
            <button
              key={preset.labelEn}
              type="button"
              className={active ? "is-active" : undefined}
              aria-pressed={active}
              title={zh ? preset.tipZh : preset.tipEn}
              onClick={() => commit(preset.value, true)}
            >
              {zh ? preset.labelZh : preset.labelEn}
            </button>
          );
        })}
      </div>

      <p className="wb-cache-foot">
        {custom ? (
          zh ? (
            <>
              快取讀取 <b>{pct}%</b> · 新輸入 <b>{formatPct(mix.input)}</b> · 輸出 <b>0.5%</b>
              <span>即時折算 {adjustedCount}/{totalCount} 項公開標價池與 API；raw 實測與免費專案維持原值</span>
            </>
          ) : (
            <>
              Cache <b>{pct}%</b> · Fresh <b>{formatPct(mix.input)}</b> · Out <b>0.5%</b>
              <span>{adjustedCount}/{totalCount} list-priced points rescaled; raw & unmetered unchanged</span>
            </>
          )
        ) : zh ? (
          <>
            預設依渠道負載口徑：標準 <b>{stdPct}%</b> · Gemini <b>{gemPct}%</b>
            {heliumPct !== null && (
              <>
                {" "}· Helium <b>{heliumPct}%</b>
              </>
            )}{" "}· 低快取 <b>{lowPct}%</b>
            <span>快捷檔位為不含冷啟動之 Coding Agent 實測；拖動滑桿可模擬任意命中率</span>
          </>
        ) : (
          <>
            Per-channel defaults: Standard <b>{stdPct}%</b> · Gemini <b>{gemPct}%</b>
            {heliumPct !== null && (
              <>
                {" "}· Helium <b>{heliumPct}%</b>
              </>
            )}{" "}· Low <b>{lowPct}%</b>
            <span>Presets exclude cold starts (coding-agent telemetry); drag slider for any rate</span>
          </>
        )}
      </p>
    </section>
  );
});
