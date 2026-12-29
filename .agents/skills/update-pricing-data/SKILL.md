---
name: update-pricing-data
description: End-to-end workflow for updating AI model pricing, subscription token quotas, retired model filters, i18n translations, and deploying to GitHub Pages in this repository. Use when adding new models or subscription tiers, updating quota measurements, syncing upstream Fei-Craft/real-api-pricing, or verifying and deploying dataset changes.
---

# Update Pricing Data

Follow this workflow whenever modifying adopted pricing or subscription quota data in this fork.

## Core Rule: Never Hand-Edit Generated Files

- **Edit source**: `scripts/build_adopted.py`, `data/i18n/adopted.en.json`, and `web/src/`
- **Never commit generated outputs** (`.github/workflows/deploy-pages.yml` rebuilds them in CI, keeping the fork clean for upstream sync):
  - `data/adopted.csv`
  - `derived/`
  - `web/public/data/`, `web/dist/`

## Step-by-Step SOP

### 1. Check Conventions & Model Scores
- Read `CONVENTIONS.md` and `data/conventions.json` for workload mixes (`standardTokenMix` 97%, `geminiTokenMix` 94%, `anthropicTokenMix` 97% with 5m cache write) and `monthWeeks = 4`.
- Add a new `served_model` to `config/open-weights.json`: the page of its weights, or null.
- Verify the target `served_model` exists in `scripts/compute.py` (`DISPLAY`) and `data/research/scores-*.json` so it appears on Pareto charts.

### 1b. Check External Allowance Sources
- Before editing quotas, walk the **source registry in `SOURCES.md`** ("Subscription allowance source registry"). Prioritise tier A (measured usable value: Wokey, ModelDial, quota-index API, SemiAnalysis), then use tier B only to spot official quota/price changes.
- Convert before comparing: ModelDial / vibeplan months are 52/12 or 4.33 weeks → × `4/(52/12)` for our 4-week month; re-divide API-equivalent $ by our workload-blended price (standard 97%, Gemini 94%, Anthropic with 5m cache write).
- Combine, don't pick: add every new third-party value as an observation in a copy of the newest `data/research/allowance-observations-<date>.json` under today's date (the build uses the newest file; fields: value, unit, date, method, n, cacheShare, purity, verified, group, url, note). `build_adopted.py` adds our current value as the `own` observation and `scripts/allowance_consensus.py` writes the weighted consensus, confidence and note back into the row (pass 1 before `DERIVED`, pass 2 after). Set `asOf` to the date in the file name. Run `python3 scripts/checks/verify_allowance_consensus.py`, then log changed cells in `DECISIONS.md`.
- Use one `group` per independent measurer (relays such as whichmodelhq/ModelDial quoting SemiAnalysis go in the SemiAnalysis group); mark data copied from this project `downstream: true`, and samples predating a metering change with `excludedReason`.
- Sources downstream of this project (BenchLeader, AI Plan Diff, parts of ModelDial) never count as confirmation. Respect reuse terms: ModelDial subscription feeds are commercial-tier, only its Radar data is CC BY 4.0.
- When you find a new source, add it to the registry with its method, update cadence, access (API/JSON) and license.

### 1c. Remove Models That Are Gone
On every refresh, compare each plan's models on the site with the vendor's current list, and add what is gone to `data/removed-plan-models.json` (plans, models, date checked, source, reason). Do this without asking; the rule and its exceptions are in `CONVENTIONS.md` §4. The weekly gate accepts these removals unless a subscription plan ends up with no models, or more than 40 rows go at once.

| Plans | Current model list |
| --- | --- |
| Cursor (legacy), X | https://docs.grok.com/build/agents-window/models-and-pricing.md (also read "Older models") |
| ChatGPT | https://help.openai.com/en/articles/9624314-model-release-notes and https://learn.chatgpt.com/docs/pricing |
| Factory Droid | https://docs.factory.com/models.md |
| OpenCode Go | https://opencode.ai/inference/go/v1/models (`canonical_id` is the version served) |
| Command Code GOAT | https://commandcode.ai/docs/plans/goat |
| Ollama | https://ollama.com/pricing |
| Synthetic | https://synthetic.new/pricing/models |
| OpenDesign | https://open-design.ai/model-credits/ |
| Alibaba Token Plan | https://platform.qianwenai.com/docs/token-plan/personal/token-plan-personal-overview |
| WorkBuddy | https://www.workbuddy.cn/docs/workbuddy/From-Beginner-to-Expert-Guide/Function-Description/Model |
| Volcengine | https://docs.volcengine.com/docs/ark/coding-plan-personal-plan-overview?lang=zh |
| MiniMax M Plan | https://platform.minimaxi.com/docs/m-plan/intro.md |
| Kimi | https://www.kimi.com/code/docs/kimi-code/models.html |
| GLM | https://docs.bigmodel.cn/cn/coding-plan/overview.md |
| Google | https://antigravity.google/docs/models |
| DeepSeek API | https://api-docs.deepseek.com/quick_start/pricing/ |

