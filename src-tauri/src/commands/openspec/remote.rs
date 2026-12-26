//! Reading the changes of a project on another computer or in WSL, with one request each.
use super::*;

/// Everything about the changes of a WSL or SSH project in one command. Prints records of
/// `kind NUL name NUL value NUL`, and after the record `files` every file with its path.
pub(super) const SSH_CHANGE_MANIFEST: &str = r#"
[ ! -L openspec ] && [ ! -L openspec/changes ] || exit 1
record() { printf '%s\000%s\000' "$1" "$2"; }
text() { head -c 262144 "$1" 2>/dev/null | LC_ALL=C tr -d '\000'; printf '\000'; }
for file in openspec/config.yaml openspec/config.yml; do
    [ -f "$file" ] || continue
    record config "$file"
    text "$file"
    break
done
for dir in openspec/schemas/* "${XDG_DATA_HOME:-$HOME/.local/share}"/openspec/schemas/*; do
    [ -f "$dir/schema.yaml" ] || continue
    record workflow "${dir##*/}"
    text "$dir/schema.yaml"
done
for root in openspec/changes openspec/changes/archive; do
    [ ! -L "$root" ] || continue
    for dir in "$root"/*; do
        [ -d "$dir" ] && [ ! -L "$dir" ] || continue
        [ "$dir" != openspec/changes/archive ] || continue
        record change "$dir"
        printf '\000'
        if [ -f "$dir/.openspec.yaml" ] && [ ! -L "$dir/.openspec.yaml" ]; then
            record details "$dir"
            text "$dir/.openspec.yaml"
        fi
        for file in "$dir"/*.md; do
            [ -f "$file" ] && [ ! -L "$file" ] || continue
            modified=$(stat -c %Y "$file" 2>/dev/null || stat -f %m "$file" 2>/dev/null) || continue
            record modified "$file"
            printf '%s\000' "$modified"
        done
    done
done
[ -d openspec/changes ] || exit 0
printf 'files\000\000\000'
find openspec/changes -name '.?*' -prune -o -type f -print0
exit 0
"#;

/// Prints the linked presets of a WSL or SSH project in the same form. The arguments are pairs of
/// a folder and the name of a preset in it. A record `preset` is followed by its workflows.
pub(super) const SSH_PRESETS: &str = r#"
record() { printf '%s\000%s\000' "$1" "$2"; }
text() { head -c 262144 "$1" 2>/dev/null | LC_ALL=C tr -d '\000'; printf '\000'; }
while [ $# -gt 1 ]; do
    case $1 in
        presets/*) folder=${XDG_DATA_HOME:-$HOME/.local/share}/openspec/$1 ;;
        /*) folder=$1 ;;
        *) folder=openspec/${1#./} ;;
    esac
    if [ -f "$folder/presets/$2.yaml" ]; then
        record preset "$2"
        text "$folder/presets/$2.yaml"
        for dir in "$folder"/schemas/*; do
            [ -f "$dir/schema.yaml" ] || continue
            record workflow "${dir##*/}"
            text "$dir/schema.yaml"
        done
    fi
    shift 2
done
"#;

/// The arguments of [`SSH_PRESETS`] for a manifest.
pub(super) fn preset_arguments(manifest: &str) -> Vec<String> {
    let mut fields = manifest.split('\0');
    if fields.next() != Some("config") {
        return Vec::new();
    }
    let mut args = Vec::new();
    for link in preset_links(fields.nth(1)) {
        let folder = if link.is_download || link.folder.starts_with('/') {
            link.folder
        } else {
            format!("./{}", link.folder)
        };
        for name in link.names {
            args.extend([folder.clone(), name]);
        }
    }
    args
}

pub(super) fn add_presets(rules: &mut TaskRules, output: &str) {
    let fields: Vec<&str> = output.split('\0').collect();
    let (records, _) = fields.as_chunks::<3>();
    for group in records.chunk_by(|_, next| next[0] == "workflow") {
        let [["preset", name, text], workflows @ ..] = group else {
            continue;
        };
        let schemas = workflows
            .iter()
            .map(|[_, name, text]| ((*name).to_owned(), (*text).to_owned()))
            .collect();
        rules.add_preset((*name).to_owned(), text, schemas);
    }
}

