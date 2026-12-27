# Design

## Context

Reader and editor credentials already exist. The desktop applies typed changes with previously seen values. The Linux service keeps stable settings through updates.

## Goals / Non-Goals

Support everyday issue work in a browser. Keep native installation, credential management, unrestricted commands and bulk edits outside the editor grant.

## Decisions

Use the existing project identity and policy checks for each write. Route single-item creation and triage to the desktop helpers. Hide dead ends in the browser and explain discovery for empty workspaces. Only expose project reads the host can authorize. Test both fixture and real server paths. Reuse an isolated 100000 issue project for measurements.

## Risks / Trade-offs

Avoid stale permissions and out-of-scope writes when switching projects. Verify health before removing old files. Use named fixtures to distinguish an empty response from a working probe. Preserve embedded serialization and complete search.

## Verification on AILAB

The Linux release-profile server used 16 local code generation units and Beads 1.4.2. Three runs of the scale script reused one isolated embedded database with 100,000 generated issues, 3,000 changes and 3,000 main specifications. Each run started a fresh server and made a distinct external edit. Other builds and tests shared the machine, so these numbers describe observed latency under load. They do not establish an isolated speedup.

| Measurement | First run | Second run | Third run |
| --- | ---: | ---: | ---: |
| Initial issue list | 16.857 s | 30.615 s | 25.481 s |
| Repeat issue list | 505 ms | 633 ms | 705 ms |
| Initial specification list | 297 ms | 339 ms | 377 ms |
| Repeat specification list | 223 ms | 309 ms | 291 ms |
| First issue detail after edit | 8.637 s | 15.505 s | 13.075 s |
| Edit visible including bd update | 15.396 s | 28.207 s | 26.619 s |
| Peak server RSS in KiB | 382,500 | 381,524 | 381,600 |

The full issue response still transfers about 38.6 MB. BEADSPEC-kw61v tracks faster first results and edit refresh. The browser test separately verifies that late issue and change matches remain reachable.

The Linux browser smoke test creates an issue in an isolated project, changes priority, verifies persistence through bd after shutdown, rejects reader writes and opens a synthetic Gas City configuration. The live WSL check verified reader continuity and project-specific editor decisions without writing to user projects.