Devin's public table is dated 2026-11-09, so a model missing from it is not proof.

### 2. Edit `scripts/build_adopted.py`
- **Direct measurements / USD pools**: Add to `SUBS` with `(plan_id, plan_name, price, currency, served_model, monthly_yi, confidence, source, decision_note)`.
- **Derived models on same plan**: Add to `DERIVED` with `(plan_id, anchor_model, new_model, ratio, confidence, note, is_main)`.
- **Dates**: Add `DATA_DATES[(plan_id, served_model)]` (format `YYYY-MM-DD` or `YYYY-MM-DD~YYYY-MM-DD`, kind `"sample"` / `"official"` / `"derived"`) or `DATA_DATE_INHERIT`.
- **Workload classification**: Ensure `workload_of(pid, billing, model)` returns `"anthropic"` for Claude models, `"gemini"` for Gemini subscriptions, `"standard"` for 97%-cache USD/credit pools, or `"measured"` for raw totals without breakdown.
- **Retiring old models everywhere**: Add superseded model IDs to `RETIRED_MODELS` near the end of `main()` so internal `DERIVED` anchor chains remain intact while `adopted.csv` stays clean.

### 3. Rebuild Dataset & Sync i18n
```sh
python3 scripts/build_adopted.py
python3 scripts/compute.py
python3 scripts/checks/verify_i18n.py --sync
```
- If `verify_i18n.py --sync` reports empty `"en"` entries in `data/i18n/adopted.en.json`, translate them (matching numbers exactly between `zh` and `en`), then re-run:
```sh
python3 scripts/checks/verify_i18n.py
```

### 4. Verify Website Snapshot, Tests & Build
```sh
node scripts/lib/build-site-data.mjs
npm --prefix web test
npm --prefix web run build -- --base=/real-api-pricing/
```
- Note: If you removed or retired a model referenced by `web/src/domain.test.ts`, update or guard (`t.skip`) that test case.

### 5. Clean Generated Files & Deploy
```sh
git checkout -- data/adopted.csv derived/
git add scripts/build_adopted.py data/removed-plan-models.json data/i18n/adopted.en.json
git commit -m "Data: <concise summary>"
git push origin main
```
- `.github/workflows/deploy-pages.yml` automatically runs `build_adopted.py`, `compute.py`, `build-site-data.mjs`, `vite build --base=/real-api-pricing/`, and deploys `web/dist` to GitHub Pages.

### 6. Syncing Upstream Updates
```sh
git fetch upstream
git rebase upstream/main
# Resolve any conflicts in scripts/build_adopted.py, then re-run Steps 3–5.
```

## Fork Preferences (`swear01/real-api-pricing`)

Keep these fork-specific rules intact when syncing upstream or adding new data:
- **Dataset scope**:
  - Exclude retired/old-generation models via `RETIRED_MODELS` in `scripts/build_adopted.py`.
  - Exclude `$0` / unmetered rows (`UNMETERED = []`).
  - Exclude `ultrafast`, `highspeed`, and `ultraspeed` variants (`kimi-k3.1-pro-highspeed`, `deepseek-v4.1-flash-ultrafast`, `mimo-v2.6-pro-ultraspeed`).
  - Exclude Enterprise/Team plans when expanding tiers; focus on individual Pro / Max / Ultra plans and latest models.
- **Website UI (`web/`)**:
  - Repo & Star links point to `swear01/real-api-pricing` (header and footer in `web/src/App.tsx`).
  - Data fetches and download links use Vite `BASE_URL` (`%BASE_URL%` / `import.meta.env.BASE_URL`) for `/real-api-pricing/`.
  - Keep "My providers" custom-provider UI and the chart-footer unscored-points list removed.
  - Every reasoning effort shows by default. The filter offers Low to Max; every other level is under "Other" (`effortGroup` in `web/src/domain.ts`).
  - The cache hit rate is a plain slider inside the "Filter & display" panel, without presets.
