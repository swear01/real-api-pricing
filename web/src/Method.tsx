import type { Lang, SiteData } from "./types";
import { displayPlan, metricLabel, number, price } from "./domain";

const REPO = "https://github.com/swear01/real-api-pricing";
const EXAMPLE = "claude_pro::claude-opus-5.6";

export default function Method({ data, lang }: { data: SiteData; lang: Lang }) {
  const zh = lang === "zh";
  const t = (en: string, cn: string) => (zh ? cn : en);
  const c = data.conventions;
  const pct = (v: number) => `${number(v * 100, "en", 3)}%`;
  const example = data.points.find((p) => p.id === EXAMPLE) ?? data.points.find((p) => p.monthly_yi && p.price_usd)!;
  const gemini = c.geminiTokenMix;
  const mixes: [string, string, number, number, number][] = [
    [t("Standard", "標準"), t("Most plans and all metered APIs", "多數方案與所有按量 API"), c.standardTokenMix.cache, c.standardTokenMix.input, c.standardTokenMix.output],
    ["Anthropic", t("Claude; input is billed as a 5-minute cache write", "Claude；輸入按 5 分鐘快取寫入計價"), c.anthropicTokenMix.cache, c.anthropicTokenMix.cacheWrite, c.anthropicTokenMix.output],
    ...(gemini ? [["Gemini", t("Current Gemini subscriptions", "現行 Gemini 訂閱"), gemini.cache, gemini.input, gemini.output] as [string, string, number, number, number]] : []),
    [t("Low cache", "低快取"), t("Plans measured with few cache hits", "實測快取命中偏低的方案"), c.lowCacheTokenMix.cache, c.lowCacheTokenMix.input, c.lowCacheTokenMix.output],
  ];
  const confidence: [string, string][] = [
    [t("High", "高"), t("Read back from the vendor's usage panel, measured until the limit was hit, or an official token table", "由官方用量面板反推、實測到用滿，或官方公布的 token 表")],
    [t("Medium", "中"), t("Usage logs plus a reported quota, or an official multiplier applied to a high-confidence plan", "用量紀錄加上回報的額度，或以高可信度方案乘上官方倍率")],
    [t("Low", "低"), t("A single report, a third-party summary, or an assumption carried over from another plan", "單一回報、第三方整理，或從其他方案推估")],
  ];
  return (
    <article className="method-page">
      <h1>{t("How the price is calculated", "價格怎麼算")}</h1>
      <p className="method-formula">
        {t("Real price = monthly fee ÷ tokens you can use in a month", "真實單價 ＝ 月費 ÷ 一個月用得到的 token")}
      </p>
      <p>
        {t("For example, ", "例如 ")}
        {displayPlan(example.plan, lang)} {t("with", "使用")} {example.model_display}
        {t(": ", "：")}
        {price(example.price_usd)} ÷ {number((example.monthly_yi ?? 0) * 100, lang, 0)}
        {t("M tokens", " 百萬 token")} ＝ <b>{price(example.real_usd_per_mtok)}</b>
        {t(" per million tokens.", "／百萬 token。")}
      </p>
      <p>
        {t(
          "This is the lowest price you can reach, by using the whole allowance. If you use half of it, your price doubles. Models in one plan share the same allowance, so their token counts are alternatives and cannot be added.",
          "這是把額度全部用完才有的最低價；只用一半，單價就變兩倍。同一方案的各個模型共用額度，token 數是擇一，不能相加。",
        )}
      </p>

      <h2>{t("What counts as a token", "token 怎麼計")}</h2>
      <p>
        {t(
          "Input, output and cache reads count equally. Plans that give dollars or credits have to be converted to tokens, and that depends on how much is read from cache. Every plan of a kind uses the same mix so that they compare fairly; it is a yardstick, not anyone's actual usage.",
          "輸入、輸出和快取讀取都算 token。有些方案給的是美元或點數，要換算成 token，結果取決於快取命中的比例，所以同一類方案一律用相同比例換算。它是共同的尺，不代表任何人的實際用量。",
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
          `Weekly allowances are multiplied by ${c.monthWeeks} for a month. Kimi's separate monthly pool equals five weeks, and Droid's equals two.`,
          `每週額度乘以 ${c.monthWeeks} 作為一個月。Kimi 另有月額度，等於五週；Droid 的月額度等於兩週。`,
        )}{" "}
        {t(
          "Measurements that only give a total, and official token tables, are used as they are and marked as not converted.",
          "只有總數的實測和官方 token 表直接採用，並標示「未折算」。",
        )}
      </p>
      <p>
        {t(
          "When a model is replaced by a newer one of the same tier at the same API price, the plan's allowance is assumed unchanged until someone measures it. The replaced model is hidden by default.",
          "模型被同級新模型取代、API 價格又沒變時，在有人實測之前，視為方案額度不變。被取代的舊模型預設不顯示。",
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
          "Scores come from independent leaderboards. Each board uses a single snapshot, and benchmark versions are never mixed. A model shows its best configuration unless you filter by reasoning effort. Boards do not test a subscription itself, and a missing score stays missing.",
          "分數取自獨立榜單，每張榜只用一份快照，不混用不同版本。沒有篩選思考強度時，取該模型分數最高的設定。榜單測的不是訂閱方案本身；沒有分數的就留空。",
        )}
      </p>
      <table>
        <thead>
          <tr>
            <th>{t("Leaderboard", "榜單")}</th>
            <th>{t("Score", "分數")}</th>
            <th className="numeric">{t("Snapshot", "快照日期")}</th>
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

      <h2>{t("Limitations", "限制")}</h2>
      <p>
        {t(
          "Most allowances are not published, so many are estimates and vendors can change them without notice. Outside Claude, separate cache-write fees are not modelled, which can overstate allowances. Models also split the same text into different numbers of tokens; this is not corrected.",
          "多數廠商不公布額度，所以很多數字是推估，廠商也可能不經通知就調整。除了 Claude，另收的快取寫入費沒有計入，額度可能高估。各模型切分 token 的方式不同，這裡沒有校正。",
        )}
      </p>
      <p className="method-meta">
        1 USD = {c.usdPerCny} CNY（{c.exchangeRate.date}，
        <a href={c.exchangeRate.source} target="_blank" rel="noreferrer">
          {zh ? c.exchangeRate.labelZh : c.exchangeRate.labelEn}
        </a>
        ） ·{" "}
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
