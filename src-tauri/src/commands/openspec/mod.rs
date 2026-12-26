/// Commands for browsing and interacting with OpenSpec change artifacts.
///
/// All paths are resolved relative to the project root stored in `project_path`.
use std::collections::{BTreeMap, HashMap};
use std::path::Path;
use std::sync::{Arc, Mutex};

use crate::bd::api::BeadsDataSource;
use crate::bd::snapshot::{IssueRow, IssueSnapshot};
use crate::commands::read::string_field;
use crate::commands::spec_review::check_change_name;
use crate::commands::spec_review::files::replace_there;
use crate::commands::spec_review::remote::{RemoteError, RemoteFolder};
use crate::commands::spec_review::workflow::OpenSpec;
use crate::db::pool::ProjectRegistry;
use crate::openspec_home;
use crate::openspec_tasks::{
    beads_by_change_from_snapshot, beads_for_changes_from_snapshot,
    files::{files_below, preset_links, TaskRules, TaskText, TASKS},
    plan_files, replace_if_unchanged, resolve_inside_project, tick, Bead, SyncPlan, TaskDifference,
    WriteOutcome,
};
use crate::settings::AppSettings;
use crate::ssh::SshWorkspace;
use crate::wsl::WslWorkspace;
use serde_json::Value;

pub mod import;
mod remote;
pub mod sync;
pub(crate) mod task_files;

use remote::*;
pub use sync::reconcile_tasks_checkboxes_from_snapshot;
#[cfg(test)]
use sync::*;

// ── Data types ────────────────────────────────────────────────────────────────

/// Metadata for a single OpenSpec change directory.
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize, specta::Type)]
pub struct ChangeInfo {
    pub name: String,
    /// Canonical slug used for beads label matching (`openspec:<slug>`).
    /// For archived changes the leading `YYYY-MM-DD-` date prefix is stripped.
    pub slug: String,
    pub is_archived: bool,
    pub has_proposal: bool,
    pub has_design: bool,
    pub has_tasks: bool,
    /// The files with its tasks, from its folder. A workflow can name others than `tasks.md`.
    pub task_files: Vec<String>,
    pub last_modified: Option<String>,
    /// Specs it changes. One in a subfolder has a name such as `identity/keys`.
    pub specs: Vec<String>,
}

/// Task-completion progress derived from a `tasks.md` file.
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize, specta::Type)]
pub struct ChangeProgress {
    pub done: u32,
    pub total: u32,
}

/// Beads-import progress for a change. Counts non-feature/non-epic Beads
/// issues carrying the `openspec:<slug>` label across **all** statuses
/// (except `deleted`), so the OpenSpec card stays accurate even when the UI's
/// status filter would hide some of them.
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize, specta::Type)]
pub struct ChangeBeadsProgress {
    pub done: u32,
    pub total: u32,
    /// ID of the imported epic/feature for this change, if one exists.
    pub epic_id: Option<String>,
}

/// One end of an inter-change dependency edge, identified by the related
/// change's slug and the Beads epic ID that backs it.
#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize, serde::Deserialize, specta::Type)]
pub struct ChangeDepLink {
    pub slug: String,
    pub epic_id: String,
}

/// Progress of `tasks.md` for a single change.
#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize, serde::Deserialize, specta::Type)]
#[serde(tag = "state", rename_all = "snake_case")]
pub enum TaskProgressState {
    Missing,
    Counted { done: u32, total: u32 },
    Unreadable { error: String },
}

/// Beads import state for a single change. A failed Beads read is always
/// reported as `Unknown`, never as `NotImported`.
#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize, serde::Deserialize, specta::Type)]
#[serde(tag = "state", rename_all = "snake_case")]
pub enum BeadsChangeState {
    NotImported,
    Imported {
        done: u32,
        total: u32,
        epic_id: Option<String>,
        upstream: Vec<ChangeDepLink>,
        downstream: Vec<ChangeDepLink>,
    },
    Unknown {
        error: String,
    },
}

/// Combined summary for one OpenSpec change, computed in one backend pass.
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize, specta::Type)]
pub struct ChangeSummary {
    pub info: ChangeInfo,
    pub tasks: TaskProgressState,
    pub beads: BeadsChangeState,
}

/// Batched response for `list_change_summaries`.
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize, specta::Type)]
pub struct ChangeSummariesResponse {
    pub revision: u32,
    pub beads_error: Option<String>,
    pub changes: Vec<ChangeSummary>,
}

