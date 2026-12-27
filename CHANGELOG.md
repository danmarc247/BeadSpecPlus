# Changelog

All notable changes to BeadSpec+ are documented here. Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Releases use [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added
- **Back to linked issues** restores the plan document, search, status and expanded issue on desktop and in Web View. If the issue no longer matches, the list explains what happened.
- Filter **Linked issues** by status on desktop and in Web View. The menu shows counts for the whole plan. **Reset** clears both search and status.
- Fixed overlapping plan issue previews on phones and missing or duplicate children in desktop **Epic Progress**.
- Review checked issues in lists and Board on desktop and in Web View. Search by ID, title or assignee, show only hidden issues and confirm which checkmarks to remove.
- Copy checked issue IDs or BeadSpec+ references from Web View lists and the Board. The toolbar counts hidden selections and lets you deselect them. Browser action menus show only available actions.
- Open the code of finished work directly: finished issues in **Gas City → Overview** and under **Since your last visit** in **Progress** have a **Code changes** button. It needs Git and the desktop app.
- On narrow Web View screens, open the project picker and tap **Issue counts** to load totals. Tap a status or OpenSpec paused to see matching issues in All.
- In a project of a Gas City, an open issue has **Send to agent…** beside **Claim**. An issue that an agent works on has **Look at the session**.
- A task that its agent never picked up has **Send to another agent…** in Needs you and on the Gas City overview. The new agent replaces the earlier one.
- The **Agents** tab of Gas City shows each agent on one line with its state, its issue and when it was last active. Click a name for the description, session and tools.
- The Gas City overview says why an order failed and has **Run again…** beside it. **Mail** is now the third tab and shows how many messages are unread.
- A message tells you when an agent in Gas City waits for your answer or permission, writes to you, gets stuck or fails. It works without Live and opens the item in **Needs you**. Switch it off with **Agents that need you** in **Settings → Notifications**.
- Web View Costs highlights up to five active plans below 35% checklist completion, ranked by estimated spend. Open a plan directly from the list.
- Search flagged issues by ID, title, assignee or plan in OpenSpec Clean up. Filter by reason and browse 20 issues at a time. Desktop bulk actions apply only to checked issues on the current page.
- Return from a flagged issue to OpenSpec Clean up on desktop and in Web View. The review remembers your pages, archive search and age filter. Desktop clears bulk selections.
- Search archived OpenSpec plans across pages on desktop and in Web View. Clean up shows 20 matches at a time and offers issue review before the archive. Desktop clears checked plans when the search or age changes.
- In **Code flows**, open **Functions** to find a function, class or type by a part of its name, also when it is in no flow. The page of a function has an **Impact** tab that shows what a change can affect.
- The symbol page groups references by relation, such as Called by, Implemented by, Extended by and Imported by. An interface that is implemented but never called no longer looks unused.
- Jump to a numbered row in long issue lists on desktop and phones. Sorting returns to the top and keeps checked issues. Searches with no matches now retain the chosen sort.
- Sort issues by last update on desktop and in Web View. Phone users can tap full-size controls for Title, Updated, Status and Priority. The list skips a redundant copy and sort when priority order already matches.
- Search and page saved views on desktop and phones. Web View now merges edits from different tabs so one tab no longer overwrites another tab’s list. Use **Retry saving** after a local storage error.
- Save a named issue search and its filters for one project. Reopen, update or delete it from All, Focus, Ready or Board on desktop and in Web View.
- Filter lists and the Board by assignee, unassigned work and issue type on desktop and in Web View. Search long menus or browse 12 choices at a time.
- In **Costs → Saved runs**, combine drivers by plan, compare estimates with completed checklist tasks and sort by token count on desktop and in Web View.
- Web View shares the desktop Gas City walkthrough. City editors can check pending agent questions, spot partial results and retry without losing their search.
- Jump to the highlighted task from a desktop plan difference or a Web View issue comparison. In either app, choose **Find task** in a checklist document to search by number or text.
- Check an issue against an active or archived OpenSpec checklist in Web View. Search the selected file by number or text. Desktop and Web View now avoid reporting a mismatch from a partial title or duplicate task number.
- Search Boards with more than eight columns by name or plan identifier on desktop and in Web View. Phones start on a populated column and show issue counts even when workflow steps are collapsed.
- Review a refused close on desktop or in Web View. Follow links to blockers and open child issues, or search longer lists by ID. Browser editors can retry a normal close with the same reason.
- Search for a full issue ID in All, Focus, Ready or Board. Desktop and Web View explain why a match is hidden and let you open it without changing your filters.
- Filter the dependency list by open blockers, issues ready after closure or issues still waiting. On desktop and in Web View, these filters use the same data as the summary above the list.
- The Linux installer checks that a replacement server starts without shell library overrides before it restarts a managed service.
- Choose **History** beside a recent issue on desktop or in Web View. Search by author, text or field value, filter comments and edits, and compare two entries across pages. Closing the preview keeps your filters and page.
- Open **Activity** in Web View or choose **Recent issues** in desktop Activity. Search and filter the 1,000 most recently updated issues, 20 per page. The browser requests six fields per issue from a registered project. Workflow events stay on desktop.
- Browse 14 plans at a time in **Progress** on desktop and in Web View. Printing includes all pages. Web View keeps Progress open when you switch projects and clears the old figures while loading the next overview.
- Search saved runs by plan or driver in **Costs** on desktop and in Web View. Open an active plan from a result. Costs stays open when you switch projects. The browser skips the full issue list and keeps previous totals visible if a refresh fails.
- Start a linked issue from an active OpenSpec document or from a scenario that needs a test. Desktop and Web View keep an existing draft until you choose what to do with it. Search active plans when more than eight are available.
- Open **Test coverage** from an active OpenSpec document on desktop or in Web View. Search scenarios and test files, review eight results at a time and copy a suggested selector. The web server limits coverage reads to registered projects and skips linked files.
- Desktop and Web View show eight projects per page and display folder paths under duplicate names. Use the arrow keys to move across pages or filter the full list by name, path or source.
- Search configured rigs, agents and providers in Gas City on the web. Each list shows up to eight names at a time. Look up terms in the desktop glossary or open Needs you from an editor session. A failed network refresh keeps the last configuration visible with a warning.
- In Web View, open **Git checkout** from the project picker to check the branch and short commit ID. Desktop and browser now compare all branch labels on an issue before showing a mismatch.
- Tap an issue ID in Details to copy the ID, plain text, Markdown or a BeadSpec+ reference. If clipboard access fails, the header and issue menus offer selectable text.
- In the dependency list, find an issue by title or ID, hide closed issues and see how many rows match. If expanding a branch fails, you can retry while the previous results stay on screen.
- Desktop and Web View show 20 comments or Activity entries at a time. Search long discussions by author or text, jump to the comment box and compare events across pages. Reader links hide drafts. Editors can check for matching text after an unconfirmed send.
- On phones, open **Labels** to search a long list or edit labels by touch. Issue tabs stay reachable, and long dependency lists measure each row to prevent overlap. Web View opens HTTP and HTTPS issue references in a new tab and omits desktop-only field controls and Dolt revision requests.
- On phones, **Filters** reveals list grouping and Board columns. Clear the search text without resetting filters. Work modes and filter controls have larger touch targets. The toolbar waits until you open Filters to scan project labels, statuses and due dates.
- In All, Focus and Ready on phones, tap **…** to act on one issue even when several are selected. The checkbox has a larger touch target. Pressing Space in a view-only list shows available actions.
- On phones, each Board issue has a menu for that card alone. Browser editors can update a card in place. The Board checks project access before a drag or keyboard move, and direct action menus check it again before showing choices.
- Both Web View roles can review finished and nearly finished plans and browse archives by age. Clean up loads the full issue list only on request. Opening an issue no longer reloads a visible list just because it is over 30 seconds old.
- In Web View, expand OpenSpec on an issue to see task progress and open a plan document. On a phone, browser Back restores the issue. Collapsed sections no longer request plan files on desktop or in the browser.
- Desktop and Web View can show the issues linked to a plan. Search by title, ID or assignee, hide closed issues and read descriptions without leaving the document.
- Web View opens local OpenSpec proposals, designs, tasks and spec changes in the shared Markdown reader. Switch documents or return to Changes without downloading every issue.
- On the Web View sign-in screen, copy the reader or editor command to run on your Linux host. The copy buttons only copy the commands. If clipboard access is unavailable, you can select the text.
- Web View editors can resume blocked or deferred work and close finished parents in Needs you. If another person reschedules an issue, both desktop and browser preserve the newer date.
- Headless operators can issue a separate editor link for selected projects. Editors can create, assign, label, prioritize, close and reopen individual issues. The standard link stays read-only.
- Developers and managers can open Ready or Progress from the Tools page and finish setup later.
- The Linux container bundles Beads for embedded projects. Release builds check access and project discovery before publishing the image.
- Release drafts require current dependency audits. A lockfile check flags known telemetry SDKs. Automated checks watch for unexpected connections from the browser and the Linux server.

### Changed
- Web View readers see issue facts without disabled edit buttons or a repeated access notice. Editors can assign an issue without seeing the desktop Claim button. Close and More actions have larger tap targets on phones.
- Archiving several OpenSpec changes shows the preview sooner: four changes are tried at a time. They are still archived one after another.
- Web View combines focus and visibility events into one revision check when you return to a tab with Live mode on. The Live switch and interval choices are easier to tap on phones.
- Switch projects from an open plan in Web View to see the next project’s Changes list. Projects without OpenSpec open Needs you. Both paths skip the full issue download.
- Desktop and Web View reuse the project’s priority order for filtered issue lists. Desktop prepares the list on a background worker.
- On narrow screens, OpenSpec change names and saved costs no longer overlap other labels. Web View hides desktop-only creation, tool, validation and import actions from the Changes list.
- Web View keeps Needs you, Gas City, Changes or Specs open across compatible projects. Browser history ignores selections from other projects. The phone project picker has larger touch targets and clears the search after selection.
- Direct links to Needs you, Gas City, Changes and Specs in Web View skip the full issue list. Wide windows offer **Show issue counts**. Desktop and Web View keep the Changes list in place after you first visit it.
- Web View prepares up to two issue lists at once. It uses the same filter and ordering rules as desktop without copying each issue into a second list.
- Overlapping refreshes can share a full Beads database check. Standalone servers skip personal reply scans, and project connections keep replies separate by actor.
- Narrow windows skip the hidden start pane’s requests for ready work and Git details while you browse the issue list.
- Desktop and Web View share one revision check per manual refresh. An unchanged issue list stays in memory. Returning to a browser tab now checks the revision before downloading a stale list. The Web View bar shows progress while it checks.
- Issue filters sort matching references before copying results. The web server writes the task response directly to JSON.
- Browser navigation hides unsupported views and offers project discovery help.
- Managed Linux upgrades prevent concurrent changes, verify the web bundle and restore the previous program, settings and service if the new version fails to start.
- Dates and times are handled by `jiff`. It replaces `chrono`, which is no longer maintained.

### Fixed
- The issue search finds words in any order. If only the filters hide what fits, the list says so and shows it without losing your search.
- **Progress** counts items in progress in plans and outside plans separately, so both numbers on the page agree.
- **Ready** no longer repeats “No blockers” under almost every issue, so more rows fit on the screen. Paused cards on the Board show their priority again.
- Opening an issue list on a phone no longer starts a Git checkout request for the hidden desktop pane.
- The daily spend cap of Gas City now works in every view while BeadSpec+ is open, not only on the Overview tab. If pausing a city fails, BeadSpec+ says so and tries again every minute.
- A message under **Needs you** in Gas City opens that message instead of the newest one. Questions and stuck agents have a button that leads to the session.
- GitNexus results say "at least" and give the reason when GitNexus could not follow every caller. **Find issues** in a code flow works for SSH projects.
- **Clean up** shows finished changes in pages of 20 on the desktop. The selection is kept from page to page.
- Leaving an issue no longer submits an unfinished merge or an untouched restored draft. Readers see the stored fields. On phones, scroll past the header to compare versions and use the title buttons to save, retry or cancel.
- On phones, browser Back restores the last search even when you open an issue immediately after typing.
- If a project changes between dependency reads, the graph keeps the previous results and offers a retry.
- The history of an issue lists its creation before the first comment, also when Beads rounds the two dates differently
- Choosing **Add a field** waits for the menu to close so it cannot take focus back from the editor on a busy machine.
- On narrow screens, browser Back returns to the filtered issue list and Forward reopens the issue in the same project. Web View hides the desktop-only Code changes and Impact tabs.
- The command palette and issue picker clear previous matches immediately when the search text changes.
- **Gas City:** tabs that do not fit in the window are listed under **More**, and **What is Gas City?** always stays in view
- Web View shutdown waits for the listener task to finish.
- **Merged orphans** closes issues in the same dialog as the other views: with a reason, the progress of several issues, and undo
- **Needs you** and **Merged orphans** follow at once when an agent closes an issue that a commit mentions. Until now it could stay in the list for up to five minutes
- The test coverage of specs and open OpenSpec documents follow edits made outside BeadSpec+
- Two windows that save the same list of packs, tool versions or city files at the same time no longer write into one temporary file
- **Worktrees of a change:** when Git cannot check a worktree, BeadSpec+ says so and does not remove it. Until now it counted as clean. Git commands that hang are ended, and **bd** is the one chosen in Settings
- In the **Web View**, the page is no longer higher than the window, so the navigation at the bottom of a phone is always in view
- Activity lists events that happened within the same second in the right order.
- The search field of the issue list moves to its own line when the list is narrow, for example beside the help. Before, it could shrink until it was unusable.
- Focus, Ready and Board stay in reach above a narrow issue list, and the menu of an issue stays beside its Close button.

## [0.6.1] - 2026-12-26

### Added
- **Unified promotional & documentation website design system:** calibrated surfaces, borders, radii, and slate-blue accents directly to the OLED app screenshots across the landing page, standalone browser simulation (`/demo`), honest *"Do I need a software factory?"* questionnaire (`/fit-check`), and inner documentation guides
- **Simulated mobile phone Web View screenshots** (`Needs you`, `Progress`, `Work`) and copy-ready **"Tell this to your agent"** local-build prompt (Claude Code, Codex, OpenCode) across the website, installation guide, and `README.md`
- **Real-UI Playwright E2E use-case suite** (`tests/ui/use-cases.ui.ts`) covering all 9 core workflows including Cost Analysis and Gas City Cost Control
- **BeadSpec+ in the browser for WSL and Linux servers:** `beadspec-server` needs no desktop. One command, or one sentence to your agent, installs it as a service with a link that stays the same
- The server finds the projects in a folder by itself (`--projects-in`), and `/observer` shows which of them use Beads, OpenSpec, Gas City or GitNexus and which tools are installed

### Changed
- Verified all frontend (`181`), docs-site, and Rust (`413`) dependencies are at highest compatible versions with zero security advisories, and refreshed `THIRD-PARTY-NOTICES` and licence manifests
- The weekly security audit now fails when a dependency has a known vulnerability, and also runs when dependencies change. All 181 frontend and 413 Rust packages were checked: none is known
- Checked against Beads 1.4.2, OpenSpec 2.4.2, Gas City 1.5.3 and GitNexus 1.6.12

### Fixed
- **Web View Companion security hardening (`src-tauri/src/web_companion/http.rs`):** reject cross-origin `Origin` headers across all `/api/*` endpoints (including `GET /api/projects`, `GET /api/health`, and `GET /api/events`), reject malformed `Origin` values containing paths, queries, fragments, or userinfo, reject percent-encoded traversal/NUL sequences (`%2e`, `%00`) up front in static file serving, and serve `.webp` assets with `image/webp`
- **Spawned coding-agent telemetry opt-out (`src-tauri/src/tool_privacy.rs`):** added `DISABLE_TELEMETRY=1`, `DISABLE_ERROR_REPORTING=1`, `CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC=1`, and `OPENCODE_DISABLE_AUTOUPDATE=1` to `OPT_OUT` so every spawned tool and coding agent runs with telemetry and update pings disabled (documented in `docs-site/guide/privacy.md`)
- Fixed root-relative doc links in `docs-site/guide/quick-start.md` and `docs-site/guide/software-factories.md` so links resolve cleanly both on GitHub and in VitePress (`src/docsLinks.test.ts`)
- Updated stale statements in the in-app **Learn** tool facts (`src/lib/toolFacts/tools.ts`) and generated `docs-site/guide/how-the-tools-fit.md`, plus `gitnexus.md`, `integrations.md`, `gas-city.md`, and `privacy.md`, to accurately reflect confirmed two-way issue tracker sync, GitNexus over SSH, Gas City WSL & daily spend guardrails, full Web View SPA transport, and opt-in local agent cost log scanning
- Fixed rapid dialog close-and-reopen stacking/dismiss races (`Dialog.tsx`, `Popover.tsx`, `Menu.tsx`), Board keyboard focus when navigating straight from the left sidebar (`Board.tsx`), OpenSpec-off gating for agent run cost queries (`useWorkCosts.ts`), and WCAG accessibility issues in onboarding step controls, scrollable hook previews, the project switcher dialog, and inline markdown links
- **Explore & Build** no longer overwrites your proposal, design or tasks with generated stubs. Only real drafts are offered, only new files are ticked, and BeadSpec+ shows the differences and asks before it replaces a file
- Explore & Build only offers the local test driver, because real coding agents are not connected yet. Drafts now get your notes, decisions and answers, and these stay after a new run
- Removed **Choose how work is done**. It reported success but added no files and started no workflow. Choose a formula in **Send to Gas City** or in the **Formulas** tab instead
- **Costs** and **Progress** count only the Gas City runs of the open project, not those of the whole city, and open archived changes
- The result of a Dolt pull or push stays with its project when you switch to another one
- When many issues change at once, the lists follow within about a second instead of standing still until it is over
- **Live** loads the issue list only when an issue changed, which saves work in large projects
- Large projects need less work for the filters, the views next to the issue list and the suggestions of an empty pane
- **Expand sidebar** works in windows between 800 and 1023 pixels wide, and no longer changes the sidebar of wide windows
- **Costs** leaves out the invented amounts of the local test driver
- **View only** now also stops commands, formulas, Gas City, chat, worktrees and agent runs from changing a project. The buttons are disabled and say why
- The **Web View** opens in a browser again. It shows when the connection is lost, connects again by itself and then loads the current data
- The Web View now says that it only shows projects: buttons for changes are disabled there, and views without data say so instead of showing an error or an empty page
- **Needs you** no longer offers a comment box, choices and buttons that a View only project refuses, and the Web View no longer reports errors there for commits and Gas City, which it cannot read
- Rows of the issue list show whole labels only. In a narrow list, the cost no longer covers the priority
- On a phone, the number of items no longer covers the icon of **Needs you**
- Stopping the Web View ends all open connections. Commands that fail there now report the error
- `beadspec --server` no longer serves a `dist` folder it finds in the current directory; use `--dist`. `--idle-timeout` counts from the last use instead of from the start
- The session token of the Web View always comes from the random source of the system, also on Windows
- **Ready** in the multi-project overview now counts issues whose blockers are all closed
- **Issue tracker sync:** pull and push work with GitHub and GitLab, also from All commands. The preview lists the changes that `bd` prints and no longer says "already in sync" while changes are waiting. If it does not understand the output, it says so
- **Local cost logs:** Claude Code messages and cached or reasoning tokens of Codex are counted once, cache writes have their own price, and newer models have the right one. A model without a known price counts as unpriced
- **Local cost logs:** projects with the same folder name are no longer mixed, logs of other projects no longer use up the limit, and a refresh reads only what was added
- **Explore & Build:** a run ends when its agent ends, also if a background process keeps running. Git and OpenSpec commands that can change something, such as `git branch -D` or `git diff --output`, ask first
- **Live updates:** they go on after a short connection error or after another worktree of the same project is closed. BeadSpec+ no longer reads the whole journal again after an error, and reads the full issue list less often
- **OpenSpec tasks on SSH hosts and in WSL:** all task files are read with one command, and only for changes with linked issues. A host that does not answer no longer holds back live updates, and failed ticks are tried again. In WSL, a file that somebody edited in the meantime is no longer overwritten
- **SSH:** a host that hangs no longer blocks projects on other hosts
- Going back to a project while its last change was still running could close its new connection
- A `git` command that hangs no longer holds up the app while OpenSpec tasks are ticked

## [0.6.0] - 2026-12-26

### Added
- **Software Factory onboarding & Learn guide:** added a concise explanation of why teams need a software factory to First Setup (`TogetherStep`) and a dedicated **Software factories** section and help topic in **Learn** (with both Project Manager and Developer wording)
- **OLED black default theme:** BeadSpec+ now launches in true OLED black (`#000000`) by default across the desktop window, web app, demo, and documentation website (switchable anytime to Dark, Light, Cream, or System)
- **Full Web View SPA transport & expanded companion API:** wired `src/lib/ipcTransport.ts` and a lazy `WebCompanionBridge` so opening `/` on the loopback Web View companion or `beadspec --server` runs the full React app with session bearer auth and live SSE cache invalidation, alongside the `/observer` multi-project dashboard
- **Unified Work mode bar & optional Unified Work sidebar:** added a one-click inline `All | Focus | Ready | Board` switcher above the issue list and Board, plus an optional **Unified Work sidebar** switch in **Settings → Your view** to collapse all four into one `Work` sidebar item
- **Unified `ToolRuntime` & third-party adapter boundaries:** added `src-tauri/src/tool_runtime.rs` (normalized Local/WSL/SSH targets, TTL capability/flag probing cache, resilient JSON parsing, structured tool errors), isolated Radix UI, Lucide, `@dnd-kit`, fonts, and `@tauri-apps/api/core` behind internal adapters enforced by `thirdPartyBoundary.test.ts`, and split large backend/frontend modules (`web_companion/`, `commands/openspec/`, `commands/registry.rs`, `src/lib/ipc/*`, `FilterBar.tsx`)
- **`change_task_context` MCP tool & `// REQ-XXX-NNN` reverse-lookup:** exposes budgeted task context packs with live code and test traceability annotations in `beadspec-mcp`
- **OpenSpec change worktrees:** create, inspect, open in editor or folder, and safely remove a dedicated Git/Beads worktree (`change/<slug>`) per change with confirmation before removing uncommitted or unmerged work
- **Advanced mode option in Settings → Your view:** keeps everyday work clean by hiding power-user/diagnostics views (`Health`, `Activity`, `Memory`, `Code flows`, `Past sessions`), low-level Settings pages (`Integrations`, `Agent environments`, `Environments & Web View`, `Binary Paths`), and the top-bar `Dolt` sync pill unless Advanced mode is switched on (everything remains reachable via Command Palette and Settings search)
- **Opt-in local coding-agent cost & token ingestion:** strictly local read-only JSONL scanner for `~/.claude`, `~/.codex`, and OpenCode logs with bundled pricing table, toggled in **Settings > Coding agents** or **Costs** (off by default)
- **Confirmed two-way issue tracker sync:** preview-first **Sync…** workflow in the Issue Tracker view (`bd <tracker> sync --dry-run` → confirmed pull, push, or two-way sync) with conflict warnings and view-only protection
- **Gas City spend guardrails & WSL city support:** configurable daily USD cap with warning/exceeded banners, optional once-per-day auto-suspend (`gc suspend`), and WSL city discovery/command routing
- **Beads Dolt sync indicator & close merged orphans:** quiet **Dolt** pull/push status pill in the top bar (shown when a Dolt remote is configured) and a confirmed **Close merged orphans** batch panel in **Health > Checks**
- **Project-pinned tool versions & multi-host alignment:** reads `.beadspec-tools.json`, `mise.toml`, or `.tool-versions` to surface version drift in **Tools & Updates** with confirmed version-pinned alignment commands and multi-environment drift guidance
- **Cost analysis main view (`Costs`):** lazy-loaded top-level Planning view analyzing attributed spend, total tokens, prompt cache reuse, average cost per closed issue, and interactive question lenses (*Pricey & stalled specs*, *Token-efficient quick wins*, *Stuck & open burn*) plus status/type breakdowns
- **Cost & token usage across views and Progress dashboard:** aggregates Gas City run/city usage and BeadSpec+ agent run usage into a **Cost and tokens** summary card on the Progress dashboard, per-plan badges in Progress, OpenSpec Changes, and Epic Dashboard, per-change summary in Change Overview, and per-issue cost/token chips in the Task List, Task Detail panel, Board cards, and Needs You detail header
- **UX polish for Formulas, Activity Feed, and Memory:** unified **Formulas** with `PanelHeader`, `EmptyState`, `ErrorState`, and elevated template cards; upgraded **Activity Feed** rows with crisp foreground text, semantic source badges, `tabular-nums` timestamps, and expandable chevrons; grouped **Memory** notes into elevated surface cards and upgraded the Store dialog to visible labels and design-system inputs
- Clearer **Ruflo** onboarding, help, and documentation explicitly identifying **[ruvnet/ruflo](https://github.com/ruvnet/ruflo)** (formerly Claude Flow), disambiguating it from other tools named Ruflo, clarifying that it is optional and independent of Gas City, exposing an optional **Memory (Ruflo)** toggle in First Setup, auto-detecting `claude-flow`, and allowing any compatible shared memory CLI/adapter script in **Settings > Binary Paths > ruflo** (locally and inside WSL)
- **Agent run engine with local fake-agent harness:** normalized event streaming, Rust-enforced `plan_only` / `ask_before_write` / `workspace_write` permissions, configurable duration/budget/turn limits, clean process-group cancellation, and sanitized bounded run logs
- **OpenSpec Explore & Build view:** lazy-loaded Explore (chat + Notes, Open Questions, Decisions), Draft / Outline (preview and apply files), and Build (worktree run controls, approval prompts, Stop, or Gas City handoff) with opt-in confirmation required for external agents
- Generic **Choose how work is done** workflow picker covering Superpowers, Compound Engineering, gstack, BMAD, PR Pipeline (with unsafe formulas hidden), and Gas City Base, with a pre-launch project setup check and explicit confirmation before adding check files
- Additional tool actions in the action catalogue: Beads label rename (with undo), gate resolution (with confirmation), ephemeral step pruning (with dry-run preview), safe GitNexus `--index-only` re-indexing, and Ruflo memory deletion
- Shared `ViewFilterBar` in Gas City Agents, Mail, Orders, and Operations reports plus GitNexus symbol references, and named **Saved views** persisted per project and view
- Per-project permission levels (**View only**, **Normal**, **Full**) enforced in the backend and UI, defaulting remote SSH and shared-server projects to **View only**
- Per-project integration overrides in **Settings > Integrations** so OpenSpec, Gas City, GitNexus, Ruflo, Git and Issue trackers can be switched on or off per project
- Curated **Extensions** catalogue in **Settings > Integrations** with ecosystem filters, licences, verification dates, access scopes and command confirmation previews
- Unified **Environments & Web View** settings page listing local, WSL, `~/.ssh/config`, saved remote SSH hosts, and the demo environment with on-demand OS/arch/PATH health checks, loopback SSH port forwarding (`SshForward`), and remote GitNexus over SSH
- Opt-in **Web View companion server** bound strictly to `127.0.0.1` with per-session bearer token authentication, cross-origin rejection, HTTP/SSE transport shim, installable PWA manifest, and copyable Tailscale Serve / `ssh -L` commands
- Dedicated guide pages for **GitNexus** (index status, Code flows, Symbol page, and Impact) and **Large projects** (snapshots, virtualization, limits, Live Mode, and safe `bd gc --skip-decay` compaction)
- Automated documentation checks for internal links and images (`bun run docs:check-links`) and keyboard shortcut parity against `src/lib/shortcuts.ts`
- **Privacy** in the help and the guide lists every connection of BeadSpec+, what is sent and what switches it on. Automated tests fail on unreviewed hosts, network libraries or spawned commands
- **Credits** in Settings and Help lists earlier authors, bundled frontend packages and Rust crates, and integrated external tools with their licences and source links
- Automated licence check (`bun run licences:check`) and generated `THIRD-PARTY-NOTICES` validate bundled dependencies against `docs/developers/licences.md`
- **Past sessions:** searches earlier sessions of coding agents with CASS, a separate program that BeadSpec+ does not install. A guide explains what CASS reads and its licence, which excludes OpenAI and Anthropic. Off by default, and tested only with a simulated CASS
- **Set up all** in **Tools & Updates** installs missing tools and their prerequisites (Node.js, Git, Homebrew) in dependency order after showing every command, locally, in WSL and over SSH
- The top bar shows a quiet amber indicator when a required tool is outdated and opens **Tools & Updates** on click; a non-intrusive notification appears only when a tool is far behind or unsupported
- **Error log & diagnostics** in Settings > Binary Paths: writes warnings, errors and crashes to a rotating log file with personal paths and tokens removed, copies a sanitized diagnostics report, and opens the log folder
- **Checked task ticking over SSH:** closed Beads issues tick tasks in OpenSpec task files on SSH hosts with conflict checks, without removing existing ticks or overwriting concurrent edits
- Release workflow checks that `CI` and `Integration` succeeded for the commit before drafting or building, weekly and lockfile-PR security audit workflow, and `bun run deps:check`

### Changed
- Replaced the horizontal desktop view tab strip with a collapsible grouped left sidebar (`Work`, `Planning`, `Automation`, `Code`) that supports a persisted narrow icon rail, a slide-over drawer at narrow desktop widths, arrow-key and `F6` focus cycling, and a skip link
- Streamlined issue list rows to use a single accessible status glyph without duplicate status stripes or pills, tightened `FilterBar` control spacing, and aligned `TaskDetailPanel` spacing to design-system tokens
- Clarified First Setup and Learn with visible step progress cues and concise one-sentence context explaining what each step affects for both project managers and developers
- The **Gas City overview** starts with what needs you, then shows a map with one street per project and one house per agent, beads closed in the last hours, and an estimated per-session usage breakdown
- **Needs you**, **OpenSpec Changes**, and the **GitNexus** overview views use the shared header, toolbar, section, and spacing tokens
- Usage statistics and update checks for spawned tools (Beads, Dolt, OpenSpec, Gas City, GitNexus, Ruflo, GitHub CLI, Homebrew and npm) are switched off per command locally, in WSL and over SSH without changing your own settings
- Deduplicated Tauri plugin-store loads on startup, removed redundant initial writes, deferred idle chunk prefetching on WebKit, and lazy-loaded help prose so startup loads ~105 kB less JavaScript
- Eliminated no-op background refresh re-renders on the Progress view, single-passed core filter facet counts, deferred search updates with debounced URL replacement, lazily mounted Radix tooltips and closed issue menus, isolated the Needs-you badge, lazily rendered Learn detail panels, and virtualized large checklists and long lists
- Backend reads overlap OpenSpec file I/O with Beads snapshots, hash snapshot fields without intermediate strings, move response arrays without cloning, run store flushes off async workers, evict closed projects from activity caches, and limit `tokio` to the features used

### Fixed
- French AZERTY `Ctrl+-` no longer triggers `Ctrl+6` tab switching alongside zoom out
- Issue rows now show the record type badge (`gate`, `molecule`, `event`, etc.) for system items
- Unsaved-draft warnings when switching projects now name the affected issue(s) and ignore deleted issues
- Replaced remaining raw `String(error)` UI messages with formatted error messages, fixed the unguarded `useEffect` in `CommandPalette`, and enabled `react-hooks` lint rules
- Dragging a tab now targets the pane, slot or edge directly under the pointer, handles Escape cancellation, and reorders forward without off-by-one jumps
- Undo history cleanup now breaks ties by entry ID when multiple entries are recorded in the same millisecond
- Bulk archive and memory dialogs no longer label timed-out or unknown-outcome writes as failed
- Mutex poisoning and missing store parent paths no longer panic in backend commands, and `env_fix` PATH repair tests run without spawning an interactive shell

## [0.5.0] - 2026-12-24

### Added
- **All commands** of Gas City and OpenSpec: every command of `gc` and `openspec` with a form for its values, a label for what it can do, and a question before it changes something. Commands of packs are read from the city. Any command can be opened in a terminal instead
- **OpenSpec stores:** a project whose plans are in a store shows the changes and specs from there, and another registered store can be chosen. Stores can be created with Git and a remote address, registered from any folder, and deleted with their folder. Worksets open with every program that OpenSpec knows
- **OpenSpec in WSL and over SSH:** new changes, edits, archiving with a preview, setup and customizing work there, with the OpenSpec that is installed on that computer
- **Task files of custom OpenSpec workflows** are read like `tasks.md`: for the progress, the comparison with Beads, ticks and the import. Specs in subfolders, such as `identity/keys`, are listed
- **OpenSpec presets and lifecycle actions:** OpenSpec tools lists linked presets, links them from any source and updates them all. A form edits the lifecycle actions, and the overview of a change shows them. New change has a goal and a preset
- **A refused archive** names the reason and offers the next step: open the tasks or requirements, a prompt for an agent, or archive anyway. Clean up deletes old archived changes, and OpenSpec tools imports downloaded workflows
- **OpenSpec without Node.js:** Tools & Updates also offers the standalone installer of OpenSpec, and pnpm, Bun and Yarn. OpenSpec sends no usage statistics when BeadSpec+ runs it
- **Reload settings** in the menu of a city, with or without a restart of the sessions whose settings changed. A city whose folder is gone can be taken off the list with **Forget…**
- **Set up OpenSpec for one project or for all:** the form asks for the coding agents, the language and the workflows, and lists the old files that the setup deletes. It also shows which agents have instructions already, in WSL and over SSH too
- **Global settings of OpenSpec:** all settings with their current values, with the workflows in use ticked. Each one can be changed or set back
- **Documents of an OpenSpec change** can be written in BeadSpec+: create missing ones from their template, add delta specs, edit every document and the details of the change, such as its goal and workflow
- **OpenSpec workflows and project configuration:** all workflows with their templates in one list, a form for the project configuration, and a check by OpenSpec before a file is saved
- **Create a city** or add an existing one with a form. The new tab **Computer** controls the background service of Gas City and shows its log, the sign-ins of hosted services and the setting for usage reports
- **Doctor and Trace** in Health also work while a city is off. Doctor repeats single checks and repairs after a question. Trace has filters and records more about one agent for a set time
- **BeadSpec+ updates itself** on Windows (`.exe`), macOS and as an AppImage: it downloads the new version, checks its signature, and installs it after you agree. For other packages it shows the command or the download page
- **Chat from Slack and Discord** for Gas City: a setup in steps explains what it is good for and who can then write to the agents, and connects a city with Slack. Discord is set up in the same way, with several bots and channels. Off at first, in Settings > Your view
- **Gas City packs:** the new tab Packs lists the packs of a city and those of registry.gascity.com, with search. The page of a pack shows its agents, orders, formulas and commands, and what runs on the computer and when. Works without a city and, after the first time, without a connection
- **Packs can be added, updated, repaired and removed** in a city on this computer. Each change is first tried in a copy of the settings, then shown with the command, the changed files and what starts automatically. A change that does not work is taken back, and the last one can be undone
- **Packs from any address:** a city can also use packs from a repository address, a folder, a private repository and your own registries. Access entries for private repositories can be added and removed, and a token is written only into a file for your account
- **Settings of a city:** the new tab shows the runtime, event log, storage and patches of a Gas City, and the file or pack behind each value. They can be changed after a check in a copy, with undo
- **Publish a pack** has all options of Gas City, the account at the registry and the state of your publish requests
- **Open in editor** for files of plans, code changes and Code flows, at the right line. The editor is chosen the first time and in **Settings → Editor**. VS Code and Cursor also open files on SSH hosts
- **Copy prompt** for an OpenSpec change: a text to explore, draft or build it with any coding agent, with its files, open tasks and issues. It is shown before it is copied, and BeadSpec+ starts no agent
- **Try the sample project:** opens an invented project in the whole window, without any tool installed. It is in the setup, on the page without a project, on the page for a project that cannot be opened, and in the command palette. Nothing in it is saved
- The issue list shows each **workflow run** as one row with its progress. The row opens to show the steps, and a switch above the list shows every step separately
- Formulas with variables can be started from **Health → Formulas**: a form checks the values, and a preview lists the issues before they are created
- **Import to Beads** shows a preview of the issues, their labels and their order before it creates them. Tasks can be left out, the order can be changed, and changed or removed tasks are listed. The import can be undone
- **Changes since you last looked:** issues and plans that others changed have a dot, with what changed. The list can be limited to them, and all can be marked as seen. **Progress** says what was finished, started and added since your last visit
- **Board:** issues as cards in columns by status, assignee, priority or plan. Cards move by mouse, keyboard or menu, with undo. The tab is hidden at first for project managers
- Issues can be moved from one plan to another
- **More actions in the menu of an issue:** add a note, mark an issue as related to, a duplicate of or replaced by another one, and delete it. Notes are shown below the description
- **Undo for these actions,** with the message or `Ctrl+Z`, also after a restart. BeadSpec+ saves the affected issues in its data folder first, for up to 30 days. It asks before it deletes several issues, and where an undo is not possible or not tested yet, such as in WSL and over SSH
- **Send to Gas City:** hands an OpenSpec change or selected issues to an agent of a city. The issues, the agent's settings and the commands are shown first, then the progress
- **Gas City sessions:** what an agent says and shows in its terminal, with a field to write to it
- **Start a session** in Gas City from an agent or a provider, with a title, a first message, the model and the permission mode. A session can start over with an empty conversation, and its terminal opens in your terminal program
- **Gas City providers:** see which coding tools are signed in, open their sign-in, and choose the model, effort and permission mode for new sessions
- **Gas City agents and rigs:** create an agent with instructions, paused if you like, read its finished instructions, and see the reminders that wait for it. Add a project from a folder or a git address, and change its prefix, folder and database later
- **More in Gas City sessions, mail and activity:** older messages, the helpers of an agent, a stop button, archiving several messages at once, and the events of all cities on this computer
- **Control a city:** start, stop and pause a city, pause rigs and agents, put sessions to sleep or end them, and answer and write mail. What cannot be undone asks first
- **Gas City orders and workflow runs:** a timetable of the next 24 hours, run an order now, turn it on or off, and the steps of a run with a way to cancel it
- **Gas City work:** formulas can be created, checked, previewed, started and deleted, convoys can be created with a target branch and a merge method, orders take arguments, waits can be ended, and ended loops can be retried. Runs show their tokens and cost when Gas City reports them
- **Clean up in a Gas City** first shows what would be removed from runs, convoys, orders and databases. Deleting is a second step
- **All fields of an issue can be edited in the issue:** acceptance criteria, design, notes, due date, put off until, estimate, reference, parent and links. Empty fields are in the menu **Add a field**. Every change can be undone
- **Due dates** are shown in the issue list, in amber when they have passed. There is a filter for them, Progress lists what is overdue or due in the next 7 days, and overdue issues are in Needs you, where they can get a new date
- If somebody else changed the same field in the meantime, nothing is overwritten. Both versions are shown, and texts can be merged by hand
- **Clean up** in the OpenSpec view lists finished changes and archives several one after another, with a preview first and a result for each. It also lists open issues that look forgotten, with the reason
- **Import from a code scan:** creates issues from a SARIF file or from the TODO and FIXME comments of a project. You choose the findings first, and a finding that has an issue already is left out
- **Remote Gas City cities** can be added, removed and made the default. Contexts with a server name, a time limit, a credential provider, a helper with shell syntax or a local `http://` address work too
- **External conversations** of a city are listed with their messages, participants and routes. Adapters, agents and sessions are offered as choices
- **Set up GitHub** on the page of the GitHub pack: shows its services, opens its page for the GitHub App, and connects repositories and people with agents

### Changed
- Similar issues are found while you type a title even with spelling mistakes, in other languages and in large projects. Quick Capture shows them too
- **Search and filters** work the same in Progress, OpenSpec changes, Code flows, Reviews, Sessions and Worker findings as in the other views: filters with counts, Clear all, the number of results, sorting, and they stay after a change of view. Accents make no difference in a search
- The project is now called **BeadSpec+**, and its repository `BeadSpecPlus`. The app, its windows, the tray, the help and the docs show the new name. Files, folders and the installed app are still named `BeadSpec`, so updates and saved data are kept, and old links still work
- A new icon, **BS+**, in the app, its installers, the tray and the web pages
- The divider between the issue list and the open issue can be moved with the arrow keys
- **Flag for decision** is no longer in the header of an issue. Use **Ask a person to decide** in its menu

### Fixed
- Settings, projects and layout are saved atomically. If a file is damaged, BeadSpec+ keeps a copy and shows its location. Starting the app again brings the first window forward
- Long descriptions, designs and comments can be saved through Beads, including in WSL and over SSH
- When a command times out, BeadSpec+ stops its child processes and checks for changes before you retry
- OpenSpec shows how it checks for edits. It checks every 15 seconds over SSH or while a local file watch is unavailable
- The dependency graph stays readable when you return to an issue in a narrow window
- Starting a Gas City session from BeadSpec+ always failed, because the request did not say whether it was for an agent or a provider
- **Projects joined with `bd connect`:** comments, activity and questions are shown again, and checks that a shared Beads server does not have are no longer reported as failures. When the server refuses the token, BeadSpec+ shows where it goes
- **Parts that are off:** with OpenSpec off, no tasks are ticked in the plans. With Ruflo off, Sessions and Reviews are gone from Health, and Ruflo is not started for them
- **SSH projects** use tools in `~/.local/bin` and the folders of Homebrew, also when the host has them on `PATH` only in a terminal. A tool that was installed from BeadSpec+ is found without a restart
- **Tools & Updates** says when nothing shows where the copy of a Linux package gets new versions, and reads the package sources of Fedora and openSUSE
- **Tools & Updates** says when a tool is there but does not work, for example without Node.js, in place of showing a wrong version
- Issue IDs in the output of a check or a formula are links for every ID prefix, and the ID of a child issue opens the child instead of its parent. Words such as `UTF-8` are no longer links
- Open tabs, their close buttons and the title of an issue can be used with the keyboard
- **Accessibility:** names, lists, links and small buttons in the setup, Learn, Progress, OpenSpec, Code changes and the agent environments are fixed after a check of every view against WCAG 2.2 AA. The bar of the issue counts is only a picture now; the numbers next to it filter
- **OpenSpec archive preview** works when the project links presets from another folder. **Update instructions** lists what OpenSpec would ask and passes on the answer, or opens the update in a terminal

## [0.4.2] - 2026-12-24

### Added
- **Tools & Updates** also covers Dolt, Ruflo, GitHub CLI, the coding agents and the agent environments, including Orca. Several tools can be updated one after another, with a warning if a tool is running, a main version changes or the version of Beads was not tested. Copies from npm, Bun, pnpm and Yarn can be set back to the previous version. New versions can be checked once a day; this is off at first
- New versions of BeadSpec are shown with their changes and a link to the download page

### Changed
- The setup page of a missing tool uses the same install commands as Tools & Updates. Ruflo can be installed from it
- BeadSpec opens in a window of 1280 by 800 instead of 800 by 600, or smaller if the screen is smaller. A size you chose stays

### Fixed
- **Quick Capture shortcut:** the old shortcut keeps working when the new one is invalid or used by another program
- **Binary Paths** in Settings shows a message when a path does not lead to a program, or on Windows to a file that Windows cannot start. Spaces around a path are ignored
- **Tools & Updates** recognises npm installs behind a linked Node.js folder on Windows, and keeps the list and the results when looking for the tools again fails
- **Dependency graph:** cards react to the mouse. Before, only the keyboard could open an issue from the graph
- **Narrow windows:** below a width of 800 pixels, All, Focus and Ready had no issue list. They now show the list, and an open issue in its place. The button Back to the list and the Back key return to the same place in the list. This also helps at a high zoom
- The Needs you tab and the links to issues in Gas City have accessible names that match the text they show, for speech input
- New and changed plans keep appearing after a switch between Git branches that replaces the folder of the plans at once

### Security
- The last two Rust libraries with a known vulnerability are removed, together with code that nothing used any more

## [0.4.0] - 2026-12-24

### Added
- **Needs you:** a list of questions, decisions, stuck or failed work, Gas City mail, and finished work whose issue is still open. Entries can be answered, handed back or put off there
- **Coding agents:** Claude Code, Codex, OpenCode, Antigravity and Pi can be set up in Settings with a skill and the new MCP server `beadspec-mcp`. Agents can read and change issues and read OpenSpec changes, but not delete anything. Changes to an agent's configuration are shown before they are written. An agent can open an issue or a change in the BeadSpec window if this is allowed in Settings
- **Issue trackers:** compares Beads issues with Linear, Jira, GitHub or GitLab, and lists what is missing or different. Read-only and off by default
- **Guide to connect an issue tracker**, in the setup, Settings, the help and the documentation: Linear, Jira Cloud and Data Center, GitHub.com, ghe.com and Enterprise Server, GitLab.com, Dedicated and self-managed. It covers the token and its rights, the address, environment variables, copying issues with `bd`, and the causes of errors
- **Agent environments:** compatibility notes for Herdr, OpenChamber, T3 Code, Paseo, Rex, Paradev and Orca, and buttons to open a project in them. For an issue, Orca creates a worktree without an agent. Off by default
- **Notifications** in the app when an issue or a plan is finished while Live Mode is on
- **Stuck Gas City agents:** tasks that an agent does not start or finish are listed with the likely causes and what to do. Repeated mail is grouped
- **Tools & Updates:** Beads, OpenSpec, Gas City and GitNexus can be installed, updated and removed on this computer, in WSL and over SSH. Each command is shown first and has to be confirmed
- Parts of the app, such as OpenSpec, Gas City and the code views, can be switched off. Projects without Beads can be opened
- **Every tab can be hidden:** the views of the navigation, the tabs in an issue and the tabs in Health, in Settings > Your view or with a right click on the tab. The message offers Undo, and the command palette still opens hidden views and tabs of Health
- **A setup page for every missing tool:** OpenSpec, Gas City, Code flows, Impact, Memory, Sessions, the issue tracker and the issue views now show the same page when their tool is not installed or not set up in the project. It says what the tool is for, lists the steps with the finished ones ticked, and names what it changes. The commands fit this computer, WSL or SSH
- **Help** (`F1`) with search, keyboard shortcuts and explanations of the tools and their terms. Available offline
- **Learn:** explains what each tool does and how they work together, with step-by-step introductions to Beads, OpenSpec, Gas City, GitNexus, issue trackers and coding agents. The steps are done in a separate sample project. Available offline, with separate texts for project managers and developers
- **First setup** for project managers and for developers: your role, how the tools work together, a project, the tools it needs and the parts you want. Every step can be skipped, and you find it again in Settings, the help and the command palette. If you used BeadSpec before, it does not open automatically
- **Add a project** in one dialog: from this computer, WSL, SSH or Gas City. BeadSpec checks the folder before opening it, says what is wrong and what to do, and can set up Beads in an empty folder after showing the command. It never accepts an unknown SSH host for you and never asks for a password
- **Two more themes:** OLED black (the dark theme on pure black) and Cream (light, on a warm background)
- **New issue form** in the main window, with description, type, priority, assignee, labels, parent and OpenSpec change. Drafts are kept, and issues with a similar title are shown
- **Command palette:** reaches every view, setting and issue action, shows what you used last, and says why something is unavailable
- **Change several issues at once**, with a preview, progress, a result per issue and a retry for what failed
- **Undo** for changes to issues, from the message or with Ctrl+Z (Command+Z on a Mac). It skips issues that were changed again since then
- A menu for each issue (right click, or `.`), and keys for priority, assignee, labels, description and comments
- **Code changes:** issues and OpenSpec changes show their commits and pull requests, the reason each one is linked, and the changed lines. Commits work offline; pull requests need the GitHub CLI. Changed functions link to their impact and code flows in GitNexus

### Changed
- New README, project description and screenshots
- **Less work for the interface:** the code loaded at the start is 1.0 MB instead of 2.6 MB, and views and dialogs are loaded after it. In the large sample project, typing ten letters in the search renders 2,800 components instead of 10,900, and scrolling through the list renders 400 instead of 4,900
- **Settings** has a page for each topic, a list of them and a search, in place of one long list. The roles are now called "For project managers" and "For developers"
- **Progress** works in hours: periods of 1 hour, 6 hours, 24 hours, 7 days and 30 days, the pace per active hour, the median time from start to close, and an estimate in active hours in place of a date. Work in progress is marked after 4 hours without a recorded change instead of 7 days, also in Needs you
- **Put off until** also offers 1 hour and 4 hours
- **Working on now** in Progress uses the colours of the theme, with an outline and a larger heading, in place of a bright blue box
- **Memory** lists the notes under the title of their issue or plan, with their kind, first line and date, and has a search and filters, in place of raw keys
- **Health** says what each check found and which issues are affected, and Sessions names what is known about a session. The original output opens on demand. Worker findings has its own tab
- New installations start with the dark theme instead of following the system. A theme you chose stays
- Quick Capture shows the project it adds to, and keeps your text when you close it or saving fails
- The list of commits moved from the Activity tab to the new Code changes tab

### Fixed
- The entry in the system tray has an icon
- Closing the main window ends BeadSpec on Windows and Linux, with the `bd serve` processes it started. Before, it went on without a window, and **Open BeadSpec** in the tray did nothing. On macOS the window is hidden, and the Dock icon and the menu bar icon show it again
- When the project of the last session cannot be opened, one page says why, what to do next and lets you try again. Before, a short message disappeared and the window said that no project was open
- Progress and its status report no longer count work as postponed, or what depends on it as stuck, when the date until which it was put off has passed
- Health says that a check is not available when Beads does not have it for the kind of database, in place of a red failure
- When every issue is closed, the list says that everything is finished and offers the closed issues. Before, it said that nothing matches the filters
- Plan documents open in a project without Beads
- New plans appear without a refresh when OpenSpec was set up while the project was open
- Rows of tabs no longer show a small vertical scrollbar on Windows
- Health no longer shows a green tick when `bd doctor` gave no answer, and no longer stops after switching projects
- **Memory shows the notes of the open project.** Before, BeadSpec read the notes of the home folder, so related memories, trajectories, reviews and validation history were missing too. Notes that BeadSpec kept in the home folder are under **Home folder** in the Memory view
- Notes open with their full text and show when they were saved. New keys use commas, because current Ruflo refuses `|`, and a note that could not be stored says why
- BeadSpec no longer starts Ruflo every 3 seconds for each project, and no longer leaves Ruflo daemons running
- "Create new task" in the command palette works
- Commits and branches of an issue no longer include those of issues with a similar ID, such as `app-1.10` for `app-1.1`
- **Ticked tasks whose issue is still open** are shown in the overview of an OpenSpec change and in the issue, with a link to both and a button that closes the issue. Before, they were not shown. BeadSpec still never removes a tick
- Commands in WSL and over SSH end there too when BeadSpec stops waiting for them
- Formula names that `bd` would read as an option are refused
- When a dialog closes, the keyboard focus goes back to where it was
- After switching projects, no change or memory filter of the last project stays open
- Links to the guide open the pages of this repository
- A dragged tab shows its title instead of its ID
- Closing a project no longer ends the database process that another BeadSpec window, its MCP server or your own `bd serve` still uses
- Unsaved edits and comments in an OpenSpec review, the text of a new change and the title in Quick Capture survive a restart. A title that could not be saved stays in its field
- **MCP server:** a project on another machine or in WSL can no longer lead an agent to the issues of an unrelated folder there. Before, only projects on this computer were checked
- **MCP server:** of two answers to a question at the same moment, only the first is saved
- **MCP server:** linked change folders of another project are left out of the list of changes

### Security
- Tauri 2.13.1 and current Rust libraries fix known vulnerabilities, among them one that let a window of the app read data meant for another window (GHSA-w28w-mhc8-qvjv). The unused updater, which pointed to the original project, is removed

## [0.3.0] - 2026-12-23

### Added
- **Gas City view:** see whether a city runs, who works on what, what needs you and what is stuck, with a "What is Gas City?" page that explains the terms. It only reads; it changes nothing in your city
- **Progress view:** how complete your plans are, what is stuck, what can start next and what is being worked on right now
- **OpenSpec review:** accept or comment on each requirement with word-by-word differences, browse specs, create and archive changes
- **Live Mode:** refreshes issues and specs every 5, 15 or 30 seconds, and pauses while the window is hidden
- **Projects inside WSL** can be opened from the Windows app
- Shared filters with search, menus and dates, first in Activity, Formulas and OpenSpec
- A switch in the issue list that shows Beads' own system records

### Changed
- Large projects load much faster: opening 200 imported OpenSpec changes takes one issue list request instead of about 20,000 requests, and long lists only draw what is visible
- Ready shows exactly what Beads calls ready
- Descriptions and comments are edited as plain markdown with a preview; the slash menu is gone
- New calm colours that are readable in the light and the dark theme, and the Inter font now loads on every system
- GitNexus 1.6 is supported. Indexing no longer edits project files, and nothing is downloaded without asking

### Fixed
- Editing a description or sending a comment no longer removes parts of the text, and unsent text and answers are kept when saving fails
- Setting an issue back to Open works for in-progress, blocked and deferred issues
- `tasks.md` ticks the right task, never removes a tick, and importing again creates no duplicates
- Links open issues from every view, and keyboard shortcuts work on all systems
- P0 issues no longer disappear when grouping by priority
- The project list is filled on Windows and shows each project once on macOS
- Tool calls no longer open console windows on Windows
- Background database helpers are stopped with the app, and the OpenSpec path from Settings is used

## [0.2.0] - 2026-12-21

See the [README of that version](https://github.com/danmarc247/BeadSpecPlus/blob/v0.2.0/README.md#whats-new-in-020) for a full explanation. Items marked *(upstream)* come from boardthatpowder/BeadSpec work completed after 0.1.4.

### Added
- SSH projects: open a remote Beads checkout with an `ssh://` address, browse and validate its OpenSpec changes, and import tasks into the remote ledger
- Gas City: open Beads-backed rigs, including HTTP attachments, and discover a remote city's rigs
- On-demand Apple Silicon macOS test build
- Activity feed, epic dashboard, memory browser, process browser, session snapshots, captured reviews and worker findings *(upstream)*
- OpenSpec documents in workspace tabs, validation history, paused-issue indicators and branch/worktree mismatch warnings *(upstream)*
- Light theme and a System/Light/Dark setting *(upstream)*
- Opt-in live updates through the Beads journal, and connection status in Health *(upstream)*

### Changed
- **Breaking:** Beads 1.3 or newer is required; Gas City rigs and HTTP attachments need 1.4.1 *(1.3 requirement: upstream)*
- Issue data uses the Beads HTTP API and native `bd` commands instead of SQL queries *(upstream)*
- OpenSpec validation and task import use the `openspec` and `bd` CLIs instead of Ruflo
- Task import can be run again after an interruption without creating duplicates
- Unified status colors, redesigned issue rows and progress bar, and accessibility and motion improvements *(upstream)*
- macOS releases are Apple Silicon only
- Git worktrees use Beads' built-in workspace discovery instead of symlinks

### Fixed
- OpenSpec tasks with three-part numbers such as `1.2.3` are recognized
- Closing a blocked issue names the issues that block it when `bd` handles the close
- Journal startup coverage and the scope of task relationship reads *(upstream)*
- Strict Clippy errors on current Rust

## [0.1.3] - 2026-05-13

### Fixed
- OpenSpec Changes card now counts Beads progress server-side, so deferred, blocked, and closed issues are no longer silently dropped by the global UI status filter. The `imported → ID` pill also survives the status filter.

## [0.1.0] - 2026-05-11

### Added
- Task list with grouping, filtering, and virtualized rendering
- Dependency graph (React Flow + Cytoscape.js)
- Smart views — saved filtered queries
- Velocity / burndown charts (Recharts)
- OpenSpec change browser — view in-flight specs from inside the app
- Quick capture window — global shortcut for fast issue creation
- System tray with popover
- Dolt server self-recovery dialog
- Real-time sync via `dolt_log()` polling
- Markdown description editor (TipTap)
- Keyboard shortcuts throughout (platform-aware Cmd/Ctrl)
- Settings — `bd` binary path override, density, theme
- Multi-project support — one Dolt pool per project path
- Cross-platform installers — macOS (universal), Windows, Linux

[Unreleased]: https://github.com/danmarc247/BeadSpecPlus/commits/main
[0.5.0]: https://github.com/danmarc247/BeadSpecPlus/releases/tag/v0.5.0
[0.4.2]: https://github.com/danmarc247/BeadSpecPlus/releases/tag/v0.4.2
[0.4.0]: https://github.com/danmarc247/BeadSpecPlus/releases/tag/v0.4.0
[0.3.0]: https://github.com/danmarc247/BeadSpecPlus/releases/tag/v0.3.0
[0.2.0]: https://github.com/danmarc247/BeadSpecPlus/releases/tag/v0.2.0
[0.1.3]: https://github.com/boardthatpowder/BeadSpec/compare/v0.1.0...v0.1.3
[0.1.0]: https://github.com/boardthatpowder/BeadSpec/releases/tag/v0.1.0
