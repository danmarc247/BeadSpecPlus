# Dependency Graph

The dependency graph shows what has to be done before an issue, and what can start once it is closed.

![An issue in the middle, the issue it needs on the left and the issues that wait for it on the right](../../public/screenshots/dependency-graph.webp)

## Opening the graph

Open an issue and choose the **Dependencies** tab. An issue without any links says so.

## Reading the graph

Read it from left to right. One sentence above the graph sums it up, for example "Nothing stands in its way. Two items can start when it is closed."

| Column | What it holds |
|---|---|
| **Needed first** | Issues that have to be closed before this one |
| **This item** | The issue you opened, with an outline |
| **Can start after it** | Issues that wait for this one |

Every card shows its state as text and as a sign. Amber is used only for an issue that is marked as blocked although no open issue blocks it, because a person has to check it.

Parent and related issues do not block anything. They are named above the graph and listed in the list view.

## Moving around

- **Click** a card to open that issue. `Backspace` goes back.
- The button that appears on a card opens the issue in a new tab.
- **+2** on a card shows two more issues behind it. **−** hides them again.
- **Drag** or scroll to move the graph, pinch or use the buttons below it to zoom. **Show everything** fits the whole graph.
- A small overview appears below the graph when it does not fit.

Every action also works with the keyboard: `Tab` moves from card to card, `Enter` opens one.

## The list

**Show as list** shows the same issues as text, in the same order. Your choice is saved. Until you choose, the list is used in a narrow or low pane and for more than 50 issues.

In the 0.7 preview, type part of a title or ID to search the current issue and its displayed branches. The search includes rows outside the screen. Expand a branch before searching for issues deeper in it. Searching uses the data already loaded.

Use **All links** to choose which direct dependencies to see.

| Filter | Issues shown |
| --- | --- |
| **Open blockers** | Issues that must close first. A missing issue counts as open. |
| **Ready after closing** | Work with no other open dependency. If the current issue is closed, choose **Can start now** instead. |
| **Still waiting** | Work that also depends on another unfinished issue. |

The last two filters include only open or blocked issues. Check any manual block before starting work. Parent, related and indirect links appear only under **All links**.

![Desktop dependency list showing the one issue ready after closing](../../public/screenshots/dependency-list.webp)

**Hide closed** removes closed issues but keeps matching children. The menu counts and summary describe all direct links. The count beside **Hide closed** shows matches out of all loaded rows, including the current issue. **Reset** clears the search and both filters.

If a branch fails to load or the project changes between reads, the last successful results stay visible. Choose **Try again** to repeat the request.

On a phone, tap **Dependencies** to give the list more room. Tap an issue to open it, or **Details** to return to the current issue’s fields. Both Web View roles can follow dependencies. Add or remove links in the desktop app.

<img src="../../public/screenshots/mobile-dependencies.webp" alt="All links for a berth reservation, including Check tides and Email crew" width="300" />