/// Upstream and downstream inter-change dependency lists for a single change.
/// `upstream` = changes this one is blocked by; `downstream` = changes that
/// depend on this one.
struct ChangeDependencies {
    upstream: Vec<ChangeDepLink>,
    downstream: Vec<ChangeDepLink>,
}

/// Result from running `openspec validate` against a change.
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize, specta::Type)]
pub struct ValidationResult {
    pub valid: bool,
    pub errors: Vec<String>,
}

/// What `reconcile_tasks_checkboxes_from_snapshot` did.
#[derive(Debug, Clone)]
pub struct SyncReport {
    pub changes_scanned: u32,
    pub lines_flipped: u32,
    pub lines_already_correct: u32,
    pub issues_unmatched: u32,
    pub errors: Vec<String>,
    /// Where `tasks.md` and Beads disagree and a person has to decide.
    pub differences: Vec<TaskDifference>,
}

// ── Helpers ───────────────────────────────────────────────────────────────────

/// Return the `openspec/changes` directory for `project_path`.
fn changes_dir(project_path: &str) -> std::path::PathBuf {
    Path::new(project_path).join("openspec/changes")
}

/// Return the `openspec/changes/archive` directory for `project_path`.
fn archive_dir(project_path: &str) -> std::path::PathBuf {
    Path::new(project_path).join("openspec/changes/archive")
}

/// The folder of a change, from the project.
fn change_folder(info: &ChangeInfo) -> String {
    let archive = if info.is_archived { "archive/" } else { "" };
    format!("openspec/changes/{archive}{}", info.name)
}

/// The specs among the files of a change, at any depth, as OpenSpec looks for them.
fn spec_ids(files: &[String]) -> Vec<String> {
    let mut ids: Vec<String> = files
        .iter()
        .filter_map(|file| file.strip_prefix("specs/")?.strip_suffix("/spec.md"))
        .map(str::to_owned)
        .collect();
    ids.sort();
    ids
}

fn change_info(
    name: &str,
    is_archived: bool,
    files: &[String],
    details: Option<&str>,
    rules: &TaskRules,
) -> ChangeInfo {
    let has = |name: &str| files.iter().any(|file| file == name);
    let task_files = rules.select(details, files);
    ChangeInfo {
        name: name.into(),
        slug: if is_archived {
            strip_date_prefix(name)
        } else {
            name.into()
        },
        is_archived,
        has_proposal: has("proposal.md"),
        has_design: has("design.md"),
        has_tasks: !task_files.is_empty(),
        task_files,
        last_modified: None,
        specs: spec_ids(files),
    }
}

/// The files that say when a change was last worked on.
fn dated_files(info: &ChangeInfo) -> impl Iterator<Item = &str> {
    let tasks = info.task_files.iter().map(String::as_str);
    ["proposal.md", "design.md"].into_iter().chain(tasks)
}

/// Strip a leading `YYYY-MM-DD-` prefix from an archived change directory name,
/// returning the canonical slug used for beads label matching.
fn strip_date_prefix(name: &str) -> String {
    let bytes = name.as_bytes();
    let is_date_prefix = bytes.len() > 11
        && bytes[0..4].iter().all(|b| b.is_ascii_digit())
        && bytes[4] == b'-'
        && bytes[5..7].iter().all(|b| b.is_ascii_digit())
        && bytes[7] == b'-'
        && bytes[8..10].iter().all(|b| b.is_ascii_digit())
        && bytes[10] == b'-';
    if is_date_prefix {
        name[11..].to_string()
    } else {
        name.to_string()
    }
}

/// Collect `ChangeInfo` for a single directory entry (active or archived).
fn change_info_for_dir(dir: &Path, is_archived: bool, rules: &TaskRules) -> Option<ChangeInfo> {
    if !dir.is_dir() {
        return None;
    }
    let name = dir.file_name()?.to_str()?;
    let details = std::fs::read_to_string(dir.join(".openspec.yaml")).ok();
    let files = files_below(dir);
    let mut info = change_info(name, is_archived, &files, details.as_deref(), rules);
    // In seconds since 1970, as text.
    info.last_modified = dated_files(&info)
        .filter_map(|file| dir.join(file).metadata().ok()?.modified().ok())
        .max()
        .map(|time| {
            time.duration_since(std::time::UNIX_EPOCH)
                .unwrap_or_default()
        })
        .map(|time| time.as_secs().to_string());
    Some(info)
}

/// Extract an OpenSpec task number such as `1.2` or `1.2.3`.
fn extract_task_num(s: &str) -> Option<String> {
    let number = s.split(' ').next()?;
    (number.contains('.')
        && number
            .split('.')
            .all(|part| !part.is_empty() && part.bytes().all(|byte| byte.is_ascii_digit())))
    .then(|| number.to_owned())
}

