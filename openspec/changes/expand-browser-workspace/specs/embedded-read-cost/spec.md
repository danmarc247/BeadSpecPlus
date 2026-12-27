## Purpose
Keep large embedded projects usable without discarding issue content or history.

## ADDED Requirements

### Requirement: Efficient detail reads
Reading an issue SHALL preserve dependency and issue details while avoiding unnecessary work.

#### Scenario: External change
- **WHEN** an external edit is read in a 100000 issue project
- **THEN** the edited value appears and the benchmark reports time and memory for comparison

### Requirement: Bounded Web View issue list encoding
Web View SHALL share the desktop filter and ordering rules and serialize the selected issues from a single snapshot without copying each issue. Large list encoding SHALL run outside the asynchronous request executor with a bound on concurrent responses.

#### Scenario: An authenticated browser filters a project
- **WHEN** a browser requests a filtered, sorted list
- **THEN** its issue data, ordering, count and revision match the desktop result from that snapshot
- **AND** repeated requests preserve the existing no-store and connection behavior

#### Scenario: A browser receives a large response slowly
- **WHEN** a response makes write progress at least once every 120 seconds
- **THEN** the server allows the transfer to continue even if its total duration exceeds 120 seconds
- **AND** a write stalled for 120 seconds releases the connection and any list permit

### Requirement: Independent views load without the issue list
Web View SHALL let users open Needs you, Gas City, Changes and main Specs without fetching all issues for header counts. Wide windows SHALL offer an explicit way to request counts. The choice SHALL NOT carry across projects.

#### Scenario: Costs in the Changes list
- **WHEN** a browser displays changes with saved run costs
- **THEN** it shows costs by change name without requesting the issue list
- **AND** desktop still uses issue labels to attribute local costs

#### Scenario: Opening Specs directly
- **WHEN** a desktop or browser user opens the Specs tab before Changes
- **THEN** the hidden Changes browser does not load its rows
- **AND** after visiting Changes its filters and position survive a visit to Specs

#### Scenario: Opening an independent view
- **WHEN** a browser opens Needs you, Gas City, Changes or Specs directly
- **THEN** the header does not request the issue list until the user asks for counts or opens a view that uses the list

### Requirement: Independent views stay independent across browser project switches
Web View SHALL preserve Needs you, Gas City, the Changes list or the main Specs tab when the destination supports the view. If the required tool is absent, it SHALL open Needs you. Other switches retain the normal initial view rules. A project change SHALL reset issue selection, filters, individual specs, city selections and the request for counts.

#### Scenario: Compare two projects without opening All
- **WHEN** a browser switches between compatible projects from an independent view
- **THEN** the destination opens the same view without requesting the complete issue list
- **AND** browser history entries from a different project cannot restore its selections in the destination

### Requirement: Reuse the snapshot order for issue lists
Desktop and Web View SHALL share one selection path and reuse the indexed order for priority lists when creation times are valid. The desktop SHALL prepare the owned result off the asynchronous executor.

#### Scenario: Reverse the priority direction
- **WHEN** a caller requests descending priority or the default list
- **THEN** priority groups appear in descending order while each group keeps newest creation time first, then ascending ID
- **AND** filters, deleted rows, timestamp offsets and fractional precision behave identically to the existing list

#### Scenario: Incomplete timestamps or custom sorting
- **WHEN** a timestamp is unavailable or the caller sorts by another field
- **THEN** the existing comparison rules still determine the order and the full result is available

### Requirement: Switch from a document without loading the issue list
Web View SHALL treat a plan as part of Changes for project switches and optional issue counts.

#### Scenario: Switch projects while reading a plan
- **WHEN** a reader or editor changes projects from an active or archived OpenSpec document
- **THEN** Web View opens Changes if the destination has OpenSpec and Needs you otherwise
- **AND** it clears the source document, filters and selected requirement without fetching that document or the full issue list from the destination
