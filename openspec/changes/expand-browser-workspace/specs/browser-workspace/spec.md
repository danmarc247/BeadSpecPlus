## Purpose
Make everyday issue management possible from a browser connected to WSL.

## ADDED Requirements

### Requirement: Issue lifecycle
A project editor SHALL be able to create and triage individual issues subject to the desktop policy.

#### Scenario: Authorized work
- **WHEN** an editor creates an issue and changes status, priority, assignee or labels
- **THEN** the project reflects each accepted edit and reports stale conflicts

#### Scenario: Wrong grant
- **WHEN** a reader or an editor for a different project attempts a write
- **THEN** no issue changes

### Requirement: Browser navigation
The browser SHALL offer working views and explain how to open a project.

#### Scenario: First visit
- **WHEN** no project is selected
- **THEN** the browser explains selection and host discovery without requesting native setup

#### Scenario: Unsupported tools
- **WHEN** a tool cannot run in this browser session
- **THEN** primary navigation omits its unavailable view

### Requirement: Project metadata
Git, Gas City and saved cost summaries SHALL be restricted to project roots supplied by the host. No command execution, prompts or credentials are exposed by these reads.

#### Scenario: An observer adds a folder
- **WHEN** a browser adds another folder to its observer list
- **THEN** the folder does not gain access to scoped metadata

#### Scenario: Opening the server without a private link
- **WHEN** a visitor opens Web View without credentials
- **THEN** the page explains where to get access on WSL, Linux and desktop, and keeps pasted private URLs out of authentication requests

### Requirement: Browser issue lookup
Web View SHALL use desktop issue ranking, duplicate suggestions and dependency summaries for host-authorized projects without granting writes.

#### Scenario: An editor creates a child issue
- **WHEN** an editor types a title and searches for a parent
- **THEN** the browser shows similar issues and allows selection by title or ID

#### Scenario: Reader inspects related work
- **WHEN** a reader searches or opens linked issues
- **THEN** the results are limited to the requested authorized project and include the same dependency links as desktop

### Requirement: Portrait workflows
Web View SHALL share its project workflows with desktop and keep core actions reachable at iPhone portrait widths.

#### Scenario: Touch navigation and editing
- **WHEN** a user signs in, chooses a project and opens a form in portrait
- **THEN** the user can navigate, search for a parent and submit the form without horizontal page scrolling

### Requirement: Shared command transport
Both clients SHALL use the same generated command arguments and result shapes. Web View SHALL only transmit supported operations to the same origin.

#### Scenario: An unsupported desktop operation is requested
- **WHEN** a browser calls a desktop-only command
- **THEN** the browser reports that the operation is unavailable without sending its arguments

### Requirement: Browser session boundary
Web View SHALL mount the workspace only after authentication, and remove cached queries and open workspace UI on disconnect or session refusal. Locally saved drafts SHALL survive disconnect.

#### Scenario: An editor reconnects as a reader
- **WHEN** an editor disconnects and enters a reader token
- **THEN** the login page has no workspace or active shortcuts, the new session checks access again, and the previous editor controls stay unavailable

### Requirement: Narrow browser navigation
In a narrow Web View, opening an issue from its list SHALL make the list reachable with browser Back. Forward SHALL restore the detail within the same project. Hidden tabs SHALL stay out of list URLs. Repeated tab changes SHALL reuse the detail history entry.

#### Scenario: Return to the same results
- **WHEN** a reader opens an issue from a filtered list and navigates Back
- **THEN** the list retains its filters and position, and reloading the list does not open a hidden issue

### Requirement: Current issue search results
Issue search SHALL prevent selection of results belonging to a previous query while the new query is pending.

#### Scenario: Quickly replacing a search
- **WHEN** an operator replaces a query before the next response arrives
- **THEN** previous matches are unavailable for selection

### Requirement: Browser issue capabilities
The issue panel SHALL offer only available tabs. The browser SHALL preserve the project Git summary without exposing desktop-only code changes or GitNexus impact.

#### Scenario: An editor inspects an issue on a phone
- **WHEN** a project has Git and GitNexus enabled
- **THEN** the browser shows Details, Dependencies and Activity by default and omits Code changes and Impact

### Requirement: Refresh a large workspace
Desktop and Web View SHALL check the active Beads project revision on manual refresh. They SHALL reuse valid issue lists only when the server confirms the same positive revision. Refresh SHALL still recheck other data, including project permissions, and coalesce concurrent manual requests.

#### Scenario: Another project changes
- **WHEN** a connected browser receives a project update and the active project's issue revision has not changed
- **THEN** its current issue list stays in memory while the project overview and other active data refresh

#### Scenario: The connection resumes
- **WHEN** an event stream connects again or the revision is unknown
- **THEN** the browser refreshes all active queries, even if a restarted server reuses a previous revision number

#### Scenario: An operator waits for refresh
- **WHEN** a refresh starts from the Web View bar
- **THEN** a single Refresh button shows progress without shifting nearby controls and accepts another tap after completion