/// Resolve a task number from an issue's `task:<N.M>` label first, falling back to `extract_task_num(title)`.
fn resolve_task_num_from_labels_then_title(labels: &[String], title: &str) -> Option<String> {
    if let Some(num) = labels
        .iter()
        .find_map(|label| label.strip_prefix("task:"))
        .and_then(extract_task_num)
    {
        return Some(num);
    }
    extract_task_num(title)
}

/// Parse ordered `(num, description, checked)` entries from `tasks.md`.
fn parse_tasks_md_entries(tasks_md: &str) -> Vec<(String, String, bool)> {
    let mut entries = Vec::new();
    for line in tasks_md.lines() {
        let trimmed = line.trim_start();
        let (checked, rest) = if let Some(r) = trimmed.strip_prefix("- [ ] ") {
            (false, r)
        } else if let Some(r) = trimmed
            .strip_prefix("- [x] ")
            .or_else(|| trimmed.strip_prefix("- [X] "))
        {
            (true, r)
        } else {
            continue;
        };
        let Some(num) = extract_task_num(rest) else {
            continue;
        };
        let desc = rest
            .strip_prefix(&num)
            .map(str::trim)
            .unwrap_or("")
            .to_string();
        entries.push((num, desc, checked));
    }
    entries
}

#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize, serde::Deserialize, specta::Type)]
pub struct TaskMappingEntry {
    pub num: String,
    pub description: String,
    pub checked: bool,
    pub beads_issue_id: Option<String>,
    pub beads_status: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize, serde::Deserialize, specta::Type)]
pub struct ChangeTaskMapping {
    pub tasks: Vec<TaskMappingEntry>,
    pub has_legacy_orphans: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize, serde::Deserialize, specta::Type)]
pub struct SyncMissingResult {
    pub created: Vec<String>,
    pub errors: Vec<String>,
}

fn build_change_task_mapping(
    tasks_md: &str,
    snapshot: &IssueSnapshot,
    change_slug: &str,
) -> ChangeTaskMapping {
    let parsed = parse_tasks_md_entries(tasks_md);
    let mut by_num: HashMap<String, (String, String)> = HashMap::new();
    let mut unresolved_count = 0usize;

    for row in snapshot.change_issues(change_slug) {
        if row.is_epic() || row.task.task_type == "feature" || row.is_deleted() {
            continue;
        }
        match resolve_task_num_from_labels_then_title(&row.task.labels, &row.task.title) {
            Some(num) => {
                by_num
                    .entry(num)
                    .or_insert_with(|| (row.task.id.clone(), row.task.status.clone()));
            }
            None => unresolved_count += 1,
        }
    }

    let tasks = parsed
        .into_iter()
        .map(|(num, description, checked)| {
            let (beads_issue_id, beads_status) = match by_num.get(&num) {
                Some((id, status)) => (Some(id.clone()), Some(status.clone())),
                None => (None, None),
            };
            TaskMappingEntry {
                num,
                description,
                checked,
                beads_issue_id,
                beads_status,
            }
        })
        .collect();

    ChangeTaskMapping {
        tasks,
        has_legacy_orphans: unresolved_count > 0,
    }
}

fn extract_created_issue_id(stdout: &str) -> Option<String> {
    if let Ok(json) = serde_json::from_str::<serde_json::Value>(stdout.trim()) {
        if let Some(id) = json.get("id").and_then(serde_json::Value::as_str) {
            return Some(id.to_string());
        }
    }
    stdout
        .split_whitespace()
        .find(|token| {
            token.contains('-')
                && token
                    .chars()
                    .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '.')
        })
        .map(|s| {
            s.trim_end_matches(|c: char| !c.is_ascii_alphanumeric())
                .to_string()
        })
}

/// Read a numbered markdown checkbox and its checked state.
fn parse_task_line(line: &str) -> Option<(bool, String)> {
    let line = line.trim_start();
    if let Some(title) = line.strip_prefix("- [ ] ") {
        return extract_task_num(title).map(|number| (false, number));
    }
    let title = line
        .strip_prefix("- [x] ")
        .or_else(|| line.strip_prefix("- [X] "))?;
    extract_task_num(title).map(|number| (true, number))
}

