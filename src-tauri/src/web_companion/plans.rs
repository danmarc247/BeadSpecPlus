//! Read a single plan document. Never follow a desktop planning-store setting,
//! invoke a CLI, or treat a document name as a general filesystem path.
use super::{api::ScopedProject, ServerContext};
use serde_json::Value;

const LIMIT: u64 = 8 * 1024 * 1024;
const UNAVAILABLE: &str = "This plan document is unavailable in Web View.";

pub(super) async fn document(ctx: &ServerContext, args: Value) -> Result<Value, String> {
    let project = super::api::scoped_project(ctx, &args).await?;
    tokio::task::spawn_blocking(move || {
        let change = args["change"].as_str().ok_or(UNAVAILABLE)?;
        let artifact = args["artifact"].as_str().ok_or(UNAVAILABLE)?;
        let parts = artifact.split('/').collect::<Vec<_>>();
        let supported = match parts.as_slice() {
            ["proposal.md" | "design.md" | "tasks.md"] => true,
            ["specs", _, .., "spec.md"] => true,
            ["tasks", .., file] => file.ends_with(".md"),
            _ => false,
        };
        if !supported
            || parts.len() > 32
            || crate::commands::spec_review::check_change_name(change).is_err()
            || !safe_name(change)
            || !parts.iter().all(|part| safe_name(part))
        {
            return Err(UNAVAILABLE.to_owned());
        }
        read(&project, change, &parts)
            .map(Value::String)
            .ok_or_else(|| UNAVAILABLE.to_owned())
    })
    .await
    .map_err(|_| UNAVAILABLE.to_owned())?
}

pub(super) async fn coverage(
    project: ScopedProject,
    slug: Option<String>,
) -> Result<Value, String> {
    const ERROR: &str = "Cannot read test coverage for this project.";
    if let Some(name) = slug.as_deref() {
        if !safe_name(name) || crate::commands::spec_review::check_change_name(name).is_err() {
            return Err(ERROR.to_owned());
        }
    }
    tokio::task::spawn_blocking(move || {
        let root = std::path::Path::new(&project.path);
        let report =
            crate::spec_guard::analyze_with_reader(root, slug.as_deref(), &|path, limit| {
                let parts = path
                    .strip_prefix(root)
                    .ok()?
                    .iter()
                    .map(|s| s.to_str())
                    .collect::<Option<Vec<_>>>()?;
                if parts.len() > 32
                    || (parts != [".openspec-guard-baseline.json"]
                        && !parts.iter().all(|part| safe_name(part)))
                {
                    return None;
                }
                read_coverage_file(&project, &parts, limit)
            })?;
        serde_json::to_value(report).map_err(|_| ERROR.to_owned())
    })
    .await
    .map_err(|_| ERROR.to_owned())?
}

#[cfg(unix)]
fn read_coverage_file(project: &ScopedProject, parts: &[&str], limit: u64) -> Option<String> {
    use super::git::local::{child, text};
    let (name, parents) = parts.split_last()?;
    let mut folder = project.directory.try_clone().ok()?;
    for parent in parents {
        folder = child(&folder, parent, true)?;
    }
    text(&folder, name, limit)
}

fn safe_name(name: &str) -> bool {
    !name.is_empty()
        && name.len() <= 255
        && !name.starts_with('.')
        && !name.ends_with(['.', ' '])
        && !name.contains(['/', '\\', ':'])
        && !name.chars().any(char::is_control)
}

#[cfg(unix)]
fn read(project: &ScopedProject, change: &str, parts: &[&str]) -> Option<String> {
    use super::git::local::{child, text};
    let root = child(&project.directory, "openspec", true)?;
    let changes = child(&root, "changes", true)?;
    let mut folder = child(&changes, change, true)
        .or_else(|| child(&child(&changes, "archive", true)?, change, true))?;
    let (file, parents) = parts.split_last()?;
    for parent in parents {
        folder = child(&folder, parent, true)?;
    }
    text(&folder, file, LIMIT)
}

#[cfg(windows)]
fn read(project: &ScopedProject, change: &str, parts: &[&str]) -> Option<String> {
    read_windows(project, Some(change), parts, LIMIT)
}

#[cfg(windows)]
fn read_coverage_file(project: &ScopedProject, parts: &[&str], limit: u64) -> Option<String> {
    read_windows(project, None, parts, limit)
}

#[cfg(windows)]
fn read_windows(
    project: &ScopedProject,
    change: Option<&str>,
    parts: &[&str],
    limit: u64,
) -> Option<String> {
    use std::fs::{File, OpenOptions};
    use std::io::Read;
    use std::os::windows::{fs::OpenOptionsExt, io::AsRawHandle};
    use std::path::Path;
    use windows_sys::Win32::Storage::FileSystem::{
        GetFileInformationByHandle, BY_HANDLE_FILE_INFORMATION, FILE_ATTRIBUTE_DIRECTORY,
        FILE_ATTRIBUTE_REPARSE_POINT, FILE_FLAG_BACKUP_SEMANTICS, FILE_FLAG_OPEN_REPARSE_POINT,
        FILE_SHARE_READ,
    };

    // Hold each parent without write/delete sharing while opening the next component.
    fn open(path: &Path, directory: bool) -> Option<File> {
        let file = OpenOptions::new()
            .read(true)
            .share_mode(FILE_SHARE_READ)
            .custom_flags(FILE_FLAG_BACKUP_SEMANTICS | FILE_FLAG_OPEN_REPARSE_POINT)
            .open(path)
            .ok()?;
        let mut info = BY_HANDLE_FILE_INFORMATION::default();
        // SAFETY: the opened handle and output buffer both live through the call.
        if unsafe { GetFileInformationByHandle(file.as_raw_handle(), &mut info) } == 0
            || info.dwFileAttributes & FILE_ATTRIBUTE_REPARSE_POINT != 0
            || (info.dwFileAttributes & FILE_ATTRIBUTE_DIRECTORY != 0) != directory
            || (!directory && info.nNumberOfLinks != 1)
        {
            return None;
        }
        Some(file)
    }

    let mut path = std::path::PathBuf::from(&project.path);
    let mut held = vec![open(&path, true)?];
    if let Some(name) = change {
        for parent in ["openspec", "changes"] {
            path.push(parent);
            held.push(open(&path, true)?);
        }
        if !path.join(name).try_exists().ok()? {
            path.push("archive");
            held.push(open(&path, true)?);
        }
    }
    let (name, parents) = parts.split_last()?;
    for part in change.into_iter().chain(parents.iter().copied()) {
        path.push(part);
        held.push(open(&path, true)?);
    }
    let file = open(&path.join(name), false)?;
    let mut text = String::new();
    let metadata = file.metadata().ok()?;
    if !metadata.is_file() || metadata.len() > limit {
        return None;
    }
    file.take(limit + 1).read_to_string(&mut text).ok()?;
    (text.len() as u64 <= limit).then_some(text)
}
