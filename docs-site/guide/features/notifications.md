# Notifications

While [**Live** refresh](../large-projects.md#live-mode-and-refresh-intervals) is on, BeadSpec+ tells you when other people or agents finish work. It also tells you when an agent in Gas City needs you, with or without Live. A short message appears in the corner of the window, and the bell in the top bar keeps a list.

Messages appear only inside the app. BeadSpec+ does not send system notifications.

## What you are told

| Message | When |
|---|---|
| Issue finished | Someone else or an agent closed an issue |
| Plan finished | All tasks of an OpenSpec plan are done |
| Plan closed | An OpenSpec plan was archived |

If several things are finished at once, you get one message, such as “6 issues finished in Berth reservations”. If more is finished while a message is still on screen, it is added to that message. After a pause, for example while the window was hidden, one message sums up what happened.

**Open** shows the issue or plan. **Open list** shows everything in a message that covers several.

The message says who closed an issue only if the Beads journal is on for the project.

## Agents that need you

If the project belongs to a running [Gas City](./gas-city.md), you get a message when something there begins to wait for you:

- An agent waits for your answer or permission
- An agent writes to you
- A task is stuck
- A workflow run or one of its steps failed

These messages do not need Live. They use the check that [Needs you](./needs-you.md) makes every minute while the city runs. While they are on, the check also goes on when the window is hidden. The message then appears when you come back, and the bell has it already.

**Open** shows the item in **Needs you**. A message about several items opens the first one. An item that is no longer waiting cannot be opened, and a short note says so.

Each item is announced once for as long as it waits, and again if it was gone and comes back. There is no message for:

- What was already waiting when you opened the project or started the app
- Items you have hidden in **Needs you**
- Items that are listed in **Needs you** while you have it open
- Items that were only missing from an incomplete answer of the city
- Another message with the same subject from the same sender, while the first is unread

Gas City cannot see every question that an agent asks in its own terminal. The Web View has no messages about agents.

## What you are not told

This part is about finished work.


- What you closed yourself in this window
- What was finished before you opened the project, or while Live was off
- An issue that is reopened and closed again within ten minutes
- Records that Beads and Gas City keep for themselves
- Plans, if OpenSpec is switched off

You hear about issues and plans in every view. For issues, BeadSpec+ compares the lists that Live loads anyway. For plans, it also loads the list of OpenSpec changes after a Live refresh: at most once every 15 seconds, less often if your project answers slowly, and not while **Progress** or **OpenSpec** is open, because Live refreshes them already. This stops while Live is off, the window is hidden, OpenSpec is switched off, or messages about plans are off.

## The bell

The list also names new versions of tools, if the automatic check in [Tools & Updates](./tools-and-updates.md) is on. No message pops up for them.

The number on the bell counts new messages. Closing the list marks them as read. The bell is crossed out while no messages can arrive: notifications are off, or Live is off and the project has no Gas City to watch. Open it to see why and to turn Live on.

The list keeps up to 50 messages per project, on this computer only. **Clear** empties it for the current project.

## Settings

Under **Settings → Notifications** you can switch off all messages, or only those about issues, about plans or about agents that need you. The last switch is shown if the project belongs to a Gas City.