/// Parse `tasks.md` and count tasks that the OpenSpec→Beads importer would
/// import — i.e. lines accepted by [`parse_task_line`] (`- [ ] N.M …`, with a
/// dotted-decimal task number). Unnumbered sub-bullets, acceptance-criteria
/// checklists, and manual verification checkboxes are intentionally excluded
/// so the spec progress bar stays aligned with `get_change_beads_progress`.
fn parse_progress(tasks_md: &str) -> ChangeProgress {
    let mut total: u32 = 0;
    let mut done: u32 = 0;
    for line in tasks_md.lines() {
        if let Some((checked, _num)) = parse_task_line(line) {
            total += 1;
            if checked {
                done += 1;
            }
        }
    }
    ChangeProgress { done, total }
}

// ── Commands ──────────────────────────────────────────────────────────────────

/// List all OpenSpec changes (active and archived) for the given project.
#[tauri::command]
pub async fn list_changes(project_path: String) -> Result<Vec<ChangeInfo>, String> {
    list_changes_in(&openspec_home::folder(&project_path).await?).await
}

/// The changes in a folder that [`openspec_home`] gave.
async fn list_changes_in(folder: &str) -> Result<Vec<ChangeInfo>, String> {
    if let Some(remote) = RemoteFolder::parse(folder)? {
        return remote_changes(&remote).await;
    }
    let folder = folder.to_owned();
    tokio::task::spawn_blocking(move || list_local_changes_in(&folder))
        .await
        .map_err(|error| format!("OpenSpec change listing failed: {error}"))
}

fn list_local_changes_in(folder: &str) -> Vec<ChangeInfo> {
    let base = changes_dir(folder);
    let arch = archive_dir(folder);

    let rules = TaskRules::here(Path::new(folder));
    let mut results: Vec<ChangeInfo> = Vec::new();

    // Active changes — direct subdirs of openspec/changes/ (skip "archive")
    if let Ok(entries) = std::fs::read_dir(&base) {
        for entry in entries.flatten() {
            let path = entry.path();
            if path.is_dir() {
                let name = path.file_name().and_then(|n| n.to_str()).unwrap_or("");
                if name == "archive" {
                    continue;
                }
                if let Some(info) = change_info_for_dir(&path, false, &rules) {
                    results.push(info);
                }
            }
        }
    }

    // Archived changes — subdirs of openspec/changes/archive/
    if arch.is_dir() {
        if let Ok(entries) = std::fs::read_dir(&arch) {
            for entry in entries.flatten() {
                let path = entry.path();
                if path.is_dir() {
                    if let Some(info) = change_info_for_dir(&path, true, &rules) {
                        results.push(info);
                    }
                }
            }
        }
    }

    // Sort: active before archived, then alphabetically
    results.sort_by(|a, b| a.is_archived.cmp(&b.is_archived).then(a.name.cmp(&b.name)));

    results
}

/// Read the raw content of a specific artifact file within a change directory.
///
/// `artifact` may be a simple filename (`"proposal.md"`) or a nested path
/// (`"specs/task-workspace/spec.md"`). Returns an error string if the file
/// cannot be read or if the resolved path escapes the change directory.
#[tauri::command]
pub async fn read_change_artifact(
    project_path: String,
    change: String,
    artifact: String,
) -> Result<String, String> {
    let project_path = openspec_home::folder(&project_path).await?;
    if let Some(remote) = SshWorkspace::parse(&project_path)? {
        check_remote_artifact(&change, &artifact)?;
        return remote
            .text(&[
                "sh",
                "-c",
                SSH_READ_ARTIFACT,
                "openspec-artifact",
                &change,
                &artifact,
            ])
            .await;
    }
    if let Some(wsl) = WslWorkspace::parse(&project_path)? {
        check_remote_artifact(&change, &artifact)?;
        return wsl
            .text(&[
                "sh",
                "-c",
                SSH_READ_ARTIFACT,
                "openspec-artifact",
                &change,
                &artifact,
            ])
            .await;
    }
    validate_change_id(&change)?;
    // Resolve the change directory (active or archived)
    let active_root = changes_dir(&project_path);
    let archive_root = archive_dir(&project_path);
    let active_change_dir = active_root.join(&change);
    let archive_change_dir = archive_root.join(&change);

    let active_path = active_change_dir.join(&artifact);
    let archive_path = archive_change_dir.join(&artifact);

    let (path, change_dir, root_dir) = if active_path.exists() {
        (active_path, active_change_dir, active_root)
    } else if archive_path.exists() {
        (archive_path, archive_change_dir, archive_root)
    } else {
        return Err(format!(
            "Artifact '{artifact}' not found for change '{change}' in project '{project_path}'"
        ));
    };

    // Security: prevent directory traversal by ensuring the resolved change
    // directory stays within openspec/changes (or archive) and the artifact
    // stays within the change directory.
    let canonical_root = root_dir
        .canonicalize()
        .map_err(|e| format!("Cannot resolve changes dir: {e}"))?;
    let canonical_change = change_dir
        .canonicalize()
        .map_err(|e| format!("Cannot resolve change dir: {e}"))?;
    if !canonical_change.starts_with(&canonical_root) {
        return Err("path traversal denied".to_string());
    }
    let canonical_full = path
        .canonicalize()
        .map_err(|e| format!("Cannot resolve artifact path: {e}"))?;
    if !canonical_full.starts_with(&canonical_change) {
        return Err("path traversal denied".to_string());
    }

    const MAX_ARTIFACT_BYTES: u64 = 4 * 1024 * 1024;
    let meta = std::fs::metadata(&canonical_full)
        .map_err(|e| format!("Failed to read artifact metadata: {e}"))?;
    if meta.len() > MAX_ARTIFACT_BYTES {
        return Err(format!(
            "Artifact '{artifact}' is too large to read ({} bytes)",
            meta.len()
        ));
    }

    std::fs::read_to_string(&canonical_full).map_err(|e| format!("Failed to read artifact: {e}"))
}

