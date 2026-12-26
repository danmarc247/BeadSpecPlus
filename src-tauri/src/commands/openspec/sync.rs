//! Keeping the checkboxes of `tasks.md` and the state of the issues the same.
use super::*;

/// Reconcile the task files of the active OpenSpec changes with the status of their issues,
/// or only of the changes in `only_changes`.
///
/// Ticks tasks whose linked Beads issues are all closed. Never removes an existing
/// tick; disagreements are reported in `SyncReport::differences`.
/// This function never returns an error. Failures are collected in `SyncReport::errors`.
pub async fn reconcile_tasks_checkboxes_from_snapshot(
    project_path: &str,
    snapshot: &IssueSnapshot,
    only_changes: Option<&std::collections::HashSet<String>>,
) -> SyncReport {
    let by_change = match only_changes {
        Some(only) => beads_for_changes_from_snapshot(snapshot, only),
        None => beads_by_change_from_snapshot(snapshot),
    };
    // Without an issue there is nothing to tick, and nothing to ask a host for.
    if by_change.is_empty() {
        return empty_sync_report();
    }
    let reads_all = only_changes.is_none();
    sync_linked_changes(project_path, by_change, reads_all)
        .await
        .unwrap_or_else(|error| {
            let mut report = empty_sync_report();
            report.errors.push(error);
            report
        })
}

pub(super) async fn sync_linked_changes(
    project_path: &str,
    by_change: HashMap<String, Vec<Bead>>,
    reads_all: bool,
) -> Result<SyncReport, String> {
    let folder = openspec_home::folder(project_path).await?;
    if let Some(remote) = RemoteFolder::parse(&folder)? {
        let mut changes = remote_active_changes(&remote).await?;
        changes.retain(|change| by_change.contains_key(&change.name));
        return Ok(reconcile_remote_changes(&remote, &changes, &by_change, reads_all).await);
    }
    let in_worktrees = crate::openspec_worktrees::active_worktree_slugs(&folder).await?;
    tokio::task::spawn_blocking(move || {
        let mut change_slugs = active_change_slugs(&folder);
        change_slugs.retain(|slug| {
            by_change.contains_key(slug)
                && !in_worktrees.contains(slug)
                && crate::openspec_worktrees::validate_change_slug(slug)
                    .map_or(true, |normalized| !in_worktrees.contains(&normalized))
        });
        reconcile_changes_with_beads(&folder, &change_slugs, &by_change)
    })
    .await
    .map_err(|error| format!("The tasks could not be compared: {error}"))
}

pub(super) async fn remote_active_changes(
    remote: &RemoteFolder,
) -> Result<Vec<ChangeInfo>, String> {
    let mut changes = remote_changes(remote).await?;
    changes.retain(|change| !change.is_archived && change.has_tasks);
    Ok(changes)
}

pub(super) fn active_change_slugs(project_path: &str) -> Vec<String> {
    let base = changes_dir(project_path);
    let mut change_slugs: Vec<String> = match std::fs::read_dir(&base) {
        Err(_) => return Vec::new(),
        Ok(entries) => entries
            .flatten()
            .filter_map(|e| {
                let path = e.path();
                if !path.is_dir() {
                    return None;
                }
                let name = path.file_name()?.to_str()?.to_string();
                if name == "archive" {
                    None
                } else {
                    Some(name)
                }
            })
            .collect(),
    };
    change_slugs.sort();
    change_slugs
}

impl SyncReport {
    /// Adds what a finished comparison found.
    fn add(&mut self, plan: SyncPlan) {
        self.lines_already_correct = self
            .lines_already_correct
            .saturating_add(plan.already_correct);
        self.issues_unmatched = self.issues_unmatched.saturating_add(plan.unmatched);
        self.differences.extend(plan.differences);
    }

    fn add_ticks(&mut self, ticks: usize) {
        let ticks = u32::try_from(ticks).unwrap_or(u32::MAX);
        self.lines_flipped = self.lines_flipped.saturating_add(ticks);
    }
}

