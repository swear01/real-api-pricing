# Sources and third-party notices

The project's original software is licensed under [MIT](LICENSE). This does not relicense third-party material, quotations, or source datasets. Their applicable terms and attribution continue to apply.

## Awesome Coding Plan

- Work: [awesome-coding-plan](https://github.com/mahonzhan/awesome-coding-plan)
- Creator identification requested by the upstream license: mahonzhan@gmail.com
- License notice: Licensed under the Creative Commons Attribution 4.0 International License.
- [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) · [upstream LICENCE](https://github.com/mahonzhan/awesome-coding-plan/blob/main/LICENCE)
- Used for: historical ChatGPT Plus / Codex Sol and Claude Pro / Opus 4.8 usage measurements. See `data/research/quotas-web-2026-09.json` and `scripts/build_adopted.py`.
- Changes: selected measurements are mapped to this project's served-model identities, normalized to four-week months, combined with separate quota evidence, and transformed into real unit prices and charts. Derived plan estimates and adoption decisions are this project's work, not upstream endorsements. Other upstream figures were not necessarily adopted.

## 《财经》 / Caijing

- Article: 《Token经济，中国账本｜〈财经〉封面》
- Authors and date recorded in the project's evidence: 吴俊宇、周源; 2026-08-17.
- [Archived source URL on NetEase](https://www.163.com/dy/article/L4ILFQL60519DDOA.html)
- Used for: comparison of saturated subscription usage, corroboration of the ChatGPT/Codex estimate, and the Alibaba flagship-model cost estimate. The Alibaba plan tier is an assumption documented in the adoption script, not a confirmed claim of the article.
- Reference record: `data/research/caijing-2026-08.json`. Its historical statements may differ from current adoption decisions.
- No open-content license has been verified. Article text, illustrations and other protected material are not covered by this project's MIT license. Attribution does not itself grant republication permission. The article URL could not be retrieved during the 2026-09-06 license check; its bibliographic details above come from the existing evidence record.

## ModelDial

- Site: [ModelDial · AI Subscription Limits Compared](https://modeldial.com/en/subscriptions) (collected 2026-12-18; Claude 5.6 rows read 2026-12-23). Raw table, per-row source notes and conversion rules: `data/research/modeldial-subscriptions-2026-12-18.json`.
- License status: ModelDial's [data license page](https://modeldial.com/en/data-license) puts only Public Radar benchmark snapshots under CC BY 4.0 (attribution: modeldial.com/leaderboard/coding + batch ID); "structured subscription quota feeds" are listed under its commercial tier. The allowance figures used here were read from the public page, used with the maintainer's approval (2026-12-18), and attributed to ModelDial. **Before republishing them more widely, confirm reuse terms with ModelDial.**
- Used for: ChatGPT Plus / Pro 100 / Pro 200 / Pro 500 × GPT-6.2, ChatGPT Plus × GPT-6.3 Astra (the Pro tiers moved to user reports in openai/codex issues on 2026-12-28), Claude Max/Ultra × Fable 5.2, Claude Pro/Max/Ultra × Opus 5.6 and Sonnet 5.6 (observations only), MiniMax M4 Token Plan, Gemini Carbon/Neon tier ratios, GLM-5.4/5.3 tier ratios (see DECISIONS.md 2026-12-18).
- Changes: ModelDial averaged months (52/12 weeks) are rescaled to four-week months (× 12/13) and divided by this project's workload-blended prices; only ratios are borrowed where its workload differs. Rows we already measured at high/medium confidence are not overridden.
- Upstream caution: ModelDial cites wokey.ai, SemiAnalysis, linux.do, Reddit, codex-quota and this project's upstream issue tracker, so its figures are not always independent confirmation of ours.

## Subscription allowance source registry (check these on every data refresh)

What matters most is **measured usable value** (meter % ↔ tokens / API-equivalent $). Since 2026-12-19 all usable observations (ours and third-party) are combined by `scripts/allowance_consensus.py` (4-week-month USD; weights for method, sample size, recency, workload match, model purity and source verification; one vote per independent source; robust log-space weighted mean; confidence from source count and spread). Observations live in `data/research/allowance-observations-*.json`. Tier A and B values and samples taken with tier C tools all feed the algorithm at different weights; sources downstream of this project get weight 0. Last checked 2026-12-24. Reuse terms differ: numbers are cited with attribution, never bulk-copied unless a license allows it.

**A. Measured allowance (primary evidence)**
- [Wokey](https://wokey.ai/coding-plan-comparison) ([Claude](https://wokey.ai/claude-usage-limits), [Codex](https://wokey.ai/codex-usage-limits), [Antigravity](https://wokey.ai/antigravity-limits)): gateway accounts, $ API value per meter step ≥10pp, ≥5 accounts per plan, median of medians, re-measured weekly (Mondays), Claude valued at ~92% cache. No API/license stated. Strongest source for Claude / Codex.
- [ModelDial](https://modeldial.com/en/subscriptions): 72 plans incl. Chinese and IDE plans, confidence-tagged mix of measurements and projections; changelog of metering changes. License caveat above.
- [quota-index](https://github.com/techwithtk/quota-index) (MIT): crowd-sourced tokens per 1% meter, JSON API `https://quota-index.virginai-shop.workers.dev/api/index?window=weekly` (or `5h`); medians of all / non-cache-read / output tokens with n and model mix. Only 1 contributor as of 2026-12-18; watch and contribute.
- [SemiAnalysis](https://newsletter.semianalysis.com/p/anthropic-subscriptions-offer-5x): occasional controlled meter-tracking studies (Claude vs OpenAI plan API value). Paywalled in part; cite only.
- [openai/codex issues](https://github.com/openai/codex/issues): users who log tokens against the weekly meter (for example #67942 and #70780, the source of the ChatGPT Pro × GPT-6.3 Astra rows). Single accounts, no cadence; use only reports that give plan, model, tokens and meter change, and re-read them for corrections by the author. Public GitHub comments; cite the issue.
- [phuryn/experiments subscription-multipliers](https://github.com/phuryn/experiments/tree/main/subscription-multipliers): single-account runs that log the weekly meter and every model call (SuperGrok, Claude, Codex, Muse Code), with raw CSVs and the analysis script. Only public Muse Code measurement found. No license stated; cite only.
- [ArkNill claude-code-hidden-problem-analysis](https://github.com/ArkNill/claude-code-hidden-problem-analysis) (DATASET.md): Max 20x cache-read per 1% from proxy and JSONL logs; older (to 2026-04), useful for meter formulas.
- [InventiveHQ Codex usage tracker](https://inventivehq.com/blog/codex-subscription-usage-measured): $ per 1% from local Codex session files (page not fetched by us; verify manually).
- Chinese community (single-user, low confidence, sanity checks for GLM / Kimi / MiniMax): linux.do GLM Coding Plan threads; Zhihu「实测 Kimi Code 套餐额度」(probe-request regression of quota % on input / output / cache tokens); CSDN「Coding/Token Plan 额度估算汇总对比」series.
- Single-account write-ups (evidence of limit changes, not adoptable values): danubelabs.net "Claude Max Weekly Limit: Usage Fell by Half" (2026-10); dev.to "Claude Max $100 vs $200 measured" (tier ratios).

**B. Official-quota aggregators and estimates (cross-reference only)**
- [vibeplan.cc](https://vibeplan.cc) (MIT, `data/latest.json`): best machine-readable official quotas and credit formulas; weekly × 4.33, 95% cache workload; not measured.
- [whichmodelhq plan multiples](https://whichmodelhq.com/guides/plan-multiples-compared): medians of API value/week, "partially verified", likely downstream of Wokey.
- [codingplan.org](https://codingplan.org/leaderboard), [codingplan.fyi](https://codingplan.fyi/articles/plan_comparisons/latest), [standardthinking.ai](https://standardthinking.ai) (official credit formulas, e.g. Z.ai GLM), [llmperks](https://llmperks.com/subscriptions), rankllms.com/coding-plans, guidest.com, morphllm.com/coding-plan, scriptbyai.
- **Downstream of this project — never count as independent confirmation**: [BenchLeader](https://benchleader.com/coding-plans) (republishes Real API Pricing data under MIT); [AI Plan Diff](https://aiplandiff.com/methodology) (its Claude and Gemini rows match our values and sample windows exactly; ChatGPT rows are extrapolations); ModelDial partly (Claude Opus/Sonnet rows are SemiAnalysis figures; Google rows cite our upstream issue tracker).
- Other measured-value relays: tokenusage.dev (Gemini Ultra), FinOps LLM (Codex / Claude session logs, Sep–Oct 2026), Google AI forum measurers — usually reached via whichmodelhq; treat as unverified until read at source.

**C. Measurement tools (for our own samples)**
- ccusage, CC Switch, [agent-quota-tracker](https://github.com/JeanLescutMuller/agent-quota-tracker) (MIT; meter % ↔ tokens/$ for Claude Code and Codex), AI-usage-tracker, sipcode, codexwatch.

**D. Credit plans (`data/credit-plans.json`)**
- Synthetic publishes both the credit pool and the rate per token. WorkBuddy publishes only the pool, and Volcengine Ark publishes neither; their rates come from accounts measured by [codingplan.fyi](https://codingplan.fyi/) and [wokey.ai](https://wokey.ai/volcengine-coding-plan-limits). Pages, dates and the plans left out: `data/research/credit-plans-2026-12-25.json`.

## Lobe Icons / Simple Icons

- [lobehub/lobe-icons](https://github.com/lobehub/lobe-icons), MIT, Copyright (c) 2023 LobeHub. Used for most provider SVG marks in `web/src/assets/provider-logos/`.
- [Simple Icons](https://github.com/simple-icons/simple-icons), CC0. Used for the Xiaomi mark.
- Command Code uses the official commandcode.ai/brand symbol (dark plate + rounded frame + ⌘).
- StepFun five-square mark follows the icon in [stepfun.com](https://www.stepfun.com/assets/logo-B0FsyLQP.svg); the lime–cyan gradient follows the current public avatar.
- Alibaba uses the official Qwen blue mark cut from the chat.qwen.ai lockup; MiniMax uses the official Brand VI (2026-09-14) vector with the gradient rebuilt as #E21680 → #FF633A; OpenCode is cut from the opencode.ai/brand ornate logo in light and dark variants; Zhipu uses the official z.ai mark; SpaceXAI (formerly xAI, rebranded July 2026) uses the official SpaceXAI symbol (squared variant).
- Kimi uses the official Kimi Logomark tile from the Kimi brand kit (Light variant for light theme, Dark variant for dark theme); Devin uses the official Devin mark from the Devin design system (dark-ink and white variants).
- OpenDesign uses the official logo mark from the OpenDesign Cloud console (`open-design.ai/cloud/assets/logo-mark-nav-*.svg`), recoloured to the near-black ink the other mono marks use.
- Factory uses the official favicon tile from [factory.ai](https://factory.ai/favicon.svg); Cursor uses the official cursor-brand-assets Avatars/Square 2D tiles (dark tile for light theme, light tile for dark theme); Ollama uses the official apple-touch-icon tile from ollama.com for dark theme.
- Brand logos remain trademarks of their owners and are used only to identify the corresponding model developer.

## Leaderboards and other evidence

- [Code Arena](https://arena.ai/leaderboard/code) and [Agent Arena](https://arena.ai/leaderboard/agent): separate score snapshots sourced from the official CC BY 4.0 Hugging Face dataset `lmarena-ai/leaderboard-dataset` (`scores-code-arena-round6-2026-12-24.json`, snapshot 2026-12-21; `scores-agent-arena-round6-2026-12-24.json`, snapshot 2026-12-22). Agent Arena switched from Net Improvement % to Agent Arena Index on 2026-11-18.
- [Artificial Analysis Intelligence Index](https://artificialanalysis.ai/leaderboards/models) (v5.1), [AA-Omniscience v1.1](https://artificialanalysis.ai/evaluations/omniscience) (Net Score, -100 to 100), and [Coding Agent Index](https://artificialanalysis.ai/agents/coding-agents) (v2.1): separate score snapshots archived in the newest `data/research/scores-aa-weekly-*.json`. Since 2026-12-26 the first two come from the full model lists behind the evaluation pages (`/api/evaluations/<slug>/models`), which include every reasoning effort, the cost per task, and older models that the leaderboard page no longer shows.
- Terminal-Bench 4.1 merges three runs of the same 66 tasks (`scripts/merge_boards.py`); every source row is archived separately:
  - [tbench.ai](https://www.tbench.ai/leaderboard), the official leaderboard hosted by Stanford / Harbor / the Laude Institute, with 95% intervals and run costs: `data/research/scores-terminal-bench41-round3-2026-12-24.json` (snapshot 2026-12-21).
  - [Artificial Analysis](https://artificialanalysis.ai/evaluations/terminalbench-4-1), on its own harness: `boardId=aa_terminal_bench_4` in the newest `data/research/scores-aa-weekly-*.json`.
  - [Vals AI](https://www.vals.ai/benchmarks/terminal-bench-4-1), on mini-SWE-agent, one reasoning effort per model: the newest `data/research/scores-vals-terminal-bench41-weekly-*.json`.
- [Vibe Code Bench](https://www.vals.ai/benchmarks/vibe-code-bench) (v1.1.1) by Vals AI: accuracy on building web apps from scratch with the OpenHands harness; scores, standard errors, cost per task and token totals are retained. See the newest `data/research/scores-vibe-code-bench-weekly-*.json`. Other reasoning efforts of ten models are estimates (`scripts/estimate_efforts.py`) scaled from its [reasoning-effort study](https://www.vals.ai/research/reasoning-effort): `data/research/vals-effort-study-vibe-code-bench-2026-12-27.json`. Vals AI publishes no reuse terms (© Vals AI, all rights reserved); the figures are credited and linked.
- Retired board — [FrontierCS 2](https://frontier-cs.org/): removed from charts and site on 2026-12-26 because it covers the fewest models and states no reasoning effort; archives kept (`data/research/scores-frontier-cs2-round3-2026-12-24.json`).
- Retired board — [DeepSWE v1.1](https://deepswe.datacurve.ai/) (removed from charts and site on 2026-12-14; archives kept): 113 tasks, Pass@1 %; official rows run on the mini-swe-agent harness; snapshot 2026-09-22 (verified unchanged 2026-12-03). Additional vendor self-reported supplement rows are marked self-reported. Files: `data/research/scores-deepswe-1.1-2026-10-13.json`, `scores-deepswe-selfreport-carry-2026-10-30.json`.
- Retired board — OpenDesign Arena: removed from active charts and site on 2026-12-03; historical snapshots (`data/research/scores-open-design-round1-2026-09-09.json`, `scores-open-design-round2-2026-10-01.json`) remain archived for traceability. OpenDesign Go remains an active subscription channel.
- Official pricing and quota documents, community reports and aggregate local usage measurements: individual sources and adoption rationale are recorded in the data and adoption script.

See [PUBLICATION.md](PUBLICATION.md) for the redaction scope.
