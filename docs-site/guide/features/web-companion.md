# Web View Companion & Headless Server

Open your projects in a browser while BeadSpec+ runs on the computer that stores them. **Version 0.6.1 is read-only in the browser.** You can track work from your phone or use a Windows browser to view projects in WSL.

[Start Web View from the desktop app](#start-from-the-desktop-app) or [install the Linux service](#as-a-service-on-wsl-or-a-linux-server). Both give you a private link. Anyone with the link can read project data, so keep it out of tickets, logs and screenshots.

![Environments & Web View companion server settings](../../public/screenshots/environments-web.webp)

## Where do I get a token?

The plain server address opens a sign-in screen. If you have the full private link, open it in your browser’s address bar. It signs you in automatically.

- **WSL or Linux service** — In the account that installed the service, run `cat ~/.config/beadspec-server/token`. Paste the output into the token field and choose **Connect** for read-only access.
- **Desktop** — Open **Settings → Environments & Web View** and copy the session token from the running server.
- **Editor access in the 0.7 preview** — If editing is enabled, run `~/.local/share/beadspec-server/current/headless.sh editor-link` on the host. Open the link it prints.

In the 0.7 preview, tap **Copy** beside the command you need. For the editor command, expand **Need to edit issues?** first. Run the command on the host. The button copies only the command text. If the browser blocks copying, select the command manually.

If someone else runs the server, ask them for a private link. Keep it out of chats, logs and screenshots.

![Web View sign-in help in the 0.7 preview](../../public/screenshots/web-connect.webp)

## What it shows

Choose **No project** or the current project name to switch folders. **All projects** opens `/observer`, where you can compare projects and check which tools and versions the host has installed. In the 0.7 preview, **Refresh** checks the active Beads project for changes. The button shows a spinner while the check runs. You can also use **Refresh** in the command palette.

If the host confirms the issue list is current, the browser keeps it and checks other data, including your editing permissions. A change in another project can trigger the same check. When you return to a tab, Web View checks the issue revision before reloading a stale list. If the revision is unknown or the check fails, the browser reloads the list. After a reconnect, the browser reloads active data because a restarted host can reuse a revision number.

The workspace opens after the server accepts your token. If your private link has expired, use a fresh link from the host. A temporary network outage leaves the workspace open while the tab reconnects.

**Disconnect** closes the workspace, removes this tab’s token and clears cached queries. The same happens if the server rejects the token on reconnect. Drafts, preferences and named issue searches can remain on the device. On a shared computer, use a private window and close it when you finish.

**Released version 0.6.1** lets you read issues in **All**, **Focus**, **Ready** and **Board**, review individual issue history, check **Progress** and browse **OpenSpec** changes and specifications. **Needs you** includes issue questions, replies and finished plans. It omits commit mentions and Gas City decisions. Items you put off on the desktop may still appear here.

### What changes in the 0.7 preview

The development build adds the features below. An editor link includes reader access. Check the badge each time you switch projects. **View only** means the server will refuse project edits, even if the same link lets you edit another folder.

| Task | Reader | Editor in a granted project | Desktop |
| --- | --- | --- | --- |
| Find an issue | Search by title or ID in the command palette or [open a filtered issue](#open-a-filtered-issue) by ID | Same as reader | Same search |
| [Review and copy checked issues](#copy-checked-issues) | Search the selection, remove checks and copy IDs or references from a list or Board | Same as reader | Also change several issues after a preview |
| Check [issue counts](#check-project-issue-counts) | Open counts on demand and jump to a status on a phone | Same as reader | Filter by status in the wide header |
| Check [recent issues](#find-recent-issues) | Search recent issues and compare history | Same as reader | Also read workflow events |
| Trace dependencies | Follow links, filter blockers and see what can start next | Same as reader | Also change dependency links |
| Create an issue | View existing issues | Choose a parent, check similar titles and set type, priority, assignee and labels | Also import from a code scan |
| Update an issue | Read details, history and comments | Edit title, description, priority, assignee, labels or status. Comment, close, [review a refusal](#retry-a-refused-close) or reopen | Also edit other fields, change several issues, undo supported edits or force a close |
| Respond in **Needs you** | Read questions and issue comments | Answer questions, [resume work or close a finished parent](./needs-you.md#web-view) and approve or decline supported Gas City requests | Also review commit mentions and manage reminders |
| Work with OpenSpec | Read plans, specifications and coverage. [Compare an issue with a checklist](./task-detail.md#compare-an-issue-with-a-checklist). [Review finished work](#review-finished-work) | Also [draft a linked issue](#create-an-issue-from-a-plan) | Also import and change plans |
| Inspect a project | See Git and Gas City, compare saved costs and open plans below 35% complete | Also check pending questions at a granted city root | Also inspect code changes, GitNexus code flows and live agent sessions |

A standalone server has no personal Beads actor. Read comments on the issue itself. [Personal replies](./needs-you.md#where-to-find-replies) require a named actor on the project connection.

Use the desktop for tool installation, shell commands, agent controls, local agent logs and searches across earlier sessions. The browser hides views that require desktop access.

### Choose a refresh interval

In the 0.7 preview, the green **Live** indicator at the top means the browser is connected to the server. You can also have Web View check the current project on a timer.

On a phone, open **More** and tap the arrow beside **Live**. In a wide window, use the same control in the toolbar. Choose **5**, **15** or **30 seconds**, then tap **Live** to turn periodic checks on. Tap it again to stop them. The browser remembers the setting.

![Live refresh set to 30 seconds in the phone’s More menu](../../public/screenshots/mobile-live-refresh.webp)

The timer pauses in hidden tabs. Returning to a tab checks the project once, even when the browser reports both visibility and focus. A matching revision keeps the issue list in memory. **Refresh** also checks your permissions. A new project update during a check can trigger a second request.

### Open a view without downloading all issues

In the 0.7 preview, open **Needs you**, **Activity**, **Progress**, **Costs**, **Gas City**, **OpenSpec → Changes**, **Specs** or **Clean up** directly. Bookmark the view after connecting. Keep the original sign-in link private. The bookmark may ask for a token in a new tab.

In **Changes**, compare progress in the plan with progress in Beads. If the host has saved run costs, the card shows the estimate and token count. Choose [Read plan](#read-a-plan) to open the documents without loading all the issues. Opening the linked epic takes you to the issue workspace.

The Needs you badge still checks for questions and finished plans.

### Check project issue counts

On phones and narrow tablets, tap the project name. Clear any project search and scroll past the folders to **Issue counts**. Opening the picker leaves the issue list unloaded. Expanding **Issue counts** uses the cached list or requests it for the current Beads project.

Tap a status to see matching issues in **All**, or **All issues** to see the entire project. Either choice replaces the current filters and turns off **Changed only** and workspace scoping. The counts respect your system item setting. **OpenSpec paused** counts issues labeled `openspec:paused`. These issues also count toward their usual status.

<img src="../../public/screenshots/mobile-issue-counts.webp" alt="Harbor has four issues. Three are open, one is closed and one has a paused plan label." width="390" />

In a wide window, choose **Show issue counts** in the header when the current view has yet to load the list. If the request fails, choose **Retry issue counts**. Switching projects resets the choice.

When multiple tabs open a large project, the server [limits how many issue lists it prepares at once](../large-projects.md#several-browsers-on-one-host). Views such as **All** still receive the complete list. The server closes a stalled response after two minutes without write progress. Slow downloads can continue as long as data keeps moving.

### Open a filtered issue

In the 0.7 preview, type the full issue ID in **All**, **Focus**, **Ready** or **Board**. Both readers and editors can use **Open issue** without changing the filters. On a phone, browser **Back** and **Back to the list** return to the search.

For example, **All** initially shows open and in-progress issues. Searching for `h-3` finds the closed issue **H-3** above the ordinary match **H-30**. To browse closed issues by title, include **Closed** under **Filters → Status**. [How issue search works](./task-list.md#find-a-hidden-issue)

<img src="../../public/screenshots/mobile-exact-issue.webp" alt="The closed issue H-3 appears above the open issue H-30" width="390" />

### Find recent issues

In the 0.7 preview, turn on advanced views and open **Activity** in a Beads project. On a phone, look under **More**. Readers and editors see **Recent issues**. The project list shows one row per issue, newest update first. Choose **History** to see what changed, or the issue title for full details.

Search by issue ID or title, or filter by **Status**, **Type** and **Updated**. **Previous** and **Next** show 20 matches at a time. Search covers the entire set of up to 1,000 issues. Use **All** to find older work. Switch projects to compare folders. Each project remembers its own filters.

Choose **Refresh issues** to check again. If a refresh fails, the previous results stay visible with a warning and **Retry**. Opening an issue can load the full issue list and details. The [desktop event feed](./views.md#activity) also shows workflow events from other tools.

<img src="../../public/screenshots/mobile-recent-issues.webp" alt="Recent issues in Harbor with update times, statuses and priorities" width="390" />

### Preview issue history

Choose **History** next to a recent issue. Web View loads the available history for that issue alone. Choose **Done** or press **Escape** to return to the same page with your filters intact.

- Search for a person, a phrase in a comment, a field name or a previous or new value. Capitalization doesn’t matter.
- Choose **Comments** to read the discussion or **Edits** to follow changes. **All** shows both.
- Tap **Compare** beside two entries. Use **Older** or **Newer** to find the second entry on another page. The earlier entry appears first. Each edit shows who changed the field and its old and new values. Changing the search or filter clears the selection.

| Search one issue | Compare two edits |
| --- | --- |
| ![History for the launch schedule with search and filters](../../public/screenshots/mobile-issue-history.webp) | ![An assignee change followed by a status change](../../public/screenshots/mobile-history-compare.webp) |

### Compare progress

In the 0.7 preview, open **Progress** with a reader or editor link. Choose a period from one hour to 30 days to see what changed. The percentage shows how much work is complete. [How Progress counts work](./views.md#progress) explains the figures.

**Working on now**, **Plans and groups of work** and the closed plans list page their plans independently. Use **Previous** and **Next** to browse 14 rows at a time. Search by title to find a plan. Tap the plan row to open its checklist or, if there is none, its proposal. The document button opens the plan in OpenSpec.

Switch projects to compare progress. The previous figures disappear while the next overview loads. Moving between pages leaves the totals and **Copy status report** unchanged. Choose **Print** to include all pages. The connection indicator at the top shows whether Web View is receiving live updates.

| Project overview | Plans and groups |
| --- | --- |
| ![Harbor progress, period selector and search](../../public/screenshots/mobile-progress.webp) | ![First 14 of 19 plans with completion and activity below each title](../../public/screenshots/mobile-progress-plans.webp) |

### Read a plan

In the 0.7 preview, open **OpenSpec → Changes**. On a phone, find **OpenSpec** under **More**. Choose the change name or **Read plan** for the first available document. You can also choose a file directly on its card.

Use the document buttons to switch between the proposal, design, tasks and proposed changes to individual specs. **Changes** takes you back to the list. Bookmark a file after connecting and select the same project when you return. The bookmark does not grant access.

You can also [start from an issue](./task-detail.md#read-the-linked-plan). In **Details**, expand **OpenSpec** below the description. Choose a file to read it. If the label matches both an active plan and an archive, the active plan wins. If only archives match, choose by date. On a phone, browser Back returns to the issue.

To compare the issue with a task, choose **Check task status** in the issue’s **OpenSpec** section. For split checklists, choose the task file first. Choose the line number to open the file at the highlighted task. **Find task** searches the file you just checked. Choose any result to read it in context. These actions leave the issue and checklist unchanged.

You can also use **Find task** in an open checklist. **Back** returns to the previous selection or issue. A bookmark records the line number, so it may point to different work after someone edits the file. If the line no longer contains a task, use **Find task** again.

If the project uses Beads, choose **Linked issues**. The list includes every issue with the plan’s `openspec:<slug>` label, including the epic if it carries that label. Archived plans use the name without the archive date.
Open **All statuses** to see how many issues have each status. Pick a status or **Hide closed**, then search by title, ID or assignee. The matching count changes as you type. The closed total and the counts in the menu still cover the whole plan, including issues with custom statuses. **Reset** clears both filters. These counts describe Beads issues. The checklist in the plan tracks separate work.

Tap a title to read its description. **Done** returns to the document. **Open issue** takes you to the issue workspace, where the full list can load. Your link and the project’s permissions still determine what you can edit.

Choose **Back to linked issues** above the issue tab to reopen the same plan document, including an archived plan. Browser Back also works when you return directly. The list restores your search and status and focuses the expanded issue. If it no longer matches, the list tells you. Choose **Reset** to check the other issues in the plan.

The filters stay in this tab’s memory. They are left out of the URL and clear when you dismiss the list, open an unrelated issue, switch projects, disconnect or reload.

<img src="../../public/screenshots/mobile-linked-issue-return.webp" alt="Back to linked issues above the issue tab on a phone" width="320" />

| Changes | Proposal | Linked issues |
|---|---|---|
| ![Quay change cards with separate plan and issue progress](../../public/screenshots/mobile-changes.webp) | ![The reservation proposal with design, tasks and spec buttons above it](../../public/screenshots/mobile-plan.webp) | ![Status filter, closed count and an expanded booking issue](../../public/screenshots/mobile-plan-issues.webp) |

Reader and editor links both give read-only access to these files. The server reads one UTF-8 Markdown file at a time, up to 8 MiB, from an active or archived change under the approved project’s local `openspec/changes/` directory. It supports `proposal.md`, `design.md`, `tasks.md`, Markdown task files below `tasks/` and `specs/<capability>/spec.md`. Linked files and folders are excluded.

Use desktop for external planning stores, other custom task paths, review decisions, validation, imports and edits. When a document cannot load, try another file or choose **Retry** after checking the project on the host.

### Check test coverage

In the 0.7 preview, open an active change and choose **Test coverage** beside the document buttons. Readers and editors see the same report. It covers the whole change, even if you open it from the proposal. Archived plans and SSH projects don’t offer this check.

Choose **Needs attention** to see uncertain and unlinked scenarios. Search by scenario, requirement, test title or path. The search covers all pages. **Previous** and **Next** show eight results at a time. **Done** returns to the document.

![Test coverage on a phone showing an unlinked scenario and a possible match](../../public/screenshots/mobile-coverage.webp)

A match tells you where to look. It doesn’t tell you whether the test passes. Check the file and line before using **Copy selector** to [link the test to the scenario](./openspec-browser.md#check-scenario-coverage). If the clipboard is unavailable, select **Text to copy** and use your device’s Copy command. Copying leaves the plan unchanged.

Opening a document doesn’t start a scan. The server checks the registered project when you request coverage. Use **Scan again** after a test changes or **Try again** if the scan fails or finds no scenarios. [See which files count](../large-projects.md#scenario-coverage).

### Create an issue from a plan

In the 0.7 preview, open an active plan in a Beads project with editor access. Choose **New issue** to start with the plan selected. To follow up on a gap, open **Test coverage** and choose **Draft issue** beside an uncertain or unlinked scenario. The draft includes the scenario, requirement and spec path. If there’s a possible test match, the description names it.

| Find a gap | Review the draft |
|---|---|
| ![An unlinked scenario with a Draft issue button](../../public/screenshots/mobile-coverage-editor.webp) | ![New issue with the test title, plan and description filled in](../../public/screenshots/mobile-scenario-issue.webp) |

If you already have a draft in this project, **Continue draft** keeps its original fields and plan. **Cancel** leaves it saved. **Discard and start** replaces it with the new draft.

Check **Part of plan** before choosing **Create issue**. [Search plans](./task-list.md#new-issue) to change the selection. BeadSpec+ adds the label `openspec:<plan-name>` when you save. Choose **Done** to return to the document, then **Linked issues** to find the new issue. The plan files stay unchanged.

Readers, archived plans and projects without Beads don’t offer these actions.

### Review finished work

In the 0.7 preview, open **OpenSpec → Clean up** with either link. **Finished changes** shows completed plans. **Nearly finished changes** explains whether tasks or issues remain. These counts come from plan summaries. They do not mean the plan passed validation.

Under **Archived changes**, search folder names across all pages. For example, enter `dock 2020` to find names containing both terms. The age filter narrows the same results. Use **Next** or **Previous** to browse 20 plans at a time. Open a plan, then choose **Clean up** above the document to return to the same search, age and page.

<img src="../../public/screenshots/mobile-clean-up.webp" alt="Issue review above an archive search for dock with 997 matches on 50 pages" width="390" />

In a Beads project, **Load issues for review** loads the full project list. Each flagged issue includes [the reason it appears](./openspec-browser.md#cleaning-up-finished-plans). Tap its ID to open it. Editors can update individual issues in granted projects. Use the desktop app for validation, agent prompts, archiving, deletion, bulk closing and marking work **Still needed**.

Use **Search flagged issues** to find an ID, title, assignee or plan. Choose **Archived plan**, **Missing plan**, **Stalled work** or **Unassigned and idle** to narrow the results. For example, `Sam pier` finds Sam’s issues linked to a plan named `repair-pier-lights`. This search leaves the archive search alone. Both links can browse 20 matches per page.

<img src="../../public/screenshots/mobile-flagged-issues.webp" alt="Web View showing 21 of 1000 flagged issues after searching for Sam pier and choosing Archived plan" width="300" />

After opening a flagged issue, choose **Back to Clean up** above the tabs. On a phone, browser **Back** also works. The review restores both searches, the reason and age filters, and the pages. If the issue still matches, the review focuses its ID, even if a refresh moved it to another page.

<img src="../../public/screenshots/mobile-review-return.webp" alt="Back to Clean up above a flagged issue on a phone" width="300" />

The return is kept in memory for the current project. Opening an unrelated issue, switching projects, disconnecting or reloading clears it. A fresh visit asks you to load issues again.

### Switch projects

In the 0.7 preview, tap the project name at the top. If two names match, check the path under each one. Use **Previous** and **Next** to browse eight projects at a time.

With four or more projects, **Filter projects** searches every page by name, folder path or source. Tap a result or [use the arrow keys and Enter](./projects.md#switch-projects). The next time you open the picker, the filter is empty.

To compare projects, start in **Needs you**, **Activity**, **Progress**, **Costs**, **Gas City**, **OpenSpec → Changes**, **Specs** or **Clean up**. Web View keeps that view open without requesting the complete issue list. If the destination lacks the city or specs, it opens **Needs you**. Other views use the destination’s usual start page.

If you switch while reading an active or archived plan, Web View opens **Changes** in the new project. Even when both projects have a plan with the same name, you choose which document to open. Without OpenSpec, you land in **Needs you**.

Check the **Editor** or **View only** badge after switching. The new project starts with its own permissions and default issue filters. It does not inherit the selected issue, spec or city pack. Browser **Back** and **Forward** ignore entries from other projects.

![Phone project picker showing the paths of two Harbor folders](../../public/screenshots/mobile-switch.webp)

### Check the current branch

In the 0.7 preview, tap the project name and expand **Git checkout**. Choose **Clear filter** first if you’ve typed a search. Readers and editors can check the current project without leaving an issue or switching folders.

Opening the list on a phone skips the desktop start pane’s checkout request. Expanding **Git checkout** or opening an issue with a branch label can request the current branch.

**Refresh checkout** reads the branch and short commit ID again. If the read fails, choose **Try again**. A detached HEAD means the checkout points directly to a commit. If the server can only identify a branch, it shows **Commit ID unavailable**.

In **Details**, a warning shows the issue’s branch labels and the current branch when none matches. The comparison is case-sensitive. There’s no warning for an unknown or detached branch, or for an issue without a branch label.

| Project picker | Issue details |
|---|---|
| ![Current branch and commit for the harbor project](../../public/screenshots/mobile-checkout.webp) | ![The issue has a feature branch label while the checkout is on main](../../public/screenshots/mobile-branch.webp) |

This works for a regular Git checkout on a Linux host. The server skips linked worktrees and doesn’t run Git. Use the desktop for commit history, pull requests, diffs and worktree comparisons. Turning off **Git & PR / Code views** hides these checkout details.

### Find and link issues

1. Open a host-authorized Beads project. Press **Ctrl+K** or **⌘K** and type an issue ID or part of its title. The server returns up to 20 matches. When you change the search text, old matches disappear while the next results load.
2. Open **Dependencies** on an issue to see what blocks it and what waits for it. You can switch between the graph and a list.
3. With editor access, press **N** to create an issue. Check up to five suggested matches as you type. Choose **Parent issue** to file it under an existing issue.
4. In a description, choose **Link an issue** to insert a Markdown reference. This mentions the issue without making it a blocker.

### Project details

In the 0.7 preview, expand **Missing a project?** on the start page if a folder is absent. The host can register a folder with `--project` or discover projects with `--projects-in`. Adding a folder to the browser’s observer list alone cannot unlock issue lookup, the following project details or editing.

- **Git** shows the branch and short commit ID on the start page and in the [project picker](#check-the-current-branch).
- [**Gas City**](#explore-a-gas-city) lists configured agents, rigs and providers. Editors with access to the city root can review supported requests in **Needs you**.
- [**Costs**](#inspect-saved-runs) shows the estimates and token counts saved on the host.

### Inspect saved runs

In the 0.7 preview, turn on advanced views and open **Costs**. On a phone, look under **More**. Readers and editors see the same counters. The totals cover BeadSpec+ runs saved for this project on the server. They exclude test runs, Gas City usage and personal coding-agent logs.

**Plans below 35% complete** shows up to five active plans with estimated spend, highest first. Tap a row to read the plan. The bar shows the share of checklist items completed. If no plans qualify, the list stays hidden. Searching **Saved runs** leaves this list unchanged.

<img src="../../public/screenshots/mobile-plan-spend.webp" alt="Sample Costs view on a phone. Reserve a berth has one of five items complete and $2.50 in estimated spend." width="390" />

Switch projects to compare totals. Costs stays open and clears the previous search. Search for a plan name or a driver such as `codex`. The default **Plan and driver** view shows the highest estimates first, 20 rows per page. Choose **Most tokens** to rank groups by input and output tokens. Search leaves project totals unchanged.

Choose **By plan** to combine drivers. Searching for a driver keeps the entire plan total visible. Changing the grouping or sort order returns to page one and keeps the search. For example, a plan with $2.00 in saved usage and two completed checklist tasks shows $1.00 per completed task. This average includes spending on unfinished work.

Only an exact match to an active plan with a counted checklist shows progress. With no completed tasks, the average stays hidden. Tap a linked plan name to read its documents. Dated archives and names without a matching active plan appear as plain text.

Choose **Refresh runs** to check for new data. If a refresh fails, a warning marks the previous results. Choose **Retry** to try again without losing your search. The built-in launcher currently supports only the test driver. Its runs never appear here. If no other saved usage exists, this view is empty. The example below uses sample counters.

<img src="../../public/screenshots/mobile-costs.webp" alt="Web View combining Claude and Codex runs for reserve-a-berth with two of five tasks complete" width="390" />

See [desktop cost analysis](./cost-analysis.md) for issue-level spending, cache reuse and Gas City budgets.

### Explore a Gas City

Open **Gas City** in a project with a local `city.toml`. On a phone, look under **More** if Gas City isn’t in the bottom bar. The 0.7 preview shows the names configured in that file. A **rig** is a project, an **agent** takes on issues and a **provider** runs agents.

Type part of a name in **Find a rig, agent or provider**. Each group shows its own match count. Use **Previous** and **Next** to read eight names at a time. Search ignores case. Clearing the search or switching projects starts at the first page.

Choose **Refresh** to reread the file. If the connection drops, a warning marks the previous results. Choose **Try again** to refresh. If the server refuses access, the view removes the names.

| Configured names | Glossary |
|---|---|
| ![Harbor with two rigs, two agents and a provider](../../public/screenshots/mobile-city.webp) | ![Searching the Gas City glossary for session](../../public/screenshots/mobile-glossary.webp) |

Choose **Glossary** to search the same definitions as the desktop app. Try *tmux* to find *Session*. Closing the glossary returns you to your filtered list. Scroll past the lists for an example diagram. **What happens with a task** follows an issue from assignment to a decision. The guide underneath explains where OpenSpec, Beads and Gas City fit in.

#### Check for agent questions

With editor access to the city root, look beside or below the search field for the number of sessions waiting for a decision. The count covers questions Gas City can detect, even if you have put them off in the inbox. Reader links skip this check.

![Web View on a phone showing one pending question above the configured rigs and 10,000 agents](../../public/screenshots/mobile-city-questions.webp)

**Partial results** means the city could not supply a complete list. An empty partial list leaves the count unknown. If the check fails or the city is offline, choose **Retry questions** to check again without losing your search. **Refresh** checks both the configuration and questions.

Choose **Review requests in Needs you** to [review pending decisions](./needs-you.md#agents-in-gas-city). Opening the inbox does not approve anything. Use the [desktop Gas City view](./gas-city.md) for running sessions, pack-provided agents, mail and dispatch.

![Browser view of Harbor with two rigs, two agents and one provider](../../public/screenshots/web-city.webp)

## Security model

The desktop server starts only when you switch it on and stops when the app exits. The Linux service runs independently. Both listen on `127.0.0.1`. Use an SSH tunnel or Tailscale Serve to connect from another device.

Every API request needs a valid token. The browser sends it in the `Authorization: Bearer …` header. The server returns `401` for a missing or incorrect token and `403` for a cross-origin request. The desktop creates a session token. The Linux installer saves a token so your link survives restarts.

**Read-only links can still reveal project data.** A reader can add or remove folders in the shared observer list. That list controls what appears in the overview. It does not isolate files on the host. To restrict what the service can read, run it under an account that can access only the intended projects.

## Using BeadSpec+ from your phone

<img src="../../public/screenshots/mobile-connect.webp" alt="WebKit phone sign-in screen with a Copy button beside the reader command" width="300" />

In portrait, tap the project name at the top to [change folders](#switch-projects). The navigation bar stays at the bottom. In the 0.7 preview, tap **More → Search issues and actions** to search by title or ID.

In the 0.7 preview, **All** skips the hidden start pane on a phone. To see work you can start now, tap **Ready** above the list.

Tap **Filters** beside search to choose a status, priority, assignee or issue type. To [find work without an owner](./task-list.md#find-work-without-an-owner), choose **Assignee → Unassigned**. Choose **Type** to narrow the results. Both readers and editors can filter without changing any issues.

The menus show counts for the current search and other filters. Search names or browse 12 choices at a time in long menus. Choose several names to include issues assigned to any of them.

<img src="../../public/screenshots/mobile-assignees.webp" alt="Assignee menu with two unassigned issues, search and 41 choices across four pages" width="300" />

**Labels** and **Due** appear when the project has those values. Choose **Group** to organize a list or **Columns** to change the Board. Tap **Filters** again to make more room for issues. A dot marks active filters or list grouping.

In **All**, **Focus** or **Ready**, tap **Updated** above the rows for the latest changes in each group. Tap again to reverse the order. [Sorting](./task-list.md#sort-issues) works for readers and editors. It keeps the search and uses the issues already on your phone.

<img src="../../public/screenshots/mobile-issue-sort.webp" alt="Web View showing three issues matching Review, with Updated selected and a down arrow for newest first" width="300" />

With more than 100 rows, tap **First** or **Last** to reach either end. To [jump to a row](./task-list.md#jump-to-a-row), tap **Row**, enter its position and tap **Go**. The range updates as you scroll. Choosing another sort takes you back to the top and keeps checked issues selected.

<img src="../../public/screenshots/mobile-issue-rows.webp" alt="Web View at row 5701 of 10000 with First, Last and a row number field" width="300" />

Tap **Filters → Saved views** to [save a search and its filters](./task-list.md#save-an-issue-search). Enter a name and tap **Save**. Tap that name in another work mode to restore the filters. Reuse the name to update it, or tap the trash icon to delete it.

<img src="../../public/screenshots/mobile-saved-views.webp" alt="A reader searching 401 saved views with eight names per page" width="300" />

When you have more than eight saved views, **Find saved views** searches names across all pages. Use **Previous** and **Next** to browse. If storage fills up, free some space and choose **Retry saving** before reloading.

Readers and editors share saved searches for the same project in this browser profile. Tabs open at the same server address pick up additions, updates and deletions. Updating the same name replaces its filters. Your current issue list stays as it was until you apply a saved view. The names, search text and filters stay here after **Disconnect**. Use separate browser profiles on a shared device.

To try a different search with the same filters, tap **×** inside search. To reset the search, filters and list grouping together, tap **Filters → Clear**.

<img src="../../public/screenshots/mobile-filters.webp" alt="The phone priority menu shows how many issues match each priority from P0 to P4" width="300" />

In **All**, **Focus** or **Ready**, tap the title to read an issue, the checkbox to select it or **…** to act on that issue alone. You can copy its ID or a [BeadSpec+ reference](#copy-an-issue-reference). With editor access, choose **Set status**, **Set priority** or **Assign** to update it without leaving the list. Other checked issues stay unchanged.

<img src="../../public/screenshots/mobile-list-menu.webp" alt="Editor menu for H-1, Hold a berth during booking, with Set status, Set priority and Assign" width="300" />

Open an issue from **All**. In the 0.7 preview, your browser’s **Back** button returns you to the same place in the filtered list. **Forward** reopens the last issue you viewed in that project. To stay on the list after reloading, tap **Back to the list** before you reload.

Check the badge beside the project name. With **View only**, the issue header shows status, priority, assignee and any **Needs decision** flag as text. Tap the issue ID to copy a reference. Use **Labels** to search the issue’s labels. To see why editing is unavailable, tap **View only**.

With **Editor**, tap the assignee or **+ assignee** to assign an issue. **Claim** is a desktop action. Both browser roles can select and copy dates, estimates and plain references. Web addresses open in a new tab. Use desktop to change those fields, design notes or acceptance criteria.

The issue tabs are **Details**, **Dependencies** and **Activity**. Use the desktop for **Code changes** and **Impact**. With an editor link, tap **+** in **All** to create an issue. Check similar titles and choose a parent before tapping **Create issue**.

| All | Details | New issue |
|---|---|---|
| ![Harbor issue list](../../public/screenshots/mobile-work.webp) | ![Editor view with Close, assignee, label and description controls](../../public/screenshots/mobile-detail.webp) | ![A matching reservation issue appears while typing](../../public/screenshots/mobile-create.webp) |

[Read a plan](#read-a-plan) to compare a proposal with its tasks and spec changes on your phone.

### Copy checked issues

In **All**, **Focus**, **Ready** or **Board**, check the issues you want to share. Readers and editors can choose **Copy IDs** for a list of IDs or **Copy references** for IDs with titles in brackets. Both put one issue per line on the clipboard. If the browser blocks copying, select the text in **Copy manually**.

Search and filters keep your checkmarks. On a phone, look below the rows or cards for the selection toolbar. It counts selected issues outside the current list. Choose **Deselect hidden** to leave them out before copying. This also works when the search has no matches. On the Board, switching columns keeps matching cards in the selection. Use **×** to clear the whole selection.

| Two issues checked | After filtering by title |
|---|---|
| ![Two checked issues with Copy IDs and Copy references](../../public/screenshots/mobile-issue-selection.webp) | ![One checked issue outside the filtered list with Deselect hidden available](../../public/screenshots/mobile-selection-filter.webp) |

To leave out individual issues, tap the underlined count, such as **3 selected**. **Review selection** shows eight rows per page. Search all pages by ID, title or assignee. **Hidden only** shows checked issues excluded by the current list filters. The review uses data already on your device.

Uncheck the rows to leave out. You can search again or turn off **Hidden only** without losing those choices. Tap **Deselect 1** to remove one check, or **Cancel** to keep the original selection. Neither option edits an issue.

<img src="../../public/screenshots/mobile-selection-review.webp" alt="Review selection on a phone showing two hidden issues. H-2 is unchecked and Deselect 1 is ready." width="390" />

With one issue checked, **More** shows its available actions. On a keyboard, pressing **Space** on a checked Board card with several cards selected opens copy actions. Changing several issues at once requires the desktop app.

### Copy an issue reference

In the 0.7 preview, open **Details** and tap the issue ID below the title. Readers and editors have the same four choices. Each button previews the text it copies.

| Format | Where to use it |
|---|---|
| **Issue ID** | Paste `H-1` into search or a Beads command. |
| **Plain text** | Include the ID and title in a message. |
| **Markdown** | Format the ID as inline code before the title. |
| **BeadSpec+ reference** | Paste `[H-1: Hold a berth during booking]` into another issue’s description in the same project. Open the reference in the rendered description. |

These formats use only the issue ID and title. They don’t include a server address or sign-in token. The BeadSpec+ format replaces square brackets inside the title with parentheses so the reference stays intact.

If your browser blocks clipboard access, select the text in **Text to copy** and choose **Copy** on your device. The same fallback works from the list and Board menus.

| Choose a format | Copy manually |
|---|---|
| ![Four copy formats for a reservation issue](../../public/screenshots/mobile-copy.webp) | ![Markdown text ready to select after a blocked copy](../../public/screenshots/mobile-manual.webp) |

### Read and send comments

Open **Details** and scroll to **Comments**. For discussions longer than 20 comments, search by author or text. **Older** and **Newer** move through the results. **Latest** returns to the most recent matches. Clear the search to see everyone’s comments again.

With an editor link in a project you can change, tap **Write a comment** on a long thread or scroll to the box at the end. Review your text before tapping **Send**. You can’t edit or delete a posted comment here.

If the connection drops during a send, the server may already have saved your comment. **Check comments** clears the search and looks for the exact text you sent. Check the author and time before sending again. The app keeps your draft and never retries the send automatically.

Reader links hide the comment box and any saved draft. Drafts remain in local storage for this browser profile. Use separate profiles if you share a device.

| Details | Activity |
|---|---|
| ![Search 43 comments by author or text and jump to the comment box](../../public/screenshots/mobile-comments.webp) | ![Compare events on the latest page of Activity](../../public/screenshots/mobile-activity.webp) |

The **Activity** tab has the same search, filters and comparison controls as the [history preview](#preview-issue-history). Both tabs use the same issue history. The browser downloads the full history and displays up to 20 entries at a time. Searching and changing pages need no further request.

### Manage labels on a phone

In **Details**, tap **Labels**. The number counts labels visible in this view. If there are more than eight, type part of a name in **Find a label**. Readers can browse labels. Editors in a granted project can also make these changes.

- Tap **+ Add label**, type a name and tap **Add**. **Cancel** discards the draft. If the server rejects an addition, the name stays in the field so you can retry.
- Tap **Edit labels** and then **×** beside a label to remove it immediately. Tap **Done** to hide the remove buttons.

<img src="../../public/screenshots/mobile-labels.webp" alt="Nine labels on H-1 with a search field and a remove button on each label" width="300" />

### Follow an issue on a phone

A web address in **Reference** opens in a new tab when you tap it. Other references stay as text. Use the desktop to change references or add dependency links.

**Dependencies** and **Activity** hide the issue header to make room for the list. Tap **Details** to see it again. [Dependencies](./dependency-graph.md#the-list) starts in list view on a phone unless you chose the graph before. **Activity** shows the history reported by Beads. Dolt revisions are available on desktop.

In the 0.7 preview, tap **All links** beside search to show **Open blockers**, **Ready after closing** or **Still waiting**. In the example below, confirming availability lets you publish the schedule. Emailing the crew still depends on another issue.

Search by title or ID and choose **Hide closed** to narrow the results. **Reset** restores all loaded rows. Expand branches in **All links** to search deeper. If a read fails or the project changes between reads, tap **Try again** to update the previous results.

| All links | Ready after closing |
| --- | --- |
| ![Check tides blocks confirmation, and Email crew has a second blocker](../../public/screenshots/mobile-dependencies.webp) | ![Only Publish schedule is ready after confirmation](../../public/screenshots/mobile-dependency-ready.webp) |

### Finish an issue draft

In the 0.7 preview, look for the **Editor** badge. Tap the title or choose **Edit** beside **Description**. Choose **Save** to submit or **Cancel** to discard. Ordinary edits also save when you leave the field. If saving fails, your text stays in place. Choose **Try again** when the connection is back.

**Restored draft** means the browser kept unsaved text. You can leave the issue without sending it. Editing again resumes ordinary saving. A reader sees the stored title and description. Drafts can remain in this browser profile after you disconnect, so use a separate profile on a shared device.

If the description changed elsewhere, scroll past the issue header to compare versions. **Use mine** replaces the stored text. **Use the other version** discards your draft. **Merge by hand** lets you combine the two. Leave the issue and return in the same browser to finish later. A manual merge requires **Save** or `Ctrl+Enter` / `⌘Enter`.

| Choose which version to keep | Finish a manual merge |
|---|---|
| ![A description conflict with three choices and the two versions](../../public/screenshots/mobile-conflict.webp) | ![Stored text above the draft with the Save button enabled](../../public/screenshots/mobile-merge.webp) |

### Retry a refused close

In the 0.7 preview, if Beads reports why it refused a close, the review shows the blockers, open child issues and person working on the issue. If Beads returns only an error, check the message for details.

- Tap a listed ID to leave the review and open that issue. Return to the original issue to start another close.
- For more than eight links, search by ID or use **Next** and **Previous**. Searching and changing pages use the list already on your phone.
- If someone resolves the problem while the review is open, check **Reason** and choose **Retry close**. Beads checks again. If it still refuses, the review updates and keeps the reason you submitted.

Only an editor in a granted project can retry. **Cancel** leaves the issue open. Switching projects or disconnecting dismisses the review. Web View cannot force a close or undo it.

| Find a blocker | Review before retrying |
| --- | --- |
| ![Search 18 linked issues, eight per page](../../public/screenshots/mobile-close-blockers.webp) | ![A refused close showing the holder, blocker, open child and reason](../../public/screenshots/mobile-close-review.webp) |

### Use the Board on a phone

In the 0.7 preview, tap **Board** in the bottom bar. Use **Filters → Columns** to switch between status, assignee, priority and plan when available. The first column with issues opens automatically. For up to eight columns, swipe across the names and tap one to see its cards. For more, [search the columns](#find-a-board-column). Tap the card itself to read the issue and **Back to the board** to return. For a workflow, expand the group to see individual issues.

Use the checkboxes to [copy several cards](#copy-checked-issues). Tap **…** on a card for actions on that issue alone, even if you selected other cards. With a reader link you can open the issue or copy its ID or a [BeadSpec+ reference](#copy-an-issue-reference). With an editor link in a granted project, choose **Set status → In Progress**, then tap the **In Progress** column to see the moved card. You can also change priority, assign work or add a label.

| Board | Editor actions |
|---|---|
| ![Open column with an actions button on each issue](../../public/screenshots/mobile-board.webp) | ![Menu for one booking issue showing status, priority and assignee actions](../../public/screenshots/mobile-board-menu.webp) |

In a wide browser window, an editor can drag one card to change status, priority or assignee. Use the desktop app for bulk moves, moving between plans, setting a deferral date and undo.

### Find a Board column

In the 0.7 preview, Boards with more than eight columns show a search button. On a phone, tap the column name between the arrows. In a wide window, select **Find column**. Both readers and editors can use it.

Search for an assignee, a plan name such as `Verify arrival times`, or its identifier `verify-arrival-times`. Results come from the filtered Board, eight per page. Each count includes issues inside collapsed workflows. Choosing a column keeps the issue search and filters in place.

| Search across plans | Jump to the last column |
|---|---|
| ![Two plans matching arrival, with their identifiers and issue counts](../../public/screenshots/mobile-board-picker.webp) | ![Verify arrival times selected at position 2049 of 2049](../../public/screenshots/mobile-board-plan.webp) |

Use the arrows beside the name to visit adjacent columns, including empty ones. With a keyboard, focus a card and press `←` or `→` to skip empty columns. Opening a column leaves the issues unchanged.

### Connect your phone with Tailscale

1. Start the server from **Settings → Environments & Web View** or run `beadspec --server`. Check the port it prints.
2. On the host, run `tailscale serve --bg http://127.0.0.1:43173`. Substitute your actual port if it differs.
3. On a phone connected to your tailnet, open the HTTPS address Tailscale prints and enter the session token.

If you use an SSH client with local port forwarding, run `ssh -N -L 43173:127.0.0.1:43173 <host>` on the viewing device and open the local link there.

## Start from the desktop app

1. Open **Settings → Environments & Web View**.
2. Switch on **Web View companion server**.
3. Open the local link in your browser. If you connect from another device, copy the Tailscale Serve or SSH command from Settings.
4. Under **Observed projects**, choose **Add current project** or add more folders to the overview.

## As a service, on WSL or a Linux server

[Install the standalone Linux server](../installation.md#option-c-in-the-browser-for-wsl-and-linux-servers) in the environment where your projects live. It runs without a desktop. The `beadspec-server` binary takes the options below without the `--server` flag.

## Editor access

::: warning 0.7 preview
Editor links require both the new Linux installer and a 0.7 server. Use these commands after 0.7 ships. Until then, `update` downloads 0.6.1.
:::

Keep using the standard link for read-only access. To create a separate editor link, replace `my-project` with your local project folder. Repeat `--write-project` in the same command for every folder you want to edit. One editor link covers the whole set.

```bash
installer="$HOME/.local/share/beadspec-server/current/headless.sh"
"$installer" update --write-project "$HOME/projects/my-project"
"$installer" editor-link
```

Open the editor link and check for the **Editor** badge beside the project name. In **All**, select **New issue**. Set the priority, assignee and labels, then choose **Open it** to continue.

You can also [change the title or description](#finish-an-issue-draft), close and reopen an issue, add comments and answer supported questions. In **Needs you**, expand **Put off** to bring a deferred issue back early. Use the desktop for bulk edits, scheduling, undo and forced closes.

![Creating a Beads issue in the browser](../../public/screenshots/web-create.webp)

To approve Gas City sessions, grant access to the city root. If a worktree redirects Beads to another workspace, grant access to that workspace. The server checks desktop project permissions on each request. Discovery alone never enables editing.

![An editor chooses a retention period and adds a reason in Needs you](../../public/screenshots/web-editor.webp)

An ordinary update keeps both links. Supplying `--write-project` replaces the entire list of writable folders and invalidates the old editor link, even when you repeat the same folders. Run `"$installer" update --read-only` to revoke all editor access. The `link` command continues to print the reader link.

## Headless CLI server (`--server`)

Run the server without opening the desktop window. Replace each example path with a project folder.

```bash
beadspec --server --port 43173 --project /path/to/repo-a --project /path/to/repo-b
```

| Flag | Description |
|---|---|
| `--server` / `--serve` | Run the headless loopback companion server until `Ctrl+C` |
| `--port <port>` | Loopback port on `127.0.0.1` (defaults to `43173`; automatically tries `port..port+9` if busy, or `0` for an ephemeral port) |
| `--project <path>` / `-p <path>` | Add a project folder to observe (repeatable for multi-project observation) |
| `--projects-in <dir>` | Find the projects directly inside a folder that use Beads, OpenSpec, Gas City or GitNexus. Looks again once a minute (repeatable) |
| `--token-file <file>` | Keep the token in this file, so that the link stays the same. Needs a free port, and does not print the token |
| `--write-project <path>` | **0.7 preview** — Allow supported edits for this local project only. Repeat for each grant. |
| `--write-token-file <file>` | **0.7 preview** — Private editor token file, required with write grants. Print its link with `--link --token-file <file>`. |
| `--link` | Print the link for `--token-file` and `--port`, and exit |
| `--dist <dir>` | Optional custom static frontend directory |
| `--idle-timeout <sec>` | Stop after this many seconds without use (`0` = never). An open page counts as use |

Without a token file, the server prints the local address, a session token and a link that includes `#token=`. The browser saves the token for that tab and removes it from the address bar. The terminal also shows commands for Tailscale Serve, `ssh -N -L` and a `LocalForward` entry for `~/.ssh/config`.

## How it works

- The browser requests data from `/api/invoke/<command>` and receives server-sent events (SSE) from `/api/events`. The health check uses `/api/health`.
- The overview loads projects in parallel. The server checks for changes while at least one browser is listening for events.
- Static assets use HTTP/1.1 Keep-Alive, `TCP_NODELAY`, `ETag` / `304 Not Modified`, and immutable caching for `/assets/*`.