### Requirement: Browser triage in Needs you
A granted editor SHALL be able to resume blocked or deferred issues, bring deferred issues back early and close finished work in Needs you. The shared single-issue checks SHALL apply. Readers SHALL have no project writes. Force, release, changing due dates, putting off and undo SHALL remain unavailable in Web View.

#### Scenario: An editor sees stale work
- **WHEN** another actor changes blocked work before the editor resumes it
- **THEN** the browser reports the conflict without retrying or forcing the change

#### Scenario: A reader opens an issue
- **WHEN** a reader opens blocked or finished work
- **THEN** the browser explains the item without offering a project write

#### Scenario: Another person reschedules deferred work
- **WHEN** a person tries to resume work in Needs you after its deferral date changed
- **THEN** the server preserves the new date and reports a conflict

### Requirement: Hidden start pane
When a narrow window shows the issue list alone, the empty start pane SHALL NOT request Ready suggestions or its Git summary. Existing tabs and unsaved edits SHALL stay mounted.

#### Scenario: A narrow window becomes wide
- **WHEN** a person expands a list-only window enough to see the empty detail pane
- **THEN** the start pane requests suggestions and shows them alongside the issue list

### Requirement: Shared embedded reads and personal replies
Desktop and Web View SHALL avoid scanning comments for personal replies without a configured Beads actor. Reply caches SHALL be scoped to both project and actor. Pure embedded count, configuration and reply queries SHALL use read-only mode. Ready and write commands SHALL retain their existing behavior.

#### Scenario: An unnamed server reads Needs you
- **WHEN** a project connection has no actor
- **THEN** personal replies are empty without reading the issue list or comments for this query
- **AND** ordinary comments remain available in issue details

#### Scenario: Refresh overlaps an initial load
- **WHEN** a forced revision check waits behind a successful full database check covering the same writes
- **THEN** it shares the result
- **AND** a journal-only refresh does not replace the required database check

### Requirement: Predictable project picker
The shared picker SHALL clear its filter and highlight on selection or dismissal. Compact project rows SHALL provide touch targets at least 44 CSS pixels high.

#### Scenario: Focused project selection
- **WHEN** a user presses Enter on a focused project button
- **THEN** the picker opens that project even if the search highlighted another result
- **AND** opening the picker again shows all available projects

### Requirement: Portrait WebKit regression coverage
The browser workflow suite SHALL run in WebKit with an iPhone portrait profile that accounts for browser controls, alongside the existing Chromium tests.

#### Scenario: Phone workflows on a smaller visible viewport
- **WHEN** a user signs in, navigates issue history, switches projects or creates a child issue by touch
- **THEN** the relevant actions remain reachable and the form fits when the visual viewport shrinks
- **AND** the tests use isolated projects and disposable credentials without saved traces

### Requirement: Copy sign-in instructions without credentials
The sign-in screen SHALL let users copy the displayed reader and editor commands using the same control as the desktop. Copying instructions SHALL NOT read or copy the entered token, execute a command or start a connection.

#### Scenario: Clipboard access is unavailable
- **WHEN** a user tries to copy a sign-in command and the browser denies clipboard access
- **THEN** the command remains selectable with visible guidance, including on narrow screens

### Requirement: Readable OpenSpec change cards
Desktop and Web View SHALL keep the change name, status, saved cost and age readable on narrow cards. Web View SHALL omit desktop-only tool, validation, creation and import controls from the Changes list.

#### Scenario: An imported change on a phone
- **WHEN** a reader opens Changes at 390 CSS pixels with a saved cost and an imported epic
- **THEN** the name has visible text and the cost and age do not overlap
- **AND** the toolbar offers no actions to create, import or validate changes

### Requirement: Recheck the issue revision on browser resume
When Web View becomes visible, it SHALL verify the project revision before downloading a stale full list. Only a valid list with a matching positive revision may be reused. Server reconnects SHALL still invalidate active data.

#### Scenario: Returning to an unchanged list
- **WHEN** a browser tab becomes visible after the list freshness period, with or without a focus event
- **THEN** the browser checks the revision and keeps the current list if it matches
- **AND** a changed, unknown or failed revision check reloads the active list

### Requirement: Read local OpenSpec change documents
Readers and editors SHALL be able to open a proposal, design, tasks or delta spec from a host-approved project's active or archived change. The browser SHALL load one Markdown document at a time without requiring personal review data, agent commands or the full issue list. Review decisions remain on desktop.

#### Scenario: Reading a plan on a phone
- **WHEN** a person opens a plan, selects another document, then returns to Changes
- **THEN** the selected document has a shareable location without a token and the previous list remains available

#### Scenario: A document outside the approved folder
- **WHEN** a request names a project added only by a browser, a hidden file, a non-plan file, a linked path or a path outside the named change
- **THEN** the server refuses the read without returning file contents

### Requirement: Portrait installation guide
The promotional website SHALL keep the Web View screenshots and the copy controls for installation commands within the visible width on phones.

#### Scenario: Reading the Web View section on a small phone
- **WHEN** a visitor opens the landing page at 320 or 390 CSS pixels
- **THEN** the phone gallery and the command cards fit their container without clipping

