import { createRequire } from "node:module";
const { Converter } = createRequire(import.meta.url)("opencc-js");
// Characters only: the converter's own Taiwan phrases also rewrite plan names
// (高级版 -> 高階版) and plain words (发布 -> 釋出).
const convert = Converter({ from: "cn", to: "tw" });
const WORDS = [
  ["緩存", "快取"], ["默認", "預設"], ["項目", "專案"], ["用戶", "使用者"], ["信號", "訊號"], ["信息", "資訊"],
  ["社區", "社群"], ["數據", "資料"], ["登錄", "登入"], ["導入", "匯入"], ["匯入價", "導入價"], ["導出", "匯出"], ["字段", "欄位"],
  ["變量", "變數"], ["網關", "閘道"], ["全局", "全域"], ["分辨率", "解析度"], ["創建", "建立"],
  ["調用", "呼叫"], ["實時", "即時"], ["軟件", "軟體"], ["賬", "帳"], ["臺", "台"],
  ["系數", "係數"], ["」系 ", "」係 "], ["舍入", "捨入"], ["復現", "重現"], ["不合並", "不合併"], ["並點", "併點"],
];
/** Evidence is recorded in simplified characters; the site's Chinese is traditional. */
export const toTraditionalText = (text) =>
  WORDS.reduce((s, [from, to]) => s.replaceAll(from, to), convert(text))
    .replace(/(?<![演換結計估])算法/g, "演算法")
    .replace(/周(?![圍邊知全到詳年])/g, "週");

/** Convert the notes that the Chinese page shows; names, ids and quoted data stay as they are. */
export function localizeNotes(data) {
  const rate = data.conventions.exchangeRate;
  rate.labelZh = toTraditionalText(rate.labelZh);
  for (const p of data.points)
    for (const k of ["source", "decision_note", "note", "data_date_from"]) if (p[k]) p[k] = toTraditionalText(p[k]);
  for (const c of data.configurations) if (c.record_note_zh) c.record_note_zh = toTraditionalText(c.record_note_zh);
}