/// The task files of a change, read as one text.
async fn read_task_text(project_path: &str, change: &str) -> Result<TaskText, String> {
    let info = list_changes(project_path.to_owned())
        .await?
        .into_iter()
        .find(|info| info.name == change)
        .filter(|info| info.has_tasks)
        .ok_or_else(|| format!("The change '{change}' has no list of tasks"))?;
    let mut files = Vec::with_capacity(info.task_files.len());
    for file in info.task_files {
        let text = read_change_artifact(project_path.into(), change.into(), file.clone()).await?;
        files.push((file, text));
    }
    Ok(TaskText::new(files))
}

/// Count done/total checkboxes in a change's task files.
#[tauri::command]
pub async fn get_change_progress(
    project_path: String,
    change: String,
) -> Result<ChangeProgress, String> {
    Ok(parse_progress(
        &read_task_text(&project_path, &change).await?.text,
    ))
}

/// Count Beads issues tagged `openspec:<slug>` for this change, regardless of
/// any UI-level status filter. Returns `done` (closed non-feature/non-epic
/// tasks), `total` (all non-feature/non-epic tasks), and `epic_id` (the single
/// feature/epic-typed issue, if present).
#[tauri::command]
pub async fn get_change_beads_progress(
    project_path: String,
    change_slug: String,
    registry: tauri::State<'_, Arc<ProjectRegistry>>,
) -> Result<ChangeBeadsProgress, String> {
    let source = match registry.get(&project_path).await {
        Ok(source) => source,
        Err(_) if registry.is_open_without_beads(&project_path).await => {
            return Ok(ChangeBeadsProgress {
                done: 0,
                total: 0,
                epic_id: None,
            });
        }
        Err(_) => {
            return Err(format!(
                "Project not connected — call connect_project first for '{project_path}'"
            ));
        }
    };
    Ok(change_beads_progress(
        &*source.snapshot().await?,
        &change_slug,
    ))
}

/// Map every numbered task in `tasks.md` for `change_slug` to its linked Beads issue (if any)
/// and report whether legacy orphan issues without `task:<N.M>` / `N.M ` titles exist.
#[tauri::command]
pub async fn get_change_task_mapping(
    project_path: String,
    change_slug: String,
    registry: tauri::State<'_, Arc<ProjectRegistry>>,
) -> Result<ChangeTaskMapping, String> {
    let tasks_md = read_change_artifact(
        project_path.clone(),
        change_slug.clone(),
        "tasks.md".to_string(),
    )
    .await?;
    let source = match registry.get(&project_path).await {
        Ok(source) => source,
        Err(_) if registry.is_open_without_beads(&project_path).await => {
            let tasks = parse_tasks_md_entries(&tasks_md)
                .into_iter()
                .map(|(num, description, checked)| TaskMappingEntry {
                    num,
                    description,
                    checked,
                    beads_issue_id: None,
                    beads_status: None,
                })
                .collect();
            return Ok(ChangeTaskMapping {
                tasks,
                has_legacy_orphans: false,
            });
        }
        Err(_) => {
            return Err(format!(
                "Project not connected — call connect_project first for '{project_path}'"
            ));
        }
    };
    let snapshot = source.snapshot().await?;
    Ok(build_change_task_mapping(
        &tasks_md,
        &snapshot,
        &change_slug,
    ))
}