### Requirement: Reliable focus after choosing an issue field
The shared issue form SHALL open the chosen field after the add menu finishes returning focus. Closing the menu without choosing a field SHALL leave the form unchanged.

#### Scenario: Focus under load
- **WHEN** a person chooses Design and the menu takes longer than usual to close
- **THEN** the Design editor receives focus and Escape dismisses an empty field

### Requirement: Linked issues in plan documents
Desktop and Web View SHALL offer linked issues in projects with Beads. The reader SHALL request the plan label only on demand and allow search, hiding closed issues, description previews and opening an issue.

#### Scenario: Preview an archived plan's issue
- **WHEN** a reader chooses Linked issues in a dated archive and expands a result
- **THEN** the query uses the original slug, the description loads for that issue and closing the preview keeps the document open without downloading the project issue list

### Requirement: Read a plan from an issue
A collapsed issue OpenSpec section SHALL defer its requests. In Web View, expanding it SHALL use the project's change summaries, display available documents and task counts, and avoid validation, history and file probes. An active plan takes precedence over archives with the same slug. If only archives match, the reader SHALL identify each by its dated name.

#### Scenario: Follow an archived plan from an issue
- **WHEN** a reader expands OpenSpec on a linked issue and selects a listed document
- **THEN** the browser reads only the selected document by its listed name and Back restores the issue

### Requirement: Browser cleanup review
Both browser roles SHALL be able to review finished, nearly finished and archived plans in bounded lists. The review SHALL omit desktop validation, agent prompts, archive and deletion controls, and bulk issue actions. Loading all issues to review potentially forgotten work SHALL require an explicit choice.

#### Scenario: Check an older plan
- **WHEN** a reader filters archives by age, opens a plan, switches documents and returns to Clean up
- **THEN** the archive filter and page remain selected and no project issue list has been requested

#### Scenario: Review an overlooked issue
- **WHEN** a person chooses to load the issue review in a Beads project
- **THEN** Web View shows why each issue was flagged and can open the issue individually

### Requirement: Reuse the visible issue list
Web View SHALL share an active successful issue list with later consumers without a second full download based on age alone. An invalidated or failed query and a stale list that becomes active again SHALL retain normal refresh behavior.

#### Scenario: An issue panel mounts after the list has aged
- **WHEN** another consumer mounts after 30 seconds while a browser list is still active
- **THEN** it uses the visible data and the next revision change can still refresh the list

### Requirement: Touch actions on the Board
On phones the shared Board SHALL offer an explicit action menu for each individual issue. That button SHALL target only its own card, regardless of other selections. The column tabs, action buttons and return control SHALL provide 44-pixel touch targets. The phone Board SHALL omit inactive folding controls and show available issue costs.

#### Scenario: An editor updates one card
- **WHEN** a granted browser editor chooses a different status in a card's menu
- **THEN** only that issue changes, the Board stays visible and the issue appears in its new column

#### Scenario: Refuse unsupported edits before a write
- **WHEN** a browser reader tries a direct status shortcut or a Board move, or an editor tries a bulk, plan or deferred move
- **THEN** the app sends no mutation and makes no optimistic change

### Requirement: Touch actions in issue lists
On phones, All, Focus and Ready SHALL provide separate 44-pixel targets for selection and individual actions aligned with the issue above any readiness note. The title SHALL have its own line with the status icon, with priority among the facts below.

#### Scenario: An editor acts on a checked issue
- **WHEN** an editor taps the actions button beside one of several selected issues
- **THEN** the menu applies only to that issue and leaves the list open

#### Scenario: Reader status shortcut
- **WHEN** a reader taps the actions button or presses Space on a list row
- **THEN** no status choices are offered and no change is sent

### Requirement: Phone search and filters
The shared list and Board toolbar SHALL keep all four work modes, search and issue creation visible at 320 pixels. Work modes and phone toolbar buttons SHALL have at least 44-pixel targets. A Filters button SHALL reveal the existing filters and grouping or column controls and indicate active filters when collapsed.

#### Scenario: Refine a filtered list
- **WHEN** a reader or editor picks a priority, collapses the controls and clears a search using the search field's button
- **THEN** the priority remains selected, the search regains focus and the matching rows return

#### Scenario: Change work modes
- **WHEN** a phone user opens the Board filters
- **THEN** Columns is available in place of Group and New issue remains disabled for readers

### Requirement: Reach issue tabs and labels on small screens
A phone SHALL show a searchable label dialog with a count of visible labels, without rendering all chips in the header. Readers SHALL have no label mutation controls. A granted editor SHALL be able to submit or cancel by touch and remove a label after choosing to edit. A rejected addition SHALL preserve the draft. The header SHALL leave room for the tabs and content even with many labels.

#### Scenario: An editor manages labels
- **WHEN** an editor searches the labels of an issue, adds a new one and removes it
- **THEN** only that issue changes, the count tracks visible labels and an empty or duplicate label sends no write

#### Scenario: A reader checks a busy issue
- **WHEN** a reader visits Dependencies and Activity on a phone
- **THEN** a virtualized dependency list measures the rendered rows so they do not overlap, and Web View omits desktop-only linking instructions and Dolt revision requests

