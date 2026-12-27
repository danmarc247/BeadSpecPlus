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
