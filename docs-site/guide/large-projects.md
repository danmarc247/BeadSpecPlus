# Large Projects

BeadSpec+ handles repositories with thousands of Beads issues and hundreds of OpenSpec changes. This page documents what is loaded into memory, which lists are virtualized, the enforced limits, how to tune Live Mode and optional features, and how to compact a large Beads database safely.

## Issue list navigation

The issue list renders the rows in view and a small buffer on either side. Above 100 rows, [jump to a row](./features/task-list.md#jump-to-a-row) without scrolling through the intervening issues. The range counts only rows in the viewport. Web View still downloads all matching issues when it loads the list. Jumping uses that copy and sends no extra request.

## Archived plans

In [OpenSpec → Clean up](./features/openspec-browser.md#cleaning-up-finished-plans), desktop and Web View search the loaded archive names before displaying up to 20 results. Searching and changing pages do not request plan documents or issues. In Web View, **Load issues for review** fetches the project’s issues separately.

The flagged issue review filters the loaded issues locally and shows 20 matches per page. The first search builds an index of IDs, titles, assignees and plan labels. Later searches reuse it until the reviewed rows change. Desktop renders kept issues only when you expand **Still needed**.

## Dependency lists

The [dependency list](./features/dependency-graph.md#the-list) renders only nearby rows when more than 100 match. Search and filters run on loaded summaries. Expanding a branch can fetch more summaries. Web View requests up to 512 IDs at a time and checks that every response belongs to the same project revision.

## Recent issues

When you open [Activity](./features/web-companion.md#find-recent-issues) in Web View, the host scans the registered project’s issue snapshot and keeps the 1,000 most recently updated issues. It skips deleted records, system records and entries without a usable update time. The browser receives only the ID, title, status, type, priority and update time. Search, filters and paging work locally. Choose [**History**](./features/web-companion.md#preview-issue-history) to fetch one issue’s entire available history. The browser searches all entries and displays 20 at a time. Choosing the issue title can request the complete issue list.

Desktop uses its existing issue cache for **Recent issues**. The separate workflow feed stays on desktop.

## Progress on large projects

[Review selection](./features/task-list.md#review-a-selection) searches checked issues already loaded for the current project. It displays eight rows at a time, even if you selected thousands.

[Progress](./features/web-companion.md#compare-progress) requests a project overview. The host still reads issue data to calculate it. Opening Progress directly in Web View skips a separate download of every issue. Choose **Show issue counts** on wide screens or expand [Issue counts](./features/web-companion.md#check-project-issue-counts) in the phone project picker to request that list.

The overview includes every plan. Each plan list renders 14 rows at a time and pages locally. Printing temporarily renders all pages, so it can take longer on large projects.

## Saved searches

[Saved views](./features/task-list.md#save-an-issue-search) shows eight names per page. **Find saved views** searches the complete local collection. Paging and searching names do not request the issue list.

## Saved run costs

Opening [Costs](./features/web-companion.md#inspect-saved-runs) directly in Web View skips the full issue list. The browser receives the project’s saved counters and uses OpenSpec summaries to link active plans. It groups the counters locally and renders up to 20 groups per page. Switching to **By plan**, sorting by tokens and searching reuse the same counters and checklist summaries. Paging limits the rows on screen, while the initial transfer still includes all saved counters.

## Selecting a plan for a new issue

The [new issue form](./features/task-list.md#new-issue) reuses loaded change summaries when available. Otherwise it requests the change list. With more than eight active plans, the picker searches that list locally and shows eight results per page. Creating one linked issue from a document does not require the full project issue list.

## Scenario coverage

In the 0.7 preview, [Test coverage](./features/openspec-browser.md#check-scenario-coverage) reads Markdown under the change’s `specs/` folder or the project’s `openspec/specs/`. It considers up to 600 Markdown files and 600 test candidates. Files larger than 8 MiB for specs or 512 KiB for tests and the baseline are skipped.

Test candidates come from `src/`, `tests/`, `src-tauri/src/` and `src-tauri/tests/`. Supported endings are `.test.ts`, `.test.tsx`, `.test.js`, `.spec.ts` and `.rs`. Web View skips linked files and directories. A missing match can mean the scanner skipped the file.

The client receives the whole report and displays up to eight scenarios at a time. Search and paging use the local report. Reopening it within a minute can reuse the previous scan.

## What is loaded

In the 0.7 preview, the [project picker](./features/projects.md#switch-projects) loads the full list of known folders and renders up to eight at a time. Searching and changing pages use that list locally. Neither action opens a project or downloads its issues. In Web View, switching from an open plan to another project skips the full issue list and leaves the previous document behind.

For each open project, the Rust backend maintains one in-memory snapshot of the project's issues. All views (**All**, **Focus**, **Ready**, **Board**, **Progress**, **Needs you**, and OpenSpec change progress) read from that shared snapshot instead of querying `bd` separately per view or per change.

In the 0.7 preview, desktop and Web View reuse the snapshot’s priority order when you filter issues. Reversing priority keeps the newest issues first within each group. If a creation date is missing or unreadable, the app sorts the list again. Web View still downloads all matching issues.

The issue list checks priority order in one pass. When the rows are already in order it reuses the array. Sorting by [**Updated**](./features/task-list.md#sort-issues) reads each timestamp once per sort. Switching the sort field or direction sends no extra issue request.

**Assignee** and **Type** count matching issues only when you open their menus. Each shows up to 12 choices at a time. Searching these choices and changing pages use the loaded issues without contacting the server.

How the snapshot updates depends on the project configuration:

- **With the Beads event journal enabled** (**Health → Checks → Turn on live updates**): incoming journal records patch the snapshot incrementally and renew its 15-second lease, avoiding full reloads on every edit.
- **Without the journal:** a snapshot is reused across requests within a 5-second read window. After that window, BeadSpec+ checks a database fingerprint (`dolt_hashof_db()` on a Dolt server, or the latest Dolt commit hash in embedded mode) and reloads all issues only when the fingerprint changed.
- **Full reconciliation:** after five minutes, the next snapshot check reads the full data again. Writes that bypass the journal can also trigger a full read. This catches changes that a journal or database fingerprint might miss.

When a project has hundreds of imported OpenSpec changes, opening **OpenSpec** or **Progress** reads the shared issue snapshot once instead of running separate Beads queries for each change.

In the 0.7 preview, **Linked issues** in a plan document requests only issues with that plan’s label. The browser receives all matches in one response, counts statuses, filters and searches locally, and renders the visible rows plus a small buffer. Expanding a row requests one issue for its description. Opening the full issue can load the project list. **Back to linked issues** finds the issue by ID in the filtered plan list, even if its position has changed. A collapsed **OpenSpec** section in issue details requests no files. In Web View, expanding it reuses the project summaries when available and fetches a file when you open it or choose **Check task status**. [Find task](./features/task-detail.md#compare-an-issue-with-a-checklist) searches that file locally and displays up to eight results per page. In a long checklist, choosing a result scrolls the rendered rows to the matching source line. You can also search from the open document on desktop and in Web View.

**OpenSpec → [Clean up](./features/web-companion.md#review-finished-work)** uses the project summaries in Web View. It displays up to 20 results per section at a time. Paging limits the number of rows on screen. **Load issues for review** still requests all issues if they are not cached.

## Virtualization and folding

Long lists render only the rows currently visible in the viewport:

- **Task list** (**All**, **Focus**, and **Ready**)
- **Board** (columns and cards inside each column). In the 0.7 preview, the column picker shows eight results per page. Search by column name or plan ID. On a phone, the Board starts on a populated column when one is available.
- **OpenSpec** change lists and requirement lists
- **Needs you**
- **Code flows**
- **Issue trackers** mapping list

Several defaults further reduce render cost on large repositories:

- **Workflow runs:** formula and Gas City runs are folded into a single row in the task list until expanded or turned off with **Fold workflow runs**.
- **Dependency graph:** switches to the text list automatically when a graph contains more than 50 issues (or in a narrow or short pane), unless the graph view is selected explicitly.
- **Code changes:** caps large diffs at 500 files and 2,000 lines per file and displays a `git` command to inspect the rest.
- **On-demand loading:** views and dialogs are loaded when opened.

## Limits

| Area | Limit | Notes |
|---|---|---|
| Activity feed | 7 days or 5,000 events per project | Retained in the local session buffer. Open an issue's **Activity** tab for its full native history |
| Changes since you last looked | 20,000 issues per project | Stored locally on this computer and shared across Git worktrees |
| Undo history across restarts | 30 days, 50 actions per project, 200 MB total | Stores deleted issues, links, and notes in the BeadSpec+ data folder |
| Notifications bell list | 50 messages per project, up to 10 projects | Older entries are dropped automatically |
| Code changes diff | 500 files, 2,000 lines per file | Reports how much was omitted and gives a `git` command for the rest |
| Code scan import | 64 MB SARIF file, first 5,000 findings | Passed, fixed, and suppressed results are excluded |
| OpenSpec artifact view | 4 MB per file | Larger Markdown files are refused instead of freezing the tab |
| Subprocess output (`bd`) | 1 MB combined stdout and stderr | Prevents oversized command output from exhausting memory |
| Dependency graph auto-list | 50 issues | Defaults to list view above 50 issues until switched manually |
| GitNexus indexing | 30-minute timeout; files over 512 KB skipped | Symbol page lists up to 30 callers and 30 callees; Impact shows up to 100 symbols per depth |

## Refreshing a large issue list

In the 0.7 preview, **Refresh** checks the active Beads project before asking for the list. The toolbar, keyboard shortcut, command palette and Web View use the same check. Repeated clicks share a request. If another project update arrives during the check, Web View checks again afterward.

A matching revision lets the app keep a valid issue list in memory. Web View also checks the revision when you return to a tab, even if the browser has marked the list as stale. An unknown revision, a failed check or an outdated list triggers a reload. Open views still check time-sensitive data, plans and permissions. Reconnecting to a browser server also reloads the list. The first load and the first refresh after an edit can still transfer the entire list.

In a narrow window, **All** skips the Ready query and Git summary for the hidden start pane. Open **Ready** for the full list of available work. Widen the window with no issue open to see suggested work beside the list.

Desktop and Web View share a database check when you refresh during a full read of the same project. A journal update alone still requires a database check. A standalone server skips scanning conversations for personal replies. You can still read comments on each issue.

In two AILAB runs with 100,000 generated issues and 3,000 specifications, an unchanged refresh finished in 3.4–3.7 seconds in a phone-sized Chromium window. First load still took 10.7–12.4 seconds. An external edit took about 10 seconds to appear after the Beads command finished. These timings depend on the machine and other work running on it.

### Several browsers on one host

When several tabs open a project, Web View sorts and filters references to the same issue snapshot. The server prepares and sends up to two list responses at a time. Additional list requests wait for a slot. Other requests, such as a search by issue ID, use a separate path.

On AILAB with 100,000 generated issues and 3,000 specifications, four simultaneous requests for the same cached list peaked at 317–318 MiB of server memory across two runs. The previous build used 628–646 MiB. These numbers exclude browser and database memory.

In the [Gas City browser view](./features/web-companion.md#explore-a-gas-city), the server reads the local `city.toml` file (up to 512 KiB) and returns the configured names together. Each group renders at most eight names. Searching or paging sends no extra requests.

Opening a detail panel in Web View reuses the visible issue list even after its 30-second freshness window. Returning to a stale list after leaving it can refresh it. Opening **All** still transfers a complete list on first load (38.6 MB in this test). For a quick check, [switch between projects in the same view](./features/web-companion.md#switch-projects) or [open Needs you, Activity, Progress, Costs, Gas City, Changes, Specs or Clean up directly](./features/web-companion.md#open-a-view-without-downloading-all-issues). If the connection is slow, avoid opening the same large project in several new tabs at once.

## Live Mode and refresh intervals

**Live Mode** refreshes active project data every 5, 15, or 30 seconds (default: 5 seconds).

Three safeguards prevent runaway background load:

- The app reuses a current issue list when it can verify the revision.
- Live Mode pauses while the window is hidden. In the 0.7 preview, Web View combines visibility and focus into one check when you return. [Choose the interval on a phone](./features/web-companion.md#choose-a-refresh-interval) under **More → Live**.
- A scheduled tick is skipped if a refresh for the active project is already in flight, preventing overlapping requests on embedded databases, slow disks, or SSH links.

For repositories with thousands of issues, embedded databases, or high-latency SSH connections:

- Set the Live Mode interval to **15s** or **30s**, or turn Live Mode off and refresh manually with `⌘R` / `Ctrl+R`.
- On local Dolt-server projects, enable the Beads event journal under **Health → Checks → Turn on live updates** so changes arrive incrementally instead of relying on periodic polling.
- When Live Mode and OpenSpec plan notifications are both enabled, BeadSpec+ refreshes the OpenSpec change list at most once every 15 seconds while outside the **OpenSpec** and **Progress** views. Turning off **Plans and specs** under **Settings → Notifications** stops that background check.

## What to switch off

Switch off unused tools and background checks in [Settings → Your view](./features/settings.md#your-view) to reduce work in large repositories:

- **OpenSpec:** hides OpenSpec views and stops automatic `tasks.md` checkbox ticking when issues close.
- **Gas City:** hides the Gas City view and stops city status and session queries.
- **Git & PR / Code views:** hides **Code changes**, **Impact**, **Code flows**, branch labels, Web View checkout details and the `bd orphans` and `bd preflight` checks.
- **Ruflo integration:** hides **Memory**, **Sessions**, and **Reviews**, and avoids starting `ruflo` for those tabs.
- **Settings → Notifications:** disable **Plans and specs** or all notifications if Live Mode alerts are not needed.

In daily use on large issue lists:

- Keep the default status filter (which hides closed issues).
- Keep **Workspace scope** enabled in multi-branch or multi-worktree repositories.
- Leave **Fold workflow runs** on when formulas or Gas City create many step issues.
- In repositories indexed with [GitNexus](./features/gitnexus.md), add generated code, build outputs, and vendored folders to `.gitnexusignore`.
- In repositories with many completed OpenSpec changes, use the desktop app to archive finished changes and remove old archive directories under **OpenSpec → Clean up** (deleted archive folders remain in Git history).

## Compacting the Beads database

Dolt stores commit history inside `.beads/`. On long-lived or agent-heavy repositories, that history can grow much larger than the active issue data.

For local projects, **Health → Checks** measures the size of `.beads/`. When the store reaches at least 50 MB and averages 25 KB or more per issue, or reaches 150 MB in total, BeadSpec+ displays a notice recommending compaction:

```bash
bd gc --skip-decay
```

`bd gc --skip-decay` compacts Dolt history and reclaims disk space while keeping every issue, including closed issues.

> [!WARNING]
> Always pass `--skip-decay`. Running garbage collection without `--skip-decay` deletes issues that have been closed for more than 90 days.
