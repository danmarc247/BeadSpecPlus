# Task Detail

Open an issue to see **Details**, **Dependencies** and **Activity**. On desktop, enabling Git and GitNexus adds **Code changes** and **Impact**.

If you opened a full issue from a plan document, **Back to linked issues** above the tab restores the document, filters and issue preview. [See the phone workflow](./web-companion.md#read-a-plan).

When you open an issue from [OpenSpec Clean up](./openspec-browser.md#cleaning-up-finished-plans), choose **Back to Clean up** above its tab to resume the review.

With a **View only** browser link, the header shows the issue’s status, priority and assignee. **Unassigned** means nobody has taken the issue. **Needs decision** marks work waiting for a person. Tap the issue ID to copy a reference, or tap the **View only** badge for access details.

The editing and undo instructions below describe the desktop app. In the [0.7 Web View preview](./web-companion.md#what-it-shows), an editor link lets you change the title, description, status, priority, assignee and labels in selected projects. Use the desktop for other fields and undo.

On a phone, tap [**Labels**](./web-companion.md#manage-labels-on-a-phone) in **Details** to search or edit labels. **Dependencies** and **Activity** hide the header until you return to **Details**. In the 0.7 Web View preview, tap a web address in **Reference** to open it in a new tab.

![Task detail panel showing fields and description editor](../../public/screenshots/task-detail.webp)

## Check the branch

In the 0.7 preview, an issue labeled `branch:feature/berth-holds` shows a warning if the project is on `main`. If any branch label matches, the warning disappears. Desktop also compares worktree labels. In Web View, [check or refresh the checkout](./web-companion.md#check-the-current-branch) from the project picker.

## Copy an issue reference

In the 0.7 preview, select the ID in the header to [choose a format](./web-companion.md#copy-an-issue-reference). In a wide window, click the adjacent copy icon for plain text or hold **Shift** while clicking for Markdown. Use **BeadSpec+ reference** in another issue’s description to link the two without adding a dependency.

## Read the linked plan

In the 0.7 preview, expand **OpenSpec** below the description of an issue with an `openspec:<slug>` label. The section waits until you open it. In [Web View](./web-companion.md#read-a-plan), choose a document to read it. If several archives share the label and there is no active plan, check the date above each set of files. On a phone, browser Back returns to the issue.

### Compare an issue with a checklist

In Web View, expand **OpenSpec** and choose **Check task status**. If the plan has several task files, select one first. A match shows the file, line number, task text, checkbox and current issue status. **Check again** reads the file again. Readers and editors can check active and archived plans without changing either record.

BeadSpec+ looks for a label such as `task:2.1` first, then a number like `2.1` at the start of the issue title. Without a number, the whole title must match the task text, ignoring case and extra spaces. A partial title, conflicting task labels or multiple matches won’t trigger a warning. Desktop uses the same rules for its warning about a closed issue with an unchecked task.

Choose the file and line number to open the checklist at the highlighted task. If the title has changed, choose **Find task**. Search by number or any part of the text. **Previous** and **Next** show eight results at a time. Search stays in the selected file and doesn’t link the issue to a different task.

| Check the issue | Follow the line number |
| --- | --- |
| ![Open booking issue with a checked task on line 3 of tasks.md](../../public/screenshots/mobile-issue-plan.webp) | ![Booking checklist with the matching task highlighted](../../public/screenshots/mobile-checklist-line.webp) |

## Details tab

Edit fields in place. Ordinary text edits save when you leave the field. On desktop, use the confirmation message or `Ctrl+Z` / `⌘Z` to undo a change.

In the 0.7 preview, **Restored draft** marks unsaved text from an earlier edit. Opening the issue and leaving it again keeps that text local. Choose **Save**, **Cancel** or continue editing. [See how this works on a phone](./web-companion.md#finish-an-issue-draft).

Only fields with a value are shown. The others are in the menu **Add a field**.

| Field | How to edit |
|---|---|
| Title | Select the title. Press Enter to save or Esc to cancel. In the 0.7 preview you can also use **Save**, **Cancel** and **Try again** |
| Status | Click the status badge → pick from dropdown |
| Priority | Click the priority indicator → pick P0–P4 |
| Assignee | Click the assignee field → type a username |
| Labels | Click **+ Add label**, type the name and press Enter. Hover over a label and click **×** to remove it. |
| Due date | Click the date → pick a day or remove it. The date turns amber once the day has passed |
| Put off until | Click the date → pick a day, or **Bring back now** |
| Estimate | Click it and type, for example, `90m`, `1.5h` or `1h 30m` |
| Reference | Click it and type the ID or web address of the work in another system. A web address can be opened in the browser |
| Part of | Pencil to choose another parent, **✕** to remove it |
| Links | **✕** to remove a link. **Add a field** has **Waits for**, **Needed by** and **Found during**. The menu of the issue has **Related to**, **Duplicate of** and **Replaced by** |
| Description, acceptance criteria, design, notes | Click **Edit** (see below) |

### Texts

The description, the acceptance criteria, the design and the notes are shown as rendered Markdown, including tables, checklists and code blocks. Click **Edit** to change the Markdown source.

- **Your text is not rewritten.** Only your own edits change it. Text such as `Vec<String>` or `<id>` stays as it is.
- **Save** by leaving the editor, with `⌘Enter` / `Ctrl+Enter`, or with **Save**. `Esc` cancels, and the message that appears can undo that.
- **Preview** shows the result without saving.
- The buttons insert a heading, checklist, quote or code block, and **Link an issue** inserts a link to another issue.
- **If saving fails**, your text stays in the editor. Unsaved text is also kept when you close the tab or the app.

HTML is shown as text. Images from the web are not loaded; click their name to open them in your browser.

### When somebody else changed the same field

An agent or a colleague can change a field while you are editing it. BeadSpec+ compares the field with what you saw before it writes, and overwrites nothing. It shows your value and the one that is in the issue now:

- **Use mine** saves your value.
- **Use the other version** or **Keep the other** drops yours. The message that appears can undo that.
- **Merge by hand**, for texts, keeps the other version above the editor, with the words marked that yours does not have. Combine the changes, then click **Save**. In the 0.7 preview you can leave the issue mid-merge and return later. Save shortcuts wait until you choose how to resolve the conflict.

Changes of other fields do not matter.

### Human decision flag

**Ask a person to decide** in the menu of an issue adds the `human` label. The issue then shows **Needs decision** and appears in [Needs you](./needs-you.md). Click **Needs decision** to remove the label.

## When Beads refuses to close an issue

In the 0.7 preview, check who is working on the issue and follow the IDs of any reported blockers or open children. For more than eight links, search by ID or page through them.

On desktop, **Cancel** leaves the issue open. **Close anyway** overrides the checks and can release work that depends on the issue. In [Web View](./web-companion.md#retry-a-refused-close), **Retry close** repeats the normal checks.

![Desktop asks for confirmation because Maya is working on the issue](../../public/screenshots/close-review.webp)

## Dependencies tab

Shows what has to be done before this issue and what waits for it, as a [graph or a list](./dependency-graph.md). From here you can:
- See which issues block this one and which issues this one blocks
- Click any card to open that issue
- Press `Backspace` to go back
- In the 0.7 preview, [filter the list](./dependency-graph.md#the-list) by open blockers, work ready after closure or work still waiting. Search by title or ID and hide closed issues

## Activity tab

In the 0.7 preview, **Activity** opens on the latest 20 entries. Use **Older**, **Newer** or **Latest** to move through history. Choose **Compare** on two Beads entries to see them in chronological order, even across pages.

Search for a name, comment, field or value. Choose **Comments** or **Edits** to narrow the results. Changing the search or filter clears both selections. You can also open this timeline from [Recent issues](./web-companion.md#preview-issue-history).

The timeline includes these events.
- Status changes
- Field edits
- Comments added
- Label changes

On desktop, **Dolt revisions** lists each Dolt commit that changed the issue, with the values of the fields before and after.

![Activity tab showing status-change events and Dolt revision rows](../../public/screenshots/task-activity.webp)

### Adding a comment

In **Details**, type at the end of the discussion and press `⌘Enter` / `Ctrl+Enter` or choose **Send**. Drafts stay on this device when you close the tab.

In the 0.7 preview, discussions with more than 20 comments have a search field for author or text. **Write a comment** jumps to the editor. If a send goes unconfirmed, [check for matching comments](./web-companion.md#read-and-send-comments) before sending again.

## Code changes tab

Shows the commits and pull requests that belong to the issue, with their changed lines. See [Code Changes](./code-changes.md).

## Impact tab

Shows upstream callers, downstream calls, affected flows, and a risk level for functions changed in the issue or entered by name. Requires a local or WSL GitNexus index. See [GitNexus](./gitnexus.md#impact).
