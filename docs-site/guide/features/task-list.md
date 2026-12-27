# Task List

The task list shows the issues of a Beads project, with groups and filters.

In the [0.7 Web View preview](./web-companion.md#using-beadspec-from-your-phone), tap an issue and use browser **Back** to return to the same filters and scroll position. Tap **Back to the list** before reloading if you want to keep the list on screen.

On a phone, **…** opens the menu for one issue in **All**, **Focus** or **Ready**. It ignores other checked rows. Look below the title for priority and ID. **Ready** explains why you can start the issue below its row.

![Task list with KPI bar and grouped issues](../../public/screenshots/task-list.webp)

## Layout

Issues can be grouped by a field or a label. Each group shows a count and can be collapsed.

The bar above the list counts the issues by status. Click a status to filter by it. In narrow Web View windows, open the project picker and choose [Issue counts](./web-companion.md#check-project-issue-counts). Tapping a count opens **All** with the chosen filter across the project.

An open issue with a due date shows it next to its ID. Once the date has passed, the row says by how many days, in amber. Work that is due on a day is overdue from the next day.

## Sort issues

In **All**, **Focus** or **Ready**, choose **Updated** to put the most recently changed issue first. Choose it again to find the oldest updates. Dates are compared across time zones. Issues without a usable update date stay at the end either way.

**Title** and **Status** start in alphabetical order. **Priority** starts with P0. The arrow shows the current direction. Sorting changes the order inside each group and keeps your filters. Saved views leave the sort order out.

Changing the order takes you to the top. Checked issues stay selected. Keyboard navigation and Shift-click start fresh. If a search temporarily has no matches, the order returns with the results.

## Jump to a row

When the list has more than 100 rows, the strip below the sort buttons shows your position. Choose **First** or **Last** to jump to either end. To go straight to row 4520, enter `4520` in **Row** and press **Enter** or choose **Go**. The destination is highlighted. **Go** stays disabled until you enter a whole number in range.

![The desktop list at row 4520 of 6021 matching rows](../../public/screenshots/issue-rows.webp)

Row numbers follow the current filters and sort order. Group headings and hidden rows are skipped. A workflow run counts as one row, and expanding it adds a row for each visible step. To find an issue again after the order changes, search for its ID.

## Grouping

Use the **Group** selector in the toolbar to choose the grouping:
- **Status**, **Priority**, **Assignee** or **Type**
- **Label prefix**: the part of a label before the colon, such as `scope` in `scope:api`

## Filtering

On a phone, tap **Filters** beside search. A dot on the button means a filter or list grouping is active. Tap **×** inside search to clear only the text. Tap **Filters** again to hide the controls and keep your choices.

- **Search** matches words in any order across the issue ID and title. For example, `booking H-1` finds H-1 if its title contains “booking”. If other filters hide all matches, choose **Show it** or **Show them** to clear those filters and keep your search.
- **Status** and **Priority** have their own menus. Choose **Labels** on a phone or **Filters** on desktop to filter by label. Each value shows its number of issues, and filters can be combined.
- **Assignee** lets you select one or more names, including **Unassigned**. **Type** uses the issue type. These menus read the issue fields even if a label such as `assignee:Sam` says something different.
- **Due** appears when an open issue has a due date. It has the groups **Overdue**, **Next 7 days**, **Later** and **No due date**. Closed issues are in none of them.
- **Clear** removes the filters and the grouping.

**Workspace scope** appears for projects in Git when **Git & PR / Code views** is on. It limits the list to issues with the `worktree:` and `repo:` labels of the open project, and can be switched off. [Quick Capture](./quick-capture.md) adds these labels to new issues. Issues created with `bd create` need them too to appear while the scope is on.

### Save an issue search

In the 0.7 preview, set a search or filters, open **Saved views**, enter a name and choose **Save**. On a phone, open **Filters → Saved views**. For example, save **Unassigned** and **bug** together as *Bugs to pick up*.

Choose that name in **All**, **Focus**, **Ready** or **Board** to replace the current search and filter choices. The work mode, list grouping, Board columns and workspace scope stay as they are. Each mode still limits which issues appear. **Clear** leaves saved views intact.

With more than eight saved views, use **Find saved views** to search names across all pages. **Previous** and **Next** move eight names at a time. Scroll inside the menu to see the rest of a page on a small screen.

To replace a saved view, change your filters and enter the same name again. Capitalization makes no difference. Choose **Update**. The trash button deletes the saved view and leaves the current results in place.

Desktop saves these preferences locally for each project. [Web View](./web-companion.md#using-beadspec-from-your-phone) keeps its own copy in the browser profile. If a storage warning appears, free up space and choose **Retry saving** before reloading. Closing the tab can discard unsaved changes.

### Find work without an owner

In the 0.7 preview, open **All** and choose **Assignee → Unassigned**. Open **Type** to see how many unassigned issues of each type match your search and other filters. Choose **bug** to narrow the list. Add an assignee to see both their bugs and unassigned bugs. The same filters work within **Focus**, **Ready** and **Board**.

Menus with more than 12 choices offer search and paging. The counts ignore selections in the current menu. A selected value stays available to remove even when its count drops to zero.

### Find a hidden issue

**All** starts with **Open** and **In Progress** selected. To browse closed work, add **Closed** in the status filter. On a phone, tap **Filters → Status**.

In the 0.7 preview, enter a full ID in **All**, **Focus**, **Ready** or **Board**. Capitalization and spaces around the ID don’t matter. If the current view, workspace or filters exclude the issue, a separate result explains why. Choose **Open issue** to read it. Your search and filters stay in place.

![The status filter hides a closed issue, with an Open issue button beside the title](../../public/screenshots/exact-issue.webp)

The separate result stays out of counts and bulk selections. Search checks issues already loaded for this project. Hidden system items stay hidden. A partial ID or title searches only within the current filters.

## Workflow runs

A workflow that was started from a [formula](./health-and-formulas.md#formulas) or by Gas City can add dozens of issues. The list shows each run as one row, with the finished steps, and the number of its issues that the current view and filters include. Click the row, or press `Enter` on it, to show them. The arrow at the end opens the issue that the run started with.

- **Fold … workflow runs** above the list switches this off. Every step then has its own place in the list.
- All counts include the steps, whether they are folded or not. The same steps are counted in **Progress** and listed in **Needs you**.
- A search opens the runs that contain a match.
- The checkbox of a run selects all of its issues in the list.

## Changes since you last looked

An issue that others changed has a dot, with what changed: the status it had before, new comments, or changed text. A new issue says **New**. Changes of the priority, the labels or the assignee are not marked.

- An issue counts as seen after it was open for a moment. What was new stays above its fields until you leave it.
- The line below the filters counts the changed issues. **Show** lists only those, closed ones included. A folded workflow run says how many of its issues changed.
- **Mark all as seen** removes all marks in the project, also those of plans. The message has an **Undo** button.

Your own changes in BeadSpec+ are not marked. Changes by agents, by `bd` in a terminal and by other people are.

BeadSpec+ keeps this on your computer, for up to 20,000 issues per project. Worktrees of the same repository share it, and nothing is written to the project. When a project is opened for the first time, everything counts as seen.

## New issue

Press `N`, or click **+** next to the search. You can set the title, description, type, priority, assignee, labels, a parent issue and an OpenSpec change. Issues with a similar title are shown while you type, closed ones too. Spelling mistakes, other forms of a word and accents make no difference.

What you wrote is kept as a draft per project when you close the form or when saving fails. After creating, open the new issue or create another one with the same settings.

In the 0.7 preview, **Part of plan** lists active OpenSpec changes. With more than eight, tap the current value or **None** to search all active plan names. Use **Previous** and **Next** to browse eight at a time. Select a plan or choose **Remove plan** to clear the link. **Cancel** keeps your previous choice.

<img src="../../public/screenshots/mobile-plan-picker.webp" alt="Searching 3,000 active plans from the New issue form" width="390" />

You can also [start an issue from the plan](./web-companion.md#create-an-issue-from-a-plan). Check the plan below the title before saving.

## Import from a code scan

**Import from a code scan** creates issues from problems that were found in the code. It is in the form for a new issue and in the command palette.

![Findings of a code scan by rule and file, with two of them selected](../../public/screenshots/code-scan.webp)

1. Choose where the findings come from:
   - **A SARIF file**, the format that code scanners such as CodeQL, Semgrep, ESLint and Trivy can write. Run the scanner yourself. BeadSpec+ only reads the file; it does not install or start a scanner.
   - **TODO and FIXME comments** in the files of the project, without files that Git ignores.
2. Select findings one by one, by file or by rule. The filters limit the list by text, level, rule and file, or show the findings that have an issue.
3. Click **Create issues**. **Stop** ends it after the ones under way. What could not be created stays selected.

Each finding becomes one issue with the label `code-scan`, the message, the rule, and the file and line. If the project is on GitHub and its commit was pushed, the file and line are a link. Errors and warnings become bugs, notes become tasks.

A finding that has an issue already is left out, also if that issue is closed, so the same scan can be imported again. A finding counts as new after its file is renamed or the text of the comment changes.

Results that the scanner marks as passed, fixed or suppressed are not shown. A file can have up to 64 MB, and the first 5,000 findings are shown.

## Review a selection

On desktop or in Web View, choose the underlined count in the selection toolbar. On a phone, the toolbar appears below the rows or Board cards. **Review selection** shows eight issues per page. Search by ID, title or assignee across all pages. Choose **Hidden only** to see checked issues outside the current list, even if the list has no matches.

Uncheck the issues you want to leave out. The button shows how many checks you’ll remove across all pages. Choose **Deselect** to confirm or **Cancel** to keep the original selection. This changes only the checkmarks. If filters hide every row, desktop bulk edits stay unavailable until the list has matches.

![Reviewing 21 checked issues on desktop with one check pending removal](../../public/screenshots/selection-review.webp)

## Copy several issues

In [Web View](./web-companion.md#copy-checked-issues), check rows or Board cards and choose **Copy IDs** or **Copy references**. Each issue gets its own line. Selections survive searches. **Deselect hidden** removes checked issues outside the filtered list, and **×** clears all checkmarks.

## Change several issues

On desktop, select issues with their checkboxes, with `X`, or with `⌘`/`Ctrl`+click. `Shift`+click selects a range and `⌘A` / `Ctrl+A` the whole list. The toolbar that appears sets the status, priority and assignee; **More** has labels, putting off, and closing with a reason. The same actions are in the menu you get with a right click.

1. A preview shows how many issues change, and which.
2. The issues are changed a few at a time. **Stop** ends it after the ones under way.
3. If something was not changed, each of those issues is listed with the reason. They stay selected, and **Retry** tries only those.

An issue that was changed elsewhere in the meantime is not changed.

## Notes, links and deleting

The menu of an issue (right click, or `.`) also has these actions:

| Action | Effect |
|---|---|
| **Add a note…** | Adds text to the notes of the issue, which are shown below its description |
| **Connect to another issue → Related to…** | Links two issues. Neither blocks the other |
| **Connect to another issue → Duplicate of…** | Closes the issue and links it to the one to keep |
| **Connect to another issue → Replaced by…** | Closes the issue and links it to its replacement |
| **Delete** | Deletes the issue with its comments and its links. In the texts of linked issues, its ID becomes `[deleted:ID]` |

BeadSpec+ asks first when you delete several issues, when a gate would release other work, and when an undo is not possible or has not been tested. The last case includes projects in WSL and over SSH.

If Beads refuses to close a single issue, [review what is in the way](./task-detail.md#when-beads-refuses-to-close-an-issue) before deciding whether to continue.

## Undo

Web View has no undo. On desktop, use **Undo** in the confirmation message for supported changes. `⌘Z` / `Ctrl+Z` takes back the last supported change. Undo skips issues that were changed again since then, and works until you close BeadSpec+.

The actions under [Notes, links and deleting](#notes-links-and-deleting) can also be undone after a restart. The issues are saved in the data folder of BeadSpec+ first: for up to 30 days, with at most 50 actions per project and 200 MB in total. An undo restores the ID, texts, times, comments and links. After a deletion, the entries of the audit log in Beads do not come back.

Comments and closed gates cannot be taken back. BeadSpec+ says so before you send the comment or close the gate.

## Issue detail

Click an issue to open it as a tab, where its fields can be edited. See [Task Detail](./task-detail.md).

## Keyboard navigation

| Shortcut | Action |
|---|---|
| `↑` / `↓` | Move between issues (opens preview tab) |
| `J` / `K` | Move the highlight down / up |
| `Enter` | Pin selected issue as a tab |
| `N` | New issue (when no input is focused) |
| `Space` | Change status, or show available actions in view-only projects |
| `.` | Open the menu of the highlighted issue |
| `X` | Select or deselect |
| `Escape` | Clear the selection |
| `/` | Focus filter input |

See [Keyboard Shortcuts](../keyboard-shortcuts.md) for the full list.