### Requirement: Browser issue references
Web View SHALL hide the desktop-only Add a field command and let a user follow an existing HTTP or HTTPS issue reference in a separate tab without sending a referrer or retaining an opener. Other references SHALL remain text.

#### Scenario: An issue links to another site
- **WHEN** a browser reader or editor views the reference
- **THEN** the page shows a link without contacting the destination automatically or invoking the desktop opener

### Requirement: Read long discussions and send comments safely
The issue details, activity and Needs you conversation SHALL share history reads and render at most 20 entries per page, starting with recent entries. Details SHALL let users filter a long discussion by author or text. Page navigation SHALL keep chronological order and Activity SHALL support comparisons across pages. Paging and filtering SHALL use the history already loaded.

#### Scenario: Read a long discussion on a phone
- **WHEN** a reader searches a discussion and pages through its activity
- **THEN** long text fits the viewport, the reader sees neither a composer nor a saved editor draft and earlier comments remain reachable

#### Scenario: Submit from an editor
- **WHEN** an editor sends a comment and opens the issue again before the response arrives
- **THEN** another send is disabled while the first is pending and success clears only the submitted draft

#### Scenario: The host does not confirm the comment
- **WHEN** sending fails
- **THEN** the unsent text remains, the editor can check the latest comments without posting again and the app does not automatically retry the write

### Requirement: Find issues in a dependency list
Desktop and Web View SHALL filter all shown dependency branches by title or ID and optionally hide closed issues. Filtering SHALL keep matching descendants, show counts, allow clearing both filters and require no additional reads. On failure the view SHALL retain the last successful dependency snapshot for this project and issue and offer retry.

#### Scenario: Search outside the rendered rows
- **WHEN** a reader searches for an offscreen issue in a long dependency list
- **THEN** the matching row is reachable, and clearing the filters restores all loaded rows

#### Scenario: Expand while offline
- **WHEN** a request to expand a branch fails
- **THEN** earlier rows remain readable and retry can display the requested branch

### Requirement: Copy an issue reference without a keyboard
Desktop and Web View SHALL offer the ID, plain text, Markdown and a BeadSpec+ reference from the issue header to readers and editors. The values SHALL use only the issue ID and title. Desktop click and Shift-click on the copy icon SHALL keep their existing formats. When clipboard access is unavailable the app SHALL offer selectable text.

#### Scenario: Copy on a phone
- **WHEN** a reader taps the issue ID and chooses a format
- **THEN** the app copies the displayed format without requesting a project change or including browser session information

#### Scenario: Clipboard access fails
- **WHEN** the clipboard is missing or denies a copy from the header or issue actions
- **THEN** the exact text remains available for manual copying without a false success message

### Requirement: Inspect the active Git checkout from Web View
When Git is enabled, Web View SHALL let readers and editors inspect the active project's branch and short commit from the project picker on demand. The picker, issue panel and start pane SHALL share project-scoped summary reads. The picker SHALL distinguish detached HEAD, unavailable information and failed requests and allow refresh or retry. This feature SHALL NOT request desktop Git commands or read the other projects in the picker.

#### Scenario: Open a list before the first resize callback
- **WHEN** a phone opens All and selects an issue without branch labels
- **THEN** the hidden desktop start pane does not fetch a checkout before the user requests it

#### Scenario: Check a branch on a phone
- **WHEN** a reader opens the project picker and requests Git checkout
- **THEN** the active project, branch and available short commit are readable in portrait and a failed refresh can be retried

#### Scenario: Compare a labeled issue with the current branch
- **WHEN** an issue has one or more branch labels and the checkout has a known branch
- **THEN** desktop and browser warn only if none of those labels matches, and the browser skips issue-specific Git reads for unlabeled issues

### Requirement: Browse large city configurations from Web View
Readers and editors SHALL be able to search configured rigs, agents and providers locally with per-group counts and bounded pages. The view SHALL provide the desktop glossary separately from configured names and offer editors a route to Needs you without invoking agent controls. Project changes SHALL clear local search and page state.

#### Scenario: Find a name in a large city
- **WHEN** a reader searches across a city or pages through one group
- **THEN** no issue list or additional city inventory is requested, and each group renders at most eight names

#### Scenario: A refresh loses its connection
- **WHEN** the network fails after a successful read of the same project
- **THEN** the last results remain marked as stale with a retry action, while an explicit server refusal hides the inventory

### Requirement: Select a project from a large workspace
Desktop and Web View SHALL page known projects in groups of eight, show paths for duplicate names and filter the full list locally. With at least four projects, the filter SHALL support clearing, visible arrow navigation across pages, Enter to open and Escape to return focus to the trigger.

#### Scenario: Choose between same-name folders on a phone
- **WHEN** a user filters by part of a path or changes pages
- **THEN** the matching range and paths distinguish the results without connecting to any project until selection, and reopening the picker starts on the first unfiltered page

### Requirement: Inspect test matches in an active plan
Desktop and Web View plan documents SHALL offer a read-only test coverage report on request for an active local change. The report SHALL use the listed change slug and distinguish title matches from test execution. It SHALL remain unavailable for archives and SSH projects.

