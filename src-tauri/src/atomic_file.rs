//! Files that are replaced in one step, so that nobody ever reads half of one.
//! Everything that is written again and again goes through here.

use std::fs;
use std::io::{self, Write as _};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU32, Ordering};
use std::time::{SystemTime, UNIX_EPOCH};

/// Who may read the new file.
#[derive(Clone, Copy, PartialEq)]
enum Access {
    /// The same people as the file it replaces. A first file gets the usual permissions.
    Kept,
    /// Only the user.
    Private,
}

/// The new content, complete, under a name of its own beside the file it will replace.
/// It is removed again unless it is moved there.
pub(crate) struct NewFile {
    temporary: PathBuf,
}

impl NewFile {
    /// Keeps the permissions of the file at `path`.
    pub(crate) fn beside(path: &Path, content: &[u8]) -> io::Result<Self> {
        Self::create(path, content, Access::Kept, true)
    }

    fn create(path: &Path, content: &[u8], access: Access, sync: bool) -> io::Result<Self> {
        let temporary = path.with_file_name(temporary_name(path)?);
        let mut options = fs::OpenOptions::new();
        options.write(true).create_new(true);
        #[cfg(unix)]
        if access == Access::Private {
            std::os::unix::fs::OpenOptionsExt::mode(&mut options, 0o600);
        }
        let mut file = options.open(&temporary)?;
        let new = Self { temporary };
        file.write_all(content)?;
        if access == Access::Kept {
            if let Ok(before) = path.metadata() {
                if before.permissions() != file.metadata()?.permissions() {
                    file.set_permissions(before.permissions())?;
                }
            }
        }
        if sync {
            file.sync_all()?;
        }
        Ok(new)
    }

    pub(crate) fn move_to(self, path: &Path) -> io::Result<()> {
        fs::rename(&self.temporary, path)
    }
}

impl Drop for NewFile {
    fn drop(&mut self) {
        // Not there any more when it was moved.
        let _ = fs::remove_file(&self.temporary);
    }
}

/// Differs for every write, also of two windows. The ending keeps the OpenSpec folder watcher quiet.
fn temporary_name(path: &Path) -> io::Result<String> {
    static COUNTER: AtomicU32 = AtomicU32::new(0);
    let name = path
        .file_name()
        .ok_or_else(|| io::Error::new(io::ErrorKind::InvalidInput, "not a file path"))?
        .to_string_lossy();
    let now = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_nanos();
    let count = COUNTER.fetch_add(1, Ordering::Relaxed);
    Ok(format!(".{name}.{}-{now}-{count}.tmp", std::process::id()))
}

/// Replace a file of the project. Its folder has to be there.
pub(crate) fn replace(path: &Path, content: &[u8]) -> io::Result<()> {
    NewFile::beside(path, content)?.move_to(path)
}

/// Save a file of BeadSpec+ that only the user can read. Creates its folder, just as private.
pub(crate) fn save(path: &Path, content: &[u8]) -> io::Result<()> {
    save_private(path, content, true)
}

/// The same for something that can be loaded again. Does not wait for the disk.
pub(crate) fn save_copy(path: &Path, content: &[u8]) -> io::Result<()> {
    save_private(path, content, false)
}

fn save_private(path: &Path, content: &[u8], sync: bool) -> io::Result<()> {
    if let Some(folder) = path.parent() {
        let mut builder = fs::DirBuilder::new();
        builder.recursive(true);
        #[cfg(unix)]
        std::os::unix::fs::DirBuilderExt::mode(&mut builder, 0o700);
        builder.create(folder)?;
    }
    NewFile::create(path, content, Access::Private, sync)?.move_to(path)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn names(folder: &Path) -> Vec<String> {
        let entries = fs::read_dir(folder).unwrap();
        entries
            .map(|entry| entry.unwrap().file_name().into_string().unwrap())
            .collect()
    }

    #[test]
    fn replaces_the_file_and_leaves_nothing_behind() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("new/folder/saved.json");
        for write in [save, save_copy, replace] {
            write(&path, b"one").unwrap();
            write(&path, b"two").unwrap();
            assert_eq!(fs::read(&path).unwrap(), b"two");
        }
        assert_eq!(names(path.parent().unwrap()), ["saved.json"]);
    }

    #[test]
    fn a_write_that_fails_or_is_given_up_changes_nothing() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("spec.md");
        fs::write(&path, "one").unwrap();
        drop(NewFile::beside(&path, b"two").unwrap());
        assert_eq!(fs::read(&path).unwrap(), b"one");
        assert_eq!(names(dir.path()), ["spec.md"]);

        let folder = dir.path().join("taken");
        fs::create_dir_all(folder.join("inside")).unwrap();
        assert!(save(&folder, b"two").is_err());
        assert_eq!(names(dir.path()).len(), 2);
        assert_eq!(
            replace(Path::new("/"), b"").unwrap_err().kind(),
            io::ErrorKind::InvalidInput
        );
    }

    #[test]
    fn writers_at_the_same_time_never_mix_their_content() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("cache.json");
        std::thread::scope(|scope| {
            for letter in b'a'..b'g' {
                let path = &path;
                scope.spawn(move || {
                    for _ in 0..20 {
                        // Windows refuses to replace a file that another writer replaces right now.
                        let result = save_copy(path, &[letter; 10_000]);
                        assert!(cfg!(windows) || result.is_ok());
                    }
                });
            }
        });
        let saved = fs::read(&path).unwrap();
        assert_eq!(saved, vec![saved[0]; 10_000]);
        assert_eq!(names(dir.path()), ["cache.json"]);
    }

    #[cfg(unix)]
    #[test]
    fn keeps_the_permissions_of_project_files_and_hides_its_own() {
        use std::os::unix::fs::PermissionsExt;
        let mode = |path: &Path| path.metadata().unwrap().permissions().mode() & 0o777;
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("spec.md");
        fs::write(&path, "one").unwrap();
        fs::set_permissions(&path, fs::Permissions::from_mode(0o640)).unwrap();
        replace(&path, b"two").unwrap();
        assert_eq!(mode(&path), 0o640);
        save(&path, b"three").unwrap();
        assert_eq!(mode(&path), 0o600);
        let own = dir.path().join("own/state.json");
        save(&own, b"{}").unwrap();
        assert_eq!(mode(own.parent().unwrap()), 0o700);
    }
}
