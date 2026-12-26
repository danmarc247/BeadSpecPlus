//! Git / Beads worktree management for OpenSpec changes.
//!
//! Each active change can have at most one dedicated worktree under
//! `../<repo>-worktrees/<slug>` on branch `change/<slug>` (also recognizing
//! `openspec/<slug>` and `change:<slug>` conventions). Existing worktrees are
//! never overwritten, path traversal is rejected, and removal refuses dirty or
//! unmerged worktrees unless explicitly confirmed.

use std::collections::HashSet;
use std::io::ErrorKind;
use std::path::{Path, PathBuf};
use std::time::Duration;

use serde::{Deserialize, Serialize};

use crate::bd::runner::{spawn_managed_with_limit, ManagedOutput, SpawnError};
use crate::paths::file_identity;
use crate::tools::probe::TargetEnvironment;

/// Git answers questions in this time, also in a large repository.
const ASK: Duration = Duration::from_secs(60);
/// Files are written or removed, and hooks of the project may run.
const CHANGE: Duration = Duration::from_secs(10 * 60);
/// Enough for the names of several hundred thousand files.
const MAX_OUTPUT: usize = 64 * 1024 * 1024;

/// One Git worktree linked to an OpenSpec change.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, specta::Type)]
pub struct ChangeWorktree {
    pub path: String,
    pub branch: Option<String>,
    pub head: Option<String>,
    pub is_main: bool,
    pub is_dirty: bool,
    pub uncommitted_count: u32,
    pub unpushed_commits: u32,
}

/// Outcome of attempting to remove a change worktree.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, specta::Type)]
#[serde(tag = "outcome", rename_all = "snake_case")]
pub enum WorktreeRemoveOutcome {
    Removed {
        path: String,
    },
    /// Removal stopped because the worktree has uncommitted or unmerged work.
    NeedsConfirmation {
        path: String,
        dirty_files: Vec<String>,
        unpushed_commits: u32,
        reason: String,
    },
}

/// Validates a change name against path traversal and unsafe Git ref characters,
/// returning the normalized change slug (without an optional `YYYY-MM-DD-` prefix).
pub fn validate_change_slug(change_name: &str) -> Result<String, String> {
    let trimmed = change_name.trim();
    if trimmed != change_name || !is_safe_segment(trimmed) {
        return Err(format!("“{change_name}” is not a valid change name."));
    }
    let slug = strip_date_prefix(trimmed);
    if !is_safe_segment(slug) {
        return Err(format!("“{change_name}” is not a valid change slug."));
    }
    Ok(slug.to_owned())
}

fn strip_date_prefix(name: &str) -> &str {
    let bytes = name.as_bytes();
    if bytes.len() > 11
        && bytes[0..4].iter().all(u8::is_ascii_digit)
        && bytes[4] == b'-'
        && bytes[5..7].iter().all(u8::is_ascii_digit)
        && bytes[7] == b'-'
        && bytes[8..10].iter().all(u8::is_ascii_digit)
        && bytes[10] == b'-'
    {
        &name[11..]
    } else {
        name
    }
}

fn is_safe_segment(value: &str) -> bool {
    !value.is_empty()
        && value.len() <= 128
        && value != "archive"
        && !value.starts_with(['-', '.'])
        && !value.ends_with('.')
        && !value.ends_with(".lock")
        && !value.contains("..")
        && !value.contains("@{")
        && value
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'_' | b'.'))
}

fn validate_base_ref(base_ref: &str) -> Result<&str, String> {
    let trimmed = base_ref.trim();
    if trimmed.is_empty() {
        return Err("Base ref cannot be empty.".into());
    }
    if trimmed.len() > 255
        || trimmed.starts_with('-')
        || trimmed.contains("..")
        || trimmed.contains("@{")
        || trimmed.contains('\\')
        || trimmed.chars().any(|c| c.is_control() || c.is_whitespace())
    {
        return Err(format!("“{trimmed}” is not a valid Git ref."));
    }
    Ok(trimmed)
}