#### Scenario: Review many scenarios from a phone
- **WHEN** a reader opens Test coverage and searches or filters a report
- **THEN** at most eight scenarios appear per page, the search covers all rows without new requests and selectors remain available for manual copying when clipboard access fails

#### Scenario: Recover from unavailable coverage
- **WHEN** a scan fails or returns no scenarios
- **THEN** the panel explains the result and offers a retry without leaving the document or loading issues

#### Scenario: Check the project before scanning
- **WHEN** Web View requests coverage
- **THEN** the server SHALL require a registered project and a single change name or the main specs, and omit linked files and directories from the scan

### Requirement: Draft one issue from an active change
In Beads projects, desktop users with write access and Web View editors SHALL be able to start one linked issue from an active plan document or from an unlinked or uncertain scenario in that plan. The shared form SHALL require explicit submission. Read-only and archived plans SHALL omit the actions.

#### Scenario: Preserve an existing draft
- **WHEN** a project already has a draft
- **THEN** the user can resume it without changing its fields, cancel, or explicitly discard it to start the proposed issue

#### Scenario: Link a plan in a large workspace
- **WHEN** more than eight plans are active
- **THEN** the shared form allows searching all active plans with bounded results and reuses loaded summaries without loading the complete issue list

### Requirement: Inspect saved run usage
Costs SHALL distinguish pending, unavailable, stale and empty saved run data. Both clients SHALL group saved counters by plan and driver, search and page the groups and link matching active plans. Web View SHALL omit unsupported issue and cache insights.

#### Scenario: Recover from a failed refresh
- **WHEN** a refresh fails after a successful read
- **THEN** the user can see the previous results, a warning and a retry control

#### Scenario: Investigate a plan
- **WHEN** a user searches saved costs by plan or driver
- **THEN** only matching groups appear on bounded pages and project totals remain unchanged

#### Scenario: Compare projects from Costs
- **WHEN** a browser user chooses another project in Costs
- **THEN** Costs stays open with the new project counters and a cleared search, without requesting the issue list

### Requirement: Compare progress across large projects
Progress SHALL page plans, groups and closed plans in both clients, leave report figures independent of paging and show readable rows in portrait. Web View SHALL load the overview without a separate full issue list and keep Progress open on project switches.

#### Scenario: Choose another project
- **WHEN** a user switches projects from Progress
- **THEN** the previous project figures are unavailable while the requested overview loads

#### Scenario: Print a large overview
- **WHEN** a user prints from any page of results
- **THEN** the printout includes all pages of the displayed lists and returns to the selected page afterward

### Requirement: Inspect recent project issues
Activity SHALL offer Recent issues on desktop and in Web View for Beads projects. The browser SHALL request at most 1,000 recently updated non-system issues from a registered project. The response SHALL include only ID, title, status, type, priority and update time. Activity SHALL support local search and filtering, opening an issue, refreshing and switching projects. Desktop workflow events SHALL remain desktop-only.

#### Scenario: Review updates in a large project
- **WHEN** a reader opens Activity in a registered Beads project
- **THEN** the browser shows the newest issue updates first without fetching the full issue list, individual histories, hooks or agent logs

#### Scenario: Compare folders
- **WHEN** the user switches projects from Activity
- **THEN** only the selected project's rows are shown and a project without Beads does not offer Activity

### Requirement: Inspect issue history without leaving Recent issues
Both clients SHALL open a single issue history from Recent issues without requesting issue details or another issue list. The preview and issue Activity tab SHALL share search, filtering, local paging and comparison. Closing the preview SHALL retain the list page and filters.

#### Scenario: Review an issue on a phone
- **WHEN** a reader chooses History for a recent issue
- **THEN** they can search Beads history by actor, comment, field or value and filter comments or edits without further requests

#### Scenario: Compare two different edits
- **WHEN** a user compares two edits, including across pages
- **THEN** each entry shows its own actor, field and before and after values, with the older entry first

### Requirement: Identify direct blockers and the effect of closing an issue
Desktop and Web View SHALL derive dependency list filters and summary counts from the same project snapshot. Filtering SHALL compose with local search and Hide closed, reset together and require no extra reads.

#### Scenario: Decide what can start
- **WHEN** a reader or editor views the dependency list
- **THEN** they can isolate open direct blockers, direct successors freed by closure (or ready now after closure), and direct successors still waiting on another blocker
- **AND** missing blockers count as open while indirect and related issues do not count

#### Scenario: A refresh spans two revisions
- **WHEN** the issue and its neighbours come from different known revisions
- **THEN** the view rejects the mixed result and retains any previous snapshot for retry

### Requirement: Recover an exact issue hidden by the current view
Desktop and Web View SHALL show a separate result when a full issue ID identifies a loaded project issue excluded from the visible list. Matching SHALL ignore capitalization and surrounding whitespace. The result SHALL explain the exclusion and let the user open details without changing filters or mode.

