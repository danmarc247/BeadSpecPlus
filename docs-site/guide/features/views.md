# Views

The collapsible left sidebar (grouped into **Work**, **Planning**, **Automation**, and **Code**) lists the views. It can collapse to a narrow icon rail on desktop, switches to a slide-over drawer on narrow desktop windows, and uses a bottom navigation bar on phones. Which views appear depends on the project and on the parts that are switched on in **Settings → Your view**.

The table lists desktop views. See [Web View access](./web-companion.md#what-it-shows) for the views and actions available with a reader or editor link. [See Progress on a phone](../../public/screenshots/mobile-progress.webp).

| View | What it shows | Appears |
|---|---|---|
| **Needs you** | Questions, decisions and stuck work that wait for a person. See [Needs you](./needs-you.md) | Always |
| **All** | Project issues, initially filtered to open and in progress. [Find a hidden issue](./task-list.md#find-a-hidden-issue) by ID | With Beads |
| **Focus** | Issues assigned to you | With Beads |
| **Ready** | Issues without open blockers | With Beads |
| **Board** | Issues as cards in columns | With Beads. Hidden at first for project managers |
| **Progress** | How far open plans and items are | With Beads or OpenSpec |
| **Costs** | Search saved usage by plan or driver. Web View highlights plans below 35% complete. Desktop also shows cache reuse and spend on stalled work. See [Cost Analysis](./cost-analysis.md) | With Beads or OpenSpec |
| **Health** | Checks, worker findings, formulas, sessions and reviews | With Beads |
| [**Activity**](#activity) | Workflow events and recently updated issues | Advanced views |
| **Code flows** | How the code runs, from a GitNexus index. See [GitNexus](./gitnexus.md#code-flows) | When **Git & PR / Code views** is on |
| **Memory** | Notes that agents saved with Ruflo. See [Ruflo Memory](./ruflo-memory.md) | When Ruflo is installed and switched on |
| **OpenSpec** | Changes and specs. See [OpenSpec Browser](./openspec-browser.md) | When OpenSpec is switched on |
| **Gas City** | Teams of coding agents and their work. See [Gas City](./gas-city.md) | When Gas City is switched on |
| Name of your tracker | Which bead belongs to which outside issue. See [Issue Trackers](./issue-trackers.md) | When **Settings → Task source → Issue tracker** is on |
| Past sessions | Search in earlier sessions of coding agents. See [Past Sessions](./past-sessions.md) | When **Settings → Coding agents → Search past sessions** is on |

In a project without Beads, the views OpenSpec, Gas City and Code flows appear only if the project has the data for them.

## Unified Work mode & Dolt sync indicator

- **Inline Work mode bar:** At the top of **All**, **Focus**, **Ready**, and **Board**, an inline mode bar lets you switch directly between all four work modes without leaving your current screen. In **Settings → Your view**, you can also turn on **Unified Work sidebar** to collapse those four sidebar items into a single **Work** entry.
- **Dolt sync indicator:** When a Beads project has a configured Dolt remote (and Advanced mode is enabled), a quiet **Dolt** pill in the top bar summarizes ahead/behind status and offers confirmed **Pull** and **Push** actions.

## Activity

Turn on advanced views and open **Activity**. Desktop starts with **Workflow events**. Search the feed or filter by source, event or time. It shows up to 1,000 events from the past seven days. Events from before live updates started may be missing.

![Desktop Activity with workflow events and the Recent issues button](../../public/screenshots/activity-feed.webp)

In a Beads project, choose **Recent issues** to see one row per issue, ordered by the last update. Search by title or ID and filter by status, type or date. Choose [**History**](./web-companion.md#preview-issue-history) beside a row to compare edits without leaving the list. Choose **Workflow events** to return to the feed. [Web View](./web-companion.md#find-recent-issues) opens the issue list directly.

![Desktop Recent issues with search, filters and page controls](../../public/screenshots/recent-issues.webp)

## Search and filters

Progress, Needs you, Activity, Memory, Code flows, OpenSpec, the tracker and the lists in Health have the same bar above their list:

- **Search** finds rows that contain every word, in any order. Upper case and accents make no difference. `Escape` clears it.
- **Filters** show how many rows each value has. The arrow keys move between the values, and `Space` selects one.
- The bar shows how many rows match. Each active filter can be removed on its own, or all of them with **Clear all**.
- **Sort** sets the order. **Clear all** does not change it.

The choices are saved for each project and view.

## All

Shows every issue in the project. The filter bar narrows the list by status, assignee, issue type, priority, due date, label or text. [Save a search](./task-list.md#save-an-issue-search) to reuse its filters in any of the four work modes.

In All, Focus and Ready, [sort the list](./task-list.md#sort-issues) by **Title**, **Updated**, **Status** or **Priority**. Choose **Updated** to start with recent changes.

Above 100 rows, [jump by row number](./task-list.md#jump-to-a-row) or choose **First** or **Last**.

## Focus

Shows the issues assigned to you. The name is set in **Settings → Your view → Your name**.

## Ready

Shows the issues that can be started because no open issue blocks them. A note at an issue says what unblocked it and how many issues it unblocks.

## Board

Choose **Columns** to group cards by status, assignee, priority or plan. The Board remembers the grouping and folded columns. Search and filters work as in the [Task List](./task-list.md).

![Desktop Board with issues grouped by status](../../public/screenshots/board.webp)

In the 0.7 preview, **Find column** appears above Boards with more than eight columns. Search by column name or plan identifier, then choose a result to scroll there. Selecting a folded column opens it. The numbers count issues, including steps in collapsed workflows.

![Finding two plans by searching for arrival in a wide Web View](../../public/screenshots/board-finder.webp)

On a phone, choose **Filters → Columns** to change how cards are grouped. Tap a column name to see its cards and **…** to act on one card. For [larger Boards](./web-companion.md#find-a-board-column), tap the name between the arrows to search. In the [0.7 Web View preview](./web-companion.md#use-the-board-on-a-phone), a reader can open an issue or [copy its ID or BeadSpec+ reference](./web-companion.md#copy-an-issue-reference). An editor can move one card at a time by status, assignee or priority in approved projects. Plan moves, deferral dates and undo require desktop access.

On desktop or in Web View, choose the selected count to [review checked issues](./task-list.md#review-a-selection). In Web View, check cards to [copy their IDs or references](./web-companion.md#copy-checked-issues). The **…** menu acts on one card even with several checked.

On desktop, drag a card to another column, press `Shift` with `←` or `→`, or use the menu of the card. If several cards are selected, they move together after a preview. Every move can be undone.

- **Closed** closes the issue. If something is in the way, such as an open blocker, a dialog names it, as in the list.
- **Deferred** asks until when.
- **Hooked** and **Pinned** are set by Beads and its agents, so cards cannot be moved there.
- By plan, a move replaces the label `openspec:<plan>` of the issue. The label `openspec:paused` stays.

With columns by status, the board shows closed issues too, unless a status filter is set. With other columns it uses the same status filter as the list.

The tab is hidden at first in the view for project managers: agents move the cards every few minutes, and **Progress** answers most questions sooner. **Settings → Your view** shows it, and the command palette always opens it.

## Progress

Shows how much of each plan is done, what is worked on now, what is stuck and what can start next. A plan is an OpenSpec change or a group of issues.

The active plans, full list and closed plans each show 14 rows per page. **Next** and **Previous** change only that list. Search or filter to narrow the full list. **Print** includes all pages and returns you to the page you were reading. See [Progress in Web View](./web-companion.md#compare-progress).

**Since your last visit** says how many items others finished, started and added while you were away, and how long ago you were last here. **Show items** lists them, and **Code changes** next to a finished issue opens its commits and pull requests. A visit ends when BeadSpec+ was not used for 30 minutes. The line is missing during your first visit.

**Period:** 1 hour, 6 hours, 24 hours, 7 days or 30 days, always ending now. It sets what counts as finished, added and closed. The chart shows the period and the one before it.

**Pace:** finished items per active hour, and the median time from start to close. An active hour is an hour by the clock in which at least one item was finished. The time from start to close needs items that were set to in progress before they were closed.

**Estimate:** the work left as a range of active hours, such as "About 5 to 9 active hours of work left". It uses the last 7 days and needs at least 10 finished items in 4 active hours. If there is no estimate, the view gives the reason.

**Overdue or due in the next 7 days** lists open issues and groups by their due date, the longest overdue first. It appears only when there are such issues, and is also in the status report. Postponed work is left out.

Work in progress is marked when it has had no recorded change for 4 hours. **How this is counted** has all the rules. **Copy status report** and **Print** use the chosen period.

**Filters:** the search, the state and the area limit the plans, and with them the figures and the report. See [Search and filters](#search-and-filters).

## Health

See [Health & Formulas](./health-and-formulas.md) for details.

- **Checks** runs `bd` diagnostics on the project and says what they found: the Beads setup, incomplete descriptions, forgotten issues, and issues that look finished but are still open. The checks run when the tab is opened, and again with **Check again**.
- **Worker findings** lists issues that background workers filed.
- **Formulas** lists the `bd` workflow formulas of the project. **Start** asks for the values of a formula, shows the issues it would create, and creates them.
- **Sessions** and **Reviews** show what coding agents saved about their runs, and the reviews they wrote.