/// The changes of a WSL or SSH project.
pub(super) async fn remote_changes(remote: &RemoteFolder) -> Result<Vec<ChangeInfo>, String> {
    let manifest = remote.script(SSH_CHANGE_MANIFEST, &[]).await?;
    let args = preset_arguments(&manifest);
    let presets = if args.is_empty() {
        String::new()
    } else {
        let args: Vec<&str> = args.iter().map(String::as_str).collect();
        remote.script(SSH_PRESETS, &args).await?
    };
    parse_ssh_change_manifest(&manifest, &presets)
}

pub(super) fn parse_ssh_change_manifest(
    manifest: &str,
    presets: &str,
) -> Result<Vec<ChangeInfo>, String> {
    if manifest.is_empty() {
        return Ok(vec![]);
    }
    let entries = manifest
        .strip_suffix('\0')
        .ok_or("Incomplete remote OpenSpec manifest")?;
    let mut fields = entries.split('\0');
    let mut config = None;
    let mut workflows = Vec::new();
    // By folder.
    let mut files: BTreeMap<&str, Vec<String>> = BTreeMap::new();
    let mut details = HashMap::new();
    let mut modified: HashMap<&str, u64> = HashMap::new();
    while let Some(kind) = fields.next() {
        let (Some(name), Some(value)) = (fields.next(), fields.next()) else {
            return Err("Incomplete remote OpenSpec manifest".into());
        };
        match kind {
            "config" => config = Some(value),
            "workflow" => workflows.push((name.to_owned(), value.to_owned())),
            "change" => drop(files.entry(name).or_default()),
            "details" => drop(details.insert(name, value)),
            "modified" => drop(value.parse().map(|time| modified.insert(name, time))),
            "files" => break,
            _ => return Err("Invalid remote OpenSpec manifest".into()),
        }
    }
    for path in fields {
        let Some(inside) = path.strip_prefix("openspec/changes/") else {
            continue;
        };
        let (depth, inside) = match inside.strip_prefix("archive/") {
            Some(inside) => ("archive/".len(), inside),
            None => (0, inside),
        };
        if let Some((name, file)) = inside.split_once('/') {
            let folder = &path[.."openspec/changes/".len() + depth + name.len()];
            // A change that only `find` saw appeared while the command ran.
            if let Some(files) = files.get_mut(folder) {
                files.push(file.to_owned());
            }
        }
    }
    let mut rules = TaskRules::new(config, workflows);
    add_presets(&mut rules, presets);
    let mut changes: Vec<ChangeInfo> = files
        .into_iter()
        .filter_map(|(folder, files)| {
            let name = folder.rsplit('/').next()?;
            let is_archived = folder.starts_with("openspec/changes/archive/");
            let details = details.get(folder).copied();
            let mut info = change_info(name, is_archived, &files, details, &rules);
            info.last_modified = dated_files(&info)
                .filter_map(|file| modified.get(format!("{folder}/{file}").as_str()))
                .max()
                .map(u64::to_string);
            Some(info)
        })
        .collect();
    changes.sort_by(|a, b| (a.is_archived, &a.name).cmp(&(b.is_archived, &b.name)));
    Ok(changes)
}