#### Scenario: An exact ID is excluded
- **WHEN** a reader or editor searches for an excluded issue in All, Focus, Ready or Board
- **THEN** the exact result remains available alongside any partial matches and opening it preserves search and filters on return
- **AND** matching requires no additional server request and never exposes hidden system records or another project's issues

### Requirement: Recover from an ordinary refused close
The shared issue review SHALL explain a refused single close in desktop and Web View. A browser retry SHALL require an active project editor grant and SHALL always use the existing ordinary close checks.

#### Scenario: An issue is blocked
- **WHEN** Beads returns a structured close refusal
- **THEN** the review identifies reported blockers, open children and the holder, with linked issue navigation and local search and paging for long lists
- **AND** an empty explanation falls back to the original error

#### Scenario: Retry after resolving a blocker
- **WHEN** an editor retries the refused close
- **THEN** the same project, single issue, seen values and reason are used without force
- **AND** the review does not carry over to another project or browser session

### Requirement: Safe issue draft recovery
Desktop and Web View SHALL protect unfinished merges and restored drafts on navigation and keep local edits out of reader views.

#### Scenario: An editor returns to a draft
- **WHEN** an editor leaves a manual merge or visits a restored draft without editing it
- **THEN** the draft remains local until explicitly saved or discarded, and unresolved conflicts block save shortcuts

#### Scenario: A reader visits the same issue
- **WHEN** a reader opens and leaves an issue with local editor drafts
- **THEN** the reader sees stored values and causes no draft updates or writes

#### Scenario: A phone editor changes a title
- **WHEN** editing a title in portrait orientation
- **THEN** the editor can save, retry or cancel by touch and read both sides of a conflict without horizontal page scrolling

#### Scenario: An editor reviews a merge on a short phone
- **WHEN** the issue header and comparison compete for space in portrait Details
- **THEN** the header scrolls out of the way so the editor can see the comparison and reach the save controls

### Requirement: Navigate large Boards by column
The shared Board SHALL let desktop and phone users find columns in the filtered issues without loading more project data.

#### Scenario: Many plans or assignees
- **WHEN** more than eight columns are available
- **THEN** a searchable picker matches names and plan identifiers, pages results with issue counts and jumps directly to a chosen column
- **AND** phone navigation renders bounded controls regardless of the total

#### Scenario: A narrow Board
- **WHEN** a phone opens a board with empty leading columns
- **THEN** it starts on the first populated column and respects an explicit choice of an empty column
- **AND** keyboard navigation tracks the visible column and cannot act on a card left in another column

### Requirement: One Live mode check on browser resume
Web View SHALL coordinate focus and visibility events with Live mode so a single resume checks the active Beads revision once. Scheduled polling SHALL pause in hidden tabs and resume when visible.

#### Scenario: Focus and visibility arrive together
- **WHEN** a Live mode tab regains visibility and focus together
- **THEN** it checks the revision once, even when the response is slow
- **AND** a current list is retained, a changed or unknown list is refreshed once and unrelated projects stay untouched

#### Scenario: Overlapping requests
- **WHEN** the user requests Refresh while a resume check is pending
- **THEN** the existing check also refreshes workspace data and permissions
- **AND** a later update event still requires another check, while a project switch or reconnect discards the old result

### Requirement: Touch controls for Live mode
The shared Live mode control SHALL provide targets at least 44 CSS pixels wide and tall on phones for the switch, interval selector and each interval.

#### Scenario: Choose a slower interval on a phone
- **WHEN** a user opens More, selects 30 seconds and enables Live mode
- **THEN** the control shows the selected interval, the user can turn it off by touch and the menu fits in portrait

### Requirement: Compare an issue with its linked checklist
Desktop and Web View SHALL identify checklist entries by an explicit dotted task label first, then a leading dotted task number in the issue title, otherwise by the whole normalized title. They SHALL avoid reporting a mismatch for missing or ambiguous entries and ignore fenced examples.

#### Scenario: Check an active or archived task on a phone
- **WHEN** a reader or editor requests a comparison in the issue’s OpenSpec section
- **THEN** Web View reads only the selected advertised task document of the chosen plan and reports the matching line, text, checkbox state and issue status
- **AND** opening the section alone reads no document, and comparing makes no edits or desktop command calls

#### Scenario: No reliable match
- **WHEN** the number or title is missing, duplicated or conflicting, or the document cannot be read
- **THEN** Web View explains the uncertainty or offers a retry and makes no claim that the issue disagrees with the checklist

#### Scenario: Look up a task manually
- **WHEN** a reader or editor searches the checklist after a comparison
- **THEN** Web View searches the loaded file locally by number or text and displays up to eight entries per page with line and checked state
- **AND** search makes no requests or edits and does not change the automatic match

### Requirement: Read a checklist entry in context
Desktop and Web View SHALL share a searchable task finder in plan documents. Selecting a result SHALL bring the matching one-based source line into view and highlight it without changing the file. The desktop difference link SHALL target the given line in the existing or new document tab.

#### Scenario: Jump from an issue to a checklist
- **WHEN** a reader or editor follows a comparison or search result
- **THEN** Web View opens the selected plan and file at that task, and Back returns to the issue
- **AND** the link adds only a line number to the existing document address, without including task text