/// Ticks finished tasks on another computer. The first missing answer ends it: every further
/// command would wait for its time limit too.
pub(super) async fn reconcile_remote_changes(
    remote: &RemoteFolder,
    changes: &[ChangeInfo],
    by_change: &HashMap<String, Vec<Bead>>,
    reads_all: bool,
) -> SyncReport {
    let mut report = empty_sync_report();
    let mut wanted: Vec<(&ChangeInfo, &[Bead])> = Vec::new();
    let mut paths = Vec::new();
    for change in changes {
        let name = &change.name;
        let Some(beads) = by_change.get(name) else {
            continue;
        };
        if validate_change_id(name).is_err() {
            continue;
        }
        let mut files = change.task_files.iter();
        if let Err(error) = files.try_for_each(|file| check_remote_artifact(name, file)) {
            report.errors.push(format!("{name}: {error}"));
            continue;
        }
        wanted.push((change, beads));
        let named = change.task_files.iter();
        let named = named.filter(|file| !reads_all || *file != TASKS);
        paths.extend(named.map(|file| format!("{name}/{file}")));
    }
    if wanted.is_empty() {
        return report;
    }
    let texts = match task_files::read(remote, reads_all, &paths).await {
        Ok(texts) => texts,
        Err(error) => {
            report.errors.push(error);
            return report;
        }
    };
    for (change, beads) in wanted {
        report.changes_scanned = report.changes_scanned.saturating_add(1);
        let synced = sync_remote_change(remote, change, &texts, beads, &mut report, || {}).await;
        match synced {
            Ok(()) => {}
            Err(RemoteError::Refused(error)) => {
                report.errors.push(format!("{}/{error}", change.name));
            }
            Err(RemoteError::NoAnswer(error)) => {
                report.errors.push(error);
                break;
            }
        }
    }
    report
}

/// Ticks finished tasks for one change on another computer using conflict-checked atomic
/// replacement. If a file is not as in `texts` any more, re-reads and retries once; if still
/// changing, skips the write without overwriting concurrent edits.
pub(super) async fn sync_remote_change(
    remote: &RemoteFolder,
    change: &ChangeInfo,
    texts: &HashMap<String, String>,
    beads: &[Bead],
    report: &mut SyncReport,
    mut before_write: impl FnMut(),
) -> Result<(), RemoteError> {
    let change_id = &change.name;
    let paths: Vec<String> = change
        .task_files
        .iter()
        .map(|file| format!("{change_id}/{file}"))
        .collect();
    let mut again = None;
    for is_last in [false, true] {
        let texts = again.as_ref().unwrap_or(texts);
        let mut files = Vec::with_capacity(paths.len());
        for (file, path) in change.task_files.iter().zip(&paths) {
            let text = texts.get(path).ok_or_else(|| {
                RemoteError::Refused(format!("{file}: the file could not be read"))
            })?;
            files.push((file.clone(), text.clone()));
        }
        let tasks = TaskText::new(files);
        let plan = plan_files(change_id, &tasks, beads);
        let mut changed = None;
        for (file, text, markers) in tasks.split(&plan.ticks) {
            let updated = String::from_utf8(tick(text, &markers))
                .map_err(|error| RemoteError::Refused(format!("{file}: invalid UTF-8: {error}")))?;
            let path = format!("{}/{file}", change_folder(change));
            before_write();
            match replace_there(remote, &path, text, &updated).await {
                Ok(true) => report.add_ticks(markers.len()),
                Ok(false) => changed = Some(file.to_owned()),
                Err(RemoteError::Refused(error)) => {
                    return Err(RemoteError::Refused(format!(
                        "{file}: write failed: {error}"
                    )));
                }
                Err(error) => return Err(error),
            }
        }
        match changed {
            None => {
                report.add(plan);
                return Ok(());
            }
            Some(file) if is_last => {
                return Err(RemoteError::Refused(format!(
                    "{file}: changed while syncing; write skipped"
                )));
            }
            Some(_) => {
                let read = task_files::read(remote, false, &paths).await;
                again = Some(read.map_err(RemoteError::NoAnswer)?);
            }
        }
    }
    Ok(())
}

pub(super) fn empty_sync_report() -> SyncReport {
    SyncReport {
        changes_scanned: 0,
        lines_flipped: 0,
        lines_already_correct: 0,
        issues_unmatched: 0,
        errors: vec![],
        differences: vec![],
    }
}