fn ensure_local_project(project_path: &str) -> Result<PathBuf, String> {
    match TargetEnvironment::resolve(Some(project_path)) {
        Ok(TargetEnvironment::Local) => {}
        Ok(_) => {
            return Err("Change worktrees are only available for local projects.".into());
        }
        Err(error) => return Err(error),
    }
    let path = dunce::canonicalize(project_path)
        .map_err(|_| format!("Project folder not found: {project_path}"))?;
    if !path.is_dir() {
        return Err(format!("Not a folder: {project_path}"));
    }
    Ok(path)
}

async fn git(
    program: &str,
    cwd: &Path,
    args: &[&str],
    limit: Duration,
) -> Result<ManagedOutput, SpawnError> {
    let args = [&["-c", "core.fsmonitor=false"], args].concat();
    let env = [("GIT_TERMINAL_PROMPT", "0")];
    spawn_managed_with_limit(program, &args, cwd, limit, &env, MAX_OUTPUT).await
}

async fn run_git(cwd: &Path, args: &[&str], limit: Duration) -> Result<String, String> {
    let output = git("git", cwd, args, limit)
        .await
        .map_err(|error| format!("Could not run git: {error}"))?;
    if output.truncated {
        return Err("Git wrote more than 64 MB.".into());
    }
    let text = |bytes: &[u8]| String::from_utf8_lossy(bytes).trim().to_owned();
    if output.exit_code == Some(0) {
        return Ok(String::from_utf8_lossy(&output.stdout).into_owned());
    }
    let said = [text(&output.stderr), text(&output.stdout)];
    let detail = said.into_iter().find(|text| !text.is_empty());
    Err(detail.unwrap_or_else(|| "git failed without an error message.".into()))
}

/// Finds the top-level root of the Git repository containing `project_path`.
async fn git_repo_root(project_path: &Path) -> Result<PathBuf, String> {
    let raw = run_git(project_path, &["rev-parse", "--show-toplevel"], ASK)
        .await
        .map_err(|_| "This project is not inside a Git repository.".to_owned())?;
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Err("This project is not inside a Git repository.".into());
    }
    dunce::canonicalize(trimmed)
        .map_err(|error| format!("Could not resolve Git repository folder: {error}"))
}

#[derive(Debug, Clone)]
struct RawWorktree {
    path: PathBuf,
    head: Option<String>,
    branch: Option<String>,
    is_main: bool,
    prunable: bool,
}

fn parse_porcelain_worktrees(output: &str) -> Vec<RawWorktree> {
    let mut entries = Vec::new();
    let mut current: Option<RawWorktree> = None;

    for raw_line in output.lines() {
        let line = raw_line.trim_end_matches('\r');
        if line.is_empty() {
            if let Some(entry) = current.take() {
                entries.push(entry);
            }
            continue;
        }
        if let Some(path) = line.strip_prefix("worktree ") {
            if let Some(entry) = current.take() {
                entries.push(entry);
            }
            entries_push_init(&mut current, path, entries.is_empty());
        } else if let Some(entry) = current.as_mut() {
            if let Some(head) = line.strip_prefix("HEAD ") {
                let short = head.trim();
                entry.head = Some(short.chars().take(12).collect());
            } else if let Some(branch) = line.strip_prefix("branch ") {
                let name = branch
                    .trim()
                    .strip_prefix("refs/heads/")
                    .unwrap_or(branch.trim());
                entry.branch = Some(name.to_owned());
            } else if line == "prunable" || line.starts_with("prunable ") {
                entry.prunable = true;
            }
        }
    }
    if let Some(entry) = current.take() {
        entries.push(entry);
    }
    entries
}

fn entries_push_init(slot: &mut Option<RawWorktree>, path: &str, is_main: bool) {
    let resolved = dunce::canonicalize(path).unwrap_or_else(|_| PathBuf::from(path));
    *slot = Some(RawWorktree {
        path: resolved,
        head: None,
        branch: None,
        is_main,
        prunable: false,
    });
}