/// Deterministic OpenSpec scenario-to-test coverage report (`spec-guard` convention).
#[tauri::command]
pub async fn check_spec_coverage(
    project_path: String,
    change_slug: Option<String>,
) -> Result<crate::spec_guard::SpecCoverageReport, String> {
    if project_path.starts_with("ssh://") {
        return Err("Spec coverage scanning is available for local and WSL projects only.".into());
    }
    tokio::task::spawn_blocking(move || {
        crate::spec_guard::analyze_spec_coverage(
            std::path::Path::new(&project_path),
            change_slug.as_deref(),
        )
    })
    .await
    .map_err(|e| format!("Spec coverage task failed: {e}"))?
}

/// Build a budgeted, task-scoped context pack (`spec-ctx` convention) for one task.
#[tauri::command]
pub async fn build_task_context_pack(
    project_path: String,
    change_slug: String,
    task_num: String,
    budget_chars: Option<u32>,
) -> Result<crate::spec_guard::TaskContextPack, String> {
    if project_path.starts_with("ssh://") {
        return Err("Task context packs are available for local and WSL projects only.".into());
    }
    tokio::task::spawn_blocking(move || {
        crate::spec_guard::build_task_context_pack(
            std::path::Path::new(&project_path),
            &change_slug,
            &task_num,
            budget_chars,
        )
    })
    .await
    .map_err(|e| format!("Task context pack task failed: {e}"))?
}

/// Return opt-in non-blocking `SessionStart` hook configurations for coding agents.
#[tauri::command]
pub async fn get_session_start_hook_configs(
) -> Result<Vec<crate::agents::session_hooks::SessionStartHookConfig>, String> {
    Ok(crate::agents::session_hooks::session_start_hook_configs(
        "beadspec-mcp",
    ))
}

/// Create Beads tasks for every unbound entry in `tasks.md` for `change_slug`, tagging each
/// with `openspec:<change_slug>` and `task:<N.M>` and linking it to `epic_id`.
/// Refuses cleanly when `has_legacy_orphans` is true.
#[tauri::command]
pub async fn sync_missing_beads_tasks(
    project_path: String,
    change_slug: String,
    epic_id: String,
    registry: tauri::State<'_, Arc<ProjectRegistry>>,
    settings: tauri::State<'_, Arc<std::sync::Mutex<crate::settings::AppSettings>>>,
) -> Result<SyncMissingResult, String> {
    crate::permissions::require_write_state(&settings, &project_path)?;
    let source = registry.get(&project_path).await?;
    crate::permissions::require_write_for_source(&settings, &source)?;
    let tasks_md = read_change_artifact(
        project_path.clone(),
        change_slug.clone(),
        "tasks.md".to_string(),
    )
    .await?;
    let snapshot = source.snapshot().await?;
    let mapping = build_change_task_mapping(&tasks_md, &snapshot, &change_slug);
    if mapping.has_legacy_orphans {
        return Err(format!(
            "legacy import detected for change {change_slug} — sync disabled. Resolve manually or remove the orphan label."
        ));
    }
    let change_label = format!("openspec:{change_slug}");
    let mut created = Vec::new();
    let mut errors = Vec::new();

    for entry in mapping
        .tasks
        .into_iter()
        .filter(|entry| entry.beads_issue_id.is_none())
    {
        let title = if entry.description.is_empty() {
            entry.num.clone()
        } else {
            format!("{} {}", entry.num, entry.description)
        };
        let description = format!(
            "openspec/changes/{change_slug}/tasks.md §{}. {}",
            entry.num, entry.description
        );
        let create_out = source
            .run_cli(&[
                "create",
                "--title",
                &title,
                "--description",
                &description,
                "--type=task",
                "--priority=2",
                "--json",
            ])
            .await;
        let new_id = match create_out {
            Ok(out) => match extract_created_issue_id(&out) {
                Some(id) => id,
                None => {
                    errors.push(format!("{}: could not parse created issue ID", entry.num));
                    continue;
                }
            },
            Err(err) => {
                errors.push(format!("{}: {err}", entry.num));
                continue;
            }
        };

        let task_label = format!("task:{}", entry.num);
        if let Err(err) = source
            .run_cli(&[
                "update",
                &new_id,
                "--add-label",
                &change_label,
                "--add-label",
                &task_label,
            ])
            .await
        {
            errors.push(format!("{new_id}: {err}"));
        }
        if !epic_id.trim().is_empty() {
            if let Err(err) = source.run_cli(&["dep", "add", &new_id, &epic_id]).await {
                errors.push(format!("{new_id}: {err}"));
            }
        }
        created.push(new_id);
    }

    if !created.is_empty() {
        let _ = source.snapshot().await;
    }

    Ok(SyncMissingResult { created, errors })
}