#[cfg(test)]
pub(super) fn reconcile_tasks_with_issues(
    project_path: &str,
    change_slugs: &[String],
    all_issues: Result<Vec<Value>, String>,
) -> SyncReport {
    let all_issues = match all_issues {
        Ok(issues) => issues,
        Err(error) => {
            let mut report = empty_sync_report();
            report.errors.push(format!("bd list failed: {error}"));
            return report;
        }
    };
    let by_change = crate::openspec_tasks::beads_by_change(&all_issues);
    reconcile_changes_with_beads(project_path, change_slugs, &by_change)
}

pub(super) fn reconcile_changes_with_beads(
    project_path: &str,
    change_slugs: &[String],
    by_change: &std::collections::HashMap<String, Vec<Bead>>,
) -> SyncReport {
    let mut report = empty_sync_report();
    if change_slugs.is_empty() {
        return report;
    }
    let project_root = Path::new(project_path);
    let rules = TaskRules::here(project_root);
    for change_id in change_slugs {
        report.changes_scanned = report.changes_scanned.saturating_add(1);
        let dir = changes_dir(project_path).join(change_id);
        let beads = by_change.get(change_id).map(Vec::as_slice).unwrap_or(&[]);
        let files = change_info_for_dir(&dir, false, &rules).map(|info| info.task_files);
        if let Err(error) = sync_change(
            project_root,
            &dir,
            change_id,
            &files.unwrap_or_default(),
            beads,
            &mut report,
        ) {
            report.errors.push(format!("{change_id}/{error}"));
        }
    }
    report
}

/// Ticks the finished tasks of one change. A file that changes meanwhile is compared once more.
pub(super) fn sync_change(
    project_root: &Path,
    dir: &Path,
    change_id: &str,
    files: &[String],
    beads: &[Bead],
    report: &mut SyncReport,
) -> Result<(), String> {
    for is_last in [false, true] {
        let mut texts = Vec::with_capacity(files.len());
        for file in files {
            match read_inside(project_root, &dir.join(file)) {
                Ok(Some(text)) => texts.push((file.clone(), text)),
                Ok(None) => {}
                Err(error) => return Err(format!("{file}: {error}")),
            }
        }
        if texts.is_empty() {
            return Ok(());
        }
        let tasks = TaskText::new(texts);
        let plan = plan_files(change_id, &tasks, beads);
        let mut changed = None;
        for (file, text, markers) in tasks.split(&plan.ticks) {
            let updated = tick(text, &markers);
            match replace_if_unchanged(project_root, &dir.join(file), text.as_bytes(), &updated) {
                Ok(WriteOutcome::Written) => report.add_ticks(markers.len()),
                Ok(WriteOutcome::ChangedSinceRead) => changed = Some(file.to_owned()),
                Err(error) => return Err(format!("{file}: {error}")),
            }
        }
        match changed {
            None => {
                report.add(plan);
                return Ok(());
            }
            Some(file) if is_last => {
                return Err(format!("{file}: changed while syncing; write skipped"));
            }
            Some(_) => {}
        }
    }
    Ok(())
}

/// Where the tasks of one change and Beads disagree. Reads only: unlike a sync
/// it ticks nothing, so it also works for SSH projects.
pub(super) async fn plan_differences(
    project_path: &str,
    change: &str,
    snapshot: &IssueSnapshot,
) -> Result<Vec<TaskDifference>, String> {
    check_change_name(change)?;
    let tasks = read_task_text(project_path, change).await?;
    let by_change = beads_by_change_from_snapshot(snapshot);
    let beads = by_change.get(change).map(Vec::as_slice).unwrap_or(&[]);
    Ok(plan_files(change, &tasks, beads).differences)
}

/// The tasks of a change that Beads sees differently, for a person to settle.
#[tauri::command]
pub async fn list_plan_differences(
    project_path: String,
    change: String,
    registry: tauri::State<'_, Arc<ProjectRegistry>>,
) -> Result<Vec<TaskDifference>, String> {
    if registry.is_open_without_beads(&project_path).await {
        return Ok(Vec::new());
    }
    let source = registry.get(&project_path).await?;
    plan_differences(&project_path, &change, &*source.snapshot().await?).await
}