fn expected_worktree_path(main_root: &Path, slug: &str) -> Result<PathBuf, String> {
    let parent = main_root
        .parent()
        .ok_or_else(|| "Repository has no parent folder for worktrees.".to_owned())?;
    let repo_name = main_root
        .file_name()
        .map(|name| name.to_string_lossy().into_owned())
        .filter(|name| !name.is_empty())
        .ok_or_else(|| "Could not determine repository folder name.".to_owned())?;
    Ok(parent.join(format!("{repo_name}-worktrees")).join(slug))
}

fn branch_matches_change(branch: &str, change_name: &str, slug: &str) -> bool {
    let candidates = [
        format!("change/{slug}"),
        format!("openspec/{slug}"),
        format!("change:{slug}"),
        format!("change/{change_name}"),
        format!("openspec/{change_name}"),
        format!("change:{change_name}"),
    ];
    candidates.iter().any(|candidate| branch == candidate)
}

fn path_matches_change(entry_path: &Path, expected: &Path, slug: &str) -> bool {
    if entry_path == expected {
        return true;
    }
    if let (Some(a), Some(b)) = (file_identity(entry_path), file_identity(expected)) {
        if a == b {
            return true;
        }
    }
    let file_matches = entry_path
        .file_name()
        .and_then(|name| name.to_str())
        .is_some_and(|name| name == slug);
    let in_worktrees_dir = entry_path
        .parent()
        .and_then(|parent| parent.file_name())
        .and_then(|name| name.to_str())
        .is_some_and(|name| name.ends_with("-worktrees") || name == "worktrees");
    file_matches && in_worktrees_dir
}

/// What would be lost with a worktree. An error means that it is unknown, never that it is nothing.
async fn dirty_files(worktree_path: &Path) -> Result<Vec<String>, String> {
    let output = run_git(worktree_path, &["status", "--porcelain"], ASK).await?;
    let lines = output.lines().filter(|line| !line.trim().is_empty());
    Ok(lines.map(str::to_owned).collect())
}

/// Commits that are on no other branch and on no server.
async fn unpushed_commits(worktree_path: &Path, branch: Option<&str>) -> Result<u32, String> {
    // `--branches` matches short branch names (without `refs/heads/`), and `--exclude`
    // resets after `--branches`, so `--remotes` still counts pushed commits as safe.
    let exclude = branch.map(|name| format!("--exclude={name}"));
    let mut args = vec!["rev-list", "--count", "HEAD", "--not"];
    args.extend(exclude.as_deref());
    args.extend(["--branches", "--remotes"]);
    let count = run_git(worktree_path, &args, ASK).await?;
    let count = count.trim().parse();
    count.map_err(|_| "Git did not count the commits.".into())
}

async fn to_change_worktree(entry: RawWorktree) -> Result<ChangeWorktree, String> {
    let (dirty_files, unpushed_commits) = tokio::try_join!(
        dirty_files(&entry.path),
        unpushed_commits(&entry.path, entry.branch.as_deref())
    )
    .map_err(|error| format!("Could not check {}: {error}", entry.path.display()))?;
    Ok(ChangeWorktree {
        path: entry.path.to_string_lossy().into_owned(),
        branch: entry.branch,
        head: entry.head,
        is_main: entry.is_main,
        is_dirty: !dirty_files.is_empty(),
        uncommitted_count: u32::try_from(dirty_files.len()).unwrap_or(u32::MAX),
        unpushed_commits,
    })
}

async fn raw_worktrees(repo_root: &Path) -> Result<(PathBuf, Vec<RawWorktree>), String> {
    let porcelain = run_git(repo_root, &["worktree", "list", "--porcelain"], ASK).await?;
    let entries = parse_porcelain_worktrees(&porcelain);
    let main_root = entries
        .iter()
        .find(|entry| entry.is_main)
        .map(|entry| entry.path.clone())
        .unwrap_or_else(|| repo_root.to_path_buf());
    Ok((main_root, entries))
}