fn change_beads_progress(snapshot: &IssueSnapshot, change_slug: &str) -> ChangeBeadsProgress {
    let mut progress = ChangeBeadsProgress {
        done: 0,
        total: 0,
        epic_id: None,
    };
    for row in snapshot.change_issues(change_slug) {
        if row.is_epic() {
            progress.epic_id.get_or_insert_with(|| row.task.id.clone());
        } else {
            progress.total += 1;
            progress.done += u32::from(row.task.status == "closed");
        }
    }
    progress
}

/// The changes linked to an epic, through edges between epics in either direction.
fn change_dependency_links(snapshot: &IssueSnapshot, epic_id: &str) -> ChangeDependencies {
    let link = |row: &IssueRow| {
        let other_change = row.task.id != epic_id && row.is_epic() && !row.is_deleted();
        let slug = row.change_slugs().next().filter(|_| other_change)?;
        Some(ChangeDepLink {
            slug: slug.to_owned(),
            epic_id: row.task.id.clone(),
        })
    };
    ChangeDependencies {
        upstream: snapshot
            .get(epic_id)
            .into_iter()
            .flat_map(|epic| &epic.links)
            .filter_map(|edge| link(snapshot.get(&edge.target)?))
            .collect(),
        downstream: snapshot
            .dependents(epic_id)
            .filter_map(|(row, _)| link(row))
            .collect(),
    }
}

/// List every OpenSpec change with the progress of its tasks, Beads progress,
/// and inter-change links in one backend pass using the shared snapshot.
#[tauri::command]
pub async fn list_change_summaries(
    project_path: String,
    registry: tauri::State<'_, Arc<ProjectRegistry>>,
) -> Result<ChangeSummariesResponse, String> {
    let source = match registry.get(&project_path).await {
        Ok(source) => Some(source),
        Err(_) if registry.is_open_without_beads(&project_path).await => None,
        Err(_) => {
            return Err(format!(
                "Project not connected — call connect_project first for '{project_path}'"
            ));
        }
    };
    load_change_summaries(&project_path, source.as_ref()).await
}

/// `None` when there is no such file.
fn read_inside(project_root: &Path, path: &Path) -> Result<Option<String>, String> {
    let Some(resolved) = resolve_inside_project(project_root, path)? else {
        return Ok(None);
    };
    let bytes = std::fs::read(resolved).map_err(|error| format!("read failed: {error}"))?;
    String::from_utf8(bytes)
        .map(Some)
        .map_err(|error| format!("invalid UTF-8: {error}"))
}

/// Adds the files of one change up. One file that cannot be read makes the sum wrong.
fn count_files(
    mut files: impl Iterator<Item = Result<ChangeProgress, String>>,
) -> TaskProgressState {
    let sum = files.try_fold((0, 0), |(done, total), count| {
        count.map(|count| (done + count.done, total + count.total))
    });
    match sum {
        Ok((done, total)) => TaskProgressState::Counted { done, total },
        Err(error) => TaskProgressState::Unreadable { error },
    }
}

async fn load_openspec_tasks(
    project_path: &str,
) -> Result<Vec<(ChangeInfo, TaskProgressState)>, String> {
    let folder = openspec_home::folder(project_path).await?;
    let changes = list_changes_in(&folder).await?;
    if !changes.iter().any(|info| info.has_tasks) {
        return Ok(changes
            .into_iter()
            .map(|info| (info, TaskProgressState::Missing))
            .collect());
    }
    if let Some(counts) = remote_task_counts(&folder, &changes).await? {
        return Ok(changes
            .into_iter()
            .map(|info| {
                let tasks = if !info.has_tasks {
                    TaskProgressState::Missing
                } else {
                    let folder = change_folder(&info);
                    let count = |file: &String| match &counts {
                        Ok(counts) => counts
                            .get(&format!("{folder}/{file}"))
                            .cloned()
                            .ok_or_else(|| format!("Failed to read {file}")),
                        Err(error) => Err(error.clone()),
                    };
                    count_files(info.task_files.iter().map(count))
                };
                (info, tasks)
            })
            .collect());
    }
    let root = std::path::PathBuf::from(folder);
    tokio::task::spawn_blocking(move || {
        changes
            .into_iter()
            .map(|info| {
                let tasks = if !info.has_tasks {
                    TaskProgressState::Missing
                } else {
                    let folder = root.join(change_folder(&info));
                    let count = |file: &String| {
                        read_inside(&root, &folder.join(file))?
                            .map(|text| parse_progress(&text))
                            .ok_or_else(|| format!("Failed to read {file}"))
                    };
                    count_files(info.task_files.iter().map(count))
                };
                (info, tasks)
            })
            .collect()
    })
    .await
    .map_err(|error| format!("OpenSpec task reader failed: {error}"))
}