The Linux candidate container and browser smoke tests passed in [CI run 52013758609](https://github.com/danmarc247/BeadSpecPlus/actions/runs/52013758609).

## Browser lookup and refresh measurements

The browser uses the desktop snapshot index for searches, similar titles and dependency summaries. Each search returns at most 20 issues and each duplicate check at most five. The browser requests summaries in groups of up to 512 unique IDs and rejects mixed revisions.

On AILAB with bd 1.4.2, two release server runs reused one fixture of 100,000 generated issues, 3,000 changes and 3,000 main specifications. Each run started a fresh process. Times include response transfer and parsing in the benchmark client. Other processes shared the machine.

| Measurement | First run | Second run |
| --- | ---: | ---: |
| Initial issue list | 11.258 s | 10.634 s |
| Cached issue list | 312 ms | 300 ms |
| Search by ID after loading | 24 ms, 2,014 bytes | 24 ms, 2,011 bytes |
| Summaries for one issue, a repeated ID and a missing ID | 2 ms | 1 ms |
| External edit visible in detail, including update | 7.960 s | 8.161 s |
| Same edit visible in list, checked after detail | 18.374 s | 18.587 s |
| Standalone bd list | 8.222 s | 7.766 s |
| Standalone bd show | 4.626 s | 4.148 s |

The earlier measurement stopped when the detail changed. The new benchmark verifies the list independently. During two concurrent build runs the list first appeared after 13.068 and 20.456 seconds and reflected the edit after 23.329 and 25.075 seconds. Search still needs an initial snapshot. BEADSPEC-kw61v remains open for cold loading and refresh.

### Portrait refresh with an empty detail pane

On AILAB, Chromium at 390 × 844 opened All filtered to one ID. Each run used a fresh release server, the same embedded database with 100,000 generated issues, 3,000 changes and 3,000 main specifications, and the same project grant. Other builds ran on the host. The benchmark warms the server cache before opening the browser.

| Measurement | Before, run 1 | Before, run 2 | After, run 1 | After, run 2 |
| --- | ---: | ---: | ---: | ---: |
| Cold list request | 19.591 s | 17.412 s | 14.575 s | 12.648 s |
| Refresh through permission response | 29.328 s | 35.682 s | 10.975 s | 9.967 s |
| End of external update to new title visible | 14.037 s | 21.966 s | 20.080 s | 18.749 s |

Each unchanged refresh returned a 24-byte revision response and skipped a 38.6 MB list. The request trace showed that hiding the empty start pane removed both the Ready and Git summary requests. The Ready command had competed with the revision check for the embedded database. Timing varies with host load. The cold request runs before the UI opens, and the results show no consistent improvement after edits. First load and changed lists still need attention.

### Embedded checks and personal replies

The next comparison ran the previous AILAB binary (e5c8a5bb), the candidate twice, then the previous binary again. All four runs used the same generated database, built Web View, 390 × 844 Chromium session settings and bd 1.4.2. Each started a fresh server. An external edit between reads changed the title of harbor-x0. Other builds ran during the first pair. A terminated candidate process was restarted before collecting its sample.

| Measurement | Previous | Candidate | Candidate | Previous |
| --- | ---: | ---: | ---: | ---: |
| Initial list | 13.061 s | 12.364 s | 10.693 s | 10.206 s |
| Refresh through permission response | 8.379 s | 2.835 s | 2.607 s | 6.123 s |
| Refresh until the button became available | 9.183 s | 3.646 s | 3.413 s | 6.421 s |
| End of external update to new title visible | 13.324 s | 10.633 s | 10.127 s | 10.069 s |

Both builds retained the 38.6 MB list on unchanged refresh, sent no hidden start pane requests and rechecked the reader grant. The 24-byte revision response alone does not measure total refresh traffic. The new server avoids personal comment scans without an actor and opens pure embedded reads in read-only mode. Waiting revision requests can share a completed database check. A journal-only patch still requires verification. The results support an improvement on unchanged refreshes. The full list remains expensive on first load and after edits.

## Four concurrent readers on AILAB

Compared 24718106 with borrowed list serialization and two response slots, in reverse order for the second pair. Each process used the same generated database with 100,000 issues, 3,000 changes and 3,000 main specifications. The browser test changed one title between runs. Builds were running on the host. The subsequent idle timeout refinement does not change how lists are encoded.

| Measurement | Previous | Borrowed | Borrowed | Previous |
| --- | ---: | ---: | ---: | ---: |
| Cold list including client decoding and digest | 14.194 s | 14.128 s | 13.424 s | 14.142 s |
| Warm list | 413 ms | 370 ms | 325 ms | 426 ms |
| Four concurrent warm lists, total | 502 ms | 408 ms | 364 ms | 512 ms |
| Peak server RSS through four readers | 646 MiB | 317 MiB | 318 MiB | 628 MiB |
| Portrait refresh through button availability | 4.228 s | 4.333 s | 4.001 s | 3.974 s |
| External update completion to visible title | 14.221 s | 13.973 s | 13.596 s | 13.692 s |

All four responses in each run matched the warm list byte for byte by digest. Peak RSS is Linux VmHWM for the server process only, including the cold read. The change roughly halved peak memory here. The 38.6 MB initial transfer and delay after edits remain open problems. Unchanged refresh skipped the list and rechecked permissions in every run.

## Board columns on a phone

The Board groups all filtered issues, then builds cards on demand. A short Board uses tabs. Above eight columns, the Board and the new-issue plan selector share a local search and eight-row pager. Counts use the number of issues so expanding workflow steps leaves them stable.

The Web View UI test “Find a column across thousands of plans” exercises 2,048 issues in separate plans and one empty column. Set `BOARD_STRESS=1` to exercise the larger fixture. A stress run used 100,000 issues in separate plans and the empty column on the production frontend in WebKit at 320 × 568. One column was mounted. From navigation to the visible finder took 2.652 s. Filling the search with `arrival` and rendering two matches took 41 ms. The test jumped to the last column without a second list request. This single run used an intercepted API response. It excludes Beads database reads and does not establish a time budget for real projects.

## Reusing priority order across desktop and Web View

The snapshot keeps issues in ascending priority groups. Each group uses descending creation time and ascending ID. Filtering keeps that order. For descending priority, the selector reverses the result and then each group. Missing or invalid dates require the original comparator. Desktop copies selected rows on a blocking worker. Web View serializes borrowed rows.

Compared e3851803 with the new selector on AILAB. Each Linux release process read the same embedded database with 100,033 issues, 3,000 generated changes and 3,000 main specs. The first pair overlapped Rust tests. The second pair reversed the order.

| Measurement | Previous | New | New | Previous |
| --- | ---: | ---: | ---: | ---: |
| First list including client decoding and digest | 12.754 s | 10.834 s | 10.026 s | 10.380 s |
| Warm list | 313 ms | 275 ms | 267 ms | 265 ms |
| Four concurrent warm lists, total | 328 ms | 301 ms | 321 ms | 297 ms |
| Peak server RSS through four readers | 318 MiB | 245 MiB | 245 MiB | 318 MiB |

Peak memory fell by about 23% in both pairs. Timings overlap. The server peak excludes the Beads subprocess and browser. The standalone `bd list` took 8.118 s and 7.396 s. The full response still contained 38,618,975 bytes.

All four processes returned identical ordered issue data for the default list, ascending priority and 60,025 open or in-progress issues. The comparison excluded each process’s own revision. Within each process, the four concurrent replies also matched the warm response byte for byte by digest.

In separate Chromium runs at 390 × 844, an unchanged refresh took 3.279 s on e3851803 and 3.258 s on 9a131bd8. Both rechecked reader access and skipped the full list and hidden panes. After an external `bd update` finished, the changed title appeared in 10.057 s and 10.039 s respectively. These single runs show that external edits still incur a substantial delay.