/// Lists Git/Beads worktrees linked to `change_name` in `project_path`.
pub async fn list_change_worktrees(
    project_path: &str,
    change_name: &str,
) -> Result<Vec<ChangeWorktree>, String> {
    let slug = validate_change_slug(change_name)?;
    let local = ensure_local_project(project_path)?;
    let repo_root = git_repo_root(&local).await?;
    let (main_root, entries) = raw_worktrees(&repo_root).await?;
    let expected = expected_worktree_path(&main_root, &slug)?;

    let matched = entries.into_iter().filter(|entry| {
        !entry.is_main
            && !entry.prunable
            && entry.path.is_dir()
            && (entry
                .branch
                .as_deref()
                .is_some_and(|branch| branch_matches_change(branch, change_name, &slug))
                || path_matches_change(&entry.path, &expected, &slug))
    });
    let mut worktrees = Vec::new();
    for entry in matched {
        worktrees.push(to_change_worktree(entry).await?);
    }
    Ok(worktrees)
}

/// Returns the set of active change slugs that currently have a dedicated worktree on disk.
/// Used by checkbox reconciliation to avoid conflicting with an active change worktree. A folder
/// without Git has none. An error means that they are unknown.
pub async fn active_worktree_slugs(project_path: &str) -> Result<HashSet<String>, String> {
    worktree_slugs("git", project_path, Duration::from_secs(20)).await
}

async fn worktree_slugs(
    program: &str,
    project_path: &str,
    timeout: Duration,
) -> Result<HashSet<String>, String> {
    let args = ["worktree", "list", "--porcelain"];
    let output = match git(program, Path::new(project_path), &args, timeout).await {
        Ok(output) if output.truncated => return Err("Git lists too many worktrees".into()),
        Ok(output) if output.exit_code == Some(0) => output.stdout,
        Ok(_) => return Ok(HashSet::new()),
        Err(SpawnError::Io(error)) if error.kind() == ErrorKind::NotFound => {
            return Ok(HashSet::new());
        }
        Err(error) => return Err(error.to_string()),
    };
    // Looks at the folder of each worktree.
    tokio::task::spawn_blocking(move || slugs_of(&String::from_utf8_lossy(&output)))
        .await
        .map_err(|error| format!("The worktrees could not be read: {error}"))
}

fn slugs_of(porcelain: &str) -> HashSet<String> {
    let mut slugs = HashSet::new();
    for entry in parse_porcelain_worktrees(porcelain) {
        if entry.is_main || entry.prunable || !entry.path.is_dir() {
            continue;
        }
        if let Some(branch) = entry.branch.as_deref() {
            for prefix in ["change/", "openspec/", "change:"] {
                if let Some(rest) = branch.strip_prefix(prefix) {
                    if let Ok(slug) = validate_change_slug(rest) {
                        slugs.insert(slug);
                    }
                    slugs.insert(rest.to_owned());
                }
            }
        }
        if let (Some(parent), Some(name)) = (
            entry
                .path
                .parent()
                .and_then(|p| p.file_name())
                .and_then(|n| n.to_str()),
            entry.path.file_name().and_then(|n| n.to_str()),
        ) {
            if parent.ends_with("-worktrees") || parent == "worktrees" {
                if let Ok(slug) = validate_change_slug(name) {
                    slugs.insert(slug);
                }
            }
        }
    }
    slugs
}

async fn branch_exists(repo_root: &Path, branch: &str) -> bool {
    let name = format!("refs/heads/{branch}");
    let args = ["show-ref", "--verify", "--quiet", &name];
    run_git(repo_root, &args, ASK).await.is_ok()
}

/// Beads also connects the new folder to the issues. Without it, Git alone creates the worktree.
async fn create_with_bd(bd: Option<&Path>, main_root: &Path, target: &str, branch: &str) -> bool {
    let Some(bd) = bd.filter(|_| main_root.join(".beads").is_dir()) else {
        return false;
    };
    let args = ["worktree", "create", target, "--branch", branch];
    let bd = bd.to_string_lossy();
    let output = spawn_managed_with_limit(&bd, &args, main_root, CHANGE, &[], MAX_OUTPUT).await;
    output.is_ok_and(|output| output.exit_code == Some(0)) && Path::new(target).is_dir()
}