pub(super) const SSH_READ_ARTIFACT: &str = r#"
for root in openspec/changes openspec/changes/archive; do
    [ ! -L openspec ] && [ ! -L openspec/changes ] && [ ! -L "$root" ] || continue
    [ "${3:-}" != active-only ] || [ "$root" = openspec/changes ] || continue
    file="$root/$1/$2"
    [ -f "$file" ] || continue
    part=$file
    while [ "$part" != "$root" ] && [ ! -L "$part" ]; do part=${part%/*}; done
    [ "$part" = "$root" ] || continue
    exec cat "$file"
done
printf 'Remote OpenSpec artifact not found\n' >&2
exit 1
"#;

/// Counts the tasks of every change with one command: a WSL or SSH project would otherwise
/// start one process per change. Reads every `tasks.md` and the files that are given, which are
/// the ones with another name. Prints the readable files, each followed by NUL, and then one line
/// `done total` per file in the same order. The pattern matches [`parse_task_line`].
pub(super) const REMOTE_TASK_COUNTS: &str = r#"
[ ! -L openspec ] && [ ! -L openspec/changes ] || exit 1
for file do
    shift
    part=$file
    while [ "$part" != openspec/changes ] && [ ! -L "$part" ]; do part=${part%/*}; done
    [ "$part" = openspec/changes ] && [ -f "$file" ] && [ -r "$file" ] || continue
    set -- "$@" "$file"
done
for root in openspec/changes openspec/changes/archive; do
    [ ! -L "$root" ] || continue
    for dir in "$root"/*; do
        file=$dir/tasks.md
        [ ! -L "$dir" ] && [ ! -L "$file" ] && [ -f "$file" ] && [ -r "$file" ] || continue
        set -- "$@" "$file"
    done
done
[ "$#" -gt 0 ] || exit 0
printf '%s\000' "$@"
LC_ALL=C exec awk '
    FNR == 1 { i++; while (i < ARGC && ARGV[i] != FILENAME) i++ }
    { sub(/\r$/, "") }
    /^[ \t]*- \[[ xX]\] [0-9]+(\.[0-9]+)+( |$)/ {
        total[i]++
        if ($0 !~ /^[ \t]*- \[ \]/) done[i]++
    }
    END { for (i = 1; i < ARGC; i++) print done[i] + 0, total[i] + 0 }
' "$@"
"#;

/// Task counts by path, such as `openspec/changes/alpha/tasks.md`.
pub(super) fn parse_remote_task_counts(
    output: &str,
) -> Result<HashMap<String, ChangeProgress>, String> {
    let invalid = || "Incomplete remote OpenSpec task counts".to_string();
    if output.is_empty() {
        return Ok(HashMap::new());
    }
    let (files, counts) = output.rsplit_once('\0').ok_or_else(invalid)?;
    let files: Vec<&str> = files.split('\0').collect();
    let counts: Vec<ChangeProgress> = counts
        .lines()
        .map(|line| {
            let (done, total) = line.split_once(' ')?;
            Some(ChangeProgress {
                done: done.parse().ok()?,
                total: total.parse().ok()?,
            })
        })
        .collect::<Option<_>>()
        .ok_or_else(invalid)?;
    if files.len() != counts.len() {
        return Err(invalid());
    }
    Ok(files.into_iter().map(str::to_owned).zip(counts).collect())
}

/// The task counts of a WSL or SSH project, or `None` for a local one.
pub(super) async fn remote_task_counts(
    project_path: &str,
    changes: &[ChangeInfo],
) -> Result<Option<Result<HashMap<String, ChangeProgress>, String>>, String> {
    let others: Vec<String> = changes
        .iter()
        .flat_map(|info| {
            let others = info.task_files.iter().filter(|file| *file != TASKS);
            others.map(|file| format!("{}/{file}", change_folder(info)))
        })
        .collect();
    let mut args = vec!["sh", "-c", REMOTE_TASK_COUNTS, "openspec-tasks"];
    args.extend(others.iter().map(String::as_str));
    let output = if let Some(remote) = SshWorkspace::parse(project_path)? {
        remote.text(&args).await
    } else if let Some(wsl) = WslWorkspace::parse(project_path)? {
        wsl.text(&args).await
    } else {
        return Ok(None);
    };
    Ok(Some(
        output.and_then(|text| parse_remote_task_counts(&text)),
    ))
}

pub(super) fn check_remote_artifact(change: &str, artifact: &str) -> Result<(), String> {
    validate_change_id(change)?;
    let supported = artifact.split('/').all(|part| {
        !part.is_empty() && !part.starts_with(['.', '-']) && !part.contains(char::is_control)
    });
    if !supported {
        return Err("Invalid remote OpenSpec artifact path".into());
    }
    Ok(())
}