#### Scenario: Large and stale documents
- **WHEN** a task is outside the rendered window of a large checklist
- **THEN** the reader reveals that task without mounting the entire checklist
- **AND** missing or invalid lines cannot select an unrelated row by index, execute markup or request another file

### Requirement: Explain Gas City and summarize questions in Web View
Web View SHALL share the desktop task walkthrough and tool guide. Only project editors with Gas City enabled and detected SHALL see the question summary from the Needs you query.

#### Scenario: Check a city from a phone
- **WHEN** a reader opens Gas City
- **THEN** the guide is available without a question request
- **WHEN** an authorized editor opens the city
- **THEN** the view shows known questions and flags incomplete results
- **AND** a failed check replaces the count with a retry without clearing the inventory search

### Requirement: Compare saved usage with checklist progress
Desktop and Web View SHALL allow combining saved counters by exact plan across drivers and ordering groups by estimated spend or tokens without additional reads.

#### Scenario: Compare a plan with several drivers
- **WHEN** a reader or editor switches from the default plan and driver grouping to plan totals
- **THEN** each plan lists its contributing drivers and full counters even when searching for one driver
- **AND** dated archives remain separate from active plans
- **AND** only an exact active plan with known progress shows completion and only positive completed counts allow an estimate per completed task
- **AND** changing order or grouping returns to the first page without clearing search

#### Scenario: No eligible saved counters
- **WHEN** a browser receives no eligible usage
- **THEN** it explains the test driver exclusion and where other sources are available

### Requirement: Triage by issue fields
Desktop and Web View SHALL filter all work modes by issue assignee and type independently of labels with similar names. Opening a field menu SHALL count only candidates matching other filters without requesting issues again.

#### Scenario: Narrow work on a phone
- **WHEN** a reader or editor combines multiple owners including unassigned work with an issue type
- **THEN** the list accepts any selected owner and requires the selected type
- **AND** active choices with no matches remain removable
- **AND** long choice lists support local search and bounded pages
- **AND** Clear resets these filters without changing issues

### Requirement: Reuse issue searches and filters
Desktop and Web View SHALL allow readers and editors to explicitly save, restore, update and delete named issue filters per project. These local preferences SHALL be shared across All, Focus, Ready and Board within one client.

#### Scenario: Reopen a named search on a phone
- **WHEN** a user saves a query and filters, clears them and opens the saved view in another work mode
- **THEN** the query and filter values, including unassigned work, return without changing the work mode, grouping or permissions
- **AND** reusing the name irrespective of case replaces the previous selection
- **AND** switching projects keeps saved views separate and no server write is made
- **AND** the browser explains that saved filters remain in the profile after disconnect

### Requirement: Keep saved views consistent across tabs
Web View SHALL merge individual saved-view edits with current browser data and reflect other tabs’ changes without dropping pending edits. Both clients SHALL offer local search and bounded pages for long saved-view menus.

#### Scenario: Another tab saves or deletes a view
- **WHEN** two tabs open the same collection and save distinct names
- **THEN** both names remain available in each tab
- **AND** deleting a name in one tab and saving another in the other tab does not restore the deleted name
- **AND** a failed local save stays visible and can be retried

#### Scenario: Search many saved views on a phone
- **WHEN** a collection contains more than eight named searches
- **THEN** the menu offers search across the collection and pages of at most eight
- **AND** applying a match restores its own filters without a server write

### Requirement: Shared issue list sorting
Desktop and Web View SHALL offer local sorting by title, last update, status and priority with touch controls in portrait.

#### Scenario: Check recent changes from a phone
- **WHEN** a reader or editor chooses Updated on the filtered list
- **THEN** the most recently updated issue appears first within each group regardless of timestamp offset
- **AND** choosing Updated again reverses the order without another issue request or a filter reset
- **AND** unavailable dates remain last in either direction

### Requirement: Navigate a long issue list
Desktop and Web View SHALL show the visible range above lists with more than 100 navigable rows and support first, last and numbered row jumps without fetching issues.

#### Scenario: Jump through a filtered list
- **WHEN** a reader or editor requests a row by number
- **THEN** the list scrolls to it, counting workflow rows and excluding group headers and collapsed children
- **AND** an out-of-range entry stays editable without moving the list

#### Scenario: Sort after navigating
- **WHEN** a user explicitly changes order
- **THEN** the list returns to the start, preserving checked issues and clearing stale keyboard and range anchors
- **AND** an empty search followed by results restores the chosen order within the same project

### Requirement: Search archives across review pages
Desktop and Web View SHALL filter archive names by search and age before paging in groups of twenty. Web View SHALL offer issue review before archives without loading issues automatically.

#### Scenario: Find an old plan
- **WHEN** a reader searches across a thousand archived plans
- **THEN** the matching count and first page update locally, and returning from a plan preserves the search, age and page
- **AND** clearing the search restores the age-filtered archive

#### Scenario: Change a desktop archive selection
- **WHEN** a desktop user selects all matching archives
- **THEN** the selection includes every matching page and excludes other plans
- **AND** changing search or age clears that selection before the next deletion review

