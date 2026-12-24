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
        "Enter a public http:// or https:// pricing page URL without login credentials.",
        "請輸入公開的 http:// 或 https:// 定價頁網址，勿含登入憑證。",
      ));
      return;
    }
    setPrompt(next);
    setBusy(true);
    const copied = await copyText(next);
    if (current !== request.current) return;
    setBusy(false);
    setNotice(copied
      ? t("Prompt copied. Paste it into an agent with web browsing, then review and import its JSON.", "已複製提示詞。貼給能瀏覽網頁的 Agent，核對後匯入 JSON。")
      : t("Clipboard unavailable. Select the prompt below and copy manually.", "無法存取剪貼簿，請選取下方提示詞手動複製。"));
    if (!copied) {
      textArea.current?.focus();
      textArea.current?.select();
    }
  };
  return (
    <details className="pricing-prompt">
      <summary>{t("Get prices with a prompt", "用提示詞查價")}</summary>
      <div className="providers-form">
        <p className="panel-description">
          {t(
            "For New API / Sub2API sites. This only copies a prompt for another agent; this site never fetches the URL. /pricing is an example path, not a standard API. Check prices before importing.",
            "適用於 New API / Sub2API 網站。此處僅複製給其他 Agent 的提示詞，本站不會存取該網址。/pricing 只是範例路徑，並非標準 API；匯入前請核對價格。",
          )}
        </p>
        <div className="form-fields">
          <label>
            <span>{t("Public pricing page URL", "公開定價頁網址")}</span>
            <input inputMode="url" value={url} placeholder="https://example.com/pricing"
              onChange={(e) => { reset(); setUrl(e.target.value); }} />
          </label>
          <label>
            <span>{t("Groups / models (optional)", "群組 / 模型（選填）")}</span>
            <input value={scope} placeholder={t("All public groups and models", "所有公開群組與模型")}
              onChange={(e) => { reset(); setScope(e.target.value); }} />
          </label>
        </div>
        <button onClick={() => void generate()} disabled={busy}>
          <Copy size={15} />{t("Copy pricing prompt", "複製查價提示詞")}
        </button>
        {error && <p className="form-error" role="alert">{error}</p>}
        {notice && <p className="form-notice" role="status">{notice}</p>}
        {prompt && <label className="pricing-prompt-output">
          <span>{t("Generated prompt (select to copy)", "產生的提示詞（選取後複製）")}</span>
          <textarea ref={textArea} readOnly value={prompt} rows={10} />
        </label>}
      </div>
    </details>
  );
}