/// Creates a Git/Beads worktree for `change_name` (or returns the existing one).
///
/// Never overwrites an existing worktree or unrelated directory at the target path.
pub async fn create_change_worktree(
    bd: Option<&Path>,
    project_path: &str,
    change_name: &str,
    base_ref: Option<&str>,
) -> Result<ChangeWorktree, String> {
    let slug = validate_change_slug(change_name)?;
    let base = match base_ref.map(str::trim).filter(|value| !value.is_empty()) {
        Some(value) => Some(validate_base_ref(value)?),
        None => None,
    };

    let local = ensure_local_project(project_path)?;
    let repo_root = git_repo_root(&local).await?;

    // Idempotent: if a worktree for this change already exists, return it instead of overwriting.
    if let Some(existing) = list_change_worktrees(project_path, change_name)
        .await?
        .into_iter()
        .next()
    {
        return Ok(existing);
    }

    let (main_root, _) = raw_worktrees(&repo_root).await?;
    let target = expected_worktree_path(&main_root, &slug)?;
    if target.exists() {
        return Err(format!(
            "Target folder already exists and is not registered as a worktree for “{slug}”: {}",
            target.display()
        ));
    }
    if let Some(parent) = target.parent() {
        std::fs::create_dir_all(parent)
            .map_err(|error| format!("Could not create worktrees folder: {error}"))?;
    }

    let branch = format!("change/{slug}");
    let target_str = target.to_string_lossy().into_owned();

    if branch_exists(&main_root, &branch).await {
        run_git(
            &main_root,
            &["worktree", "add", &target_str, &branch],
            CHANGE,
        )
        .await?;
    } else {
        let base_commit = match base {
            Some(reference) => {
                run_git(&main_root, &["rev-parse", "--verify", &format!("{reference}^{{commit}}")], ASK)
                    .await
                    .map_err(|_| format!("Base ref “{reference}” was not found in this repository."))?
                    .trim()
                    .to_owned()
            }
            None => run_git(&main_root, &["rev-parse", "--verify", "HEAD^{commit}"], ASK)
                .await
                .map_err(|_| {
                    "This repository has no commits yet. Create an initial commit before adding a worktree."
                        .to_owned()
                })?
                .trim()
                .to_owned(),
        };

        let created_by_bd =
            base.is_none() && create_with_bd(bd, &main_root, &target_str, &branch).await;
        if !created_by_bd {
            if target.exists() {
                return Err(format!(
                    "Worktree creation stopped because {} already exists.",
                    target.display()
                ));
            }
            run_git(
                &main_root,
                &["worktree", "add", "-b", &branch, &target_str, &base_commit],
                CHANGE,
            )
            .await?;
        }
    }

    list_change_worktrees(project_path, change_name)
        .await?
        .into_iter()
        .next()
        .ok_or_else(|| "Worktree was created but could not be read back.".into())
}

