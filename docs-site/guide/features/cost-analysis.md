# Cost Analysis & Spend Control

Open **Costs** to compare estimated spending and token usage across plans. Check your provider’s bill for actual charges.

## Saved runs

On desktop, look under **Overview**. In [Web View](./web-companion.md#inspect-saved-runs), open **Costs**. Search by plan or driver to compare estimates, tokens and turns for each group of runs. The list shows 20 groups per page. Select a linked plan to open it. **Refresh runs** checks the saved counters again.

Choose **By plan** to combine drivers. **Most tokens** puts the largest input and output totals first. You can search for one driver and still see what the whole plan used. Switch back to **Plan and driver** to isolate one driver’s share.

For active plans with a counted checklist, the row shows completed tasks. The estimate per completed task divides all saved spend for the plan, including work in progress, by the number checked off. It appears once you complete a task. Dated archives stay separate.

The built-in launcher currently supports only the test driver. Costs excludes its runs, so a new installation can have an empty list. The [phone example](./web-companion.md#inspect-saved-runs) uses sample counters.

## Review spending early in a plan

In Web View, **Plans below 35% complete** shows up to five active plans with the highest estimated spend across all drivers. Tap a row to open the plan. The bar shows checklist progress. A low percentage can simply mean work just started.

This list requires a positive estimate and a counted checklist with at least one item. It excludes archived runs, even if a new plan reuses the same name. The ranking uses the whole project and stays the same when you filter **Saved runs**. Web View uses the plan summaries without downloading the issue list.

## Desktop analysis

![Cost Analysis view showing spend, cache efficiency, pricey stalled specs, and quick wins](../../public/screenshots/costs.webp)

## What questions it answers

Choose a question on desktop to narrow the results.

| Lens | Question answered |
|---|---|
| **Overview** | Total spend, total tokens, cache reuse, breakdown by source, and top findings across the project |
| **Pricey & stalled specs** | Which OpenSpec plans consumed significant budget and were abandoned, paused, or stalled |
| **Token-efficient quick wins** | Which completed issues shipped results with the fewest tokens |
| **Stuck & open burn** | Where budget is currently tied up in open or blocked work |

Click any spec or issue row to jump straight to its OpenSpec change or issue detail panel.

## Active Cost Control: Daily Spend Guardrails

Analysis tells you what happened; **Daily spend guardrails** help stop runaway spend while agents are running.

Inside **Gas City → Overview → Usage**, click **Set cap** to set a daily USD cap for a city and optionally switch on **Auto-suspend city when daily cap is reached**. Because Gas City itself has no built-in spending cap, BeadSpec+ tracks daily city spend while open, warns at 80%, shows a one-click **Suspend city** banner at 100%, and runs `gc suspend` automatically once per day when auto-suspend is enabled. See [Gas City Spend Guardrails](./gas-city.md#spend-guardrails).

## Where cost data comes from

Both clients use counters from BeadSpec+ runs saved for the selected project. Desktop can include two more sources in its totals. These sources stay separate from the **Saved runs** list.

1. **Gas City runs** (`gc costs`) — recorded automatically when Gas City is enabled for the project. A city reports the runs of all its projects. Only runs of issues in this project are counted here. **Today, whole city** is the one figure that covers the other projects too.
2. **Local coding-agent token logs** (optional, **off by default**) — when you switch on **Local logs: On** in the Costs view (or **Settings → Coding agents → Read local coding-agent token logs**), BeadSpec+ reads token counters and model names locally from:
   - `~/.claude/projects/**/*.jsonl` (Claude Code)
   - `~/.codex/sessions/**/*.jsonl` (Codex)
   - `~/.local/share/opencode/**/*.json*` (OpenCode)

::: info Privacy and pricing
- Local log reading is strictly read-only, runs locally with zero network calls or child processes, and **never reads, returns, or stores prompt text or secrets**.
- Prices come from a table inside BeadSpec+, taken from the public price pages of Anthropic, OpenAI and Google on 2026-12-26. Cache reads, cache writes and long prompts have their own prices. A model that is not in the table, and fast mode of Claude, count as unpriced instead of getting a guessed price.
- The sum is an estimate at list prices. Discounts, subscriptions and price changes are not known to BeadSpec+.
- A log belongs to a project when its folder is inside the project or one of its Git worktrees.
- The newest 200 logs of the project are counted. A refresh reads only what was added since the last one.
- Runs of the test driver in **Explore & Build** are not counted, because their usage is made up.
:::

## Related views

- [Progress](./views.md#progress) shows delivery pace and remaining work alongside spend.
- [Gas City Spend Guardrails](./gas-city.md#spend-guardrails) sets a daily spend cap and optional auto-suspend per city.
- [Privacy](../privacy.md) explains every local-only boundary.
