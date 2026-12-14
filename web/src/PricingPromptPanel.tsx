import { useRef, useState } from "react";
import { Copy } from "@phosphor-icons/react";
import type { Lang } from "./types";
import { buildPricingPrompt } from "./pricingPrompt";
import { copyText } from "./clipboard";

/** Local-only prompt builder; never contacts the supplied pricing page. */
export default function PricingPrompt({ knownModels, lang }: {
  knownModels: [string, string][];
  lang: Lang;
}) {
  const t = (en: string, zh: string) => lang === "zh" ? zh : en;
  const [url, setUrl] = useState("");
  const [scope, setScope] = useState("");
  const [prompt, setPrompt] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const textArea = useRef<HTMLTextAreaElement>(null);
  const request = useRef(0);
  const reset = () => {
    request.current += 1;
    setBusy(false);
    setPrompt("");
    setNotice("");
    setError("");
  };
  const generate = async () => {
    const current = ++request.current;
    setError("");
    setNotice("");
    let next: string;
    try {
      next = buildPricingPrompt({ url, scope, knownModels, lang });
    } catch {
      setPrompt("");
      setError(t(
        "Enter a public http:// or https:// pricing URL without login credentials.",
        "請填寫公開的 http:// 或 https:// 定價頁連結，不要包含登入憑據。",
      ));
      return;
    }
    setPrompt(next);
    setBusy(true);
    const copied = await copyText(next);
    if (current !== request.current) return;
    setBusy(false);
    setNotice(copied
      ? t("Prompt copied. Paste it into an agent with browsing, then review and import its JSON.", "已複製提示詞。貼上給能瀏覽網頁的智慧體，核對結果後匯入 JSON。")
      : t("Clipboard unavailable. Select the prompt below and copy it manually.", "剪貼簿不可用。請選中下方提示詞並手動複製。"));
    if (!copied) {
      textArea.current?.focus();
      textArea.current?.select();
    }
  };
  return (
    <details className="pricing-prompt">
      <summary>{t("Get prices with an AI prompt", "用提示詞查價")}</summary>
      <div className="providers-form">
        <p className="panel-description">
          {t(
            "For New API / Sub2API sites. This only copies instructions for another agent; this site does not fetch the URL. /pricing is an example page path, not a standard API. Check the prices before importing.",
            "適用於 New API / Sub2API 站點。這裡只生成給其他智慧體的提示詞，本站不會請求該連結。/pricing 只是示例頁面路徑，不是通用 API；匯入前請核對報價。",
          )}
        </p>
        <div className="form-fields">
          <label>
            <span>{t("Public pricing page URL", "公開定價頁連結")}</span>
            <input inputMode="url" value={url} placeholder="https://example.com/pricing"
              onChange={(e) => { reset(); setUrl(e.target.value); }} />
          </label>
          <label>
            <span>{t("Groups / models (optional)", "分組 / 模型範圍（可選）")}</span>
            <input value={scope} placeholder={t("All public groups and models", "所有公開分組和模型")}
              onChange={(e) => { reset(); setScope(e.target.value); }} />
          </label>
        </div>
        <button onClick={() => void generate()} disabled={busy}>
          <Copy size={15} />{t("Copy pricing prompt", "複製查價提示詞")}
        </button>
        {error && <p className="form-error" role="alert">{error}</p>}
        {notice && <p className="form-notice" role="status">{notice}</p>}
        {prompt && <label className="pricing-prompt-output">
          <span>{t("Generated prompt (select to copy)", "生成的提示詞（可選中複製）")}</span>
          <textarea ref={textArea} readOnly value={prompt} rows={10} />
        </label>}
      </div>
    </details>
  );
}
