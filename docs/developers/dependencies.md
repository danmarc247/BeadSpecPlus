# Dependencies and security audits

BeadSpec+ uses npm packages managed by Bun (`package.json`, `bun.lock`, and `docs-site/`) and Rust crates managed by Cargo (`src-tauri/Cargo.toml`, `src-tauri/Cargo.lock`).

## Repeatable dependency check

Run the non-destructive report from the repository root:

```bash
bun run deps:check
```

Options:

- `--json` prints the structured report as JSON.
- `--offline` skips registry queries and prints the table layout without network access.
- `--fail-on-advisory` exits with code `1` when any npm or RustSec vulnerability is reported.

The script runs:

1. `bun outdated` and `bun audit` in the repository root and in `docs-site/`.
2. `cargo outdated --manifest-path src-tauri/Cargo.toml --root-deps-only --format json` when `cargo-outdated` is installed.
3. `cargo audit --file src-tauri/Cargo.lock --json` when `cargo-audit` is installed.

To install the optional Cargo subcommands locally:

```bash
cargo install --locked cargo-outdated cargo-audit
```

When either Cargo subcommand is absent, `bun run deps:check` still completes and prints the direct crate count from `cargo metadata`.

## Automated CI checks

- **Security Audit** (`.github/workflows/security-audit.yml`) runs weekly on Mondays at 06:23 UTC, on pushes to `main` and pull requests that change `package.json`, `bun.lock`, `docs-site/package.json`, `docs-site/bun.lock`, `src-tauri/Cargo.toml`, or `src-tauri/Cargo.lock`, and via `workflow_dispatch`. It runs `bun audit` and `cargo audit --file src-tauri/Cargo.lock`, publishes the results to the workflow summary, and fails when a vulnerability is found. Notices about unmaintained crates do not fail it.
- **Release gate** (`.github/workflows/release.yml`) runs `verify-checks` before `draft` and `build`. A tag release proceeds only when both `CI` and `Integration` completed with `success` for `github.sha`. Manual `workflow_dispatch` runs accept `test=true` (dry-run draft without a tag) or `skip_checks=true` (documented manual recovery only); tag pushes never bypass the gate.

## Updating dependencies

### JavaScript

1. Review outdated packages with `bun run deps:check`.
2. Update chosen packages in `package.json` (and `docs-site/package.json` when applicable) and refresh lockfiles with `bun update` or `bun install`.
3. Verify with `bun run check`, `bun run build:web`, and the affected Playwright UI tests.

### Rust

1. Update lockfile versions with `cargo update --manifest-path src-tauri/Cargo.toml` (or bump versions in `src-tauri/Cargo.toml`).
2. Keep `tokio` scoped to the features actually used (`fs`, `io-util`, `macros`, `net`, `process`, `rt-multi-thread`, `signal`, `sync`, `time`) rather than `full`.
3. When updating `specta`, `specta-typescript`, or `tauri-specta`, regenerate TypeScript bindings with `bun run gen-bindings` and commit `src/bindings.ts`.
4. Verify with `cargo fmt --check`, `cargo clippy --all-targets -- -D warnings`, and `cargo test`, then run `cargo clean --manifest-path src-tauri/Cargo.toml`.

## Crate decisions

### `jiff` for dates and times

`jiff` replaced `chrono`, which RUSTSEC-2026-0543 reports as unmaintained. `rmcp` brings `jiff` as well, so the app now contains one date library instead of two.

Reading and writing times is done in `src-tauri/src/clock.rs`. Every time that BeadSpec+ writes is UTC with milliseconds (`2026-12-27T09:30:00.000Z`), so texts sort like the times they name. Calendar days use the time zone of the computer (`commands/issue_fields.rs`, `commands/issue_changes.rs`). On Windows, which has no time zone database of its own, `jiff` includes one.