pub(crate) async fn load_change_summaries(
    project_path: &str,
    source: Option<&BeadsDataSource>,
) -> Result<ChangeSummariesResponse, String> {
    let openspec_fut = load_openspec_tasks(project_path);
    let snapshot_fut = async {
        match source {
            Some(source) => match source.snapshot().await {
                Ok(snapshot) => (snapshot.revision, None, Some(snapshot)),
                Err(error) => (0, Some(error), None),
            },
            None => (0, None, None),
        }
    };
    let (changes_result, (revision, beads_error, snapshot)) =
        tokio::join!(openspec_fut, snapshot_fut);
    let changes_with_tasks = changes_result?;

    let mut summaries = Vec::with_capacity(changes_with_tasks.len());
    for (info, tasks) in changes_with_tasks {
        let beads = match (&snapshot, &beads_error) {
            (Some(snapshot), _) => {
                let progress = change_beads_progress(snapshot, &info.slug);
                if progress.epic_id.is_some() || progress.total > 0 {
                    let links = progress
                        .epic_id
                        .as_deref()
                        .map(|epic_id| change_dependency_links(snapshot, epic_id))
                        .unwrap_or(ChangeDependencies {
                            upstream: Vec::new(),
                            downstream: Vec::new(),
                        });
                    BeadsChangeState::Imported {
                        done: progress.done,
                        total: progress.total,
                        epic_id: progress.epic_id,
                        upstream: links.upstream,
                        downstream: links.downstream,
                    }
                } else {
                    BeadsChangeState::NotImported
                }
            }
            (None, Some(error)) => BeadsChangeState::Unknown {
                error: error.clone(),
            },
            (None, None) => BeadsChangeState::NotImported,
        };

        summaries.push(ChangeSummary { info, tasks, beads });
    }

    Ok(ChangeSummariesResponse {
        revision,
        beads_error,
        changes: summaries,
    })
}

fn validate_change_id(change: &str) -> Result<(), String> {
    if change.is_empty()
        || change.starts_with('-')
        || !change
            .bytes()
            .all(|c| c.is_ascii_alphanumeric() || c == b'-')
    {
        return Err("Invalid OpenSpec change ID".into());
    }
    Ok(())
}

/// Run OpenSpec directly and read its structured validation report.
#[tauri::command]
pub async fn run_openspec_validate(
    project_path: String,
    change: String,
    settings: tauri::State<'_, Arc<Mutex<AppSettings>>>,
) -> Result<ValidationResult, String> {
    let openspec_path = settings
        .lock()
        .unwrap_or_else(|error| error.into_inner())
        .binary_paths
        .openspec
        .clone();
    validate_open_spec_with_path(&project_path, &change, &openspec_path).await
}

pub async fn validate_open_spec(
    project_path: &str,
    change: &str,
) -> Result<ValidationResult, String> {
    validate_open_spec_with_path(project_path, change, "").await
}

pub(crate) async fn validate_open_spec_with_path(
    project_path: &str,
    change: &str,
    openspec_path: &str,
) -> Result<ValidationResult, String> {
    validate_change_id(change)?;
    let folder = openspec_home::folder(project_path).await?;
    let output = OpenSpec::at(&folder, openspec_path)?
        .output(&[
            "validate",
            change,
            "--type",
            "change",
            "--json",
            "--no-interactive",
        ])
        .await?;

    let report: Value = serde_json::from_slice(&output.stdout).map_err(|_| {
        let error = String::from_utf8_lossy(&output.stderr);
        format!(
            "OpenSpec did not return a validation report. {}",
            error.trim()
        )
    })?;
    let item = report["items"]
        .as_array()
        .and_then(|items| items.first())
        .ok_or("OpenSpec did not return a result for this change")?;
    let valid = item["valid"]
        .as_bool()
        .ok_or("OpenSpec returned a result without a validity status")?
        && output.exit_code == Some(0);
    let errors = if valid {
        vec![]
    } else {
        item["issues"]
            .as_array()
            .into_iter()
            .flatten()
            .filter_map(|issue| issue["message"].as_str().map(str::to_owned))
            .collect()
    };
    Ok(ValidationResult { valid, errors })
}

#[cfg(test)]
mod tests;
