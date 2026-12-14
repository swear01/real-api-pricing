import { Component, type ErrorInfo, type ReactNode } from "react";
import { ChartScatter } from "@phosphor-icons/react";

const REPO = "https://github.com/swear01/real-api-pricing";

function isChinese(): boolean {
  try {
    if (localStorage.getItem("pricing-language") === "zh") return true;
  } catch {
    // Language preference is optional.
  }
  return /[#&]lang=zh/.test(location.hash);
}

export default class ErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Application rendering failed:", error, info);
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    const zh = isChinese();

    return (
      <main className="boot" role="alert">
        <ChartScatter size={32} />
        <h1>{zh ? "頁面出錯了" : "Something went wrong"}</h1>
        <p>
          {zh
            ? "頁面渲染出錯，重新載入通常即可恢復。"
            : "The page hit an error and stopped rendering. Reloading usually fixes it."}
        </p>
        <div className="boot-actions">
          <button className="primary" onClick={() => location.reload()}>
            {zh ? "重試" : "Try again"}
          </button>
          <a href={REPO}>{zh ? "開啟源資料" : "Open the source data"}</a>
        </div>
      </main>
    );
  }
}
