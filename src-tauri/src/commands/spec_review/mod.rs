//! Reviewing OpenSpec changes: reading and editing requirements, storing reviews,
//! and the OpenSpec commands around them.
//!
//! The frontend parses the Markdown. This side hands out files with a content hash and
//! only writes when the hash still matches.
pub mod archive_folder;
pub mod files;
pub(crate) mod remote;
pub mod store;
pub mod workflow;
pub mod worktrees;

use std::sync::Mutex;

use sha2::{Digest, Sha256};

/// Two windows may save at once. The check of a file and the write belong together.
static GATE: Mutex<()> = Mutex::new(());

fn hex_hash(bytes: &[u8]) -> String {
    Sha256::digest(bytes)
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect()
}

/// Accept a change folder name. It becomes a path component and a command argument.
pub(crate) fn check_change_name(name: &str) -> Result<(), String> {
    let valid = !name.is_empty()
        && name.len() <= 255
        && !name.starts_with(['-', '.'])
        && name != "archive"
        && !name.contains(['/', '\\', ':'])
        && !name.chars().any(char::is_control);
    if valid {
        Ok(())
    } else {
        Err(format!("“{name}” is not a valid change name"))
    }
}

/// Run blocking file work off the async runtime.
/// Uses `tokio::task::spawn_blocking` directly (not `tauri::async_runtime`) so
/// headless binaries like `beadspec-mcp` never link desktop/GUI libraries.
async fn blocking<T: Send + 'static>(
    work: impl FnOnce() -> Result<T, String> + Send + 'static,
) -> Result<T, String> {
    tokio::task::spawn_blocking(work)
        .await
        .map_err(|error| format!("The task stopped unexpectedly: {error}"))?
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn change_names_cannot_leave_their_folder_or_become_options() {
        for name in ["add-login", "2026-12-23-add_login", "v1.2 Müller"] {
            assert!(check_change_name(name).is_ok(), "{name}");
        }
        for name in [
            "", "..", ".git", "--all", "archive", "a/b", "a\\b", "C:x", "a\nb",
        ] {
            assert!(check_change_name(name).is_err(), "{name}");
        }
    }
}