/// Removes a worktree belonging to `change_name`.
///
/// Refuses removal when uncommitted changes or unmerged commits exist unless `confirmed` is true.
/// Never passes `--force` silently.
pub async fn remove_change_worktree(
    project_path: &str,
    change_name: &str,
    worktree_path: &str,
    confirmed: bool,
) -> Result<WorktreeRemoveOutcome, String> {
    let _slug = validate_change_slug(change_name)?;
    let local = ensure_local_project(project_path)?;
    let repo_root = git_repo_root(&local).await?;
    let (main_root, _) = raw_worktrees(&repo_root).await?;

    let requested = dunce::canonicalize(worktree_path)
        .map_err(|_| format!("Worktree folder not found: {worktree_path}"))?;
    if file_identity(&requested) == file_identity(&main_root) {
        return Err("Refused to remove the main checkout.".into());
    }

    let matched = list_change_worktrees(project_path, change_name)
        .await?
        .into_iter()
        .find(|entry| {
            let entry_path = Path::new(&entry.path);
            entry_path == requested
                || (file_identity(entry_path).is_some()
                    && file_identity(entry_path) == file_identity(&requested))
        })
        .ok_or_else(|| {
            format!("“{worktree_path}” is not a registered worktree for change “{change_name}”.")
        })?;

    let matched_path = PathBuf::from(&matched.path);
    let dirty_files = dirty_files(&matched_path).await?;
    let unpushed_commits = unpushed_commits(&matched_path, matched.branch.as_deref()).await?;

    if (!dirty_files.is_empty() || unpushed_commits > 0) && !confirmed {
        let mut reasons = Vec::new();
        if !dirty_files.is_empty() {
            reasons.push(format!(
                "{} uncommitted {}",
                dirty_files.len(),
                if dirty_files.len() == 1 {
                    "change"
                } else {
                    "changes"
                }
            ));
        }
        if unpushed_commits > 0 {
            reasons.push(format!(
                "{unpushed_commits} unmerged {}",
                if unpushed_commits == 1 {
                    "commit"
                } else {
                    "commits"
                }
            ));
        }
        return Ok(WorktreeRemoveOutcome::NeedsConfirmation {
            path: matched.path,
            dirty_files,
            unpushed_commits,
            reason: format!(
                "This worktree has {}. Confirm before removing it.",
                reasons.join(" and ")
            ),
        });
    }

    let path_arg = matched.path.as_str();
    if confirmed && !dirty_files.is_empty() {
        run_git(
            &main_root,
            &["worktree", "remove", "--force", path_arg],
            CHANGE,
        )
        .await?;
    } else {
        run_git(&main_root, &["worktree", "remove", path_arg], CHANGE).await?;
    }

    Ok(WorktreeRemoveOutcome::Removed { path: matched.path })
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;
    use std::process::Command;

    fn init_repo(dir: &Path) {
        let run = |args: &[&str]| {
            let out = Command::new("git")
                .current_dir(dir)
                .env("GIT_AUTHOR_NAME", "Test User")
                .env("GIT_AUTHOR_EMAIL", "test@example.com")
                .env("GIT_COMMITTER_NAME", "Test User")
                .env("GIT_COMMITTER_EMAIL", "test@example.com")
                .args(args)
                .output()
                .expect("git runs");
            assert!(
                out.status.success(),
                "git {:?} failed: {}",
                args,
                String::from_utf8_lossy(&out.stderr)
            );
        };
        run(&["init", "-b", "main"]);
        fs::write(dir.join("README.md"), "hello\n").unwrap();
        run(&["add", "README.md"]);
        run(&["commit", "-m", "Initial commit"]);
    }

    #[test]
    fn rejects_path_traversal_and_unsafe_change_slugs() {
        for good in ["add-berth-reservations", "2026-12-23-add_login", "v1.2-fix"] {
            assert!(validate_change_slug(good).is_ok(), "{good}");
        }
        assert_eq!(
            validate_change_slug("2026-12-23-add-login").unwrap(),
            "add-login"
        );
        for bad in [
            "",
            "..",
            "../escape",
            "a/b",
            "a\\b",
            ".hidden",
            "-flag",
            "archive",
            "foo..bar",
            "foo.lock",
            "foo bar",
            "foo\nbar",
            "C:drive",
        ] {
            assert!(validate_change_slug(bad).is_err(), "should reject {bad}");
        }
    }

    #[tokio::test]
    async fn creates_lists_reuses_and_cleanly_removes_worktree() {
        let root = tempfile::tempdir().unwrap();
        let repo = root.path().join("harbor app");
        fs::create_dir_all(&repo).unwrap();
        init_repo(&repo);
        let project = repo.to_string_lossy().into_owned();

        assert!(list_change_worktrees(&project, "cancel-berth")
            .await
            .unwrap()
            .is_empty());

        let created = create_change_worktree(None, &project, "cancel-berth", None)
            .await
            .unwrap();
        assert_eq!(created.branch.as_deref(), Some("change/cancel-berth"));
        assert!(!created.is_main);
        assert!(!created.is_dirty);
        assert!(Path::new(&created.path).is_dir());

        // Second create returns the same worktree without overwriting.
        let marker = Path::new(&created.path).join("keep.txt");
        fs::write(&marker, "preserved").unwrap();
        let reused = create_change_worktree(None, &project, "cancel-berth", None)
            .await
            .unwrap();
        assert_eq!(reused.path, created.path);
        assert_eq!(fs::read_to_string(&marker).unwrap(), "preserved");

        // Dirty worktree refuses silent removal.
        let refused = remove_change_worktree(&project, "cancel-berth", &created.path, false)
            .await
            .unwrap();
        match refused {
            WorktreeRemoveOutcome::NeedsConfirmation { dirty_files, .. } => {
                assert!(!dirty_files.is_empty());
            }
            WorktreeRemoveOutcome::Removed { .. } => panic!("must not remove dirty worktree"),
        }
        assert!(Path::new(&created.path).is_dir());

        // Confirmed removal succeeds.
        let removed = remove_change_worktree(&project, "cancel-berth", &created.path, true)
            .await
            .unwrap();
        assert!(matches!(removed, WorktreeRemoveOutcome::Removed { .. }));
        assert!(!Path::new(&created.path).exists());
        assert!(list_change_worktrees(&project, "cancel-berth")
            .await
            .unwrap()
            .is_empty());
    }

    #[tokio::test]
    async fn refuses_removing_worktree_with_unmerged_commits_without_confirmation() {
        let root = tempfile::tempdir().unwrap();
        let repo = root.path().join("harbor");
        fs::create_dir_all(&repo).unwrap();
        init_repo(&repo);
        let project = repo.to_string_lossy().into_owned();

        let created = create_change_worktree(None, &project, "add-tide", Some("main"))
            .await
            .unwrap();
        let wt = Path::new(&created.path);
        fs::write(wt.join("tide.txt"), "high\n").unwrap();
        let out = Command::new("git")
            .current_dir(wt)
            .env("GIT_AUTHOR_NAME", "Test User")
            .env("GIT_AUTHOR_EMAIL", "test@example.com")
            .env("GIT_COMMITTER_NAME", "Test User")
            .env("GIT_COMMITTER_EMAIL", "test@example.com")
            .args(["add", "tide.txt"])
            .output()
            .unwrap();
        assert!(out.status.success());
        let out = Command::new("git")
            .current_dir(wt)
            .env("GIT_AUTHOR_NAME", "Test User")
            .env("GIT_AUTHOR_EMAIL", "test@example.com")
            .env("GIT_COMMITTER_NAME", "Test User")
            .env("GIT_COMMITTER_EMAIL", "test@example.com")
            .args(["commit", "-m", "Add tide"])
            .output()
            .unwrap();
        assert!(out.status.success());

        let refused = remove_change_worktree(&project, "add-tide", &created.path, false)
            .await
            .unwrap();
        match refused {
            WorktreeRemoveOutcome::NeedsConfirmation {
                unpushed_commits, ..
            } => {
                assert_eq!(unpushed_commits, 1);
            }
            WorktreeRemoveOutcome::Removed { .. } => {
                panic!("must not remove unmerged worktree without confirmation")
            }
        }

        let removed = remove_change_worktree(&project, "add-tide", &created.path, true)
            .await
            .unwrap();
        assert!(matches!(removed, WorktreeRemoveOutcome::Removed { .. }));
    }

    #[tokio::test]
    async fn refuses_to_overwrite_existing_unregistered_folder_or_remove_main_checkout() {
        let root = tempfile::tempdir().unwrap();
        let repo = root.path().join("harbor");
        fs::create_dir_all(&repo).unwrap();
        init_repo(&repo);
        let project = repo.to_string_lossy().into_owned();

        // Main checkout can never be removed.
        assert!(
            remove_change_worktree(&project, "cancel-berth", &project, true)
                .await
                .is_err()
        );

        // Existing unrelated folder at target path is never overwritten.
        let target = root.path().join("harbor-worktrees").join("cancel-berth");
        fs::create_dir_all(&target).unwrap();
        fs::write(target.join("important.txt"), "keep").unwrap();
        assert!(create_change_worktree(None, &project, "cancel-berth", None)
            .await
            .is_err());
        assert_eq!(
            fs::read_to_string(target.join("important.txt")).unwrap(),
            "keep"
        );
    }

    #[tokio::test]
    async fn reuses_preexisting_change_branch_and_rejects_remote_paths() {
        let root = tempfile::tempdir().unwrap();
        let repo = root.path().join("harbor");
        fs::create_dir_all(&repo).unwrap();
        init_repo(&repo);
        let project = repo.to_string_lossy().into_owned();

        let out = Command::new("git")
            .current_dir(&repo)
            .args(["branch", "change/reuse-branch"])
            .output()
            .unwrap();
        assert!(out.status.success());

        let created = create_change_worktree(None, &project, "reuse-branch", None)
            .await
            .unwrap();
        assert_eq!(created.branch.as_deref(), Some("change/reuse-branch"));

        // Clean removal works without confirmation.
        let removed = remove_change_worktree(&project, "reuse-branch", &created.path, false)
            .await
            .unwrap();
        assert!(matches!(removed, WorktreeRemoveOutcome::Removed { .. }));

        // Remote SSH project is rejected cleanly.
        assert!(list_change_worktrees("ssh://host/srv/repo", "reuse-branch")
            .await
            .is_err());
    }

    /// "Unknown" once counted as "nothing to lose".
    #[tokio::test]
    async fn a_worktree_that_git_cannot_check_never_counts_as_clean() {
        let folder = tempfile::tempdir().unwrap();
        assert!(dirty_files(folder.path()).await.is_err());
        assert!(unpushed_commits(folder.path(), None).await.is_err());
    }

    #[cfg(unix)]
    #[tokio::test]
    async fn uses_the_bd_from_the_settings_and_git_when_it_fails() {
        let root = tempfile::tempdir().unwrap();
        let repo = root.path().join("harbor");
        fs::create_dir_all(repo.join(".beads")).unwrap();
        init_repo(&repo);
        let project = repo.to_string_lossy().into_owned();
        let bd = root.path().join("my tools/bd");
        let script = "#!/bin/sh\necho \"$@\" >> \"$0.log\"\n[ \"$5\" = change/refused ] && exit 1\nexec git worktree add -b \"$5\" \"$3\"\n";
        crate::test_programs::write_program(&bd, script);

        for change in ["with-bd", "refused"] {
            let created = create_change_worktree(Some(&bd), &project, change, None);
            let branch = created.await.unwrap().branch;
            assert_eq!(branch.unwrap(), format!("change/{change}"));
        }
        let log = fs::read_to_string(root.path().join("my tools/bd.log")).unwrap();
        assert_eq!(log.lines().count(), 2);
        assert!(log.starts_with("worktree create "), "{log}");
    }

    #[tokio::test]
    async fn lists_changes_with_a_worktree() {
        let root = tempfile::tempdir().unwrap();
        let repo = root.path().join("harbor");
        fs::create_dir_all(&repo).unwrap();
        let project = repo.to_string_lossy().into_owned();
        assert!(active_worktree_slugs(&project).await.unwrap().is_empty());
        init_repo(&repo);
        create_change_worktree(None, &project, "add-tide", None)
            .await
            .unwrap();
        let slugs = active_worktree_slugs(&project).await.unwrap();
        assert_eq!(slugs, HashSet::from(["add-tide".to_owned()]));
    }

    #[cfg(unix)]
    #[tokio::test]
    async fn a_git_that_hangs_is_an_error_and_not_an_empty_list() {
        let root = tempfile::tempdir().unwrap();
        let git = root.path().join("git");
        crate::test_programs::write_program(&git, "#!/bin/sh\nexec sleep 60\n");
        let project = root.path().to_str().unwrap();
        let limit = Duration::from_millis(200);
        let listed = worktree_slugs(git.to_str().unwrap(), project, limit).await;
        assert!(listed.unwrap_err().contains("timed out"));
    }
}
