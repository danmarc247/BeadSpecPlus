# Needs you

**Needs you** lists decisions, questions and stalled work in the current project. Its badge counts items that need attention.

![Needs you with a decision open](../../public/screenshots/needs-you.webp)

## Web View

In the **0.7 preview**, [open Needs you directly](./web-companion.md#open-a-view-without-downloading-all-issues) to skip downloading the full issue list. A reader can review issues and their comments. With an [editor link](./web-companion.md#editor-access), check that the project shows **Editor**. You can answer questions, comment on stalled work and take these actions directly from the list.

| When | Action | Result |
| --- | --- | --- |
| An issue is marked blocked but has no open blockers in Beads | **Let work go on** | Sets the status to Open. Check for blockers outside Beads first. |
| A deferred issue appears after its waiting period | **Take it up again** | Returns the issue to Open. |
| Work can resume early | Expand **Put off** and choose **Bring back now** | Clears the deferral and opens the issue. |
| A parent is still open after its children are closed | **Close issue** | Requests a normal close. [Review a refusal and retry](./web-companion.md#retry-a-refused-close) if Beads reports a problem. |

If someone reschedules the issue before you act, refresh and check the new date. The server keeps their change.

![A Web View editor reviews a blocked issue before choosing Let work go on](../../public/screenshots/web-triage.webp)

Use the desktop to release an assignment, change a due date, put work off, undo a change or force a close. The browser reads deferrals from Beads. Reminders saved on another computer stay there. Gas City approvals require a separate grant on the city root.

### Where to find replies

In the 0.7 preview, a conversation shows the latest four comments. Choose **All comments** to read up to 20 at a time. Open the issue to [search a long discussion](./web-companion.md#read-and-send-comments). **Needs you** shows a personal reply when you’ve commented and someone else has the last word. Beads matches comments to the actor name on the project connection. Standalone servers have no personal actor, even with an editor link.

The rest of this guide describes the desktop app.

## What is listed

| Group | Items |
|-------|-------|
| Answer | Issues with the `human` label, comments written after your last one, Gas City mail to you, and agents that ask for permission |
| Decide | Questions that list options, issues of the type `decision`, issues whose put-off date has passed, and overdue issues |
| Repair | Work that was started and then went quiet, blocked issues without a named reason, issues that wait for each other, failed workflow steps, and Gas City agents that do not start on their task or do not finish it |
| Close | Groups whose parts are all done, finished OpenSpec plans, and open issues that a commit mentions |

Within a group, the item that holds up the most work comes first, then the oldest. Only modules that are present and switched on are asked. If one source fails, the view names it and still shows the others.

**Waiting for other work** is a separate, closed part below the list. Those issues continue automatically.

Items that appeared since your last visit are marked **New**. This is stored on your computer only.

## Working through the list

Select an item to see it next to the list, or in a sheet when the window is narrow. The arrow keys, or `J` and `K`, move to the next and previous item. After you act on an item, the next one opens.

For a question you can choose:

- **Answer and close**: adds your answer and closes the issue (`bd human respond`).
- **Answer and hand back**: adds your answer as a comment and removes the `human` label. The issue stays open, so work on it can go on.
- **Put off until…**: defers the issue in Beads. You can choose 1 hour, 4 hours or a day. Until then the issue is not offered as ready work. Find it under **Put off**, where you can bring it back at any time. After that time it is ready work again for all people and agents. On the computer where you put it off, it is also listed in **Needs you** until you decide about it, or until it is started, blocked or closed.
- **Close without an answer**: closes the issue after you confirm (`bd human dismiss`).

If the issue was changed in the meantime, nothing is overwritten and the view says so. **Open it for others** also takes the name of the last holder off the issue, because `bd` otherwise reserves the issue for that person.

If the question has a line that says only "Options" with a list below it, the entries become choices. **Other** takes your own text.

If something cannot be saved, you see the error and your text stays.

On desktop, closing, opening and putting off work follow the same rules as in the [issue list](./task-list.md#undo). The message has an **Undo** button, and `⌘Z` / `Ctrl+Z` takes back the last one. If Beads refuses to close an issue, you see what stands in the way first. An answer stays in the issue, so a closed question offers **Reopen** instead.

## Overdue issues

An issue is listed when its due date has passed and it is still open. **New due date…** sets another day, and the issue leaves the list. **Put off until…** also takes it out of the list until that day. An issue that is listed for another reason, such as a question, shows its due date in the header.

## Agents in Gas City

In the 0.7 Web View preview, editors can open this inbox from [Gas City](./web-companion.md#explore-a-gas-city) with **Review requests in Needs you**. The Gas City count covers sessions with questions that the city can detect. The inbox also includes other kinds of work and may hide items you put off, so the numbers can differ. The server checks access to the city root before allowing a response.

For a permission request you see the command as Gas City reads it in the agent's terminal, and allow or refuse that one request. This cannot be taken back. Hidden characters are shown as codes. If the agent asks for something else in the meantime, nothing is sent. If Gas City can read only a part of the request, it can only be allowed in the session. Other questions can only be answered in the session, and the view shows the command that opens it. Gas City cannot see every question that an agent asks in its own terminal.

If an agent does not start on its task, or stops again and again, you see the task with the likely causes and what to do about each. See [Agents that do not get on](./gas-city.md#agents-that-do-not-get-on).

Mail with the same sender and subject is one item. It is marked as new when another one arrives.

## Asking a person

Open an issue and use the **flag** button in the Details tab, or run:

```bash
bd label add <id> human
```