### Requirement: Return to the Clean up review
Opening a flagged issue SHALL offer a direct return to the same project’s Clean up view on desktop and in Web View. A return SHALL restore the previous search, age, section pages and issue review without restoring checked items or dialogs.

#### Scenario: Continue a review
- **WHEN** a reader or editor requests issue review, opens a flagged issue, and returns with the return button or browser Back
- **THEN** the previously loaded review reappears with focus on the issue when still present
- **AND** a shorter result set leaves the user on a valid page

#### Scenario: Leave the project
- **WHEN** the user switches projects, disconnects or starts a new issue trail
- **THEN** the prior return action and review state are discarded
- **AND** a fresh browser session still requires explicit issue loading

### Requirement: Narrow flagged issue reviews
Desktop and Web View SHALL search flagged issues across the loaded review by ID, title, assignee and plan name, filter by reason, and display at most 20 rows per page per section.

#### Scenario: Focus on one reason
- **WHEN** a reader or editor combines issue search and reason filters
- **THEN** the matches and count update locally without changing the archive search or loading issues again
- **AND** returning from an issue restores the filters and focuses its matching page after a refresh

#### Scenario: Act only on visible desktop rows
- **WHEN** a desktop user selects a page of flagged issues
- **THEN** only matching rows on that page are eligible for Close or Still needed
- **AND** changing the page or filters clears the selection
- **AND** the browser offers neither bulk action

### Requirement: Review plan spend alongside checklist progress
Browser Costs SHALL show up to five active plans with positive estimated spend and known checklist progress below 35%, ordered by descending spend, without requesting issues.

#### Scenario: Open a plan from Costs on a phone
- **WHEN** a reader or editor views saved runs with matching active plans
- **THEN** each qualifying row shows estimated spend and checklist progress and opens the matching plan
- **AND** missing, empty or unavailable checklists and archived plans are excluded

### Requirement: Inspect issue counts on narrow screens
Where the header has no room for issue counts, Web View SHALL offer readers and editors an on-demand breakdown for the active Beads project in the project picker.

#### Scenario: Check issues from an independent view
- **WHEN** a user opens the project picker
- **THEN** the picker requests no issue list until the user expands Issue counts
- **AND** the breakdown respects system item visibility, ignores list filters and offers retry on failure
- **AND** tapping the total, a status or OpenSpec paused opens All with just the chosen filter across the project

### Requirement: Copy a selection in Web View
Readers and editors SHALL be able to copy checked issue IDs or BeadSpec+ references directly from the list and Board selection toolbar, with one entry per line and a manual fallback.

#### Scenario: Copy checked issues across filters
- **WHEN** a filter leaves selected issues outside the list
- **THEN** the toolbar shows how many are outside and allows deselecting just those issues
- **AND** copying includes all remaining checked issues without changing them
- **AND** single-issue actions remain available according to permissions and multi-selection never offers browser writes

### Requirement: Review checked issues before acting
Desktop and Web View SHALL let users inspect checked issues across lists and Board without fetching issues or changing project data.

#### Scenario: Refine a selection across filtered lists
- **WHEN** a user opens the selected count
- **THEN** the phone selection toolbar sits below the list so opening it does not shift the first rows
- **AND** the review shows up to eight rows at once and searches the entire selection by ID, title or assignee
- **AND** the user can isolate issues outside the current list even when the list is empty
- **AND** unchecked rows stay pending across pages and searches until confirmed, while cancel preserves all checks

### Requirement: Plan issue status breakdown
Both clients SHALL let readers narrow linked issues by status without loading other project issues or changing the full plan counts.

#### Scenario: Review unfinished work
- **WHEN** a reader combines a search with a status or hides closed issues
- **THEN** the linked list shows the matches, keeps full status counts and offers a reset
- **AND** desktop Epic Progress groups each child once, including deferred and custom statuses, with readiness taking precedence only for open children

### Requirement: Return to linked issues
Both clients SHALL let a user return from a full issue to the originating plan document and linked issue list within the current project.

#### Scenario: Resume a filtered plan review
- **WHEN** a reader or editor opens a full issue from a filtered preview and chooses Back to linked issues
- **THEN** the same document, search and status return, with focus on the expanded issue if it still matches
- **AND** a missing match is explained without opening another issue
- **AND** the filters stay out of URLs and are discarded on dismissal, a new issue trail, project switch or disconnect

### Requirement: Readable browser issue details
Web View SHALL present recorded values without controls for unsupported changes and keep supported actions available.

#### Scenario: Reader opens an issue on a narrow phone
- **WHEN** a reader opens an issue
- **THEN** the header shows status, priority, assignee and any human decision flag without edit buttons or a repeated permission notice
- **AND** descriptions, dates, estimates and references remain readable and copying and navigation remain available

#### Scenario: Editor opens an unassigned issue
- **WHEN** a browser editor opens an unassigned issue
- **THEN** supported changes remain available, including Close and assignee, without a desktop Claim button or edit controls for unsupported fields
- **AND** desktop view-only projects retain their governance notice
