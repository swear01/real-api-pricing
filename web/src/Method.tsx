import type { Lang, SiteData } from "./types";
import { allowance, displayPlan, metricLabel, number, price } from "./domain";

const REPO = "https://github.com/swear01/real-api-pricing";
const EXAMPLE = "claude_pro::claude-opus-5.6";

export default function Method({ data, lang }: { data: SiteData; lang: Lang }) {
  const zh = lang === "zh";
  const t = (en: string, cn: string) => (zh ? cn : en);
  const c = data.conventions;
  const pct = (v: number) => `${number(v * 100, "en", 3)}%`;
  const example = data.points.find((p) => p.id === EXAMPLE) ?? data.points.find((p) => p.monthly_yi && p.price_usd);
  const gemini = c.geminiTokenMix;
  const helium = c.geminiHeliumTokenMix;
  const mixes: [string, string, number, number, number][] = [
    [t("Standard", "標準"), t("Most plans and all metered APIs", "多數方案與所有計量 API"), c.standardTokenMix.cache, c.standardTokenMix.input, c.standardTokenMix.output],
    ["Anthropic", t("Claude; input is billed as a 5-minute cache write", "Claude；輸入按 5 分鐘快取寫入計價"), c.anthropicTokenMix.cache, c.anthropicTokenMix.cacheWrite, c.anthropicTokenMix.output],
    ...(gemini ? [["Gemini", t("Current Gemini subscriptions", "現行 Gemini 訂閱"), gemini.cache, gemini.input, gemini.output] as [string, string, number, number, number]] : []),
    ...(helium ? [["Gemini Helium", t("Gemini Helium in Google plans", "Google 方案中的 Gemini Helium"), helium.cache, helium.input, helium.output] as [string, string, number, number, number]] : []),
    [t("Low cache", "低快取"), t("Plans measured with few cache hits", "實測快取命中偏低的方案"), c.lowCacheTokenMix.cache, c.lowCacheTokenMix.input, c.lowCacheTokenMix.output],
  ];
  const costBoards = Object.values(data.boards)
    .filter((b) => b.cost_per_task)
    .map((b) => (b.cost_per_task === "median" ? `${b.name}${t(" (median)", "（中位數）")}` : b.name))
    .join(t(", ", "、"));
  const confidence: [string, string][] = [
    [t("High", "高"), t("Read back from the vendor's usage panel, measured until the limit was hit, or an official token table", "由廠商用量面板反推、實測到用滿，或官方 token 表")],
    [t("Medium", "中"), t("Usage logs plus a reported allowance, or an official multiplier applied to a high-confidence plan", "用量紀錄加上回報的額度，或以高可信度方案乘上官方倍率")],
    [t("Low", "低"), t("A single report, a third-party summary, or an assumption carried over from another plan", "單一回報、第三方整理，或從其他方案推估")],
  ];
  return (
    <article className="method-page">
      <h1>{t("How real price is calculated", "真實單價怎麼算")}</h1>
      <p className="method-formula">
        {t("Real price = monthly fee ÷ tokens you can use in a month", "真實單價 ＝ 月費 ÷ 一個月用得到的 token")}
      </p>
      {example && <p>
        {t("For example, ", "例如 ")}
        {displayPlan(example.plan, lang)} {t("with", "使用")} {example.model_display}
        {t(": ", "：")}
        {price(example.price_usd)} ÷ {allowance(example, lang)}
        {t(" tokens", " token")} ＝ <b>{price(example.real_usd_per_mtok)}/M tokens</b>
        {t(
          ". This assumes the whole allowance goes to that one model.",
          "。這是把整月額度全部用在這個模型的結果。",
        )}
      </p>}

      <h2>{t("Cost per task", "每題花費")}</h2>
      <p>
        {t(
          "Models use very different numbers of tokens for the same task. On boards that publish what each test task costs through the API, the chart and the table therefore show the cost per task instead of the price per token:",
          "同一道題，不同模型用掉的 token 差很多。因此榜單有公布每題 API 成本時，圖表和資料表改用每題花費，不顯示 token 單價：",
        )}
      </p>
      <p className="method-formula">
        {t(
          "Cost per task = the board's API cost per task × (the plan's real price ÷ the API list price)",
          "每題花費 ＝ 榜單的每題 API 成本 ×（方案真實單價 ÷ API 標價）",
        )}
      </p>
      <p>
        {t(
          `Boards with costs: ${costBoards}. Costs from different boards cannot be compared, because the tasks differ. Failed tasks count too, and most models ran at their highest reasoning effort, so everyday tasks usually cost less.`,
          `有成本的榜單：${costBoards}。各榜題目不同，花費不能跨榜比較。沒解出的題目也計入，而且模型大多開最高推理強度，日常使用通常更便宜。`,
        )}{" "}
        {t(
          "Where a board publishes token counts and an introductory price has since ended, the cost is restated at today's list price.",
          "榜單有公布 token 數、而當時的優惠價已結束時，改按現行標價重算。",
        )}
      </p>

      <h2>{t("What counts as a token", "token 怎麼計")}</h2>
      <p>
        {t(
          "Input, output and cache reads count 1:1. Plans that give dollars or credits are converted with the fixed mixes below. Separate cache-write fees are only included for Claude, so other converted allowances may be slightly high.",
          "輸入、輸出與快取讀取以 1:1 計算。給美元或點數的方案，依下表的固定比例換算成 token。額外的快取寫入費只有 Claude 計入，其他方案換算出的額度可能略高。",
        )}
      </p>
      <table>
        <thead>
          <tr>
            <th>{t("Mix", "比例")}</th>
            <th>{t("Used for", "用在")}</th>
            <th className="numeric">{t("Cache reads", "快取讀取")}</th>
            <th className="numeric">{t("Input", "輸入")}</th>
            <th className="numeric">{t("Output", "輸出")}</th>
          </tr>
        </thead>
        <tbody>
          {mixes.map(([name, use, cache, input, output]) => (
            <tr key={name}>
              <th scope="row">{name}</th>
              <td>{use}</td>
              <td className="numeric">{pct(cache)}</td>
              <td className="numeric">{pct(input)}</td>
              <td className="numeric">{pct(output)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>
        {t(
          `Weekly allowances are multiplied by ${c.monthWeeks} for a month. Kimi's separate monthly allowance equals five weeks, and Droid's equals two.`,
          `每週額度乘以 ${c.monthWeeks} 換算為月額度。Kimi 另有月額度，等於五週；Droid 的月額度等於兩週。`,
        )}{" "}
        {t(
          "Measurements that only give a total, and official token tables, are used as they are and marked as not converted.",
          "只有總數的實測和官方 token 表直接採用，並標示「未換算」。",
        )}
      </p>
      <p>
        {t(
          "When a model is replaced by a newer one of the same tier at the same API price, the plan's allowance is assumed unchanged until someone measures it. The replaced model is hidden by default.",
          "模型被同級新模型取代、API 價格又沒變時，在有人實測之前，視為方案額度不變。被取代的模型預設不顯示。",
        )}
      </p>

      <h2>{t("How far to trust an allowance", "額度有多可信")}</h2>
      <table>
        <tbody>
          {confidence.map(([level, meaning]) => (
            <tr key={level}>
              <th scope="row">{level}</th>
              <td>{meaning}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>
        {t(
          "Click any point or row for the value used, why it was chosen, and its sources.",
          "點任何一個點或一列，可以看到採用的數值、取捨理由和來源。",
        )}
      </p>

      <h2>{t("Capability scores", "能力分數")}</h2>
      <p>
        {t(
          "Benchmark versions are never mixed within a board. A model on a plan has one point per published setup, such as each reasoning effort; “Best only” above the chart keeps the setup with the highest score.",
          "同一張榜不混用不同評測版本。同一方案的同一模型，評測公布了幾種設定（例如各推理強度）就有幾個點；圖表上方的「只看最高分」只留分數最高的設定。",
        )}{" "}
        {t(
          "Terminal-Bench 4.1 averages the runs of tbench.ai, Artificial Analysis and Vals AI, model by model and at the same reasoning effort. Each source counts once.",
          "Terminal-Bench 4.1 是 tbench.ai、Artificial Analysis 與 Vals AI 三家的平均，只平均同一模型、同一推理強度的成績，每家算一次。",
        )}{" "}
        {t(
          "Vibe Code Bench publishes a single effort for nearly every model. For ten models, more efforts are estimated, scaled from Vals AI's reasoning-effort study. Estimates are drawn as hollow points and count neither for the frontier nor for “Best only”.",
          "Vibe Code Bench 幾乎每個模型都只公布一種推理強度。其中十個模型另有依 Vals AI 推理強度研究換算的估計值，圖上畫成空心點，不計入前沿與「只看最高分」。",
        )}
      </p>
      <table>
        <thead>
          <tr>
            <th>{t("Leaderboard", "榜單")}</th>
            <th>{t("Metric", "指標")}</th>
            <th className="numeric">{t("Snapshot date", "快照日期")}</th>
          </tr>
        </thead>
        <tbody>
          {Object.entries(data.boards).map(([id, b]) => (
            <tr key={id}>
              <th scope="row">
                <a href={b.url} target="_blank" rel="noreferrer">
                  {b.name}
                </a>
              </th>
              <td>{metricLabel(b.metric, lang)}</td>
              <td className="numeric">{b.snapshot}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <p className="method-meta">
        1 USD = {c.usdPerCny} CNY{t(" (", "（")}{c.exchangeRate.date}{t(", ", "，")}
        <a href={c.exchangeRate.source} target="_blank" rel="noreferrer">
          {zh ? c.exchangeRate.labelZh : c.exchangeRate.labelEn}
        </a>
        {t(")", "）")} ·{" "}
        <a href={`${REPO}/blob/main/SOURCES.md`} target="_blank" rel="noreferrer">
          {t("Sources and licences", "來源與授權")}
        </a>{" "}
        ·{" "}
        <a href={import.meta.env.BASE_URL + "data/adopted.csv"} download>
          {t("Download the data", "下載資料")}
        </a>
      </p>
    </article>
  );
}
